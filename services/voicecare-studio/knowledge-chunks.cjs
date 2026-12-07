'use strict';

const textLimit = 145 * 1024;
const chunkLimit = 350;
const defaults = { mode: 'general', delimiter: '\n\n', maxLength: 650, overlap: 50,
  parentLength: 1400, childLength: 350, childDelimiter: '\n' };

function settingsFor(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('invalid_chunk_settings');
  const options = { ...defaults, ...input };
  const { mode, delimiter, maxLength, overlap, parentLength, childLength, childDelimiter } = options;
  const validDelimiter = value => typeof value === 'string' && value.length >= 1 && value.length <= 20 && !value.includes('\0');
  const within = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;
  if (!validDelimiter(delimiter)) throw new Error('invalid_chunk_settings');
  if (mode === 'general' && within(maxLength, 60, 1200) && within(overlap, 0, Math.floor(maxLength / 2))) {
    return { mode, delimiter, maxLength, overlap };
  }
  if (mode === 'parent-child' && within(parentLength, 120, 3000) && within(childLength, 60, Math.min(750, parentLength)) &&
      validDelimiter(childDelimiter)) {
    return { mode, delimiter, parentLength, childLength, childDelimiter };
  }
  throw new Error('invalid_chunk_settings');
}

function split(text, delimiter, maximum, overlap) {
  const points = Array.from(text);
  const delimiters = new Set([delimiter, '\n\n', '\n', '。', '！', '？', '. ', ' ']);
  const result = [];
  let cursor = 0;
  while (cursor < points.length) {
    const end = Math.min(cursor + maximum, points.length);
    const run = points.slice(cursor, end).join('');
    let length = end - cursor;
    if (end < points.length) {
      const floor = Math.max(overlap + 1, Math.ceil(maximum / 2));
      for (const separator of delimiters) {
        const found = run.lastIndexOf(separator);
        if (found < 0) continue;
        const cut = Array.from(run.slice(0, found + separator.length)).length;
        if (cut >= floor) { length = cut; break; }
      }
    }
    const content = points.slice(cursor, cursor + length).join('').trim();
    if (content) result.push(content);
    if (cursor + length >= points.length || result.length > chunkLimit) break;
    cursor += length - overlap;
  }
  return result;
}

function faqChunks(text) {
  let entries;
  try { entries = JSON.parse(text); } catch { throw new Error('invalid_knowledge_file'); }
  if (!Array.isArray(entries) || !entries.length || entries.length > chunkLimit) throw new Error('invalid_knowledge_file');
  return entries.map(entry => {
    if (!entry || typeof entry.answer !== 'string' || !entry.answer.trim() || entry.answer.length > 1200 ||
        !Array.isArray(entry.keywords) || !entry.keywords.length || entry.keywords.length > 20 ||
        entry.keywords.some(word => typeof word !== 'string' || !word.trim() || word.length > 100)) {
      throw new Error('invalid_knowledge_file');
    }
    return { text: entry.answer.trim(), keywords: entry.keywords.map(word => word.trim()) };
  });
}

function parseUpload({ filename, contents, settings }) {
  if (typeof filename !== 'string' || !filename.trim() || filename.length > 120 || /[\/\\\x00-\x1f]/.test(filename) ||
      typeof contents !== 'string' || !contents.trim() || Buffer.byteLength(contents) > textLimit || /[\x00\uFFFD]/.test(contents)) {
    throw new Error('invalid_knowledge_file');
  }
  const title = filename.trim().normalize('NFC'), ext = title.split('.').pop().toLowerCase();
  if (!['json', 'md', 'txt'].includes(ext)) throw new Error('unsupported_knowledge_file');
  const chunking = ext === 'json' ? { mode: 'faq' } : settingsFor(settings);
  const text = contents.replace(/\r\n?/g, '\n').trim();
  let chunks;
  if (chunking.mode === 'faq') {
    chunks = faqChunks(text);
  } else if (chunking.mode === 'general') {
    chunks = split(text, chunking.delimiter, chunking.maxLength, chunking.overlap).map(text => ({ text }));
  } else {
    chunks = split(text, chunking.delimiter, chunking.parentLength, 0).map(text => ({
      text, children: split(text, chunking.childDelimiter, chunking.childLength, 0),
    }));
  }
  const indexCount = chunks.reduce((total, chunk) => total + (chunk.children?.length || 1), 0);
  if (!chunks.length || indexCount > chunkLimit) throw new Error('chunk_capacity');
  return { title, chunking, chunks, indexCount };
}

module.exports = { parseUpload };
