'use strict';

const get = id => document.getElementById(id);
const scene = get('scene'), panel = get('node-panel'), graphNodes = get('graph-nodes'), wire = get('wires');
let catalog, flow, active, connection, dirty = false, working = false, createClone = false;

async function api(path = '', method = 'GET', payload) {
  const response = await fetch('./api/workflows' + path, {
    method, headers: { 'Content-Type': 'application/json' },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || '工作区请求失败，请稍后重试。');
  return data;
}

function element(tag, value, className) {
  const result = document.createElement(tag);
  if (value !== undefined) result.textContent = value;
  if (className) result.className = className;
  return result;
}

function button(text, callback, name) {
  const result = element('button', text, 'secondary');
  result.type = 'button';
  if (name) result.setAttribute('aria-label', name);
  result.addEventListener('click', callback);
  return result;
}

function controls() {
  const readOnly = !flow || flow.example;
  get('flow-name').disabled = readOnly || working;
  get('save-flow').disabled = readOnly || !dirty || working;
  get('clone-flow').disabled = !flow || working;
  get('flow-list').disabled = !catalog || working;
  get('run-draft').disabled = !flow || dirty || working;
  get('run-published').disabled = !flow?.published || working;
  get('publish-flow').disabled = readOnly || dirty || working || !flow?.verified;
  get('delete-node').disabled = readOnly || working;
  for (const input of get('node-fields').querySelectorAll('input, textarea, select')) input.disabled = readOnly || working;
  get('diagram-state').textContent = dirty ? '有未保存修改' : flow?.example ? '只读示例，可复制' : flow?.published ? `已发布 v${flow.published.version}` : '草稿';
  get('publish-status').textContent = flow?.published ? `当前发布版 v${flow.published.version}` : '尚未发布';
  for (const node of get('palette').querySelectorAll('button')) node.disabled = readOnly || working;
}

function update() { dirty = true; controls(); }

function setTab(name) {
  const inspect = name === 'node';
  panel.hidden = !inspect;
  get('debug-panel').hidden = inspect;
  get('node-tab').setAttribute('aria-pressed', String(inspect));
  get('debug-tab').setAttribute('aria-pressed', String(!inspect));
}

function renderPalette() {
  const holder = get('palette');
  holder.replaceChildren();
  for (const group of ['流程', '转换', '工具']) {
    holder.append(element('p', group));
    for (const [type, spec] of Object.entries(catalog.nodes)) {
      if (group !== spec.group) continue;
      const item = button(spec.label, () => addNode(type), '添加' + spec.label + '节点');
      item.title = spec.description;
      holder.append(item);
    }
  }
}

function fitBoard() {
  const nodes = flow.graph.nodes;
  const width = Math.max(960, ...nodes.map(n => n.x + 252));
  const height = Math.max(600, ...nodes.map(n => n.y + 170));
  if (wire.width !== width || wire.height !== height) {
    wire.width = width; wire.height = height;
    scene.style.width = width + 'px'; scene.style.height = height + 'px';
  }
}

function drawWires() {
  fitBoard();
  const ctx = wire.getContext('2d');
  const bounds = wire.getBoundingClientRect();
  ctx.clearRect(0, 0, wire.width, wire.height);
  ctx.lineWidth = 2;
  for (const edge of flow.graph.edges) {
    const from = get('port-' + edge.from + '-' + edge.port);
    const to = get('port-' + edge.to + '-in');
    if (!from || !to) continue;
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    const x1 = a.right - bounds.left, y1 = a.top + a.height / 2 - bounds.top;
    const x2 = b.left - bounds.left, y2 = b.top + b.height / 2 - bounds.top;
    const bend = Math.max(36, Math.abs(x2 - x1) * .42);
    ctx.strokeStyle = { true: '#2f7662', false: '#a16048' }[edge.port] || '#5676aa';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.bezierCurveTo(x1 + bend, y1, x2 - bend, y2, x2, y2);
    ctx.stroke();
  }
}

function move(title, card, node) {
  title.addEventListener('pointerdown', event => {
    if (flow.example || working || event.button !== 0 || !event.isPrimary) return;
    const x = node.x, y = node.y, left = event.clientX, top = event.clientY;
    let moved = false;
    title.setPointerCapture(event.pointerId);
    const dragging = next => {
      if (!moved && Math.hypot(next.clientX - left, next.clientY - top) < 4) return;
      moved = true;
      node.x = Math.max(0, Math.min(4800, x + next.clientX - left));
      node.y = Math.max(0, Math.min(4800, y + next.clientY - top));
      card.style.left = node.x + 'px'; card.style.top = node.y + 'px';
      drawWires();
    };
    function finish() {
      title.removeEventListener('pointermove', dragging);
      title.removeEventListener('lostpointercapture', finish);
      if (moved) update();
    }
    title.addEventListener('pointermove', dragging);
    title.addEventListener('lostpointercapture', finish, { once: true });
  });
}

function drawGraph() {
  graphNodes.replaceChildren();
  for (const node of flow.graph.nodes) {
    const spec = catalog.nodes[node.type];
    const card = element('article', undefined, 'graph-node');
    card.id = 'graph-' + node.id;
    card.dataset.active = String(active === node.id);
    card.style.left = node.x + 'px'; card.style.top = node.y + 'px';
    const title = button(node.label, () => selectNode(node.id), '编辑节点 ' + node.label);
    title.className = 'graph-title';
    title.title = node.label;
    move(title, card, node);
    const ports = element('div', undefined, 'graph-ports');
    const left = element('div'), right = element('div');
    if (node.type !== 'input') {
      const input = button('输入', () => connect(node.id), '连接到 ' + node.label);
      input.id = 'port-' + node.id + '-in';
      input.disabled = flow.example;
      left.append(input);
    }
    for (const [port, label] of spec.ports) {
      const output = button(label, () => {
        connection = { from: node.id, port };
        get('connection-state').textContent = `从「${node.label}」的「${label}」连线，点击目标节点的输入端口。`;
        drawGraph();
      }, `从 ${node.label} 连接${label}`);
      output.id = 'port-' + node.id + '-' + port;
      output.disabled = flow.example;
      output.dataset.connection = String(connection?.from === node.id && connection.port === port);
      right.append(output);
    }
    ports.append(left, right);
    card.append(title, element('p', spec.label, 'graph-type'), ports);
    graphNodes.append(card);
  }
  drawWires();
}

function connect(to) {
  if (!connection) { selectNode(to); return; }
  const { from, port } = connection;
  if (from === to) return;
  if (!flow.graph.edges.some(edge => edge.from === from && edge.port === port && edge.to === to)) {
    flow.graph.edges.push({ from, port, to });
    update();
  }
  connection = null;
  get('connection-state').textContent = '连线已建立。';
  selectNode(to);
}

function makeField(node, spec) {
  const wrapper = element('div');
  const label = element('label', spec.label);
  let input;
  if (spec.type === 'textarea') {
    input = element('textarea'); input.rows = 3; input.maxLength = 8000;
  } else if (spec.type === 'select' || spec.type === 'credential') {
    input = element('select');
    const choices = spec.type === 'credential' ? [['', '无凭据'], ...catalog.credentials.map(c => [c.id, c.label + ' · ' + c.host])]
      : spec.options.map(value => [value, catalog.operators[value] ?? value]);
    for (const [value, title] of choices) input.add(new Option(title, value));
  } else {
    input = element('input'); input.maxLength = spec.id === 'label' ? 80 : 2048;
    if (spec.type === 'number') { input.type = 'number'; input.min = 1; input.max = 10; }
  }
  input.id = 'config-' + spec.id; label.htmlFor = input.id;
  input.disabled = flow.example;
  input.value = spec.id === 'label' ? node.label : node.config[spec.id] ?? spec.value;
  input.addEventListener('input', () => {
    if (spec.id === 'label') { node.label = input.value; drawGraph(); get('node-heading').textContent = node.label || '节点设置'; }
    else node.config[spec.id] = spec.type === 'number' ? input.valueAsNumber : input.value;
    update();
  });
  wrapper.append(label, input);
  return wrapper;
}

function inspector() {
  const node = flow.graph.nodes.find(item => item.id === active);
  get('delete-node').hidden = !node || flow.example;
  get('node-fields').replaceChildren();
  get('edge-list').replaceChildren();
  get('variable-section').hidden = !node || node.type === 'input';
  get('node-heading').textContent = node?.label || '节点设置';
  get('node-description').textContent = node ? catalog.nodes[node.type].description : '选择一个节点查看配置。';
  if (!node) return;
  get('node-fields').append(...[{ id: 'label', label: '节点名称', type: 'text' }, ...catalog.nodes[node.type].fields].map(spec => makeField(node, spec)));
  const samples = ['{{input.question}}', '{{previous.text}}'];
  if (node.type !== 'input') {
    for (const previous of flow.graph.nodes.filter(item => item.id !== node.id)) {
      const key = { http: 'body', knowledge: 'text', extract: 'value', condition: 'matched', input: 'question' }[previous.type] || 'text';
      samples.push(`{{nodes.${previous.id}.${key}}}`);
    }
  }
  get('variables').replaceChildren(...samples.map(sample => element('li', sample)));
  const related = flow.graph.edges.filter(edge => edge.to === node.id || edge.from === node.id);
  if (!related.length) return;
  const lines = element('ul');
  for (const edge of related) {
    const source = flow.graph.nodes.find(n => n.id === edge.from);
    const target = flow.graph.nodes.find(n => n.id === edge.to);
    const label = catalog.nodes[source.type].ports.find(([key]) => key === edge.port)?.[1];
    const li = element('li', `${source.label} · ${label} → ${target.label} `);
    if (!flow.example) li.append(button('断开', () => {
      flow.graph.edges = flow.graph.edges.filter(item => item !== edge);
      update(); inspector(); drawGraph();
    }, `断开 ${source.label} 到 ${target.label}`));
    lines.append(li);
  }
  get('edge-list').append(element('h3', '已连接'), lines);
}

function selectNode(id) {
  active = id;
  drawGraph();
  inspector();
  setTab('node');
}

function addNode(type) {
  const spec = catalog.nodes[type];
  const container = get('scene-scroll');
  const graph = flow.graph.nodes;
  if (graph.length >= 40) { get('connection-state').textContent = '每条工作流最多可放置 40 个节点。'; return; }
  const ids = new Set(graph.map(n => n.id));
  let id = type;
  for (let index = 2; ids.has(id); index++) id = type + index;
  const x = Math.min(4600, container.scrollLeft + 265);
  let y = 180;
  while (graph.some(n => Math.abs(n.x - x) < 198 && Math.abs(n.y - y) < 145)) y += 157;
  const config = Object.fromEntries(spec.fields.map(field => [field.id, field.value]));
  graph.push({ id, type, label: spec.label, x, y, config });
  update(); selectNode(id);
  get('graph-' + id).scrollIntoView({ block: 'nearest', inline: 'nearest' });
  get('connection-state').textContent = `已添加「${spec.label}」。`;
}

async function openFlow(id) {
  flow = await api('/' + encodeURIComponent(id));
  const url = new URL(location.href); url.searchParams.set('id', id); history.replaceState(null, '', url);
  active = flow.graph.nodes[0]?.id; connection = null; dirty = false;
  get('flow-list').value = id;
  get('flow-name').value = flow.name;
  get('run-result').hidden = true;
  get('run-trace').replaceChildren();
  get('run-status').textContent = '';
  selectNode(active); controls();
  get('connection-state').textContent = flow.example ? '复制示例后即可修改节点或连线。' : '选择节点，或从输出端口开始连线。';
}

async function loadList(id) {
  catalog = await api();
  get('flow-list').replaceChildren(...catalog.flows.map(item => new Option(item.name, item.id)));
  renderPalette();
  const chosen = catalog.flows.some(item => item.id === id) ? id : catalog.flows[0].id;
  await openFlow(chosen);
}

get('flow-list').addEventListener('change', async event => {
  if (dirty && !window.confirm('当前草稿还未保存。切换工作流？')) { event.target.value = flow.id; return; }
  try { await openFlow(event.target.value); } catch (error) { get('connection-state').textContent = error.message; }
});
get('flow-name').addEventListener('input', update);
get('node-tab').addEventListener('click', () => setTab('node'));
get('debug-tab').addEventListener('click', () => setTab('debug'));
addEventListener('resize', () => { if (flow) drawWires(); });
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && connection) { connection = null; get('connection-state').textContent = '已取消当前连线。'; drawGraph(); }
});

function showCreate(copy) {
  createClone = copy;
  get('create-flow').hidden = false;
  get('new-name').value = copy ? flow.name + '副本' : '';
  get('new-name').focus();
}
get('new-flow').addEventListener('click', () => showCreate(false));
get('clone-flow').addEventListener('click', () => showCreate(true));
get('cancel-create').addEventListener('click', () => { get('create-flow').hidden = true; });
get('create-flow').addEventListener('submit', async event => {
  event.preventDefault();
  if (dirty && !window.confirm('当前草稿还未保存。切换到新工作流？')) return;
  try {
    const created = await api('', 'POST', { name: get('new-name').value, clone: createClone ? flow.id : null });
    get('create-flow').hidden = true;
    await loadList(created.id);
  } catch (error) { get('connection-state').textContent = error.message; }
});
get('delete-node').addEventListener('click', () => {
  flow.graph.nodes = flow.graph.nodes.filter(node => node.id !== active);
  flow.graph.edges = flow.graph.edges.filter(edge => edge.from !== active && edge.to !== active);
  connection = null; update(); selectNode(flow.graph.nodes[0]?.id);
});
get('save-flow').addEventListener('click', async () => {
  working = true; controls();
  try {
    flow = await api('/' + flow.id, 'PATCH', { name: get('flow-name').value, graph: flow.graph, revision: flow.revision });
    dirty = false;
    get('flow-list').selectedOptions[0].textContent = flow.name;
    drawGraph();
    get('connection-state').textContent = '草稿已保存。';
  } catch (error) { get('connection-state').textContent = error.message; }
  finally { working = false; controls(); }
});

function parseInput() {
  const raw = get('run-input').value;
  if (!raw.trimStart().startsWith('{')) return { question: raw };
  const data = JSON.parse(raw);
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('测试输入必须是 JSON 对象。');
  return data;
}

function drawTrace(report) {
  get('run-result').hidden = !report.outputs.length;
  get('run-output').textContent = report.outputs.map(out => out.text).join('\n\n');
  const items = report.trace.map(step => {
    const li = element('li');
    const detail = element('details');
    const state = { success: '成功', skipped: '跳过', error: '失败' }[step.status];
    detail.append(element('summary', `${step.title} · ${state}${step.ms === undefined ? '' : ' · ' + step.ms + ' ms'}`));
    if (step.output !== undefined || step.error) detail.append(element('pre', step.error || JSON.stringify(step.output, null, 2)));
    li.append(detail);
    return li;
  });
  get('run-trace').replaceChildren(...items);
}

async function run(mode) {
  const id = flow.id;
  working = true; controls();
  get('run-status').textContent = '执行中…';
  get('run-result').hidden = true;
  get('run-trace').replaceChildren();
  try {
    const report = await api('/' + id + '/run', 'POST', { mode, revision: flow.revision, input: parseInput() });
    drawTrace(report);
    if (mode === 'draft' && report.ok) flow.verified = true;
    get('run-status').textContent = report.ok ? (mode === 'published' ? `发布版 v${report.version} 已运行。` : '草稿运行成功。') : report.error || '执行未产生输出。';
  } catch (error) { get('run-status').textContent = error.message; }
  finally { working = false; controls(); }
}

get('run-form').addEventListener('submit', event => { event.preventDefault(); run('draft'); });
get('run-published').addEventListener('click', () => run('published'));
get('publish-flow').addEventListener('click', async () => {
  working = true; controls();
  try {
    flow = await api('/' + flow.id + '/publish', 'POST', { revision: flow.revision });
    get('run-status').textContent = `已发布 v${flow.published.version}，可运行发布版。`;
  } catch (error) { get('run-status').textContent = error.message; }
  finally { working = false; controls(); }
});
get('credential-form').addEventListener('submit', async event => {
  event.preventDefault();
  try {
    const spec = await api('/credentials', 'POST', { label: get('credential-label').value, host: get('credential-host').value,
      header: get('credential-header').value, value: get('credential-value').value });
    catalog.credentials.push(spec);
    get('credential-value').value = '';
    inspector();
    get('credential-status').textContent = '凭据已保存。';
  } catch (error) { get('credential-status').textContent = error.message; }
});

loadList(new URL(location.href).searchParams.get('id')).catch(error => { get('connection-state').textContent = error.message; });
