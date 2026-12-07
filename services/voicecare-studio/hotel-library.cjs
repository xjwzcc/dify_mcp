'use strict';

const { createHash } = require('node:crypto');
const { readFileSync, writeFileSync, renameSync } = require('node:fs');
const { join } = require('node:path');

const categories = ['hotel', 'member', 'room', 'nearby'];
const importLimit = 240 * 1024;
const libraryLimit = 2 * 1024 * 1024;
const textLimit = 145 * 1024;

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

function textChunks(text) {
  const result = [];
  let block = '';
  for (const paragraph of text.replace(/\r\n/g, '\n').split(/\n\s*\n/)) {
    const pieces = paragraph.match(/[\s\S]{1,650}/gu) || [];
    for (const piece of pieces) {
      const next = piece.trim();
      if (!next) continue;
      if (block && block.length + next.length > 720) {
        result.push({ text: block });
        block = '';
      }
      block += (block ? '\n\n' : '') + next;
    }
  }
  if (block) result.push({ text: block });
  return result;
}

function faqChunks(text) {
  const entries = JSON.parse(text);
  if (!Array.isArray(entries) || !entries.length || entries.length > 350) throw new Error('invalid_knowledge_file');
  return entries.map(entry => {
    if (!entry || typeof entry.answer !== 'string' || !entry.answer.trim() || entry.answer.length > 1200 ||
        !Array.isArray(entry.keywords) || !entry.keywords.length || entry.keywords.length > 20 ||
        entry.keywords.some(word => typeof word !== 'string' || !word.trim() || word.length > 100)) {
      throw new Error('invalid_knowledge_file');
    }
    return { text: entry.answer.trim(), keywords: entry.keywords.map(word => word.trim()) };
  });
}

function openHotelLibrary(dataPath) {
  const documents = join(dataPath, 'library.json');
  const feedback = join(dataPath, 'feedback.json');

  function overview(current = readJSON(documents)) {
    return {
      documents: current.map(({ id, title, category, updated, chunks }) => ({
        id, title, category, updated, chunks: chunks.length,
      })),
      feedback: readJSON(feedback).slice(0, 25).map(({ category, description, time }) =>
        ({ category, description, time })),
    };
  }

  function prepareImport({ category, filename, contents }, current) {
    if (!categories.includes(category) || typeof filename !== 'string' || !filename.trim() ||
        filename.length > 120 || /[\/\\\x00-\x1f]/.test(filename) ||
        typeof contents !== 'string' || !contents.trim() || Buffer.byteLength(contents) > textLimit ||
        /[\x00\uFFFD]/.test(contents)) {
      throw new Error('invalid_knowledge_file');
    }
    const title = filename.trim().normalize('NFC');
    const ext = title.split('.').pop().toLowerCase();
    if (!['json', 'md', 'txt'].includes(ext)) throw new Error('unsupported_knowledge_file');
    let chunks;
    try {
      chunks = ext === 'json' ? faqChunks(contents) : textChunks(contents);
    } catch {
      throw new Error('invalid_knowledge_file');
    }
    if (!chunks.length || chunks.length > 350) throw new Error('invalid_knowledge_file');
    const id = createHash('sha256').update(category + '\n' + title).digest('hex');
    const retained = current.filter(doc => doc.id !== id);
    const saved = [...retained, { id, title, category, updated: new Date().toISOString(), chunks }];
    const content = JSON.stringify(saved);
    if (saved.length > 80 || Buffer.byteLength(content) > libraryLimit) throw new Error('knowledge_capacity');
    return saved;
  }

  function importFile(upload) {
    const saved = prepareImport(upload, readJSON(documents));
    const next = documents + '.new';
    writeFileSync(next, JSON.stringify(saved), { mode: 0o600 });
    renameSync(next, documents);
    return overview(saved);
  }

  return { overview, importFile, prepareImport, readDocuments: () => readJSON(documents) };
}

module.exports = { openHotelLibrary, importLimit };
