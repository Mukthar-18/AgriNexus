import { afterEach, describe, expect, it, vi } from 'vitest';
import { CROP_PROFILES } from '../../server/agronomy.ts';
import {
  computeCropEconomics,
  findStateAgroProfile,
  isCropRegionalSpecialty,
  resolveFarmLocationByCoordinates,
  resolveFarmLocationByQuery,
} from '../../server/locationEconomics.ts';

describe('server/locationEconomics — agro profiles, profit math & reverse geocoding', () => {
  const originalMapsKey = process.env.VITE_GOOGLE_MAPS_API_KEY;

  afterEach(() => {
    if (originalMapsKey === undefined) {
      delete process.env.VITE_GOOGLE_MAPS_API_KEY;
    } else {
      process.env.VITE_GOOGLE_MAPS_API_KEY = originalMapsKey;
    }
    vi.restoreAllMocks();
  });

  it('finds state agro-climatic profiles and checks regional crop specialties', () => {
    const tg = findStateAgroProfile('Warangal, Telangana');
    expect(tg).not.toBeNull();
    expect(tg!.climateZone.length).toBeGreaterThan(0);
    expect(findStateAgroProfile('Atlantis')).toBeNull();

    const paddy = tg!.topCrops[0];
    expect(isCropRegionalSpecialty(paddy, 'Telangana')).toBe(true);
    expect(isCropRegionalSpecialty('Nonexistent Crop', 'Telangana')).toBe(false);
  });

  it('computes accurate scaled profit/loss economics and historical price trend', () => {
    const maize = CROP_PROFILES.find((c) => c.name === 'Maize (Corn)')!;
    const highSuit = computeCropEconomics(maize, 90, { areaAcres: 3, state: 'Telangana' });
    const lowSuit = computeCropEconomics(maize, 30, { areaAcres: 3, state: 'Telangana' });

    expect(highSuit.areaAcres).toBe(3);
    expect(highSuit.historicalPrices).toHaveLength(6);
    expect(highSuit.totalCultivationCost).toBe(highSuit.cultivationCostPerAcre * 3);
    expect(highSuit.totalExpectedRevenue).toBeGreaterThan(lowSuit.totalExpectedRevenue);
    expect(highSuit.estimatedProfitPerAcre).toBeGreaterThan(lowSuit.estimatedProfitPerAcre);
    expect(highSuit.totalEstimatedProfit).toBe(
      highSuit.totalExpectedRevenue - highSuit.totalCultivationCost
    );
    expect(lowSuit.profitabilityStatus).toMatch(/Marginal|Potential Loss/);
  });

  it('parses Indian Revenue Division level_2 / district level_3 via Google Maps Geocoding API', async () => {
    process.env.VITE_GOOGLE_MAPS_API_KEY = 'fake-maps-key-for-unit-test';
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('maps.googleapis.com/maps/api/geocode/json')) {
        return new Response(
          JSON.stringify({
            status: 'OK',
            results: [
              {
                types: ['locality', 'political'],
                formatted_address: 'Nashik, Maharashtra 422001, India',
                address_components: [
                  { long_name: 'Nashik', types: ['locality', 'political'] },
                  { long_name: 'Nashik', types: ['administrative_area_level_3', 'political'] },
                  { long_name: 'Nashik Division', types: ['administrative_area_level_2', 'political'] },
                  { long_name: 'Maharashtra', types: ['administrative_area_level_1', 'political'] },
                  { long_name: 'India', types: ['country', 'political'] },
                  { long_name: '422001', types: ['postal_code'] },
                ],
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes('api.open-meteo.com')) {
        return new Response(
          JSON.stringify({
            current: {
              temperature_2m: 27,
              relative_humidity_2m: 55,
              precipitation: 0,
              wind_speed_10m: 8,
            },
            daily: { precipitation_sum: [0, 0, 1.2] },
          }),
          { status: 200 }
        );
      }
      return new Response('Not Found', { status: 404 });
    });

    const loc = await resolveFarmLocationByCoordinates(19.9975, 73.7898, {
      accuracyMeters: 22,
      detectionMethod: 'gps',
    });

    expect(loc.cityOrVillage).toBe('Nashik');
    expect(loc.district).toBe('Nashik');
    expect(loc.district).not.toContain('Division');
    expect(loc.state).toBe('Maharashtra');
    expect(loc.detectionMethod).toBe('gps');
    expect(loc.accuracyMeters).toBe(22);
    expect(loc.precisionTier).toBe('high_gps');
  });

  it('throws when reverse geocoders cannot resolve coordinates (never guesses a default city)', async () => {
    delete process.env.VITE_GOOGLE_MAPS_API_KEY;
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('Service Unavailable', { status: 503 }));

    await expect(
      resolveFarmLocationByCoordinates(16.5, 80.6, { accuracyMeters: 40, detectionMethod: 'gps' })
    ).rejects.toThrow();
  });

  it('resolves curated manual location queries without inventing fake coordinates for unknown places', async () => {
    delete process.env.VITE_GOOGLE_MAPS_API_KEY;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('api.open-meteo.com')) {
        return new Response(JSON.stringify({}), { status: 503 });
      }
      return new Response(JSON.stringify([]), { status: 200 });
    });

    const known = await resolveFarmLocationByQuery('Warangal');
    expect(known.location).not.toBeNull();
    expect(known.location!.state).toBe('Telangana');
    expect(known.location!.detectionMethod).toBe('manual_search');

    const unknown = await resolveFarmLocationByQuery('Xyzqwertynonexistentvillage999');
    expect(unknown.location).toBeNull();
  });
});
