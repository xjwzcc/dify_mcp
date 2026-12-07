'use strict';

const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const test = require('node:test');
const { builtInCategories, openHotelLibrary } = require('./hotel-library.cjs');
const { parseUpload } = require('./knowledge-chunks.cjs');

test('hotel library initializes empty, rejects invalid imports and persists category updates', t => {
  const path = mkdtempSync(join(tmpdir(), 'voicecare-hotel-'));
  t.after(() => rmSync(path, { recursive: true }));
  const lib = openHotelLibrary(path);
  assert.deepEqual(lib.overview(), { categories: builtInCategories, documents: [], feedback: [] });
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
  assert.notEqual(same.documents[0].revision, first.documents[0].revision);
  const next = lib.importFile({ filename: '早餐.json', category: 'member',
    contents: JSON.stringify([{ keywords: ['早餐'], answer: '隔离会员用例。' }]) });
  assert.deepEqual(next.documents.map(item => item.category), ['hotel', 'member']);
  assert.deepEqual(openHotelLibrary(path).overview(), next);
});

test('editors can create a category and inspect its indexed source passages', t => {
  const path = mkdtempSync(join(tmpdir(), 'voicecare-hotel-category-'));
  t.after(() => rmSync(path, { recursive: true }));
  const lib = openHotelLibrary(path);
  assert.throws(() => lib.addCategory(' 酒店周边 '), /duplicate_category/);
  const category = lib.addCategory(' 会议服务 ');
  assert.equal(category.name, '会议服务');
  const data = lib.importFile({ filename: '会议.json', category: category.id,
    contents: JSON.stringify([{ keywords: ['场地'], answer: '礼堂' }, { keywords: ['投影'], answer: '无线投影' }]) });
  const restarted = openHotelLibrary(path);
  assert.deepEqual(restarted.categories().at(-1), category);
  const doc = restarted.document(data.documents[0].id, 1, 1);
  assert.deepEqual(doc.segments, [{ number: 2, text: '无线投影', keywords: ['投影'] }]);
});

test('general overlaps survive preview and parent-child indexes match the submitted configuration', t => {
  const path = mkdtempSync(join(tmpdir(), 'voicecare-chunk-settings-'));
  t.after(() => rmSync(path, { recursive: true }));
  const lib = openHotelLibrary(path);
  const upload = { category: 'hotel', filename: '手册.md',
    contents: Array.from({ length: 178 }, (_, i) => String.fromCodePoint(0x4e00 + i)).join(''),
    settings: { mode: 'general', maxLength: 60, overlap: 10 } };
  const preview = parseUpload(upload);
  assert.equal(preview.chunks[0].text.slice(-10), preview.chunks[1].text.slice(0, 10));
  const original = lib.importFile(upload).documents[0];
  assert.throws(() => parseUpload({ ...upload, settings: { maxLength: 60, overlap: 60 } }), /invalid_chunk_settings/);
  upload.settings = { mode: 'parent-child', parentLength: 120, childLength: 60 };
  const parentPreview = parseUpload(upload);
  const updated = lib.importFile(upload).documents[0];
  assert.equal(updated.id, original.id);
  assert.notEqual(updated.revision, original.revision);
  assert.equal(parentPreview.indexCount, 3);
  const detail = lib.document(updated.id, 0, 1);
  assert.equal(detail.segments[0].text.length, 120);
  assert.deepEqual(detail.segments[0].children.map(row => row.text), parentPreview.chunks[0].children);
});
