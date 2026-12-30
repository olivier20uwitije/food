const crypto = require('crypto');
const config = require('../config/env');
const HttpError = require('../utils/httpError');

const PREFIX = 'MEALCARD:';

function hashToken(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function sign(raw) {
  return crypto.createHmac('sha256', config.qr.secret).update(raw).digest('hex').slice(0, 32);
}

function generateSignedToken() {
  const raw = crypto.randomBytes(32).toString('hex');
  const signed = `${raw}.${sign(raw)}`;
  return {
    signed,
    hash: hashToken(signed),
    qrPayload: `${PREFIX}${signed}`,
    expiresAt: new Date(Date.now() + config.qr.ttlSeconds * 1000),
  };
}

function normalizeToken(token) {
  if (typeof token !== 'string') return '';
  let value = token.trim();
  if (value.toUpperCase().startsWith(PREFIX)) {
    value = value.slice(PREFIX.length);
  }
  return value.trim();
}

function verifySignature(signed) {
  const parts = signed.split('.');
  if (parts.length !== 2) return false;
  const [raw, signature] = parts;
  if (!/^[a-f0-9]{64}$/i.test(raw) || !/^[a-f0-9]{32}$/i.test(signature)) return false;
  const expected = sign(raw);
  const a = Buffer.from(signature, 'hex');
  const b = Buffer.from(expected, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function parseToken(token) {
  const signed = normalizeToken(token);
  if (!verifySignature(signed)) {
    throw new HttpError(400, 'This QR code is not a valid UniMeal code.');
  }
  return { signed, hash: hashToken(signed) };
}

function hmacForTesting(raw) {
  return sign(raw);
}

function normalizeBackupCode(value) {
  if (typeof value !== 'string') return '';
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function hashBackupCode(value) {
  return crypto
    .createHmac('sha256', config.qr.secret)
    .update(`BACKUP:${normalizeBackupCode(value)}`)
    .digest('hex');
}

module.exports = {
  generateSignedToken,
  parseToken,
  normalizeToken,
  hashToken,
  hmacForTesting,
  normalizeBackupCode,
  hashBackupCode,
  PREFIX,
  ttlSeconds: config.qr.ttlSeconds,
};
