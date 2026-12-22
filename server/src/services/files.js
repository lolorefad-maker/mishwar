import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { config } from '../config.js';
import { encryptFile, decryptFile, sniffImage, sha256 } from '../security/crypto.js';
import { HttpError } from '../security/auth.js';

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 12 },
});

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic' };

function checkImage(file) {
  const mime = sniffImage(file.buffer);
  if (!mime) throw new HttpError(415, 'Only photos (JPG, PNG, WEBP, HEIC) are allowed', 'BAD_FILE');
  return mime;
}

/** Identity documents: encrypted at rest with a per-file key; never publicly served. */
export function storePrivate(file) {
  const mime = checkImage(file);
  const name = `${crypto.randomUUID()}.bin`;
  fs.writeFileSync(path.join(config.dataDir, 'private', name), encryptFile(file.buffer), { mode: 0o600 });
  return { name, mime, sha256: sha256(file.buffer) };
}

export function readPrivate(name) {
  if (!/^[\w-]+\.bin$/.test(name)) throw new HttpError(400, 'Bad file', 'BAD_FILE');
  return decryptFile(fs.readFileSync(path.join(config.dataDir, 'private', name)));
}

/** Crypto-shred: delete the encrypted document once a decision has been made (data minimisation). */
export function purgePrivate(name) {
  if (!name || !/^[\w-]+\.bin$/.test(name)) return;
  try { fs.unlinkSync(path.join(config.dataDir, 'private', name)); } catch { /* already gone */ }
}

/** Car & trip photos: random unguessable names, served from /media. */
export function storePublic(file) {
  const mime = checkImage(file);
  const name = `${crypto.randomBytes(16).toString('hex')}.${EXT[mime]}`;
  fs.writeFileSync(path.join(config.dataDir, 'public', name), file.buffer);
  return { name, mime, sha256: sha256(file.buffer) };
}

export const mediaUrl = (req, name) => `${req.protocol}://${req.get('host')}/media/${name}`;
