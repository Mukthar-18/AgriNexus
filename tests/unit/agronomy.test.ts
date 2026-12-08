import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CROP_PROFILES,
  calculateFertilizerPlan,
  evaluateCropAgainstSoil,
  evaluateSoilLabParameters,
  fetchLocalWeather,
  fetchMarketPrices,
  recommendCrops,
} from '../../server/agronomy.ts';

describe('server/agronomy — soil evaluation, crop matching, fertilizer plan, market & weather', () => {
  const originalGovKey = process.env.DATA_GOV_IN_API_KEY;

  afterEach(() => {
    if (originalGovKey === undefined) {
      delete process.env.DATA_GOV_IN_API_KEY;
    } else {
      process.env.DATA_GOV_IN_API_KEY = originalGovKey;
    }
    vi.restoreAllMocks();
  });

  describe('evaluateSoilLabParameters', () => {
    it('scores balanced ICAR soil accurately and awards top score to high-fertility optimal soil', () => {
      const balanced = evaluateSoilLabParameters({
        ph: 6.7,
        nitrogen_kg_ha: 360,
        phosphorus_kg_ha: 18,
        potassium_kg_ha: 210,
        organic_carbon_pct: 0.72,
        ec_ds_m: 0.55,
      });

      expect(balanced.score).not.toBeNull();
      expect(balanced.score!).toBe(84);
      expect(balanced.parametersEvaluated).toBe(6);
      expect(balanced.missingParameters).toHaveLength(0);
      expect(balanced.deficiencies.some((d) => d.severity === 'Critical')).toBe(false);

      const highFertility = evaluateSoilLabParameters({
        ph: 6.8,
        nitrogen_kg_ha: 580,
        phosphorus_kg_ha: 28,
        potassium_kg_ha: 300,
        organic_carbon_pct: 0.85,
        ec_ds_m: 0.5,
      });
      expect(highFertility.score).toBe(100);
    });

    it('flags strongly acidic, nutrient-depleted, high-salinity soil with critical findings and action plan', () => {
      const result = evaluateSoilLabParameters({
        ph: 4.8,
        nitrogen_kg_ha: 140,
        phosphorus_kg_ha: 5.5,
        potassium_kg_ha: 75,
        organic_carbon_pct: 0.25,
        ec_ds_m: 4.5,
      });

      expect(result.score).not.toBeNull();
      expect(result.score!).toBeLessThan(55);
      expect(result.deficiencies.some((d) => d.rating === 'Acidic')).toBe(true);
      expect(result.deficiencies.some((d) => d.rating === 'Saline')).toBe(true);
      expect(result.deficiencies.filter((d) => d.rating === 'Low').length).toBeGreaterThanOrEqual(3);
      expect(result.improvementPlan.length).toBeGreaterThan(0);
    });

    it('detects alkaline pH (> 8.0) and avoids fabricating a score when zero parameters are given', () => {
      const alkaline = evaluateSoilLabParameters({ ph: 8.8 });
      expect(alkaline.deficiencies.some((d) => d.rating === 'Alkaline')).toBe(true);
      expect(alkaline.parametersEvaluated).toBe(1);
      expect(alkaline.missingParameters.length).toBe(5);

      const empty = evaluateSoilLabParameters({});
      expect(empty.score).toBeNull();
      expect(empty.parametersEvaluated).toBe(0);
      expect(empty.missingParameters.length).toBe(6);
    });
  });

  describe('evaluateCropAgainstSoil & recommendCrops', () => {
    it('ranks crops descending by suitabilityScore and populates mutually exclusive buckets', () => {
      const rec = recommendCrops(
        {
          ph: 6.6,
          nitrogen_kg_ha: 320,
          phosphorus_kg_ha: 16,
          potassium_kg_ha: 190,
          organic_carbon_pct: 0.65,
          ec_ds_m: 0.6,
          soil_texture: 'Black Cotton',
          climate_zone: 'Semi-Arid',
          water_availability: 'Moderate',
        },
        { state: 'Telangana', region: 'Warangal, Telangana', areaAcres: 3 }
      );

      expect(rec.allEvaluations).toHaveLength(CROP_PROFILES.length);
      expect(
        rec.recommended.length + rec.needsImprovement.length + rec.avoid.length
      ).toBe(CROP_PROFILES.length);

      for (let i = 1; i < rec.allEvaluations.length; i++) {
        expect(rec.allEvaluations[i - 1].suitabilityScore).toBeGreaterThanOrEqual(
          rec.allEvaluations[i].suitabilityScore
        );
      }

      // Economics scaled to 3 acres
      const first = rec.allEvaluations[0];
      expect(first.economics?.areaAcres).toBe(3);
      expect(first.economics?.totalCultivationCost).toBeGreaterThan(0);
    });

    it('penalizes paddy when water is low and soil is strongly saline/alkaline', () => {
      const paddy = CROP_PROFILES.find((c) => c.name === 'Paddy (Rice)')!;
      const good = evaluateCropAgainstSoil(paddy, {
        ph: 6.5,
        nitrogen_kg_ha: 340,
        phosphorus_kg_ha: 18,
        potassium_kg_ha: 200,
        organic_carbon_pct: 0.7,
        ec_ds_m: 0.5,
        soil_texture: 'Alluvial',
        climate_zone: 'Tropical Humid',
        water_availability: 'High',
      });
      const poor = evaluateCropAgainstSoil(paddy, {
        ph: 9.1,
        nitrogen_kg_ha: 110,
        phosphorus_kg_ha: 4,
        potassium_kg_ha: 60,
        organic_carbon_pct: 0.2,
        ec_ds_m: 5.5,
        soil_texture: 'Sandy',
        climate_zone: 'Arid',
        water_availability: 'Low',
      });

      expect(good.suitabilityScore).toBeGreaterThan(poor.suitabilityScore);
      expect(poor.limitingFactors.length).toBeGreaterThan(0);
      expect(poor.bucket).toBe('avoid');
    });
  });

  describe('calculateFertilizerPlan', () => {
    it('applies ICAR STCR +25% boost on low NPK and -25% reduction on high NPK', () => {
      const low = calculateFertilizerPlan('Paddy (Rice)', 2, {
        ph: 6.5,
        nitrogen_kg_ha: 180,
        phosphorus_kg_ha: 6,
        potassium_kg_ha: 80,
      });
      const high = calculateFertilizerPlan('Paddy (Rice)', 2, {
        ph: 6.5,
        nitrogen_kg_ha: 650,
        phosphorus_kg_ha: 38,
        potassium_kg_ha: 340,
      });

      expect(low.hasLabNPK).toBe(true);
      expect(low.areaAcres).toBe(2);
      expect(low.adjustmentsApplied.some((a) => a.includes('+25%'))).toBe(true);
      expect(high.adjustmentsApplied.some((a) => a.includes('-25%'))).toBe(true);

      const lowTotal = low.products.reduce((s, p) => s + (p.totalQuantityKg || 0), 0);
      const highTotal = high.products.reduce((s, p) => s + (p.totalQuantityKg || 0), 0);
      expect(lowTotal).toBeGreaterThan(highTotal);
    });

    it('scales total fertilizer quantities linearly with farm acreage and recommends lime for acidic soil', () => {
      const oneAcre = calculateFertilizerPlan('Wheat', 1, {
        ph: 5.1,
        nitrogen_kg_ha: 300,
        phosphorus_kg_ha: 15,
        potassium_kg_ha: 160,
      });
      const fourAcres = calculateFertilizerPlan('Wheat', 4, {
        ph: 5.1,
        nitrogen_kg_ha: 300,
        phosphorus_kg_ha: 15,
        potassium_kg_ha: 160,
      });

      expect(oneAcre.amendmentRecommendations.join(' ').toLowerCase()).toContain('lime');
      for (let i = 0; i < oneAcre.products.length; i++) {
        const p1 = oneAcre.products[i].totalQuantityKg || 0;
        const p4 = fourAcres.products[i].totalQuantityKg || 0;
        if (p1 > 0) {
          expect(Math.abs(p4 - p1 * 4)).toBeLessThanOrEqual(3);
        }
      }
    });

    it('handles missing NPK and clamps non-positive areaAcres safely', () => {
      const plan = calculateFertilizerPlan('Unknown Crop Name', -5, {});
      expect(plan.hasLabNPK).toBe(false);
      expect(plan.areaAcres).toBe(0.1);
      expect(plan.organicRecommendations.length).toBeGreaterThan(0);
    });
  });

  describe('fetchMarketPrices', () => {
    it('returns clearly labelled demonstration reference prices when DATA_GOV_IN_API_KEY is unset', async () => {
      delete process.env.DATA_GOV_IN_API_KEY;
      const all = await fetchMarketPrices();
      expect(all.isLiveApi).toBe(false);
      expect(all.records.length).toBeGreaterThan(0);
      expect(all.records.every((r) => r.isDemoData)).toBe(true);
      expect(all.notice.toLowerCase()).toContain('demonstration');

      const telangana = await fetchMarketPrices('Telangana');
      expect(telangana.records.every((r) => r.state === 'Telangana')).toBe(true);
    });

    it('parses live AGMARKNET records when DATA_GOV_IN_API_KEY is configured', async () => {
      process.env.DATA_GOV_IN_API_KEY = 'test-agmarknet-key';
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            records: [
              {
                commodity: 'Paddy',
                variety: 'BPT 5204',
                market: 'Warangal APMC',
                state: 'Telangana',
                min_price: '2200',
                max_price: '2500',
                modal_price: '2380',
                arrival_date: '07/12/2026',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

      const res = await fetchMarketPrices('Telangana', 'Paddy (Rice)');
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(res.isLiveApi).toBe(true);
      expect(res.records).toHaveLength(1);
      expect(res.records[0].modalPrice).toBe(2380);
      expect(res.records[0].isDemoData).toBe(false);
    });

    it('falls back cleanly to demonstration prices when upstream AGMARKNET request fails', async () => {
      process.env.DATA_GOV_IN_API_KEY = 'test-agmarknet-key';
      vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Network timeout'));

      const res = await fetchMarketPrices('All', 'All');
      expect(res.isLiveApi).toBe(false);
      expect(res.records.length).toBeGreaterThan(0);
    });
  });

  describe('fetchLocalWeather', () => {
    it('returns live Open-Meteo current & daily data on 200 OK', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            current: {
              temperature_2m: 29.4,
              relative_humidity_2m: 64,
              precipitation: 0.2,
              wind_speed_10m: 9.5,
              time: '2026-12-07T10:00',
            },
            daily: {
              time: ['2026-12-07', '2026-12-08', '2026-12-09'],
              precipitation_sum: [0.5, 4.0, 0],
              temperature_2m_max: [31, 30, 32],
              temperature_2m_min: [19, 18, 20],
            },
          }),
          { status: 200 }
        )
      );

      const weather = await fetchLocalWeather(17.9689, 79.5941);
      expect(weather.available).toBe(true);
      expect(weather.current?.temperature_2m).toBe(29.4);
    });

    it('returns available: false gracefully on upstream failure', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('Bad Gateway', { status: 502 }));
      const weather = await fetchLocalWeather(17.9689, 79.5941);
      expect(weather.available).toBe(false);
      expect(weather.current).toBeNull();
    });
  });
});
