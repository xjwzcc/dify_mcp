'use strict';

const labels = new Map([
  ['Router', ['意图分流', '按关键词顺序决定问题走哪条分支。']],
  ['Knowledge', ['知识检索', '选择资料分类、段落数和答复模板。']],
  ['Booking', ['客房预订', '收集入住条件，配置实时房态查询。']],
  ['Feedback', ['客诉反馈', '设置投诉分类、记录选项和跟进话术。']],
  ['Nearby', ['周边与路线', '调整地图搜索、出行和资料引用。']],
  ['Weather', ['天气查询', '设置默认城市和预报话术。']],
  ['Clock', ['日期与时间', '调整时区、日期和时钟格式。']],
  ['General', ['问候与兜底', '设置问候、感谢和兜底回复。']],
  ['Reply', ['回复 Prompt', '定义模型回复的角色、语气和规则。']],
]);
const endpoints = new Map([['ChatInput', ['Input', '用户提问']], ['ChatOutput', ['Output', '返回用户']]]);

function nodeKind(type) {
  if (type === 'VoiceCareHotelPromptReply') return 'Reply';
  const suffix = type?.match(/^VoiceCareEditableHotel(\w+)$/)?.[1];
  return labels.has(suffix) ? suffix : null;
}

function field(id, item) {
  if (!item || item.load_from_db || item.list) return null;
  const type = { BoolInput: 'boolean', IntInput: 'integer', DropdownInput: 'choice',
    MessageTextInput: 'text', MultilineInput: 'textarea' }[item._input_type];
  if (!type || item.proxy) return null;
  const bounds = { top_k: [1, 5], radius: [100, 10000], max_guests: [1, 99] }[id] || [0, 10000];
  return { id, label: item.display_name || id, description: item.info || '', type,
    value: item.value ?? (type === 'boolean' ? false : ''), options: item.options || [], bounds };
}

function selectNode(node, edges) {
  const kind = nodeKind(node.data?.type);
  if (!kind) return null;
  const [label, description] = labels.get(kind);
  const connected = new Set(edges.filter(edge => edge.target === node.id).map(edge => edge.data?.targetHandle?.fieldName));
  const fields = Object.entries(node.data.node.template)
    .map(([id, template]) => connected.has(id) ? null : field(id, template)).filter(Boolean);
  const first = { Reply: ['system_prompt', 'enable_model', 'reply_text'], Router: ['rules', 'builtin_fallback'],
    Knowledge: ['category_mode', 'top_k', 'hit_text'] }[kind] || [];
  const order = id => first.includes(id) ? first.indexOf(id) : first.length;
  fields.sort((a, b) => order(a.id) - order(b.id));
  return { id: node.id, kind, label, description, fields };
}

function openDraft(draft) {
  if (draft.locked || !draft.version_token) return null;
  const { nodes, edges } = draft.data;
  const editable = nodes.map(node => selectNode(node, edges)).filter(Boolean);
  const byId = new Map(editable.map(node => [node.id, node]));
  return {
    version: draft.version_token, title: draft.name,
    nodes: editable,
    diagram: {
      nodes: nodes.map(node => {
        const edit = byId.get(node.id);
        const [kind, label] = endpoints.get(node.data?.type) || [
          'Other', String(node.data?.node?.display_name || node.data?.type || 'Langflow 节点').slice(0, 80),
        ];
        return { id: node.id, kind: edit?.kind || kind, label: edit?.label || label, editable: Boolean(edit),
          order: Number.isFinite(node.position?.y) ? node.position.y : 0 };
      }),
      edges: edges.filter(edge => typeof edge.source === 'string' && typeof edge.target === 'string')
        .map(edge => ({ from: edge.source, to: edge.target, context: edge.data?.targetHandle?.fieldName === 'context' })),
    },
  };
}

function applyChanges(draft, input) {
  const view = openDraft(draft);
  if (!view || typeof input.node !== 'string' || !input.values || typeof input.values !== 'object'
      || Array.isArray(input.values)) return null;
  const criteria = view.nodes.find(node => node.id === input.node);
  if (!criteria) return null;
  const settings = draft.data.nodes.find(node => node.id === input.node).data.node.template;
  for (const [id, value] of Object.entries(input.values)) {
    const spec = criteria.fields.find(candidate => candidate.id === id);
    if (!spec || !validValue(spec, value)) return null;
    settings[id].value = value;
  }
  return draft.data;
}

function validValue(spec, value) {
  switch (spec.type) {
    case 'boolean': return typeof value === 'boolean';
    case 'integer': return Number.isInteger(value) && value >= spec.bounds[0] && value <= spec.bounds[1];
    case 'choice': return spec.options.includes(value);
    default: return typeof value === 'string' && value.length <= (spec.type === 'textarea' ? 5000 : 500);
  }
}

module.exports = { openDraft, applyChanges };
