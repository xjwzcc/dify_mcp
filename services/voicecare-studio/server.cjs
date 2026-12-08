'use strict';

const { createHash, randomUUID, timingSafeEqual } = require('node:crypto');
const { readFileSync, writeFileSync, renameSync } = require('node:fs');
const { createServer } = require('node:http');
const { join } = require('node:path');
const { openHotelLibrary, importLimit, builtInCategories, categoryPattern } = require('./hotel-library.cjs');
const { openDraft, applyChanges } = require('./draft-editor.cjs');
const { KnowledgeOssClient, openOssLibrary, vectorLimit } = require('./knowledge-oss.cjs');
const { openWorkflows } = require('./workflow-store.cjs');
const { execute, nodes, operators, WorkflowError, required, isObject } = require('./workflow-nodes.cjs');
const { workflowHttp } = require('./workflow-http.cjs');
const { customerTools } = require('./workflow-customer-tools.cjs');
const { parseUpload } = require('./knowledge-chunks.cjs');

const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/;
const inputLimit = 16_384;
const verificationLifetime = 60 * 60 * 1000;

class RequestError extends Error {
  constructor(status, code) { super(code); this.status = status; }
}

function equalSecret(value, expected) {
  const hash = secret => createHash('sha256').update(secret).digest();
  return typeof value === 'string' && timingSafeEqual(hash(value), hash(expected));
}

function textField(value, limit = 2000) {
  if (typeof value !== 'string' || !value.trim() || value.length > limit) throw new RequestError(400, 'invalid_input');
  return value.trim();
}

async function readBytes(req, maxBytes) {
  const chunks = [];
  let length = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > maxBytes) throw new RequestError(413, 'request_too_large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readBody(req, maxBytes = inputLimit) {
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') throw new RequestError(415, 'json_required');
  const bytes = await readBytes(req, maxBytes);
  try {
    const body = JSON.parse(bytes);
    if (body && typeof body === 'object' && !Array.isArray(body)) return body;
  } catch { /* Normalize invalid JSON to the same error as non-object JSON. */ }
  throw new RequestError(400, 'invalid_input');
}

function json(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload));
}

function graphHash(graph) {
  if (!Array.isArray(graph?.nodes) || !graph.nodes.length || !Array.isArray(graph.edges)) throw new RequestError(422, 'invalid_graph');
  const serialized = JSON.stringify(graph, (_key, value) => {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]));
    }
    return value;
  });
  return createHash('sha256').update(serialized).digest('hex');
}

function openState(path) {
  let current = { active: null, previous: null, verified: null };
  try { current = JSON.parse(readFileSync(path, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  for (const release of Object.values(current)) {
    if (release !== null && !UUID.test(release?.id)) throw new Error('Invalid saved release state');
  }
  return {
    get: () => current,
    save(next) {
      const temporary = `${path}.new`;
      writeFileSync(temporary, JSON.stringify(next), { mode: 0o600 });
      renameSync(temporary, path);
      current = next;
    },
  };
}

function createStudio(config, state) {
  const assets = new Map([
    ['/voicecare-studio/', ['index.html', 'text/html']],
    ['/voicecare-studio/editor.js', ['editor.js', 'application/javascript']],
    ['/voicecare-studio/studio.js', ['studio.js', 'application/javascript']],
    ['/voicecare-studio/style.css', ['style.css', 'text/css']],
    ['/voicecare-studio/workbench.css', ['workbench.css', 'text/css']],
    ['/voicecare-studio/hotel-editor.css', ['hotel-editor.css', 'text/css']],
    ['/voicecare-studio/hotel-diagram.js', ['hotel-diagram.js', 'application/javascript']],
    ['/voicecare-studio/knowledge.css', ['knowledge.css', 'text/css']],
    ['/voicecare-studio/workflows.html', ['workflows.html', 'text/html']],
    ['/voicecare-studio/workflows.js', ['workflows.js', 'application/javascript']],
    ['/voicecare-studio/workflows.css', ['workflows.css', 'text/css']],
    ['/voicecare-studio/knowledge.html', ['knowledge.html', 'text/html']],
    ['/voicecare-studio/knowledge.js', ['knowledge.js', 'application/javascript']],
  ].map(([route, [file, type]]) => [route, [readFileSync(join(__dirname, 'web', file)), type]]));
  let checking = false;
  const local = openHotelLibrary(config.hotelData || '/app/voicecare-hotel');
  const library = config.ossClient ? openOssLibrary(local, config.ossClient) : local;
  const workflows = openWorkflows(config.workflowState || '/data/workflows.json', config.proxyKey);
  const workflowTransport = workflowHttp(id => workflows.readCredential(id));
  const workflowTools = { ...workflowTransport, ...customerTools(workflowTransport.request),
    knowledge: searchKnowledge };
  let workflowRuns = 0;

  async function knowledge(route, payload) {
    if (!config.knowledgeURL) throw new RequestError(503, 'retrieval_unavailable');
    try {
      const response = await fetch(new URL(route, config.knowledgeURL), {
        method: payload ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' },
        body: payload ? JSON.stringify(payload) : undefined, redirect: 'error', signal: AbortSignal.timeout(7000),
      });
      if (!response.ok) { await response.body?.cancel(); throw new Error('Knowledge request failed'); }
      return await response.json();
    } catch { throw new RequestError(503, 'retrieval_unavailable'); }
  }

  async function searchKnowledge(payload) {
    if (payload.category && !(await library.categories()).some(item => item.id === payload.category)) {
      throw new WorkflowError('找不到该资料分类，请重新选择。', 404);
    }
    return knowledge('/search', payload);
  }

  async function langflow(route, key, payload, timeout = 40_000, version) {
    try {
      const response = await fetch(`${config.langflow}/api/v1/${route}`, {
        method: version ? 'PATCH' : payload === undefined ? 'GET' : 'POST',
        headers: { 'x-api-key': key, 'Content-Type': 'application/json', Accept: 'application/json',
          ...(version ? { 'If-Match': version } : {}) },
        body: payload === undefined ? undefined : JSON.stringify(payload),
        signal: AbortSignal.timeout(timeout), redirect: 'error',
      });
      if (!response.ok) {
        await response.body?.cancel();
        if (version && [409, 412].includes(response.status)) throw new RequestError(409, 'draft_changed');
        throw new Error('Langflow request failed');
      }
      return await response.json();
    } catch (error) {
      if (error instanceof RequestError) throw error;
      throw new RequestError(502, 'langflow_error');
    }
  }

  async function run(id, input, key = config.releaseKey) {
    const result = await langflow(`run/${id}`, key, input);
    const answers = result.outputs?.flatMap(group => group.outputs || [])
      .map(output => output.results?.message?.text).filter(value => typeof value === 'string' && value.trim());
    if (result.session_id !== input.session_id || answers?.length !== 1) throw new RequestError(502, 'invalid_flow_reply');
    return answers[0];
  }

  async function workflowRequest(req, res, route) {
    const parts = route.slice('/voicecare-studio/api/workflows'.length).split('/');
    const [, id, action, extra] = parts;
    if (extra !== undefined) throw new RequestError(404, 'not_found');
    if (req.method !== 'GET' && req.headers.origin !== config.origin) throw new RequestError(403, 'unexpected_origin');
    if (req.method === 'GET' && !id) {
      let categories = builtInCategories, categoriesOnline = true;
      try { categories = await library.categories(); }
      catch { categoriesOnline = false; }
      return json(res, 200, { flows: workflows.list(), credentials: workflows.credentials(), nodes, operators, categories, categoriesOnline });
    }
    if (req.method === 'POST' && !id) return json(res, 201, workflows.create(await readBody(req)));
    if (req.method === 'POST' && id === 'credentials' && !action) {
      return json(res, 201, workflows.credential(await readBody(req)));
    }
    if (req.method === 'GET' && id && !action) return json(res, 200, workflows.get(id));
    if (req.method === 'PATCH' && id && !action) return json(res, 200, workflows.save(id, await readBody(req, 196608)));
    if (req.method === 'POST' && action === 'publish') {
      const { revision } = await readBody(req);
      return json(res, 200, workflows.publish(id, revision));
    }
    if (req.method === 'POST' && action === 'run') {
      const { mode, revision, input } = await readBody(req);
      required(['draft', 'published'].includes(mode) && isObject(input), '执行模式或输入格式无效。', 400);
      required(workflowRuns < 3, '当前执行较多，请稍后重试。', 429);
      const snapshot = workflows.snapshot(id, mode, revision);
      workflowRuns++;
      try {
        const report = await execute(snapshot.graph, input, workflowTools);
        if (report.ok && mode === 'draft') workflows.verify(id, revision);
        return json(res, 200, { ...report, version: snapshot.version });
      } finally { workflowRuns--; }
    }
    throw new RequestError(404, 'not_found');
  }

  return createServer({ requestTimeout: 15_000, headersTimeout: 10_000 }, async (req, res) => {
    try {
      const route = req.url;
      if (req.method === 'GET' && route === '/healthz') return json(res, 200, { ok: true });
      if (route.startsWith('/internal/knowledge/')) {
        if (!config.ossClient || !equalSecret(req.headers.authorization, `Bearer ${config.knowledgeKey}`)) {
          throw new RequestError(401, 'worker_required');
        }
        if (route.endsWith('/catalog') && req.method === 'GET') {
          const { body, etag } = await library.catalog();
          if (req.headers['if-none-match'] === etag) return res.writeHead(304).end();
          res.writeHead(200, { ETag: etag, 'Content-Type': 'application/json', 'Content-Length': body.length });
          return res.end(body);
        }
        if (route.endsWith('/vectors') && req.method === 'GET') {
          const archive = await library.vectorArchive();
          if (!archive) return res.writeHead(404).end();
          res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': archive.length });
          return res.end(archive);
        }
        if (route.endsWith('/vectors') && req.method === 'PUT') {
          const bytes = await readBytes(req, vectorLimit);
          if (bytes.length < 24 || bytes.readUInt32LE(0) !== 0x04034b50) throw new RequestError(400, 'invalid_index');
          await library.saveVectorArchive(bytes);
          return res.writeHead(204).end();
        }
        throw new RequestError(404, 'not_found');
      }
      if (req.method === 'POST' && route === `/voicecare-live/api/v1/run/${config.routeId}`) {
        if (!equalSecret(req.headers['x-api-key'], config.relayKey)) throw new RequestError(401, 'relay_key_required');
        const active = state.get().active;
        if (!active) throw new RequestError(503, 'no_release');
        const input = await readBody(req);
        if (typeof input.session_id !== 'string' || !UUID.test(input.session_id)) throw new RequestError(400, 'invalid_input');
        const answer = await run(active.id, { input_value: textField(input.input_value), input_type: 'chat',
          output_type: 'chat', session_id: input.session_id });
        return json(res, 200, { session_id: input.session_id, outputs: [{ outputs: [{ results: { message: { text: answer } } }] }] });
      }
      if (!route.startsWith('/voicecare-studio/')) throw new RequestError(404, 'not_found');
      if (req.headers['x-voicecare-editor'] !== config.editor ||
          !equalSecret(req.headers['x-voicecare-proxy-key'], config.proxyKey)) throw new RequestError(401, 'editor_required');
      const asset = assets.get(route.split('?', 1)[0]);
      if (req.method === 'GET' && asset) {
        res.writeHead(200, { 'Content-Type': `${asset[1]}; charset=utf-8`, 'Cache-Control': 'no-store' });
        return res.end(asset[0]);
      }
      if (route === '/voicecare-studio/api/workflows' || route.startsWith('/voicecare-studio/api/workflows/')) {
        return await workflowRequest(req, res, route);
      }
      if (route === '/voicecare-studio/api/knowledge' && req.method === 'GET') {
        return json(res, 200, await library.overview());
      }
      if (route === '/voicecare-studio/api/knowledge/chunk-preview' && req.method === 'POST') {
        if (req.headers.origin !== config.origin) throw new RequestError(403, 'unexpected_origin');
        const upload = await readBody(req, importLimit);
        try {
          const { chunks, chunking, indexCount } = parseUpload(upload);
          return json(res, 200, { chunking, total: chunks.length, indexCount, sample: chunks.slice(0, 6) });
        } catch (error) {
          if (['invalid_knowledge_file', 'unsupported_knowledge_file', 'invalid_chunk_settings', 'chunk_capacity'].includes(error.message)) {
            throw new RequestError(422, error.message);
          }
          throw error;
        }
      }
      if (route === '/voicecare-studio/api/knowledge' && req.method === 'POST') {
        if (req.headers.origin !== config.origin) throw new RequestError(403, 'unexpected_origin');
        const uploaded = await readBody(req, importLimit);
        try { return json(res, 200, await library.importFile(uploaded)); }
        catch (error) {
          if (['invalid_knowledge_file', 'unsupported_knowledge_file', 'knowledge_capacity', 'invalid_chunk_settings', 'chunk_capacity'].includes(error.message)) {
            throw new RequestError(422, error.message);
          }
          if (config.ossClient) throw new RequestError(503, 'storage_unavailable');
          throw error;
        }
      }
      if (route === '/voicecare-studio/api/knowledge/categories' && req.method === 'POST') {
        if (req.headers.origin !== config.origin) throw new RequestError(403, 'unexpected_origin');
        const { name } = await readBody(req);
        try { return json(res, 201, await library.addCategory(name)); }
        catch (error) {
          if (['duplicate_category', 'category_capacity', 'invalid_category'].includes(error.message)) {
            throw new RequestError(error.message === 'invalid_category' ? 422 : 409, error.message);
          }
          throw new RequestError(503, 'storage_unavailable');
        }
      }
      const docRoute = route.match(/^\/voicecare-studio\/api\/knowledge\/documents\/([0-9a-f]{64})(?:\?(.*))?$/);
      if (docRoute && req.method === 'GET') {
        const options = new URLSearchParams(docRoute[2]);
        const limit = 15;
        const offset = Number(options.get('offset') || 0);
        if (!Number.isInteger(offset) || offset < 0 || offset > 350) throw new RequestError(400, 'invalid_input');
        const doc = await library.document(docRoute[1], offset, limit);
        if (!doc) throw new RequestError(404, 'not_found');
        let info;
        try { info = await knowledge('/segments/' + doc.id); }
        catch { /* Parsed text is available even while vectors are rebuilding. */ }
        const currentIndex = info?.revision === doc.revision ? info : null;
        for (const segment of doc.segments) {
          segment.indexed = currentIndex?.indexed[segment.number - 1] ?? null;
          segment.children?.forEach((child, idx) => { child.indexed = currentIndex?.subchunks?.[segment.number - 1]?.[idx] ?? null; });
        }
        return json(res, 200, { ...doc, offset, limit });
      }
      if (route === '/voicecare-studio/api/knowledge/index' && req.method === 'GET') {
        return json(res, 200, await knowledge('/status'));
      }
      if (route === '/voicecare-studio/api/knowledge/search' && req.method === 'POST') {
        if (req.headers.origin !== config.origin) throw new RequestError(403, 'unexpected_origin');
        const input = await readBody(req);
        const query = textField(input.query);
        const { category, mode, limit, minimum } = input;
        if (!(category === '' || (typeof category === 'string' && categoryPattern.test(category)))
            || !['hybrid', 'semantic', 'keyword'].includes(mode)
            || !Number.isInteger(limit) || limit < 1 || limit > 10
            || !Number.isFinite(minimum) || minimum < .3 || minimum > .95) {
          throw new RequestError(400, 'invalid_input');
        }
        return json(res, 200, await searchKnowledge({ query, category, mode, limit, minimum }));
      }
      if (route === '/voicecare-studio/api/draft' && ['GET', 'PATCH'].includes(req.method)) {
        if (req.method === 'PATCH' && req.headers.origin !== config.origin) throw new RequestError(403, 'unexpected_origin');
        const path = `flows/${config.draftId}`;
        const draft = await langflow(path, config.draftKey);
        if (draft.id !== config.draftId || !openDraft(draft)) throw new RequestError(422, 'invalid_draft');
        if (req.method === 'GET') return json(res, 200, openDraft(draft));
        const input = await readBody(req, 65536);
        if (input.version !== draft.version_token) throw new RequestError(409, 'draft_changed');
        const graph = applyChanges(draft, input);
        if (!graph) throw new RequestError(400, 'invalid_input');
        const updated = await langflow(path, config.draftKey, { data: graph }, 20_000, draft.version_token);
        return json(res, 200, openDraft(updated));
      }
      if (route === '/voicecare-studio/api/preview' && req.method === 'POST') {
        if (req.headers.origin !== config.origin) throw new RequestError(403, 'unexpected_origin');
        const input = await readBody(req);
        const answer = await run(config.draftId, { input_value: textField(input.question), input_type: 'chat',
          output_type: 'chat', session_id: randomUUID() }, config.draftKey);
        return json(res, 200, { answer });
      }
      if (req.method === 'GET' && route === '/voicecare-studio/api/status') {
        return json(res, 200, { draft: `/flow/${config.draftId}`, ...state.get() });
      }
      if (req.method !== 'POST' || !['/voicecare-studio/api/check', '/voicecare-studio/api/publish'].includes(route)) {
        throw new RequestError(404, 'not_found');
      }
      if (req.headers.origin !== config.origin) throw new RequestError(403, 'unexpected_origin');
      const input = await readBody(req);
      if (checking) throw new RequestError(409, 'operation_in_progress');
      checking = true;
      try {
        const current = state.get();
        if (route.endsWith('/publish') && current.active && input.id === current.active.id) return json(res, 200, current.active);
        const draft = await langflow(`flows/${config.draftId}`, config.draftKey);
        const digest = graphHash(draft.data);
        if (draft.id !== config.draftId || draft.locked) throw new RequestError(422, 'invalid_draft');
        if (route.endsWith('/publish')) {
          const release = current.verified;
          if (!release || release.id !== input.id || release.digest !== digest || Date.now() - release.time > verificationLifetime) {
            throw new RequestError(409, 'draft_needs_check');
          }
          const snapshot = await langflow(`flows/${release.id}`, config.releaseKey);
          if (!snapshot.locked || graphHash(snapshot.data) !== digest) throw new RequestError(409, 'draft_needs_check');
          const active = { ...release, publishedAt: Date.now() };
          state.save({ active, previous: current.active, verified: null });
          return json(res, 200, active);
        }
        const question = textField(input.question);
        const expected = textField(input.expected, 500);
        // A previous successful check may be reused for the same snapshot, never for a changed draft.
        let snapshot = current.verified?.digest === digest ? await langflow(`flows/${current.verified.id}`, config.releaseKey) : null;
        if (!snapshot) {
          snapshot = await langflow('flows/', config.releaseKey, { name: `VoiceCare ${new Date().toISOString()} ${randomUUID()}`,
            description: draft.description || '', data: draft.data, locked: true });
        }
        if (!UUID.test(snapshot.id) || !snapshot.locked || graphHash(snapshot.data) !== digest) throw new RequestError(422, 'invalid_snapshot');
        state.save({ ...current, verified: null });
        const answer = await run(snapshot.id, { input_value: question, input_type: 'chat', output_type: 'chat', session_id: randomUUID() });
        const release = answer.includes(expected) ? { id: snapshot.id, digest, time: Date.now() } : null;
        if (release) state.save({ ...current, verified: release });
        return json(res, 200, { answer, release });
      } finally { checking = false; }
    } catch (error) {
      req.resume();
      if (error instanceof WorkflowError) return json(res, error.status, { error: 'workflow_error', message: error.message });
      if (error instanceof RequestError) return json(res, error.status, { error: error.message });
      console.error('VoiceCare Studio request failed', error.code || error.name);
      return json(res, 500, { error: 'internal_error' });
    }
  });
}

if (require.main === module) {
  const env = process.env;
  const config = { langflow: env.STUDIO_LANGFLOW_URL?.replace(/\/$/, ''), origin: env.STUDIO_ORIGIN,
    editor: env.STUDIO_EDITOR, draftId: env.STUDIO_DRAFT_ID, draftKey: env.STUDIO_DRAFT_KEY,
    releaseKey: env.STUDIO_RELEASE_KEY, relayKey: env.STUDIO_RELAY_KEY, routeId: env.STUDIO_ROUTE_ID,
    proxyKey: env.STUDIO_PROXY_KEY, hotelData: env.VOICECARE_HOTEL_DATA || "/app/voicecare-hotel" };
  if (Object.values(config).some(value => !value) || !UUID.test(config.draftId) || !UUID.test(config.routeId) ||
      !config.origin.startsWith('https://') || config.relayKey.length < 32 || config.proxyKey.length < 32) {
    throw new Error('Incomplete Studio configuration');
  }
  config.knowledgeURL = env.VOICECARE_KNOWLEDGE_URL;
  if (env.VOICECARE_OSS_BUCKET) {
    if ((env.VOICECARE_KNOWLEDGE_INTERNAL_KEY || '').length < 32) throw new Error('Missing VoiceCare knowledge service key');
    config.knowledgeKey = env.VOICECARE_KNOWLEDGE_INTERNAL_KEY;
    config.ossClient = new KnowledgeOssClient(env);
  }
  createStudio(config, openState(env.STUDIO_STATE_FILE || '/data/releases.json')).listen(18082, '0.0.0.0');
}

module.exports = { createStudio, openState };
