import React, { useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  InfoWindow,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  MapPin,
  Navigation,
  Phone,
  Search,
  ExternalLink,
  LocateFixed,
  AlertCircle,
  Loader2,
  CheckCircle2,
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
import type { ResolvedLocationProfile, UserProfile } from '../types';

interface NearbyShopsViewProps {
  user: UserProfile;
  verifiedLocation: ResolvedLocationProfile | null;
  onLocationVerified: (loc: ResolvedLocationProfile) => void;
}

interface DealerPlace {
  id: string;
  name: string;
  address: string;
  phone: string | null;
  rating: number | null;
  userRatingCount: number | null;
  location: { lat: number; lng: number };
  googleMapsUri: string | null;
}

interface RouteSummary {
  distanceText: string;
  durationText: string;
  destinationName: string;
}

const INDIA_OVERVIEW_CENTER = { lat: 20.5937, lng: 78.9629 };

interface LatLngLike {
  lat: () => number;
  lng: () => number;
}

interface PlaceSearchItem {
  id?: string;
  displayName?: string | null;
  formattedAddress?: string | null;
  nationalPhoneNumber?: string | null;
  rating?: number | null;
  userRatingCount?: number | null;
  location?: LatLngLike | null;
  googleMapsURI?: string | null;
}

interface PolylineHandle {
  setMap: (map: unknown) => void;
  setOptions?: (opts: Record<string, unknown>) => void;
}

function isSafeExternalUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function FertilizerMapWorkspace({
  userLocation,
  searchQuery,
  searchNonce,
  onSelectDealer,
  selectedDealer,
  dealers,
  onDealersLoaded,
  onRouteComputed,
  onStatusChange,
  onFarmPinMoved,
}: {
  userLocation: { lat: number; lng: number } | null;
  searchQuery: string;
  searchNonce: number;
  selectedDealer: DealerPlace | null;
  onSelectDealer: (d: DealerPlace | null) => void;
  dealers: DealerPlace[];
  onDealersLoaded: (items: DealerPlace[]) => void;
  onRouteComputed: (summary: RouteSummary | null) => void;
  onStatusChange: (status: { loading: boolean; error: string | null }) => void;
  onFarmPinMoved: (lat: number, lng: number) => void;
}) {
  const map = useMap();
  const placesLibrary = useMapsLibrary('places');
  const routesLibrary = useMapsLibrary('routes');
  const coreLibrary = useMapsLibrary('core');

  const polylinesRef = useRef<PolylineHandle[]>([]);
  const lastSearchKeyRef = useRef<string>('');
  const onDealersLoadedRef = useRef(onDealersLoaded);
  const onStatusChangeRef = useRef(onStatusChange);
  const onRouteComputedRef = useRef(onRouteComputed);

  onDealersLoadedRef.current = onDealersLoaded;
  onStatusChangeRef.current = onStatusChange;
  onRouteComputedRef.current = onRouteComputed;

  const clearPolylines = () => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
  };

  const userLat = userLocation?.lat ?? null;
  const userLng = userLocation?.lng ?? null;

  // Search nearby fertilizer shops via Places API (New) Place.searchByText ONLY after verified location is set
  useEffect(() => {
    if (!placesLibrary || !map || userLat == null || userLng == null || !searchQuery.trim()) {
      return;
    }
    const key = `${searchQuery}|${userLat.toFixed(4)},${userLng.toFixed(4)}|${searchNonce}`;
    if (lastSearchKeyRef.current === key) return;

    let cancelled = false;
    onStatusChangeRef.current({ loading: true, error: null });

    const runSearch = async () => {
      try {
        const PlaceClass = (placesLibrary as unknown as {
          Place: {
            searchByText: (req: Record<string, unknown>) => Promise<{ places?: PlaceSearchItem[] }>;
          };
        }).Place;

        const { places } = await PlaceClass.searchByText({
          textQuery: searchQuery,
          fields: [
            'id',
            'displayName',
            'formattedAddress',
            'location',
            'nationalPhoneNumber',
            'rating',
            'userRatingCount',
            'googleMapsURI',
          ],
          locationBias: {
            center: { lat: userLat, lng: userLng },
            radius: 25000,
          },
          maxResultCount: 12,
        });

        if (cancelled) return;
        lastSearchKeyRef.current = key;

        const mapped: DealerPlace[] = (places || [])
          .filter((p: PlaceSearchItem) => Boolean(p.location))
          .map((p: PlaceSearchItem) => ({
            id: p.id || `${p.displayName || 'dealer'}-${Math.random()}`,
            name: p.displayName || 'Agricultural Input Dealer',
            address: p.formattedAddress || 'Address not listed on Google Maps',
            phone: p.nationalPhoneNumber || null,
            rating: typeof p.rating === 'number' ? p.rating : null,
            userRatingCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : null,
            location: {
              lat: p.location!.lat(),
              lng: p.location!.lng(),
            },
            googleMapsUri: isSafeExternalUrl(p.googleMapsURI || null),
          }));

        onDealersLoadedRef.current(mapped);
        onStatusChangeRef.current({ loading: false, error: null });

        if (mapped.length > 0 && coreLibrary) {
          const bounds = new coreLibrary.LatLngBounds();
          bounds.extend({ lat: userLat, lng: userLng });
          mapped.forEach((d) => bounds.extend(d.location));
          map.fitBounds(bounds, 56);
        } else {
          map.panTo({ lat: userLat, lng: userLng });
          map.setZoom(12);
        }
      } catch (err) {
        if (cancelled) return;
        lastSearchKeyRef.current = key;
        const msg = err instanceof Error ? err.message : String(err);
        if (
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('429') ||
          msg.includes('OVER_QUERY_LIMIT') ||
          msg.includes('QuotaExceededError')
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onStatusChangeRef.current({
          loading: false,
          error:
            'Could not load nearby fertilizer dealers from Google Maps right now. Try searching with a nearby town or district name.',
        });
      }
    };

    void runSearch();
    return () => {
      cancelled = true;
    };
  }, [placesLibrary, map, coreLibrary, searchQuery, userLat, userLng, searchNonce]);

  // Compute driving route via modern Routes API (Route.computeRoutes) when a dealer is selected
  // Ref: https://developers.google.com/maps/documentation/javascript/routes?utm_campaign=gmp_mcp_codeassist_v1_aistudio
  const lastRouteKeyRef = useRef<string>('');
  const selectedId = selectedDealer?.id || '';
  const selectedLat = selectedDealer?.location.lat ?? 0;
  const selectedLng = selectedDealer?.location.lng ?? 0;
  const selectedName = selectedDealer?.name || '';

  useEffect(() => {
    if (!selectedId || userLat == null || userLng == null) {
      clearPolylines();
      lastRouteKeyRef.current = '';
      onRouteComputedRef.current(null);
      return;
    }
    if (!routesLibrary || !map) return;

    const routeKey = `${userLat.toFixed(5)},${userLng.toFixed(5)}->${selectedLat.toFixed(5)},${selectedLng.toFixed(5)}|${selectedId}`;
    if (lastRouteKeyRef.current === routeKey) return;

    clearPolylines();
    onRouteComputedRef.current(null);

    let cancelled = false;
    const computeRoute = async () => {
      try {
        const RouteClass = (routesLibrary as unknown as {
          Route: {
            computeRoutes: (req: Record<string, unknown>) => Promise<{
              routes?: Array<{
                createPolylines: () => PolylineHandle[];
                distanceMeters?: number;
                durationMillis?: number;
                viewport?: unknown;
                path?: Array<{ lat: number; lng: number }>;
              }>;
            }>;
          };
        }).Route;

        if (!RouteClass?.computeRoutes) return;

        const { routes } = await RouteClass.computeRoutes({
          origin: { lat: userLat, lng: userLng },
          destination: { lat: selectedLat, lng: selectedLng },
          travelMode: 'DRIVING',
          fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
        });

        if (cancelled) return;
        lastRouteKeyRef.current = routeKey;
        if (!routes || routes.length === 0) return;

        const route = routes[0];
        const lines = route.createPolylines();
        lines.forEach((line) => {
          line.setOptions?.({ strokeColor: '#1B5E3A', strokeWeight: 5, strokeOpacity: 0.9 });
          line.setMap(map);
        });
        polylinesRef.current = lines;

        const distText =
          typeof route.distanceMeters === 'number' && route.distanceMeters > 0
            ? route.distanceMeters >= 1000
              ? `${(route.distanceMeters / 1000).toFixed(1)} km`
              : `${Math.round(route.distanceMeters)} m`
            : 'Route ready';

        let durText = 'Driving route';
        if (typeof route.durationMillis === 'number' && route.durationMillis > 0) {
          const totalMinutes = Math.max(1, Math.round(route.durationMillis / 60000));
          if (totalMinutes >= 60) {
            const hrs = Math.floor(totalMinutes / 60);
            const mins = totalMinutes % 60;
            durText = mins > 0 ? `${hrs} hr ${mins} min` : `${hrs} hr`;
          } else {
            durText = `${totalMinutes} min`;
          }
        }

        onRouteComputedRef.current({
          distanceText: distText,
          durationText: durText,
          destinationName: selectedName,
        });

        if (route.viewport) {
          map.fitBounds(route.viewport as Parameters<typeof map.fitBounds>[0], 60);
        } else if (route.path && coreLibrary) {
          const bounds = new coreLibrary.LatLngBounds();
          route.path.forEach((pt) => bounds.extend(pt));
          map.fitBounds(bounds, 60);
        }
      } catch (err) {
        if (cancelled) return;
        lastRouteKeyRef.current = routeKey;
        const msg = err instanceof Error ? err.message : String(err);
        if (
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('429') ||
          msg.includes('OVER_QUERY_LIMIT') ||
          msg.includes('QuotaExceededError')
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
      }
    };

    void computeRoute();
    return () => {
      cancelled = true;
    };
  }, [routesLibrary, map, coreLibrary, selectedId, selectedLat, selectedLng, selectedName, userLat, userLng]);

  useEffect(() => {
    return () => {
      clearPolylines();
    };
  }, []);

  return (
    <GoogleMap
      defaultCenter={userLocation ?? INDIA_OVERVIEW_CENTER}
      defaultZoom={userLocation ? 12 : 5}
      mapId="DEMO_MAP_ID"
      gestureHandling="greedy"
      internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
      className="w-full h-full"
      onClick={(ev) => {
        const latLng = ev.detail?.latLng;
        if (latLng && Number.isFinite(latLng.lat) && Number.isFinite(latLng.lng)) {
          onFarmPinMoved(latLng.lat, latLng.lng);
        }
      }}
    >
      {/* Draggable Farmer Location Marker (Shown ONLY once location is verified) */}
      {userLocation && (
        <AdvancedMarker
          position={userLocation}
          draggable={true}
          title="Your Verified Farm Location (Drag to adjust)"
          onDragEnd={(ev) => {
            const pos = ev.latLng;
            if (pos) {
              const nextLat = typeof pos.lat === 'function' ? pos.lat() : Number(pos.lat);
              const nextLng = typeof pos.lng === 'function' ? pos.lng() : Number(pos.lng);
              if (Number.isFinite(nextLat) && Number.isFinite(nextLng)) {
                onFarmPinMoved(nextLat, nextLng);
              }
            }
          }}
        >
          <Pin background="#0F172A" glyphColor="#FFFFFF" borderColor="#FFFFFF" scale={1.15} />
        </AdvancedMarker>
      )}

      {/* Fertilizer Dealer Markers */}
      {dealers.map((dealer) => (
        <AdvancedMarker
          key={dealer.id}
          position={dealer.location}
          title={dealer.name}
          onClick={() => onSelectDealer(dealer)}
        >
          <Pin
            background={selectedDealer?.id === dealer.id ? '#8C6239' : '#1B5E3A'}
            glyphColor="#FFFFFF"
            borderColor="#FFFFFF"
          />
        </AdvancedMarker>
      ))}

      {selectedDealer && (
        <InfoWindow
          position={selectedDealer.location}
          onCloseClick={() => onSelectDealer(null)}
        >
          <div className="p-1 max-w-[230px] text-[#142119]">
            <div className="font-bold text-sm">{selectedDealer.name}</div>
            <div className="text-xs text-[#4B5D52] mt-1">{selectedDealer.address}</div>
            {selectedDealer.phone && (
              <div className="text-xs font-mono mt-1 text-[#1B5E3A]">{selectedDealer.phone}</div>
            )}
          </div>
        </InfoWindow>
      )}
    </GoogleMap>
  );
}

export default function NearbyShopsView({
  verifiedLocation,
  onLocationVerified,
}: NearbyShopsViewProps) {
  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  const isVerified = isLocationVerified(verifiedLocation);
  const initialPlaceLabel = isVerified
    ? [verifiedLocation.cityOrVillage, verifiedLocation.district || verifiedLocation.state]
        .filter((part, idx, arr) => Boolean(part) && arr.indexOf(part) === idx)
        .join(', ')
    : '';

  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(
    isVerified ? { lat: verifiedLocation.lat, lng: verifiedLocation.lng } : null
  );
  const [locationLabel, setLocationLabel] = useState(initialPlaceLabel);
  const [manualLocationInput, setManualLocationInput] = useState('');
  const [resolvingManual, setResolvingManual] = useState(false);

  const [queryInput, setQueryInput] = useState(
    initialPlaceLabel ? `fertilizer dealer agro center near ${initialPlaceLabel}` : ''
  );
  const [activeQuery, setActiveQuery] = useState(
    initialPlaceLabel ? `fertilizer dealer agro center near ${initialPlaceLabel}` : ''
  );
  const [searchNonce, setSearchNonce] = useState(0);

  const [detectingGps, setDetectingGps] = useState(false);
  const [gpsStatusMsg, setGpsStatusMsg] = useState('');
  const [gpsAlert, setGpsAlert] = useState<GpsUiAlert | null>(null);
  const [showGpsDetails, setShowGpsDetails] = useState(false);
  const [resolvingPin, setResolvingPin] = useState(false);

  const manualInputRef = useRef<HTMLInputElement | null>(null);
  const gpsAbortRef = useRef<AbortController | null>(null);

  const [dealers, setDealers] = useState<DealerPlace[]>([]);
  const [selectedDealer, setSelectedDealer] = useState<DealerPlace | null>(null);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [status, setStatus] = useState<{ loading: boolean; error: string | null }>({
    loading: false,
    error: null,
  });

  useEffect(() => {
    const unsubscribe = subscribeGeolocationPermission((state) => {
      if (state === 'granted') {
        setGpsAlert((prev) => (prev?.code === 'permission_denied' ? null : prev));
      }
    });
    return () => {
      unsubscribe();
      gpsAbortRef.current?.abort();
    };
  }, []);

  // Automatically sync search center when shared verifiedLocation changes
  const vLat = isVerified ? verifiedLocation.lat : null;
  const vLng = isVerified ? verifiedLocation.lng : null;
  const vCity = isVerified ? verifiedLocation.cityOrVillage : '';
  const vDistrict = isVerified ? verifiedLocation.district : '';
  const vState = isVerified ? verifiedLocation.state : '';
  const lastAppliedVerifiedRef = useRef<string>('');

  useEffect(() => {
    if (vLat == null || vLng == null) return;
    const key = `${vLat.toFixed(5)},${vLng.toFixed(5)}|${vCity}`;
    if (lastAppliedVerifiedRef.current === key) return;
    lastAppliedVerifiedRef.current = key;

    const place = [vCity, vDistrict && vDistrict.toLowerCase() !== vCity.toLowerCase() ? vDistrict : vState]
      .filter(Boolean)
      .join(', ');
    setUserLocation({ lat: vLat, lng: vLng });
    setLocationLabel(place || `${vLat.toFixed(4)}, ${vLng.toFixed(4)}`);
    const nextQuery = place
      ? `fertilizer dealer agro center near ${place}`
      : 'fertilizer shop agricultural inputs dealer';
    setQueryInput(nextQuery);
    setActiveQuery(nextQuery);
    setSelectedDealer(null);
    setRouteSummary(null);
    setSearchNonce((n) => n + 1);
  }, [vLat, vLng, vCity, vDistrict, vState]);

  const cancelOngoingGps = () => {
    if (gpsAbortRef.current) {
      gpsAbortRef.current.abort();
      gpsAbortRef.current = null;
    }
  };

  const handleUseMyLocation = async () => {
    cancelOngoingGps();
    const controller = new AbortController();
    gpsAbortRef.current = controller;

    setGpsAlert(null);
    setShowGpsDetails(false);
    setStatus((prev) => ({ ...prev, error: null }));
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
        setGpsAlert(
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
        setGpsAlert(
          buildGpsErrorAlert(null, {
            coarseAccuracyMeters: fix.accuracyMeters,
            lat: fix.lat,
            lng: fix.lng,
          })
        );
        return;
      }

      onLocationVerified(resolved);
    } catch (err) {
      if (controller.signal.aborted) return;
      const gpsErr = err as Partial<GpsAcquisitionError>;
      if (gpsErr?.code === 'aborted') return;
      setGpsAlert(buildGpsErrorAlert(gpsErr, capturedCoords));
    } finally {
      if (gpsAbortRef.current === controller) {
        gpsAbortRef.current = null;
        setDetectingGps(false);
        setGpsStatusMsg('');
      }
    }
  };

  const handleManualLocationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualLocationInput.trim();
    if (!cleaned) return;
    cancelOngoingGps();
    setDetectingGps(false);
    setGpsAlert(null);
    setShowGpsDetails(false);
    setResolvingManual(true);
    try {
      const res = await resolveQueryToLocation(cleaned);
      if (res.location) {
        onLocationVerified(res.location);
        setManualLocationInput('');
      } else {
        setGpsAlert({
          code: 'unknown',
          title: 'Location not found',
          message:
            'Unable to find that village or city. Please try adding your district or state name.',
        });
      }
    } catch (err) {
      setGpsAlert({
        code: 'unknown',
        title: 'Location lookup failed',
        message: 'Unable to look up that location right now. Please try again.',
        technicalDetails: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setResolvingManual(false);
    }
  };

  const handleFarmPinMoved = async (lat: number, lng: number) => {
    cancelOngoingGps();
    setDetectingGps(false);
    setResolvingPin(true);
    setGpsAlert(null);
    setShowGpsDetails(false);
    try {
      const resolved = await resolveCoordinatesToLocation(lat, lng, { method: 'map_pin' });
      onLocationVerified(resolved);
    } catch {
      setGpsAlert({
        code: 'reverse_geocode_failed',
        title: 'Could not identify map point',
        message:
          'Unable to verify the selected map point. Please try again or enter your village/city manually.',
      });
    } finally {
      setResolvingPin(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!queryInput.trim() || !userLocation) return;
    setSelectedDealer(null);
    setRouteSummary(null);
    setActiveQuery(queryInput.trim());
    setSearchNonce((n) => n + 1);
  };

  return (
    <div className="space-y-7">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0F1F16] tracking-tight">
          Nearby Fertilizer Shops &amp; Agro Dealers
        </h1>
        <p className="text-base text-[#2B3E33] mt-1.5 leading-relaxed">
          Verify your farm location via GPS, manual village search, or map pin to discover real nearby fertilizer shops and driving directions.
        </p>
      </div>

      {/* Transparency Banner */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#F4EFE8] border border-[#D9C8B2] text-sm sm:text-[15px] text-[#3F2D1C] flex items-start gap-3 leading-relaxed">
        <AlertCircle className="w-5 h-5 text-[#7D552F] shrink-0 mt-0.5" />
        <div>
          <strong>Verified Location Policy:</strong> All shop listings come directly from live Google
          Maps Places results centered on your verified farm coordinates. AgriNexcus never invents dealer
          addresses, stock availability, or retail fertilizer prices — please call the dealer to confirm
          Urea/DAP/MOP stock before visiting.
        </div>
      </div>

      {/* Farm Location Controls (GPS + Manual Village/City Selection) */}
      <div className="p-5 rounded-2xl bg-white border border-[#CFDCD4] space-y-4">
        <div className="flex flex-col md:flex-row md:items-center gap-3.5">
          <button
            type="button"
            onClick={() => void handleUseMyLocation()}
            disabled={detectingGps || resolvingPin || resolvingManual}
            className="px-5 py-3 rounded-xl bg-[#1B5E3A] hover:bg-[#144A2C] text-white text-[15px] font-bold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap min-h-[46px] disabled:opacity-60"
          >
            {detectingGps ? (
              <Loader2 className="w-5 h-5 animate-spin shrink-0" />
            ) : (
              <LocateFixed className="w-5 h-5 shrink-0" />
            )}
            <span>
              {detectingGps
                ? gpsStatusMsg || 'Detecting GPS...'
                : 'Auto Detect'}
            </span>
          </button>

          <form
            onSubmit={(e) => void handleManualLocationSubmit(e)}
            className="flex-1 flex flex-col sm:flex-row gap-2.5"
          >
            <div className="flex-1 relative">
              <Search className="w-5 h-5 text-[#3B5245] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                ref={manualInputRef}
                type="text"
                value={manualLocationInput}
                onChange={(e) => setManualLocationInput(e.target.value)}
                placeholder="Enter your village, city, or district (e.g., Warangal, Guntur, Nashik)..."
                className="w-full pl-11 pr-4 py-3 rounded-xl border border-[#B5C8BC] text-base text-[#0F1F16] min-h-[46px] bg-[#FAFDFB] focus:outline-none focus:border-[#1B5E3A]"
              />
            </div>
            <button
              type="submit"
              disabled={resolvingManual || !manualLocationInput.trim()}
              className="px-5 py-3 rounded-xl border-2 border-[#1B5E3A] bg-[#EAF4EE] hover:bg-[#D7EBDF] text-[#0A2E1B] text-[15px] font-bold cursor-pointer whitespace-nowrap min-h-[46px] disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              {resolvingManual && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Set Location</span>
            </button>
          </form>
        </div>

        {/* Dealer Keyword Filter (shown once a verified location is active) */}
        {isVerified && (
          <form
            onSubmit={handleSearchSubmit}
            className="pt-3.5 border-t border-[#E4EDE7] flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
          >
            <div className="flex-1 relative">
              <Search className="w-4 h-4 text-[#3B5245] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder="Filter dealers (e.g., Urea fertilizer shop, seeds store, soil testing lab)..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#C7DBD0] text-sm text-[#0F1F16] min-h-[42px]"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-[#0E4A29] hover:bg-[#0A361E] text-white text-sm font-semibold cursor-pointer whitespace-nowrap min-h-[42px]"
            >
              Search Dealers
            </button>
          </form>
        )}
      </div>

      {/* Clear, Specific GPS Notice & Actionable Instructions */}
      {gpsAlert && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[#F4F9F6] border border-[#BFD7C8] space-y-3">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#144A2C] shrink-0 mt-0.5" />
            <div className="space-y-1.5 min-w-0">
              <div className="text-[15px] font-extrabold text-[#07170F] leading-snug">
                {gpsAlert.title}
              </div>
              <p className="text-sm sm:text-[15px] font-medium text-[#1D3528] leading-relaxed">
                {gpsAlert.message}
              </p>
              {gpsAlert.steps && gpsAlert.steps.length > 0 && (
                <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-[#244031] leading-relaxed pt-0.5">
                  {gpsAlert.steps.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 pl-8">
            <button
              type="button"
              onClick={() => void handleUseMyLocation()}
              disabled={detectingGps}
              className="px-4 py-2 rounded-xl bg-[#1B5E3A] hover:bg-[#144A2C] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Retry GPS</span>
            </button>
            <button
              type="button"
              onClick={() => {
                cancelOngoingGps();
                setDetectingGps(false);
                setGpsStatusMsg('');
                setTimeout(() => manualInputRef.current?.focus(), 30);
              }}
              className="px-4 py-2 rounded-xl bg-white hover:bg-[#EAF4EE] text-[#0E4A29] border border-[#B7CCC0] text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <Search className="w-4 h-4" />
              <span>Select Location Manually</span>
            </button>
            {gpsAlert.technicalDetails && (
              <button
                type="button"
                onClick={() => setShowGpsDetails((v) => !v)}
                className="ml-auto text-xs font-semibold text-[#3B5948] hover:text-[#0E4A29] inline-flex items-center gap-1 cursor-pointer"
              >
                <span>{showGpsDetails ? 'Hide details' : 'Technical details'}</span>
                {showGpsDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>
          {gpsAlert.technicalDetails && showGpsDetails && (
            <div className="ml-8 p-3 rounded-lg bg-white border border-[#D4E4DA] text-xs text-[#2B4638] leading-relaxed">
              {gpsAlert.technicalDetails}
            </div>
          )}
        </div>
      )}

      {/* Active Farm Location Summary */}
      {isVerified && (
        <div className="p-4 rounded-2xl bg-[#F4F9F6] border border-[#CFE0D6] flex flex-wrap items-center justify-between gap-3 text-sm">
          <div className="flex items-center gap-2.5 text-[#0A2E1B] font-bold">
            <CheckCircle2 className="w-5 h-5 text-[#1B5E3A] shrink-0" />
            <span>
              Verified Farm Location:{' '}
              {[verifiedLocation.cityOrVillage, verifiedLocation.district, verifiedLocation.state]
                .filter((part, idx, arr) => Boolean(part) && arr.indexOf(part) === idx)
                .join(', ')}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm font-mono tabular-nums text-[#244031]">
            <span>
              {verifiedLocation.lat.toFixed(5)}, {verifiedLocation.lng.toFixed(5)}
            </span>
            {verifiedLocation.detectionMethod === 'gps' &&
              verifiedLocation.accuracyMeters != null &&
              verifiedLocation.accuracyMeters <= MAX_VERIFIED_GPS_ACCURACY_METERS && (
                <span className="font-sans font-bold text-[#0E4A29]">
                  GPS {formatAccuracyMeters(verifiedLocation.accuracyMeters)}
                </span>
              )}
            <span className="font-sans font-medium text-[#2B4638]">
              {resolvingPin ? 'Updating farm pin...' : 'Click map or drag pin to adjust'}
            </span>
          </div>
        </div>
      )}

      {!mapsApiKey ? (
        <div className="p-9 rounded-2xl bg-white border border-[#CFDCD4] text-center space-y-3">
          <MapPin className="w-8 h-8 text-[#7D552F] mx-auto" />
          <div className="text-lg font-bold text-[#0F1F16]">Google Maps API Key Not Active</div>
          <p className="text-base text-[#2B3E33] max-w-lg mx-auto leading-relaxed">
            Configure <code className="font-mono">VITE_GOOGLE_MAPS_API_KEY</code> in your environment
            secrets to activate live nearby fertilizer dealer discovery and driving routes.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Interactive Google Map */}
          <div className="lg:col-span-7 rounded-2xl bg-white border border-[#CFDCD4] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#CFDCD4] flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-[#2B3E33]">
              <span>
                {isVerified
                  ? `Search Area: ${locationLabel}`
                  : 'Tap anywhere on the map or use GPS / village search above'}
              </span>
              {routeSummary && (
                <span className="font-semibold text-[#144A2C] font-mono tabular-nums">
                  Route to {routeSummary.destinationName}: {routeSummary.distanceText} · {routeSummary.durationText}
                </span>
              )}
            </div>
            <div className="h-[460px] sm:h-[500px] w-full notranslate">
              <APIProvider apiKey={mapsApiKey} region="IN" language="en">
                <FertilizerMapWorkspace
                  userLocation={userLocation}
                  searchQuery={activeQuery}
                  searchNonce={searchNonce}
                  selectedDealer={selectedDealer}
                  onSelectDealer={setSelectedDealer}
                  dealers={dealers}
                  onDealersLoaded={setDealers}
                  onRouteComputed={setRouteSummary}
                  onStatusChange={setStatus}
                  onFarmPinMoved={(lat, lng) => void handleFarmPinMoved(lat, lng)}
                />
              </APIProvider>
            </div>
          </div>

          {/* Dealer Directory List */}
          <div className="lg:col-span-5 rounded-2xl bg-white border border-[#CFDCD4] p-6 space-y-4 lg:max-h-[560px] lg:overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base sm:text-lg font-bold text-[#0F1F16]">
                Discovered Dealers ({dealers.length})
              </h2>
              {status.loading && (
                <span className="text-sm font-medium text-[#2B3E33]">Searching Maps...</span>
              )}
            </div>

            {status.error && (
              <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#F5A8A8] text-sm text-[#991B1B] font-medium">
                {status.error}
              </div>
            )}

            {!isVerified ? (
              <div className="py-10 px-4 text-center space-y-3 rounded-xl bg-[#F8FBF9] border border-dashed border-[#BFD7C8]">
                <MapPin className="w-7 h-7 text-[#1B5E3A] mx-auto" />
                <p className="text-sm sm:text-[15px] font-semibold text-[#0F1F16]">
                  Verify your farm location to find nearby fertilizer shops
                </p>
                <p className="text-xs sm:text-sm text-[#2B4638] leading-relaxed">
                  Click <strong>Auto Detect</strong>, enter your village/city above, or tap your location on the map.
                </p>
              </div>
            ) : !status.loading && dealers.length === 0 && !status.error ? (
              <p className="text-sm sm:text-[15px] text-[#2B3E33] py-8 text-center">
                No dealers found for this query. Try entering a nearby town or district name.
              </p>
            ) : null}

            <div className="divide-y divide-[#E1EAE4]">
              {dealers.map((dealer) => {
                const isSelected = selectedDealer?.id === dealer.id;
                const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${dealer.location.lat},${dealer.location.lng}`;
                return (
                  <div
                    key={dealer.id}
                    className={`py-4 first:pt-1 transition-colors ${
                      isSelected ? 'bg-[#EAF4EE] px-4 rounded-xl my-1 border border-[#BBD6C6]' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setSelectedDealer(dealer)}
                        className="text-left cursor-pointer min-w-0"
                      >
                        <div className="text-base font-bold text-[#0F1F16] hover:text-[#1B5E3A] leading-snug">
                          {dealer.name}
                        </div>
                        <div className="text-sm text-[#2B3E33] mt-1 leading-relaxed">{dealer.address}</div>
                      </button>
                      {dealer.rating != null && (
                        <div className="text-sm font-mono tabular-nums font-bold text-[#0F1F16] shrink-0">
                          {dealer.rating.toFixed(1)}★
                          {dealer.userRatingCount ? ` (${dealer.userRatingCount})` : ''}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-4 mt-3 text-sm">
                      <button
                        type="button"
                        onClick={() => setSelectedDealer(dealer)}
                        className="font-semibold text-[#144A2C] hover:underline flex items-center gap-1.5 cursor-pointer"
                      >
                        <Navigation className="w-4 h-4 shrink-0" />
                        <span>Show Route on Map</span>
                      </button>

                      {dealer.phone && (
                        <a
                          href={`tel:${dealer.phone.replace(/[^+\d]/g, '')}`}
                          className="text-[#2B3E33] hover:text-[#0F1F16] flex items-center gap-1.5 font-mono font-medium"
                        >
                          <Phone className="w-4 h-4 shrink-0" />
                          <span>{dealer.phone}</span>
                        </a>
                      )}

                      <a
                        href={dealer.googleMapsUri || directionsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#2B3E33] hover:text-[#0F1F16] font-semibold flex items-center gap-1.5"
                      >
                        <ExternalLink className="w-4 h-4 shrink-0" />
                        <span>Directions</span>
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
