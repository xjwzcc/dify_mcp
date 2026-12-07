'use strict';

{
  const get = id => document.getElementById(id);
  const form = get('node-form');
  const list = get('node-list');
  const save = get('save-node');
  const status = get('node-status');
  const preview = get('preview');
  const trialButton = preview.querySelector('button');
  let draft, selected, controls = new Map();
  let dirty = false;

  async function call(path, method = 'GET', input) {
    const response = await fetch('./api/' + path, { method, headers: { 'Content-Type': 'application/json' },
      body: input ? JSON.stringify(input) : undefined });
    const body = await response.json();
    if (!response.ok) {
      if (body.error === 'draft_changed') throw new Error('草稿已在其他页面修改。请复制当前编辑内容，刷新后再保存。');
      throw new Error('工作流操作失败，请检查节点设置后重试。');
    }
    return body;
  }

  function inputFor(field) {
    let input;
    if (field.type === 'textarea') {
      input = document.createElement('textarea');
      input.rows = field.id === 'system_prompt' || field.id === 'rules' ? 8 : 3;
      input.maxLength = 5000;
    } else if (field.type === 'choice') {
      input = document.createElement('select');
      for (const choice of field.options) input.add(new Option(choice, choice));
    } else {
      input = document.createElement('input');
      if (field.type === 'boolean') input.type = 'checkbox';
      if (field.type === 'integer') {
        input.type = 'number';
        [input.min, input.max] = field.bounds;
        input.required = true;
      }
    }
    input.id = 'field-' + field.id;
    if (field.type === 'boolean') input.checked = field.value;
    else input.value = field.value;
    return input;
  }

  function renderNode() {
    const holder = get('node-fields');
    holder.replaceChildren();
    controls = new Map();
    get('node-title').textContent = selected.label;
    get('node-description').textContent = selected.description;
    for (const field of selected.fields) {
      const group = document.createElement('div');
      group.className = field.type === 'boolean' ? 'field toggle-field' : 'field';
      if (field.id === 'system_prompt') group.classList.add('prompt-field');
      const label = document.createElement('label');
      const input = inputFor(field);
      label.htmlFor = input.id;
      label.textContent = field.label;
      group.append(label, input);
      if (field.description) {
        const help = document.createElement('small');
        help.id = input.id + '-help';
        help.textContent = field.description;
        input.setAttribute('aria-describedby', help.id);
        group.append(help);
      }
      holder.append(group);
      controls.set(field.id, { field, input });
    }
    for (const button of list.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.id === selected.id));
    }
    dirty = false;
    save.disabled = true;
  }

  function load(data) {
    draft = data;
    const node = kind => data.nodes.find(item => item.kind === kind);
    const choices = ['Router', 'Knowledge', 'Booking', 'Feedback', 'Nearby', 'Weather', 'Clock', 'General', 'Reply']
      .map(node).filter(Boolean);
    selected = choices.find(item => item.id === selected?.id) || node('Reply') || choices[0];
    if (!selected) throw new Error('当前草稿没有可编辑的小璟节点。');
    list.replaceChildren();
    for (const item of choices) {
      const button = document.createElement('button');
      button.className = 'step ' + (item.kind === 'Reply' || item.kind === 'Router' ? 'anchor-step' : 'branch-step');
      button.type = 'button';
      button.textContent = item.label;
      button.dataset.id = item.id;
      button.addEventListener('click', () => {
        if (dirty && !window.confirm('当前节点有未保存修改，要切换节点吗？')) return;
        selected = item;
        status.textContent = '';
        renderNode();
      });
      list.append(button);
    }
    renderNode();
    trialButton.disabled = false;
  }

  call('draft').then(load).catch(error => { status.textContent = error.message; });
  form.addEventListener('input', () => {
    dirty = true;
    save.disabled = false;
    status.textContent = '有未保存的修改。';
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    save.disabled = true;
    status.textContent = '正在保存…';
    const values = {};
    for (const [id, { field, input }] of controls) {
      const value = field.type === 'boolean' ? input.checked : field.type === 'integer' ? input.valueAsNumber : input.value;
      if (value !== field.value) values[id] = value;
    }
    try {
      const data = await call('draft', 'PATCH', { version: draft.version, node: selected.id, values });
      load(data);
      status.textContent = '草稿已保存。';
      document.dispatchEvent(new Event('draft-saved'));
    } catch (error) { status.textContent = error.message; save.disabled = false; }
  });

  preview.addEventListener('submit', async event => {
    event.preventDefault();
    if (dirty) { get('preview-status').textContent = '请先保存当前节点，再试跑。'; return; }
    trialButton.disabled = true;
    get('preview-status').textContent = '正在运行已保存的草稿…';
    try {
      const result = await call('preview', 'POST', { question: get('trial-question').value });
      get('preview-answer').textContent = result.answer;
      get('preview-result').hidden = false;
      get('preview-status').textContent = '';
    } catch (error) { get('preview-status').textContent = error.message; }
    finally { trialButton.disabled = false; }
  });
}
