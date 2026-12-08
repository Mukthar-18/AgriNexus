import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';

vi.hoisted(() => {
  process.env.SQLITE_DB_PATH = ':memory:';
});

import { db } from '../../server/db.ts';
import {
  createRateLimiter,
  createSession,
  hashSecret,
  hashToken,
  requireAuth,
  revokeSession,
  verifySecret,
  type AuthedRequest,
} from '../../server/auth.ts';

function createMockRes() {
  const headers: Record<string, string> = {};
  const state: { statusCode: number; body: unknown } = { statusCode: 200, body: null };
  const res = {
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
      return res;
    },
    status(code: number) {
      state.statusCode = code;
      return res;
    },
    json(payload: unknown) {
      state.body = payload;
      return res;
    },
  } as unknown as Response;
  return { res, headers, state };
}

function insertTestUser(username: string): number {
  const pw = hashSecret('securePass123');
  const rec = hashSecret('warangal');
  const result = db
    .prepare(
      `INSERT INTO users (
        username, full_name, password_hash, password_salt,
        recovery_question, recovery_answer_hash, recovery_salt
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(username, 'Test Farmer', pw.hash, pw.salt, 'Home district?', rec.hash, rec.salt);
  return Number(result.lastInsertRowid);
}

describe('server/auth — cryptography, sessions, RBAC & rate limiting', () => {
  beforeEach(() => {
    db.prepare('DELETE FROM sessions').run();
    db.prepare('DELETE FROM users').run();
  });

  it('hashes passwords with unique random salts and verifies securely via timingSafeEqual', () => {
    const first = hashSecret('FarmSecret#2026');
    const second = hashSecret('FarmSecret#2026');

    expect(first.salt).not.toBe(second.salt);
    expect(first.hash).not.toBe(second.hash);
    expect(first.hash).toHaveLength(128); // 64 bytes hex
    expect(verifySecret('FarmSecret#2026', first.hash, first.salt)).toBe(true);
    expect(verifySecret('WrongPassword', first.hash, first.salt)).toBe(false);
    expect(verifySecret('FarmSecret#2026', 'not-valid-hex', first.salt)).toBe(false);
    expect(verifySecret('FarmSecret#2026', 'abcd', first.salt)).toBe(false);
  });

  it('produces deterministic SHA-256 hex token hashes', () => {
    const a = hashToken('sample-session-token-value');
    const b = hashToken('sample-session-token-value');
    const c = hashToken('different-session-token-value');

    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toMatch(/^[a-f0-9]{64}$/);
  });

  it('creates, authenticates, and revokes database-backed sessions', () => {
    const userId = insertTestUser('ramesh_unit');
    const session = createSession(userId);

    expect(session.token).toHaveLength(64);
    expect(new Date(session.expiresAt).getTime()).toBeGreaterThan(Date.now());

    // Raw token must never be stored directly in SQLite
    const rawLookup = db
      .prepare('SELECT token_hash FROM sessions WHERE token_hash = ?')
      .get(session.token);
    expect(rawLookup).toBeUndefined();

    const hashedLookup = db
      .prepare('SELECT user_id FROM sessions WHERE token_hash = ?')
      .get(hashToken(session.token)) as { user_id: number } | undefined;
    expect(hashedLookup?.user_id).toBe(userId);

    const req = {
      headers: { authorization: `Bearer ${session.token}` },
    } as AuthedRequest;
    const { res, state } = createMockRes();
    const next = vi.fn() as unknown as NextFunction;

    requireAuth(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(state.statusCode).toBe(200);
    expect(req.user?.username).toBe('ramesh_unit');
    expect(req.sessionTokenHash).toBe(hashToken(session.token));

    // Revoke and ensure subsequent request fails with 401
    revokeSession(hashToken(session.token));
    const reqAfter = {
      headers: { authorization: `Bearer ${session.token}` },
    } as AuthedRequest;
    const after = createMockRes();
    const nextAfter = vi.fn() as unknown as NextFunction;
    requireAuth(reqAfter, after.res, nextAfter);
    expect(nextAfter).not.toHaveBeenCalled();
    expect(after.state.statusCode).toBe(401);
  });

  it('rejects missing, malformed, short, unknown, and expired tokens with 401', () => {
    const cases: Array<string | undefined> = [
      undefined,
      'Basic dXNlcjpwYXNz',
      'Bearer short',
      `Bearer ${'a'.repeat(64)}`,
    ];

    for (const header of cases) {
      const req = { headers: header ? { authorization: header } : {} } as AuthedRequest;
      const { res, state } = createMockRes();
      const next = vi.fn() as unknown as NextFunction;
      requireAuth(req, res, next);
      expect(next).not.toHaveBeenCalled();
      expect(state.statusCode).toBe(401);
    }

    // Expired session should be rejected AND purged from DB
    const userId = insertTestUser('expired_user');
    const session = createSession(userId);
    const tokenHash = hashToken(session.token);
    db.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?').run(
      new Date(Date.now() - 60_000).toISOString(),
      tokenHash
    );

    const req = { headers: { authorization: `Bearer ${session.token}` } } as AuthedRequest;
    const { res, state } = createMockRes();
    const next = vi.fn() as unknown as NextFunction;
    requireAuth(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(state.statusCode).toBe(401);
    const remaining = db.prepare('SELECT 1 FROM sessions WHERE token_hash = ?').get(tokenHash);
    expect(remaining).toBeUndefined();
  });

  it('cascades deletion of sessions when a user is deleted (foreign_keys = ON)', () => {
    const userId = insertTestUser('cascade_user');
    const session = createSession(userId);
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);

    const row = db
      .prepare('SELECT 1 FROM sessions WHERE token_hash = ?')
      .get(hashToken(session.token));
    expect(row).toBeUndefined();
  });

  it('enforces per-IP/path rate limits with 429 + Retry-After and resets after window expires', () => {
    vi.useFakeTimers();
    try {
      const limiter = createRateLimiter(2, 10_000);
      const makeReq = (ip: string, path: string) =>
        ({ ip, baseUrl: '', path }) as unknown as Request;

      for (let i = 0; i < 2; i++) {
        const { res } = createMockRes();
        const next = vi.fn() as unknown as NextFunction;
        limiter(makeReq('10.0.0.1', '/api/auth/login'), res, next);
        expect(next).toHaveBeenCalledTimes(1);
      }

      // 3rd request blocked
      const blocked = createMockRes();
      const blockedNext = vi.fn() as unknown as NextFunction;
      limiter(makeReq('10.0.0.1', '/api/auth/login'), blocked.res, blockedNext);
      expect(blockedNext).not.toHaveBeenCalled();
      expect(blocked.state.statusCode).toBe(429);
      expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);

      // Different IP is still allowed
      const otherIp = createMockRes();
      const otherNext = vi.fn() as unknown as NextFunction;
      limiter(makeReq('10.0.0.2', '/api/auth/login'), otherIp.res, otherNext);
      expect(otherNext).toHaveBeenCalledTimes(1);

      // Window resets after 10s
      vi.advanceTimersByTime(10_001);
      const resetRes = createMockRes();
      const resetNext = vi.fn() as unknown as NextFunction;
      limiter(makeReq('10.0.0.1', '/api/auth/login'), resetRes.res, resetNext);
      expect(resetNext).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
