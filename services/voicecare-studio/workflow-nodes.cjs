'use strict';

const { categoryPattern } = require('./hotel-library.cjs');

const field = (id, label, type, value, options) => ({ id, label, type, value, options });
const text = (id, label, value = '') => field(id, label, 'text', value);
const multi = (id, label, value = '') => field(id, label, 'textarea', value);
const select = (id, label, options) => field(id, label, 'select', options[0], options);
const credential = field('credential', '连接凭据', 'credential', '');
const NEXT = [['next', '下一步']];
const nodes = {
  input: { label: '开始', group: '流程', description: '声明试跑输入。可输入普通文本或 JSON 对象。', ports: NEXT,
    fields: [text('placeholder', '输入说明', '输入问题，或填写 JSON 对象')] },
  output: { label: '输出', group: '流程', description: '返回文本或节点值；空白时返回上游输出。', ports: [],
    fields: [multi('template', '返回内容', '{{previous.text}}')] },
  condition: { label: '条件分支', group: '流程', description: '比较两个值，执行满足条件的路径。', ports: [['true', '成立'], ['false', '否则']],
    fields: [text('left', '比较值', '{{input.question}}'), select('operator', '匹配规则', ['contains', 'equals', 'notEquals', 'startsWith', 'greater', 'less', 'empty', 'notEmpty']), text('right', '期望值')] },
  template: { label: '文本模板', group: '转换', description: '引用输入或上游字段，组合成文本。', ports: NEXT,
    fields: [multi('template', '文本模板', '{{input.question}}')] },
  extract: { label: 'JSON 提取', group: '转换', description: '按字段路径读取对象成员，支持数组下标。', ports: NEXT,
    fields: [text('source', '来源变量', '{{previous.body}}'), text('path', '字段路径', 'name')] },
  http: { label: 'HTTP 请求', group: '工具', description: '调用公网 HTTPS API，并获取状态码和响应体。', ports: NEXT,
    fields: [select('method', '请求方法', ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD']), text('url', 'HTTPS 地址'),
      multi('headers', '请求头（JSON 对象）', '{}'), multi('body', '请求正文'), credential] },
  knowledge: { label: '知识检索', group: '工具', description: '按分类和检索方式返回工作区知识库中的匹配段落。', ports: NEXT,
    fields: [text('query', '搜索问题', '{{input.question}}'), select('mode', '检索方式', ['hybrid', 'semantic', 'keyword']),
      field('category', '资料分类', 'category', ''), field('limit', '返回段数', 'number', 3),
      field('minimum', '最低语义相似度', 'decimal', .47)] },
  clock: { label: '日期与时间', group: '工具', description: '返回指定时区的日期、时间和星期。', ports: NEXT,
    fields: [text('zone', '时区', 'Asia/Shanghai')] },
  weather: { label: '天气预报', group: '客服工具', description: '按城市查询当天或未来两天的天气、气温和降水概率。', ports: NEXT,
    fields: [text('city', '城市', '{{input.city}}'), text('region', '地区限定（可选）'),
      select('day', '预报日期', ['today', 'tomorrow', 'later'])] },
  map: { label: '地图搜索', group: '客服工具', description: '生成高德地图地点搜索链接。', ports: NEXT,
    fields: [text('place', '地点关键词', '{{input.place}}'), text('city', '限制城市（可选）', '{{input.city}}')] },
  handoff: { label: '人工客服入口', group: '客服工具', description: '返回人工客服入口和引导话术。', ports: NEXT,
    fields: [text('url', '客服入口 HTTPS 地址'), multi('message', '引导话术', '请打开客服入口联系人工客服。')] },
  queue: { label: 'Chatwoot 队列查询', group: '客服工具', description: '读取客服队列的会话数量。', ports: NEXT,
    fields: [text('url', 'Chatwoot 站点', 'https://app.chatwoot.com'),
      text('account', '账户 ID'), text('inbox', '收件箱 ID（可选）'), credential] },
  llm: { label: 'LLM', group: '工具', description: '调用兼容 Chat Completions 的模型，执行系统 Prompt。', ports: NEXT,
    fields: [text('url', 'Chat Completions 地址', 'https://api.deepseek.com/chat/completions'), text('model', '模型', 'deepseek-flash'),
      multi('prompt', '系统 Prompt', '请简洁、准确地回答。'), multi('message', '用户输入', '{{input.question}}'), credential] },
};

const operators = { contains: '包含', equals: '等于', notEquals: '不等于', startsWith: '开头是', greater: '大于',
  less: '小于', empty: '为空', notEmpty: '不为空', hybrid: '混合检索', semantic: '语义检索', keyword: '关键词检索',
  today: '今天', tomorrow: '明天', later: '后天',
  '': '全部分类', hotel: '酒店基础信息', member: '会员权益', room: '客房介绍', nearby: '酒店周边' };

const idPattern = /^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/;
const portPattern = /^[a-z0-9_]+$/;
const pathPattern = /^(?:[a-zA-Z0-9_-]+)(?:\.[a-zA-Z0-9_-]+)*$/;
const variablePattern = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;
const forbiddenFields = new Set(['__proto__', 'prototype', 'constructor']);
const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
const asText = value => value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);

class WorkflowError extends Error {
  constructor(message, status = 422) {
    super(message);
    this.status = status;
  }
}

function required(condition, message, status) {
  if (!condition) throw new WorkflowError(message, status);
}

function nodeConfig(type) {
  return Object.fromEntries(nodes[type].fields.map(item => [item.id, item.value]));
}

function access(value, path) {
  if (!pathPattern.test(path)) throw new WorkflowError('变量路径格式错误。');
  for (const key of path.split('.')) {
    if (forbiddenFields.has(key) || !value || typeof value !== 'object' || !Object.hasOwn(value, key)) return undefined;
    value = value[key];
  }
  return value;
}

function resolve(textValue, variables) {
  const exact = String(textValue).match(/^\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}$/);
  return exact ? access(variables, exact[1]) : interpolate(textValue, variables);
}

function interpolate(textValue, variables, encode = asText) {
  const content = String(textValue).replace(variablePattern, (_match, path) => encode(access(variables, path)));
  required(content.length <= 65536, '模板展开后的内容过长。');
  return content;
}

function checkGraph(graph) {
  required(isObject(graph) && Array.isArray(graph.nodes) && Array.isArray(graph.edges), '工作流格式无效。');
  required(graph.nodes.length <= 40 && graph.edges.length <= 100, '每条流程最多可包含 40 个节点和 100 条连线。');
  const byId = new Map();
  const normalized = graph.nodes.map(node => {
    required(node && typeof node.id === 'string' && idPattern.test(node.id) && typeof node.type === 'string'
      && Object.hasOwn(nodes, node.type) && !byId.has(node.id), '节点 ID 或类型无效。');
    required(typeof node.label === 'string' && !!node.label.trim() && node.label.length <= 80, '节点名称须为 1 到 80 字。');
    required(Number.isFinite(node.x) && Number.isFinite(node.y) && node.x >= 0 && node.x <= 4800 && node.y >= 0 && node.y <= 4800, '节点位置无效。');
    const config = nodeConfig(node.type);
    for (const item of nodes[node.type].fields) {
      if (!Object.hasOwn(node.config || {}, item.id)) continue;
      const v = node.config[item.id];
      if (item.type === 'select') required(item.options.includes(v), '节点选项无效。');
      else if (item.type === 'number') required(Number.isInteger(v) && v >= 1 && v <= 10, '返回段数须为 1 到 10。');
      else if (item.type === 'decimal') required(Number.isFinite(v) && v >= .3 && v <= .95, '语义相似度须为 0.30 到 0.95。');
      else if (item.type === 'category') required(v === '' || (typeof v === 'string' && categoryPattern.test(v)), '资料分类无效。');
      else required(typeof v === 'string' && v.length <= (item.type === 'textarea' ? 8000 : 2048), '节点内容过长或类型错误。');
      config[item.id] = v;
    }
    const canonical = { id: node.id, type: node.type, label: node.label.trim(), x: Math.round(node.x), y: Math.round(node.y), config };
    byId.set(node.id, canonical);
    return canonical;
  });
  const seen = new Set();
  const edges = graph.edges.map(edge => {
    required(edge && byId.has(edge.from) && byId.has(edge.to) && edge.from !== edge.to, '连线端点无效。');
    const origin = byId.get(edge.from);
    required(portPattern.test(edge.port) && nodes[origin.type].ports.some(([id]) => id === edge.port), '连线的输出端口无效。');
    required(byId.get(edge.to).type !== 'input', '开始节点不接收入线。');
    const key = [edge.from, edge.port, edge.to].join(':');
    required(!seen.has(key), '同一输出端口与目标之间已有连线。');
    seen.add(key);
    return { from: edge.from, port: edge.port, to: edge.to };
  });
  return { nodes: normalized, edges };
}

function plan(graph) {
  const work = checkGraph(graph);
  const starts = work.nodes.filter(node => node.type === 'input');
  required(starts.length === 1 && work.nodes.some(node => node.type === 'output'), '请添加一个开始节点和至少一个输出节点。');
  const incoming = new Map(work.nodes.map(node => [node.id, []]));
  const outgoing = new Map(work.nodes.map(node => [node.id, []]));
  const byId = new Map(work.nodes.map(node => [node.id, node]));
  for (const edge of work.edges) {
    incoming.get(edge.to).push(edge);
    outgoing.get(edge.from).push(edge);
  }
  for (const node of work.nodes) {
    for (const [port, label] of nodes[node.type].ports) {
      required(outgoing.get(node.id).some(edge => edge.port === port), `请连接「${node.label}」的「${label}」端口。`);
    }
  }
  const remaining = new Map(work.nodes.map(node => [node.id, incoming.get(node.id).length]));
  const queue = [starts[0]];
  for (let i = 0; i < queue.length; i++) {
    for (const edge of outgoing.get(queue[i].id)) {
      remaining.set(edge.to, remaining.get(edge.to) - 1);
      if (remaining.get(edge.to) === 0) queue.push(byId.get(edge.to));
    }
  }
  required(queue.length === work.nodes.length, '请连接所有节点，并移除循环连线。');
  return { queue, incoming };
}

function compare(left, right, op) {
  const a = asText(left), b = asText(right);
  switch (op) {
    case 'contains': return a.includes(b);
    case 'equals': return a === b;
    case 'notEquals': return a !== b;
    case 'startsWith': return a.startsWith(b);
    case 'empty': return a.trim().length === 0;
    case 'notEmpty': return a.trim().length > 0;
    case 'greater': return !!a.trim() && !!b.trim() && Number(a) > Number(b);
    case 'less': return !!a.trim() && !!b.trim() && Number(a) < Number(b);
  }
}

function parsed(textValue, message) {
  try { return JSON.parse(textValue); } catch { throw new WorkflowError(message); }
}

async function runNode(node, vars, services, signal) {
  const c = node.config;
  switch (node.type) {
    case 'input': return vars.input;
    case 'output': {
      const value = c.template ? resolve(c.template, vars) : vars.previous;
      return { value, text: asText(value) };
    }
    case 'template': return { text: interpolate(c.template, vars) };
    case 'condition': {
      const matched = compare(resolve(c.left, vars), resolve(c.right, vars), c.operator);
      return { matched, branch: matched ? 'true' : 'false', text: asText(vars.previous?.text ?? vars.input.question) };
    }
    case 'extract': {
      let obj = resolve(c.source, vars);
      if (typeof obj === 'string') obj = parsed(obj, 'JSON 提取的来源不是有效的 JSON。');
      const value = c.path ? access(obj, c.path) : obj;
      required(value !== undefined, 'JSON 中未找到指定字段。');
      return { value, text: asText(value) };
    }
    case 'http': return services.request(c, vars, signal);
    case 'llm': return services.model(c, vars, signal);
    case 'weather':
    case 'map':
    case 'handoff':
    case 'queue': return services[node.type](c, vars, signal);
    case 'clock': {
      let format;
      const zone = c.zone.trim();
      try {
        format = new Intl.DateTimeFormat('zh-CN', { timeZone: zone, year: 'numeric', month: '2-digit',
          day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'long', hourCycle: 'h23' });
      } catch { throw new WorkflowError('时区无效，请填写例如 Asia/Shanghai 或 UTC。'); }
      const parts = Object.fromEntries(format.formatToParts(new Date()).map(({ type, value }) => [type, value]));
      const date = [parts.year, parts.month, parts.day].join('-');
      const time = [parts.hour, parts.minute, parts.second].join(':');
      return { date, time, weekday: parts.weekday, zone, text: `${date} ${time} ${parts.weekday}` };
    }
    case 'knowledge': {
      const query = interpolate(c.query, vars).trim();
      required(query && query.length <= 2000, '知识检索问题须为 1 到 2000 字。');
      const result = await services.knowledge({ query, category: c.category, mode: c.mode, limit: c.limit, minimum: c.minimum });
      const passages = result.results || [];
      return { passages, count: passages.length,
        text: passages.map(passage => `来源：${passage.title}\n${passage.text}`).join('\n\n') };
    }
  }
}

async function execute(graph, input, services) {
  const { queue, incoming } = plan(graph);
  const signal = AbortSignal.timeout(23000);
  const active = new Map(), outputs = [], trace = [];
  const vars = { input: { ...input, question: asText(input.question), text: asText(input.question) }, nodes: Object.create(null) };
  for (const node of queue) {
    const edges = incoming.get(node.id).filter(edge => active.get(edge.from)?.has(edge.port));
    if (node.type !== 'input' && !edges.length) {
      trace.push({ id: node.id, title: node.label, status: 'skipped' });
      continue;
    }
    vars.previous = edges.length ? vars.nodes[edges.at(-1).from] : {};
    const start = Date.now();
    try {
      signal.throwIfAborted();
      const result = await runNode(node, vars, services, signal);
      vars.nodes[node.id] = result;
      active.set(node.id, new Set(node.type === 'condition' ? [result.branch] : ['next']));
      const rendered = asText(result);
      trace.push({ id: node.id, title: node.label, status: 'success', ms: Date.now() - start,
        output: rendered.length <= 4500 ? result : rendered.slice(0, 4500) + '…' });
      if (node.type === 'output') outputs.push({ id: node.id, label: node.label, value: result.value, text: result.text });
    } catch (error) {
      const message = error instanceof WorkflowError ? error.message : signal.aborted ? '流程执行超时。' : '节点执行失败，请检查配置或上游服务。';
      trace.push({ id: node.id, title: node.label, status: 'error', ms: Date.now() - start, error: message });
      return { ok: false, trace, outputs, error: message };
    }
  }
  return { ok: outputs.length > 0, trace, outputs };
}

module.exports = { nodes, operators, nodeConfig, checkGraph, execute, WorkflowError, required, isObject, interpolate, asText, parsed };
