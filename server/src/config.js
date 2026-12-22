import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = process.env.DATA_DIR || path.join(root, 'data');
fs.mkdirSync(path.join(dataDir, 'private'), { recursive: true });
fs.mkdirSync(path.join(dataDir, 'public'), { recursive: true });

/**
 * Secrets: in production they MUST come from the environment (a secret store).
 * In development a random set is generated once and kept in data/.dev-secrets.json
 * so restarts don't log everyone out or make encrypted files unreadable.
 */
function loadSecrets() {
  const isProd = process.env.NODE_ENV === 'production';
  const fromEnv = {
    jwt: process.env.JWT_SECRET,
    master: process.env.MASTER_KEY, // 32 bytes, base64 — wraps per-file keys for ID documents
  };
  if (fromEnv.jwt && fromEnv.master) return fromEnv;
  if (isProd) throw new Error('JWT_SECRET and MASTER_KEY are required in production');
  const file = path.join(dataDir, '.dev-secrets.json');
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const s = {
    jwt: crypto.randomBytes(48).toString('base64'),
    master: crypto.randomBytes(32).toString('base64'),
  };
  fs.writeFileSync(file, JSON.stringify(s), { mode: 0o600 });
  return s;
}

const secrets = loadSecrets();

export const config = {
  port: Number(process.env.PORT || 4700),
  isProd: process.env.NODE_ENV === 'production',
  demo: process.env.DEMO !== 'false', // demo mode: simulated payment gateway + KYC auto-review allowed
  dataDir,
  dbFile: process.env.DB_FILE || path.join(dataDir, 'mishwar.db'),
  jwtSecret: new TextEncoder().encode(secrets.jwt),
  masterKey: Buffer.from(secrets.master, 'base64'),
  accessTtl: '15m',
  refreshTtlDays: 30,
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:8081,http://localhost:19006').split(','),
  appleBundleId: process.env.APPLE_BUNDLE_ID || 'jo.mishwar.app',
  agent: {
    model: process.env.AGENT_MODEL || 'claude-opus-5-5',
    dailyLimit: Number(process.env.AGENT_DAILY_LIMIT || 60),
    enabled: Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) && process.env.AGENT_MODE !== 'offline',
  },
  rules: {
    minAge: 21,
    minLicenseYears: 1,
    serviceFeeRate: 0.1,
    reviewWindowDays: 14,
    depositReleaseHours: 48,
    referralCredit: 5, // JOD: for the new renter at sign-up, and for the inviter after the friend's first finished trip
    pointsPerJod: 20, // loyalty: 20 points = 1 JOD of credit
  },
};
