// Content moderation for user-generated content (App Store guideline 1.2):
// filters abusive words and stops contact details from leaking before a booking is confirmed
// (the main way P2P rental fraud moves people off-platform).

const BAD = [
  'fuck', 'shit', 'bitch', 'asshole', 'bastard', 'dick',
  'كلب', 'حمار', 'حقير', 'تافه', 'منيوك', 'شرموط', 'عرص', 'خرا', 'زبالة', 'واطي',
];

const PHONE = /(?:\+?962|00962|0)?\s*7[789](?:[\s-]?\d){7}|(?:\d[\s-]?){9,}/g;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.]+/g;
const URL = /\b(?:https?:\/\/|www\.)\S+|\b(?:wa\.me|t\.me|instagram\.com|snapchat\.com)\/\S*/gi;
const ARABIC_DIGITS = /[٠-٩]/g;

const normalizeDigits = (s) => s.replace(ARABIC_DIGITS, (d) => String(d.charCodeAt(0) - 0x0660));

export function cleanText(text, { allowContacts = true } = {}) {
  let body = normalizeDigits(String(text)).trim();
  let flagged = false;
  for (const w of BAD) {
    const re = new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    if (re.test(body)) { flagged = true; body = body.replace(re, '***'); }
  }
  if (!allowContacts) {
    const before = body;
    body = body.replace(EMAIL, '[🔒]').replace(URL, '[🔒]').replace(PHONE, '[🔒]');
    if (body !== before) flagged = true;
  }
  return { body, flagged };
}

export function hasProfanity(text) {
  return BAD.some((w) => String(text).toLowerCase().includes(w));
}
