import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import path from 'node:path';
import { ZodError } from 'zod';
import multer from 'multer';
import { config } from './config.js';
import './db.js';
import { HttpError } from './security/auth.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import walletRoutes from './routes/wallet.js';
import carRoutes from './routes/cars.js';
import bookingRoutes from './routes/bookings.js';
import safetyRoutes from './routes/safety.js';
import adminRoutes from './routes/admin.js';
import agentRoutes from './routes/agent.js';
import alertRoutes from './routes/alerts.js';
import { shareRoutes, sharePage } from './routes/live.js';

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // behind one reverse proxy (Render / Cloudflare) — correct client IPs for rate limits

app.use(helmet({
  contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], imgSrc: ["'self'"], frameAncestors: ["'none'"] } },
  crossOriginResourcePolicy: { policy: 'cross-origin' }, // so the app can load car photos
  hsts: config.isProd ? { maxAge: 63072000, includeSubDomains: true, preload: true } : false,
}));
// Native apps send no Origin header; browsers (Expo web in development) must be on the allowlist.
app.use(cors({ origin: (o, cb) => cb(null, !o || config.corsOrigins.includes(o) || (!config.isProd && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o))) }));
app.use(express.json({ limit: '100kb' }));
app.use(rateLimit({ windowMs: 60e3, limit: Number(process.env.RATE_LIMIT || 240), standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many requests. Slow down a little.', code: 'RATE_LIMITED' } }));

app.get('/health', (_req, res) => res.json({ ok: true, service: 'mishwar', demo: config.demo, agent: config.agent.enabled ? 'claude' : 'offline' }));
app.use('/media', express.static(path.join(config.dataDir, 'public'), { maxAge: '7d', index: false, dotfiles: 'deny', fallthrough: false }));

app.use('/v1/auth', authRoutes);
app.use('/v1/users/me', walletRoutes);
app.use('/v1/users', userRoutes);
app.use('/v1/cars', carRoutes);
app.use('/v1/bookings', bookingRoutes);
app.use('/v1/safety', safetyRoutes);
app.use('/v1/admin', adminRoutes);
app.use('/v1/agent', agentRoutes);
app.use('/v1/alerts', alertRoutes);
app.use('/v1/share', shareRoutes);
app.get('/t/:token', rateLimit({ windowMs: 60e3, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false }), sharePage);

app.use((_req, _res, next) => next(new HttpError(404, 'Not found', 'NOT_FOUND')));

// One error format; never leak stack traces or SQL to clients.
app.use((err, req, res, _next) => {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: 'Some fields are invalid', code: 'VALIDATION', fields: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
  }
  if (err instanceof multer.MulterError) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Photo is too large (max 8 MB)' : 'Upload failed', code: err.code });
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, code: err.code || 'ERROR' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON', code: 'BAD_JSON' });
  if (err.status === 404 && req.path.startsWith('/media')) return res.status(404).end();
  console.error(err);
  res.status(500).json({ error: 'Something went wrong. Please try again.', code: 'SERVER_ERROR' });
});

