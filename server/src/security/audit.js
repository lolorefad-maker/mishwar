import { db, one, all } from '../db.js';
import { sha256 } from './crypto.js';

/**
 * Tamper-evident audit log: every entry stores the hash of the previous one.
 * Editing or deleting any row breaks the chain, which verifyAuditChain() detects.
 */
export function audit(req, action, target = null, meta = null) {
  const last = one('SELECT hash FROM audit_log ORDER BY seq DESC LIMIT 1');
  const prev = last?.hash || 'GENESIS';
  const userId = req?.user?.id || null;
  const ip = req?.ip || null;
  const created = new Date().toISOString();
  const metaStr = meta ? JSON.stringify(meta) : null;
  const hash = sha256([prev, userId, action, target, ip, metaStr, created].join('|'));
  db.prepare('INSERT INTO audit_log (user_id,action,target,ip,meta,created_at,prev_hash,hash) VALUES (?,?,?,?,?,?,?,?)')
    .run(userId, action, target, ip, metaStr, created, prev, hash);
}

export function verifyAuditChain() {
  let prev = 'GENESIS';
  const rows = all('SELECT * FROM audit_log ORDER BY seq');
  for (const r of rows) {
    const h = sha256([prev, r.user_id, r.action, r.target, r.ip, r.meta, r.created_at].join('|'));
    if (r.prev_hash !== prev || r.hash !== h) return { ok: false, brokenAt: r.seq, entries: rows.length };
    prev = r.hash;
  }
  return { ok: true, entries: rows.length };
}
