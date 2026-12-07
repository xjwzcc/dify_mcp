'use strict';

const { lookup } = require('node:dns/promises');
const https = require('node:https');
const { BlockList } = require('node:net');
const { interpolate, asText, parsed, required, WorkflowError, isObject } = require('./workflow-nodes.cjs');

const restricted = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
]) restricted.addSubnet(network, prefix, 'ipv4');

const hostName = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/i;
const headerName = /^[a-zA-Z][a-zA-Z0-9-]{0,63}$/;
const deniedHeaders = new Set(['host', 'connection', 'cookie', 'set-cookie', 'authorization', 'proxy-authorization',
  'content-length', 'transfer-encoding', 'upgrade', 'forwarded', 'origin', 'referer', 'te', 'trailer', 'keep-alive']);

function safeHeader(name) {
  const lower = name.toLowerCase();
  return headerName.test(name) && !deniedHeaders.has(lower) && !lower.startsWith('x-forwarded-')
    && !lower.startsWith('sec-') && !lower.startsWith('proxy-');
}

function destination(template, vars) {
  required(/^https:\/\/[^/?#{}\\\s]+(?:[/?#]|$)/i.test(template), '请填写固定域名的公网 HTTPS 地址。变量可用于路径和查询参数。');
  let url;
  try { url = new URL(interpolate(template, vars, value => encodeURIComponent(asText(value)))); }
  catch { throw new WorkflowError('HTTPS 地址格式无效。'); }
  required(url.protocol === 'https:' && hostName.test(url.hostname) && !url.port && !url.username && !url.password && !url.hash,
    'HTTP 节点仅支持公网域名的 HTTPS 默认端口。');
  return url;
}

async function publicAddress(hostname, resolve = lookup) {
  let addresses;
  try { addresses = await resolve(hostname, { all: true, family: 4 }); }
  catch { throw new WorkflowError('API 域名无法解析。', 502); }
  required(addresses.length && addresses.every(item => item.family === 4 && !restricted.check(item.address, 'ipv4')),
    'API 域名必须解析到公网地址。');
  return addresses[0].address;
}

async function requestHttps(url, request, signal) {
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(6500)]);
  let abort;
  const address = await Promise.race([
    publicAddress(url.hostname),
    new Promise((_, reject) => {
      abort = () => reject(new WorkflowError('API 请求超时。', 504));
      if (timeout.aborted) abort();
      else timeout.addEventListener('abort', abort, { once: true });
    }),
  ]).finally(() => timeout.removeEventListener('abort', abort));
  return new Promise((resolve, reject) => {
    // Reuse the validated address for the connection while preserving the TLS hostname.
    const options = { ...request, agent: false, signal: timeout, servername: url.hostname,
      lookup: (_host, opts, cb) => opts.all ? cb(null, [{ address, family: 4 }]) : cb(null, address, 4) };
    const req = https.request(url, options, res => {
      const status = res.statusCode;
      if (status >= 300 && status < 400) {
        res.destroy(); reject(new WorkflowError('API 返回了重定向，请填写最终的 HTTPS 地址。', 502)); return;
      }
      const chunks = [];
      let size = 0;
      res.on('error', reject);
      res.on('data', chunk => {
        size += chunk.length;
        if (size > 65536) { res.destroy(); reject(new WorkflowError('API 响应超过 64 KiB。', 502)); }
        else chunks.push(chunk);
      });
      res.on('end', () => resolve({ status, raw: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', error => reject(error.name === 'AbortError' ? new WorkflowError('API 请求超时。', 504) :
      new WorkflowError('无法连接 API，请检查域名和证书。', 502)));
    req.end(request.body);
  });
}

function credentialsFor(headers, id, url, read) {
  if (!id) return '';
  const entry = read(id);
  required(entry && entry.host === url.hostname, '凭据不存在或与 API 域名不匹配。');
  headers[entry.header] = entry.header.toLowerCase() === 'authorization' ? 'Bearer ' + entry.secret : entry.secret;
  return entry.secret;
}

function redactSecret(value, secret) {
  if (!secret) return value;
  if (typeof value === 'string') return value.replaceAll(secret, '[已隐藏]');
  if (Array.isArray(value)) return value.map(item => redactSecret(item, secret));
  if (isObject(value)) return Object.fromEntries(Object.entries(value).map(([key, item]) => [redactSecret(key, secret), redactSecret(item, secret)]));
  return value;
}

function decode(raw) {
  try { return JSON.parse(raw); } catch { return raw; }
}

function workflowHttp(read, transport = requestHttps) {
  return {
    async request(config, vars, signal) {
      const url = destination(config.url.trim(), vars);
      const local = parsed(config.headers || '{}', '请求头必须是 JSON 对象。');
      required(isObject(local) && Object.keys(local).length <= 16, '请求头必须是最多 16 项的 JSON 对象。');
      const headers = { accept: 'application/json, text/plain;q=0.8', 'user-agent': 'VoiceCare-Workflow/1.0' };
      for (const [name, value] of Object.entries(local)) {
        required(safeHeader(name) && typeof value === 'string', '请求头无效。鉴权请通过连接凭据配置。');
        const rendered = interpolate(value, vars);
        required(rendered.length <= 1000 && !/[\r\n\0]/.test(rendered), '请求头包含无效字符或过长。');
        headers[name.toLowerCase()] = rendered;
      }
      const secret = credentialsFor(headers, config.credential, url, read);
      const body = ['GET', 'HEAD'].includes(config.method) ? undefined : interpolate(config.body, vars);
      if (body && !headers['content-type']) headers['content-type'] = 'application/json';
      const result = await transport(url, { method: config.method, headers, body }, signal);
      return { status: result.status, body: redactSecret(decode(result.raw), secret), text: redactSecret(result.raw, secret) };
    },
    async model(config, vars, signal) {
      const url = destination(config.url.trim(), vars);
      required(!!config.credential, '请先为模型节点选择连接凭据。');
      required(/^[a-zA-Z0-9._:/-]{1,128}$/.test(config.model), '请输入有效的模型名称。');
      const headers = { 'content-type': 'application/json', accept: 'application/json', 'user-agent': 'VoiceCare-Workflow/1.0' };
      const secret = credentialsFor(headers, config.credential, url, read);
      const body = JSON.stringify({ model: config.model, max_tokens: 650, messages: [
        { role: 'system', content: interpolate(config.prompt, vars) },
        { role: 'user', content: interpolate(config.message, vars) },
      ] });
      const { status, raw } = await transport(url, { method: 'POST', headers, body }, signal);
      required(status >= 200 && status < 300, `模型返回 HTTP ${status}，请检查凭据与模型名称。`, 502);
      const value = decode(raw)?.choices?.[0]?.message?.content;
      required(typeof value === 'string' && value.trim(), '模型没有返回可用文本。', 502);
      return { text: redactSecret(value, secret) };
    },
  };
}

module.exports = { workflowHttp, hostName, safeHeader, destination, publicAddress };
