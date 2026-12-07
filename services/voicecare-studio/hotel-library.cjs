'use strict';

const { createHash, randomUUID } = require('node:crypto');
const { readFileSync, writeFileSync, renameSync } = require('node:fs');
const { join } = require('node:path');
const { parseUpload } = require('./knowledge-chunks.cjs');

const builtInCategories = [
  { id: 'hotel', name: '酒店基础信息' }, { id: 'member', name: '酒店会员权益' },
  { id: 'room', name: '酒店客房介绍' }, { id: 'nearby', name: '酒店周边' },
];
const categoryPattern = /^(?:hotel|member|room|nearby|custom-[0-9a-f]{32})$/;
const importLimit = 240 * 1024;
const libraryLimit = 2 * 1024 * 1024;

function readJSON(path) {
  try {
    const result = JSON.parse(readFileSync(path, 'utf8'));
    if (!Array.isArray(result)) throw new Error('Invalid hotel workspace data');
    return result;
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

function writeJSON(path, value) {
  const next = path + '.new';
  writeFileSync(next, JSON.stringify(value), { mode: 0o600 });
  renameSync(next, path);
}

function createCategory(existing, name) {
  const normalized = typeof name === 'string' ? name.trim().normalize('NFKC') : '';
  if (!normalized || normalized.length > 40 || /[\x00-\x1f]/.test(normalized)) throw new Error('invalid_category');
  if ([...builtInCategories, ...existing].some(item => item.name.toLowerCase() === normalized.toLowerCase())) {
    throw new Error('duplicate_category');
  }
  if (existing.length >= 50) throw new Error('category_capacity');
  return { id: 'custom-' + randomUUID().replaceAll('-', ''), name: normalized };
}

function documentInfo(doc) {
  const { id, title, category, updated, revision, chunks, chunking } = doc;
  return { id, title, category, updated, revision: revision || updated, chunks: chunks.length, ...(chunking && { chunking }) };
}

function readDocument(documents, id, offset, limit) {
  const doc = documents.find(item => item.id === id);
  if (!doc) return null;
  return { ...documentInfo(doc), segments: doc.chunks.slice(offset, offset + limit).map((chunk, index) => ({
    number: offset + index + 1, text: chunk.text, keywords: chunk.keywords || [],
    ...(chunk.children && { children: chunk.children.map(text => ({ text })) }),
  })) };
}

function openHotelLibrary(dataPath) {
  const documents = join(dataPath, 'library.json');
  const categories = join(dataPath, 'categories.json');
  const feedback = join(dataPath, 'feedback.json');

  function overview(current = readJSON(documents), custom = readJSON(categories)) {
    return {
      categories: [...builtInCategories, ...custom],
      documents: current.map(documentInfo),
      feedback: readJSON(feedback).slice(0, 25).map(({ category, description, time }) =>
        ({ category, description, time })),
    };
  }

  function prepareImport(input, current, custom = []) {
    const { category, contents } = input;
    if (![...builtInCategories, ...custom].some(item => item.id === category)) throw new Error('invalid_knowledge_file');
    const { title, chunking, chunks } = parseUpload(input);
    const id = createHash('sha256').update(category + '\n' + title).digest('hex');
    const retained = current.filter(doc => doc.id !== id);
    const revision = createHash('sha256').update(JSON.stringify(chunking)).update('\0').update(contents).digest('hex');
    const saved = [...retained, { id, title, category, updated: new Date().toISOString(), revision, chunking, chunks }];
    const content = JSON.stringify(saved);
    if (saved.length > 80 || Buffer.byteLength(content) > libraryLimit) throw new Error('knowledge_capacity');
    return saved;
  }

  function importFile(upload) {
    const custom = readJSON(categories);
    const saved = prepareImport(upload, readJSON(documents), custom);
    writeJSON(documents, saved);
    return overview(saved, custom);
  }

  return { overview, importFile, prepareImport, readDocuments: () => readJSON(documents),
    categories: () => [...builtInCategories, ...readJSON(categories)],
    addCategory(name) {
      const existing = readJSON(categories);
      const category = createCategory(existing, name);
      writeJSON(categories, [...existing, category]);
      return category;
    },
    document: (id, offset, limit) => readDocument(readJSON(documents), id, offset, limit),
  };
}

module.exports = { openHotelLibrary, importLimit, builtInCategories, categoryPattern, createCategory, readDocument };
