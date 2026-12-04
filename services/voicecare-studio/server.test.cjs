'use strict';

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { mkdtempSync, rmSync } = require('node:fs');
const { createServer } = require('node:http');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const { createStudio, openState } = require('./server.cjs');
const { createGateway, loadConfig } = require('../voicecare/server.cjs');
const { openStore } = require('../voicecare/store.cjs');

async function listen(t, server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

async function request(url, payload, headers = {}) {
  const response = await fetch(url, payload === undefined ? { headers } : {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  });
  return { status: response.status, body: await response.json() };
}

test('an editor can verify and publish a saved workflow, and existing APK requests move only on publish', async t => {
  const draft = { id: randomUUID(), locked: false, data: { nodes: [{ id: 'chat', sentence: '初始回复' }], edges: [] } };
  const saved = new Map();
  const langflow = await listen(t, createServer(async (req, res) => {
    const key = req.headers['x-api-key'];
    const id = req.url.split('/').at(-1);
    let value;
    if (key === 'draft-key' && id === draft.id && req.method === 'GET') value = draft;
    if (key === 'release-key' && req.method === 'GET') value = saved.get(id);
    if (key === 'release-key' && req.method === 'POST') {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const input = JSON.parse(Buffer.concat(chunks));
      if (req.url.endsWith('/flows/')) {
        value = { ...input, id: randomUUID() };
        saved.set(value.id, value);
      } else if (req.url.endsWith(`/run/${id}`) && saved.has(id)) {
        const text = saved.get(id).data.nodes[0].sentence;
        value = { session_id: input.session_id, outputs: [{ outputs: [{ results: { message: { text } } }] }] };
      }
    }
    res.writeHead(value ? 200 : 404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(value || {}));
  }));
  const directory = mkdtempSync(join(tmpdir(), 'voicecare-studio-'));
  const statePath = join(directory, 'releases.json');
  const state = openState(statePath);
  const store = openStore(join(directory, 'gateway.sqlite'));
  t.after(() => { store.close(); rmSync(directory, { recursive: true, force: true }); });
  const origin = 'https://editor.test';
  const routeId = randomUUID();
  const relayKey = randomUUID(), proxyKey = randomUUID();
  const studio = await listen(t, createStudio({ langflow, origin, routeId, relayKey, proxyKey,
    editor: 'classmate', draftId: draft.id, draftKey: 'draft-key', releaseKey: 'release-key' }, state));
  const area = `${studio}/voicecare-studio/api/`;
  const editor = { 'x-voicecare-editor': 'classmate', 'x-voicecare-proxy-key': proxyKey, Origin: origin };
  const run = question => request(`${area}check`, question, editor);
  const publish = id => request(`${area}publish`, { id }, editor);
  assert.equal((await request(`${area}status`)).status, 401);
  assert.equal((await request(`${area}status`, undefined, { 'x-voicecare-editor': 'classmate' })).status, 401);
  assert.equal((await request(`${area}status`, undefined, { ...editor, 'x-voicecare-editor': 'other' })).status, 401);
  assert.equal((await request(`${area}check`, {}, { ...editor, Origin: 'https://other.test' })).status, 403);
  assert.equal((await publish()).status, 409);
  assert.equal((await request(`${studio}/voicecare-live/api/v1/run/${routeId}`, {})).status, 401);
  const config = loadConfig({ LANGFLOW_BASE_URL: `${studio}/voicecare-live`, LANGFLOW_API_KEY: relayKey,
    LANGFLOW_FLOW_ID: routeId, VOICECARE_GUEST_ACCESS: 'true' });
  const gateway = await listen(t, createGateway(config, store));
  const guest = await request(`${gateway}/api/v1/guest`, {});
  const chat = (sessionId = null) => request(`${gateway}/api/v1/chat`, {
    message: '当前回复是什么？', sessionId, requestId: randomUUID(),
  }, { Authorization: `Bearer ${guest.body.deviceToken}` });

  const first = await run({ question: '启动验证', expected: '初始' });
  assert.equal(first.body.answer, '初始回复');
  assert.equal((await publish(first.body.release.id)).status, 200);
  const before = await chat();
  assert.equal(before.body.answer, '初始回复');

  draft.data.nodes[0].sentence = '已改草稿';
  const rejected = await run({ question: '问候', expected: '不匹配' });
  assert.deepEqual(rejected.body, { answer: '已改草稿', release: null });
  const pending = await run({ question: '问候', expected: '已改草稿' });
  draft.data.nodes[0].sentence = '最终新版';
  assert.equal((await publish(pending.body.release.id)).status, 409);
  assert.equal((await chat()).body.answer, '初始回复');

  const latest = await run({ question: '问候', expected: '最终新版' });
  assert.equal((await publish(latest.body.release.id)).status, 200);
  assert.equal((await publish(latest.body.release.id)).status, 200);
  const after = await chat(before.body.sessionId);
  assert.equal(after.body.answer, '最终新版');
  assert.equal(after.body.sessionId, before.body.sessionId);
  assert.equal(openState(statePath).get().active.id, latest.body.release.id);
});
