import React, { useEffect, useState } from 'react';
import { Package, MapPin, AlertCircle, CheckCircle2, CloudSun, Crosshair } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { MAX_VERIFIED_GPS_ACCURACY_METERS, formatAccuracyMeters } from '../lib/preciseGps';
import VerifiedLocationMap from './VerifiedLocationMap';
import type {
  CropProfile,
  FertilizerPlan,
  HistoryOverview,
  NavSection,
  ResolvedLocationProfile,
  UserProfile,
} from '../types';

interface FertilizerViewProps {
  user: UserProfile;
  history: HistoryOverview | null;
  verifiedLocation: ResolvedLocationProfile | null;
  onLocationVerified: (loc: ResolvedLocationProfile) => void;
  onNavigate: (section: NavSection) => void;
}

interface LocationFertilizerAdvisory {
  locationLabel: string;
  lat: number;
  lng: number;
  temperatureC: number | null;
  humidityPct: number | null;
  precipitationMm: number | null;
  windKmh: number | null;
  applicationAdvice: string;
}

export default function FertilizerView({
  user,
  history,
  verifiedLocation,
  onLocationVerified,
  onNavigate,
}: FertilizerViewProps) {
  const latestLab = history?.soilAnalyses.find((s) => s.source_type !== 'image_preliminary') || null;
  const [crops, setCrops] = useState<CropProfile[]>([]);
  const [selectedCrop, setSelectedCrop] = useState('Paddy (Rice)');
  const [areaAcres, setAreaAcres] = useState(String(user.farm_size_acres || 2.5));
  const [ph, setPh] = useState(latestLab?.ph != null ? String(latestLab.ph) : '6.5');
  const [n, setN] = useState(latestLab?.nitrogen_kg_ha != null ? String(Math.round(latestLab.nitrogen_kg_ha)) : '240');
  const [p, setP] = useState(latestLab?.phosphorus_kg_ha != null ? String(latestLab.phosphorus_kg_ha) : '12');
  const [k, setK] = useState(latestLab?.potassium_kg_ha != null ? String(Math.round(latestLab.potassium_kg_ha)) : '170');
  const [oc, setOc] = useState(latestLab?.organic_carbon_pct != null ? String(latestLab.organic_carbon_pct) : '0.48');
  const [ec, setEc] = useState(latestLab?.ec_ds_m != null ? String(latestLab.ec_ds_m) : '0.75');

  const [plan, setPlan] = useState<FertilizerPlan | null>(null);
  const [locationAdvisory, setLocationAdvisory] = useState<LocationFertilizerAdvisory | null>(null);
  const [loading, setLoading] = useState(false);
  const [showLocationEditor, setShowLocationEditor] = useState(false);

  const vLat = verifiedLocation?.lat ?? null;
  const vLng = verifiedLocation?.lng ?? null;
  const vLabel = verifiedLocation?.locationLabel ?? '';

  const fetchPlan = async (cropOverride?: string, locOverride?: ResolvedLocationProfile | null) => {
    setLoading(true);
    try {
      const activeLoc = locOverride !== undefined ? locOverride : verifiedLocation;
      const res = await apiRequest<{
        plan: FertilizerPlan;
        locationAdvisory?: LocationFertilizerAdvisory | null;
      }>('/api/fertilizers/calculate', {
        method: 'POST',
        body: {
          cropName: cropOverride || selectedCrop,
          areaAcres: Number(areaAcres) || 1,
          soil: {
            ph: ph.trim() === '' ? null : Number(ph),
            nitrogen_kg_ha: n.trim() === '' ? null : Number(n),
            phosphorus_kg_ha: p.trim() === '' ? null : Number(p),
            potassium_kg_ha: k.trim() === '' ? null : Number(k),
            organic_carbon_pct: oc.trim() === '' ? null : Number(oc),
            ec_ds_m: ec.trim() === '' ? null : Number(ec),
          },
          location: activeLoc
            ? {
                lat: activeLoc.lat,
                lng: activeLoc.lng,
                locationLabel: activeLoc.locationLabel,
                district: activeLoc.district,
                state: activeLoc.state,
              }
            : undefined,
        },
      });
      setPlan(res.plan);
      setLocationAdvisory(res.locationAdvisory ?? null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    apiRequest<{ crops: CropProfile[] }>('/api/crops/catalog')
      .then((res) => {
        setCrops(res.crops);
        if (res.crops.length > 0) {
          setSelectedCrop(res.crops[0].name);
          void fetchPlan(res.crops[0].name);
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-evaluate live weather application timing whenever verified coordinates change
  useEffect(() => {
    if (vLat == null || vLng == null || !plan) return;
    void fetchPlan(selectedCrop, verifiedLocation);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vLat, vLng, vLabel]);

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl leading-snug font-bold text-[#0F1F16] tracking-tight">
            Fertilizer Recommendations &amp; Dosage Calculator
          </h1>
          <p className="text-base text-[#2B3E33] mt-1.5 leading-relaxed">
            Computes crop-specific fertilizer quantities adjusted for your verified soil NPK and live local weather conditions using ICAR guidelines.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('nearby-shops')}
          className="px-4 py-2.5 rounded-lg bg-[#1B5E3A] hover:bg-[#144A2C] text-white text-sm font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <MapPin className="w-4 h-4" />
          <span>Find Nearby Fertilizer Dealers</span>
        </button>
      </div>

      {/* Verified Farm Location Bar + Optional Interactive Map Adjustment */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#F4F9F6] border border-[#CFE0D6] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#E2F1E8] border border-[#C1DEC9] text-[#0E4A29] flex items-center justify-center shrink-0">
              <Crosshair className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#244031]">
                {verifiedLocation
                  ? 'Verified Farm Location for Fertilizer Timing & Dealers'
                  : 'Farm Location for Fertilizer Timing & Dealers'}
              </div>
              <div className="text-base font-extrabold text-[#07170F] mt-0.5 break-words">
                {verifiedLocation
                  ? verifiedLocation.locationLabel
                  : 'No farm location verified yet'}
              </div>
              {verifiedLocation ? (
                <div className="text-xs font-mono tabular-nums text-[#2B4638] mt-0.5">
                  {verifiedLocation.lat.toFixed(5)}, {verifiedLocation.lng.toFixed(5)}
                  {verifiedLocation.detectionMethod === 'gps' &&
                  verifiedLocation.accuracyMeters != null &&
                  verifiedLocation.accuracyMeters <= MAX_VERIFIED_GPS_ACCURACY_METERS
                    ? ` · GPS ${formatAccuracyMeters(verifiedLocation.accuracyMeters)}`
                    : ''}
                </div>
              ) : (
                <div className="text-xs text-[#2B4638] mt-0.5">
                  Detect GPS or enter your village/city to check local rainfall and wind conditions before fertilizer application.
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowLocationEditor((v) => !v)}
            className="px-4 py-2.5 rounded-xl border border-[#B7CCC0] bg-white hover:bg-[#EAF4EE] text-[#0E4A29] text-sm font-bold cursor-pointer shrink-0"
          >
            {showLocationEditor
              ? 'Hide Location Map'
              : verifiedLocation
              ? 'Change Location'
              : 'Verify Location'}
          </button>
        </div>

        {showLocationEditor && (
          <VerifiedLocationMap
            location={verifiedLocation}
            onLocationVerified={(loc) => {
              onLocationVerified(loc);
              void fetchPlan(selectedCrop, loc);
            }}
            mapHeightClass="h-[260px]"
            compact
            title="Verify Farm Coordinates for Fertilizer Timing"
            subtitle="Retry high-accuracy GPS or pin your exact village to check local rainfall and wind conditions before applying Urea or foliar sprays."
          />
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void fetchPlan();
        }}
        className="p-6 rounded-2xl bg-white border border-[#CFDCD4] space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="sm:col-span-2 lg:col-span-1">
            <label className="block text-sm font-medium text-[#0F1F16] mb-1">Target Crop</label>
            <select
              value={selectedCrop}
              onChange={(e) => setSelectedCrop(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] bg-white text-sm"
            >
              {crops.map((c) => (
                <option key={c.name} value={c.name}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-[#0F1F16] mb-1">Plot Area (Acres)</label>
            <input
              type="number"
              step="0.1"
              min="0.1"
              value={areaAcres}
              onChange={(e) => setAreaAcres(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#0F1F16] mb-1">Lab pH</label>
            <input
              type="number"
              step="0.1"
              value={ph}
              onChange={(e) => setPh(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#0F1F16] mb-1">Organic Carbon (%)</label>
            <input
              type="number"
              step="0.01"
              value={oc}
              onChange={(e) => setOc(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#0F1F16] mb-1">Lab N (kg/ha)</label>
            <input
              type="number"
              value={n}
              onChange={(e) => setN(e.target.value)}
              placeholder="Optional"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#0F1F16] mb-1">Lab P (kg/ha)</label>
            <input
              type="number"
              step="0.5"
              value={p}
              onChange={(e) => setP(e.target.value)}
              placeholder="Optional"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#0F1F16] mb-1">Lab K (kg/ha)</label>
            <input
              type="number"
              value={k}
              onChange={(e) => setK(e.target.value)}
              placeholder="Optional"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#0F1F16] mb-1">Salinity EC (dS/m)</label>
            <input
              type="number"
              step="0.05"
              value={ec}
              onChange={(e) => setEc(e.target.value)}
              placeholder="Optional"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="px-5 py-2.5 rounded-lg bg-[#1B5E3A] hover:bg-[#144A2C] text-white text-sm font-semibold cursor-pointer"
        >
          {loading ? 'Calculating Schedule...' : 'Calculate Crop-Specific Fertilizer Plan'}
        </button>
      </form>

      {plan && (
        <div className="space-y-5">
          {/* Live Verified-Coordinate Weather Application Timing Advisory */}
          {locationAdvisory && (
            <div className="p-4 sm:p-5 rounded-xl bg-white border border-[#BDD1C5] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#E2F1E8] text-[#0E4A29] flex items-center justify-center shrink-0">
                  <CloudSun className="w-5 h-5" />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="text-sm font-extrabold text-[#07170F]">
                    Field Application Timing — {locationAdvisory.locationLabel}
                  </div>
                  <p className="text-sm text-[#1D3528] leading-relaxed">
                    {locationAdvisory.applicationAdvice}
                  </p>
                </div>
              </div>
              {locationAdvisory.temperatureC != null && (
                <div className="flex flex-wrap gap-3 text-xs font-mono tabular-nums font-bold text-[#144A2C] shrink-0">
                  <span>{Math.round(locationAdvisory.temperatureC)}°C</span>
                  {locationAdvisory.humidityPct != null && <span>{locationAdvisory.humidityPct}% RH</span>}
                  {locationAdvisory.precipitationMm != null && <span>Rain: {locationAdvisory.precipitationMm} mm</span>}
                  {locationAdvisory.windKmh != null && <span>Wind: {locationAdvisory.windKmh} km/h</span>}
                </div>
              )}
            </div>
          )}

          {/* Confidence & Adjustment Summary */}
          <div
            className={`p-4 rounded-xl border text-sm flex items-start gap-3 ${
              plan.hasLabNPK
                ? 'bg-[#F2F8F4] border-[#CFE3D6] text-[#144A2C]'
                : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
            }`}
          >
            {plan.hasLabNPK ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <div className="font-semibold">{plan.confidenceNote}</div>
              <div>{plan.adjustmentsApplied.join(' · ')}</div>
            </div>
          </div>

          {/* Product Dosage Table */}
          <div className="p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4]">
            <div className="flex items-center gap-2 mb-4">
              <Package className="w-4 h-4 text-[#1B5E3A]" />
              <h2 className="text-lg sm:text-xl font-bold leading-snug text-[#0F1F16]">
                Recommended Fertilizer Schedule — {plan.cropName} ({plan.areaAcres} Acres)
              </h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-[15px] border-collapse min-w-[660px]">
                <thead>
                  <tr className="border-b border-[#CFDCD4] text-sm text-[#2B3E33]">
                    <th className="py-2.5 pr-4 font-medium">Fertilizer Product</th>
                    <th className="py-2.5 px-3 font-medium text-right">Per Acre (kg)</th>
                    <th className="py-2.5 px-3 font-medium text-right">Total ({plan.areaAcres} ac)</th>
                    <th className="py-2.5 pl-4 font-medium">Application Timing &amp; Safety</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DFEAE3]">
                  {plan.products.map((prod) => (
                    <tr key={prod.fertilizer}>
                      <td className="py-3.5 pr-4 align-top">
                        <div className="font-semibold text-[#0F1F16]">{prod.fertilizer}</div>
                        <div className="text-sm text-[#2B3E33] mt-0.5">{prod.nutrientSupplied}</div>
                      </td>
                      <td className="py-3.5 px-3 text-right align-top font-mono tabular-nums font-semibold text-[#0F1F16]">
                        {prod.quantityKgPerAcre} kg
                      </td>
                      <td className="py-3.5 px-3 text-right align-top font-mono tabular-nums font-bold text-[#1B5E3A]">
                        {prod.totalQuantityKg} kg
                      </td>
                      <td className="py-3.5 pl-4 align-top text-sm text-[#24382C] space-y-1">
                        <div>{prod.applicationTiming}</div>
                        <div className="text-[#7A512A]">Precaution: {prod.precaution}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Organic & Soil Amendment Guidance */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="p-6 rounded-2xl bg-white border border-[#CFDCD4]">
              <h3 className="text-lg font-bold leading-snug text-[#0F1F16] mb-2.5">
                Organic Manure &amp; Biofertilizers
              </h3>
              <ul className="list-disc pl-5 space-y-1.5 text-sm text-[#24382C] leading-relaxed">
                {plan.organicRecommendations.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>

            <div className="p-6 rounded-2xl bg-white border border-[#CFDCD4]">
              <h3 className="text-lg font-bold leading-snug text-[#0F1F16] mb-2.5">
                Soil Reclamation Amendments (pH / Salinity)
              </h3>
              {plan.amendmentRecommendations.length > 0 ? (
                <ul className="list-disc pl-5 space-y-1.5 text-sm text-[#92400E] leading-relaxed">
                  {plan.amendmentRecommendations.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-[#144A2C]">
                  Your pH and salinity readings do not require chemical lime or gypsum reclamation at this time.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
