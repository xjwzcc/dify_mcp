'use strict';

const assert = require('node:assert/strict');
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const { openHotelLibrary } = require('./hotel-library.cjs');
const { openOssLibrary } = require('./knowledge-oss.cjs');

test('private OSS migrates legacy passages, saves original revisions and restores the catalog and index', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'voicecare-oss-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const local = openHotelLibrary(directory);
  local.importFile({ category: 'hotel', filename: '旧资料.txt', contents: '早餐七点开放。' });
  const objects = new Map();
  const client = { async request(method, key, options) {
    if (key === '') return Buffer.from('<AccessControlPolicy><Grant>private</Grant></AccessControlPolicy>');
    assert.match(key, /^voicecare\/knowledge\/v1\//);
    if (method === 'PUT') {
      assert.equal(options.headers['x-oss-server-side-encryption'], 'AES256');
      objects.set(key, Buffer.from(options.body));
      return Buffer.alloc(0);
    }
    return objects.get(key) || null;
  } };
  const library = openOssLibrary(local, client);
  assert.equal((await library.overview()).documents.length, 1);
  await library.importFile({ category: 'nearby', filename: '停车说明.md', contents: '地下车库可以充电。' });
  await library.importFile({ category: 'nearby', filename: '停车说明.md', contents: '充电区维护中。' });
  const originals = [...objects].filter(([key]) => key.includes('/sources/')).map(([, value]) => value.toString());
  assert.deepEqual(originals, ['地下车库可以充电。', '充电区维护中。']);
  assert.equal(local.overview().documents.length, 1);
  await library.saveVectorArchive(Buffer.from('vector index sample'));
  writeFileSync(join(directory, 'library.json'), '[]');

  const restarted = openOssLibrary(local, client);
  const catalog = JSON.parse((await restarted.catalog()).body);
  assert.equal(catalog.length, 2);
  assert.equal(catalog[1].chunks[0].text, '充电区维护中。');
  assert.equal(catalog[1].source, undefined);
  assert.equal((await restarted.vectorArchive()).toString(), 'vector index sample');
  const category = await restarted.addCategory('会议服务');
  const metadata = await restarted.importFile({ category: category.id, filename: '会场.txt', contents: '可安排投影仪。' });
  const reopened = openOssLibrary(local, client);
  assert.deepEqual((await reopened.categories()).at(-1), category);
  const doc = await reopened.document(metadata.documents.at(-1).id, 0, 1);
  assert.equal(doc.segments[0].text, '可安排投影仪。');
});
