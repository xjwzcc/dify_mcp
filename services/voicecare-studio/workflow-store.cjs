'use strict';

const { createHash, createCipheriv, createDecipheriv, randomBytes, randomUUID } = require('node:crypto');
const { readFileSync, writeFileSync, renameSync } = require('node:fs');
const { checkGraph, required, nodeConfig } = require('./workflow-nodes.cjs');
const { hostName, safeHeader } = require('./workflow-http.cjs');

function graphNode(id, type, label, x, y, config) {
  return { id, type, label, x, y, config: { ...nodeConfig(type), ...config } };
}

function example() {
  return {
    nodes: [
      graphNode('start', 'input', '用户问题', 36, 215),
      graphNode('greet', 'condition', '问候分支', 290, 215, { right: '你好' }),
      graphNode('welcome', 'template', '小璟问候', 552, 34, { template: '您好，我是小璟。可以帮您查询酒店资料。' }),
      graphNode('search', 'knowledge', '检索酒店资料', 552, 286),
      graphNode('found', 'condition', '有匹配资料', 810, 286, { left: '{{nodes.search.count}}', operator: 'greater', right: '0' }),
      graphNode('answer', 'output', '返回有来源的答复', 1065, 211, { template: '{{nodes.search.text}}' }),
      graphNode('fallback', 'output', '暂无匹配时提示', 1065, 408, { template: '目前没有查到相关酒店资料。可换一种问法，或直接联系酒店前台。' }),
      graphNode('hello', 'output', '返回问候', 810, 34),
    ],
    edges: [
      ['start', 'next', 'greet'], ['greet', 'true', 'welcome'], ['greet', 'false', 'search'], ['welcome', 'next', 'hello'],
      ['search', 'next', 'found'], ['found', 'true', 'answer'], ['found', 'false', 'fallback'],
    ].map(([from, port, to]) => ({ from, port, to })),
  };
}

function blank() {
  return { nodes: [graphNode('start', 'input', '开始', 40, 100), graphNode('finish', 'output', '输出', 780, 100)], edges: [] };
}

const summary = flow => ({ id: flow.id, name: flow.name, revision: flow.revision, example: flow.example,
  published: flow.published ? { version: flow.published.version, at: flow.published.at } : null,
  verified: flow.verified === flow.revision });

function openWorkflows(path, secret) {
  const key = createHash('sha256').update('voicecare-flow-credential\0').update(secret).digest();
  let data;
  function get() {
    if (data) return data;
    try { data = JSON.parse(readFileSync(path, 'utf8')); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      data = { flows: {}, credentials: {} };
      const flow = { id: 'xiaojing-example', name: '小璟客服示例', revision: randomUUID(), graph: example(), example: true };
      data.flows[flow.id] = flow;
    }
    return data;
  }
  function save(next) {
    const content = JSON.stringify(next);
    required(Buffer.byteLength(content) <= 10 * 1024 * 1024, '工作区已达到容量上限。', 409);
    const temporary = path + '.new';
    writeFileSync(temporary, content, { mode: 0o600 });
    renameSync(temporary, path);
    data = next;
  }
  function find(id) {
    const { flows } = get();
    required(Object.hasOwn(flows, id), '没有找到该工作流。', 404);
    return flows[id];
  }
  function update(flow) {
    const current = get();
    save({ ...current, flows: { ...current.flows, [flow.id]: flow } });
    return expose(flow);
  }
  function expose(flow) { return { ...summary(flow), graph: flow.graph }; }
  function title(name) {
    required(typeof name === 'string' && name.trim() && name.trim().length <= 80, '工作流名称须为 1 到 80 字。');
    return name.trim();
  }
  function same(flow, revision) {
    required(flow.revision === revision, '草稿已更新，请重新打开后再操作。', 409);
  }
  function allowed(flow) { required(!flow.example, '请先复制这套示例。', 409); }
  return {
    list: () => Object.values(get().flows).map(summary),
    get: id => expose(find(id)),
    create({ name, clone }) {
      required(Object.keys(get().flows).length < 70, '工作区已达到工作流数量上限。', 409);
      return update({ id: randomUUID(), name: title(name), revision: randomUUID(),
        graph: clone ? find(clone).graph : blank() });
    },
    save(id, { name, graph, revision }) {
      const flow = find(id);
      allowed(flow); same(flow, revision);
      return update({ ...flow, name: title(name), graph: checkGraph(graph), revision: randomUUID(), verified: null });
    },
    snapshot(id, mode, revision) {
      const flow = find(id);
      if (mode === 'published') {
        required(flow.published, '请先发布工作流。', 409);
        return { graph: flow.published.graph, version: flow.published.version };
      }
      same(flow, revision);
      return { graph: flow.graph, version: flow.revision };
    },
    verify(id, revision) {
      const flow = find(id);
      if (!flow.example && flow.revision === revision && flow.verified !== revision) update({ ...flow, verified: revision });
    },
    publish(id, revision) {
      const flow = find(id);
      allowed(flow); same(flow, revision);
      required(flow.verified === revision, '请先成功运行当前草稿。', 409);
      if (flow.published?.revision === revision) return expose(flow);
      return update({ ...flow, published: { revision, version: (flow.published?.version || 0) + 1,
        graph: flow.graph, at: new Date().toISOString() } });
    },
    credentials() {
      return Object.values(get().credentials).map(({ id, label, host, header }) => ({ id, label, host, header }));
    },
    credential({ label, host, header, value }) {
      required(typeof host === 'string' && hostName.test(host), '请输入凭据绑定的公网域名。');
      required(typeof header === 'string' && (header.toLowerCase() === 'authorization' || safeHeader(header)), '凭据请求头不受支持。');
      required(typeof value === 'string' && value.length >= 4 && value.length <= 2000 && /^[\x21-\x7e]+$/.test(value),
        '凭据须为 4 到 2000 个可打印 ASCII 字符，且不包含空格。');
      const current = get();
      required(Object.keys(current.credentials).length < 40, '工作区已达到凭据数量上限。', 409);
      const id = randomUUID(), iv = randomBytes(12);
      const meta = { id, label: title(label), host: host.toLowerCase(), header };
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      cipher.setAAD(Buffer.from(JSON.stringify(meta)));
      const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
      const entry = { ...meta, iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), value: encrypted.toString('base64') };
      save({ ...current, credentials: { ...current.credentials, [id]: entry } });
      return meta;
    },
    readCredential(id) {
      const { credentials } = get();
      if (!Object.hasOwn(credentials, id)) return null;
      const { value, iv, tag, ...meta } = credentials[id];
      const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
      decipher.setAAD(Buffer.from(JSON.stringify(meta)));
      decipher.setAuthTag(Buffer.from(tag, 'base64'));
      const secret = Buffer.concat([decipher.update(Buffer.from(value, 'base64')), decipher.final()]).toString('utf8');
      return { ...meta, secret };
    },
  };
}

module.exports = { openWorkflows };
