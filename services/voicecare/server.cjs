'use strict';

const { createServer } = require('node:http');
const { mkdirSync, writeFileSync } = require('node:fs');
const { dirname, resolve } = require('node:path');
const { openStore } = require('./store.cjs');

const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const SECRET = /^[\w-]{43}$/;
const REQUEST_LIMIT = 16_384;

class HttpError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') throw new HttpError(415, 'expected_json');
  if (Number(req.headers['content-length']) > REQUEST_LIMIT) throw new HttpError(413, 'body_too_large');
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > REQUEST_LIMIT) throw new HttpError(413, 'body_too_large');
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch {
    // The API uses the same error for malformed JSON and values that are not objects.
  }
  throw new HttpError(400, 'invalid_json');
}

function isUuid(value) {
  return typeof value === 'string' && UUID.test(value);
}

function chatInput({ message, sessionId = null, requestId }) {
  if (typeof message !== 'string' || !message.trim() || message.length > 2000) throw new HttpError(400, 'invalid_message');
  if (sessionId !== null && !isUuid(sessionId)) throw new HttpError(400, 'invalid_session_id');
  if (!isUuid(requestId)) throw new HttpError(400, 'invalid_request_id');
  return { message: message.trim(), sessionId: sessionId?.toLowerCase() ?? null, requestId: requestId.toLowerCase() };
}

async function runFlow(config, message, sessionId) {
  const signal = AbortSignal.timeout(config.timeoutMs);
  try {
    const response = await fetch(config.chatUrl, {
      method: 'POST',
      headers: { 'x-api-key': config.langflowKey, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        input_value: message, input_type: 'chat', output_type: 'chat', session_id: sessionId,
      }),
      redirect: 'error',
      signal,
    });
    if (!response.ok || !response.headers.get('content-type')?.startsWith('application/json')) {
      await response.body?.cancel();
      throw new HttpError(502, 'upstream_error');
    }
    const data = await response.json();
    const messages = data.outputs?.flatMap(group => group.outputs || [])
      .map(output => output.results?.message?.text).filter(value => typeof value === 'string' && value.trim());
    if (data.session_id !== sessionId || messages?.length !== 1) throw new HttpError(502, 'invalid_upstream_reply');
    return messages[0].trim();
  } catch (error) {
    if (signal.aborted) throw new HttpError(504, 'upstream_outcome_unknown');
    if (error instanceof HttpError) throw error;
    throw new HttpError(502, 'upstream_error');
  }
}

function createGateway(config, store) {
  return createServer({ requestTimeout: 20_000, headersTimeout: 10_000 }, async (req, res) => {
    try {
      if (req.method === 'GET' && req.url === '/healthz') return json(res, 200, { ok: true });
      if (config.guestAccess && req.method === 'POST' && req.url === '/api/v1/guest') {
        await readJson(req);
        return json(res, 201, store.createDevice());
      }
      if (req.method === 'POST' && req.url === '/api/v1/activate') {
        const { activationCode } = await readJson(req);
        const device = typeof activationCode === 'string' && SECRET.test(activationCode) && store.activate(activationCode);
        if (!device) throw new HttpError(401, 'invalid_activation_code');
        return json(res, 201, device);
      }
      if (req.method !== 'POST' || req.url !== '/api/v1/chat') throw new HttpError(404, 'not_found');
      const token = /^Bearer ([\w-]{43})$/i.exec(req.headers.authorization || '')?.[1];
      const deviceId = token && store.deviceForToken(token);
      if (!deviceId) throw new HttpError(401, 'invalid_device_token');
      const input = chatInput(await readJson(req));
      const { requestId } = input;
      const request = store.start(deviceId, input, config);
      if (request.error) return json(res, request.status, { error: request.error, requestId });
      if (request.body) return json(res, request.status, request.body);
      const { sessionId } = request;
      let answer;
      try {
        answer = await runFlow(config, input.message, sessionId);
      } catch (error) {
        const body = { error: error.message, requestId };
        store.finish(deviceId, requestId, error.status, body);
        return json(res, error.status, body);
      }
      const body = { answer, sessionId, requestId };
      store.finish(deviceId, requestId, 200, body);
      return json(res, 200, body);
    } catch (error) {
      req.resume();
      if (error instanceof HttpError) return json(res, error.status, { error: error.message });
      console.error('VoiceCare gateway internal error', error.code || error.name);
      return json(res, 500, { error: 'internal_error' });
    }
  });
}

function boundedInteger(value, fallback, min, max) {
  const result = Number(value ?? fallback);
  if (!Number.isInteger(result) || result < min || result > max) throw new Error('Invalid numeric gateway setting');
  return result;
}

function loadConfig(env) {
  const langflowKey = env.LANGFLOW_API_KEY?.trim();
  if (!env.LANGFLOW_BASE_URL || !langflowKey || !isUuid(env.LANGFLOW_FLOW_ID)) {
    throw new Error('LANGFLOW_BASE_URL, LANGFLOW_API_KEY and a LANGFLOW_FLOW_ID UUID are required');
  }
  const base = new URL(env.LANGFLOW_BASE_URL);
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) throw new Error('Invalid LANGFLOW_BASE_URL');
  base.pathname = `${base.pathname.replace(/\/+$/, '')}/api/v1/run/${env.LANGFLOW_FLOW_ID}`;
  return {
    langflowKey, chatUrl: base, host: env.VOICECARE_HOST || '127.0.0.1',
    guestAccess: env.VOICECARE_GUEST_ACCESS === 'true',
    port: boundedInteger(env.VOICECARE_PORT, 18081, 1, 65_535),
    timeoutMs: boundedInteger(env.VOICECARE_TIMEOUT_MS, 45_000, 1_000, 55_000),
    rateLimit: boundedInteger(env.VOICECARE_RATE_LIMIT, 12, 1, 60),
  };
}

if (require.main === module) {
  const [command, argument] = process.argv.slice(2);
  if (command && !(['issue', 'revoke'].includes(command) && argument)) {
    process.stderr.write('Usage: node server.cjs [issue <new-code-file> | revoke <deviceId>]\n');
    process.exit(1);
  }
  const config = command ? null : loadConfig(process.env);
  const dbPath = resolve(process.env.VOICECARE_DB || 'data/voicecare.sqlite');
  process.umask(0o077);
  mkdirSync(dirname(dbPath), { recursive: true, mode: 0o700 });
  const store = openStore(dbPath);
  if (command === 'issue') {
    store.issueCode(code => writeFileSync(argument, `${code}\n`, { flag: 'wx', mode: 0o600 }));
    store.close();
  } else if (command === 'revoke') {
    process.exitCode = store.revoke(argument) ? 0 : 1;
    store.close();
  } else {
    const server = createGateway(config, store);
    server.listen(config.port, config.host, () => console.log(`VoiceCare gateway listening on ${config.host}:${config.port}`));
    const stop = () => server.close(() => store.close());
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  }
}

module.exports = { createGateway, loadConfig };
