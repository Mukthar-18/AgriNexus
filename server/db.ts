import Database from 'better-sqlite3';
import fs from 'fs';
import os from 'os';
import path from 'path';

function openWritableDatabase(): Database.Database {
  const overridePath = process.env.SQLITE_DB_PATH?.trim();
  if (overridePath) {
    if (overridePath !== ':memory:') {
      const dir = path.dirname(path.resolve(overridePath));
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }
    const instance = new Database(overridePath);
    if (overridePath !== ':memory:') {
      instance.pragma('journal_mode = WAL');
    }
    instance.pragma('foreign_keys = ON');
    return instance;
  }

  const candidates = [
    path.resolve(process.cwd(), 'data'),
    path.join(os.tmpdir(), 'agrinexcus-data'),
  ];
  let lastError: unknown;
  for (const dir of candidates) {
    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.accessSync(dir, fs.constants.W_OK);
      const candidatePath = path.join(dir, 'soilcare.db');
      const instance = new Database(candidatePath);
      instance.pragma('journal_mode = WAL');
      instance.pragma('foreign_keys = ON');
      return instance;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Unable to open writable SQLite database.');
}

export const db = openWritableDatabase();

export function initializeDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      full_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      recovery_question TEXT NOT NULL,
      recovery_answer_hash TEXT NOT NULL,
      recovery_salt TEXT NOT NULL,
      state_region TEXT DEFAULT 'Telangana',
      district TEXT DEFAULT 'Warangal',
      farm_size_acres REAL DEFAULT 3.0,
      preferred_language TEXT DEFAULT 'en',
      is_demo INTEGER DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_preferences (
      user_id INTEGER PRIMARY KEY,
      preferred_language TEXT NOT NULL DEFAULT 'en',
      default_area_unit TEXT NOT NULL DEFAULT 'acres',
      voice_speed REAL NOT NULL DEFAULT 1.0,
      voice_enabled INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS soil_analyses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      plot_name TEXT NOT NULL DEFAULT 'Main Field',
      source_type TEXT NOT NULL CHECK (source_type IN ('image_preliminary', 'lab_verified', 'sensor_measured', 'combined')),
      image_observations_json TEXT,
      ph REAL,
      nitrogen_kg_ha REAL,
      phosphorus_kg_ha REAL,
      potassium_kg_ha REAL,
      organic_carbon_pct REAL,
      ec_ds_m REAL,
      soil_texture TEXT,
      moisture_level TEXT,
      climate_zone TEXT,
      water_availability TEXT,
      assessment_score REAL,
      score_methodology TEXT,
      deficiencies_json TEXT,
      soil_condition_summary TEXT,
      improvement_plan_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS uploaded_soil_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      original_filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size_bytes INTEGER NOT NULL,
      ocr_status TEXT NOT NULL DEFAULT 'parsed',
      extracted_parameters_json TEXT NOT NULL,
      missing_fields_json TEXT NOT NULL,
      ai_summary TEXT NOT NULL,
      regional_language TEXT NOT NULL DEFAULT 'en',
      regional_explanation TEXT,
      crop_suitability_json TEXT,
      fertilizer_guidance_json TEXT,
      verified_by_farmer INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS crop_recommendations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      soil_analysis_id INTEGER,
      soil_type TEXT NOT NULL,
      climate TEXT NOT NULL,
      water_availability TEXT NOT NULL,
      region TEXT NOT NULL,
      recommended_crops_json TEXT NOT NULL,
      needs_improvement_crops_json TEXT NOT NULL,
      avoid_crops_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (soil_analysis_id) REFERENCES soil_analyses(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS plant_scans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      plant_name TEXT NOT NULL,
      scientific_name TEXT,
      confidence_level TEXT NOT NULL,
      confidence_notes TEXT,
      plant_info TEXT NOT NULL,
      fruit_info TEXT,
      suitable_soil TEXT,
      preferred_ph_min REAL,
      preferred_ph_max REAL,
      climate_irrigation TEXT,
      nutrient_requirements TEXT,
      common_deficiencies_json TEXT,
      farmer_soil_compatibility TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS profit_calculations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      crop_name TEXT NOT NULL,
      area_acres REAL NOT NULL,
      expected_yield_quintals REAL NOT NULL,
      selling_price_per_quintal REAL NOT NULL,
      seed_cost REAL NOT NULL,
      fertilizer_cost REAL NOT NULL,
      labour_cost REAL NOT NULL,
      irrigation_cost REAL NOT NULL,
      other_cost REAL NOT NULL,
      total_cost REAL NOT NULL,
      expected_revenue REAL NOT NULL,
      estimated_profit REAL NOT NULL,
      market_source TEXT NOT NULL,
      market_location TEXT NOT NULL,
      is_demo_price INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'en',
      context_report_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS saved_pdf_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      report_type TEXT NOT NULL,
      title TEXT NOT NULL,
      reference_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS translation_cache (
      source_hash TEXT NOT NULL,
      target_lang TEXT NOT NULL,
      translated_text TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (source_hash, target_lang)
    );

    CREATE TABLE IF NOT EXISTS disease_detections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      crop_name TEXT NOT NULL,
      is_healthy INTEGER NOT NULL DEFAULT 0,
      disease_name TEXT NOT NULL,
      pathogen_type TEXT,
      severity_level TEXT NOT NULL,
      severity_score_pct INTEGER DEFAULT 0,
      confidence_level TEXT NOT NULL,
      symptoms_json TEXT NOT NULL,
      precautions_json TEXT NOT NULL,
      organic_treatments_json TEXT NOT NULL,
      chemical_treatments_json TEXT NOT NULL,
      voice_explanation TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'en',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_soil_user ON soil_analyses(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_reports_user ON uploaded_soil_reports(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_crops_user ON crop_recommendations(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_plants_user ON plant_scans(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_disease_user ON disease_detections(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_profit_user ON profit_calculations(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_chat_user ON chat_messages(user_id, created_at ASC);
  `);
}

initializeDatabase();
