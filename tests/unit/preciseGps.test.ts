// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_VERIFIED_GPS_ACCURACY_METERS,
  acquirePreciseGpsPosition,
  buildGpsErrorAlert,
  formatAccuracyMeters,
  isLocationVerified,
  mapGeolocationError,
} from '../../src/lib/preciseGps';
import type { ResolvedLocationProfile } from '../../src/types';

function makeLocation(overrides: Partial<ResolvedLocationProfile> = {}): ResolvedLocationProfile {
  return {
    locationLabel: 'Warangal, Telangana',
    cityOrVillage: 'Warangal',
    district: 'Warangal',
    state: 'Telangana',
    country: 'India',
    lat: 17.9689,
    lng: 79.5941,
    accuracyMeters: 28,
    inferredClimateZone: 'Semi-Arid',
    inferredSoilTexture: 'Red Loam',
    inferredWaterAvailability: 'Moderate',
    agroClimaticZone: 'Central Telangana',
    regionalTopCrops: ['Cotton', 'Paddy (Rice)'],
    detectionMethod: 'gps',
    ...overrides,
  };
}

function makePosition(lat: number, lng: number, accuracy: number, timestamp = Date.now()): GeolocationPosition {
  return {
    coords: {
      latitude: lat,
      longitude: lng,
      accuracy,
      altitude: null,
      altitudeAccuracy: null,
      heading: null,
      speed: null,
      toJSON: () => ({}),
    },
    timestamp,
    toJSON: () => ({}),
  };
}

describe('src/lib/preciseGps — strict real-time GPS verification & acquisition', () => {
  const originalGeo = navigator.geolocation;

  afterEach(() => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: originalGeo,
    });
    vi.restoreAllMocks();
  });

  it('verifies accurate GPS, manual_search, and map_pin while rejecting coarse, missing accuracy, and null-island', () => {
    expect(MAX_VERIFIED_GPS_ACCURACY_METERS).toBe(1000);
    expect(isLocationVerified(makeLocation({ accuracyMeters: 45, detectionMethod: 'gps' }))).toBe(true);
    expect(isLocationVerified(makeLocation({ accuracyMeters: 1000, detectionMethod: 'gps' }))).toBe(true);
    expect(isLocationVerified(makeLocation({ accuracyMeters: 1001, detectionMethod: 'gps' }))).toBe(false);
    expect(isLocationVerified(makeLocation({ accuracyMeters: null, detectionMethod: 'gps' }))).toBe(false);
    expect(isLocationVerified(makeLocation({ lat: 0, lng: 0 }))).toBe(false);
    expect(isLocationVerified(makeLocation({ detectionMethod: 'manual_search', accuracyMeters: null }))).toBe(true);
    expect(isLocationVerified(makeLocation({ detectionMethod: 'map_pin', accuracyMeters: null }))).toBe(true);
    expect(
      isLocationVerified(
        makeLocation({ detectionMethod: 'preset' as ResolvedLocationProfile['detectionMethod'] })
      )
    ).toBe(false);
  });

  it('formats accuracy meters cleanly and maps geolocation errors', () => {
    expect(formatAccuracyMeters(25)).toBe('±25 m');
    expect(formatAccuracyMeters(1500)).toBe('±1.5 km');
    expect(formatAccuracyMeters(null)).toBe('Unknown accuracy');

    const denied = mapGeolocationError({ code: 1, message: 'User denied' } as GeolocationPositionError);
    expect(denied.code).toBe('permission_denied');

    const policy = mapGeolocationError({
      code: 1,
      message: 'Geolocation has been disabled in this document by permissions policy.',
    } as GeolocationPositionError);
    expect(policy.code).toBe('permissions_policy_blocked');

    const timeout = mapGeolocationError({ code: 3, message: 'Timeout' } as GeolocationPositionError);
    expect(timeout.code).toBe('timeout');

    const coarseAlert = buildGpsErrorAlert(null, { coarseAccuracyMeters: 4200 });
    expect(coarseAlert.code).toBe('coarse_location');
  });

  it('locks fast in Stage 1 watchPosition with strict enableHighAccuracy: true & maximumAge: 0', async () => {
    const clearWatch = vi.fn();
    const watchPosition = vi.fn((success: PositionCallback, _err, opts) => {
      expect(opts?.enableHighAccuracy).toBe(true);
      expect(opts?.maximumAge).toBe(0);
      queueMicrotask(() => success(makePosition(19.9975, 73.7898, 18)));
      return 101;
    });

    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: vi.fn(),
        watchPosition,
        clearWatch,
      },
    });

    const fix = await acquirePreciseGpsPosition({ tightRefineWindowMs: 20 });
    expect(fix.lat).toBeCloseTo(19.9975, 4);
    expect(fix.lng).toBeCloseTo(73.7898, 4);
    expect(fix.accuracyMeters).toBe(18);
    expect(watchPosition).toHaveBeenCalledTimes(1);
    expect(clearWatch).toHaveBeenCalledWith(101);
  });

  it('automatically retries via high-accuracy getCurrentPosition when Stage 1 watchPosition times out', async () => {
    const watchPosition = vi.fn((_s, error: PositionErrorCallback) => {
      queueMicrotask(() => error({ code: 3, message: 'Timeout' } as GeolocationPositionError));
      return 102;
    });
    const getCurrentPosition = vi.fn((success: PositionCallback, _err, opts) => {
      expect(opts?.enableHighAccuracy).toBe(true);
      expect(opts?.maximumAge).toBe(0);
      queueMicrotask(() => success(makePosition(17.9689, 79.5941, 35)));
    });

    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition, watchPosition, clearWatch: vi.fn() },
    });

    const fix = await acquirePreciseGpsPosition({ retryDelayMs: 5 });
    expect(fix.lat).toBeCloseTo(17.9689, 4);
    expect(fix.accuracyMeters).toBe(35);
    expect(fix.attemptsMade).toBe(2);
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
  });

  it('fails fast on PERMISSION_DENIED without retrying getCurrentPosition', async () => {
    const watchPosition = vi.fn((_s, error: PositionErrorCallback) => {
      queueMicrotask(() => error({ code: 1, message: 'User denied Geolocation' } as GeolocationPositionError));
      return 103;
    });
    const getCurrentPosition = vi.fn();

    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition, watchPosition, clearWatch: vi.fn() },
    });

    await expect(acquirePreciseGpsPosition({ retryDelayMs: 5 })).rejects.toMatchObject({
      code: 'permission_denied',
    });
    expect(watchPosition).toHaveBeenCalledTimes(1);
    expect(getCurrentPosition).not.toHaveBeenCalled();
  });

  it('accepts Android Chrome monotonic boot-time timestamps and discards stale (>45s) epoch fixes', async () => {
    const watchPosition = vi.fn((success: PositionCallback) => {
      queueMicrotask(() => {
        // First reading: stale 2-minute-old epoch timestamp -> must be discarded
        success(makePosition(11.1111, 77.7777, 10, Date.now() - 120_000));
        // Second reading: valid Android monotonic boot-time ms (< 1e12) -> accepted
        success(makePosition(14.4426, 79.9865, 24, 8_420_000));
      });
      return 104;
    });

    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: vi.fn(), watchPosition, clearWatch: vi.fn() },
    });

    const fix = await acquirePreciseGpsPosition({ tightRefineWindowMs: 20 });
    expect(fix.lat).toBeCloseTo(14.4426, 4);
    expect(fix.accuracyMeters).toBe(24);
  });

  it('supports immediate cancellation via AbortController', async () => {
    const controller = new AbortController();
    controller.abort();

    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: vi.fn(),
        watchPosition: vi.fn(),
        clearWatch: vi.fn(),
      },
    });

    await expect(acquirePreciseGpsPosition({ signal: controller.signal })).rejects.toMatchObject({
      code: 'aborted',
    });
  });
});
