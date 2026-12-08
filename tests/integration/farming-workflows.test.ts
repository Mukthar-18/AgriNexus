import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.SQLITE_DB_PATH = ':memory:';
});

const geminiMocks = vi.hoisted(() => ({
  identifyPlantOrFruit: vi.fn(),
  detectCropDisease: vi.fn(),
}));

vi.mock('../../server/gemini.ts', () => ({
  analyzeSoilPhoto: vi.fn(),
  extractAndExplainSoilReport: vi.fn(),
  identifyPlantOrFruit: geminiMocks.identifyPlantOrFruit,
  generateFarmingChatReply: vi.fn(),
  translateOrExplainReportInLanguage: vi.fn(),
  transcribeFarmerAudio: vi.fn(),
  synthesizeFarmerSpeech: vi.fn(),
  streamFarmerSpeechPcm: vi.fn(),
  translateUiBatch: vi.fn(),
  detectCropDisease: geminiMocks.detectCropDisease,
}));

import { app } from '../../server.ts';
import { db } from '../../server/db.ts';
import {
  SAMPLE_JPEG_BUFFER,
  SAMPLE_PNG_BUFFER,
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
  return res.body.token as string;
}

describe('API Integration — Crops, Location GPS Policy, Plants, Disease, Fertilizers, Profit, Market & History', () => {
  const originalMapsKey = process.env.VITE_GOOGLE_MAPS_API_KEY;
  const originalGovKey = process.env.DATA_GOV_IN_API_KEY;

  beforeEach(() => {
    db.prepare('DELETE FROM sessions').run();
    db.prepare('DELETE FROM users').run();
    delete process.env.DATA_GOV_IN_API_KEY;
    vi.clearAllMocks();
  });

  afterEach(() => {
    if (originalMapsKey === undefined) delete process.env.VITE_GOOGLE_MAPS_API_KEY;
    else process.env.VITE_GOOGLE_MAPS_API_KEY = originalMapsKey;
    if (originalGovKey === undefined) delete process.env.DATA_GOV_IN_API_KEY;
    else process.env.DATA_GOV_IN_API_KEY = originalGovKey;
    vi.restoreAllMocks();
  });

  it('enforces strict GPS accuracy policy on GET /api/location/resolve (rejects coarse >1000m, missing accuracy, and null-island)', async () => {
    const token = await registerFarmer('loc');

    const empty = await request(app)
      .get('/api/location/resolve')
      .set('Authorization', `Bearer ${token}`);
    expect(empty.status).toBe(400);

    const nullIsland = await request(app)
      .get('/api/location/resolve?lat=0&lng=0&accuracy=15&method=gps')
      .set('Authorization', `Bearer ${token}`);
    expect(nullIsland.status).toBe(400);

    const missingAcc = await request(app)
      .get('/api/location/resolve?lat=17.9689&lng=79.5941&method=gps')
      .set('Authorization', `Bearer ${token}`);
    expect(missingAcc.status).toBe(422);

    const coarse = await request(app)
      .get('/api/location/resolve?lat=17.9689&lng=79.5941&accuracy=3500&method=gps')
      .set('Authorization', `Bearer ${token}`);
    expect(coarse.status).toBe(422);

    // Valid accurate GPS fix with mocked Nominatim + Open-Meteo
    delete process.env.VITE_GOOGLE_MAPS_API_KEY;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('nominatim.openstreetmap.org')) {
        return new Response(
          JSON.stringify({
            display_name: 'Warangal, Telangana, India',
            address: {
              city: 'Warangal',
              state_district: 'Warangal',
              state: 'Telangana',
              country: 'India',
              postcode: '506002',
            },
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          current: {
            temperature_2m: 30,
            relative_humidity_2m: 60,
            precipitation: 0,
            wind_speed_10m: 7,
          },
          daily: { precipitation_sum: [0, 0, 0] },
        }),
        { status: 200 }
      );
    });

    const precise = await request(app)
      .get('/api/location/resolve?lat=17.9689&lng=79.5941&accuracy=32&method=gps')
      .set('Authorization', `Bearer ${token}`);
    expect(precise.status).toBe(200);
    expect(precise.body.location.cityOrVillage).toBe('Warangal');
    expect(precise.body.location.accuracyMeters).toBe(32);

    // Popular agri hubs list
    const popular = await request(app)
      .get('/api/location/popular')
      .set('Authorization', `Bearer ${token}`);
    expect(popular.status).toBe(200);
    expect(popular.body.locations.length).toBeGreaterThan(5);
  });

  it('serves crop catalog, recommends & persists crop evaluations, and handles "should-i-grow"', async () => {
    const token = await registerFarmer('crop');

    const catalog = await request(app)
      .get('/api/crops/catalog')
      .set('Authorization', `Bearer ${token}`);
    expect(catalog.status).toBe(200);
    expect(catalog.body.crops.length).toBeGreaterThan(8);

    const rec = await request(app)
      .post('/api/crops/recommend')
      .set('Authorization', `Bearer ${token}`)
      .send({
        ph: 6.6,
        nitrogen_kg_ha: 310,
        phosphorus_kg_ha: 16,
        potassium_kg_ha: 195,
        organic_carbon_pct: 0.65,
        ec_ds_m: 0.6,
        soil_texture: 'Red Loam',
        climate_zone: 'Semi-Arid',
        water_availability: 'Moderate',
        state: 'Telangana',
        region: 'Warangal, Telangana',
        areaAcres: 4,
      });
    expect(rec.status).toBe(200);
    expect(rec.body.id).toBeGreaterThan(0);
    expect(rec.body.recommended.length + rec.body.needsImprovement.length).toBeGreaterThan(0);

    const invalidCrop = await request(app)
      .post('/api/crops/should-i-grow')
      .set('Authorization', `Bearer ${token}`)
      .send({ cropName: 'Martian Potato' });
    expect(invalidCrop.status).toBe(400);

    const validCheck = await request(app)
      .post('/api/crops/should-i-grow')
      .set('Authorization', `Bearer ${token}`)
      .send({
        cropName: 'Maize (Corn)',
        areaAcres: 2,
        soil: { ph: 6.5, nitrogen_kg_ha: 290, phosphorus_kg_ha: 15, potassium_kg_ha: 180 },
      });
    expect(validCheck.status).toBe(200);
    expect(validCheck.body.evaluation.crop.name).toBe('Maize (Corn)');
    expect(validCheck.body.fertilizerPlan.areaAcres).toBe(2);
  });

  it('identifies plants and detects crop diseases with magic-byte validation and clamps severity score', async () => {
    const token = await registerFarmer('plant');

    const badPlant = await request(app)
      .post('/api/plants/scan')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', SPOOFED_SCRIPT_BUFFER, { filename: 'bad.png', contentType: 'image/png' });
    expect(badPlant.status).toBe(400);

    geminiMocks.identifyPlantOrFruit.mockResolvedValueOnce({
      plantName: 'Tomato',
      scientificName: 'Solanum lycopersicum',
      confidenceLevel: 'High',
      confidenceNotes: 'Clear compound leaf margins visible.',
      plantInfo: 'Warm-season fruiting crop.',
      fruitInfo: 'Red berry rich in lycopene.',
      suitableSoil: 'Well-drained loam',
      preferredPhMin: 6.0,
      preferredPhMax: 6.8,
      climateIrrigation: 'Warm, drip irrigation preferred.',
      nutrientRequirements: 'Balanced NPK plus calcium.',
      commonDeficiencies: ['Calcium (blossom end rot)', 'Magnesium'],
      farmerSoilCompatibility: 'Compatible with neutral loam soils.',
    });

    const plantRes = await request(app)
      .post('/api/plants/scan')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', SAMPLE_PNG_BUFFER, { filename: 'leaf.png', contentType: 'image/png' });
    expect(plantRes.status).toBe(201);
    expect(plantRes.body.scan.plantName).toBe('Tomato');

    geminiMocks.detectCropDisease.mockResolvedValueOnce({
      cropName: 'Tomato',
      isHealthy: false,
      primaryDiseaseName: 'Early Blight',
      pathogenType: 'Fungal',
      severityLevel: 'Moderate',
      severityScorePct: 145, // intentionally out-of-bounds to verify clamping to 100
      confidenceLevel: 'High',
      observedSymptoms: ['Concentric dark spots on lower leaves'],
      immediatePrecautions: ['Remove heavily infected leaves'],
      organicAndCulturalTreatments: ['Neem oil spray and avoid overhead irrigation'],
      chemicalTreatmentGuidance: ['Consult local KVK for approved fungicide dose'],
      voiceExplanation: 'Early blight spots observed on lower leaves.',
    });

    const diseaseRes = await request(app)
      .post('/api/disease/detect')
      .set('Authorization', `Bearer ${token}`)
      .field('cropHint', 'Tomato')
      .attach('image', SAMPLE_JPEG_BUFFER, { filename: 'blight.jpg', contentType: 'image/jpeg' });
    expect(diseaseRes.status).toBe(201);
    expect(diseaseRes.body.detection.severityScorePct).toBe(100);
  });

  it('calculates fertilizer plan with rain-postponement weather advisory when coordinates have heavy rain', async () => {
    const token = await registerFarmer('fert');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          current: {
            temperature_2m: 26,
            relative_humidity_2m: 88,
            precipitation: 8.5,
            wind_speed_10m: 12,
            time: '2026-12-07T08:00',
          },
        }),
        { status: 200 }
      )
    );

    const res = await request(app)
      .post('/api/fertilizers/calculate')
      .set('Authorization', `Bearer ${token}`)
      .send({
        cropName: 'Paddy (Rice)',
        areaAcres: 2,
        soil: { ph: 6.4, nitrogen_kg_ha: 200, phosphorus_kg_ha: 8, potassium_kg_ha: 90 },
        location: { lat: 17.9689, lng: 79.5941, locationLabel: 'Warangal, Telangana' },
      });

    expect(res.status).toBe(200);
    expect(res.body.plan.hasLabNPK).toBe(true);
    expect(res.body.locationAdvisory.precipitationMm).toBe(8.5);
    expect(res.body.locationAdvisory.applicationAdvice.toLowerCase()).toContain('postpone');
  });

  it('calculates profit, loss, ROI, validates negative inputs, serves market prices, and aggregates isolated history', async () => {
    const token = await registerFarmer('profit');
    const otherToken = await registerFarmer('otherhist');

    const bad = await request(app)
      .post('/api/profit/calculate')
      .set('Authorization', `Bearer ${token}`)
      .send({
        cropName: 'Cotton',
        areaAcres: -2,
        expectedYieldQuintals: 10,
        sellingPricePerQuintal: 7000,
        seedCost: 1000,
        fertilizerCost: 1000,
        labourCost: 1000,
        irrigationCost: 1000,
        otherCost: 500,
      });
    expect(bad.status).toBe(400);

    const profitRes = await request(app)
      .post('/api/profit/calculate')
      .set('Authorization', `Bearer ${token}`)
      .send({
        cropName: 'Maize (Corn)',
        areaAcres: 2,
        expectedYieldQuintals: 50,
        sellingPricePerQuintal: 2200,
        seedCost: 6000,
        fertilizerCost: 10000,
        labourCost: 18000,
        irrigationCost: 4000,
        otherCost: 2000,
      });
    expect(profitRes.status).toBe(201);
    expect(profitRes.body.totalCost).toBe(40000);
    expect(profitRes.body.expectedRevenue).toBe(110000);
    expect(profitRes.body.estimatedProfit).toBe(70000);
    expect(profitRes.body.roiPercent).toBe(175);

    const lossRes = await request(app)
      .post('/api/profit/calculate')
      .set('Authorization', `Bearer ${token}`)
      .send({
        cropName: 'Tomato',
        areaAcres: 1,
        expectedYieldQuintals: 20,
        sellingPricePerQuintal: 500,
        seedCost: 8000,
        fertilizerCost: 9000,
        labourCost: 15000,
        irrigationCost: 5000,
        otherCost: 3000,
      });
    expect(lossRes.status).toBe(201);
    expect(lossRes.body.estimatedProfit).toBe(-30000);
    expect(lossRes.body.roiPercent).toBe(-75);

    const market = await request(app)
      .get('/api/market/prices?state=Telangana')
      .set('Authorization', `Bearer ${token}`);
    expect(market.status).toBe(200);
    expect(market.body.isLiveApi).toBe(false);
    expect(market.body.records.length).toBeGreaterThan(0);

    const hist = await request(app)
      .get('/api/history/overview')
      .set('Authorization', `Bearer ${token}`);
    expect(hist.status).toBe(200);
    expect(hist.body.profitCalculations).toHaveLength(2);

    const otherHist = await request(app)
      .get('/api/history/overview')
      .set('Authorization', `Bearer ${otherToken}`);
    expect(otherHist.body.profitCalculations).toHaveLength(0);
  });
});
