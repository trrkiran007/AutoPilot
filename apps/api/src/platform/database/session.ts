import { createHash } from 'node:crypto';

export const SESSION_COOKIE = 'bp_session';
// Far above any real token; a longer value is refused before it is hashed or sent anywhere.
const MAX_TOKEN_LENGTH = 512;

/**
 * The `bp_session` cookie value, or null. Null for: no Cookie header, no such cookie, an empty value, an oversized
 * value, or the cookie sent twice (ambiguous, so refused). The value is used as sent: no decoding.
 */
export function sessionTokenFrom(cookieHeader: unknown): string | null {
  if (typeof cookieHeader !== 'string') return null;
  const found: string[] = [];
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() === SESSION_COOKIE) found.push(part.slice(eq + 1).trim());
  }
  if (found.length !== 1) return null;
  const token = found[0]!;
  return token.length > 0 && token.length <= MAX_TOKEN_LENGTH ? token : null;
}

/**
 * `auth_sessions.token_hash` is sha256 of the token's UTF-8 bytes, unsalted (the one agreed definition; the tests'
 * `TOKEN_HASH_SQL` is the same). The token itself is never stored, logged or returned.
 */
export const hashSessionToken = (token: string): Buffer =>
  createHash('sha256').update(token, 'utf8').digest();
