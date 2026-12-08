import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import multer from 'multer';
import { z } from 'zod';
import { db } from './server/db.ts';
import {
  hashSecret,
  verifySecret,
  createSession,
  revokeSession,
  requireAuth,
  createRateLimiter,
  type AuthedRequest,
} from './server/auth.ts';
import {
  CROP_PROFILES,
  evaluateSoilLabParameters,
  evaluateCropAgainstSoil,
  recommendCrops,
  calculateFertilizerPlan,
  fetchMarketPrices,
  fetchLocalWeather,
  type SoilLabInput,
} from './server/agronomy.ts';
import {
  CURATED_AGRI_HUBS,
  resolveFarmLocationByCoordinates,
  resolveFarmLocationByQuery,
} from './server/locationEconomics.ts';
import {
  analyzeSoilPhoto,
  extractAndExplainSoilReport,
  identifyPlantOrFruit,
  generateFarmingChatReply,
  translateOrExplainReportInLanguage,
  transcribeFarmerAudio,
  synthesizeFarmerSpeech,
  streamFarmerSpeechPcm,
  translateUiBatch,
  detectCropDisease,
} from './server/gemini.ts';

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '4mb' }));

// Security headers (iframe-safe: no X-Frame-Options)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const authLimiter = createRateLimiter(25, 15 * 60 * 1000);
const aiLimiter = createRateLimiter(40, 15 * 60 * 1000);
const translateLimiter = createRateLimiter(120, 15 * 60 * 1000);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
});

function validateFileMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (!buffer || buffer.length < 4) return false;
  if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  }
  return false;
}

function getLatestSoilContextForUser(userId: number): {
  summaryText: string;
  latestSoil: SoilLabInput | null;
  latestReportId: number | null;
} {
  const user = db
    .prepare('SELECT full_name, state_region, district, farm_size_acres FROM users WHERE id = ?')
    .get(userId) as
    | { full_name: string; state_region: string; district: string; farm_size_acres: number }
    | undefined;

  const latest = db
    .prepare(
      `SELECT id, plot_name, source_type, ph, nitrogen_kg_ha, phosphorus_kg_ha, potassium_kg_ha,
              organic_carbon_pct, ec_ds_m, soil_texture, climate_zone, water_availability,
              assessment_score, soil_condition_summary, created_at
       FROM soil_analyses
       WHERE user_id = ?
       ORDER BY datetime(created_at) DESC, id DESC
       LIMIT 1`
    )
    .get(userId) as
    | {
        id: number;
        plot_name: string;
        source_type: string;
        ph: number | null;
        nitrogen_kg_ha: number | null;
        phosphorus_kg_ha: number | null;
        potassium_kg_ha: number | null;
        organic_carbon_pct: number | null;
        ec_ds_m: number | null;
        soil_texture: string | null;
        climate_zone: string | null;
        water_availability: string | null;
        assessment_score: number | null;
        soil_condition_summary: string | null;
        created_at: string;
      }
    | undefined;

  const farmerHeader = user
    ? `Farmer: ${user.full_name}, Location: ${user.district}, ${user.state_region}, Farm size: ${user.farm_size_acres} acres.`
    : 'Farmer profile available.';

  if (!latest) {
    return {
      summaryText: `${farmerHeader}\nSoil Test Status: No laboratory or sensor soil report recorded yet. Remind the farmer that exact pH/NPK advice requires a soil test.`,
      latestSoil: null,
      latestReportId: null,
    };
  }

  const lines = [
    farmerHeader,
    `Latest Soil Record (${latest.plot_name}, source: ${latest.source_type}, date: ${latest.created_at}):`,
    `- Soil Texture: ${latest.soil_texture ?? 'Not specified'}`,
    `- Soil pH: ${latest.ph !== null ? latest.ph : 'Not measured'}`,
    `- Available Nitrogen (N): ${latest.nitrogen_kg_ha !== null ? `${latest.nitrogen_kg_ha} kg/ha` : 'Not measured'}`,
    `- Available Phosphorus (P): ${latest.phosphorus_kg_ha !== null ? `${latest.phosphorus_kg_ha} kg/ha` : 'Not measured'}`,
    `- Available Potassium (K): ${latest.potassium_kg_ha !== null ? `${latest.potassium_kg_ha} kg/ha` : 'Not measured'}`,
    `- Organic Carbon (OC): ${latest.organic_carbon_pct !== null ? `${latest.organic_carbon_pct}%` : 'Not measured'}`,
    `- Electrical Conductivity (EC): ${latest.ec_ds_m !== null ? `${latest.ec_ds_m} dS/m` : 'Not measured'}`,
    `- Climate: ${latest.climate_zone ?? 'Not specified'}, Water: ${latest.water_availability ?? 'Not specified'}`,
    `- Verified Soil Health Score: ${latest.assessment_score !== null ? `${latest.assessment_score}/100` : 'Not scored (missing lab parameters)'}`,
  ];

  return {
    summaryText: lines.join('\n'),
    latestSoil: {
      ph: latest.ph,
      nitrogen_kg_ha: latest.nitrogen_kg_ha,
      phosphorus_kg_ha: latest.phosphorus_kg_ha,
      potassium_kg_ha: latest.potassium_kg_ha,
      organic_carbon_pct: latest.organic_carbon_pct,
      ec_ds_m: latest.ec_ds_m,
      soil_texture: latest.soil_texture,
      climate_zone: latest.climate_zone,
      water_availability: latest.water_availability,
    },
    latestReportId: latest.id,
  };
}

// ============================================================================
// AUTHENTICATION & ACCOUNT RECOVERY ROUTES
// ============================================================================

const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(32, 'Username must be at most 32 characters')
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Username may contain letters, numbers, underscores, dots, or hyphens'),
  fullName: z.string().trim().min(2, 'Full name is required').max(80),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  recoveryQuestion: z.string().trim().min(4).max(150),
  recoveryAnswer: z.string().trim().min(2, 'Recovery answer is required').max(100),
  stateRegion: z.string().trim().min(2).max(60).optional().default('Telangana'),
  district: z.string().trim().min(2).max(60).optional().default('Warangal'),
  farmSizeAcres: z.coerce.number().min(0.1).max(10000).optional().default(3),
  preferredLanguage: z.enum(['en', 'te', 'hi', 'ta', 'kn', 'mr', 'bn']).optional().default('en'),
});

app.post('/api/auth/register', authLimiter, (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
    return;
  }

  const data = parsed.data;
  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(data.username);
  if (existing) {
    res.status(409).json({ error: 'This username is already taken. Please choose another.' });
    return;
  }

  const pw = hashSecret(data.password);
  const rec = hashSecret(data.recoveryAnswer.toLowerCase().trim());

  const result = db
    .prepare(
      `INSERT INTO users (
        username, full_name, password_hash, password_salt,
        recovery_question, recovery_answer_hash, recovery_salt,
        state_region, district, farm_size_acres, preferred_language, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
    )
    .run(
      data.username,
      data.fullName,
      pw.hash,
      pw.salt,
      data.recoveryQuestion,
      rec.hash,
      rec.salt,
      data.stateRegion,
      data.district,
      data.farmSizeAcres,
      data.preferredLanguage
    );

  const userId = Number(result.lastInsertRowid);
  db.prepare(
    'INSERT INTO user_preferences (user_id, preferred_language) VALUES (?, ?)'
  ).run(userId, data.preferredLanguage);

  const session = createSession(userId);
  res.status(201).json({
    token: session.token,
    expiresAt: session.expiresAt,
    user: {
      id: userId,
      username: data.username,
      full_name: data.fullName,
      state_region: data.stateRegion,
      district: data.district,
      farm_size_acres: data.farmSizeAcres,
      preferred_language: data.preferredLanguage,
      is_demo: 0,
    },
  });
});

const loginSchema = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(1),
});

app.post('/api/auth/login', authLimiter, (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Username and password are required.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT id, username, full_name, password_hash, password_salt,
              state_region, district, farm_size_acres, preferred_language, is_demo
       FROM users WHERE username = ?`
    )
    .get(parsed.data.username) as
    | {
        id: number;
        username: string;
        full_name: string;
        password_hash: string;
        password_salt: string;
        state_region: string;
        district: string;
        farm_size_acres: number;
        preferred_language: string;
        is_demo: number;
      }
    | undefined;

  if (!row || !verifySecret(parsed.data.password, row.password_hash, row.password_salt)) {
    res.status(401).json({ error: 'Invalid username or password.' });
    return;
  }

  const session = createSession(row.id);
  res.json({
    token: session.token,
    expiresAt: session.expiresAt,
    user: {
      id: row.id,
      username: row.username,
      full_name: row.full_name,
      state_region: row.state_region,
      district: row.district,
      farm_size_acres: row.farm_size_acres,
      preferred_language: row.preferred_language,
      is_demo: row.is_demo,
    },
  });
});

// Isolated sample farmer sandbox for hackathon judges (creates a fresh isolated user seeded with sample Before/After lab tests)
app.post('/api/auth/demo-session', authLimiter, (_req: Request, res: Response) => {
  const suffix = crypto.randomBytes(4).toString('hex');
  const username = `farmer_demo_${suffix}`;
  const randomSecret = crypto.randomBytes(16).toString('hex');
  const pw = hashSecret(randomSecret);
  const rec = hashSecret('warangal');

  const insertUser = db
    .prepare(
      `INSERT INTO users (
        username, full_name, password_hash, password_salt,
        recovery_question, recovery_answer_hash, recovery_salt,
        state_region, district, farm_size_acres, preferred_language, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    )
    .run(
      username,
      'Ramesh Reddy (Sample Farmer)',
      pw.hash,
      pw.salt,
      'What is your home district?',
      rec.hash,
      rec.salt,
      'Telangana',
      'Warangal',
      4.5,
      'en'
    );

  const userId = Number(insertUser.lastInsertRowid);
  db.prepare('INSERT INTO user_preferences (user_id, preferred_language) VALUES (?, ?)').run(
    userId,
    'en'
  );

  // Seed two historical lab-verified records ("Before" vs "After" soil treatment) so judges can test Before/After tracking immediately
  const beforeInput: SoilLabInput = {
    ph: 5.4,
    nitrogen_kg_ha: 215,
    phosphorus_kg_ha: 9.2,
    potassium_kg_ha: 145,
    organic_carbon_pct: 0.42,
    ec_ds_m: 0.78,
    soil_texture: 'Red Loam',
    moisture_level: 'Moderate',
    climate_zone: 'Semi-Arid',
    water_availability: 'Moderate',
  };
  const beforeEval = evaluateSoilLabParameters(beforeInput);

  db.prepare(
    `INSERT INTO soil_analyses (
      user_id, plot_name, source_type, ph, nitrogen_kg_ha, phosphorus_kg_ha, potassium_kg_ha,
      organic_carbon_pct, ec_ds_m, soil_texture, moisture_level, climate_zone, water_availability,
      assessment_score, score_methodology, deficiencies_json, soil_condition_summary, improvement_plan_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', '-120 days'))`
  ).run(
    userId,
    'North Plot — Sample Pre-Treatment Lab Report',
    'lab_verified',
    beforeInput.ph,
    beforeInput.nitrogen_kg_ha,
    beforeInput.phosphorus_kg_ha,
    beforeInput.potassium_kg_ha,
    beforeInput.organic_carbon_pct,
    beforeInput.ec_ds_m,
    beforeInput.soil_texture,
    beforeInput.moisture_level,
    beforeInput.climate_zone,
    beforeInput.water_availability,
    beforeEval.score,
    beforeEval.methodology,
    JSON.stringify(beforeEval.deficiencies),
    beforeEval.summary,
    JSON.stringify(beforeEval.improvementPlan)
  );

  const afterInput: SoilLabInput = {
    ph: 6.5,
    nitrogen_kg_ha: 310,
    phosphorus_kg_ha: 16.4,
    potassium_kg_ha: 198,
    organic_carbon_pct: 0.64,
    ec_ds_m: 0.68,
    soil_texture: 'Red Loam',
    moisture_level: 'Moderate',
    climate_zone: 'Semi-Arid',
    water_availability: 'Moderate',
  };
  const afterEval = evaluateSoilLabParameters(afterInput);

  db.prepare(
    `INSERT INTO soil_analyses (
      user_id, plot_name, source_type, ph, nitrogen_kg_ha, phosphorus_kg_ha, potassium_kg_ha,
      organic_carbon_pct, ec_ds_m, soil_texture, moisture_level, climate_zone, water_availability,
      assessment_score, score_methodology, deficiencies_json, soil_condition_summary, improvement_plan_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', '-7 days'))`
  ).run(
    userId,
    'North Plot — Sample Post-Compost & Lime Lab Report',
    'lab_verified',
    afterInput.ph,
    afterInput.nitrogen_kg_ha,
    afterInput.phosphorus_kg_ha,
    afterInput.potassium_kg_ha,
    afterInput.organic_carbon_pct,
    afterInput.ec_ds_m,
    afterInput.soil_texture,
    afterInput.moisture_level,
    afterInput.climate_zone,
    afterInput.water_availability,
    afterEval.score,
    afterEval.methodology,
    JSON.stringify(afterEval.deficiencies),
    afterEval.summary,
    JSON.stringify(afterEval.improvementPlan)
  );

  // Seed one sample profit calculation
  db.prepare(
    `INSERT INTO profit_calculations (
      user_id, crop_name, area_acres, expected_yield_quintals, selling_price_per_quintal,
      seed_cost, fertilizer_cost, labour_cost, irrigation_cost, other_cost,
      total_cost, expected_revenue, estimated_profit, market_source, market_location, is_demo_price
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
  ).run(
    userId,
    'Maize (Corn)',
    2.5,
    60,
    2290,
    7500,
    12000,
    24000,
    6500,
    5000,
    55000,
    137400,
    82400,
    'Demonstration Reference Data (MSP & Seasonal APMC Benchmarks)',
    'Nizamabad APMC, Telangana'
  );

  const session = createSession(userId);
  res.status(201).json({
    token: session.token,
    expiresAt: session.expiresAt,
    user: {
      id: userId,
      username,
      full_name: 'Ramesh Reddy (Sample Farmer)',
      state_region: 'Telangana',
      district: 'Warangal',
      farm_size_acres: 4.5,
      preferred_language: 'en',
      is_demo: 1,
    },
  });
});

// Password recovery step 1: fetch recovery question for username
app.post('/api/auth/recovery-question', authLimiter, (req: Request, res: Response) => {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  if (!username) {
    res.status(400).json({ error: 'Please enter your username.' });
    return;
  }
  const row = db
    .prepare('SELECT recovery_question, is_demo FROM users WHERE username = ?')
    .get(username) as { recovery_question: string; is_demo: number } | undefined;

  if (!row || row.is_demo === 1) {
    res.status(404).json({ error: 'No registered farmer account found for this username.' });
    return;
  }
  res.json({ recoveryQuestion: row.recovery_question });
});

// Password recovery step 2: verify recovery answer & reset password
const resetPasswordSchema = z.object({
  username: z.string().trim().min(1),
  recoveryAnswer: z.string().trim().min(1),
  newPassword: z.string().min(6, 'New password must be at least 6 characters').max(128),
});

app.post('/api/auth/reset-password', authLimiter, (req: Request, res: Response) => {
  const parsed = resetPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reset request.' });
    return;
  }

  const row = db
    .prepare('SELECT id, recovery_answer_hash, recovery_salt, is_demo FROM users WHERE username = ?')
    .get(parsed.data.username) as
    | { id: number; recovery_answer_hash: string; recovery_salt: string; is_demo: number }
    | undefined;

  if (
    !row ||
    row.is_demo === 1 ||
    !verifySecret(
      parsed.data.recoveryAnswer.toLowerCase().trim(),
      row.recovery_answer_hash,
      row.recovery_salt
    )
  ) {
    res.status(401).json({ error: 'Recovery answer did not match. Please try again.' });
    return;
  }

  const pw = hashSecret(parsed.data.newPassword);
  db.prepare('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?').run(
    pw.hash,
    pw.salt,
    row.id
  );
  // Revoke existing sessions on password reset
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.id);

  res.json({ message: 'Password updated successfully. You may now sign in with your new password.' });
});

app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
  if (req.sessionTokenHash) {
    revokeSession(req.sessionTokenHash);
  }
  res.json({ message: 'Signed out successfully.' });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
  const prefs = db
    .prepare('SELECT preferred_language, default_area_unit, voice_speed, voice_enabled FROM user_preferences WHERE user_id = ?')
    .get(req.user!.id) as
    | { preferred_language: string; default_area_unit: string; voice_speed: number; voice_enabled: number }
    | undefined;

  res.json({
    user: req.user,
    preferences: prefs || {
      preferred_language: req.user!.preferred_language || 'en',
      default_area_unit: 'acres',
      voice_speed: 1.0,
      voice_enabled: 1,
    },
  });
});

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  stateRegion: z.string().trim().min(2).max(60),
  district: z.string().trim().min(2).max(60),
  farmSizeAcres: z.coerce.number().min(0.1).max(10000),
  preferredLanguage: z.enum(['en', 'te', 'hi', 'ta', 'kn', 'mr', 'bn']),
  defaultAreaUnit: z.enum(['acres', 'hectares']).optional().default('acres'),
  voiceSpeed: z.coerce.number().min(0.75).max(1.5).optional().default(1.0),
  voiceEnabled: z.boolean().optional().default(true),
});

app.put('/api/profile', requireAuth, (req: AuthedRequest, res: Response) => {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile data.' });
    return;
  }
  const d = parsed.data;
  db.prepare(
    `UPDATE users SET full_name = ?, state_region = ?, district = ?, farm_size_acres = ?, preferred_language = ?
     WHERE id = ?`
  ).run(d.fullName, d.stateRegion, d.district, d.farmSizeAcres, d.preferredLanguage, req.user!.id);

  db.prepare(
    `INSERT INTO user_preferences (user_id, preferred_language, default_area_unit, voice_speed, voice_enabled, updated_at)
     VALUES (?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(user_id) DO UPDATE SET
       preferred_language = excluded.preferred_language,
       default_area_unit = excluded.default_area_unit,
       voice_speed = excluded.voice_speed,
       voice_enabled = excluded.voice_enabled,
       updated_at = datetime('now')`
  ).run(
    req.user!.id,
    d.preferredLanguage,
    d.defaultAreaUnit,
    d.voiceSpeed,
    d.voiceEnabled ? 1 : 0
  );

  res.json({
    user: {
      ...req.user,
      full_name: d.fullName,
      state_region: d.stateRegion,
      district: d.district,
      farm_size_acres: d.farmSizeAcres,
      preferred_language: d.preferredLanguage,
    },
    preferences: {
      preferred_language: d.preferredLanguage,
      default_area_unit: d.defaultAreaUnit,
      voice_speed: d.voiceSpeed,
      voice_enabled: d.voiceEnabled ? 1 : 0,
    },
  });
});

const patchLanguageSchema = z.object({
  preferredLanguage: z.enum(['en', 'te', 'hi', 'ta', 'kn', 'mr', 'bn']),
});

app.patch('/api/profile/language', requireAuth, (req: AuthedRequest, res: Response) => {
  const parsed = patchLanguageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Unsupported language code.' });
    return;
  }
  const lang = parsed.data.preferredLanguage;
  db.prepare('UPDATE users SET preferred_language = ? WHERE id = ?').run(lang, req.user!.id);
  db.prepare(
    `INSERT INTO user_preferences (user_id, preferred_language, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(user_id) DO UPDATE SET
       preferred_language = excluded.preferred_language,
       updated_at = datetime('now')`
  ).run(req.user!.id, lang);

  res.json({ preferredLanguage: lang });
});

// ============================================================================
// FULL-WEBSITE MULTILINGUAL TRANSLATION API (Cached in SQLite + Gemini Batch)
// ============================================================================

const uiTranslateSchema = z.object({
  targetLang: z.enum(['te', 'hi', 'ta', 'kn', 'mr', 'bn']),
  texts: z.array(z.string().min(1).max(800)).min(1).max(80),
});

app.post('/api/translate', translateLimiter, async (req: Request, res: Response) => {
  const parsed = uiTranslateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid translation request.' });
    return;
  }

  const { targetLang, texts } = parsed.data;
  const uniqueTexts = Array.from(new Set(texts.map((t) => t.trim()).filter(Boolean)));
  const translations: Record<string, string> = {};
  const missing: Array<{ text: string; hash: string }> = [];

  const lookupStmt = db.prepare(
    'SELECT translated_text FROM translation_cache WHERE source_hash = ? AND target_lang = ?'
  );

  for (const text of uniqueTexts) {
    const hash = crypto.createHash('sha256').update(text).digest('hex');
    const cached = lookupStmt.get(hash, targetLang) as { translated_text: string } | undefined;
    if (cached && cached.translated_text) {
      translations[text] = cached.translated_text;
    } else {
      missing.push({ text, hash });
    }
  }

  if (missing.length > 0) {
    try {
      const insertStmt = db.prepare(
        `INSERT OR REPLACE INTO translation_cache (source_hash, target_lang, translated_text)
         VALUES (?, ?, ?)`
      );
      const saveBatch = db.transaction(
        (entries: Array<{ hash: string; translated: string }>) => {
          for (const e of entries) {
            insertStmt.run(e.hash, targetLang, e.translated);
          }
        }
      );

      // Process chunks of 25 in parallel for minimal cold-translation latency
      const chunks: Array<Array<{ text: string; hash: string }>> = [];
      for (let i = 0; i < missing.length; i += 25) {
        chunks.push(missing.slice(i, i + 25));
      }

      const chunkResults = await Promise.all(
        chunks.map(async (chunk) => {
          const translatedChunk = await translateUiBatch(
            chunk.map((c) => c.text),
            targetLang
          );
          return { chunk, translatedChunk };
        })
      );

      const toSave: Array<{ hash: string; translated: string }> = [];
      for (const { chunk, translatedChunk } of chunkResults) {
        for (let j = 0; j < chunk.length; j++) {
          const orig = chunk[j].text;
          const tr = (translatedChunk[j] || orig).trim();
          translations[orig] = tr;
          if (tr && tr !== orig) {
            toSave.push({ hash: chunk[j].hash, translated: tr });
          }
        }
      }
      if (toSave.length > 0) {
        saveBatch(toSave);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Translation service temporarily unavailable.';
      res.status(502).json({ error: message, translations });
      return;
    }
  }

  res.json({ targetLang, translations });
});

// ============================================================================
// MODULE A: SOIL HEALTH ANALYSIS (Photo Preliminary + Lab/Sensor Verified)
// ============================================================================

app.post(
  '/api/soil/analyze-image',
  requireAuth,
  aiLimiter,
  upload.single('image'),
  async (req: AuthedRequest, res: Response) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please upload a soil photograph (JPG, PNG, or WebP).' });
        return;
      }
      const allowed = ['image/jpeg', 'image/png', 'image/webp'];
      if (!allowed.includes(file.mimetype) || !validateFileMagicBytes(file.buffer, file.mimetype)) {
        res.status(400).json({ error: 'Unsupported or corrupted image file. Please upload a valid JPG, PNG, or WebP photo.' });
        return;
      }

      const language = typeof req.body?.language === 'string' ? req.body.language : req.user!.preferred_language;
      const plotName = typeof req.body?.plotName === 'string' && req.body.plotName.trim() ? req.body.plotName.trim().slice(0, 80) : 'Visual Soil Check';

      const observation = await analyzeSoilPhoto(
        file.buffer.toString('base64'),
        file.mimetype,
        language
      );

      // Persist strictly as image_preliminary with NULL lab values and NULL score
      const insert = db
        .prepare(
          `INSERT INTO soil_analyses (
            user_id, plot_name, source_type, image_observations_json,
            soil_texture, moisture_level, assessment_score, score_methodology, soil_condition_summary
          ) VALUES (?, ?, 'image_preliminary', ?, ?, ?, NULL, ?, ?)`
        )
        .run(
          req.user!.id,
          plotName,
          JSON.stringify(observation),
          observation.preliminarySoilClass,
          observation.visibleMoistureCue,
          'Score withheld: photo-only preliminary inspection cannot measure soil pH, NPK, organic carbon, or salinity.',
          observation.scientificLimitationNotice
        );

      res.json({
        analysisId: Number(insert.lastInsertRowid),
        sourceType: 'image_preliminary',
        observation,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to analyze soil image.';
      res.status(502).json({ error: message });
    }
  }
);

const soilLabSchema = z.object({
  plotName: z.string().trim().min(1).max(80).default('Main Field'),
  sourceType: z.enum(['lab_verified', 'sensor_measured', 'combined']).default('lab_verified'),
  ph: z.coerce.number().min(2).max(12).nullable().optional(),
  nitrogen_kg_ha: z.coerce.number().min(0).max(2000).nullable().optional(),
  phosphorus_kg_ha: z.coerce.number().min(0).max(500).nullable().optional(),
  potassium_kg_ha: z.coerce.number().min(0).max(2000).nullable().optional(),
  organic_carbon_pct: z.coerce.number().min(0).max(10).nullable().optional(),
  ec_ds_m: z.coerce.number().min(0).max(20).nullable().optional(),
  soil_texture: z.string().trim().max(50).nullable().optional(),
  moisture_level: z.string().trim().max(40).nullable().optional(),
  climate_zone: z.string().trim().max(50).nullable().optional(),
  water_availability: z.enum(['Low', 'Moderate', 'High']).nullable().optional(),
  imageObservations: z.unknown().optional(),
});

app.post('/api/soil/analyze-lab', requireAuth, (req: AuthedRequest, res: Response) => {
  // Normalize empty strings to null before zod parsing
  const raw = { ...req.body };
  for (const key of ['ph', 'nitrogen_kg_ha', 'phosphorus_kg_ha', 'potassium_kg_ha', 'organic_carbon_pct', 'ec_ds_m']) {
    if (raw[key] === '' || raw[key] === undefined) raw[key] = null;
  }

  const parsed = soilLabSchema.safeParse(raw);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid soil parameter values.' });
    return;
  }

  const d = parsed.data;
  const evaluation = evaluateSoilLabParameters(d);
  const crops = recommendCrops(d);
  const topCrop = crops.recommended[0]?.crop.name || crops.needsImprovement[0]?.crop.name || 'Maize (Corn)';
  const fertilizerPlan = calculateFertilizerPlan(topCrop, req.user!.farm_size_acres || 1, d);

  const insert = db
    .prepare(
      `INSERT INTO soil_analyses (
        user_id, plot_name, source_type, image_observations_json,
        ph, nitrogen_kg_ha, phosphorus_kg_ha, potassium_kg_ha,
        organic_carbon_pct, ec_ds_m, soil_texture, moisture_level,
        climate_zone, water_availability, assessment_score, score_methodology,
        deficiencies_json, soil_condition_summary, improvement_plan_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      req.user!.id,
      d.plotName,
      d.sourceType,
      d.imageObservations ? JSON.stringify(d.imageObservations) : null,
      d.ph ?? null,
      d.nitrogen_kg_ha ?? null,
      d.phosphorus_kg_ha ?? null,
      d.potassium_kg_ha ?? null,
      d.organic_carbon_pct ?? null,
      d.ec_ds_m ?? null,
      d.soil_texture ?? null,
      d.moisture_level ?? null,
      d.climate_zone ?? null,
      d.water_availability ?? null,
      evaluation.score,
      evaluation.methodology,
      JSON.stringify(evaluation.deficiencies),
      evaluation.summary,
      JSON.stringify(evaluation.improvementPlan)
    );

  res.status(201).json({
    id: Number(insert.lastInsertRowid),
    plotName: d.plotName,
    sourceType: d.sourceType,
    parameters: d,
    evaluation,
    recommendedCrops: crops.recommended.slice(0, 5),
    needsImprovementCrops: crops.needsImprovement.slice(0, 4),
    avoidCrops: crops.avoid.slice(0, 3),
    fertilizerPreview: fertilizerPlan,
  });
});

app.get('/api/soil/analyses', requireAuth, (req: AuthedRequest, res: Response) => {
  const rows = db
    .prepare(
      `SELECT id, plot_name, source_type, image_observations_json, ph, nitrogen_kg_ha,
              phosphorus_kg_ha, potassium_kg_ha, organic_carbon_pct, ec_ds_m,
              soil_texture, moisture_level, climate_zone, water_availability,
              assessment_score, score_methodology, deficiencies_json,
              soil_condition_summary, improvement_plan_json, created_at
       FROM soil_analyses
       WHERE user_id = ?
       ORDER BY datetime(created_at) DESC, id DESC
       LIMIT 40`
    )
    .all(req.user!.id) as Array<Record<string, unknown>>;

  const formatted = rows.map((r) => ({
    ...r,
    image_observations: r.image_observations_json ? JSON.parse(String(r.image_observations_json)) : null,
    deficiencies: r.deficiencies_json ? JSON.parse(String(r.deficiencies_json)) : [],
    improvement_plan: r.improvement_plan_json ? JSON.parse(String(r.improvement_plan_json)) : [],
  }));

  res.json({ analyses: formatted });
});

// ============================================================================
// MODULE B: UPLOAD SOIL REPORT (PDF, JPG, PNG OCR + Verification + Multilingual)
// ============================================================================

app.post(
  '/api/reports/upload',
  requireAuth,
  aiLimiter,
  upload.single('report'),
  async (req: AuthedRequest, res: Response) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please upload a PDF, JPG, or PNG soil test report.' });
        return;
      }

      const allowed = ['application/pdf', 'image/jpeg', 'image/png'];
      if (!allowed.includes(file.mimetype) || !validateFileMagicBytes(file.buffer, file.mimetype)) {
        res.status(400).json({
          error: 'Invalid file format. Only authentic PDF, JPG, or PNG soil reports (max 8 MB) are accepted.',
        });
        return;
      }

      const language =
        typeof req.body?.language === 'string' && req.body.language
          ? req.body.language
          : req.user!.preferred_language;

      const extracted = await extractAndExplainSoilReport(
        file.buffer.toString('base64'),
        file.mimetype,
        language
      );

      const soilInput: SoilLabInput = {
        ph: extracted.ph,
        nitrogen_kg_ha: extracted.nitrogen_kg_ha,
        phosphorus_kg_ha: extracted.phosphorus_kg_ha,
        potassium_kg_ha: extracted.potassium_kg_ha,
        organic_carbon_pct: extracted.organic_carbon_pct,
        ec_ds_m: extracted.ec_ds_m,
        soil_texture: extracted.soil_texture,
      };

      const evaluation = evaluateSoilLabParameters(soilInput);
      const cropResults = recommendCrops(soilInput);
      const topCrop = cropResults.recommended[0]?.crop.name || 'Maize (Corn)';
      const fertilizerPlan = calculateFertilizerPlan(
        topCrop,
        req.user!.farm_size_acres || 1,
        soilInput
      );

      const safeFilename = path.basename(file.originalname).slice(0, 120);
      const insert = db
        .prepare(
          `INSERT INTO uploaded_soil_reports (
            user_id, original_filename, mime_type, file_size_bytes, ocr_status,
            extracted_parameters_json, missing_fields_json, ai_summary,
            regional_language, regional_explanation, crop_suitability_json,
            fertilizer_guidance_json, verified_by_farmer
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
        )
        .run(
          req.user!.id,
          safeFilename,
          file.mimetype,
          file.size,
          extracted.documentLooksLikeSoilReport ? 'extracted' : 'needs_review',
          JSON.stringify(extracted),
          JSON.stringify(extracted.missingOrUnreadableFields),
          extracted.farmerFriendlySummary,
          language,
          extracted.regionalLanguageExplanation,
          JSON.stringify({
            recommended: cropResults.recommended.slice(0, 5),
            needsImprovement: cropResults.needsImprovement.slice(0, 3),
            avoid: cropResults.avoid.slice(0, 3),
          }),
          JSON.stringify(fertilizerPlan)
        );

      res.status(201).json({
        id: Number(insert.lastInsertRowid),
        filename: safeFilename,
        extracted,
        evaluation,
        cropSuitability: {
          recommended: cropResults.recommended.slice(0, 5),
          needsImprovement: cropResults.needsImprovement.slice(0, 3),
          avoid: cropResults.avoid.slice(0, 3),
        },
        fertilizerPlan,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to parse soil report.';
      res.status(502).json({ error: message });
    }
  }
);

// Farmer verifies/fills missing OCR values & saves to official soil_analyses history
app.post('/api/reports/:id/verify', requireAuth, (req: AuthedRequest, res: Response) => {
  const reportId = Number(req.params.id);
  if (!Number.isInteger(reportId) || reportId <= 0) {
    res.status(400).json({ error: 'Invalid report ID.' });
    return;
  }

  const existing = db
    .prepare('SELECT id, original_filename FROM uploaded_soil_reports WHERE id = ? AND user_id = ?')
    .get(reportId, req.user!.id) as { id: number; original_filename: string } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Uploaded soil report not found.' });
    return;
  }

  const raw = { ...req.body };
  for (const key of ['ph', 'nitrogen_kg_ha', 'phosphorus_kg_ha', 'potassium_kg_ha', 'organic_carbon_pct', 'ec_ds_m']) {
    if (raw[key] === '' || raw[key] === undefined) raw[key] = null;
  }

  const parsed = soilLabSchema.safeParse({
    ...raw,
    plotName: raw.plotName || `Verified Report: ${existing.original_filename}`,
    sourceType: 'lab_verified',
  });
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid verified parameters.' });
    return;
  }

  const d = parsed.data;
  const evaluation = evaluateSoilLabParameters(d);
  const crops = recommendCrops(d);
  const topCrop = crops.recommended[0]?.crop.name || 'Maize (Corn)';
  const fertilizerPlan = calculateFertilizerPlan(topCrop, req.user!.farm_size_acres || 1, d);

  db.prepare(
    `UPDATE uploaded_soil_reports
     SET verified_by_farmer = 1,
         extracted_parameters_json = ?,
         missing_fields_json = ?,
         crop_suitability_json = ?,
         fertilizer_guidance_json = ?
     WHERE id = ? AND user_id = ?`
  ).run(
    JSON.stringify(d),
    JSON.stringify(evaluation.missingParameters),
    JSON.stringify({
      recommended: crops.recommended.slice(0, 5),
      needsImprovement: crops.needsImprovement.slice(0, 3),
      avoid: crops.avoid.slice(0, 3),
    }),
    JSON.stringify(fertilizerPlan),
    reportId,
    req.user!.id
  );

  const analysisInsert = db
    .prepare(
      `INSERT INTO soil_analyses (
        user_id, plot_name, source_type, ph, nitrogen_kg_ha, phosphorus_kg_ha,
        potassium_kg_ha, organic_carbon_pct, ec_ds_m, soil_texture, climate_zone,
        water_availability, assessment_score, score_methodology, deficiencies_json,
        soil_condition_summary, improvement_plan_json
      ) VALUES (?, ?, 'lab_verified', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      req.user!.id,
      d.plotName,
      d.ph ?? null,
      d.nitrogen_kg_ha ?? null,
      d.phosphorus_kg_ha ?? null,
      d.potassium_kg_ha ?? null,
      d.organic_carbon_pct ?? null,
      d.ec_ds_m ?? null,
      d.soil_texture ?? null,
      d.climate_zone ?? null,
      d.water_availability ?? null,
      evaluation.score,
      evaluation.methodology,
      JSON.stringify(evaluation.deficiencies),
      evaluation.summary,
      JSON.stringify(evaluation.improvementPlan)
    );

  res.json({
    verified: true,
    soilAnalysisId: Number(analysisInsert.lastInsertRowid),
    evaluation,
    cropSuitability: {
      recommended: crops.recommended.slice(0, 5),
      needsImprovement: crops.needsImprovement.slice(0, 3),
      avoid: crops.avoid.slice(0, 3),
    },
    fertilizerPlan,
  });
});

app.post('/api/reports/explain-language', requireAuth, aiLimiter, async (req: AuthedRequest, res: Response) => {
  try {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const language = typeof req.body?.language === 'string' ? req.body.language : 'te';
    if (!text) {
      res.status(400).json({ error: 'Report summary text is required.' });
      return;
    }

    const cacheHash = crypto.createHash('sha256').update(`explain::${text}`).digest('hex');
    const cached = db
      .prepare('SELECT translated_text FROM translation_cache WHERE source_hash = ? AND target_lang = ?')
      .get(cacheHash, language) as { translated_text: string } | undefined;

    if (cached?.translated_text) {
      res.json({ language, explanation: cached.translated_text, cached: true });
      return;
    }

    const explanation = await translateOrExplainReportInLanguage(text, language);
    if (explanation && explanation !== text) {
      db.prepare(
        `INSERT OR REPLACE INTO translation_cache (source_hash, target_lang, translated_text)
         VALUES (?, ?, ?)`
      ).run(cacheHash, language, explanation);
    }
    res.json({ language, explanation, cached: false });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to translate soil explanation.';
    res.status(502).json({ error: message });
  }
});

app.post('/api/reports/pdf-log', requireAuth, (req: AuthedRequest, res: Response) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : 'AgriNexcus Report';
  const reportType = typeof req.body?.reportType === 'string' ? req.body.reportType.trim().slice(0, 40) : 'soil_analysis';
  const rawRef = req.body?.referenceId;
  const parsedRef =
    rawRef === null || rawRef === undefined || rawRef === '' ? null : Number(rawRef);
  const referenceId =
    parsedRef !== null && Number.isInteger(parsedRef) && parsedRef > 0 ? parsedRef : null;

  const insert = db
    .prepare('INSERT INTO saved_pdf_reports (user_id, report_type, title, reference_id) VALUES (?, ?, ?, ?)')
    .run(req.user!.id, reportType, title, referenceId);

  res.status(201).json({ id: Number(insert.lastInsertRowid), title, reportType });
});

// ============================================================================
// MODULE C: CROP RECOMMENDATION ENGINE & "SHOULD I GROW THIS CROP?"
// ============================================================================

app.get('/api/crops/catalog', requireAuth, (_req: AuthedRequest, res: Response) => {
  res.json({ crops: CROP_PROFILES });
});

app.get('/api/location/popular', requireAuth, (_req: AuthedRequest, res: Response) => {
  const locations = CURATED_AGRI_HUBS.map((h) => ({
    label: `${h.cityOrVillage}, ${h.state}`,
    cityOrVillage: h.cityOrVillage,
    district: h.district,
    state: h.state,
    country: 'India',
    lat: h.lat,
    lng: h.lng,
  }));
  res.json({ locations });
});

app.get('/api/location/resolve', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  try {
    const latRaw = req.query.lat;
    const lngRaw = req.query.lng;
    const queryRaw = typeof req.query.query === 'string' ? req.query.query.trim().slice(0, 120) : '';

    if (latRaw !== undefined && lngRaw !== undefined && String(latRaw).trim() !== '' && String(lngRaw).trim() !== '') {
      const lat = Number(latRaw);
      const lng = Number(lngRaw);
      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180 ||
        (Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001)
      ) {
        res.status(400).json({ error: 'Invalid GPS coordinates provided.' });
        return;
      }
      const accuracyRaw = Number(req.query.accuracy);
      const accuracyMeters =
        Number.isFinite(accuracyRaw) && accuracyRaw > 0 && accuracyRaw <= 5_000_000
          ? Math.round(accuracyRaw)
          : null;
      const methodRaw = typeof req.query.method === 'string' ? req.query.method : 'gps';
      const detectionMethod: 'gps' | 'map_pin' = methodRaw === 'map_pin' ? 'map_pin' : 'gps';

      if (detectionMethod === 'gps' && (accuracyMeters === null || accuracyMeters > 1000)) {
        res.status(422).json({
          error:
            accuracyMeters === null
              ? 'GPS accuracy metadata is required to verify a live GPS location.'
              : `GPS accuracy (${accuracyMeters >= 1000 ? `±${(accuracyMeters / 1000).toFixed(1)} km` : `±${accuracyMeters} m`}) is too approximate. Enable Precise Location and retry, or select your location manually.`,
        });
        return;
      }

      const location = await resolveFarmLocationByCoordinates(lat, lng, {
        accuracyMeters,
        detectionMethod,
      });
      res.json({ location, suggestions: [] });
      return;
    }

    if (queryRaw) {
      const result = await resolveFarmLocationByQuery(queryRaw);
      if (!result.location) {
        res.status(404).json({
          error: 'Could not find that city or village. Try entering the nearest town, district, or state.',
          suggestions: result.suggestions,
        });
        return;
      }
      res.json(result);
      return;
    }

    res.status(400).json({ error: 'Provide either GPS coordinates (lat, lng) or a city/village query.' });
  } catch {
    res.status(502).json({ error: 'Unable to resolve location right now. Please select a city or village manually.' });
  }
});

app.post('/api/crops/recommend', requireAuth, (req: AuthedRequest, res: Response) => {
  const raw = { ...req.body };
  for (const key of ['ph', 'nitrogen_kg_ha', 'phosphorus_kg_ha', 'potassium_kg_ha', 'organic_carbon_pct', 'ec_ds_m']) {
    if (raw[key] === '' || raw[key] === undefined) raw[key] = null;
    else if (raw[key] !== null) raw[key] = Number(raw[key]);
  }

  const input: SoilLabInput = {
    ph: raw.ph,
    nitrogen_kg_ha: raw.nitrogen_kg_ha,
    phosphorus_kg_ha: raw.phosphorus_kg_ha,
    potassium_kg_ha: raw.potassium_kg_ha,
    organic_carbon_pct: raw.organic_carbon_pct,
    ec_ds_m: raw.ec_ds_m,
    soil_texture: typeof raw.soil_texture === 'string' ? raw.soil_texture : 'Loam',
    climate_zone: typeof raw.climate_zone === 'string' ? raw.climate_zone : 'Semi-Arid',
    water_availability: typeof raw.water_availability === 'string' ? raw.water_availability : 'Moderate',
  };

  const region =
    typeof raw.region === 'string' && raw.region.trim()
      ? raw.region.trim().slice(0, 120)
      : req.user!.state_region;
  const state =
    typeof raw.state === 'string' && raw.state.trim()
      ? raw.state.trim().slice(0, 80)
      : req.user!.state_region;
  const areaAcresRaw = Number(raw.areaAcres);
  const areaAcres =
    Number.isFinite(areaAcresRaw) && areaAcresRaw >= 0.25 && areaAcresRaw <= 500
      ? areaAcresRaw
      : req.user!.farm_size_acres || 1;

  const results = recommendCrops(input, { region, state, areaAcres });

  const insert = db
    .prepare(
      `INSERT INTO crop_recommendations (
        user_id, soil_type, climate, water_availability, region,
        recommended_crops_json, needs_improvement_crops_json, avoid_crops_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      req.user!.id,
      input.soil_texture || 'Loam',
      input.climate_zone || 'Semi-Arid',
      input.water_availability || 'Moderate',
      region,
      JSON.stringify(results.recommended),
      JSON.stringify(results.needsImprovement),
      JSON.stringify(results.avoid)
    );

  res.json({
    id: Number(insert.lastInsertRowid),
    input,
    region,
    state,
    areaAcres,
    recommended: results.recommended,
    needsImprovement: results.needsImprovement,
    avoid: results.avoid,
  });
});

app.post('/api/crops/should-i-grow', requireAuth, (req: AuthedRequest, res: Response) => {
  const cropName = typeof req.body?.cropName === 'string' ? req.body.cropName.trim() : '';
  const crop = CROP_PROFILES.find((c) => c.name.toLowerCase() === cropName.toLowerCase());
  if (!crop) {
    res.status(400).json({ error: 'Please select a valid crop from the catalog.' });
    return;
  }

  const raw = { ...(req.body?.soil || {}) };
  for (const key of ['ph', 'nitrogen_kg_ha', 'phosphorus_kg_ha', 'potassium_kg_ha', 'organic_carbon_pct', 'ec_ds_m']) {
    if (raw[key] === '' || raw[key] === undefined) raw[key] = null;
    else if (raw[key] !== null) raw[key] = Number(raw[key]);
  }

  const areaAcres = Number(req.body?.areaAcres) || req.user!.farm_size_acres || 1;
  const region = typeof req.body?.region === 'string' ? req.body.region.trim().slice(0, 120) : req.user!.state_region;
  const state = typeof req.body?.state === 'string' ? req.body.state.trim().slice(0, 80) : req.user!.state_region;

  const evaluation = evaluateCropAgainstSoil(crop, raw, { region, state, areaAcres });
  const fertilizerPlan = calculateFertilizerPlan(crop.name, areaAcres, raw);

  res.json({ evaluation, fertilizerPlan });
});

// ============================================================================
// MODULE D: PLANT AND FRUIT SCANNER
// ============================================================================

app.post(
  '/api/plants/scan',
  requireAuth,
  aiLimiter,
  upload.single('image'),
  async (req: AuthedRequest, res: Response) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please upload a plant, leaf, or fruit photograph.' });
        return;
      }
      const allowed = ['image/jpeg', 'image/png', 'image/webp'];
      if (!allowed.includes(file.mimetype) || !validateFileMagicBytes(file.buffer, file.mimetype)) {
        res.status(400).json({ error: 'Unsupported image file. Please upload JPG, PNG, or WebP.' });
        return;
      }

      const language =
        typeof req.body?.language === 'string' ? req.body.language : req.user!.preferred_language;
      const { summaryText } = getLatestSoilContextForUser(req.user!.id);

      const scan = await identifyPlantOrFruit(
        file.buffer.toString('base64'),
        file.mimetype,
        language,
        summaryText
      );

      const insert = db
        .prepare(
          `INSERT INTO plant_scans (
            user_id, plant_name, scientific_name, confidence_level, confidence_notes,
            plant_info, fruit_info, suitable_soil, preferred_ph_min, preferred_ph_max,
            climate_irrigation, nutrient_requirements, common_deficiencies_json, farmer_soil_compatibility
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          req.user!.id,
          scan.plantName,
          scan.scientificName,
          scan.confidenceLevel,
          scan.confidenceNotes,
          scan.plantInfo,
          scan.fruitInfo,
          scan.suitableSoil,
          scan.preferredPhMin,
          scan.preferredPhMax,
          scan.climateIrrigation,
          scan.nutrientRequirements,
          JSON.stringify(scan.commonDeficiencies),
          scan.farmerSoilCompatibility
        );

      res.status(201).json({
        id: Number(insert.lastInsertRowid),
        scan,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to identify plant photo.';
      res.status(502).json({ error: message });
    }
  }
);

// ============================================================================
// MODULE D2: AI CROP DISEASE DETECTION (Vision + Severity + Treatments + Voice)
// ============================================================================

app.post(
  '/api/disease/detect',
  requireAuth,
  aiLimiter,
  upload.single('image'),
  async (req: AuthedRequest, res: Response) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please scan or upload a plant, leaf, or fruit photo.' });
        return;
      }
      const allowed = ['image/jpeg', 'image/png', 'image/webp'];
      if (!allowed.includes(file.mimetype) || !validateFileMagicBytes(file.buffer, file.mimetype)) {
        res.status(400).json({ error: 'Unsupported image file. Please upload a valid JPG, PNG, or WebP photo.' });
        return;
      }

      const language =
        typeof req.body?.language === 'string' && req.body.language
          ? req.body.language
          : req.user!.preferred_language;
      const cropHint =
        typeof req.body?.cropHint === 'string' ? req.body.cropHint.trim().slice(0, 80) : '';
      const { summaryText } = getLatestSoilContextForUser(req.user!.id);

      const detection = await detectCropDisease({
        base64Data: file.buffer.toString('base64'),
        mimeType: file.mimetype,
        languageCode: language,
        cropHint: cropHint || undefined,
        latestSoilContext: summaryText,
      });

      const clampedScore = Math.max(0, Math.min(100, Math.round(Number(detection.severityScorePct) || 0)));
      detection.severityScorePct = clampedScore;

      const insert = db
        .prepare(
          `INSERT INTO disease_detections (
            user_id, crop_name, is_healthy, disease_name, pathogen_type,
            severity_level, severity_score_pct, confidence_level,
            symptoms_json, precautions_json, organic_treatments_json,
            chemical_treatments_json, voice_explanation, language
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          req.user!.id,
          detection.cropName || 'Unknown Plant',
          detection.isHealthy ? 1 : 0,
          detection.primaryDiseaseName || 'Unclassified Condition',
          detection.pathogenType || 'Visual Assessment',
          detection.severityLevel || 'Uncertain',
          clampedScore,
          detection.confidenceLevel || 'Moderate',
          JSON.stringify(detection.observedSymptoms || []),
          JSON.stringify(detection.immediatePrecautions || []),
          JSON.stringify(detection.organicAndCulturalTreatments || []),
          JSON.stringify(detection.chemicalTreatmentGuidance || []),
          detection.voiceExplanation || '',
          language
        );

      res.status(201).json({
        id: Number(insert.lastInsertRowid),
        detection,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to analyze crop disease image.';
      res.status(502).json({ error: message });
    }
  }
);

// ============================================================================
// MODULE E: PROFIT CALCULATOR, MARKET PRICES & WEATHER
// ============================================================================

app.get('/api/market/prices', requireAuth, async (req: AuthedRequest, res: Response) => {
  const state = typeof req.query.state === 'string' ? req.query.state : undefined;
  const crop = typeof req.query.crop === 'string' ? req.query.crop : undefined;
  const data = await fetchMarketPrices(state, crop);
  res.json(data);
});

app.get('/api/weather', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  const resolvedLat = Number.isFinite(lat) ? lat : 17.9689; // Default Warangal, Telangana
  const resolvedLng = Number.isFinite(lng) ? lng : 79.5941;
  const weather = await fetchLocalWeather(resolvedLat, resolvedLng);
  res.json(weather);
});

const profitSchema = z.object({
  cropName: z.string().trim().min(1).max(80),
  areaAcres: z.coerce.number().min(0.1).max(10000),
  expectedYieldQuintals: z.coerce.number().min(0.1).max(100000),
  sellingPricePerQuintal: z.coerce.number().min(1).max(1000000),
  seedCost: z.coerce.number().min(0).max(10000000),
  fertilizerCost: z.coerce.number().min(0).max(10000000),
  labourCost: z.coerce.number().min(0).max(10000000),
  irrigationCost: z.coerce.number().min(0).max(10000000),
  otherCost: z.coerce.number().min(0).max(10000000),
  marketSource: z.string().trim().max(160).default('Farmer Entered Price'),
  marketLocation: z.string().trim().max(120).default('Local APMC'),
  isDemoPrice: z.boolean().default(true),
});

app.post('/api/profit/calculate', requireAuth, (req: AuthedRequest, res: Response) => {
  const parsed = profitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid calculation inputs.' });
    return;
  }

  const d = parsed.data;
  const totalCost = Math.round(d.seedCost + d.fertilizerCost + d.labourCost + d.irrigationCost + d.otherCost);
  const expectedRevenue = Math.round(d.expectedYieldQuintals * d.sellingPricePerQuintal);
  const estimatedProfit = expectedRevenue - totalCost;
  const roiPercent = totalCost > 0 ? Math.round((estimatedProfit / totalCost) * 1000) / 10 : 0;

  const insert = db
    .prepare(
      `INSERT INTO profit_calculations (
        user_id, crop_name, area_acres, expected_yield_quintals, selling_price_per_quintal,
        seed_cost, fertilizer_cost, labour_cost, irrigation_cost, other_cost,
        total_cost, expected_revenue, estimated_profit, market_source, market_location, is_demo_price
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      req.user!.id,
      d.cropName,
      d.areaAcres,
      d.expectedYieldQuintals,
      d.sellingPricePerQuintal,
      d.seedCost,
      d.fertilizerCost,
      d.labourCost,
      d.irrigationCost,
      d.otherCost,
      totalCost,
      expectedRevenue,
      estimatedProfit,
      d.marketSource,
      d.marketLocation,
      d.isDemoPrice ? 1 : 0
    );

  res.status(201).json({
    id: Number(insert.lastInsertRowid),
    ...d,
    totalCost,
    expectedRevenue,
    estimatedProfit,
    roiPercent,
    disclaimer:
      'Profit and loss estimates depend on weather, pest incidence, actual harvest yield, and daily mandi price fluctuations. Estimates are for planning only and do not guarantee financial returns.',
  });
});

// ============================================================================
// MODULE F: FERTILIZER RECOMMENDATIONS CALCULATOR
// ============================================================================

app.post('/api/fertilizers/calculate', requireAuth, async (req: AuthedRequest, res: Response) => {
  const cropName = typeof req.body?.cropName === 'string' ? req.body.cropName : 'Paddy (Rice)';
  const areaAcres = Number(req.body?.areaAcres) || req.user!.farm_size_acres || 1;
  const raw = { ...(req.body?.soil || {}) };
  for (const key of ['ph', 'nitrogen_kg_ha', 'phosphorus_kg_ha', 'potassium_kg_ha', 'organic_carbon_pct', 'ec_ds_m']) {
    if (raw[key] === '' || raw[key] === undefined) raw[key] = null;
    else if (raw[key] !== null) raw[key] = Number(raw[key]);
  }
  const plan = calculateFertilizerPlan(cropName, areaAcres, raw);

  // Use verified farm coordinates (when supplied) to provide live rainfall/wind fertilizer application advice
  let locationAdvisory: {
    locationLabel: string;
    lat: number;
    lng: number;
    temperatureC: number | null;
    humidityPct: number | null;
    precipitationMm: number | null;
    windKmh: number | null;
    applicationAdvice: string;
  } | null = null;

  const locLat = Number(req.body?.location?.lat);
  const locLng = Number(req.body?.location?.lng);
  if (Number.isFinite(locLat) && Number.isFinite(locLng) && locLat >= -90 && locLat <= 90 && locLng >= -180 && locLng <= 180) {
    const locationLabel =
      typeof req.body?.location?.locationLabel === 'string' && req.body.location.locationLabel.trim()
        ? req.body.location.locationLabel.trim()
        : `${locLat.toFixed(4)}, ${locLng.toFixed(4)}`;
    try {
      const weather = await fetchLocalWeather(locLat, locLng);
      const cur = weather?.current;
      const rainMm = typeof cur?.precipitation === 'number' ? cur.precipitation : null;
      const windKmh = typeof cur?.wind_speed_10m === 'number' ? cur.wind_speed_10m : null;
      const tempC = typeof cur?.temperature_2m === 'number' ? cur.temperature_2m : null;
      const humidityPct = typeof cur?.relative_humidity_2m === 'number' ? cur.relative_humidity_2m : null;

      let applicationAdvice =
        'Weather at your verified coordinates is suitable for basal and split fertilizer application during cool morning or late afternoon hours.';
      if (rainMm != null && rainMm >= 4) {
        applicationAdvice =
          'Active rainfall detected at your verified farm coordinates. Postpone top-dressing Urea or foliar sprays until rain stops to prevent nutrient leaching and runoff.';
      } else if (windKmh != null && windKmh >= 20) {
        applicationAdvice =
          'High wind speed detected at your verified farm coordinates. Avoid foliar micronutrient spraying right now and prefer soil-incorporated granular application.';
      } else if (tempC != null && tempC >= 36) {
        applicationAdvice =
          'High field temperature detected at your verified coordinates. Apply Urea only in the early morning or evening followed by light irrigation to reduce ammonia volatilization loss.';
      }

      locationAdvisory = {
        locationLabel,
        lat: locLat,
        lng: locLng,
        temperatureC: tempC,
        humidityPct,
        precipitationMm: rainMm,
        windKmh,
        applicationAdvice,
      };
    } catch {
      // Non-blocking weather advisory
    }
  }

  res.json({ plan, locationAdvisory });
});

// ============================================================================
// MODULE G & H: MULTILINGUAL VOICE ASSISTANT & AI FARMING CHATBOT
// ============================================================================

app.get('/api/chat/history', requireAuth, (req: AuthedRequest, res: Response) => {
  const rows = db
    .prepare(
      `SELECT id, role, content, language, created_at
       FROM chat_messages
       WHERE user_id = ?
       ORDER BY id ASC
       LIMIT 100`
    )
    .all(req.user!.id);
  res.json({ messages: rows });
});

app.delete('/api/chat/history', requireAuth, (req: AuthedRequest, res: Response) => {
  db.prepare('DELETE FROM chat_messages WHERE user_id = ?').run(req.user!.id);
  res.json({ cleared: true });
});

app.post('/api/chat/message', requireAuth, aiLimiter, async (req: AuthedRequest, res: Response) => {
  try {
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const language =
      typeof req.body?.language === 'string' && req.body.language
        ? req.body.language
        : req.user!.preferred_language;
    const conciseForVoice = Boolean(req.body?.conciseForVoice);

    if (!message || message.length > 2000) {
      res.status(400).json({ error: 'Please enter a question (under 2000 characters).' });
      return;
    }

    const { summaryText, latestReportId } = getLatestSoilContextForUser(req.user!.id);
    const prevRows = db
      .prepare('SELECT role, content FROM chat_messages WHERE user_id = ? ORDER BY id DESC LIMIT 8')
      .all(req.user!.id) as Array<{ role: 'user' | 'assistant'; content: string }>;
    const history = prevRows.reverse();

    const reply = await generateFarmingChatReply({
      message,
      languageCode: language,
      soilContext: summaryText,
      history,
      conciseForVoice,
    });

    db.prepare(
      'INSERT INTO chat_messages (user_id, role, content, language, context_report_id) VALUES (?, ?, ?, ?, ?)'
    ).run(req.user!.id, 'user', message, language, latestReportId);

    const savedReply = db
      .prepare(
        'INSERT INTO chat_messages (user_id, role, content, language, context_report_id) VALUES (?, ?, ?, ?, ?)'
      )
      .run(req.user!.id, 'assistant', reply, language, latestReportId);

    res.json({
      id: Number(savedReply.lastInsertRowid),
      reply,
      language,
      usedSoilContext: latestReportId !== null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to reach AI farming assistant.';
    res.status(502).json({ error: message });
  }
});

app.post(
  '/api/voice/transcribe',
  requireAuth,
  aiLimiter,
  upload.single('audio'),
  async (req: AuthedRequest, res: Response) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No audio recording received.' });
        return;
      }
      const allowedAudio = ['audio/webm', 'audio/wav', 'audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/ogg'];
      const cleanMime = file.mimetype.split(';')[0].trim();
      if (!allowedAudio.includes(cleanMime)) {
        res.status(400).json({ error: 'Unsupported audio recording format.' });
        return;
      }
      const language =
        typeof req.body?.language === 'string' ? req.body.language : req.user!.preferred_language;
      const transcript = await transcribeFarmerAudio(
        file.buffer.toString('base64'),
        cleanMime,
        language
      );
      res.json({ transcript });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Audio transcription failed.';
      res.status(502).json({ error: message });
    }
  }
);

// Bounded in-memory LRU cache for fast repeated voice playback (PCM & WAV)
const MAX_TTS_CACHE = 40;
const ttsPcmCache = new Map<string, Buffer>();
const ttsWavCache = new Map<string, string>();

function setBoundedCache<T>(map: Map<string, T>, key: string, value: T) {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  if (map.size > MAX_TTS_CACHE) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
}

app.post('/api/voice/speak', requireAuth, aiLimiter, async (req: AuthedRequest, res: Response) => {
  try {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const language =
      typeof req.body?.language === 'string' ? req.body.language : req.user!.preferred_language;
    if (!text) {
      res.status(400).json({ error: 'Text is required for speech generation.' });
      return;
    }
    const cacheKey = crypto.createHash('sha256').update(`${language}::${text.slice(0, 1200)}`).digest('hex');
    const cachedWav = ttsWavCache.get(cacheKey);
    if (cachedWav) {
      res.json({ audioBase64: cachedWav, mimeType: 'audio/wav', cached: true });
      return;
    }
    const audioBase64 = await synthesizeFarmerSpeech(text, language);
    setBoundedCache(ttsWavCache, cacheKey, audioBase64);
    res.json({ audioBase64, mimeType: 'audio/wav', cached: false });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Speech synthesis unavailable.';
    res.status(502).json({ error: message });
  }
});

// Progressive low-latency streaming raw PCM (24kHz, mono, 16-bit LE) TTS endpoint
app.post('/api/voice/speak-stream', requireAuth, aiLimiter, async (req: AuthedRequest, res: Response) => {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  const language =
    typeof req.body?.language === 'string' && req.body.language
      ? req.body.language
      : req.user!.preferred_language;

  if (!text) {
    res.status(400).json({ error: 'Text is required for speech generation.' });
    return;
  }

  const cacheKey = crypto.createHash('sha256').update(`${language}::${text.slice(0, 1200)}`).digest('hex');
  const cachedPcm = ttsPcmCache.get(cacheKey);

  if (cachedPcm) {
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('X-Audio-Sample-Rate', '24000');
    res.setHeader('X-Audio-Cache', 'HIT');
    res.setHeader('Cache-Control', 'no-store');
    res.end(cachedPcm);
    return;
  }

  let headersSent = false;
  let aborted = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      aborted = true;
    }
  });

  try {
    const collected: Buffer[] = [];
    for await (const pcmChunk of streamFarmerSpeechPcm(text, language)) {
      if (aborted) break;
      if (!headersSent) {
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('X-Audio-Sample-Rate', '24000');
        res.setHeader('X-Audio-Cache', 'MISS');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders?.();
        headersSent = true;
      }
      collected.push(pcmChunk);
      res.write(pcmChunk);
    }

    if (!aborted && collected.length > 0) {
      setBoundedCache(ttsPcmCache, cacheKey, Buffer.concat(collected));
    }

    if (!headersSent) {
      res.status(502).json({ error: 'No audio chunks returned from speech model.' });
      return;
    }
    if (!res.writableEnded) {
      res.end();
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Streaming speech synthesis unavailable.';
    if (!headersSent) {
      res.status(502).json({ error: message });
    } else if (!res.writableEnded) {
      res.end();
    }
  }
});

// ============================================================================
// HISTORY & DASHBOARD SUMMARY (All User-Scoped Records)
// ============================================================================

app.get('/api/history/overview', requireAuth, (req: AuthedRequest, res: Response) => {
  const uid = req.user!.id;

  const soilAnalyses = db
    .prepare(
      `SELECT id, plot_name, source_type, ph, nitrogen_kg_ha, phosphorus_kg_ha, potassium_kg_ha,
              organic_carbon_pct, ec_ds_m, soil_texture, climate_zone, water_availability,
              assessment_score, score_methodology, deficiencies_json, soil_condition_summary,
              improvement_plan_json, created_at
       FROM soil_analyses WHERE user_id = ? ORDER BY datetime(created_at) DESC, id DESC LIMIT 200`
    )
    .all(uid) as Array<Record<string, unknown>>;

  const uploadedReports = db
    .prepare(
      `SELECT id, original_filename, mime_type, file_size_bytes, ocr_status, extracted_parameters_json,
              missing_fields_json, ai_summary, regional_language, regional_explanation, verified_by_farmer, created_at
       FROM uploaded_soil_reports WHERE user_id = ? ORDER BY datetime(created_at) DESC, id DESC LIMIT 200`
    )
    .all(uid) as Array<Record<string, unknown>>;

  const cropRecommendations = db
    .prepare(
      `SELECT id, soil_type, climate, water_availability, region, recommended_crops_json,
              needs_improvement_crops_json, avoid_crops_json, created_at
       FROM crop_recommendations WHERE user_id = ? ORDER BY datetime(created_at) DESC, id DESC LIMIT 200`
    )
    .all(uid) as Array<Record<string, unknown>>;

  const plantScans = db
    .prepare(
      `SELECT id, plant_name, scientific_name, confidence_level, confidence_notes, plant_info,
              fruit_info, suitable_soil, preferred_ph_min, preferred_ph_max, farmer_soil_compatibility, created_at
       FROM plant_scans WHERE user_id = ? ORDER BY datetime(created_at) DESC, id DESC LIMIT 200`
    )
    .all(uid);

  const diseaseDetections = db
    .prepare(
      `SELECT id, crop_name, is_healthy, disease_name, pathogen_type, severity_level, severity_score_pct,
              confidence_level, symptoms_json, precautions_json, organic_treatments_json,
              chemical_treatments_json, voice_explanation, language, created_at
       FROM disease_detections WHERE user_id = ? ORDER BY datetime(created_at) DESC, id DESC LIMIT 200`
    )
    .all(uid) as Array<Record<string, unknown>>;

  const profitCalculations = db
    .prepare(
      `SELECT id, crop_name, area_acres, expected_yield_quintals, selling_price_per_quintal,
              seed_cost, fertilizer_cost, labour_cost, irrigation_cost, other_cost,
              total_cost, expected_revenue, estimated_profit, market_source, market_location,
              is_demo_price, created_at
       FROM profit_calculations WHERE user_id = ? ORDER BY datetime(created_at) DESC, id DESC LIMIT 200`
    )
    .all(uid);

  const savedPdfs = db
    .prepare(
      `SELECT id, report_type, title, reference_id, created_at
       FROM saved_pdf_reports WHERE user_id = ? ORDER BY datetime(created_at) DESC, id DESC LIMIT 200`
    )
    .all(uid);

  res.json({
    soilAnalyses: soilAnalyses.map((r) => ({
      ...r,
      deficiencies: r.deficiencies_json ? JSON.parse(String(r.deficiencies_json)) : [],
      improvement_plan: r.improvement_plan_json ? JSON.parse(String(r.improvement_plan_json)) : [],
    })),
    uploadedReports: uploadedReports.map((r) => ({
      ...r,
      extracted_parameters: r.extracted_parameters_json
        ? JSON.parse(String(r.extracted_parameters_json))
        : {},
      missing_fields: r.missing_fields_json ? JSON.parse(String(r.missing_fields_json)) : [],
    })),
    cropRecommendations: cropRecommendations.map((r) => ({
      ...r,
      recommended_crops: r.recommended_crops_json ? JSON.parse(String(r.recommended_crops_json)) : [],
      needs_improvement_crops: r.needs_improvement_crops_json
        ? JSON.parse(String(r.needs_improvement_crops_json))
        : [],
      avoid_crops: r.avoid_crops_json ? JSON.parse(String(r.avoid_crops_json)) : [],
    })),
    plantScans,
    diseaseDetections: diseaseDetections.map((d) => ({
      ...d,
      symptoms: d.symptoms_json ? JSON.parse(String(d.symptoms_json)) : [],
      precautions: d.precautions_json ? JSON.parse(String(d.precautions_json)) : [],
      organic_treatments: d.organic_treatments_json ? JSON.parse(String(d.organic_treatments_json)) : [],
      chemical_treatments: d.chemical_treatments_json ? JSON.parse(String(d.chemical_treatments_json)) : [],
    })),
    profitCalculations,
    savedPdfs,
  });
});

// Safe API error handler
app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof multer.MulterError) {
    res.status(400).json({ error: `File upload error: ${err.message} (max size 8 MB).` });
    return;
  }
  res.status(500).json({ error: 'An unexpected server error occurred. Please try again.' });
});

// ============================================================================
// VITE DEV MIDDLEWARE / PRODUCTION STATIC SERVING ON PORT 3000
// ============================================================================

app.get('/healthz', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

async function startServer() {
  const distDir = path.resolve(process.cwd(), 'dist');
  const hasBuiltDist = fs.existsSync(path.join(distDir, 'index.html'));
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (Boolean(process.env.K_SERVICE) && hasBuiltDist);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`AgriNexcus server running on http://0.0.0.0:${port}`);
  });
}

export { app, startServer, validateFileMagicBytes };

const isDirectRun =
  !process.env.VITEST &&
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  startServer().catch((err) => {
    console.error('Failed to start AgriNexcus server:', err);
    process.exit(1);
  });
}
