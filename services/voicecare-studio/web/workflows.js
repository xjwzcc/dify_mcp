'use strict';

const get = id => document.getElementById(id);
const scene = get('scene'), panel = get('node-panel'), graphNodes = get('graph-nodes'), wire = get('wires');
let catalog, flow, active, connection, dirty = false, working = false, createClone = false;
let zoom = 1;
let deleted;

const presentations = {
  input: { icon: '↦', tone: 'violet', hint: '试跑时可输入「你好」，也可输入 JSON，例如 {"question":"上海天气","city":"上海"}。', output: 'question 或 JSON 中的各字段' },
  output: { icon: '↤', tone: 'violet', hint: '在「返回内容」写最终回复。例如「结果：{{previous.text}}」。', output: '作为本次工作流的回复返回' },
  condition: { icon: '⑂', tone: 'amber', hint: '用 {{input.question}} 比较「退款」并选择「包含」。将「成立」和「否则」分别连到下一步。', output: 'matched（是否成立）' },
  template: { icon: 'T', tone: 'indigo', hint: '例如「您好，您询问的是：{{input.question}}」，固定文字与变量可以写在一起。', output: 'text' },
  extract: { icon: '{}', tone: 'indigo', hint: '上游为 HTTP 时输入 {{previous.body}}，字段路径可填 current.temperature_2m 或 items.0.name。', output: 'value、text' },
  http: { icon: '↗', tone: 'teal', hint: '选择方法，填写 HTTPS 地址。地址可以引用 {{input.city}}；需要认证时，请在左侧连接凭据中先配置域名和密钥。', output: 'status、body、text' },
  knowledge: { icon: '▤', tone: 'teal', hint: '先在知识库上传资料，再选择分类与检索方式。把 {{previous.text}} 写入下游 LLM 的系统 Prompt，可传入命中段落。', output: 'text、passages、count' },
  clock: { icon: '◷', tone: 'teal', hint: '国内常用 Asia/Shanghai。将节点连到「输出」，再填「今天是 {{previous.date}}，{{previous.weekday}}」。', output: 'date、time、weekday、zone、text' },
  weather: { icon: '☁', tone: 'teal', hint: '城市可填固定名称，或引用 {{input.city}}。重名时用「地区限定」填写省份或国家。',
    sample: { city: '苏州' }, output: 'city、date、weather、low、high、rain、text', docs: 'https://github.com/open-meteo/open-meteo' },
  map: { icon: '⌖', tone: 'teal', hint: '关键词可填固定景点、商家或 {{input.place}}。填写城市可缩小地图的搜索范围。',
    sample: { place: '故宫博物院', city: '北京' }, output: 'place、city、url、text', docs: 'https://lbs.amap.com/api/uri-api/guide/search/search' },
  handoff: { icon: '↪', tone: 'violet', hint: '填写用户可直接打开的客服页面。把节点连到「输出」，试跑时可检查链接和引导话术。',
    output: 'url、text' },
  queue: { icon: '≡', tone: 'violet', hint: '填 Chatwoot 站点、账户 ID 和可选的收件箱 ID。先在「连接凭据」保存该域名的用户 API Token，再在节点中选中该凭据。',
    output: 'unassigned、assigned、total、text', docs: 'https://developers.chatwoot.com/api-reference/conversations/get-conversation-counts' },
  llm: { icon: '✦', tone: 'violet', hint: '填模型的 Chat Completions 地址、模型名和同域名凭据。在「系统 Prompt」设置角色、语气和回答规则。', output: 'text' },
};

const httpExamples = [
  { name: '查天气', input: '{"latitude":31.30,"longitude":120.58}',
    url: 'https://api.open-meteo.com/v1/forecast?latitude={{input.latitude}}&longitude={{input.longitude}}&current=temperature_2m',
    path: 'current.temperature_2m', docs: 'https://open-meteo.com/en/docs' },
  { name: '查城市坐标', input: '{"city":"苏州"}',
    url: 'https://geocoding-api.open-meteo.com/v1/search?name={{input.city}}&language=zh&count=1',
    path: 'results.0.latitude', docs: 'https://open-meteo.com/en/docs/geocoding-api' },
];

async function api(path = '', method = 'GET', payload) {
  const response = await fetch('./api/workflows' + path, {
    method, headers: { 'Content-Type': 'application/json' },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || ({
    editor_required: '登录已失效，请重新登录。', unexpected_origin: '请从工作台的访问地址打开页面。',
  })[data.error] || '工作区请求失败，请稍后重试。');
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
  const readOnly = !flow;
  get('new-flow').disabled = !catalog || working;
  get('flow-name').disabled = readOnly || working;
  get('save-flow').disabled = readOnly || working;
  get('clone-flow').disabled = !flow || working;
  get('flow-list').disabled = !catalog || working;
  get('open-test').disabled = readOnly || working;
  get('run-draft').disabled = readOnly || working;
  get('run-draft').textContent = dirty ? '保存并试跑草稿' : '试跑草稿';
  get('run-published').disabled = !flow?.published || working;
  get('publish-flow').disabled = readOnly || working;
  get('delete-node').disabled = readOnly || working;
  get('undo-delete').hidden = !deleted;
  get('undo-delete').disabled = working;
  for (const input of get('node-fields').querySelectorAll('input, textarea, select')) input.disabled = readOnly || working;
  get('diagram-state').textContent = dirty ? '待保存' : flow?.published ? `已发布 v${flow.published.version}` : flow?.example ? '示例草稿' : '草稿';
  get('publish-status').textContent = flow?.published ? `当前发布版 v${flow.published.version}` : '尚未发布';
  for (const node of get('palette').querySelectorAll('button')) node.disabled = readOnly || working;
  for (const action of graphNodes.querySelectorAll('.graph-ports button, .node-remove')) action.disabled = working;
}

function update() {
  deleted = null;
  get('action-status').textContent = '';
  dirty = true;
  controls();
}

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
  for (const group of ['流程', '转换', '客服工具', '工具']) {
    holder.append(element('p', group));
    for (const [type, spec] of Object.entries(catalog.nodes)) {
      if (group !== spec.group) continue;
      const item = button(spec.label, () => addNode(type), '添加' + spec.label + '节点');
      item.title = spec.description;
      item.prepend(iconFor(type));
      holder.append(item);
    }
  }
}

function iconFor(type) {
  const { icon, tone } = presentations[type];
  const badge = element('span', icon, 'node-icon');
  badge.dataset.tone = tone;
  badge.setAttribute('aria-hidden', 'true');
  return badge;
}

function categoryName(id) {
  return id ? catalog.categories.find(category => category.id === id)?.name ?? '分类暂不可用' : '全部分类';
}

function cardSummary(node) {
  const cfg = node.config;
  switch (node.type) {
    case 'input': return cfg.placeholder;
    case 'condition': return [cfg.left, catalog.operators[cfg.operator], cfg.right].filter(Boolean).join(' ');
    case 'llm': return cfg.model;
    case 'http': return cfg.url ? cfg.method + ' · ' + cfg.url : '填写 HTTPS 地址';
    case 'knowledge': return categoryName(cfg.category) + ' · ' + catalog.operators[cfg.mode];
    case 'extract': return cfg.path;
    case 'clock': return cfg.zone;
    case 'weather': return cfg.city + ' · ' + catalog.operators[cfg.day];
    case 'map': return cfg.place;
    case 'handoff':
    case 'queue': return cfg.url;
    default: return cfg.template;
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
    const x1 = (a.right - bounds.left) / zoom, y1 = (a.top + a.height / 2 - bounds.top) / zoom;
    const x2 = (b.left - bounds.left) / zoom, y2 = (b.top + b.height / 2 - bounds.top) / zoom;
    const bend = Math.max(36, Math.abs(x2 - x1) * .42);
    ctx.strokeStyle = { true: '#328278', false: '#ad735a' }[edge.port] || '#8c93bc';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.bezierCurveTo(x1 + bend, y1, x2 - bend, y2, x2, y2);
    ctx.stroke();
  }
}

function move(title, card, node) {
  title.addEventListener('pointerdown', event => {
    if (working || event.button !== 0 || !event.isPrimary) return;
    const x = node.x, y = node.y, left = event.clientX, top = event.clientY;
    let moved = false;
    title.setPointerCapture(event.pointerId);
    const dragging = next => {
      if (!moved && Math.hypot(next.clientX - left, next.clientY - top) < 4) return;
      moved = true;
      node.x = Math.max(0, Math.min(4800, x + (next.clientX - left) / zoom));
      node.y = Math.max(0, Math.min(4800, y + (next.clientY - top) / zoom));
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
    const title = button(undefined, () => {
      selectNode(node.id);
      get('graph-' + node.id).querySelector('.graph-title').focus({ preventScroll: true });
    }, '编辑节点 ' + node.label);
    title.className = 'graph-title';
    title.title = node.label;
    const heading = element('span', undefined, 'graph-heading');
    heading.append(element('strong', node.label), element('small', spec.label));
    title.append(iconFor(node.type), heading);
    move(title, card, node);
    const ports = element('div', undefined, 'graph-ports');
    const left = element('div'), right = element('div');
    if (node.type !== 'input') {
      const input = button('输入', () => connect(node.id), '连接到 ' + node.label);
      input.id = 'port-' + node.id + '-in';
      input.disabled = working;
      left.append(input);
    }
    for (const [port, label] of spec.ports) {
      const output = button(label, () => {
        if (working) return;
        connection = { from: node.id, port };
        get('connection-state').textContent = `从「${node.label}」的「${label}」连线，点击目标节点的输入端口。`;
        drawGraph();
      }, `从 ${node.label} 连接${label}`);
      output.id = 'port-' + node.id + '-' + port;
      output.disabled = working;
      output.dataset.connection = String(connection?.from === node.id && connection.port === port);
      right.append(output);
    }
    ports.append(left, right);
    const summary = cardSummary(node);
    const remove = button('×', () => removeNode(node.id), '删除节点 ' + node.label);
    remove.className = 'secondary node-remove';
    remove.title = '删除节点';
    remove.disabled = working;
    card.append(title, remove, element('p', summary || '待配置', 'graph-type'), ports);
    graphNodes.append(card);
  }
  drawWires();
}

function connect(to) {
  if (working) return;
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
  } else if (['select', 'credential', 'category'].includes(spec.type)) {
    input = element('select');
    let choices;
    if (spec.type === 'credential') {
      choices = [['', '无凭据'], ...catalog.credentials.map(c => [c.id, c.label + ' · ' + c.host])];
    } else if (spec.type === 'category') {
      choices = [['', '全部分类'], ...catalog.categories.map(category => [category.id, category.name])];
      const current = node.config.category;
      if (current && !choices.some(([id]) => id === current)) choices.push([current, '分类暂不可用']);
    } else choices = spec.options.map(value => [value, catalog.operators[value] ?? value]);
    for (const [value, title] of choices) input.add(new Option(title, value));
  } else {
    input = element('input'); input.maxLength = spec.id === 'label' ? 80 : 2048;
    if (spec.type === 'number') { input.type = 'number'; input.min = 1; input.max = 10; }
    if (spec.type === 'decimal') { input.type = 'number'; input.min = .3; input.max = .95; input.step = .01; }
  }
  input.id = 'config-' + spec.id; label.htmlFor = input.id;
  input.disabled = working;
  input.value = spec.id === 'label' ? node.label : node.config[spec.id] ?? spec.value;
  input.addEventListener('input', () => {
    if (spec.id === 'label') { node.label = input.value; get('node-heading').textContent = node.label || '节点设置'; }
    else node.config[spec.id] = input.type === 'number' ? input.valueAsNumber : input.value;
    drawGraph();
    update();
  });
  wrapper.append(label, input);
  if (spec.id === 'minimum') wrapper.append(element('small', '范围 0.30–0.95。仅用于语义检索和混合检索。'));
  if (spec.type === 'category' && !catalog.categoriesOnline) wrapper.append(element('small', '自建分类暂未加载，请刷新重试。'));
  return wrapper;
}

function inspector() {
  const node = flow.graph.nodes.find(item => item.id === active);
  get('delete-node').hidden = !node;
  get('node-fields').replaceChildren();
  get('edge-list').replaceChildren();
  get('variable-section').hidden = !node || node.type === 'input';
  get('node-heading').textContent = node?.label || '节点设置';
  get('node-description').textContent = node ? catalog.nodes[node.type].description : '选择一个节点查看配置。';
  const guide = get('node-guide'), badge = get('node-icon');
  guide.hidden = badge.hidden = !node;
  guide.replaceChildren();
  if (!node) return;
  const presentation = presentations[node.type];
  badge.dataset.tone = presentation.tone;
  badge.textContent = presentation.icon;
  guide.append(element('strong', '配置示例'), element('p', presentation.hint),
    element('p', '输出字段 · ' + presentation.output));
  if (presentation.sample) {
    guide.append(button('使用示例输入', () => {
      get('run-input').value = JSON.stringify(presentation.sample, null, 2);
      openTest();
    }));
  }
  if (presentation.docs) {
    const link = element('a', '服务文档', 'secondary-link');
    link.href = presentation.docs;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    guide.append(link);
  }
  if (node.type === 'knowledge') {
    const link = element('a', '打开知识库使用指南', 'secondary-link');
    link.href = './knowledge.html?tab=guide';
    guide.append(link);
  }
  if (node.type === 'http') {
    for (const example of httpExamples) {
      const sample = element('details');
      const docs = element('a', '查看 Open-Meteo 接口文档', 'secondary-link');
      docs.href = example.docs;
      docs.target = '_blank';
      docs.rel = 'noopener noreferrer';
      sample.append(element('summary', example.name + '示例'),
        element('p', '请求方法选 GET，试跑输入填写 ' + example.input),
        element('code', example.url),
        element('p', '下游 JSON 提取节点的字段路径填 ' + example.path + '。'), docs);
      guide.append(sample);
    }
  }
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
    li.append(button('断开', () => {
      if (working) return;
      flow.graph.edges = flow.graph.edges.filter(item => item !== edge);
      update(); inspector(); drawGraph();
    }, `断开 ${source.label} 到 ${target.label}`));
    lines.append(li);
  }
  get('edge-list').append(element('h3', '已连接'), lines);
}

function selectNode(id) {
  active = id;
  renderJumpList();
  drawGraph();
  inspector();
  setTab('node');
}

function renderJumpList() {
  const jump = get('jump-node');
  jump.replaceChildren(new Option('定位节点', ''), ...flow.graph.nodes.map(n => new Option(n.label, n.id)));
}

function addNode(type) {
  const spec = catalog.nodes[type];
  const container = get('scene-scroll');
  const graph = flow.graph.nodes;
  if (graph.length >= 40) { get('connection-state').textContent = '每条工作流最多可放置 40 个节点。'; return; }
  const ids = new Set(graph.map(n => n.id));
  let id = type;
  for (let index = 2; ids.has(id); index++) id = type + index;
  const x = Math.min(4600, container.scrollLeft / zoom + 265);
  let y = Math.min(4600, container.scrollTop / zoom + 180);
  while (graph.some(n => Math.abs(n.x - x) < 198 && Math.abs(n.y - y) < 145)) y += 157;
  if (y > 4800) { get('connection-state').textContent = '请滚动画布到有空位的区域后再添加。'; return; }
  const config = Object.fromEntries(spec.fields.map(field => [field.id, field.value]));
  graph.push({ id, type, label: spec.label, x, y, config });
  update(); selectNode(id);
  revealNode(id);
  get('connection-state').textContent = `已添加「${spec.label}」。`;
}

function revealNode(id) {
  const node = flow.graph.nodes.find(item => item.id === id);
  get('scene-scroll').scrollTo({ left: Math.max(0, node.x * zoom - 30), top: Math.max(0, node.y * zoom - 30) });
}

async function openFlow(id) {
  flow = await api('/' + encodeURIComponent(id));
  const url = new URL(location.href); url.searchParams.set('id', id); history.replaceState(null, '', url);
  active = flow.graph.nodes[0]?.id; connection = null; dirty = false; deleted = null;
  get('flow-list').value = id;
  get('flow-name').value = flow.name;
  get('run-result').hidden = true;
  get('run-trace').replaceChildren();
  get('run-status').textContent = '';
  get('action-status').textContent = '';
  selectNode(active); controls();
  get('scene-scroll').scrollTo(0, 0);
  get('connection-state').textContent = '拖动节点标题调整位置。点击输出端口，再点击目标节点的「输入」连线。';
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
function openTest() {
  setTab('debug');
  get('run-input').focus();
}
get('open-test').addEventListener('click', openTest);
get('jump-node').addEventListener('change', event => {
  const id = event.target.value;
  if (id) { selectNode(id); revealNode(id); }
});
function setZoom(value) {
  zoom = Math.max(.55, Math.min(1.25, value));
  scene.style.zoom = zoom;
  get('zoom-reset').textContent = Math.round(zoom * 100) + '%';
  get('zoom-out').disabled = zoom <= .55;
  get('zoom-in').disabled = zoom >= 1.25;
  if (flow) drawWires();
}
get('zoom-out').addEventListener('click', () => setZoom(zoom - .15));
get('zoom-in').addEventListener('click', () => setZoom(zoom + .15));
get('zoom-reset').addEventListener('click', () => setZoom(1));
if (get('scene-scroll').clientWidth < 950) setZoom(.85);
addEventListener('resize', () => { if (flow) drawWires(); });
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && connection) { connection = null; get('connection-state').textContent = '已取消当前连线。'; drawGraph(); }
  const focusedCard = event.target.closest?.('.graph-node');
  if (event.key === 'Delete' && focusedCard && !working) {
    event.preventDefault();
    removeNode(focusedCard.id.slice('graph-'.length));
  }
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
function removeNode(id) {
  if (working) return;
  const node = flow.graph.nodes.find(item => item.id === id);
  const previous = flow.graph;
  flow.graph = { nodes: previous.nodes.filter(item => item.id !== id),
    edges: previous.edges.filter(edge => edge.from !== id && edge.to !== id) };
  connection = null;
  update();
  deleted = { graph: previous, id };
  selectNode(active === id ? flow.graph.nodes[0]?.id : active);
  controls();
  get('connection-state').textContent = `已移除「${node.label}」及其连线。`;
  get('undo-delete').focus({ preventScroll: true });
}
get('delete-node').addEventListener('click', () => removeNode(active));
get('undo-delete').addEventListener('click', () => {
  const { graph, id } = deleted;
  flow.graph = graph;
  update();
  selectNode(id);
  get('connection-state').textContent = '已恢复节点和连线。';
  get('graph-' + id)?.querySelector('.graph-title').focus({ preventScroll: true });
});

async function saveDraft() {
  if (!dirty) return '草稿已保存，没有新的改动。';
  get('action-status').textContent = '正在保存草稿…';
  flow = await api('/' + flow.id, 'PATCH', { name: get('flow-name').value, graph: flow.graph, revision: flow.revision });
  dirty = false;
  get('flow-name').value = flow.name;
  get('flow-list').selectedOptions[0].textContent = flow.name;
  drawGraph();
  renderJumpList();
  return '草稿已保存。';
}
get('save-flow').addEventListener('click', async () => {
  working = true; controls();
  try { get('action-status').textContent = await saveDraft(); }
  catch (error) { get('action-status').textContent = '保存失败。' + error.message; }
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
  const parts = report.outputs.map(out => out.text).join('\n\n').split(/(https:\/\/[^\s<>"，。]+)/gu);
  get('run-output').replaceChildren(...parts.map((part, index) => {
    if (index % 2 === 0) return document.createTextNode(part);
    const link = element('a', part);
    link.href = part;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  }));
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
    const input = parseInput();
    if (mode === 'draft' && dirty) get('action-status').textContent = await saveDraft();
    const report = await api('/' + id + '/run', 'POST', { mode, revision: flow.revision, input });
    drawTrace(report);
    if (mode === 'draft' && report.ok) flow.verified = true;
    get('run-status').textContent = report.ok ? (mode === 'published' ? `发布版 v${report.version} 已运行。` : '草稿运行成功。') : report.error || '执行未产生输出。';
  } catch (error) {
    get('run-status').textContent = error.message;
    if (mode === 'draft' && dirty) get('action-status').textContent = '草稿尚未保存。';
  }
  finally { working = false; controls(); }
}

get('run-form').addEventListener('submit', event => { event.preventDefault(); run('draft'); });
get('run-published').addEventListener('click', () => run('published'));
get('publish-flow').addEventListener('click', async () => {
  if (dirty || !flow.verified) {
    openTest();
    get('action-status').textContent = '请先试跑草稿。测试通过后再点发布。';
    return;
  }
  working = true; controls();
  try {
    flow = await api('/' + flow.id + '/publish', 'POST', { revision: flow.revision });
    setTab('debug');
    get('action-status').textContent = `已发布 v${flow.published.version}，可运行发布版。`;
  } catch (error) { get('action-status').textContent = '发布失败。' + error.message; }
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
