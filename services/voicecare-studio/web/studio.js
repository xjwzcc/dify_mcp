'use strict';

const get = name => document.getElementById(name);
const form = get('check');
const run = form.querySelector('button');
const publish = get('publish');
const status = get('status');
let verified = null;
let ready = false, dirty = false, saving = false, busy = false, releaseLoaded = false, revision = 0;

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
  get('release-info').dataset.live = String(Boolean(release));
  get('active').textContent = release ? `线上运行中 · ${release.id.slice(0, 8)}` : '尚未发布';
  get('active-id').textContent = release?.id || '暂无版本';
  const publishedAt = release?.publishedAt ? new Date(release.publishedAt) : null;
  const hasDate = publishedAt !== null && Number.isFinite(publishedAt.getTime());
  get('time-label').hidden = get('active-time').hidden = !hasDate;
  get('active-time').textContent = hasDate ? new Intl.DateTimeFormat('zh-CN', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Shanghai',
  }).format(publishedAt) : '';
}

function controls() {
  run.disabled = !ready || !releaseLoaded || saving || busy;
  publish.disabled = run.disabled || dirty || !verified;
}

function selectPanel(mode) {
  for (const id of ['preview', 'release']) {
    get(id + '-tab').setAttribute('aria-pressed', String(id === mode));
    get(id + '-panel').hidden = id !== mode;
  }
}

function note(text, state = '') {
  status.textContent = text;
  status.dataset.state = state;
}

for (const id of ['preview', 'release']) {
  get(id + '-tab').addEventListener('click', () => selectPanel(id));
}

request('status').then(data => {
  get('editor').href = data.draft;
  get('editor').hidden = false;
  setActive(data.active);
  if (revision === 0) verified = data.verified;
  if (verified) note('已有通过验证的草稿，可以发布。', 'success');
  releaseLoaded = true;
  controls();
}).catch(error => {
  get('active').textContent = '线上状态暂不可用';
  note(error.message, 'error');
});

document.addEventListener('hotel-draft-state', event => {
  ({ ready, dirty, saving } = event.detail);
  controls();
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (run.disabled) return;
  if (dirty) { note('请先保存草稿，再运行发布前验证。', 'error'); return; }
  const checked = revision;
  verified = null;
  busy = true;
  controls();
  note('正在验证已保存的草稿…');
  get('result').hidden = true;
  try {
    const data = await request('check', { question: get('question').value, expected: get('expected').value });
    if (checked !== revision) return;
    get('answer').textContent = data.answer;
    get('result').hidden = false;
    verified = data.release;
    note(verified ? '验证通过，可以发布。' : '回复与预期不符。修改草稿后再试。', verified ? 'success' : 'error');
  } catch (error) { if (checked === revision) note(error.message, 'error'); }
  finally { busy = false; controls(); }
});

publish.addEventListener('click', async () => {
  if (publish.disabled) return;
  busy = true;
  controls();
  note('正在发布…');
  try {
    setActive(await request('publish', { id: verified.id }));
    note('发布成功，新提问将使用此版本。', 'success');
  } catch (error) { note(error.message, 'error'); }
  finally { verified = null; busy = false; controls(); }
});

document.addEventListener('draft-saved', () => {
  revision++;
  verified = null;
  controls();
  note('草稿已更新，发布前需要重新验证。');
});
