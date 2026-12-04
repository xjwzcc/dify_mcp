'use strict';

const activate = document.querySelector('#activate');
const code = document.querySelector('#code');
const chat = document.querySelector('#chat');
const send = document.querySelector('#send');
const message = document.querySelector('#message');
const sendButton = document.querySelector('#send-button');
const reset = document.querySelector('#reset');
const messages = document.querySelector('#messages');
const status = document.querySelector('#status');
const tokenKey = 'voicecare-pilot-device-token';
let token = sessionStorage.getItem(tokenKey);
let sessionId = null;
let pending = null;

const errors = {
  invalid_activation_code: '激活码无效、已使用或已过期，请领取新码。',
  invalid_device_token: '试用权限已失效，请使用新激活码。',
  request_in_progress: '上一条问题仍在处理，请稍后重试。',
  rate_limited: '提问太频繁，请稍等片刻。',
  upstream_outcome_unknown: '客服响应超时，请开启新对话后再试。',
};

function displayMode() {
  activate.hidden = Boolean(token);
  chat.hidden = !token;
}

async function post(path, body, deviceToken) {
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
  if (deviceToken) headers.Authorization = `Bearer ${deviceToken}`;
  const response = await fetch(`./api/v1/${path}`, {
    method: 'POST', headers, body: JSON.stringify(body), credentials: 'omit', redirect: 'error',
  });
  if (response.status === 429) throw new Error('rate_limited');
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

function showMessage(author, value, own = false) {
  const row = document.createElement('p');
  const label = document.createElement('strong');
  row.className = own ? 'message you' : 'message';
  label.textContent = author;
  row.append(label, value);
  messages.append(row);
  messages.scrollTop = messages.scrollHeight;
}

function newConversation() {
  sessionId = null;
  pending = null;
  messages.replaceChildren();
  message.value = '';
  status.textContent = '';
  sendButton.textContent = '发送';
  showMessage('VoiceCare', '你好，有什么可以帮你？');
}

activate.addEventListener('submit', async event => {
  event.preventDefault();
  const button = activate.querySelector('button');
  if (button.disabled) return;
  const activationCode = code.value.trim();
  if (!/^[\w-]{43}$/.test(activationCode)) {
    status.textContent = errors.invalid_activation_code;
    return;
  }
  button.disabled = true;
  status.textContent = '正在激活…';
  try {
    const device = await post('activate', { activationCode });
    sessionStorage.setItem(tokenKey, device.deviceToken);
    token = device.deviceToken;
    code.value = '';
    newConversation();
    displayMode();
    message.focus();
  } catch (error) {
    status.textContent = errors[error.message] || '连接失败，请稍后重试。';
  } finally {
    button.disabled = false;
  }
});

send.addEventListener('submit', async event => {
  event.preventDefault();
  const text = message.value.trim();
  if (!text || sendButton.disabled) return;
  if (!pending || pending.message !== text) {
    pending = { message: text, sessionId, requestId: crypto.randomUUID() };
    showMessage('你', text, true);
  }
  sendButton.disabled = reset.disabled = message.disabled = true;
  status.textContent = '客服正在回复…';
  try {
    const reply = await post('chat', pending, token);
    sessionId = reply.sessionId;
    pending = null;
    message.value = '';
    sendButton.textContent = '发送';
    showMessage('VoiceCare', reply.answer);
    status.textContent = '';
  } catch (error) {
    sendButton.textContent = '重试';
    if (error.message === 'invalid_device_token') {
      sessionStorage.removeItem(tokenKey);
      token = null;
      newConversation();
      displayMode();
      code.focus();
    }
    status.textContent = errors[error.message] || '暂时无法连接客服，请重试。';
  } finally {
    sendButton.disabled = reset.disabled = message.disabled = false;
    if (token) message.focus();
  }
});

reset.addEventListener('click', () => {
  newConversation();
  message.focus();
});

newConversation();
displayMode();
