import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.SQLITE_DB_PATH = ':memory:';
});

const geminiMocks = vi.hoisted(() => ({
  generateFarmingChatReply: vi.fn(),
  transcribeFarmerAudio: vi.fn(),
  synthesizeFarmerSpeech: vi.fn(),
  streamFarmerSpeechPcm: vi.fn(),
  translateUiBatch: vi.fn(),
}));

vi.mock('../../server/gemini.ts', () => ({
  analyzeSoilPhoto: vi.fn(),
  extractAndExplainSoilReport: vi.fn(),
  identifyPlantOrFruit: vi.fn(),
  generateFarmingChatReply: geminiMocks.generateFarmingChatReply,
  translateOrExplainReportInLanguage: vi.fn(),
  transcribeFarmerAudio: geminiMocks.transcribeFarmerAudio,
  synthesizeFarmerSpeech: geminiMocks.synthesizeFarmerSpeech,
  streamFarmerSpeechPcm: geminiMocks.streamFarmerSpeechPcm,
  translateUiBatch: geminiMocks.translateUiBatch,
  detectCropDisease: vi.fn(),
}));

import { app } from '../../server.ts';
import { db } from '../../server/db.ts';
import { makeUniqueUsername } from './helpers.ts';

async function registerFarmer(prefix: string) {
  const res = await request(app).post('/api/auth/register').send({
    username: makeUniqueUsername(prefix),
    fullName: `Farmer ${prefix}`,
    password: 'Password123!',
    recoveryQuestion: 'Home district?',
    recoveryAnswer: 'Warangal',
  });
  return res.body.token as string;
}

describe('API Integration — AI Chatbot, Voice STT/TTS, Streaming & Translation Cache', () => {
  beforeEach(() => {
    db.prepare('DELETE FROM sessions').run();
    db.prepare('DELETE FROM users').run();
    db.prepare('DELETE FROM translation_cache').run();
    vi.clearAllMocks();
  });

  it('validates chat message length, persists conversation history, injects latest soil context, and clears history', async () => {
    const token = await registerFarmer('chat');

    const empty = await request(app)
      .post('/api/chat/message')
      .set('Authorization', `Bearer ${token}`)
      .send({ message: '   ' });
    expect(empty.status).toBe(400);

    const tooLong = await request(app)
      .post('/api/chat/message')
      .set('Authorization', `Bearer ${token}`)
      .send({ message: 'a'.repeat(2001) });
    expect(tooLong.status).toBe(400);

    // Seed a lab soil test so usedSoilContext becomes true
    await request(app)
      .post('/api/soil/analyze-lab')
      .set('Authorization', `Bearer ${token}`)
      .send({ plotName: 'Canal Plot', ph: 5.7, nitrogen_kg_ha: 210 });

    geminiMocks.generateFarmingChatReply.mockResolvedValueOnce(
      'Apply agricultural lime before sowing and split urea into 3 doses.'
    );

    const reply = await request(app)
      .post('/api/chat/message')
      .set('Authorization', `Bearer ${token}`)
      .send({ message: 'What should I apply before sowing paddy?', language: 'en' });

    expect(reply.status).toBe(200);
    expect(reply.body.usedSoilContext).toBe(true);
    expect(reply.body.reply).toContain('agricultural lime');
    expect(geminiMocks.generateFarmingChatReply).toHaveBeenCalledWith(
      expect.objectContaining({
        soilContext: expect.stringContaining('Canal Plot'),
      })
    );

    const history = await request(app)
      .get('/api/chat/history')
      .set('Authorization', `Bearer ${token}`);
    expect(history.status).toBe(200);
    expect(history.body.messages).toHaveLength(2);
    expect(history.body.messages[0].role).toBe('user');
    expect(history.body.messages[1].role).toBe('assistant');

    const cleared = await request(app)
      .delete('/api/chat/history')
      .set('Authorization', `Bearer ${token}`);
    expect(cleared.status).toBe(200);
    expect(cleared.body.cleared).toBe(true);

    const afterClear = await request(app)
      .get('/api/chat/history')
      .set('Authorization', `Bearer ${token}`);
    expect(afterClear.body.messages).toHaveLength(0);

    // Upstream Gemini failure returns 502 without corrupting chat history
    geminiMocks.generateFarmingChatReply.mockRejectedValueOnce(new Error('Quota exceeded'));
    const failed = await request(app)
      .post('/api/chat/message')
      .set('Authorization', `Bearer ${token}`)
      .send({ message: 'Hello?' });
    expect(failed.status).toBe(502);
  });

  it('validates voice transcription input and returns 502 cleanly on STT failure', async () => {
    const token = await registerFarmer('stt');

    const missing = await request(app)
      .post('/api/voice/transcribe')
      .set('Authorization', `Bearer ${token}`);
    expect(missing.status).toBe(400);

    const badMime = await request(app)
      .post('/api/voice/transcribe')
      .set('Authorization', `Bearer ${token}`)
      .attach('audio', Buffer.from('not-audio'), {
        filename: 'note.txt',
        contentType: 'text/plain',
      });
    expect(badMime.status).toBe(400);

    geminiMocks.transcribeFarmerAudio.mockResolvedValueOnce('How do I improve soil pH?');
    const ok = await request(app)
      .post('/api/voice/transcribe')
      .set('Authorization', `Bearer ${token}`)
      .field('language', 'en')
      .attach('audio', Buffer.alloc(512, 1), {
        filename: 'voice.webm',
        contentType: 'audio/webm;codecs=opus',
      });
    expect(ok.status).toBe(200);
    expect(ok.body.transcript).toBe('How do I improve soil pH?');

    geminiMocks.transcribeFarmerAudio.mockRejectedValueOnce(new Error('STT model offline'));
    const fail = await request(app)
      .post('/api/voice/transcribe')
      .set('Authorization', `Bearer ${token}`)
      .attach('audio', Buffer.alloc(512, 1), {
        filename: 'voice.webm',
        contentType: 'audio/webm',
      });
    expect(fail.status).toBe(502);
  });

  it('handles voice synthesis (/speak & /speak-stream), LRU caching, validation, and upstream errors', async () => {
    const token = await registerFarmer('tts');

    const emptySpeak = await request(app)
      .post('/api/voice/speak')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: '  ' });
    expect(emptySpeak.status).toBe(400);

    const uniqueText = `Unique advice ${Date.now()}`;
    geminiMocks.synthesizeFarmerSpeech.mockResolvedValueOnce('UklGRiQAAABXQVZFZm10IBAAAA==');

    const first = await request(app)
      .post('/api/voice/speak')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: uniqueText, language: 'en' });
    expect(first.status).toBe(200);
    expect(first.body.cached).toBe(false);
    expect(first.body.mimeType).toBe('audio/wav');

    // Second request for same text+language served from LRU cache
    const second = await request(app)
      .post('/api/voice/speak')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: uniqueText, language: 'en' });
    expect(second.status).toBe(200);
    expect(second.body.cached).toBe(true);
    expect(geminiMocks.synthesizeFarmerSpeech).toHaveBeenCalledTimes(1);

    // Upstream TTS error -> 502
    geminiMocks.synthesizeFarmerSpeech.mockRejectedValueOnce(new Error('TTS unavailable'));
    const speakErr = await request(app)
      .post('/api/voice/speak')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Different uncached prompt', language: 'te' });
    expect(speakErr.status).toBe(502);

    // Streaming endpoint validation + empty stream 502 + happy stream
    const emptyStream = await request(app)
      .post('/api/voice/speak-stream')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: '' });
    expect(emptyStream.status).toBe(400);

    geminiMocks.streamFarmerSpeechPcm.mockImplementationOnce(async function* () {
      // yields no chunks
    });
    const noChunks = await request(app)
      .post('/api/voice/speak-stream')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: `Empty stream ${Date.now()}`, language: 'en' });
    expect(noChunks.status).toBe(502);

    geminiMocks.streamFarmerSpeechPcm.mockImplementationOnce(async function* () {
      yield Buffer.from([1, 2, 3, 4]);
      yield Buffer.from([5, 6, 7, 8]);
    });
    const streamOk = await request(app)
      .post('/api/voice/speak-stream')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: `Streamed ok ${Date.now()}`, language: 'en' });
    expect(streamOk.status).toBe(200);
    expect(streamOk.headers['x-audio-sample-rate']).toBe('24000');
    expect(streamOk.headers['x-audio-cache']).toBe('MISS');
  });

  it('validates /api/translate schema (targetLang) and caches translations in SQLite', async () => {
    const wrongField = await request(app)
      .post('/api/translate')
      .send({ targetLanguage: 'te', texts: ['Soil health'] });
    expect(wrongField.status).toBe(400);

    geminiMocks.translateUiBatch.mockResolvedValueOnce(['నేల ఆరోగ్యం']);
    const first = await request(app)
      .post('/api/translate')
      .send({ targetLang: 'te', texts: ['Soil health'] });
    expect(first.status).toBe(200);
    expect(first.body.translations['Soil health']).toBe('నేల ఆరోగ్యం');

    // Second call uses SQLite translation_cache without invoking Gemini again
    const second = await request(app)
      .post('/api/translate')
      .send({ targetLang: 'te', texts: ['Soil health'] });
    expect(second.status).toBe(200);
    expect(second.body.translations['Soil health']).toBe('నేల ఆరోగ్యం');
    expect(geminiMocks.translateUiBatch).toHaveBeenCalledTimes(1);
  });
});
