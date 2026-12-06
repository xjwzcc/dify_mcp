'use strict';

const form = document.getElementById('upload');
const submit = form.querySelector('button');
const status = document.getElementById('status');
const file = document.getElementById('file');
const category = document.getElementById('category');
const labels = Object.fromEntries(Array.from(category.options, option => [option.value, option.textContent]));

function showList(id, lines, empty) {
  const list = document.getElementById(id);
  list.replaceChildren(...(lines.length ? lines : [empty]).map(line => {
    const item = document.createElement('li');
    item.textContent = line;
    return item;
  }));
}

function render(data) {
  showList('documents', data.documents.map(row =>
    `${labels[row.category]} · ${row.title} · ${row.chunks} 段`), '暂未导入资料');
  showList('feedback', data.feedback.map(row =>
    `${row.time.replace('T', ' ').slice(0, 16)} · ${row.category} · ${row.description}`), '暂无反馈');
}

async function request(input) {
  const response = await fetch('./api/knowledge', input ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
  } : undefined);
  const data = await response.json();
  if (!response.ok) {
    const errors = {
      invalid_knowledge_file: '文件内容有误，请检查 UTF-8 编码或 FAQ JSON 格式。',
      unsupported_knowledge_file: '请选择 TXT、MD 或 JSON 文件。',
      knowledge_capacity: '资料已达到容量上限，请用较小的同名文件更新。',
    };
    throw new Error(errors[data.error] || '资料请求失败，请重试。');
  }
  return data;
}

request().then(render).catch(error => {
  status.textContent = error.message;
}).finally(() => { submit.disabled = false; });

form.addEventListener('submit', async event => {
  event.preventDefault();
  const chosen = file.files[0];
  if (!chosen) return;
  if (chosen.size > 145 * 1024) {
    status.textContent = '文件超过 145 KiB，请先拆分。';
    return;
  }
  submit.disabled = true;
  status.textContent = '正在导入…';
  try {
    render(await request({ filename: chosen.name, category: category.value, contents: await chosen.text() }));
    file.value = '';
    status.textContent = '导入成功，可回到工作流测试检索。';
  } catch (error) {
    status.textContent = error.message;
  } finally {
    submit.disabled = false;
  }
});
