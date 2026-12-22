import { Router } from 'express';
import { z } from 'zod';
import { one, all, run, id } from '../db.js';
import { HttpError, requireAuth } from '../security/auth.js';
import { audit } from '../security/audit.js';

// Report & block — required for any app with user-generated content (App Store 1.2)
const r = Router();
r.use(requireAuth);

r.post('/reports', (req, res) => {
  const b = z.object({
    targetType: z.enum(['user', 'car', 'review', 'message']),
    targetId: z.string().max(64),
    reason: z.enum(['fraud', 'harassment', 'offensive', 'fake_listing', 'unsafe_car', 'discrimination', 'spam', 'other']),
    details: z.string().max(1000).optional(),
  }).parse(req.body);
  const dup = one("SELECT 1 FROM reports WHERE reporter_id = ? AND target_type = ? AND target_id = ? AND status = 'open'", req.user.id, b.targetType, b.targetId);
  if (dup) return res.json({ ok: true, duplicate: true });
  run('INSERT INTO reports (id,reporter_id,target_type,target_id,reason,details) VALUES (?,?,?,?,?,?)', id(), req.user.id, b.targetType, b.targetId, b.reason, b.details || null);
  // Auto-hide content after 3 independent reports until a moderator decides (we answer within 24h)
  const n = one("SELECT COUNT(DISTINCT reporter_id) n FROM reports WHERE target_type = ? AND target_id = ? AND status = 'open'", b.targetType, b.targetId).n;
  if (n >= 3 && b.targetType === 'review') run('UPDATE reviews SET hidden = 1 WHERE id = ?', b.targetId);
  if (n >= 3 && b.targetType === 'car') run("UPDATE cars SET status = 'paused' WHERE id = ? AND status = 'active'", b.targetId);
  audit(req, 'report.created', `${b.targetType}:${b.targetId}`, { reason: b.reason });
  res.status(201).json({ ok: true });
});

r.get('/blocks', (req, res) => {
  res.json({ items: all('SELECT b.blocked_id id, u.name FROM blocks b JOIN users u ON u.id = b.blocked_id WHERE b.blocker_id = ?', req.user.id) });
});
r.put('/blocks/:userId', (req, res) => {
  if (req.params.userId === req.user.id) throw new HttpError(400, 'You cannot block yourself');
  if (!one('SELECT 1 FROM users WHERE id = ?', req.params.userId)) throw new HttpError(404, 'User not found');
  run('INSERT OR IGNORE INTO blocks (blocker_id, blocked_id) VALUES (?,?)', req.user.id, req.params.userId);
  audit(req, 'user.blocked', req.params.userId);
  res.json({ ok: true });
});
r.delete('/blocks/:userId', (req, res) => {
  run('DELETE FROM blocks WHERE blocker_id = ? AND blocked_id = ?', req.user.id, req.params.userId);
  res.json({ ok: true });
});

export default r;
