'use strict';

{
  const get = id => document.getElementById(id);
  const form = get('node-form');
  const save = get('save-node');
  const status = get('node-status');
  const preview = get('preview');
  const trialButton = preview.querySelector('button[type="submit"]');
  let draft, selected, controls = new Map();
  let dirty = false, saving = false, previewing = false;

  const marks = {
    Router: ['⑂', 'green'], Knowledge: ['▤', 'blue'], Booking: ['▦', 'blue'], Feedback: ['!', 'warm'],
    Nearby: ['⌖', 'green'], Weather: ['☁', 'blue'], Clock: ['◷', 'green'], General: ['⋯', 'warm'],
    Reply: ['✦', 'green'], Input: ['↦', 'green'], Output: ['↤', 'green'], Other: ['◇', 'blue'],
  };
  const diagram = createHotelDiagram(selectNode, mark);

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function mark(node, kind) {
    const [glyph, tone] = marks[kind];
    node.textContent = glyph;
    node.dataset.tone = tone;
    node.setAttribute('aria-hidden', 'true');
  }

  function selectNode(id) {
    if (saving) return;
    if (id !== selected?.id) {
      if (dirty && !window.confirm('当前节点有未保存修改，要切换节点吗？')) return;
      selected = draft.nodes.find(item => item.id === id);
      note('');
      renderNode();
    }
    const heading = get('node-title');
    const bounds = heading.getBoundingClientRect();
    if (bounds.top < 0 || bounds.bottom > innerHeight - 100) {
      heading.scrollIntoView({ block: 'center' });
      heading.focus({ preventScroll: true });
    }
  }

  function note(text, state = '') {
    status.textContent = text;
    status.dataset.state = state;
  }

  function setDirty(value) {
    dirty = value;
    document.dispatchEvent(new CustomEvent('hotel-draft-state', { detail: { ready: Boolean(selected), dirty, saving } }));
    save.disabled = !selected || !dirty || saving;
    trialButton.disabled = !selected || saving || previewing;
  }

  async function call(path, method = 'GET', input) {
    const response = await fetch('./api/' + path, { method, headers: { 'Content-Type': 'application/json' },
      body: input ? JSON.stringify(input) : undefined });
    const body = await response.json();
    if (!response.ok) {
      if (body.error === 'draft_changed') throw new Error('草稿已在其他页面修改。请复制当前编辑内容，刷新后再保存。');
      if (body.error === 'langflow_error') throw new Error('暂时无法连接 Langflow，请稍后重试。');
      throw new Error('工作流操作失败，请检查节点设置后重试。');
    }
    return body;
  }

  function inputFor(field) {
    let input;
    if (field.type === 'textarea') {
      input = document.createElement('textarea');
      input.rows = field.id === 'system_prompt' ? 5 : field.id === 'rules' ? 8 : 2;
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
    const selectedMark = get('node-mark');
    mark(selectedMark, selected.kind);
    selectedMark.hidden = false;
    for (const field of selected.fields) {
      const group = document.createElement('div');
      group.className = field.type === 'boolean' ? 'field toggle-field' : 'field';
      if (field.id === 'system_prompt') group.classList.add('prompt-field');
      const label = document.createElement('label');
      const input = inputFor(field);
      label.htmlFor = input.id;
      label.textContent = field.label;
      if (field.id === 'system_prompt') {
        const bar = element('div', undefined, 'prompt-bar');
        const count = element('span', undefined, 'prompt-count');
        count.setAttribute('aria-hidden', 'true');
        const refreshCount = () => { count.textContent = `${input.value.length} / ${input.maxLength}`; };
        input.addEventListener('input', refreshCount);
        refreshCount();
        bar.append(label, count);
        group.append(bar, input);
      } else group.append(label, input);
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
    diagram.setActive(selected.id);
    setDirty(false);
  }

  function load(data) {
    draft = data;
    diagram.render(data.diagram);
    selected = data.nodes.find(item => item.id === selected?.id) || data.nodes.find(item => item.kind === 'Reply') || data.nodes[0];
    if (!selected) throw new Error('当前草稿没有可编辑的小璟节点。');
    get('flow-title').textContent = data.title || '小璟客服';
    renderNode();
  }

  call('draft').then(data => { load(data); note('草稿已载入。'); }).catch(error => {
    get('node-title').textContent = '草稿暂不可用';
    const holder = get('node-list');
    if (!holder.querySelector('.hotel-map-node')) holder.textContent = error.message;
    note(error.message, 'error');
  });
  form.addEventListener('input', () => {
    setDirty(true);
    note('有未保存的修改', 'dirty');
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (saving || !dirty) return;
    saving = true;
    setDirty(dirty);
    note('正在保存草稿…');
    const values = {};
    for (const [id, { field, input }] of controls) {
      const value = field.type === 'boolean' ? input.checked : field.type === 'integer' ? input.valueAsNumber : input.value;
      if (value !== field.value) values[id] = value;
    }
    for (const { input } of controls.values()) input.disabled = true;
    try {
      const data = await call('draft', 'PATCH', { version: draft.version, node: selected.id, values });
      load(data);
      note('草稿已保存。', 'saved');
      document.dispatchEvent(new Event('draft-saved'));
    } catch (error) { note(error.message, 'error'); }
    finally {
      saving = false;
      for (const { input } of controls.values()) input.disabled = false;
      setDirty(dirty);
    }
  });

  get('try-examples').addEventListener('click', event => {
    const example = event.target.closest('[data-question]');
    if (!example) return;
    get('trial-question').value = example.dataset.question;
    get('trial-question').focus();
  });

  preview.addEventListener('submit', async event => {
    event.preventDefault();
    if (!selected || saving || previewing) return;
    if (dirty) { get('preview-status').textContent = '请先保存当前节点，再试跑。'; return; }
    previewing = true;
    trialButton.disabled = true;
    get('preview-result').hidden = true;
    get('preview-status').dataset.state = '';
    get('preview-status').textContent = '正在运行已保存的草稿…';
    try {
      const result = await call('preview', 'POST', { question: get('trial-question').value });
      get('preview-answer').textContent = result.answer;
      get('preview-result').hidden = false;
      get('preview-status').textContent = '';
    } catch (error) {
      get('preview-status').textContent = error.message;
      get('preview-status').dataset.state = 'error';
    } finally {
      previewing = false;
      trialButton.disabled = !selected || saving;
    }
  });
}
