'use strict';

const get = name => document.getElementById(name);
const form = get('upload'), submit = form.querySelector('button[type="submit"]'), status = get('status');
const file = get('file'), category = get('category'), scope = get('scope');
const chunkMode = get('chunk-mode'), previewButton = get('preview-chunks');
let overview, progress, timer, activeCategory = '', detail, detailRequest = 0;
let previewRevision = 0;

function element(tag, text, style) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (style) node.className = style;
  return node;
}

function makeButton(text, action, label, kind = 'secondary') {
  const button = element('button', text, kind);
  button.type = 'button';
  if (label) button.setAttribute('aria-label', label);
  button.addEventListener('click', action);
  return button;
}

function labels() { return new Map((overview?.categories || []).map(item => [item.id, item.name])); }
function files() { return overview?.documents || []; }

const errors = {
  invalid_knowledge_file: '文件内容有误，请检查 UTF-8 编码或 FAQ JSON 格式。',
  unsupported_knowledge_file: '请选择 TXT、MD 或 JSON 文件。',
  knowledge_capacity: '资料已达到容量上限，请用较小的同名文件更新。',
  invalid_chunk_settings: '切分配置无效。分隔符须有内容，重叠不超过最大段长的一半，子段不长于父段。',
  chunk_capacity: '单个文件最多索引 350 段，请增加段落字数或拆分文件。',
  retrieval_unavailable: '索引服务暂不可用，请稍后重试。',
  storage_unavailable: '暂时无法确认保存，请稍后重试。',
  duplicate_category: '这个分类名称已经存在。',
  invalid_category: '分类名称须为 1 至 40 字。',
  category_capacity: '可以创建的自定义分类已达到上限。',
  not_found: '没有找到该资料，请刷新文件列表。',
};

async function request(path, input) {
  const response = await fetch('./api/knowledge' + path, input ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
  } : undefined);
  const data = await response.json();
  if (!response.ok) throw new Error(errors[data.error] || data.message || '资料请求失败，请重试。');
  return data;
}

function setTab(tab) {
  for (const id of ['documents', 'search', 'guide']) {
    get(id + '-tab').setAttribute('aria-pressed', String(id === tab));
    get(id + '-panel').hidden = id !== tab;
  }
}

function keepOptions(control, choices) {
  const value = control.value;
  control.replaceChildren(...choices.map(item => new Option(item.name, item.id)));
  if (choices.some(item => item.id === value)) control.value = value;
}

function renderCategories() {
  const choices = [{ id: '', name: '全部资料' }, ...overview.categories];
  get('categories').replaceChildren(...choices.map(item => {
    const count = item.id ? files().filter(doc => doc.category === item.id).length : files().length;
    const li = element('li');
    const button = makeButton(item.name, () => {
      activeCategory = item.id;
      if (activeCategory) category.value = activeCategory;
      scope.value = activeCategory;
      closeDetail();
      renderCategories();
      renderDocuments();
    }, undefined, '');
    button.setAttribute('aria-pressed', String(activeCategory === item.id));
    const number = element('span', count, 'category-count'); number.setAttribute('aria-hidden', 'true');
    button.append(number); li.append(button);
    return li;
  }));
}

function indexed(doc) {
  if (!progress) return null;
  if (progress.revisions && progress.revisions[doc.id] !== doc.revision) return 0;
  return progress.indexed[doc.id] ?? 0;
}

function renderDocuments() {
  const names = labels();
  const selected = files().filter(doc => !activeCategory || doc.category === activeCategory);
  get('selected-category').textContent = names.get(activeCategory) || '全部资料';
  get('document-count').textContent = `${selected.length} 份文件`;
  const rows = selected.map(doc => {
    const row = element('tr'); row.dataset.current = String(detail?.id === doc.id);
    const title = element('td');
    title.append(makeButton(doc.title, () => openDocument(doc.id), '查看资料 ' + doc.title, ''));
    const ready = indexed(doc);
    const indexText = ready === doc.chunks ? '已索引' : ready === null ? '待确认' : `索引中 ${ready}/${doc.chunks}`;
    row.append(title, element('td', names.get(doc.category) || doc.category), element('td', doc.chunks),
      element('td', indexText, ready === doc.chunks ? 'indexed' : ''));
    return row;
  });
  if (!rows.length) {
    const row = element('tr'), cell = element('td', '此分类还没有资料，可以先导入一份文件。');
    cell.colSpan = 4;
    row.append(cell); rows.push(row);
  }
  get('documents').replaceChildren(...rows);
}

function renderOverview() {
  keepOptions(category, overview.categories);
  keepOptions(scope, [{ id: '', name: '全部分类' }, ...overview.categories]);
  renderCategories();
  renderDocuments();
  const feedback = overview.feedback.map(row => `${row.time.replace('T', ' ').slice(0, 16)} · ${row.category} · ${row.description}`);
  get('feedback').replaceChildren(...(feedback.length ? feedback : ['暂无反馈']).map(line => element('li', line)));
}

function closeDetail() {
  ++detailRequest; detail = null;
  get('document-detail').hidden = true;
}

function indexedLabel(indexed) {
  return indexed === true ? '向量已索引' : indexed === false ? '向量待索引' : '向量状态待确认';
}

function childList(children, showIndex = false) {
  const details = element('details', undefined, 'child-segments');
  details.append(element('summary', `子段（${children.length}）`));
  const list = element('ol');
  children.forEach((child, index) => {
    const row = element('li');
    row.append(element('strong', `子段 ${index + 1}`));
    if (showIndex) row.append(element('small', indexedLabel(child.indexed), child.indexed ? 'indexed' : ''));
    row.append(element('p', child.text));
    list.append(row);
  });
  details.append(list);
  return details;
}

async function openDocument(id, offset = 0, target = null, replace = true) {
  const ticket = ++detailRequest;
  get('document-detail').hidden = false;
  if (replace) {
    get('segments').replaceChildren();
    get('segment-status').textContent = '正在读取索引段落…';
  }
  try {
    const data = await request('/documents/' + id + '?offset=' + offset);
    if (ticket !== detailRequest) return;
    detail = data;
    const names = labels();
    get('detail-title').textContent = data.title;
    const split = { 'parent-child': '父子切分', general: '通用切分', faq: 'FAQ 条目' }[data.chunking?.mode] || '原有段落';
    get('detail-meta').textContent = `${names.get(data.category) || data.category} · ${data.chunks} 段 · ${split} · 向量模型 ${progress?.model || '正在读取'}`;
    const rows = data.segments.map(segment => {
      const li = element('li');
      if (segment.number === target) { li.classList.add('highlight-segment'); li.id = 'focused-segment'; }
      const head = element('div', undefined, 'segment-header');
      head.append(element('h3', `第 ${segment.number} ${segment.children ? '父段' : '段'}`),
        element('small', indexedLabel(segment.indexed), segment.indexed ? 'indexed' : ''));
      li.append(head, element('p', segment.text));
      if (segment.keywords.length) li.append(element('p', '关键词 ' + segment.keywords.join('、'), 'segment-meta'));
      if (segment.children) {
        const children = childList(segment.children, true);
        children.open = segment.number === target;
        li.append(children);
      }
      return li;
    });
    get('segments').replaceChildren(...rows);
    get('segment-status').textContent = rows.length ? '' : '这一页没有段落。';
    get('segment-pagination').hidden = data.chunks <= data.limit;
    get('page-range').textContent = `${data.offset + 1}–${Math.min(data.offset + data.limit, data.chunks)} / ${data.chunks}`;
    get('previous-page').disabled = data.offset === 0;
    get('next-page').disabled = data.offset + data.limit >= data.chunks;
    if (replace) renderDocuments();
    if (target) get('focused-segment')?.scrollIntoView({ block: 'nearest' });
  } catch (error) {
    if (ticket === detailRequest) get('segment-status').textContent = error.message;
  }
}

async function refreshIndex() {
  clearTimeout(timer);
  try {
    progress = await request('/index');
    const remaining = files().filter(doc => indexed(doc) !== doc.chunks);
    const total = files().reduce((sum, doc) => sum + doc.chunks, 0);
    const ready = files().reduce((sum, doc) => sum + (indexed(doc) || 0), 0);
    const summary = progress.state === 'error' ? '索引服务正在重试'
      : remaining.length ? `索引中 ${ready}/${total} 段` : `已索引 ${total} 段`;
    get('index-state').textContent = (progress.storage === 'oss' ? '私有 OSS · ' : '本地资料 · ') + summary;
    if (detail && detail.segments.some(segment => segment.indexed !== true)) await openDocument(detail.id, detail.offset, null, false);
    if (remaining.length || progress.state !== 'ready') timer = setTimeout(refreshIndex, 2200);
  } catch {
    progress = null;
    get('index-state').textContent = '暂未连接索引服务';
    timer = setTimeout(refreshIndex, 5000);
  }
  if (overview) renderDocuments();
}

for (const tab of ['documents', 'search', 'guide']) get(tab + '-tab').addEventListener('click', () => setTab(tab));
const initialTab = new URLSearchParams(location.search).get('tab');
if (initialTab === 'search' || initialTab === 'guide') setTab(initialTab);
get('close-document').addEventListener('click', () => { closeDetail(); renderDocuments(); });
get('previous-page').addEventListener('click', () => { if (detail) openDocument(detail.id, Math.max(0, detail.offset - detail.limit)); });
get('next-page').addEventListener('click', () => { if (detail) openDocument(detail.id, detail.offset + detail.limit); });

get('new-category').addEventListener('click', () => {
  get('category-form').hidden = false;
  get('category-name').focus();
});
get('cancel-category').addEventListener('click', () => { get('category-form').hidden = true; });
get('category-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (!overview) return;
  const submitButton = event.currentTarget.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  try {
    const created = await request('/categories', { name: get('category-name').value });
    overview.categories.push(created);
    activeCategory = created.id;
    closeDetail(); renderOverview();
    category.value = created.id;
    scope.value = created.id;
    get('category-name').value = '';
    get('category-form').hidden = true;
    get('category-status').textContent = '';
    setTab('documents');
    status.textContent = `已创建「${created.name}」。`;
  } catch (error) { get('category-status').textContent = error.message; }
  finally { submitButton.disabled = false; }
});

get('show-upload').addEventListener('click', () => { form.hidden = false; file.focus(); });
get('cancel-upload').addEventListener('click', () => { form.hidden = true; });
request('').then(data => {
  overview = data; renderOverview(); refreshIndex();
  submit.disabled = false;
}).catch(error => { status.textContent = error.message; });

function isFaq() { return /\.json$/i.test(file.files[0]?.name || ''); }

function configureChunks() {
  const faq = isFaq();
  get('chunk-settings').hidden = faq;
  get('faq-chunk-help').hidden = !faq;
  for (const group of form.querySelectorAll('[data-chunk-mode]')) {
    group.hidden = group.dataset.chunkMode !== chunkMode.value;
    group.querySelector('input').disabled = group.hidden || faq;
  }
  get('chunk-mode-help').textContent = chunkMode.value === 'general'
    ? '检索直接返回命中的段落。短 FAQ、说明文档适用。'
    : '向量和关键词匹配子段，命中后返回对应父段。适合需要保留上下文的手册和政策。';
}

function clearPreview() {
  ++previewRevision;
  get('chunk-preview').replaceChildren();
  get('chunk-preview-status').textContent = '';
}

async function uploadPayload() {
  const chosen = file.files[0];
  if (!chosen) throw new Error('请先选择资料文件。');
  if (chosen.size > 145 * 1024) throw new Error('文件超过 145 KiB，请先拆分。');
  const delimiter = id => get(id).value.replaceAll('\\n', '\n').replaceAll('\\t', '\t');
  const mode = chunkMode.value;
  const settings = isFaq() ? undefined : { mode, delimiter: delimiter('chunk-delimiter'),
    maxLength: get('chunk-length').valueAsNumber, overlap: get('chunk-overlap').valueAsNumber,
    parentLength: get('parent-length').valueAsNumber, childLength: get('child-length').valueAsNumber,
    childDelimiter: delimiter('child-delimiter') };
  return { filename: chosen.name, category: category.value, contents: await chosen.text(), settings };
}

form.addEventListener('input', clearPreview);
file.addEventListener('change', configureChunks);
chunkMode.addEventListener('change', configureChunks);
previewButton.addEventListener('click', async () => {
  if (!form.reportValidity()) return;
  const revision = ++previewRevision;
  const summary = get('chunk-preview-status');
  const preview = get('chunk-preview');
  previewButton.disabled = true;
  preview.replaceChildren();
  summary.textContent = '正在切分…';
  try {
    const data = await request('/chunk-preview', await uploadPayload());
    if (revision !== previewRevision) return;
    const parent = data.chunking.mode === 'parent-child';
    summary.textContent = parent ? `共 ${data.total} 个父段，${data.indexCount} 个子段参与索引。`
      : `共 ${data.total} 段参与索引。`;
    if (data.total > data.sample.length) summary.textContent += `以下预览前 ${data.sample.length} 段。`;
    preview.replaceChildren(...data.sample.map((chunk, i) => {
      const row = element('li');
      row.append(element('h3', `第 ${i + 1} ${parent ? '父段' : '段'}`), element('p', chunk.text));
      if (chunk.children) row.append(childList(chunk.children.map(text => ({ text }))));
      if (chunk.keywords) row.append(element('p', '关键词 ' + chunk.keywords.join('、'), 'segment-meta'));
      return row;
    }));
  } catch (error) { if (revision === previewRevision) summary.textContent = error.message; }
  finally { previewButton.disabled = false; }
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  submit.disabled = true;
  status.textContent = '正在导入…';
  try {
    overview = await request('', await uploadPayload());
    const imported = overview.documents.at(-1);
    file.value = ''; form.hidden = true; configureChunks(); clearPreview();
    activeCategory = imported.category;
    status.textContent = '导入成功，系统会自动生成向量索引。';
    renderOverview(); scope.value = imported.category;
    await Promise.all([openDocument(imported.id), refreshIndex()]);
  } catch (error) { status.textContent = error.message; }
  finally { submit.disabled = false; }
});

get('mode').addEventListener('change', () => { get('minimum').disabled = get('mode').value === 'keyword'; });
get('search').addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.currentTarget.querySelector('button');
  const result = get('hits');
  result.replaceChildren();
  button.disabled = true;
  get('search-status').textContent = '正在检索…';
  try {
    const data = await request('/search', { query: get('query').value, category: scope.value,
      mode: get('mode').value, limit: get('limit').valueAsNumber, minimum: get('minimum').valueAsNumber });
    const pending = data.index.state === 'ready' ? '' : ' 向量索引尚未完成。';
    get('search-status').textContent = (data.results.length ? `命中 ${data.results.length} 段。` : '没有匹配的段落。') + pending;
    const names = labels();
    for (const row of data.results) {
      const item = element('li');
      const routes = row.matched_by.map(mode => mode === 'keyword' ? '关键词' : '语义').join(' + ');
      const meta = [names.get(row.category), routes, row.semantic_score === null ? '' : `语义相似度 ${row.semantic_score.toFixed(3)}`,
        row.matched_by.includes('keyword') ? `关键词得分 ${row.keyword_score}` : ''].filter(Boolean).join(' · ');
      const parent = row.keyword_child || row.semantic_child;
      item.append(element('h3', `${row.title} · 第 ${row.segment} ${parent ? '父段' : '段'}`), element('p', meta, 'segment-meta'));
      for (const [kind, child] of [['关键词', row.keyword_child], ['语义', row.semantic_child]]) {
        if (child) item.append(element('p', `${kind}命中子段 ${child.number} · ${child.text}`, 'matched-child'));
      }
      item.append(element('p', row.text));
      if (row.document_id) item.append(makeButton('查看所在文件', () => {
        activeCategory = row.category; setTab('documents'); renderCategories(); renderDocuments();
        openDocument(row.document_id, Math.floor((row.segment - 1) / 15) * 15, row.segment);
      }));
      result.append(item);
    }
  } catch (error) { get('search-status').textContent = error.message; }
  finally { button.disabled = false; }
});
