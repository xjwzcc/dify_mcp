'use strict';

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { mkdtempSync, rmSync } = require('node:fs');
const { createServer } = require('node:http');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const { createGateway, loadConfig } = require('./server.cjs');
const { openStore } = require('./store.cjs');

async function listen(t, server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

async function setup(t, respond, env = {}) {
  const upstreamKey = randomUUID();
  const flowId = randomUUID();
  const calls = [];
  const upstream = await listen(t, createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks));
    calls.push({ path: req.url, apiKey: req.headers['x-api-key'], body });
    respond(req, res, body);
  }));
  const directory = mkdtempSync(join(tmpdir(), 'voicecare-gateway-'));
  const path = join(directory, 'gateway.sqlite');
  const store = openStore(path);
  const config = loadConfig({ LANGFLOW_BASE_URL: `${upstream}/`, LANGFLOW_API_KEY: upstreamKey,
    LANGFLOW_FLOW_ID: flowId, VOICECARE_TIMEOUT_MS: '1000', ...env });
  const base = await listen(t, createGateway(config, store));
  t.after(() => {
    store.close();
    rmSync(directory, { recursive: true, force: true });
  });
  async function post(route, body, token) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`${base}${route}`, { method: 'POST', headers, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  }
  async function activate() {
    let code;
    store.issueCode(value => { code = value; });
    const result = await post('/api/v1/activate', { activationCode: code });
    assert.equal(result.status, 201);
    assert.equal((await post('/api/v1/activate', { activationCode: code })).status, 401);
    return result.body;
  }
  return { store, path, upstreamKey, flowId, calls, post, activate };
}

test('VoiceCare activates a device, keeps its Langflow session and replays a request without double submission', async t => {
  const { store, path, upstreamKey, flowId, calls, post, activate } = await setup(t, (_req, res, body) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ session_id: body.session_id, outputs: [{ outputs: [{
      results: { message: { text: `答复 ${body.input_value}` } },
    }] }] }));
  });
  const { deviceId, deviceToken } = await activate();
  const other = await activate();
  assert.equal((await post('/api/v1/guest', {})).status, 404);
  const first = { message: '  能退吗？ ', sessionId: null, requestId: randomUUID() };
  assert.equal((await post('/api/v1/chat', first)).status, 401);
  const reply = await post('/api/v1/chat', first, deviceToken);
  assert.equal(reply.status, 200);
  assert.equal(reply.body.answer, '答复 能退吗？');
  assert.deepEqual(await post('/api/v1/chat', first, deviceToken), reply);
  assert.equal((await post('/api/v1/chat', { ...first, message: '另一个问题' }, deviceToken)).status, 409);
  assert.deepEqual(calls, [{ path: `/api/v1/run/${flowId}`, apiKey: upstreamKey, body: {
    input_value: '能退吗？', input_type: 'chat', output_type: 'chat', session_id: reply.body.sessionId,
  } }]);

  const second = { message: '拆封了呢？', sessionId: reply.body.sessionId, requestId: randomUUID() };
  assert.equal((await post('/api/v1/chat', second, other.deviceToken)).status, 404);
  const followUp = await post('/api/v1/chat', second, deviceToken);
  assert.equal(followUp.status, 200);
  assert.equal(followUp.body.sessionId, reply.body.sessionId);
  assert.equal(calls[1].body.session_id, reply.body.sessionId);
  const reopened = openStore(path);
  assert.equal(reopened.deviceForToken(deviceToken), deviceId);
  assert.equal(reopened.start(deviceId, second, {}).body.answer, followUp.body.answer);
  reopened.close();

  assert.equal(store.revoke(deviceId), true);
  assert.equal((await post('/api/v1/chat', second, deviceToken)).status, 401);
});

test('open guest access issues isolated tokens without an activation code', async t => {
  const { calls, post } = await setup(t, (_req, res, body) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ session_id: body.session_id, outputs: [{ outputs: [{
      results: { message: { text: '试用答复' } },
    }] }] }));
  }, { VOICECARE_GUEST_ACCESS: 'true' });
  const first = await post('/api/v1/guest', {});
  const other = await post('/api/v1/guest', {});
  assert.equal(first.status, 201);
  assert.equal(other.status, 201);
  assert.notEqual(first.body.deviceToken, other.body.deviceToken);
  const request = { message: '退款怎么查？', requestId: randomUUID() };
  const reply = await post('/api/v1/chat', request, first.body.deviceToken);
  assert.equal(reply.status, 200);
  assert.deepEqual(await post('/api/v1/chat', request, first.body.deviceToken), reply);
  assert.equal((await post('/api/v1/chat', { ...request, sessionId: reply.body.sessionId }, other.body.deviceToken)).status, 404);
  assert.equal(calls.length, 1);
});

test('a duplicate in flight and a retry after a gateway timeout produce only one upstream request', async t => {
  const received = Promise.withResolvers();
  const { calls, post, activate } = await setup(t, (req, res) => {
    res.on('close', () => req.socket.destroy());
    received.resolve();
  });
  const { deviceToken } = await activate();
  const input = { message: '超时测试', requestId: randomUUID() };
  const first = post('/api/v1/chat', input, deviceToken);
  await received.promise;
  assert.equal((await post('/api/v1/chat', input, deviceToken)).body.error, 'request_in_progress');
  const timedOut = await first;
  assert.equal(timedOut.status, 504);
  assert.equal(timedOut.body.error, 'upstream_outcome_unknown');
  assert.deepEqual(await post('/api/v1/chat', input, deviceToken), timedOut);
  assert.equal(calls.length, 1);
});
