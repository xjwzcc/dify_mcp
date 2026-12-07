'use strict';

const get = name => document.getElementById(name);
const form = get('check');
const run = form.querySelector('button');
const publish = get('publish');
const status = get('status');
let verified = null;

const errors = {
  draft_needs_check: '草稿已更新或上次验证已过期，请重新运行验证。',
  invalid_draft: '请保存一个可编辑的 Langflow 工作流。',
  invalid_graph: '草稿没有可执行的节点和连接。',
  invalid_snapshot: '无法锁定当前工作流，请检查节点后重试。',
  invalid_flow_reply: '流程需要返回一条聊天回复，请检查 Chat Output 节点。',
  langflow_error: '工作流执行失败，请用 Langflow Playground 检查节点错误。',
  operation_in_progress: '已有操作正在执行，请稍后再试。',
};

async function request(path, body) {
  const response = await fetch(`./api/${path}`, body ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  } : undefined);
  const data = await response.json();
  if (!response.ok) throw new Error(errors[data.error] || '请求失败，请重试。');
  return data;
}

function setActive(release) {
  get('active').textContent = release ? `线上版本 ${release.id}` : '尚未发布工作流';
}

function setBusy(busy) {
  run.disabled = busy;
  publish.disabled = busy || !verified;
}

request('status').then(data => {
  get('editor').href = data.draft;
  get('editor').hidden = false;
  setActive(data.active);
  verified = data.verified;
  setBusy(false);
}).catch(error => { status.textContent = error.message; });

form.addEventListener('submit', async event => {
  event.preventDefault();
  verified = null;
  setBusy(true);
  status.textContent = '正在运行已保存的草稿…';
  get('result').hidden = true;
  try {
    const data = await request('check', { question: get('question').value, expected: get('expected').value });
    get('answer').textContent = data.answer;
    get('result').hidden = false;
    verified = data.release;
    status.textContent = verified ? '验证通过，可以发布。' : '回复与预期不符。修改草稿后再试。';
  } catch (error) { status.textContent = error.message; }
  finally { setBusy(false); }
});

publish.addEventListener('click', async () => {
  if (!verified) return;
  setBusy(true);
  status.textContent = '正在发布…';
  try {
    setActive(await request('publish', { id: verified.id }));
    status.textContent = '发布成功，新提问将使用此版本。';
  } catch (error) { status.textContent = error.message; }
  finally { verified = null; setBusy(false); }
});

document.addEventListener('draft-saved', () => {
  verified = null;
  publish.disabled = true;
  status.textContent = '草稿有更新，请重新验证后发布。';
});
