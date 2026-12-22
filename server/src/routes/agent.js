import { Router } from 'express';
import { z } from 'zod';
import Anthropic from '@anthropic-ai/sdk';
import { one, run } from '../db.js';
import { config } from '../config.js';
import { HttpError, requireAuth } from '../security/auth.js';
import { audit } from '../security/audit.js';
import { chatWithClaude, offlineChat, readMemory } from '../agent/agent.js';
import { carOut } from './cars.js';

const r = Router();
r.use(requireAuth);

r.get('/status', (req, res) => {
  res.json({ mode: config.agent.enabled ? 'claude' : 'offline', consent: Boolean(req.user.ai_consent_at), dailyLimit: config.agent.dailyLimit, memory: readMemory(req.user) });
});

// What the assistant remembers is the user's to see and wipe.
r.delete('/memory', (req, res) => {
  run('UPDATE users SET agent_memory = NULL WHERE id = ?', req.user.id);
  audit(req, 'agent.memory_cleared');
  res.json({ memory: {} });
});

r.post('/chat', async (req, res) => {
  // App Store 5.1.2(i): explicit permission before personal data goes to a third-party AI service
  if (!req.user.ai_consent_at) throw new HttpError(403, 'Please allow the assistant first', 'AI_CONSENT_REQUIRED');
  const { messages } = z.object({
    messages: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(2000) })).min(1).max(20),
  }).parse(req.body);
  if (messages.at(-1).role !== 'user') throw new HttpError(400, 'Last message must be from the user');

  const day = new Date().toISOString().slice(0, 10);
  const used = one('SELECT count FROM agent_usage WHERE user_id = ? AND day = ?', req.user.id, day)?.count || 0;
  if (used >= config.agent.dailyLimit) throw new HttpError(429, 'Daily assistant limit reached, try again tomorrow', 'AGENT_LIMIT');
  run('INSERT INTO agent_usage (user_id, day, count) VALUES (?,?,1) ON CONFLICT(user_id, day) DO UPDATE SET count = count + 1', req.user.id, day);

  // the client only sends plain text turns; the server owns tools and their results
  const history = messages.filter((m, i) => !(i === 0 && m.role === 'assistant'));
  let out;
  if (config.agent.enabled) {
    try {
      out = await chatWithClaude(req.user, history);
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
        console.error('[agent] credentials rejected, using offline assistant');
      } else if (e instanceof Anthropic.RateLimitError) {
        console.error('[agent] rate limited, using offline assistant');
      } else if (e instanceof Anthropic.APIConnectionError) {
        console.error('[agent] network error');
      } else if (e instanceof Anthropic.APIError) {
        console.error('[agent] API error', e.status, e.message);
      } else throw e;
      out = offlineChat(req.user, messages.at(-1).content);
    }
  } else {
    out = offlineChat(req.user, messages.at(-1).content);
  }
  audit(req, 'agent.chat', null, { mode: out.offline ? 'offline' : 'claude' });
  const cars = out.carIds.map((cid) => one("SELECT * FROM cars WHERE id = ? AND status = 'active'", cid)).filter(Boolean).map((c) => carOut(req, c));
  const ui = out.ui || {};
  const offers = (ui.offers || []).map((o) => ({ ...o, car: carOut(req, one('SELECT * FROM cars WHERE id = ?', o.carId)) }));
  res.json({
    reply: out.reply, cars, offers, compare: ui.compare || null, plan: ui.plan || null, alert: ui.alert || null, remembered: Boolean(ui.remembered),
    mode: out.offline ? 'offline' : 'claude',
  });
});

export default r;
