'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdtempSync, rmSync, readFileSync } = require('node:fs');
const { once } = require('node:events');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createStudio } = require('./server.cjs');
const { openWorkflows } = require('./workflow-store.cjs');
const { workflowHttp, publicAddress } = require('./workflow-http.cjs');
const { execute } = require('./workflow-nodes.cjs');
const { customerTools } = require('./workflow-customer-tools.cjs');

const node = (id, type, config = {}) => ({ id, type, label: id, x: 0, y: 0, config });
const edge = (from, to, port = 'next') => ({ from, to, port });

test('generic workflows retain a tested published version after a draft edit', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'voicecare-generic-flow-'));
  const file = join(dir, 'workflows.json');
  const origin = 'https://workspace.test';
  const config = { workflowState: file, editor: 'editor', proxyKey: 'mock-proxy-value', origin, hotelData: dir };
  const server = createStudio(config, {});
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    rmSync(dir, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}/voicecare-studio/api/workflows`;
  const headers = { 'X-VoiceCare-Editor': 'editor', 'X-VoiceCare-Proxy-Key': config.proxyKey, Origin: origin, 'Content-Type': 'application/json' };
  async function request(path = '', method = 'GET', body, replace = {}) {
    const result = await fetch(base + path, { method, headers: { ...headers, ...replace },
      body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: result.status, data: await result.json() };
  }
  assert.equal((await request('', 'GET', undefined, { 'X-VoiceCare-Editor': 'guest' })).status, 401);
  assert.equal((await request('', 'POST', { name: '新工作流' }, { Origin: 'https://other.test' })).status, 403);
  const catalog = (await request()).data;
  assert.equal(catalog.flows[0].example, true);
  const examplePath = '/' + catalog.flows[0].id;
  const example = (await request(examplePath)).data;
  example.graph.nodes.find(item => item.id === 'welcome').config.template = '客服示例可编辑';
  const savedExample = await request(examplePath, 'PATCH', example);
  assert.equal(savedExample.status, 200);
  const exampleRun = await request(examplePath + '/run', 'POST',
    { mode: 'draft', revision: savedExample.data.revision, input: { question: '你好' } });
  assert.equal(exampleRun.data.outputs[0].text, '客服示例可编辑');
  const fixture = (await request('', 'POST', { name: '测试通用流程' })).data;
  const deepLink = base.replace('/api/workflows', '/workflows.html') + '?id=' + fixture.id;
  const page = await fetch(deepLink, { headers });
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /aria-current="page" href="\.\/">工作流<\/a>/);
  assert.match(html, /aria-current="page">通用画布<\/a>/);
  assert.equal((await fetch(deepLink)).status, 401);
  const branchGraph = { nodes: [
    node('start', 'input'), node('route', 'condition', { operator: 'contains', right: '你好' }),
    node('hello', 'output', { template: '甲：{{input.question}}' }), node('fallback', 'output', { template: '其他' }),
  ], edges: [edge('start', 'route'), edge('route', 'hello', 'true'), edge('route', 'fallback', 'false')] };
  const path = '/' + fixture.id;
  const draft = (await request(path, 'PATCH', { name: fixture.name, revision: fixture.revision, graph: branchGraph })).data;
  assert.equal((await request(path + '/publish', 'POST', { revision: draft.revision })).status, 409);
  const testRun = (await request(path + '/run', 'POST', { revision: draft.revision, mode: 'draft', input: { question: '你好' } })).data;
  assert.equal(testRun.outputs[0].text, '甲：你好');
  assert.equal(testRun.trace.find(item => item.id === 'fallback').status, 'skipped');
  const publication = (await request(path + '/publish', 'POST', { revision: draft.revision })).data;
  assert.equal(publication.published.version, 1);
  branchGraph.nodes[2].config.template = '乙：{{input.question}}';
  const newer = (await request(path, 'PATCH', { name: fixture.name, revision: draft.revision, graph: branchGraph })).data;
  assert.equal((await request(path, 'PATCH', { name: fixture.name, revision: draft.revision, graph: branchGraph })).status, 409);
  assert.equal((await request(path + '/run', 'POST', { revision: newer.revision, mode: 'draft', input: { question: '你好' } })).data.outputs[0].text, '乙：你好');
  assert.equal((await request(path + '/run', 'POST', { mode: 'published', input: { question: '你好' } })).data.outputs[0].text, '甲：你好');
  const reopened = openWorkflows(file, config.proxyKey);
  assert.equal(reopened.snapshot(fixture.id, 'published').graph.nodes[2].config.template, '甲：{{input.question}}');
});

test('date and time node exposes reusable values', async () => {
  const graph = { nodes: [node('start', 'input'), node('current', 'clock'),
    node('finish', 'output', { template: '{{previous.date}} {{previous.weekday}}' })],
  edges: [edge('start', 'current'), edge('current', 'finish')] };
  const result = await execute(graph, { question: '今天星期几' }, {});
  assert.match(result.outputs[0].text, /^\d{4}-\d{2}-\d{2} 星期[日一二三四五六]$/);
  assert.equal(result.trace.find(item => item.id === 'current').output.zone, 'Asia/Shanghai');
});

test('customer tool nodes return forecast, map links, handoff and scoped queue data', async () => {
  const tools = customerTools(async request => {
    const url = new URL(request.url);
    assert.equal(request.method, 'GET');
    if (url.hostname === 'geocoding-api.open-meteo.com') {
      assert.equal(url.searchParams.get('name'), '苏州, 江苏');
      return { status: 200, body: { results: [{ name: '苏州市', latitude: 31.3, longitude: 120.58 }] } };
    }
    if (url.hostname === 'api.open-meteo.com') {
      assert.equal(url.searchParams.get('latitude'), '31.3');
      return { status: 200, body: { daily: { time: ['2026-12-07', '2026-12-08'], weather_code: [3, 61],
        temperature_2m_min: [5, 6], temperature_2m_max: [12, 13], precipitation_probability_max: [10, 60] } } };
    }
    assert.equal(url.pathname, '/api/v1/accounts/10/conversations/meta');
    assert.equal(url.searchParams.get('inbox_id'), '4');
    assert.equal(request.credential, 'queue-token-ref');
    return { status: 200, body: { meta: { unassigned_count: 2, assigned_count: 3, all_count: 5 }, extra: 'not returned' } };
  });
  async function runTool(type, config, input = {}) {
    const graph = { nodes: [node('start', 'input'), node('tool', type, config), node('finish', 'output')],
      edges: [edge('start', 'tool'), edge('tool', 'finish')] };
    const result = await execute(graph, input, tools);
    assert.equal(result.ok, true, result.error);
    return result.trace[1].output;
  }
  const tomorrow = await runTool('weather', { day: 'tomorrow', region: '江苏' }, { city: '苏州' });
  assert.equal(tomorrow.weather, '小雨');
  assert.equal(tomorrow.rain, 60);
  const map = await runTool('map', {}, { place: '故宫 & 博物院', city: '北京' });
  assert.equal(new URL(map.url).searchParams.get('keyword'), '故宫 & 博物院');
  const link = await runTool('handoff', { url: 'https://support.example.com/start' });
  assert.equal(link.url, 'https://support.example.com/start');
  const queue = await runTool('queue', { account: '10', inbox: '4', credential: 'queue-token-ref' });
  assert.equal(queue.unassigned, 2);
  assert.equal(queue.extra, undefined);
});

test('HTTP results feed reusable JSON and output nodes while credentials stay scoped and encrypted', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'voicecare-flow-vault-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'flows.json');
  const store = openWorkflows(path, 'test-key');
  const value = 'fixture-token-never-log';
  const spec = store.credential({ label: '测试凭据', host: 'api.example.com', header: 'Authorization', value });
  assert.ok(!readFileSync(path, 'utf8').includes(value));
  assert.deepEqual(store.credentials(), [spec]);
  const tools = workflowHttp(id => store.readCredential(id), async (url, request) => {
    assert.equal(url.hostname, 'api.example.com');
    assert.equal(url.searchParams.get('q'), '电车 & 地图');
    assert.equal(request.headers.Authorization, 'Bearer ' + value);
    return { status: 200, raw: JSON.stringify({ name: '流程 API', echoed: value }) };
  });
  const graph = { nodes: [node('start', 'input'),
    node('request', 'http', { url: 'https://api.example.com/search?q={{input.question}}', credential: spec.id }),
    node('extract', 'extract'), node('finish', 'output')],
  edges: [edge('start', 'request'), edge('request', 'extract'), edge('extract', 'finish')] };
  const result = await execute(graph, { question: '电车 & 地图' }, tools);
  assert.equal(result.outputs[0].text, '流程 API');
  assert.ok(!JSON.stringify(result).includes(value));
  graph.nodes[1].config.url = 'https://other.example.com/';
  assert.match((await execute(graph, { question: '其他' }, tools)).error, /域名不匹配/);
  await assert.rejects(publicAddress('example.com', async () => [{ family: 4, address: '10.0.0.2' }]), /公网地址/);
});
