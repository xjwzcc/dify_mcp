'use strict';

const { createHash } = require('node:crypto');
const { OssClient } = require('../../storage/oss.cjs');
const { builtInCategories, createCategory, readDocument } = require('./hotel-library.cjs');

const prefix = 'voicecare/knowledge/v1';
const libraryKey = prefix + '/library.json';
const categoryKey = prefix + '/categories.json';
const vectorsKey = prefix + '/indexes/bge-small-zh-v1.5-9507db3-int8.npz';
const vectorLimit = 36 * 1024 * 1024;
const jsonLimit = 3 * 1024 * 1024;
const encryption = { 'x-oss-server-side-encryption': 'AES256' };
const digest = buffer => createHash('sha256').update(buffer).digest('hex');

class KnowledgeOssClient extends OssClient {
  constructor(env) {
    super({ ...env, OSS_BUCKET: env.VOICECARE_OSS_BUCKET, OSS_REGION: env.VOICECARE_OSS_REGION,
      OSS_ENDPOINT: env.VOICECARE_OSS_ENDPOINT || `https://oss-${env.VOICECARE_OSS_REGION}-internal.aliyuncs.com` });
    this.role = env.VOICECARE_OSS_ECS_ROLE;
    this.expiration = 0;
    this.refreshing = null;
  }

  async refreshRole() {
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(this.role)) throw new Error('Invalid VoiceCare OSS role');
    const base = 'http://100.100.100.200/latest/';
    const transport = { redirect: 'error', signal: AbortSignal.timeout(3500) };
    const token = await fetch(base + 'api/token', { ...transport, method: 'PUT',
      headers: { 'X-aliyun-ecs-metadata-token-ttl-seconds': '60' } });
    if (!token.ok) throw new Error('VoiceCare OSS metadata token unavailable');
    const response = await fetch(base + 'meta-data/ram/security-credentials/' + this.role, {
      ...transport, headers: { 'X-aliyun-ecs-metadata-token': await token.text() },
    });
    if (!response.ok) throw new Error('VoiceCare OSS role credentials unavailable');
    const value = await response.json();
    const expiration = Date.parse(value.Expiration);
    if (value.Code !== 'Success' || !value.AccessKeyId || !value.AccessKeySecret || !value.SecurityToken
        || !Number.isFinite(expiration) || expiration < Date.now() + 120000) throw new Error('Invalid VoiceCare OSS role credentials');
    Object.assign(this.env, { ALIBABA_CLOUD_ACCESS_KEY_ID: value.AccessKeyId, ALIBABA_CLOUD_ACCESS_KEY_SECRET: value.AccessKeySecret,
      ALIBABA_CLOUD_SECURITY_TOKEN: value.SecurityToken });
    delete this.env.OSS_CREDENTIALS_FILE;
    this.expiration = expiration;
  }

  async request(...args) {
    if (this.role && this.expiration < Date.now() + 120000) {
      if (!this.refreshing) this.refreshing = this.refreshRole().finally(() => { this.refreshing = null; });
      await this.refreshing;
    }
    return super.request(...args);
  }
}

function openOssLibrary(local, client) {
  let documents, customCategories;
  let operation = Promise.resolve();
  const serialize = task => {
    const result = operation.then(task);
    operation = result.catch(() => {});
    return result;
  };

  async function put(key, bytes, limit) {
    try {
      await client.request('PUT', key, { body: bytes, headers: encryption });
    } catch (error) {
      const committed = await client.request('GET', key, { missing: true, maxBytes: limit });
      if (!committed?.equals(bytes)) throw error;
    }
  }

  let bucketCheck;
  async function checkPrivateBucket() {
    const acl = await client.request('GET', '', { query: { acl: '' }, maxBytes: 65536 });
    if (!/<Grant>private<\/Grant>/.test(acl.toString())) throw new Error('VoiceCare OSS requires a private bucket');
  }

  async function verifyBucket() {
    if (!bucketCheck) bucketCheck = checkPrivateBucket().catch(error => { bucketCheck = null; throw error; });
    await bucketCheck;
  }

  async function getCategories() {
    if (customCategories) return customCategories;
    await verifyBucket();
    const remote = await client.request('GET', categoryKey, { missing: true, maxBytes: 65536 });
    const restored = remote ? JSON.parse(remote) : [];
    if (!Array.isArray(restored)) throw new Error('Invalid VoiceCare OSS category catalog');
    customCategories = restored;
    return customCategories;
  }

  async function getDocuments() {
    if (documents) return documents;
    await verifyBucket();
    const remote = await client.request('GET', libraryKey, { missing: true, maxBytes: jsonLimit });
    if (remote) {
      const restored = JSON.parse(remote);
      if (!Array.isArray(restored)) throw new Error('Invalid VoiceCare OSS catalog');
      documents = restored;
    } else {
      const previous = local.readDocuments();
      await put(libraryKey, Buffer.from(JSON.stringify(previous)), jsonLimit);
      documents = previous;
    }
    return documents;
  }

  return {
    overview: () => serialize(async () => local.overview(await getDocuments(), await getCategories())),
    categories: () => serialize(async () => [...builtInCategories, ...await getCategories()]),
    addCategory: name => serialize(async () => {
      const previous = await getCategories();
      const category = createCategory(previous, name);
      const next = [...previous, category];
      await put(categoryKey, Buffer.from(JSON.stringify(next)), 65536);
      customCategories = next;
      return category;
    }),
    document: (id, offset, limit) => serialize(async () => readDocument(await getDocuments(), id, offset, limit)),
    importFile: input => serialize(async () => {
      const previous = await getDocuments();
      const categories = await getCategories();
      const next = local.prepareImport(input, previous, categories);
      const imported = next.at(-1);
      const raw = Buffer.from(input.contents, 'utf8');
      const key = `${prefix}/sources/${imported.id}/${digest(raw)}`;
      await put(key, raw, 145 * 1024);
      imported.source = key;
      await put(libraryKey, Buffer.from(JSON.stringify(next)), jsonLimit);
      documents = next;
      return local.overview(next, categories);
    }),
    catalog: () => serialize(async () => {
      const publicDocs = (await getDocuments()).map(({ source, ...doc }) => doc);
      const body = Buffer.from(JSON.stringify(publicDocs));
      return { body, etag: '"' + digest(body) + '"' };
    }),
    vectorArchive: () => client.request('GET', vectorsKey, { missing: true, maxBytes: vectorLimit }),
    saveVectorArchive: bytes => put(vectorsKey, bytes, vectorLimit),
  };
}

module.exports = { KnowledgeOssClient, openOssLibrary, vectorLimit };
