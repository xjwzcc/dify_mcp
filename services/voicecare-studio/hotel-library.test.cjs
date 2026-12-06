'use strict';

const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const test = require('node:test');
const { openHotelLibrary } = require('./hotel-library.cjs');

test('hotel library initializes empty, rejects invalid imports and persists category updates', t => {
  const path = mkdtempSync(join(tmpdir(), 'voicecare-hotel-'));
  t.after(() => rmSync(path, { recursive: true }));
  const lib = openHotelLibrary(path);
  assert.deepEqual(lib.overview(), { documents: [], feedback: [] });
  assert.throws(() => lib.importFile({ filename: '../test.md', category: 'hotel', contents: '测试' }),
    /invalid_knowledge_file/);
  assert.throws(() => lib.importFile({ filename: '酒店.pdf', category: 'hotel', contents: '测试' }),
    /unsupported_knowledge_file/);
  assert.throws(() => lib.importFile({ filename: '早餐.json', category: 'hotel', contents: '{}' }),
    /invalid_knowledge_file/);
  const first = lib.importFile({ filename: '早餐.json', category: 'hotel',
    contents: JSON.stringify([{ keywords: ['早餐'], answer: '隔离场景中仅用于测试。' }]) });
  assert.equal(first.documents[0].chunks, 1);
  const same = lib.importFile({ filename: '早餐.json', category: 'hotel',
    contents: JSON.stringify([{ keywords: ['早餐'], answer: '更新后的隔离用例。' }]) });
  assert.equal(same.documents.length, 1);
  assert.equal(same.documents[0].id, first.documents[0].id);
  const next = lib.importFile({ filename: '早餐.json', category: 'member',
    contents: JSON.stringify([{ keywords: ['早餐'], answer: '隔离会员用例。' }]) });
  assert.deepEqual(next.documents.map(item => item.category), ['hotel', 'member']);
  assert.deepEqual(openHotelLibrary(path).overview(), next);
});
