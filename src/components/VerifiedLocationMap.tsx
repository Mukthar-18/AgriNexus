import React, { useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  LocateFixed,
  MapPin,
  Search,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Crosshair,
  Edit3,
  RefreshCw,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  MAX_VERIFIED_GPS_ACCURACY_METERS,
  acquirePreciseGpsPosition,
  buildGpsErrorAlert,
  formatAccuracyMeters,
  isLocationVerified,
  resolveCoordinatesToLocation,
  resolveQueryToLocation,
  subscribeGeolocationPermission,
  type GpsAcquisitionError,
  type GpsUiAlert,
} from '../lib/preciseGps';
import type { LocationSuggestion, ResolvedLocationProfile } from '../types';

interface VerifiedLocationMapProps {
  location: ResolvedLocationProfile | null;
  onLocationVerified: (loc: ResolvedLocationProfile) => void;
  mapHeightClass?: string;
  compact?: boolean;
  title?: string;
  subtitle?: string;
}

// Neutral national view before any location is verified (never shows a fake city pin)
const INDIA_OVERVIEW_CENTER = { lat: 20.5937, lng: 78.9629 };

function MapViewportSync({ lat, lng, zoom }: { lat: number; lng: number; zoom: number }) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    map.panTo({ lat, lng });
    map.setZoom(zoom);
  }, [map, lat, lng, zoom]);
  return null;
}

export const VerifiedLocationMap: React.FC<VerifiedLocationMapProps> = ({
  location,
  onLocationVerified,
  mapHeightClass = 'h-[300px] sm:h-[340px]',
  compact = false,
  title = 'Farm Location & Interactive Map',
  subtitle = 'Detect your exact farm location using GPS, search your village or city, or tap your field on the map.',
}) => {
  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const gpsAbortRef = useRef<AbortController | null>(null);

  const [detectingGps, setDetectingGps] = useState(false);
  const [gpsStatusMsg, setGpsStatusMsg] = useState('');
  const [resolvingPin, setResolvingPin] = useState(false);
  const [searchInput, setSearchInput] = useState(isLocationVerified(location) ? location.locationLabel : '');
  const [searching, setSearching] = useState(false);
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
  const [locationAlert, setLocationAlert] = useState<GpsUiAlert | null>(null);
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);

  // Manual coordinate fine-tuning
  const [showManualCoords, setShowManualCoords] = useState(false);
  const [manualLat, setManualLat] = useState(isLocationVerified(location) ? String(location.lat) : '');
  const [manualLng, setManualLng] = useState(isLocationVerified(location) ? String(location.lng) : '');

  const verifiedLoc = isLocationVerified(location) ? location : null;

  useEffect(() => {
    const unsubscribe = subscribeGeolocationPermission((state) => {
      if (state === 'granted') {
        setLocationAlert((prev) => (prev?.code === 'permission_denied' ? null : prev));
      }
    });
    return () => {
      unsubscribe();
      gpsAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (verifiedLoc) {
      setSearchInput(verifiedLoc.locationLabel);
      setManualLat(verifiedLoc.lat.toFixed(6));
      setManualLng(verifiedLoc.lng.toFixed(6));
    }
  }, [verifiedLoc?.locationLabel, verifiedLoc?.lat, verifiedLoc?.lng]);

  const mapCenter = verifiedLoc ? { lat: verifiedLoc.lat, lng: verifiedLoc.lng } : INDIA_OVERVIEW_CENTER;
  const targetZoom = verifiedLoc
    ? verifiedLoc.detectionMethod === 'gps' || verifiedLoc.detectionMethod === 'map_pin'
      ? 14
      : 12
    : 5;

  function cancelPendingGps() {
    if (gpsAbortRef.current) {
      gpsAbortRef.current.abort();
      gpsAbortRef.current = null;
    }
    setDetectingGps(false);
    setGpsStatusMsg('');
  }

  async function handleDetectPreciseGps() {
    cancelPendingGps();
    const controller = new AbortController();
    gpsAbortRef.current = controller;

    setLocationAlert(null);
    setShowTechnicalDetails(false);
    setDetectingGps(true);
    setGpsStatusMsg('Detecting high-accuracy GPS...');

    let capturedCoords: { lat: number; lng: number } | undefined;

    try {
      const fix = await acquirePreciseGpsPosition({
        signal: controller.signal,
        onStatus: (message) => {
          if (!controller.signal.aborted) {
            setGpsStatusMsg(message);
          }
        },
      });
      if (controller.signal.aborted) return;

      capturedCoords = { lat: fix.lat, lng: fix.lng };

      if (fix.isCoarseNetworkFix || fix.accuracyMeters > MAX_VERIFIED_GPS_ACCURACY_METERS) {
        setLocationAlert(
          buildGpsErrorAlert(null, {
            coarseAccuracyMeters: fix.accuracyMeters,
            lat: fix.lat,
            lng: fix.lng,
          })
        );
        return;
      }

      setGpsStatusMsg(`GPS ${formatAccuracyMeters(fix.accuracyMeters)} — finding village...`);
      const resolved = await resolveCoordinatesToLocation(fix.lat, fix.lng, {
        accuracyMeters: fix.accuracyMeters,
        method: 'gps',
        capturedAt: fix.capturedAt,
      });
      if (controller.signal.aborted) return;

      if (!isLocationVerified(resolved)) {
        setLocationAlert(
          buildGpsErrorAlert(null, {
            coarseAccuracyMeters: fix.accuracyMeters,
            lat: fix.lat,
            lng: fix.lng,
          })
        );
        return;
      }

      setSuggestions([]);
      onLocationVerified(resolved);
    } catch (err) {
      if (controller.signal.aborted) return;
      const gpsErr = err as Partial<GpsAcquisitionError>;
      if (gpsErr?.code === 'aborted') return;
      setLocationAlert(buildGpsErrorAlert(gpsErr, capturedCoords));
    } finally {
      if (gpsAbortRef.current === controller) {
        gpsAbortRef.current = null;
        setDetectingGps(false);
        setGpsStatusMsg('');
      }
    }
  }

  function handleSelectManually() {
    cancelPendingGps();
    setSearchInput('');
    setSuggestions([]);
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 30);
  }

  async function handleCoordinateSelection(lat: number, lng: number) {
    cancelPendingGps();
    setLocationAlert(null);
    setShowTechnicalDetails(false);
    setResolvingPin(true);
    try {
      const resolved = await resolveCoordinatesToLocation(lat, lng, {
        method: 'map_pin',
      });
      setSuggestions([]);
      onLocationVerified(resolved);
    } catch {
      setLocationAlert({
        code: 'reverse_geocode_failed',
        title: 'Could not find place name for that map pin',
        message: 'Please try clicking the map again or enter your village or city manually.',
      });
    } finally {
      setResolvingPin(false);
    }
  }

  async function handleManualSearch(e?: React.FormEvent) {
    e?.preventDefault();
    cancelPendingGps();
    const q = searchInput.trim();
    if (!q) {
      setLocationAlert({
        code: 'unknown',
        title: 'Enter a village, city, or district',
        message: 'Please enter your village, town, city, or district name.',
      });
      return;
    }
    setLocationAlert(null);
    setShowTechnicalDetails(false);
    setSearching(true);
    try {
      const res = await resolveQueryToLocation(q);
      if (res.location) {
        onLocationVerified({
          ...res.location,
          detectionMethod: 'manual_search',
          isCoarseNetworkFix: false,
        });
        setSuggestions(res.suggestions.length > 1 ? res.suggestions : []);
      } else {
        setSuggestions(res.suggestions || []);
        setLocationAlert({
          code: 'unknown',
          title: 'Location not found',
          message: 'Please try your nearest town or district, or tap your farm on the map.',
        });
      }
    } catch (err) {
      setLocationAlert({
        code: 'unknown',
        title: 'Location search unavailable',
        message: 'Unable to search that location right now. Please try again or tap your farm on the map.',
        technicalDetails: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSearching(false);
    }
  }

  async function handlePickSuggestion(s: LocationSuggestion) {
    cancelPendingGps();
    setSuggestions([]);
    setResolvingPin(true);
    setLocationAlert(null);
    setShowTechnicalDetails(false);
    try {
      const resolved = await resolveCoordinatesToLocation(s.lat, s.lng, { method: 'map_pin' });
      onLocationVerified({
        ...resolved,
        cityOrVillage: s.cityOrVillage || resolved.cityOrVillage,
        district: s.district || resolved.district,
        state: s.state || resolved.state,
        locationLabel: s.label || resolved.locationLabel,
        detectionMethod: 'manual_search',
        isCoarseNetworkFix: false,
      });
    } catch {
      setLocationAlert({
        code: 'unknown',
        title: 'Could not load selected location',
        message: 'Could not load that location. Please try again.',
      });
    } finally {
      setResolvingPin(false);
    }
  }

  async function handleApplyManualCoords(e: React.FormEvent) {
    e.preventDefault();
    const latNum = Number(manualLat);
    const lngNum = Number(manualLng);
    if (
      !Number.isFinite(latNum) ||
      !Number.isFinite(lngNum) ||
      latNum < -90 ||
      latNum > 90 ||
      lngNum < -180 ||
      lngNum > 180 ||
      (Math.abs(latNum) < 0.0001 && Math.abs(lngNum) < 0.0001)
    ) {
      setLocationAlert({
        code: 'unknown',
        title: 'Invalid coordinates',
        message: 'Please enter valid Latitude (-90 to 90) and Longitude (-180 to 180) values.',
      });
      return;
    }
    await handleCoordinateSelection(latNum, lngNum);
    setShowManualCoords(false);
  }

  const verificationLabel = (() => {
    if (!verifiedLoc) return '';
    if (verifiedLoc.detectionMethod === 'gps') {
      if (verifiedLoc.accuracyMeters != null) {
        return `GPS Verified (${formatAccuracyMeters(verifiedLoc.accuracyMeters)})`;
      }
      return 'GPS Verified';
    }
    if (verifiedLoc.detectionMethod === 'map_pin') return 'Verified on Map';
    return 'Verified Manually';
  })();

  return (
    <div
      className={`rounded-2xl bg-white border border-[#BDD1C5] ${compact ? 'p-5 sm:p-6' : 'p-6 sm:p-7'} space-y-5`}
    >
      {/* Header Row + Primary Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-xl bg-[#E2F1E8] border border-[#C1DEC9] text-[#0E4A29] flex items-center justify-center shrink-0">
            <Crosshair className="w-6 h-6" strokeWidth={2.2} />
          </div>
          <div className="min-w-0">
            <h3 className="text-lg sm:text-xl font-extrabold text-[#07170F] leading-snug">
              {title}
            </h3>
            <p className="text-sm sm:text-[15px] text-[#1D3528] mt-1 leading-relaxed">
              {subtitle}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleDetectPreciseGps()}
            disabled={detectingGps || resolvingPin}
            className="px-5 py-3 rounded-xl bg-[#1B5E3A] hover:bg-[#144A2C] text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer min-h-[48px] shadow-xs"
          >
            {detectingGps ? (
              <Loader2 className="w-5 h-5 animate-spin shrink-0" />
            ) : (
              <LocateFixed className="w-5 h-5 shrink-0" strokeWidth={2.2} />
            )}
            <span>
              {detectingGps
                ? gpsStatusMsg || 'Detecting GPS...'
                : 'Auto Detect'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleSelectManually}
            className="px-4 py-3 rounded-xl border border-[#B7CCC0] bg-white hover:bg-[#EEF6F1] hover:border-[#1B5E3A] text-[#0A1F14] text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer min-h-[48px]"
          >
            <Search className="w-4 h-4 text-[#144A2C]" />
            <span>Select Location Manually</span>
          </button>
        </div>
      </div>

      {/* Clear, Specific GPS Notice & Actionable Instructions */}
      {locationAlert && (
        <div className="p-4 sm:p-5 rounded-xl bg-[#F4F9F6] border border-[#BFD7C8] space-y-3.5">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#144A2C] shrink-0 mt-0.5" />
            <div className="space-y-1.5 min-w-0">
              <div className="text-[15px] font-extrabold text-[#07170F] leading-snug">
                {locationAlert.title}
              </div>
              <p className="text-sm sm:text-[15px] font-medium text-[#1D3528] leading-relaxed">
                {locationAlert.message}
              </p>
              {locationAlert.steps && locationAlert.steps.length > 0 && (
                <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-[#244031] leading-relaxed pt-0.5">
                  {locationAlert.steps.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pl-8">
            <button
              type="button"
              onClick={() => void handleDetectPreciseGps()}
              disabled={detectingGps}
              className="px-4 py-2.5 rounded-xl bg-[#1B5E3A] hover:bg-[#144A2C] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Retry GPS</span>
            </button>
            <button
              type="button"
              onClick={handleSelectManually}
              className="px-4 py-2.5 rounded-xl bg-white hover:bg-[#EAF4EE] text-[#0E4A29] border border-[#B7CCC0] text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <Search className="w-4 h-4" />
              <span>Select Location Manually</span>
            </button>

            {locationAlert.technicalDetails && (
              <button
                type="button"
                onClick={() => setShowTechnicalDetails((v) => !v)}
                className="ml-auto text-xs font-semibold text-[#3B5948] hover:text-[#0E4A29] inline-flex items-center gap-1 cursor-pointer"
              >
                <span>{showTechnicalDetails ? 'Hide details' : 'Technical details'}</span>
                {showTechnicalDetails ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          </div>

          {locationAlert.technicalDetails && showTechnicalDetails && (
            <div className="ml-8 p-3 rounded-lg bg-white border border-[#D4E4DA] text-xs text-[#2B4638] leading-relaxed">
              {locationAlert.technicalDetails}
            </div>
          )}
        </div>
      )}

      {/* Manual Village/City/District Search Bar */}
      <form onSubmit={(e) => void handleManualSearch(e)} className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[#2B4638] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Enter your village, town, city, or district (e.g., Warangal, Guntur, Nashik)..."
            className="w-full pl-10 pr-4 py-3 rounded-xl border border-[#B7CCC0] bg-[#FAFDFB] text-[15px] text-[#07170F] focus:outline-none focus:border-[#1B5E3A] min-h-[46px]"
          />
        </div>
        <div className="flex gap-2.5 shrink-0">
          <button
            type="submit"
            disabled={searching || resolvingPin}
            className="px-5 py-3 rounded-xl bg-[#EAF4EE] hover:bg-[#D6EBDF] text-[#0E4A29] border border-[#BBD8C7] text-[15px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer min-h-[46px]"
          >
            {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span>Find Place</span>
          </button>
          <button
            type="button"
            onClick={() => setShowManualCoords((prev) => !prev)}
            className={`px-4 py-3 rounded-xl border text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer min-h-[46px] ${
              showManualCoords
                ? 'bg-[#1B5E3A] text-white border-[#1B5E3A]'
                : 'bg-white text-[#13261C] border-[#B7CCC0] hover:bg-[#F2F8F4]'
            }`}
            title="Enter Latitude & Longitude manually"
          >
            <Edit3 className="w-4 h-4" />
            <span>Lat/Lng</span>
          </button>
        </div>
      </form>

      {/* Matching Place Suggestions */}
      {suggestions.length > 0 && (
        <div className="rounded-xl border border-[#BDD1C5] bg-white divide-y divide-[#E4EDE7] overflow-hidden">
          {suggestions.map((s) => (
            <button
              key={`${s.label}-${s.lat}-${s.lng}`}
              type="button"
              onClick={() => void handlePickSuggestion(s)}
              className="w-full px-4 py-3 text-left text-[15px] text-[#07170F] hover:bg-[#F2F8F4] flex items-center justify-between gap-3 cursor-pointer"
            >
              <span className="font-semibold">{s.label}</span>
              <span className="text-xs font-medium text-[#2B4638] shrink-0">
                {s.district || s.state}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Optional Direct Latitude / Longitude Manual Entry */}
      {showManualCoords && (
        <form
          onSubmit={(e) => void handleApplyManualCoords(e)}
          className="p-4 rounded-xl bg-[#F4F9F6] border border-[#CFE0D6] grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-bold text-[#13261C] mb-1">Latitude</label>
            <input
              type="number"
              step="any"
              value={manualLat}
              onChange={(e) => setManualLat(e.target.value)}
              placeholder="e.g. 17.968900"
              className="w-full px-3 py-2.5 rounded-lg border border-[#B7CCC0] bg-white font-mono tabular-nums text-sm text-[#07170F]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#13261C] mb-1">Longitude</label>
            <input
              type="number"
              step="any"
              value={manualLng}
              onChange={(e) => setManualLng(e.target.value)}
              placeholder="e.g. 79.594100"
              className="w-full px-3 py-2.5 rounded-lg border border-[#B7CCC0] bg-white font-mono tabular-nums text-sm text-[#07170F]"
            />
          </div>
          <button
            type="submit"
            disabled={resolvingPin}
            className="px-4 py-2.5 rounded-lg bg-[#1B5E3A] hover:bg-[#144A2C] text-white text-sm font-bold min-h-[42px] cursor-pointer"
          >
            {resolvingPin ? 'Updating...' : 'Apply Coordinates'}
          </button>
        </form>
      )}

      {/* Display Verified Location Details ONLY after Successful Verification */}
      {verifiedLoc ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="p-4 rounded-xl bg-[#F4F9F6] border border-[#CFE0D6]">
            <div className="text-xs font-bold text-[#244031]">Village / Town / City</div>
            <div className="text-base font-extrabold text-[#07170F] mt-1 leading-snug break-words">
              {verifiedLoc.cityOrVillage}
            </div>
            {verifiedLoc.subdistrict &&
              verifiedLoc.subdistrict.toLowerCase() !== verifiedLoc.cityOrVillage.toLowerCase() && (
                <div className="text-xs font-medium text-[#2B4638] mt-0.5">
                  {verifiedLoc.subdistrict}
                </div>
              )}
          </div>

          <div className="p-4 rounded-xl bg-[#F4F9F6] border border-[#CFE0D6]">
            <div className="text-xs font-bold text-[#244031]">District &amp; State</div>
            <div className="text-base font-extrabold text-[#07170F] mt-1 leading-snug break-words">
              {[verifiedLoc.district, verifiedLoc.state].filter(Boolean).join(', ') ||
                verifiedLoc.locationLabel}
            </div>
            {verifiedLoc.postalCode && (
              <div className="text-xs font-mono tabular-nums font-semibold text-[#2B4638] mt-0.5">
                PIN: {verifiedLoc.postalCode}
              </div>
            )}
          </div>

          <div className="p-4 rounded-xl bg-[#F4F9F6] border border-[#CFE0D6]">
            <div className="text-xs font-bold text-[#244031]">Exact Coordinates (Lat, Lng)</div>
            <div className="text-[15px] font-mono tabular-nums font-extrabold text-[#07170F] mt-1">
              {verifiedLoc.lat.toFixed(5)}, {verifiedLoc.lng.toFixed(5)}
            </div>
            <div className="text-xs font-medium text-[#2B4638] mt-0.5">
              Synced to Crops, Weather &amp; Shops
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#EAF4EE] border border-[#B8D9C5]">
            <div className="text-xs font-bold text-[#0E4A29] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Location Status</span>
            </div>
            <div className="text-sm font-extrabold text-[#07170F] mt-1 leading-snug">
              {verificationLabel}
            </div>
            <div className="text-xs font-medium text-[#1D3B2B] mt-0.5">
              Tap or drag pin on map to adjust
            </div>
          </div>
        </div>
      ) : (
        <div className="p-4 rounded-xl bg-[#F7FAF8] border border-dashed border-[#BFD5C7] text-sm sm:text-[15px] text-[#244031] flex items-center gap-3">
          <MapPin className="w-5 h-5 text-[#1B5E3A] shrink-0" />
          <span>
            No farm location verified yet. Tap <strong>Auto Detect</strong>, search your village or city above, or tap your field directly on the map below.
          </span>
        </div>
      )}

      {/* Interactive Google Map — Neutral India view until verified; never displays a fake city pin */}
      {mapsApiKey ? (
        <div className="rounded-xl overflow-hidden border border-[#BDD1C5] bg-[#EDF5F0] relative">
          <div className="px-4 py-2.5 bg-[#F4F9F6] border-b border-[#CFE0D6] flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-[#183024]">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#1B5E3A] shrink-0" />
              <span>
                {resolvingPin
                  ? 'Finding village & district for selected pin...'
                  : verifiedLoc
                  ? 'Click anywhere on the map or drag the green pin to adjust your farm location'
                  : 'Click your village or farm on the map to set your location directly'}
              </span>
            </span>
            {verifiedLoc && (
              <span className="font-mono tabular-nums text-xs text-[#144A2C] notranslate">
                {verifiedLoc.lat.toFixed(5)}, {verifiedLoc.lng.toFixed(5)}
              </span>
            )}
          </div>
          <div className={`${mapHeightClass} w-full notranslate`}>
            <APIProvider apiKey={mapsApiKey} region="IN" language="en">
              <GoogleMap
                defaultCenter={mapCenter}
                defaultZoom={targetZoom}
                mapId="DEMO_MAP_ID"
                gestureHandling="greedy"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                className="w-full h-full"
                onClick={(ev) => {
                  const latLng = ev.detail?.latLng;
                  if (latLng && typeof latLng.lat === 'number' && typeof latLng.lng === 'number') {
                    void handleCoordinateSelection(latLng.lat, latLng.lng);
                  }
                }}
              >
                <MapViewportSync lat={mapCenter.lat} lng={mapCenter.lng} zoom={targetZoom} />
                {verifiedLoc && (
                  <AdvancedMarker
                    position={{ lat: verifiedLoc.lat, lng: verifiedLoc.lng }}
                    draggable={true}
                    title="Your Verified Farm Location (Drag to adjust)"
                    onDragEnd={(ev) => {
                      const pos = ev.latLng;
                      if (pos) {
                        const nextLat = typeof pos.lat === 'function' ? pos.lat() : Number(pos.lat);
                        const nextLng = typeof pos.lng === 'function' ? pos.lng() : Number(pos.lng);
                        if (Number.isFinite(nextLat) && Number.isFinite(nextLng)) {
                          void handleCoordinateSelection(nextLat, nextLng);
                        }
                      }
                    }}
                  >
                    <Pin
                      background="#1B5E3A"
                      glyphColor="#FFFFFF"
                      borderColor="#FFFFFF"
                      scale={1.25}
                    />
                  </AdvancedMarker>
                )}
              </GoogleMap>
            </APIProvider>
          </div>
        </div>
      ) : (
        <div className="p-5 rounded-xl bg-[#F4F9F6] border border-[#CFE0D6] text-sm text-[#1D3528]">
          Interactive map preview requires <code className="font-mono">VITE_GOOGLE_MAPS_API_KEY</code>. GPS detection, village/city search, and coordinate entry remain active above.
        </div>
      )}
    </div>
  );
};

export default VerifiedLocationMap;
