import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import env from '../config/env.js';

export function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

export function generateVerificationToken(ttlMs = 24 * 60 * 60 * 1000) {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + ttlMs);
  return { rawToken, tokenHash, expiresAt };
}

export function signAuthToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      email: user.email,
      name: user.name,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

export function verifyAuthToken(token) {
  return jwt.verify(token, env.jwtSecret);
}

export function timingSafeHexEqual(expectedHex, receivedHex) {
  if (
    typeof expectedHex !== 'string' ||
    typeof receivedHex !== 'string' ||
    expectedHex.length === 0 ||
    expectedHex.length !== receivedHex.length
  ) {
    return false;
  }

  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  const receivedBuf = Buffer.from(receivedHex, 'utf8');
  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}
