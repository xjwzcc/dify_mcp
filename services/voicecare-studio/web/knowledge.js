'use strict';

const get = name => document.getElementById(name);
const form = get('upload');
const submit = form.querySelector('button');
const status = get('status');
const file = get('file');
const category = get('category');
const labels = Object.fromEntries(Array.from(category.options, option => [option.value, option.textContent]));
let overview, progress, polling;

function showList(id, lines, empty) {
  get(id).replaceChildren(...(lines.length ? lines : [empty]).map(line => {
    const item = document.createElement('li');
    item.textContent = line;
    return item;
  }));
}

function render() {
  if (!overview) return;
  showList('documents', overview.documents.map(row => {
    const indexed = progress?.indexed[row.id];
    const state = indexed === row.chunks ? '已索引' : indexed === undefined && !progress ? '索引状态未知' : `索引 ${indexed || 0}/${row.chunks}`;
    return `${row.title} · ${labels[row.category]} · ${row.chunks} 段 · ${state}`;
  }), '暂未导入资料');
  showList('feedback', overview.feedback.map(row =>
    `${row.time.replace('T', ' ').slice(0, 16)} · ${row.category} · ${row.description}`), '暂无反馈');
}

async function request(path, input) {
  const response = await fetch('./api/knowledge' + path, input ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
  } : undefined);
  const data = await response.json();
  if (!response.ok) {
    const errors = {
      invalid_knowledge_file: '文件内容有误，请检查 UTF-8 编码或 FAQ JSON 格式。',
      unsupported_knowledge_file: '请选择 TXT、MD 或 JSON 文件。',
      knowledge_capacity: '资料已达到容量上限，请用较小的同名文件更新。',
      retrieval_unavailable: '检索服务暂不可用，请稍后重试。',
      storage_unavailable: 'OSS 暂时无法确认保存，请稍后重试。',
    };
    throw new Error(errors[data.error] || '资料请求失败，请重试。');
  }
  return data;
}

async function refreshIndex() {
  clearTimeout(polling);
  try {
    progress = await request('/index');
    const state = progress.state === 'error' ? '索引暂时失败，系统会重试'
      : progress.state === 'ready' ? `已索引 ${progress.ready} 段` : `正在索引 ${progress.ready}/${progress.total} 段`;
    get('index-state').textContent = progress.storage === 'oss' ? `私有 OSS · ${state}` : state;
    if (progress.state !== 'ready') polling = setTimeout(refreshIndex, 2500);
  } catch {
    progress = null;
    get('index-state').textContent = '索引服务暂不可用';
    polling = setTimeout(refreshIndex, 5000);
  }
  render();
}

request('').then(data => {
  overview = data;
  render();
  refreshIndex();
}).catch(error => { status.textContent = error.message; }).finally(() => { submit.disabled = false; });

form.addEventListener('submit', async event => {
  event.preventDefault();
  const chosen = file.files[0];
  if (!chosen) return;
  if (chosen.size > 145 * 1024) { status.textContent = '文件超过 145 KiB，请先拆分。'; return; }
  submit.disabled = true;
  status.textContent = '正在导入…';
  try {
    overview = await request('', { filename: chosen.name, category: category.value, contents: await chosen.text() });
    file.value = '';
    status.textContent = '导入成功，系统会自动生成向量索引。';
    await refreshIndex();
  } catch (error) { status.textContent = error.message; }
  finally { submit.disabled = false; }
});

get('search').addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.currentTarget.querySelector('button');
  const result = get('hits');
  result.replaceChildren();
  button.disabled = true;
  get('search-status').textContent = '正在检索…';
  try {
    const data = await request('/search', { query: get('query').value, category: get('scope').value,
      mode: get('mode').value, limit: get('limit').valueAsNumber, minimum: get('minimum').valueAsNumber });
    const pending = data.index.state === 'ready' ? '' : ' 向量索引尚未完成，可稍后重试。';
    get('search-status').textContent = (data.results.length ? `命中 ${data.results.length} 段。` : '没有匹配的段落。') + pending;
    for (const row of data.results) {
      const item = document.createElement('li');
      const title = document.createElement('h3');
      title.textContent = `${row.title} · 第 ${row.segment} 段`;
      const info = document.createElement('p');
      info.className = 'hit-meta';
      const routes = row.matched_by.map(mode => mode === 'keyword' ? '关键词' : '语义').join(' + ');
      info.textContent = [labels[row.category], routes, row.semantic_score === null ? '' : `语义相似度 ${row.semantic_score.toFixed(3)}`,
        row.matched_by.includes('keyword') ? `关键词得分 ${row.keyword_score}` : ''].filter(Boolean).join(' · ');
      const body = document.createElement('p');
      body.className = 'hit-content';
      body.textContent = row.text;
      item.append(title, info, body);
      result.append(item);
    }
  } catch (error) { get('search-status').textContent = error.message; }
  finally { button.disabled = false; }
});
