// AI-assisted (Claude): stateless JWT access tokens + rotating opaque refresh tokens.
// Access tokens are verified LOCALLY (no hot-path lookup). Refresh-token jti lives
// in Redis with TTL so it can be centrally revoked/rotated while keeping the API stateless.
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import { redis, KEYS } from '../redis/client.js';

export interface AccessPayload {
  sub: string; // userId
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

interface RefreshClaims {
  sub: string;
  jti: string;
}

function newJti(): string {
  return crypto.randomUUID();
}

/** Issue an access JWT + an opaque rotating refresh token; persist the jti in Redis. */
export async function issueTokens(userId: string): Promise<TokenPair> {
  const accessToken = jwt.sign({ sub: userId }, config.JWT_ACCESS_SECRET, {
    expiresIn: config.ACCESS_TOKEN_TTL as jwt.SignOptions['expiresIn'],
  });

  const jti = newJti();
  const refreshToken = jwt.sign({ sub: userId, jti }, config.JWT_REFRESH_SECRET, {
    expiresIn: config.REFRESH_TOKEN_TTL_SECONDS,
  });

  await redis.set(KEYS.refreshJti(jti), userId, 'EX', config.REFRESH_TOKEN_TTL_SECONDS);
  return { accessToken, refreshToken };
}

/** Verify an access token's signature locally. Throws if invalid/expired. */
export function verifyAccess(token: string): AccessPayload {
  const decoded = jwt.verify(token, config.JWT_ACCESS_SECRET) as jwt.JwtPayload;
  return { sub: String(decoded.sub) };
}

/**
 * Rotate a refresh token: validate its jti exists in Redis, revoke the old one,
 * and issue a brand-new pair. Reuse of a revoked token is rejected.
 */
export async function rotateRefresh(refreshToken: string): Promise<TokenPair> {
  let claims: RefreshClaims;
  try {
    claims = jwt.verify(refreshToken, config.JWT_REFRESH_SECRET) as RefreshClaims;
  } catch {
    throw new Error('invalid_refresh_token');
  }

  const stored = await redis.get(KEYS.refreshJti(claims.jti));
  if (!stored || stored !== claims.sub) {
    throw new Error('refresh_token_revoked');
  }

  await revokeRefresh(claims.jti);
  return issueTokens(claims.sub);
}

export async function revokeRefresh(jti: string): Promise<void> {
  await redis.del(KEYS.refreshJti(jti));
}
