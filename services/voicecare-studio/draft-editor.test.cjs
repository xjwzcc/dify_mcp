'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { openDraft, applyChanges } = require('./draft-editor.cjs');

test('a Prompt editor saves only exposed fields and never returns credentials', () => {
  const draft = { name: '酒店客服', locked: false, version_token: 'v1', data: { nodes: [{
    id: 'reply', data: { type: 'VoiceCareHotelPromptReply', node: { template: {
      system_prompt: { _input_type: 'MultilineInput', value: '原话术' },
      enable_model: { _input_type: 'BoolInput', value: false },
      reply_text: { _input_type: 'MultilineInput', value: '{{reply}}' },
      deepseek_api_key: { _input_type: 'SecretStrInput', value: 'stored', load_from_db: true },
      code: { type: 'code', value: 'hidden' },
    } } },
  }], edges: [{ target: 'reply', data: { targetHandle: { fieldName: 'reply_text' } } }] } };
  const view = openDraft(draft);
  assert.deepEqual(view.nodes[0].fields.map(field => field.id), ['system_prompt', 'enable_model']);
  assert.equal(applyChanges(draft, { node: 'reply', values: { deepseek_api_key: 'new' } }), null);
  assert.equal(applyChanges(draft, { node: 'reply', values: { reply_text: 'new' } }), null);
  assert.equal(applyChanges(draft, { node: 'reply', values: { enable_model: 'yes' } }), null);
  assert.equal(applyChanges(draft, { node: 'reply', values: { system_prompt: '使用简体中文回复', enable_model: true } }),
    draft.data);
  assert.equal(openDraft(draft).nodes[0].fields[0].value, '使用简体中文回复');
});
