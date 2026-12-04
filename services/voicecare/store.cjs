'use strict';

const { createHash, randomBytes, randomUUID } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const digest = value => createHash('sha256').update(value).digest('hex');
const secret = () => randomBytes(32).toString('base64url');

function openStore(path) {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS activation_codes (
      code_hash TEXT PRIMARY KEY NOT NULL DEFAULT '',
      expires_at INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS devices (
      id TEXT PRIMARY KEY NOT NULL DEFAULT '',
      token_hash TEXT UNIQUE NOT NULL DEFAULT '',
      revoked_at INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY NOT NULL DEFAULT '',
      device_id TEXT NOT NULL DEFAULT '' REFERENCES devices(id)
    );
    CREATE TABLE IF NOT EXISTS requests (
      device_id TEXT NOT NULL DEFAULT '' REFERENCES devices(id),
      id TEXT NOT NULL DEFAULT '',
      session_id TEXT NOT NULL DEFAULT '' REFERENCES sessions(id),
      input_hash TEXT NOT NULL DEFAULT '',
      started_at INTEGER NOT NULL DEFAULT 0,
      active_until INTEGER NOT NULL DEFAULT 0,
      status INTEGER NOT NULL DEFAULT 0,
      result TEXT,
      PRIMARY KEY (device_id, id)
    );
    CREATE INDEX IF NOT EXISTS requests_device_time ON requests (device_id, started_at);
    CREATE INDEX IF NOT EXISTS requests_session_active ON requests (session_id, active_until) WHERE status = 0;
  `);

  function transaction(callback) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = callback();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function createDevice() {
    const deviceId = randomUUID();
    const deviceToken = secret();
    db.prepare('INSERT INTO devices (id, token_hash) VALUES (?, ?)').run(deviceId, digest(deviceToken));
    return { deviceId, deviceToken };
  }

  return {
    close: () => db.close(),
    createDevice,
    issueCode(saveCode, now = Date.now()) {
      const code = secret();
      transaction(() => {
        db.prepare('DELETE FROM activation_codes WHERE expires_at <= ?').run(now);
        db.prepare('INSERT INTO activation_codes VALUES (?, ?)').run(digest(code), now + 24 * 60 * 60 * 1000);
        saveCode(code);
      });
    },
    activate(code, now = Date.now()) {
      return transaction(() => {
        const used = db.prepare('DELETE FROM activation_codes WHERE code_hash = ? AND expires_at > ?').run(digest(code), now);
        if (!used.changes) return null;
        return createDevice();
      });
    },
    deviceForToken(token) {
      return db.prepare('SELECT id FROM devices WHERE token_hash = ? AND revoked_at = 0').get(digest(token))?.id;
    },
    revoke(deviceId) {
      return db.prepare('UPDATE devices SET revoked_at = ? WHERE id = ? AND revoked_at = 0').run(Date.now(), deviceId).changes > 0;
    },
    start(deviceId, { requestId, sessionId, message }, { timeoutMs, rateLimit }, now = Date.now()) {
      const inputHash = digest(JSON.stringify([sessionId, message]));
      return transaction(() => {
        const previous = db.prepare('SELECT * FROM requests WHERE device_id = ? AND id = ?').get(deviceId, requestId);
        if (previous) {
          if (previous.input_hash !== inputHash) return { error: 'request_id_reused', status: 409 };
          if (previous.status) return { status: previous.status, body: JSON.parse(previous.result) };
          return previous.active_until > now
            ? { error: 'request_in_progress', status: 409 }
            : { error: 'upstream_outcome_unknown', status: 504 };
        }
        const session = sessionId && db.prepare('SELECT id FROM sessions WHERE id = ? AND device_id = ?').get(sessionId, deviceId);
        if (sessionId && !session) return { error: 'session_not_found', status: 404 };
        if (session && db.prepare('SELECT 1 FROM requests WHERE session_id = ? AND active_until > ? AND status = 0').get(sessionId, now)) {
          return { error: 'session_busy', status: 409 };
        }
        const recent = db.prepare('SELECT COUNT(*) AS count FROM requests WHERE device_id = ? AND started_at > ?').get(deviceId, now - 60_000);
        if (recent.count >= rateLimit) return { error: 'rate_limited', status: 429 };
        if (!session) {
          sessionId = randomUUID();
          db.prepare('INSERT INTO sessions (id, device_id) VALUES (?, ?)').run(sessionId, deviceId);
        }
        db.prepare(`INSERT INTO requests (device_id, id, session_id, input_hash, started_at, active_until)
          VALUES (?, ?, ?, ?, ?, ?)`).run(deviceId, requestId, sessionId, inputHash, now, now + timeoutMs + 5000);
        return { sessionId };
      });
    },
    finish(deviceId, requestId, status, body) {
      db.prepare('UPDATE requests SET status = ?, result = ? WHERE device_id = ? AND id = ?').run(status, JSON.stringify(body), deviceId, requestId);
    },
  };
}

module.exports = { openStore };
