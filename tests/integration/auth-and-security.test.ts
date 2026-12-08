import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.SQLITE_DB_PATH = ':memory:';
});

vi.mock('../../server/gemini.ts', () => ({
  analyzeSoilPhoto: vi.fn(),
  extractAndExplainSoilReport: vi.fn(),
  identifyPlantOrFruit: vi.fn(),
  generateFarmingChatReply: vi.fn(),
  translateOrExplainReportInLanguage: vi.fn(),
  transcribeFarmerAudio: vi.fn(),
  synthesizeFarmerSpeech: vi.fn(),
  streamFarmerSpeechPcm: vi.fn(),
  translateUiBatch: vi.fn(async (texts: string[]) => texts.map((t) => `[tr] ${t}`)),
  detectCropDisease: vi.fn(),
}));

import { app } from '../../server.ts';
import { db } from '../../server/db.ts';
import { makeUniqueUsername } from './helpers.ts';

describe('API Integration — Auth, Authorization, Account Recovery & Security', () => {
  beforeEach(() => {
    db.prepare('DELETE FROM sessions').run();
    db.prepare('DELETE FROM users').run();
  });

  it('serves GET /healthz with 200 OK and sets iframe-safe security headers', async () => {
    const res = await request(app).get('/healthz');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(res.headers['x-frame-options']).toBeUndefined();
  });

  it('registers a farmer, never leaks password hashes, blocks duplicate usernames (409), and validates bad input (400)', async () => {
    const username = makeUniqueUsername('farmer');
    const reg = await request(app).post('/api/auth/register').send({
      username,
      fullName: 'Anita Sharma',
      password: 'StrongPassword99',
      recoveryQuestion: 'What was your first crop?',
      recoveryAnswer: 'Cotton',
      stateRegion: 'Maharashtra',
      district: 'Nashik',
      farmSizeAcres: 5,
      preferredLanguage: 'hi',
    });

    expect(reg.status).toBe(201);
    expect(typeof reg.body.token).toBe('string');
    expect(reg.body.user.username).toBe(username);
    expect(reg.body.user.password_hash).toBeUndefined();
    expect(reg.body.user.password_salt).toBeUndefined();

    // Case-insensitive duplicate blocked
    const dup = await request(app).post('/api/auth/register').send({
      username: username.toUpperCase(),
      fullName: 'Duplicate User',
      password: 'StrongPassword99',
      recoveryQuestion: 'What was your first crop?',
      recoveryAnswer: 'Wheat',
    });
    expect(dup.status).toBe(409);

    // Weak password rejected
    const weak = await request(app).post('/api/auth/register').send({
      username: makeUniqueUsername('weak'),
      fullName: 'Short Pass',
      password: '123',
      recoveryQuestion: 'What was your first crop?',
      recoveryAnswer: 'Rice',
    });
    expect(weak.status).toBe(400);
  });

  it('authenticates login, rejects wrong password, updates profile/language, and revokes token on logout', async () => {
    const username = makeUniqueUsername('login');
    await request(app).post('/api/auth/register').send({
      username,
      fullName: 'Kiran Rao',
      password: 'ValidPassword1',
      recoveryQuestion: 'What is your village?',
      recoveryAnswer: 'Hanamkonda',
    });

    const badLogin = await request(app).post('/api/auth/login').send({
      username,
      password: 'WrongPassword1',
    });
    expect(badLogin.status).toBe(401);

    const login = await request(app).post('/api/auth/login').send({
      username,
      password: 'ValidPassword1',
    });
    expect(login.status).toBe(200);
    const token = login.body.token as string;

    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.username).toBe(username);

    const updated = await request(app)
      .put('/api/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({
        fullName: 'Kiran Kumar Rao',
        stateRegion: 'Telangana',
        district: 'Karimnagar',
        farmSizeAcres: 7.5,
        preferredLanguage: 'te',
        defaultAreaUnit: 'acres',
        voiceSpeed: 1.1,
        voiceEnabled: true,
      });
    expect(updated.status).toBe(200);
    expect(updated.body.user.district).toBe('Karimnagar');
    expect(updated.body.preferences.preferred_language).toBe('te');

    const langPatch = await request(app)
      .patch('/api/profile/language')
      .set('Authorization', `Bearer ${token}`)
      .send({ preferredLanguage: 'en' });
    expect(langPatch.status).toBe(200);
    expect(langPatch.body.preferredLanguage).toBe('en');

    const badLang = await request(app)
      .patch('/api/profile/language')
      .set('Authorization', `Bearer ${token}`)
      .send({ preferredLanguage: 'xx' });
    expect(badLang.status).toBe(400);

    // Logout revokes token
    const out = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`);
    expect(out.status).toBe(200);

    const afterLogout = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(afterLogout.status).toBe(401);
  });

  it('supports password recovery question lookup, resets password, and revokes old sessions', async () => {
    const username = makeUniqueUsername('recover');
    const reg = await request(app).post('/api/auth/register').send({
      username,
      fullName: 'Padma Devi',
      password: 'OldPassword123',
      recoveryQuestion: 'What is your nearest mandi?',
      recoveryAnswer: 'Guntur Mirchi Yard',
    });
    const oldToken = reg.body.token as string;

    const qRes = await request(app)
      .post('/api/auth/recovery-question')
      .send({ username });
    expect(qRes.status).toBe(200);
    expect(qRes.body.recoveryQuestion).toBe('What is your nearest mandi?');

    const wrongAns = await request(app).post('/api/auth/reset-password').send({
      username,
      recoveryAnswer: 'Wrong Answer',
      newPassword: 'NewPassword456',
    });
    expect(wrongAns.status).toBe(401);

    const reset = await request(app).post('/api/auth/reset-password').send({
      username,
      recoveryAnswer: '  guntur mirchi yard ',
      newPassword: 'NewPassword456',
    });
    expect(reset.status).toBe(200);

    // Old session revoked
    const staleCheck = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${oldToken}`);
    expect(staleCheck.status).toBe(401);

    // New password works
    const relogin = await request(app).post('/api/auth/login').send({
      username,
      password: 'NewPassword456',
    });
    expect(relogin.status).toBe(200);
  });

  it('creates an isolated seeded demo session and blocks demo password recovery', async () => {
    const demo = await request(app).post('/api/auth/demo-session');
    expect(demo.status).toBe(201);
    expect(demo.body.user.is_demo).toBe(1);

    const history = await request(app)
      .get('/api/history/overview')
      .set('Authorization', `Bearer ${demo.body.token}`);
    expect(history.status).toBe(200);
    expect(history.body.soilAnalyses.length).toBe(2);
    expect(history.body.profitCalculations.length).toBe(1);

    const recoverDemo = await request(app)
      .post('/api/auth/recovery-question')
      .send({ username: demo.body.user.username });
    expect(recoverDemo.status).toBe(404);
  });

  it('blocks unauthenticated requests (401) across protected endpoints', async () => {
    const endpoints: Array<{ method: 'get' | 'post' | 'delete'; url: string }> = [
      { method: 'get', url: '/api/auth/me' },
      { method: 'get', url: '/api/soil/analyses' },
      { method: 'post', url: '/api/soil/analyze-lab' },
      { method: 'post', url: '/api/soil/analyze-image' },
      { method: 'post', url: '/api/reports/upload' },
      { method: 'get', url: '/api/crops/catalog' },
      { method: 'post', url: '/api/crops/recommend' },
      { method: 'post', url: '/api/plants/scan' },
      { method: 'post', url: '/api/disease/detect' },
      { method: 'get', url: '/api/market/prices' },
      { method: 'post', url: '/api/profit/calculate' },
      { method: 'post', url: '/api/fertilizers/calculate' },
      { method: 'get', url: '/api/chat/history' },
      { method: 'post', url: '/api/chat/message' },
      { method: 'delete', url: '/api/chat/history' },
      { method: 'post', url: '/api/voice/transcribe' },
      { method: 'post', url: '/api/voice/speak' },
      { method: 'get', url: '/api/history/overview' },
    ];

    for (const ep of endpoints) {
      const res = await request(app)[ep.method](ep.url);
      expect(res.status, `${ep.method.toUpperCase()} ${ep.url} should require auth`).toBe(401);
    }
  });
});
