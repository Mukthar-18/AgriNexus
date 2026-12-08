import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.SQLITE_DB_PATH = ':memory:';
});

const geminiMocks = vi.hoisted(() => ({
  analyzeSoilPhoto: vi.fn(),
  extractAndExplainSoilReport: vi.fn(),
  translateOrExplainReportInLanguage: vi.fn(),
}));

vi.mock('../../server/gemini.ts', () => ({
  analyzeSoilPhoto: geminiMocks.analyzeSoilPhoto,
  extractAndExplainSoilReport: geminiMocks.extractAndExplainSoilReport,
  translateOrExplainReportInLanguage: geminiMocks.translateOrExplainReportInLanguage,
  identifyPlantOrFruit: vi.fn(),
  generateFarmingChatReply: vi.fn(),
  transcribeFarmerAudio: vi.fn(),
  synthesizeFarmerSpeech: vi.fn(),
  streamFarmerSpeechPcm: vi.fn(),
  translateUiBatch: vi.fn(),
  detectCropDisease: vi.fn(),
}));

import { app } from '../../server.ts';
import { db } from '../../server/db.ts';
import {
  SAMPLE_JPEG_BUFFER,
  SAMPLE_PDF_BUFFER,
  SPOOFED_SCRIPT_BUFFER,
  makeUniqueUsername,
} from './helpers.ts';

async function registerFarmer(prefix: string) {
  const res = await request(app).post('/api/auth/register').send({
    username: makeUniqueUsername(prefix),
    fullName: `Farmer ${prefix}`,
    password: 'Password123!',
    recoveryQuestion: 'Home district?',
    recoveryAnswer: 'Warangal',
  });
  return { token: res.body.token as string, userId: res.body.user.id as number };
}

describe('API Integration — Soil Lab Analysis, Image Upload, Report OCR & PDF Logging', () => {
  beforeEach(() => {
    db.prepare('DELETE FROM sessions').run();
    db.prepare('DELETE FROM users').run();
    vi.clearAllMocks();
  });

  it('persists verified lab soil analysis, validates out-of-range pH, and isolates data between users', async () => {
    const userA = await registerFarmer('soila');
    const userB = await registerFarmer('soilb');

    const badPh = await request(app)
      .post('/api/soil/analyze-lab')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ plotName: 'Bad Plot', ph: 19 });
    expect(badPh.status).toBe(400);

    const created = await request(app)
      .post('/api/soil/analyze-lab')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({
        plotName: 'East Orchard',
        sourceType: 'lab_verified',
        ph: 6.4,
        nitrogen_kg_ha: 295,
        phosphorus_kg_ha: 14.5,
        potassium_kg_ha: 185,
        organic_carbon_pct: 0.62,
        ec_ds_m: 0.72,
        soil_texture: 'Red Loam',
        climate_zone: 'Semi-Arid',
        water_availability: 'Moderate',
      });

    expect(created.status).toBe(201);
    expect(created.body.evaluation.score).toBeGreaterThan(0);
    expect(Array.isArray(created.body.recommendedCrops)).toBe(true);
    expect(created.body.fertilizerPreview.products.length).toBeGreaterThan(0);

    // User A sees their record; User B sees none
    const listA = await request(app)
      .get('/api/soil/analyses')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(listA.body.analyses).toHaveLength(1);
    expect(listA.body.analyses[0].plot_name).toBe('East Orchard');

    const listB = await request(app)
      .get('/api/soil/analyses')
      .set('Authorization', `Bearer ${userB.token}`);
    expect(listB.body.analyses).toHaveLength(0);
  });

  it('validates soil image uploads (missing, spoofed magic bytes), stores image_preliminary with NULL score, and handles AI errors', async () => {
    const { token } = await registerFarmer('soilimg');

    const missing = await request(app)
      .post('/api/soil/analyze-image')
      .set('Authorization', `Bearer ${token}`);
    expect(missing.status).toBe(400);

    const spoofed = await request(app)
      .post('/api/soil/analyze-image')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', SPOOFED_SCRIPT_BUFFER, { filename: 'evil.jpg', contentType: 'image/jpeg' });
    expect(spoofed.status).toBe(400);
    expect(geminiMocks.analyzeSoilPhoto).not.toHaveBeenCalled();

    geminiMocks.analyzeSoilPhoto.mockResolvedValueOnce({
      preliminarySoilClass: 'Red Sandy Loam (Preliminary Visual Estimate)',
      visibleColor: 'Reddish-brown',
      visibleTextureCue: 'Fine-to-medium granular',
      visibleMoistureCue: 'Slightly dry surface',
      surfaceStructureNotes: 'Moderate crumb structure',
      scientificLimitationNotice: 'Visual observation only — lab test required for pH and NPK.',
      recommendedNextSteps: ['Collect composite sample at 15 cm depth for lab testing.'],
    });

    const ok = await request(app)
      .post('/api/soil/analyze-image')
      .set('Authorization', `Bearer ${token}`)
      .field('plotName', 'West Terrace')
      .attach('image', SAMPLE_JPEG_BUFFER, { filename: 'soil.jpg', contentType: 'image/jpeg' });

    expect(ok.status).toBe(200);
    expect(ok.body.sourceType).toBe('image_preliminary');

    const dbRow = db
      .prepare('SELECT source_type, assessment_score, ph FROM soil_analyses WHERE id = ?')
      .get(ok.body.analysisId) as { source_type: string; assessment_score: number | null; ph: number | null };
    expect(dbRow.source_type).toBe('image_preliminary');
    expect(dbRow.assessment_score).toBeNull();
    expect(dbRow.ph).toBeNull();

    geminiMocks.analyzeSoilPhoto.mockRejectedValueOnce(new Error('Gemini vision timeout'));
    const upstreamFail = await request(app)
      .post('/api/soil/analyze-image')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', SAMPLE_JPEG_BUFFER, { filename: 'soil2.jpg', contentType: 'image/jpeg' });
    expect(upstreamFail.status).toBe(502);
  });

  it('processes PDF soil report OCR upload, enforces magic bytes, and allows owner-only verification', async () => {
    const owner = await registerFarmer('repowner');
    const other = await registerFarmer('repother');

    const fakePdf = await request(app)
      .post('/api/reports/upload')
      .set('Authorization', `Bearer ${owner.token}`)
      .attach('report', SPOOFED_SCRIPT_BUFFER, {
        filename: 'report.pdf',
        contentType: 'application/pdf',
      });
    expect(fakePdf.status).toBe(400);

    geminiMocks.extractAndExplainSoilReport.mockResolvedValueOnce({
      documentLooksLikeSoilReport: true,
      ph: 6.1,
      nitrogen_kg_ha: 230,
      phosphorus_kg_ha: 11,
      potassium_kg_ha: 175,
      organic_carbon_pct: 0.48,
      ec_ds_m: 0.65,
      soil_texture: 'Red Loam',
      missingOrUnreadableFields: [],
      farmerFriendlySummary: 'Slightly acidic loam with low nitrogen.',
      regionalLanguageExplanation: 'Slightly acidic loam with low nitrogen.',
    });

    const uploaded = await request(app)
      .post('/api/reports/upload')
      .set('Authorization', `Bearer ${owner.token}`)
      .attach('report', SAMPLE_PDF_BUFFER, {
        filename: 'soil_card_2026.pdf',
        contentType: 'application/pdf',
      });

    expect(uploaded.status).toBe(201);
    expect(uploaded.body.extracted.ph).toBe(6.1);
    expect(uploaded.body.evaluation.score).not.toBeNull();
    const reportId = uploaded.body.id as number;

    // Invalid ID rejected
    const invalidId = await request(app)
      .post('/api/reports/not-a-number/verify')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ ph: 6.2 });
    expect(invalidId.status).toBe(400);

    // Another user cannot verify owner's report
    const crossUser = await request(app)
      .post(`/api/reports/${reportId}/verify`)
      .set('Authorization', `Bearer ${other.token}`)
      .send({ ph: 6.2 });
    expect(crossUser.status).toBe(404);

    // Owner verifies -> updates report & inserts lab_verified soil_analyses record
    const verified = await request(app)
      .post(`/api/reports/${reportId}/verify`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        ph: 6.3,
        nitrogen_kg_ha: 260,
        phosphorus_kg_ha: 13,
        potassium_kg_ha: 180,
        organic_carbon_pct: 0.55,
        ec_ds_m: 0.6,
        soil_texture: 'Red Loam',
      });
    expect(verified.status).toBe(200);
    expect(verified.body.verified).toBe(true);
    expect(verified.body.soilAnalysisId).toBeGreaterThan(0);

    const row = db
      .prepare('SELECT verified_by_farmer FROM uploaded_soil_reports WHERE id = ?')
      .get(reportId) as { verified_by_farmer: number };
    expect(row.verified_by_farmer).toBe(1);
  });

  it('logs downloaded PDF reports and stores NULL (not 0) when referenceId is omitted or null', async () => {
    const { token } = await registerFarmer('pdflog');

    const withNull = await request(app)
      .post('/api/reports/pdf-log')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Season Summary', reportType: 'profit', referenceId: null });
    expect(withNull.status).toBe(201);

    const dbRow = db
      .prepare('SELECT reference_id FROM saved_pdf_reports WHERE id = ?')
      .get(withNull.body.id) as { reference_id: number | null };
    expect(dbRow.reference_id).toBeNull();
  });
});
