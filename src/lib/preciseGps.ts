import { apiRequest } from './api';
import type { LocationSuggestion, ResolvedLocationProfile } from '../types';

export type GpsPermissionState = 'granted' | 'prompt' | 'denied' | 'unknown';

export type GpsErrorCode =
  | 'unsupported'
  | 'insecure_context'
  | 'permissions_policy_blocked'
  | 'permission_denied'
  | 'position_unavailable'
  | 'timeout'
  | 'coarse_location'
  | 'reverse_geocode_failed'
  | 'aborted'
  | 'unknown';

/**
 * Maximum acceptable accuracy radius (in meters) for a browser GPS fix
 * to be accepted as a verified village/city coordinate:
 * - <= 100 m: high-accuracy GNSS satellite lock (Android/iOS outdoor & window)
 * - 101 m – 1,000 m: indoor high-accuracy fused GPS / desktop Wi-Fi triangulation
 * - > 1,000 m: rejected (blocks Android 12+ "Approximate Location" ~2–3 km, cell towers,
 *   and desktop ISP/IP estimates so a wrong nearby village or city is never shown).
 */
export const MAX_VERIFIED_GPS_ACCURACY_METERS = 1000;

export interface PreciseGpsFix {
  lat: number;
  lng: number;
  accuracyMeters: number;
  altitudeMeters: number | null;
  timestamp: number;
  capturedAt: string;
  samplesCollected: number;
  attemptsMade: number;
  providerMode: 'high_accuracy_stream' | 'high_accuracy_retry_1' | 'high_accuracy_retry_2';
  isHighPrecision: boolean;
  isCoarseNetworkFix: boolean;
  isFreshSample: boolean;
}

export interface GpsAcquisitionError {
  code: GpsErrorCode;
  message: string;
  guidance: string;
  attemptsMade?: number;
  rawErrorMessage?: string;
}

export interface GpsUiAlert {
  code: GpsErrorCode;
  title: string;
  message: string;
  steps?: string[];
  technicalDetails?: string;
}

function isValidCoordinatePair(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  // Reject uninitialized null-island (0, 0) hardware readings
  if (Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001) return false;
  return true;
}

/**
 * Determines whether a location profile represents an active, verified location:
 * - GPS: requires valid coordinates AND verified numeric accuracy <= 1,000 m.
 * - Manual search / map pin: explicitly chosen by the user.
 * Never accepts coarse network/approximate fixes (> 1,000 m) or legacy presets.
 */
export function isLocationVerified(
  loc: ResolvedLocationProfile | null | undefined
): loc is ResolvedLocationProfile {
  if (!loc) return false;
  if (!isValidCoordinatePair(loc.lat, loc.lng)) return false;
  if (loc.isCoarseNetworkFix) return false;
  if (loc.detectionMethod === 'gps') {
    return (
      typeof loc.accuracyMeters === 'number' &&
      Number.isFinite(loc.accuracyMeters) &&
      loc.accuracyMeters > 0 &&
      loc.accuracyMeters <= MAX_VERIFIED_GPS_ACCURACY_METERS
    );
  }
  return loc.detectionMethod === 'manual_search' || loc.detectionMethod === 'map_pin';
}

export async function checkGeolocationPermission(): Promise<GpsPermissionState> {
  if (typeof navigator === 'undefined' || !('permissions' in navigator)) {
    return 'unknown';
  }
  try {
    const status = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
    if (status.state === 'granted' || status.state === 'prompt' || status.state === 'denied') {
      return status.state;
    }
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

export function subscribeGeolocationPermission(
  onChange: (state: GpsPermissionState) => void
): () => void {
  if (typeof navigator === 'undefined' || !('permissions' in navigator)) {
    onChange('unknown');
    return () => {};
  }
  let cancelled = false;
  let permStatus: PermissionStatus | null = null;
  const handleChange = () => {
    if (cancelled || !permStatus) return;
    if (
      permStatus.state === 'granted' ||
      permStatus.state === 'prompt' ||
      permStatus.state === 'denied'
    ) {
      onChange(permStatus.state);
    } else {
      onChange('unknown');
    }
  };
  navigator.permissions
    .query({ name: 'geolocation' as PermissionName })
    .then((status) => {
      if (cancelled) return;
      permStatus = status;
      handleChange();
      status.addEventListener?.('change', handleChange);
    })
    .catch(() => {
      if (!cancelled) onChange('unknown');
    });

  return () => {
    cancelled = true;
    permStatus?.removeEventListener?.('change', handleChange);
  };
}

export function formatAccuracyMeters(meters: number | null | undefined): string {
  if (meters == null || !Number.isFinite(meters) || meters <= 0) return 'Unknown accuracy';
  const rounded = Math.round(meters);
  if (rounded >= 1000) {
    return `±${(rounded / 1000).toFixed(1)} km`;
  }
  return `±${rounded.toLocaleString('en-IN')} m`;
}

function isPermissionsPolicyError(err: GeolocationPositionError | null): boolean {
  const msg = (err?.message || '').toLowerCase();
  return (
    msg.includes('permissions policy') ||
    msg.includes('feature policy') ||
    msg.includes('disabled in this document')
  );
}

export function mapGeolocationError(
  err: GeolocationPositionError | null,
  attemptsMade = 1
): GpsAcquisitionError {
  if (!err) {
    return {
      code: 'unknown',
      message: 'GPS is unavailable right now.',
      guidance: 'Tap Retry GPS or select your location manually.',
      attemptsMade,
    };
  }
  if (isPermissionsPolicyError(err)) {
    return {
      code: 'permissions_policy_blocked',
      message: 'GPS is blocked inside this embedded preview.',
      guidance: 'Open the app directly in a full browser tab, or pick your location manually.',
      attemptsMade,
      rawErrorMessage: err.message,
    };
  }
  switch (err.code) {
    case 1: // PERMISSION_DENIED
      return {
        code: 'permission_denied',
        message: 'Location permission was denied.',
        guidance: 'Allow Precise Location in browser settings and retry, or enter your location manually.',
        attemptsMade,
        rawErrorMessage: err.message,
      };
    case 2: // POSITION_UNAVAILABLE
      return {
        code: 'position_unavailable',
        message: 'GPS signal is currently unavailable on this device.',
        guidance: 'Turn on Device Location (High Accuracy) and retry, or select your location manually.',
        attemptsMade,
        rawErrorMessage: err.message,
      };
    case 3: // TIMEOUT
      return {
        code: 'timeout',
        message: 'GPS timed out before getting a fresh high-accuracy fix.',
        guidance: 'Move near a window or outdoors and retry, or pick your location manually.',
        attemptsMade,
        rawErrorMessage: err.message,
      };
    default:
      return {
        code: 'unknown',
        message: 'Could not read fresh GPS coordinates from this device.',
        guidance: 'Tap Retry GPS or select your location manually.',
        attemptsMade,
        rawErrorMessage: err.message,
      };
  }
}

/**
 * Produces a simple, clear, actionable alert for every GPS failure mode
 * without ever faking or guessing a location.
 */
export function buildGpsErrorAlert(
  err: Partial<GpsAcquisitionError> | null,
  options?: { coarseAccuracyMeters?: number; lat?: number; lng?: number }
): GpsUiAlert {
  if (
    options?.coarseAccuracyMeters != null &&
    options.coarseAccuracyMeters > MAX_VERIFIED_GPS_ACCURACY_METERS
  ) {
    const radiusText = formatAccuracyMeters(options.coarseAccuracyMeters);
    return {
      code: 'coarse_location',
      title: 'Precise GPS signal not available',
      message:
        'Your device only returned an approximate network location, so no village or city was guessed. Enable Precise Location and retry, or select your location manually on the map.',
      steps: [
        'Android Chrome: tap the address-bar site icon → Permissions → Location → Allow with Precise Location ON, then retry outdoors or near a window.',
        'Desktop browsers without GPS/Wi-Fi accuracy: type your village or city above, or click your field directly on the map.',
      ],
      technicalDetails: `Approximate network fix rejected (accuracy ${radiusText}; high-accuracy threshold is <= ${formatAccuracyMeters(MAX_VERIFIED_GPS_ACCURACY_METERS)}).`,
    };
  }

  const code = err?.code || 'unknown';
  const attemptsSuffix =
    err?.attemptsMade && err.attemptsMade > 1 ? ` after ${err.attemptsMade} automatic attempts` : '';
  const rawSuffix = err?.rawErrorMessage ? ` Browser message: ${err.rawErrorMessage}` : '';

  switch (code) {
    case 'permissions_policy_blocked':
      return {
        code,
        title: 'GPS blocked in embedded preview',
        message:
          'This embedded frame blocks browser GPS access. Open the app directly in a full browser tab to use live GPS, or choose your location manually below.',
        technicalDetails: `Error code: permissions_policy_blocked.${rawSuffix}`,
      };

    case 'permission_denied':
      return {
        code,
        title: 'Location permission denied',
        message:
          'Allow Location access with Precise Location turned ON in your browser settings, then tap Retry GPS — or select your village manually.',
        steps: [
          'Android Chrome: tap the lock/tune icon in the address bar → Permissions → Location → Allow (Precise ON).',
          'Desktop Chrome/Edge: click the address-bar site icon → Site settings → Location → Allow.',
        ],
        technicalDetails: `Error code: permission_denied.${rawSuffix}`,
      };

    case 'position_unavailable':
      return {
        code,
        title: 'GPS unavailable right now',
        message: `Your device could not lock onto a high-accuracy GPS signal${attemptsSuffix}. Turn on Device Location and retry, or pick your location manually on the map.`,
        technicalDetails: `Error code: position_unavailable${attemptsSuffix}.${rawSuffix}`,
      };

    case 'timeout':
      return {
        code,
        title: 'GPS timed out',
        message: `Could not get fresh high-accuracy GPS coordinates in time${attemptsSuffix}. Move near a window or outdoors and tap Retry GPS, or pick your location manually.`,
        technicalDetails: `Error code: timeout${attemptsSuffix}.${rawSuffix}`,
      };

    case 'insecure_context':
      return {
        code,
        title: 'HTTPS required for GPS',
        message:
          'Browsers only allow live GPS on secure HTTPS pages. Open the HTTPS link or enter your location manually.',
        technicalDetails: 'Error code: insecure_context (window.isSecureContext === false).',
      };

    case 'unsupported':
      return {
        code,
        title: 'GPS not supported in this browser',
        message:
          'This browser does not support GPS detection. Enter your village or city above, or tap your location on the map.',
        technicalDetails: 'Error code: unsupported (navigator.geolocation unavailable).',
      };

    case 'reverse_geocode_failed':
      return {
        code,
        title: 'Could not identify village name',
        message:
          'Your GPS coordinates were received, but the village or district name could not be confirmed. Tap Retry GPS or select your location manually.',
        technicalDetails: [
          options?.lat != null && options?.lng != null
            ? `Coordinates: ${options.lat.toFixed(6)}, ${options.lng.toFixed(6)}.`
            : '',
          err?.message || '',
        ]
          .filter(Boolean)
          .join(' '),
      };

    default:
      return {
        code: 'unknown',
        title: 'Unable to detect exact GPS location',
        message:
          err?.message ||
          'GPS is unavailable right now. Tap Retry GPS or select your village or city manually on the map.',
        technicalDetails:
          [err?.message, err?.guidance, rawSuffix].filter(Boolean).join(' ') || undefined,
      };
  }
}

/**
 * Checks whether a GeolocationPosition timestamp is genuinely stale (> 45s older than request start).
 * Safely ignores monotonic device boot-time timestamps (> 1 day difference from Unix epoch)
 * reported by some Android WebViews and OEM browsers.
 */
function isGenuinelyStaleTimestamp(
  posTimestamp: number | undefined,
  requestStartedAt: number
): boolean {
  if (!posTimestamp || !Number.isFinite(posTimestamp)) return false;
  if (Math.abs(requestStartedAt - posTimestamp) > 86_400_000) return false;
  return requestStartedAt - posTimestamp > 45_000;
}

function buildFixFromPosition(
  pos: GeolocationPosition,
  meta: {
    samplesCollected: number;
    attemptsMade: number;
    providerMode: PreciseGpsFix['providerMode'];
    isFreshSample: boolean;
  }
): PreciseGpsFix {
  const acc = Math.max(
    1,
    Math.round(
      Number.isFinite(pos.coords.accuracy) && pos.coords.accuracy > 0
        ? pos.coords.accuracy
        : 99999
    )
  );
  const ts =
    pos.timestamp && Math.abs(Date.now() - pos.timestamp) < 86_400_000
      ? pos.timestamp
      : Date.now();
  return {
    lat: pos.coords.latitude,
    lng: pos.coords.longitude,
    accuracyMeters: acc,
    altitudeMeters: pos.coords.altitude,
    timestamp: ts,
    capturedAt: new Date(ts).toISOString(),
    samplesCollected: meta.samplesCollected,
    attemptsMade: meta.attemptsMade,
    providerMode: meta.providerMode,
    isHighPrecision: acc > 0 && acc <= 100,
    isCoarseNetworkFix: acc > MAX_VERIFIED_GPS_ACCURACY_METERS,
    isFreshSample: meta.isFreshSample,
  };
}

/**
 * Stage 1: Fresh high-accuracy watchPosition stream (enableHighAccuracy: true, maximumAge: 0).
 * Discards stale cached readings (>45s old) and null-island (0,0) samples so an outdated city is never returned.
 * Resolves immediately once satellite accuracy <= targetAccuracyMeters (60 m) for fast detection.
 */
function runHighAccuracyWatchStage(options: {
  targetAccuracyMeters: number;
  tightRefineWindowMs: number;
  moderateRefineWindowMs: number;
  coarseWarmupWindowMs: number;
  stageTimeoutMs: number;
  signal?: AbortSignal;
  onStatus?: (message: string, bestAccuracyMeters?: number) => void;
}): Promise<PreciseGpsFix> {
  const {
    targetAccuracyMeters,
    tightRefineWindowMs,
    moderateRefineWindowMs,
    coarseWarmupWindowMs,
    stageTimeoutMs,
    signal,
    onStatus,
  } = options;

  return new Promise((resolve, reject) => {
    const requestStartedAt = Date.now();
    let bestFreshPos: GeolocationPosition | null = null;
    let samples = 0;
    let settled = false;
    let watchId: number | null = null;
    let refineTimer: ReturnType<typeof setTimeout> | null = null;
    let currentRefineWindow = 0;
    let stageTimer: ReturnType<typeof setTimeout> | null = null;
    let transientUnavailableCount = 0;

    const cleanup = () => {
      if (watchId !== null) {
        try {
          navigator.geolocation.clearWatch(watchId);
        } catch {
          // Ignore
        }
        watchId = null;
      }
      if (refineTimer !== null) {
        clearTimeout(refineTimer);
        refineTimer = null;
      }
      if (stageTimer !== null) {
        clearTimeout(stageTimer);
        stageTimer = null;
      }
      if (signal) {
        signal.removeEventListener('abort', handleAbort);
      }
    };

    const handleAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject({
        code: 'aborted',
        message: 'GPS request was cancelled.',
        guidance: '',
        attemptsMade: 1,
      } satisfies GpsAcquisitionError);
    };

    if (signal?.aborted) {
      handleAbort();
      return;
    }
    if (signal) {
      signal.addEventListener('abort', handleAbort, { once: true });
    }

    const finishWithBest = () => {
      if (settled) return;
      settled = true;
      cleanup();

      if (!bestFreshPos) {
        reject(
          mapGeolocationError(
            { code: 3, message: 'No fresh high-accuracy GPS sample received.' } as GeolocationPositionError,
            1
          )
        );
        return;
      }
      resolve(
        buildFixFromPosition(bestFreshPos, {
          samplesCollected: samples,
          attemptsMade: 1,
          providerMode: 'high_accuracy_stream',
          isFreshSample: true,
        })
      );
    };

    const scheduleRefine = (waitMs: number) => {
      if (refineTimer !== null && currentRefineWindow <= waitMs) return;
      if (refineTimer !== null) {
        clearTimeout(refineTimer);
      }
      currentRefineWindow = waitMs;
      refineTimer = setTimeout(() => {
        finishWithBest();
      }, waitMs);
    };

    // Keep extra headroom over native geoOptions.timeout so users reading the
    // browser permission dialog are not prematurely timed out before tapping Allow.
    stageTimer = setTimeout(() => {
      if (bestFreshPos) {
        finishWithBest();
      } else if (!settled) {
        settled = true;
        cleanup();
        reject(
          mapGeolocationError(
            { code: 3, message: 'High-accuracy GPS watch timed out.' } as GeolocationPositionError,
            1
          )
        );
      }
    }, stageTimeoutMs + 15000);

    const handleSample = (pos: GeolocationPosition) => {
      if (settled) return;
      samples += 1;

      if (!isValidCoordinatePair(pos.coords.latitude, pos.coords.longitude)) {
        return;
      }

      // Strictly discard stale cached positions so an old traveled location is never used
      if (isGenuinelyStaleTimestamp(pos.timestamp, requestStartedAt)) {
        onStatus?.('Waiting for fresh GPS fix...');
        return;
      }

      const acc =
        Number.isFinite(pos.coords.accuracy) && pos.coords.accuracy > 0
          ? pos.coords.accuracy
          : 99999;

      if (
        !bestFreshPos ||
        acc < (bestFreshPos.coords.accuracy || Infinity) ||
        (acc === bestFreshPos.coords.accuracy && pos.timestamp > bestFreshPos.timestamp)
      ) {
        bestFreshPos = pos;
      }

      const bestAcc = Math.round(bestFreshPos.coords.accuracy || acc);

      if (bestAcc <= targetAccuracyMeters) {
        onStatus?.(`GPS locked (${formatAccuracyMeters(bestAcc)})`, bestAcc);
        finishWithBest();
        return;
      }

      if (bestAcc <= 250) {
        onStatus?.(`Refining GPS (${formatAccuracyMeters(bestAcc)})...`, bestAcc);
        scheduleRefine(tightRefineWindowMs);
      } else if (bestAcc <= MAX_VERIFIED_GPS_ACCURACY_METERS) {
        onStatus?.(`Refining GPS (${formatAccuracyMeters(bestAcc)})...`, bestAcc);
        scheduleRefine(moderateRefineWindowMs);
      } else {
        onStatus?.('Waiting for precise GPS lock...', bestAcc);
        scheduleRefine(coarseWarmupWindowMs);
      }
    };

    const handleError = (err: GeolocationPositionError) => {
      if (settled) return;
      // Permission denial or iframe permissions policy is terminal — fail fast immediately
      if (err.code === 1 || isPermissionsPolicyError(err)) {
        settled = true;
        cleanup();
        reject(mapGeolocationError(err, 1));
        return;
      }
      if (bestFreshPos) {
        finishWithBest();
        return;
      }
      // Tolerate first brief POSITION_UNAVAILABLE during cold GNSS sensor start on Android
      if (err.code === 2 && transientUnavailableCount === 0 && Date.now() - requestStartedAt < 2000) {
        transientUnavailableCount += 1;
        return;
      }
      settled = true;
      cleanup();
      reject(mapGeolocationError(err, 1));
    };

    const geoOptions: PositionOptions = {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: stageTimeoutMs,
    };

    try {
      watchId = navigator.geolocation.watchPosition(handleSample, handleError, geoOptions);
    } catch {
      navigator.geolocation.getCurrentPosition(handleSample, handleError, geoOptions);
    }
  });
}

/**
 * Single fresh high-accuracy one-shot retry (ALWAYS enableHighAccuracy: true, maximumAge: 0).
 * Never downgrades to approximate network/cell mode (enableHighAccuracy: false).
 */
function runHighAccuracyOneShotStage(options: {
  timeoutMs: number;
  attemptNumber: number;
  providerMode: 'high_accuracy_retry_1' | 'high_accuracy_retry_2';
  signal?: AbortSignal;
}): Promise<PreciseGpsFix> {
  const { timeoutMs, attemptNumber, providerMode, signal } = options;

  return new Promise((resolve, reject) => {
    const requestStartedAt = Date.now();
    let settled = false;

    const cleanup = () => {
      if (guardTimer !== null) {
        clearTimeout(guardTimer);
        guardTimer = null;
      }
      if (signal) {
        signal.removeEventListener('abort', handleAbort);
      }
    };

    const handleAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject({
        code: 'aborted',
        message: 'GPS request was cancelled.',
        guidance: '',
        attemptsMade: attemptNumber,
      } satisfies GpsAcquisitionError);
    };

    let guardTimer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(
        mapGeolocationError(
          { code: 3, message: `Attempt ${attemptNumber} timed out.` } as GeolocationPositionError,
          attemptNumber
        )
      );
    }, timeoutMs + 1500);

    if (signal?.aborted) {
      handleAbort();
      return;
    }
    if (signal) {
      signal.addEventListener('abort', handleAbort, { once: true });
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (settled) return;
        settled = true;
        cleanup();

        if (!isValidCoordinatePair(pos.coords.latitude, pos.coords.longitude)) {
          reject(
            mapGeolocationError(
              { code: 2, message: 'Invalid GPS coordinates received.' } as GeolocationPositionError,
              attemptNumber
            )
          );
          return;
        }

        if (isGenuinelyStaleTimestamp(pos.timestamp, requestStartedAt)) {
          reject(
            mapGeolocationError(
              { code: 3, message: 'Only a stale cached GPS position was returned.' } as GeolocationPositionError,
              attemptNumber
            )
          );
          return;
        }

        resolve(
          buildFixFromPosition(pos, {
            samplesCollected: 1,
            attemptsMade: attemptNumber,
            providerMode,
            isFreshSample: true,
          })
        );
      },
      (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(mapGeolocationError(err, attemptNumber));
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: timeoutMs,
      }
    );
  });
}

function waitAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject({
        code: 'aborted',
        message: 'GPS request was cancelled.',
        guidance: '',
      } satisfies GpsAcquisitionError);
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject({
        code: 'aborted',
        message: 'GPS request was cancelled.',
        guidance: '',
      } satisfies GpsAcquisitionError);
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function pickMoreAccurateFix(
  a: PreciseGpsFix | null,
  b: PreciseGpsFix | null
): PreciseGpsFix | null {
  if (!a) return b;
  if (!b) return a;
  return b.accuracyMeters < a.accuracyMeters ? b : a;
}

/**
 * Fast, Strict 3-Stage High-Accuracy Browser Geolocation Engine:
 * - Every single attempt strictly uses `enableHighAccuracy: true` and `maximumAge: 0`.
 * - NEVER uses IP geolocation APIs or `enableHighAccuracy: false` approximate network mode.
 * - Stage 1: Fresh `watchPosition` stream — locks immediately at <= 60 m, refines briefly for 61–1,000 m.
 * - Stage 2 (auto-retry 1): Fresh `getCurrentPosition` (`enableHighAccuracy: true`) if Stage 1 timed out,
 *   hit transient `POSITION_UNAVAILABLE`, or only produced a coarse > 1,000 m reading.
 * - Stage 3 (auto-retry 2): Second fresh `getCurrentPosition` (`enableHighAccuracy: true`) after brief
 *   GNSS warm-up settle delay.
 * - Discards stale cached readings (> 45 s old) and (0, 0) null-island fixes.
 * - Immediately stops without retrying on `PERMISSION_DENIED` or iframe permissions policy block.
 * - Rejects any fix with accuracy > 1,000 m (`isCoarseNetworkFix: true`) so wrong cities are never shown.
 */
export async function acquirePreciseGpsPosition(options?: {
  targetAccuracyMeters?: number;
  tightRefineWindowMs?: number;
  moderateRefineWindowMs?: number;
  coarseWarmupWindowMs?: number;
  hardTimeoutMs?: number;
  retryDelayMs?: number;
  signal?: AbortSignal;
  onStatus?: (message: string, bestAccuracyMeters?: number) => void;
}): Promise<PreciseGpsFix> {
  const targetAccuracyMeters = options?.targetAccuracyMeters ?? 60;
  const tightRefineWindowMs = options?.tightRefineWindowMs ?? 1400;
  const moderateRefineWindowMs = options?.moderateRefineWindowMs ?? 2400;
  const coarseWarmupWindowMs = options?.coarseWarmupWindowMs ?? 4200;
  const stage1TimeoutMs = Math.min(options?.hardTimeoutMs ?? 9000, 12000);
  const retryTimeoutMs = Math.min(options?.hardTimeoutMs ?? 7500, 10000);
  const retryDelayMs = options?.retryDelayMs ?? 350;
  const signal = options?.signal;
  const onStatus = options?.onStatus;

  if (signal?.aborted) {
    throw {
      code: 'aborted',
      message: 'GPS request was cancelled.',
      guidance: '',
    } satisfies GpsAcquisitionError;
  }

  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    throw {
      code: 'unsupported',
      message: 'Browser GPS is not supported on this device.',
      guidance: 'Select your village or city manually.',
    } satisfies GpsAcquisitionError;
  }

  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    throw {
      code: 'insecure_context',
      message: 'GPS requires a secure HTTPS connection.',
      guidance: 'Open the HTTPS link or select your village or city manually.',
    } satisfies GpsAcquisitionError;
  }

  let bestFixSoFar: PreciseGpsFix | null = null;
  let lastError: GpsAcquisitionError | null = null;
  let attemptsMade = 0;

  // Stage 1: Synchronous high-accuracy watchPosition call (preserves Android Chrome user gesture)
  attemptsMade = 1;
  onStatus?.('Detecting GPS...');
  try {
    const fix1 = await runHighAccuracyWatchStage({
      targetAccuracyMeters,
      tightRefineWindowMs,
      moderateRefineWindowMs,
      coarseWarmupWindowMs,
      stageTimeoutMs: stage1TimeoutMs,
      signal,
      onStatus,
    });
    bestFixSoFar = pickMoreAccurateFix(bestFixSoFar, fix1);
    if (bestFixSoFar && !bestFixSoFar.isCoarseNetworkFix) {
      return { ...bestFixSoFar, attemptsMade };
    }
  } catch (err) {
    const gpsErr = err as GpsAcquisitionError;
    if (
      gpsErr.code === 'aborted' ||
      gpsErr.code === 'permission_denied' ||
      gpsErr.code === 'permissions_policy_blocked'
    ) {
      throw gpsErr;
    }
    lastError = gpsErr;
  }

  // Stage 2: Automatic Retry 1 — Direct High-Accuracy One-Shot
  if (retryDelayMs > 0) {
    await waitAbortable(retryDelayMs, signal);
  }
  attemptsMade = 2;
  onStatus?.('Retrying GPS (2/3)...', bestFixSoFar?.accuracyMeters);
  try {
    const fix2 = await runHighAccuracyOneShotStage({
      timeoutMs: retryTimeoutMs,
      attemptNumber: 2,
      providerMode: 'high_accuracy_retry_1',
      signal,
    });
    bestFixSoFar = pickMoreAccurateFix(bestFixSoFar, fix2);
    if (bestFixSoFar && !bestFixSoFar.isCoarseNetworkFix) {
      return { ...bestFixSoFar, attemptsMade };
    }
  } catch (err) {
    const gpsErr = err as GpsAcquisitionError;
    if (
      gpsErr.code === 'aborted' ||
      gpsErr.code === 'permission_denied' ||
      gpsErr.code === 'permissions_policy_blocked'
    ) {
      throw gpsErr;
    }
    lastError = gpsErr;
  }

  // Stage 3: Automatic Retry 2 — Second High-Accuracy One-Shot (never downgrades to low accuracy)
  if (retryDelayMs > 0) {
    await waitAbortable(retryDelayMs, signal);
  }
  attemptsMade = 3;
  onStatus?.('Retrying GPS (3/3)...', bestFixSoFar?.accuracyMeters);
  try {
    const fix3 = await runHighAccuracyOneShotStage({
      timeoutMs: retryTimeoutMs,
      attemptNumber: 3,
      providerMode: 'high_accuracy_retry_2',
      signal,
    });
    bestFixSoFar = pickMoreAccurateFix(bestFixSoFar, fix3);
  } catch (err) {
    const gpsErr = err as GpsAcquisitionError;
    if (
      gpsErr.code === 'aborted' ||
      gpsErr.code === 'permission_denied' ||
      gpsErr.code === 'permissions_policy_blocked'
    ) {
      throw gpsErr;
    }
    lastError = gpsErr;
  }

  if (bestFixSoFar) {
    return { ...bestFixSoFar, attemptsMade };
  }

  throw (
    lastError || {
      code: 'timeout',
      message: 'GPS could not acquire fresh high-accuracy coordinates after 3 attempts.',
      guidance: 'Turn on Device Location (Precise / High Accuracy) and retry, or enter your location manually.',
      attemptsMade,
    }
  );
}

export async function resolveCoordinatesToLocation(
  lat: number,
  lng: number,
  options?: { accuracyMeters?: number | null; method?: 'gps' | 'map_pin'; capturedAt?: string }
): Promise<ResolvedLocationProfile> {
  if (!isValidCoordinatePair(lat, lng)) {
    throw {
      code: 'position_unavailable',
      message: 'Invalid GPS coordinates received.',
      guidance: 'Tap Retry GPS or select your location manually.',
    } satisfies GpsAcquisitionError;
  }

  const params = new URLSearchParams({
    lat: String(lat),
    lng: String(lng),
    method: options?.method || 'gps',
    _ts: String(Date.now()),
  });
  if (
    typeof options?.accuracyMeters === 'number' &&
    Number.isFinite(options.accuracyMeters) &&
    options.accuracyMeters > 0
  ) {
    params.set('accuracy', String(Math.round(options.accuracyMeters)));
  }
  try {
    const res = await apiRequest<{ location: ResolvedLocationProfile }>(
      `/api/location/resolve?${params.toString()}`,
      { cache: 'no-store' }
    );
    const resolvedAccuracy = res.location.accuracyMeters ?? options?.accuracyMeters ?? null;
    return {
      ...res.location,
      accuracyMeters: resolvedAccuracy,
      capturedAt: options?.capturedAt || new Date().toISOString(),
      isCoarseNetworkFix:
        options?.method === 'gps' &&
        (resolvedAccuracy == null || resolvedAccuracy > MAX_VERIFIED_GPS_ACCURACY_METERS),
    };
  } catch (err) {
    throw {
      code: 'reverse_geocode_failed',
      message:
        err instanceof Error
          ? err.message
          : 'Failed to look up village and district name for GPS coordinates.',
      guidance: 'Tap Retry GPS or select your location manually.',
    } satisfies GpsAcquisitionError;
  }
}

export async function resolveQueryToLocation(query: string): Promise<{
  location: ResolvedLocationProfile | null;
  suggestions: LocationSuggestion[];
}> {
  const res = await apiRequest<{
    location: ResolvedLocationProfile | null;
    suggestions: LocationSuggestion[];
  }>(`/api/location/resolve?query=${encodeURIComponent(query.trim())}&_ts=${Date.now()}`, {
    cache: 'no-store',
  });
  if (res.location) {
    return {
      ...res,
      location: {
        ...res.location,
        detectionMethod: 'manual_search',
        isCoarseNetworkFix: false,
      },
    };
  }
  return res;
}
