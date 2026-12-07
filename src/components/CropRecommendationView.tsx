import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sprout,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  Droplets,
  Calendar,
  Search,
  TrendingUp,
  TrendingDown,
  Minus,
  BarChart3,
  LineChart as LineChartIcon,
  IndianRupee,
  CloudSun,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  Info,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from 'recharts';
import { apiRequest } from '../lib/api';
import { resolveQueryToLocation } from '../lib/preciseGps';
import VerifiedLocationMap from './VerifiedLocationMap';
import {
  formatLocalizedMonth,
  getCropRecChartLabels,
  getLocalizedCropName,
  getShortLocalizedCropName,
} from '../i18n/cropRecommendationI18n';
import type {
  CropProfile,
  CropSuitabilityEvaluation,
  FertilizerPlan,
  HistoryOverview,
  LanguageCode,
  ResolvedLocationProfile,
  UserProfile,
} from '../types';

interface Props {
  user: UserProfile;
  history: HistoryOverview | null;
  language: LanguageCode;
  verifiedLocation: ResolvedLocationProfile | null;
  onLocationVerified: (loc: ResolvedLocationProfile) => void;
  onDataUpdated: () => Promise<void>;
}

const SOIL_TEXTURES = ['Loam', 'Clay Loam', 'Sandy Loam', 'Black Cotton', 'Red Loam', 'Alluvial', 'Clay', 'Sandy'];
const CLIMATE_ZONES = ['Semi-Arid', 'Tropical Humid', 'Subtropical', 'Coastal', 'Arid', 'Temperate'];
const WATER_LEVELS: Array<'Low' | 'Moderate' | 'High'> = ['Low', 'Moderate', 'High'];

const QUICK_FARM_HUBS = [
  { label: 'Davanagere, Karnataka', query: 'Davanagere' },
  { label: 'Guntur, Andhra Pradesh', query: 'Guntur' },
  { label: 'Indore, Madhya Pradesh', query: 'Indore' },
  { label: 'Jaipur, Rajasthan', query: 'Jaipur' },
  { label: 'Ludhiana, Punjab', query: 'Ludhiana' },
  { label: 'Nashik, Maharashtra', query: 'Nashik' },
  { label: 'Rajkot, Gujarat', query: 'Rajkot' },
  { label: 'Thanjavur, Tamil Nadu', query: 'Thanjavur' },
  { label: 'Warangal, Telangana', query: 'Warangal' },
];

function formatINR(amount: number): string {
  const abs = Math.abs(Math.round(amount));
  const formatted = abs.toLocaleString('en-IN');
  return amount < 0 ? `-₹${formatted}` : `₹${formatted}`;
}

function formatCompactINR(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `${sign}₹${Math.round(abs / 1000)}k`;
  return `${sign}₹${Math.round(abs)}`;
}

export const CropRecommendationView: React.FC<Props> = ({
  user,
  history,
  language,
  verifiedLocation,
  onLocationVerified,
  onDataUpdated,
}) => {
  const latestSoil = history?.soilAnalyses?.[0];
  const chartLabels = useMemo(() => getCropRecChartLabels(language), [language]);
  const priceChartRef = useRef<HTMLDivElement | null>(null);
  const lastSyncedLocKeyRef = useRef<string>('');

  // Location & area state
  const [resolvedLocation, setResolvedLocation] = useState<ResolvedLocationProfile | null>(
    verifiedLocation
  );
  const [selectingHub, setSelectingHub] = useState<string | null>(null);
  const [locationError, setLocationError] = useState('');
  const [areaAcres, setAreaAcres] = useState(String(user.farm_size_acres || 2));

  // Soil & agro-climate parameters
  const [soilTexture, setSoilTexture] = useState(latestSoil?.soil_texture || 'Red Loam');
  const [climateZone, setClimateZone] = useState(latestSoil?.climate_zone || 'Semi-Arid');
  const [waterAvailability, setWaterAvailability] = useState<'Low' | 'Moderate' | 'High'>(
    (latestSoil?.water_availability as 'Low' | 'Moderate' | 'High') || 'Moderate'
  );
  const [ph, setPh] = useState(latestSoil?.ph != null ? String(latestSoil.ph) : '6.8');
  const [nitrogen, setNitrogen] = useState(latestSoil?.nitrogen_kg_ha != null ? String(latestSoil.nitrogen_kg_ha) : '');
  const [phosphorus, setPhosphorus] = useState(latestSoil?.phosphorus_kg_ha != null ? String(latestSoil.phosphorus_kg_ha) : '');
  const [potassium, setPotassium] = useState(latestSoil?.potassium_kg_ha != null ? String(latestSoil.potassium_kg_ha) : '');
  const [organicCarbon, setOrganicCarbon] = useState(latestSoil?.organic_carbon_pct != null ? String(latestSoil.organic_carbon_pct) : '');
  const [ec, setEc] = useState(latestSoil?.ec_ds_m != null ? String(latestSoil.ec_ds_m) : '');
  const [showSoilFilters, setShowSoilFilters] = useState(false);

  // Recommendation & chart state
  const [catalog, setCatalog] = useState<CropProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [recommendations, setRecommendations] = useState<{
    region: string;
    state?: string;
    areaAcres?: number;
    recommended: CropSuitabilityEvaluation[];
    needsImprovement: CropSuitabilityEvaluation[];
    avoid: CropSuitabilityEvaluation[];
  } | null>(null);

  const [selectedPriceCropName, setSelectedPriceCropName] = useState<string>('');
  const [expandedCostCrop, setExpandedCostCrop] = useState<string | null>(null);
  const [activeBucketTab, setActiveBucketTab] = useState<'recommended' | 'needs_improvement' | 'avoid'>('recommended');

  // "Should I Grow This Crop?" state
  const [selectedCrop, setSelectedCrop] = useState('Paddy (Rice)');
  const [checkingCrop, setCheckingCrop] = useState(false);
  const [shouldGrowResult, setShouldGrowResult] = useState<{
    evaluation: CropSuitabilityEvaluation;
    fertilizerPlan: FertilizerPlan;
  } | null>(null);

  const parsedAreaAcres = useMemo(() => {
    const n = Number(areaAcres);
    return Number.isFinite(n) && n >= 0.25 && n <= 500 ? n : 1;
  }, [areaAcres]);

  // Run recommendation request with explicit override values so auto-location updates are immediate
  async function runRecommendations(overrides?: {
    region?: string;
    state?: string;
    soilTexture?: string;
    climateZone?: string;
    waterAvailability?: 'Low' | 'Moderate' | 'High';
    areaAcres?: number;
    silentHistory?: boolean;
  }) {
    const targetRegion = overrides?.region ?? resolvedLocation?.locationLabel ?? '';
    const targetState = overrides?.state ?? resolvedLocation?.state ?? '';
    if (!targetRegion) {
      setLocationError('Please detect your location with GPS or select your village/city above first.');
      return;
    }

    setError('');
    setLoading(true);
    try {
      const targetTexture = overrides?.soilTexture ?? soilTexture;
      const targetClimate = overrides?.climateZone ?? climateZone;
      const targetWater = overrides?.waterAvailability ?? waterAvailability;
      const targetArea = overrides?.areaAcres ?? parsedAreaAcres;

      const data = await apiRequest<{
        region: string;
        state: string;
        areaAcres: number;
        recommended: CropSuitabilityEvaluation[];
        needsImprovement: CropSuitabilityEvaluation[];
        avoid: CropSuitabilityEvaluation[];
      }>('/api/crops/recommend', {
        method: 'POST',
        body: {
          soil_texture: targetTexture,
          climate_zone: targetClimate,
          water_availability: targetWater,
          region: targetRegion,
          state: targetState,
          areaAcres: targetArea,
          ph: ph === '' ? null : Number(ph),
          nitrogen_kg_ha: nitrogen === '' ? null : Number(nitrogen),
          phosphorus_kg_ha: phosphorus === '' ? null : Number(phosphorus),
          potassium_kg_ha: potassium === '' ? null : Number(potassium),
          organic_carbon_pct: organicCarbon === '' ? null : Number(organicCarbon),
          ec_ds_m: ec === '' ? null : Number(ec),
        },
      });
      setRecommendations(data);
      const firstAvailable =
        data.recommended[0]?.crop.name ||
        data.needsImprovement[0]?.crop.name ||
        data.avoid[0]?.crop.name ||
        '';
      setSelectedPriceCropName((prev) => {
        const allNames = [...data.recommended, ...data.needsImprovement, ...data.avoid].map(
          (e) => e.crop.name
        );
        return prev && allNames.includes(prev) ? prev : firstAvailable;
      });
      if (data.recommended.length > 0) {
        setActiveBucketTab('recommended');
      } else if (data.needsImprovement.length > 0) {
        setActiveBucketTab('needs_improvement');
      } else {
        setActiveBucketTab('avoid');
      }
      if (!overrides?.silentHistory) {
        await onDataUpdated();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to calculate location-based crop recommendations.');
    } finally {
      setLoading(false);
    }
  }

  function applyResolvedLocation(
    loc: ResolvedLocationProfile,
    preserveUserLabSoil = false,
    broadcastToApp = true
  ) {
    const key = `${loc.lat.toFixed(5)},${loc.lng.toFixed(5)}|${loc.locationLabel}|${loc.detectionMethod}`;
    lastSyncedLocKeyRef.current = key;
    setResolvedLocation(loc);
    setLocationError('');
    if (broadcastToApp) {
      onLocationVerified(loc);
    }

    const nextClimate = CLIMATE_ZONES.includes(loc.inferredClimateZone)
      ? loc.inferredClimateZone
      : climateZone;
    const nextTexture =
      preserveUserLabSoil && latestSoil?.soil_texture
        ? latestSoil.soil_texture
        : SOIL_TEXTURES.includes(loc.inferredSoilTexture)
        ? loc.inferredSoilTexture
        : soilTexture;
    const nextWater = loc.inferredWaterAvailability || waterAvailability;

    setClimateZone(nextClimate);
    setSoilTexture(nextTexture);
    setWaterAvailability(nextWater);

    void runRecommendations({
      region: loc.locationLabel,
      state: loc.state || loc.locationLabel,
      soilTexture: nextTexture,
      climateZone: nextClimate,
      waterAvailability: nextWater,
      areaAcres: parsedAreaAcres,
      silentHistory: true,
    });
  }

  async function handleSelectQuickHub(query: string) {
    setLocationError('');
    setSelectingHub(query);
    try {
      const res = await resolveQueryToLocation(query);
      if (res.location) {
        applyResolvedLocation(res.location, false, true);
      } else {
        setLocationError('Could not load that agricultural hub. Try another region or pin on the map.');
      }
    } catch (err) {
      setLocationError(
        err instanceof Error ? err.message : 'Unable to resolve agricultural region right now.'
      );
    } finally {
      setSelectingHub(null);
    }
  }

  // Initial load: fetch crop catalog + run recommendations ONLY if a verified location already exists
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const cat = await apiRequest<{ crops: CropProfile[] }>('/api/crops/catalog');
        if (active) setCatalog(cat.crops);
      } catch {
        // Non-blocking
      }

      if (verifiedLocation && active) {
        applyResolvedLocation(verifiedLocation, Boolean(latestSoil?.soil_texture), false);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync automatically if verifiedLocation is updated elsewhere in the app
  const verifiedLocLat = verifiedLocation?.lat ?? null;
  const verifiedLocLng = verifiedLocation?.lng ?? null;
  const verifiedLocLabel = verifiedLocation?.locationLabel ?? '';
  const verifiedLocMethod = verifiedLocation?.detectionMethod ?? '';

  useEffect(() => {
    if (!verifiedLocation || verifiedLocLat == null || verifiedLocLng == null) return;
    const key = `${verifiedLocLat.toFixed(5)},${verifiedLocLng.toFixed(5)}|${verifiedLocLabel}|${verifiedLocMethod}`;
    if (lastSyncedLocKeyRef.current === key) return;
    applyResolvedLocation(verifiedLocation, false, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verifiedLocLat, verifiedLocLng, verifiedLocLabel, verifiedLocMethod]);

  async function handleCheckSpecificCrop() {
    if (!resolvedLocation) {
      setError('Please detect your GPS location or select your village/city above before checking crop suitability.');
      return;
    }
    setCheckingCrop(true);
    setError('');
    try {
      const data = await apiRequest<{
        evaluation: CropSuitabilityEvaluation;
        fertilizerPlan: FertilizerPlan;
      }>('/api/crops/should-i-grow', {
        method: 'POST',
        body: {
          cropName: selectedCrop,
          areaAcres: parsedAreaAcres,
          region: resolvedLocation.locationLabel,
          state: resolvedLocation.state,
          soil: {
            soil_texture: soilTexture,
            climate_zone: climateZone,
            water_availability: waterAvailability,
            ph: ph === '' ? null : Number(ph),
            nitrogen_kg_ha: nitrogen === '' ? null : Number(nitrogen),
            phosphorus_kg_ha: phosphorus === '' ? null : Number(phosphorus),
            potassium_kg_ha: potassium === '' ? null : Number(potassium),
            organic_carbon_pct: organicCarbon === '' ? null : Number(organicCarbon),
            ec_ds_m: ec === '' ? null : Number(ec),
          },
        },
      });
      setShouldGrowResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to evaluate selected crop.');
    } finally {
      setCheckingCrop(false);
    }
  }

  const allEvaluations = useMemo(() => {
    if (!recommendations) return [];
    return [
      ...recommendations.recommended,
      ...recommendations.needsImprovement,
      ...recommendations.avoid,
    ];
  }, [recommendations]);

  // Build comparison bar chart data (top 5 suitable + 1 lower/avoid crop if available for honest profit/loss contrast)
  const comparisonChartData = useMemo(() => {
    if (!recommendations) return [];
    const primary = [
      ...recommendations.recommended,
      ...recommendations.needsImprovement,
    ].slice(0, 5);
    const avoidSample = recommendations.avoid[0];
    const selected = avoidSample && primary.length < 6 ? [...primary, avoidSample] : primary.slice(0, 6);

    return selected
      .filter((item) => Boolean(item.economics))
      .map((item) => {
        const eco = item.economics!;
        return {
          rawName: item.crop.name,
          name: getShortLocalizedCropName(item.crop.name, language),
          fullName: getLocalizedCropName(item.crop.name, language),
          cost: eco.totalCultivationCost,
          revenue: eco.totalExpectedRevenue,
          profit: eco.totalEstimatedProfit,
          yieldTotal: eco.expectedYieldTotal,
          roiPercent: eco.roiPercent,
          isProfitable: eco.isProfitable,
        };
      });
  }, [recommendations, language]);

  const activePriceCropEval = useMemo(() => {
    if (allEvaluations.length === 0) return null;
    return (
      allEvaluations.find((e) => e.crop.name === selectedPriceCropName) ||
      recommendations?.recommended[0] ||
      allEvaluations[0]
    );
  }, [allEvaluations, selectedPriceCropName, recommendations]);

  const historicalPriceChartData = useMemo(() => {
    const eco = activePriceCropEval?.economics;
    if (!eco) return [];
    return eco.historicalPrices.map((pt) => ({
      monthLabel: formatLocalizedMonth(pt.monthIndex, pt.year, language),
      modalPrice: pt.pricePerQuintal,
      minPrice: pt.minPrice,
      maxPrice: pt.maxPrice,
    }));
  }, [activePriceCropEval, language]);

  const bestProfitEval = useMemo(() => {
    const candidates = recommendations?.recommended.length
      ? recommendations.recommended
      : allEvaluations;
    if (candidates.length === 0) return null;
    return [...candidates].sort(
      (a, b) => (b.economics?.totalEstimatedProfit ?? -Infinity) - (a.economics?.totalEstimatedProfit ?? -Infinity)
    )[0];
  }, [recommendations, allEvaluations]);

  function handleInspectPriceChart(cropName: string) {
    setSelectedPriceCropName(cropName);
    priceChartRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function renderEconomicsCard(item: CropSuitabilityEvaluation) {
    const eco = item.economics;
    const isExpanded = expandedCostCrop === item.crop.name;
    const isSelectedForChart = activePriceCropEval?.crop.name === item.crop.name;

    const bucketStyles =
      item.bucket === 'recommended'
        ? {
            border: 'border-[#B8DEC6]',
            scoreBg: 'bg-[#1B5E3A] text-white',
            badgeBg: 'bg-[#EAF4EE] text-[#144A2C]',
          }
        : item.bucket === 'needs_improvement'
        ? {
            border: 'border-[#E6CFA3]',
            scoreBg: 'bg-[#A16207] text-white',
            badgeBg: 'bg-[#FEF3C7] text-[#854D0E]',
          }
        : {
            border: 'border-[#E8BABA]',
            scoreBg: 'bg-[#B91C1C] text-white',
            badgeBg: 'bg-[#FEE2E2] text-[#991B1B]',
          };

    return (
      <div
        key={item.crop.name}
        className={`bg-white border ${bucketStyles.border} rounded-xl p-5 flex flex-col justify-between gap-4 shadow-xs transition-shadow hover:shadow-sm`}
      >
        <div className="space-y-4">
          {/* Card Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center flex-wrap gap-2">
                <h4 className="font-bold text-[#0F1F16] text-lg leading-snug">
                  {language === 'en' ? item.crop.name : getLocalizedCropName(item.crop.name, language)}
                </h4>
                {eco?.isRegionalSpecialty && (
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-[#EAF4EE] text-[#144A2C] border border-[#CFE3D6]">
                    Regional Match
                  </span>
                )}
              </div>
              <p className="text-sm text-[#3A5244] mt-0.5">
                {item.crop.category} • {item.crop.season}
              </p>
            </div>
            <div className={`px-3 py-1.5 rounded-lg text-sm font-mono font-bold tabular-nums shrink-0 ${bucketStyles.scoreBg}`}>
              {item.suitabilityScore}%
            </div>
          </div>

          {/* Crop Agronomic Meta */}
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-[#2B3E33] pb-3 border-b border-[#E7EFEA]">
            <span className="inline-flex items-center gap-1.5">
              <Droplets className="w-4 h-4 text-[#1B5E3A]" />
              <span>Water: {item.crop.waterNeed}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-[#1B5E3A]" />
              <span>{item.crop.durationDays}</span>
            </span>
          </div>

          {/* Financial & Market Economics Grid */}
          {eco && (
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-lg bg-[#F7FAF8] border border-[#DCE7E0]">
                <div className="text-xs font-semibold text-[#3A5244]">Historical Market Price</div>
                <div className="text-base font-bold text-[#0F1F16] font-mono tabular-nums mt-0.5">
                  {formatINR(eco.currentModalPrice)}
                  <span className="text-xs font-sans font-normal text-[#4B6154]"> /qtl</span>
                </div>
                <div className="mt-1 flex items-center gap-1 text-xs font-semibold">
                  {eco.priceTrend === 'Up' ? (
                    <span className="inline-flex items-center gap-0.5 text-[#14532D]">
                      <TrendingUp className="w-3.5 h-3.5" /> +{eco.priceChangePct}% (6m)
                    </span>
                  ) : eco.priceTrend === 'Down' ? (
                    <span className="inline-flex items-center gap-0.5 text-[#B91C1C]">
                      <TrendingDown className="w-3.5 h-3.5" /> {eco.priceChangePct}% (6m)
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-0.5 text-[#4B6154]">
                      <Minus className="w-3.5 h-3.5" /> {eco.priceChangePct >= 0 ? '+' : ''}{eco.priceChangePct}% (6m)
                    </span>
                  )}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#F7FAF8] border border-[#DCE7E0]">
                <div className="text-xs font-semibold text-[#3A5244]">Expected Yield</div>
                <div className="text-base font-bold text-[#0F1F16] font-mono tabular-nums mt-0.5">
                  {eco.expectedYieldPerAcre} <span className="text-xs font-sans font-normal text-[#4B6154]">qtl/acre</span>
                </div>
                <div className="text-xs text-[#3A5244] font-mono tabular-nums mt-1">
                  Total ({eco.areaAcres} ac): {eco.expectedYieldTotal} qtl
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#F7FAF8] border border-[#DCE7E0]">
                <div className="text-xs font-semibold text-[#3A5244]">Cultivation Cost</div>
                <div className="text-base font-bold text-[#0F1F16] font-mono tabular-nums mt-0.5">
                  {formatINR(eco.cultivationCostPerAcre)}
                  <span className="text-xs font-sans font-normal text-[#4B6154]"> /acre</span>
                </div>
                <div className="text-xs text-[#3A5244] font-mono tabular-nums mt-1">
                  Total: {formatINR(eco.totalCultivationCost)}
                </div>
              </div>

              <div
                className={`p-3 rounded-lg border ${
                  eco.isProfitable
                    ? 'bg-[#EAF4EE] border-[#B8DEC6]'
                    : 'bg-[#FEF2F2] border-[#F2C4C4]'
                }`}
              >
                <div
                  className={`text-xs font-semibold ${
                    eco.isProfitable ? 'text-[#144A2C]' : 'text-[#991B1B]'
                  }`}
                >
                  {eco.isProfitable ? 'Estimated Profit' : 'Estimated Loss'}
                </div>
                <div
                  className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
                    eco.isProfitable ? 'text-[#0E4A29]' : 'text-[#B91C1C]'
                  }`}
                >
                  {eco.isProfitable ? '+' : ''}
                  {formatINR(eco.totalEstimatedProfit)}
                </div>
                <div
                  className={`text-xs font-mono tabular-nums mt-1 font-semibold ${
                    eco.isProfitable ? 'text-[#1B5E3A]' : 'text-[#991B1B]'
                  }`}
                >
                  {formatINR(eco.estimatedProfitPerAcre)}/ac • ROI {eco.roiPercent}%
                </div>
              </div>
            </div>
          )}

          {/* Itemized Cultivation Cost Breakdown Toggle */}
          {eco && (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setExpandedCostCrop(isExpanded ? null : item.crop.name)}
                  className="text-xs font-semibold text-[#1B5E3A] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  <span>{isExpanded ? 'Hide Cost Breakdown' : 'View Cost Breakdown'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleInspectPriceChart(item.crop.name)}
                  className={`text-xs font-semibold px-2.5 py-1.5 rounded-lg border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    isSelectedForChart
                      ? 'bg-[#1B5E3A] text-white border-[#1B5E3A]'
                      : 'bg-[#F3F8F5] text-[#144A2C] border-[#C6DDD0] hover:bg-[#E4F0E8]'
                  }`}
                >
                  <LineChartIcon className="w-3.5 h-3.5" />
                  <span>Price History Chart</span>
                </button>
              </div>

              {isExpanded && (
                <div className="mt-2.5 p-3 rounded-lg bg-[#F7FAF8] border border-[#DCE7E0] text-xs space-y-1.5">
                  <div className="font-semibold text-[#0F1F16] mb-1">
                    Estimated Cost Breakdown (per acre)
                  </div>
                  <div className="flex justify-between text-[#2B3E33]">
                    <span>Seeds / Planting Material</span>
                    <span className="font-mono tabular-nums font-semibold">{formatINR(eco.costBreakdownPerAcre.seed)}</span>
                  </div>
                  <div className="flex justify-between text-[#2B3E33]">
                    <span>Fertilizers & Manure</span>
                    <span className="font-mono tabular-nums font-semibold">{formatINR(eco.costBreakdownPerAcre.fertilizer)}</span>
                  </div>
                  <div className="flex justify-between text-[#2B3E33]">
                    <span>Farm Labour & Harvesting</span>
                    <span className="font-mono tabular-nums font-semibold">{formatINR(eco.costBreakdownPerAcre.labour)}</span>
                  </div>
                  <div className="flex justify-between text-[#2B3E33]">
                    <span>Irrigation & Power</span>
                    <span className="font-mono tabular-nums font-semibold">{formatINR(eco.costBreakdownPerAcre.irrigation)}</span>
                  </div>
                  <div className="flex justify-between text-[#2B3E33]">
                    <span>Land Prep & Crop Protection</span>
                    <span className="font-mono tabular-nums font-semibold">{formatINR(eco.costBreakdownPerAcre.other)}</span>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-[#D3E2D9] font-bold text-[#0F1F16]">
                    <span>Expected Revenue ({eco.areaAcres} ac)</span>
                    <span className="font-mono tabular-nums">{formatINR(eco.totalExpectedRevenue)}</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Agronomic Reasons / Warnings */}
          {item.reasonsMatched.length > 0 && (
            <ul className="space-y-1.5 text-sm text-[#1D3126]">
              {item.reasonsMatched.slice(0, 3).map((r, idx) => (
                <li key={idx} className="flex items-start gap-2 leading-snug">
                  <CheckCircle2 className="w-4 h-4 text-[#1B5E3A] shrink-0 mt-0.5" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          )}

          {item.limitingFactors.length > 0 && (
            <div className="pt-2 border-t border-[#E7EFEA] space-y-1.5">
              <div className="text-xs font-bold text-[#9A3412] uppercase tracking-wide">
                Limiting Factors
              </div>
              <ul className="space-y-1 text-sm text-[#7C2D12]">
                {item.limitingFactors.slice(0, 2).map((f, idx) => (
                  <li key={idx} className="leading-snug">• {f}</li>
                ))}
              </ul>
            </div>
          )}

          {item.requiredImprovements.length > 0 && (
            <div className="p-3 rounded-lg bg-[#FFFBEB] border border-[#F3DC9B] text-xs text-[#78350F] space-y-1">
              <div className="font-bold">Before Sowing Action:</div>
              {item.requiredImprovements.slice(0, 2).map((imp, idx) => (
                <p key={idx} className="leading-relaxed">• {imp}</p>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  const displayedBucketItems =
    activeBucketTab === 'recommended'
      ? recommendations?.recommended || []
      : activeBucketTab === 'needs_improvement'
      ? recommendations?.needsImprovement || []
      : recommendations?.avoid || [];

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#0F1F16] font-[var(--font-display)]">
            Location-Based Crop Recommendations
          </h2>
          <p className="text-base text-[#2B3E33] mt-1.5 max-w-3xl leading-relaxed">
            Detect your farm location or choose any village or city to discover suitable crops with historical market prices, cultivation costs, expected yield, and profit/loss charts.
          </p>
        </div>
      </div>

      {/* High-Accuracy GPS, Interactive Map Verification & Farm Parameters */}
      <section className="space-y-5">
        <VerifiedLocationMap
          location={resolvedLocation}
          onLocationVerified={(loc) => applyResolvedLocation(loc, false, true)}
          mapHeightClass="h-[290px] sm:h-[330px]"
          title="Your Verified Farm Location & Interactive Map"
          subtitle="Detect high-accuracy GPS, search your village or district, or click/drag the pin on the map to update crop suitability, yields, and regional market prices."
        />

        {/* Acreage, Quick Hubs, Agro-Climate Summary & Soil Parameter Controls */}
        <div className="bg-white border border-[#BDD1C5] rounded-2xl p-6 sm:p-7 shadow-xs space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-4">
              <label htmlFor="farm-area-acres" className="block text-sm font-bold text-[#13261C] mb-1.5">
                Farm Area (Acres)
              </label>
              <input
                id="farm-area-acres"
                type="number"
                min="0.25"
                max="500"
                step="0.5"
                value={areaAcres}
                onChange={(e) => setAreaAcres(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-[#B7CCC0] text-base font-mono tabular-nums text-[#07170F] bg-[#FAFDFB] focus:outline-none focus:border-[#1B5E3A] min-h-[46px]"
              />
            </div>

            <div className="md:col-span-8 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void runRecommendations()}
                disabled={loading || !resolvedLocation}
                className="flex-1 min-w-[200px] px-5 py-3 rounded-xl bg-[#1B5E3A] hover:bg-[#144A2C] text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer min-h-[46px]"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Sprout className="w-5 h-5" />}
                <span>Update Crops</span>
              </button>
              <button
                type="button"
                onClick={() => setShowSoilFilters((prev) => !prev)}
                className={`px-5 py-3 rounded-xl border text-[15px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer min-h-[46px] ${
                  showSoilFilters
                    ? 'bg-[#EAF4EE] border-[#1B5E3A] text-[#0E4A29]'
                    : 'bg-white border-[#B7CCC0] text-[#13261C] hover:bg-[#F3F8F5]'
                }`}
                title="Customize Soil & Water Parameters"
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span>{showSoilFilters ? 'Hide Soil Filters' : 'Customize Soil & Water'}</span>
              </button>
            </div>
          </div>

          {/* Popular Agricultural Cities / Districts Quick Selector */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold text-[#244031] uppercase tracking-wide">
              Quick Select Agricultural Regions
            </div>
            <div className="flex flex-wrap gap-2">
              {QUICK_FARM_HUBS.map((hub) => {
                const isActive =
                  resolvedLocation?.cityOrVillage.toLowerCase() === hub.query.toLowerCase();
                return (
                  <button
                    key={hub.query}
                    type="button"
                    disabled={selectingHub !== null}
                    onClick={() => void handleSelectQuickHub(hub.query)}
                    className={`px-3.5 py-2 rounded-lg text-sm font-semibold border transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#1B5E3A] text-white border-[#1B5E3A]'
                        : 'bg-[#F7FAF8] text-[#13261C] border-[#CFE0D6] hover:bg-[#EAF4EE] hover:border-[#9EC7B0]'
                    }`}
                  >
                    {selectingHub === hub.query ? 'Loading...' : hub.label}
                  </button>
                );
              })}
            </div>
          </div>

          {locationError && (
            <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#F2C4C4] text-sm text-[#991B1B] font-medium">
              {locationError}
            </div>
          )}

          {/* Agro-Climate, Soil & Verified Weather Summary Strip */}
          {resolvedLocation && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-4 border-t border-[#E3ECE6]">
              <div className="p-4 rounded-xl bg-[#F4F9F6] border border-[#D4E6DB]">
                <div className="text-xs font-bold text-[#244031]">Agro-Climatic Zone</div>
                <div className="text-base font-extrabold text-[#07170F] mt-1 leading-snug">
                  {climateZone}
                </div>
                <div className="text-xs font-medium text-[#2B4638] mt-1">
                  {resolvedLocation.agroClimaticZone}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#F4F9F6] border border-[#D4E6DB]">
                <div className="text-xs font-bold text-[#244031]">Soil &amp; Irrigation Profile</div>
                <div className="text-base font-extrabold text-[#07170F] mt-1 leading-snug">
                  {soilTexture} • pH {ph || '—'}
                </div>
                <div className="text-xs font-medium text-[#2B4638] mt-1">
                  Water Availability: {waterAvailability}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#F4F9F6] border border-[#D4E6DB]">
                <div className="text-xs font-bold text-[#244031] flex items-center gap-1.5">
                  <CloudSun className="w-4 h-4 text-[#1B5E3A]" />
                  <span>Local Weather</span>
                </div>
                {resolvedLocation.weather?.available ? (
                  <>
                    <div className="text-base font-extrabold text-[#07170F] font-mono tabular-nums mt-1">
                      {resolvedLocation.weather.temperatureC != null
                        ? `${resolvedLocation.weather.temperatureC}°C`
                        : '—'}{' '}
                      • {resolvedLocation.weather.humidityPct ?? '—'}% RH
                    </div>
                    <div className="text-xs font-mono tabular-nums font-medium text-[#2B4638] mt-1">
                      3-Day Rain: {resolvedLocation.weather.next3DaysRainMm ?? 0} mm
                    </div>
                  </>
                ) : (
                  <div className="text-sm font-medium text-[#2B4638] mt-1">
                    Using regional seasonal climate baseline
                  </div>
                )}
              </div>
            </div>
          )}

        {/* Expandable Fine-Tune Soil Parameters Panel */}
        {showSoilFilters && (
          <div className="pt-4 border-t border-[#E3ECE6] space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-[#0F1F16]">
                Customize Soil Lab Readings & Irrigation
              </h4>
              <span className="text-xs text-[#4B6154]">
                Pre-filled from your location & latest soil test
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#2B3E33] mb-1">Soil Texture</label>
                <select
                  value={soilTexture}
                  onChange={(e) => setSoilTexture(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#C7DBD0] text-sm bg-white"
                >
                  {SOIL_TEXTURES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#2B3E33] mb-1">Climate Zone</label>
                <select
                  value={climateZone}
                  onChange={(e) => setClimateZone(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#C7DBD0] text-sm bg-white"
                >
                  {CLIMATE_ZONES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#2B3E33] mb-1">Water Availability</label>
                <select
                  value={waterAvailability}
                  onChange={(e) => setWaterAvailability(e.target.value as 'Low' | 'Moderate' | 'High')}
                  className="w-full px-3 py-2 rounded-lg border border-[#C7DBD0] text-sm bg-white"
                >
                  {WATER_LEVELS.map((w) => (
                    <option key={w} value={w}>{w}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#2B3E33] mb-1">Soil pH</label>
                <input
                  type="number"
                  step="0.1"
                  value={ph}
                  onChange={(e) => setPh(e.target.value)}
                  placeholder="6.8"
                  className="w-full px-3 py-2 rounded-lg border border-[#C7DBD0] text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#2B3E33] mb-1">Nitrogen N (kg/ha)</label>
                <input
                  type="number"
                  value={nitrogen}
                  onChange={(e) => setNitrogen(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 rounded-lg border border-[#C7DBD0] text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#2B3E33] mb-1">Phosphorus P (kg/ha)</label>
                <input
                  type="number"
                  value={phosphorus}
                  onChange={(e) => setPhosphorus(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 rounded-lg border border-[#C7DBD0] text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#2B3E33] mb-1">Potassium K (kg/ha)</label>
                <input
                  type="number"
                  value={potassium}
                  onChange={(e) => setPotassium(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 rounded-lg border border-[#C7DBD0] text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#2B3E33] mb-1">EC (dS/m) / OC (%)</label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="0.1"
                    value={ec}
                    onChange={(e) => setEc(e.target.value)}
                    placeholder="EC"
                    className="w-full px-2.5 py-2 rounded-lg border border-[#C7DBD0] text-sm font-mono tabular-nums"
                  />
                  <input
                    type="number"
                    step="0.05"
                    value={organicCarbon}
                    onChange={(e) => setOrganicCarbon(e.target.value)}
                    placeholder="OC%"
                    className="w-full px-2.5 py-2 rounded-lg border border-[#C7DBD0] text-sm font-mono tabular-nums"
                  />
                </div>
              </div>
            </div>
          </div>
        )}
        </div>
      </section>

      {error && (
        <div className="p-4 rounded-xl bg-[#FEF2F2] border border-[#F2C4C4] text-sm text-[#991B1B] font-medium">
          {error}
        </div>
      )}

      {/* Empty State Before Location Verification */}
      {!loading && !recommendations && !resolvedLocation && (
        <div className="bg-white border border-dashed border-[#B7D0C1] rounded-2xl p-8 sm:p-10 text-center space-y-2.5">
          <Sprout className="w-8 h-8 text-[#1B5E3A] mx-auto" />
          <h3 className="text-lg font-extrabold text-[#07170F]">
            Verify your location to view crop recommendations
          </h3>
          <p className="text-sm sm:text-base text-[#2B4638] max-w-2xl mx-auto leading-relaxed">
            Click <strong>Auto Detect</strong>, search your village or city, tap on the map, or choose a quick region above to calculate suitable crops, historical market prices, and estimated profit charts.
          </p>
        </div>
      )}

      {/* Loading Indicator */}
      {loading && !recommendations && (
        <div className="bg-white border border-[#D4E2DA] rounded-xl p-10 flex flex-col items-center justify-center gap-3 text-center">
          <Loader2 className="w-8 h-8 animate-spin text-[#1B5E3A]" />
          <p className="text-base font-semibold text-[#0F1F16]">
            Analyzing local soil, climate, historical market prices, and profitability...
          </p>
        </div>
      )}

      {/* Main Results: Summary KPIs + Interactive Charts + Categorized Crop Cards */}
      {recommendations && (
        <>
          {/* KPI Highlights Strip */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#C7DBD0] rounded-xl p-4">
              <div className="text-xs font-semibold text-[#3A5244] uppercase tracking-wide">
                Top Suitable Crop
              </div>
              <div className="text-xl font-bold text-[#0F1F16] mt-1">
                {recommendations.recommended[0]
                  ? language === 'en'
                    ? recommendations.recommended[0].crop.name
                    : getLocalizedCropName(recommendations.recommended[0].crop.name, language)
                  : 'Needs Soil Prep'}
              </div>
              <div className="text-sm text-[#1B5E3A] font-semibold mt-1">
                {recommendations.recommended.length} recommended for {recommendations.region}
              </div>
            </div>

            <div className="bg-white border border-[#C7DBD0] rounded-xl p-4">
              <div className="text-xs font-semibold text-[#3A5244] uppercase tracking-wide">
                Highest Est. Net Profit ({parsedAreaAcres} ac)
              </div>
              <div
                className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                  (bestProfitEval?.economics?.totalEstimatedProfit ?? 0) >= 0
                    ? 'text-[#0E4A29]'
                    : 'text-[#B91C1C]'
                }`}
              >
                {bestProfitEval?.economics
                  ? `${bestProfitEval.economics.isProfitable ? '+' : ''}${formatINR(bestProfitEval.economics.totalEstimatedProfit)}`
                  : '—'}
              </div>
              <div className="text-sm text-[#3A5244] mt-1">
                {bestProfitEval
                  ? `${language === 'en' ? bestProfitEval.crop.name : getLocalizedCropName(bestProfitEval.crop.name, language)} (${bestProfitEval.economics?.roiPercent ?? 0}% ROI)`
                  : 'Select location'}
              </div>
            </div>

            <div className="bg-white border border-[#C7DBD0] rounded-xl p-4">
              <div className="text-xs font-semibold text-[#3A5244] uppercase tracking-wide">
                Top Crop Expected Yield
              </div>
              <div className="text-xl font-bold text-[#0F1F16] font-mono tabular-nums mt-1">
                {bestProfitEval?.economics
                  ? `${bestProfitEval.economics.expectedYieldTotal} qtl`
                  : '—'}
              </div>
              <div className="text-sm text-[#3A5244] font-mono tabular-nums mt-1">
                {bestProfitEval?.economics
                  ? `${bestProfitEval.economics.expectedYieldPerAcre} qtl/acre`
                  : 'Per-acre estimate'}
              </div>
            </div>

            <div className="bg-white border border-[#C7DBD0] rounded-xl p-4">
              <div className="text-xs font-semibold text-[#3A5244] uppercase tracking-wide">
                Top Crop Cultivation Cost
              </div>
              <div className="text-xl font-bold text-[#0F1F16] font-mono tabular-nums mt-1">
                {bestProfitEval?.economics
                  ? formatINR(bestProfitEval.economics.totalCultivationCost)
                  : '—'}
              </div>
              <div className="text-sm text-[#3A5244] font-mono tabular-nums mt-1">
                {bestProfitEval?.economics
                  ? `${formatINR(bestProfitEval.economics.cultivationCostPerAcre)} / acre`
                  : 'Seasonal inputs'}
              </div>
            </div>
          </section>

          {/* Interactive Charts Grid: Cost vs Revenue vs Profit/Loss & Historical Market Prices */}
          <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* Chart 1: Cultivation Cost vs Expected Revenue vs Estimated Profit/Loss */}
            <div className="bg-white border border-[#C7DBD0] rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-[#0F1F16] flex items-center gap-2">
                    <BarChart3 className="w-5 h-5 text-[#1B5E3A] shrink-0" />
                    <span>Cultivation Cost, Revenue & Profit / Loss</span>
                  </h3>
                  <p className="text-sm text-[#3A5244] mt-0.5">
                    Estimated financial comparison for {parsedAreaAcres} acre(s) in {recommendations.region}
                  </p>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-[#EAF4EE] text-[#144A2C] shrink-0 inline-flex items-center gap-1">
                  <IndianRupee className="w-3.5 h-3.5" />
                  <span>{parsedAreaAcres} ac</span>
                </span>
              </div>

              <div className="h-[320px] w-full notranslate">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={comparisonChartData}
                    margin={{ top: 12, right: 12, left: 6, bottom: 18 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2EBE5" />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: '#1D3126', fontSize: 12, fontWeight: 600 }}
                      interval={0}
                      angle={-15}
                      textAnchor="end"
                      height={54}
                    />
                    <YAxis
                      tickFormatter={(v) => formatCompactINR(Number(v))}
                      tick={{ fill: '#2B3E33', fontSize: 12 }}
                      width={66}
                    />
                    <ReferenceLine y={0} stroke="#64748B" strokeWidth={1.5} />
                    <Tooltip
                      formatter={(value, name) => [formatINR(Number(value)), String(name)]}
                      labelFormatter={(_label, payload) => {
                        const row = payload?.[0]?.payload as { fullName?: string; roiPercent?: number } | undefined;
                        if (!row) return '';
                        return `${row.fullName} (ROI: ${row.roiPercent}%)`;
                      }}
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #C7DBD0',
                        borderRadius: '10px',
                        fontSize: '13px',
                        color: '#0F1F16',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }} />
                    <Bar
                      dataKey="cost"
                      name={chartLabels.costLabel}
                      fill="#64748B"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="revenue"
                      name={chartLabels.revenueLabel}
                      fill="#40916C"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="profit"
                      name={chartLabels.profitLossLabel}
                      fill="#1B5E3A"
                      radius={[4, 4, 0, 0]}
                    >
                      {comparisonChartData.map((entry) => (
                        <Cell
                          key={entry.rawName}
                          fill={entry.profit >= 0 ? '#1B5E3A' : '#DC2626'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 2: Historical Market Price Trend (6-Month Seasonal Series) */}
            <div
              ref={priceChartRef}
              className="bg-white border border-[#C7DBD0] rounded-xl p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-[#0F1F16] flex items-center gap-2">
                    <LineChartIcon className="w-5 h-5 text-[#1B5E3A] shrink-0" />
                    <span>Historical Market Prices (6 Months)</span>
                  </h3>
                  <p className="text-sm text-[#3A5244] mt-0.5">
                    {activePriceCropEval
                      ? `${language === 'en' ? activePriceCropEval.crop.name : getLocalizedCropName(activePriceCropEval.crop.name, language)} • ${activePriceCropEval.economics?.referenceMarket || 'APMC Benchmark'}`
                      : 'Select any crop to view historical price movement'}
                  </p>
                </div>
              </div>

              {/* Crop Switcher for Price History Chart */}
              <div className="flex flex-wrap gap-1.5">
                {[...recommendations.recommended, ...recommendations.needsImprovement]
                  .slice(0, 7)
                  .map((ev) => {
                    const active = activePriceCropEval?.crop.name === ev.crop.name;
                    return (
                      <button
                        key={ev.crop.name}
                        type="button"
                        onClick={() => setSelectedPriceCropName(ev.crop.name)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1B5E3A] text-white border-[#1B5E3A]'
                            : 'bg-[#F7FAF8] text-[#1D3126] border-[#D3E2D9] hover:bg-[#EAF4EE]'
                        }`}
                      >
                        {language === 'en' ? ev.crop.name.replace(/\s*\([^)]*\)/g, '') : getShortLocalizedCropName(ev.crop.name, language)}
                      </button>
                    );
                  })}
              </div>

              {/* Historical Min / Avg / Max Stats */}
              {activePriceCropEval?.economics && (
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="p-2.5 rounded-lg bg-[#F7FAF8] border border-[#DCE7E0]">
                    <div className="text-xs text-[#4B6154] font-medium">6M Low</div>
                    <div className="text-sm font-bold text-[#0F1F16] font-mono tabular-nums mt-0.5">
                      {formatINR(activePriceCropEval.economics.historicalMinPrice)}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#F7FAF8] border border-[#DCE7E0]">
                    <div className="text-xs text-[#4B6154] font-medium">6M Average</div>
                    <div className="text-sm font-bold text-[#1B5E3A] font-mono tabular-nums mt-0.5">
                      {formatINR(activePriceCropEval.economics.historicalAvgPrice)}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#F7FAF8] border border-[#DCE7E0]">
                    <div className="text-xs text-[#4B6154] font-medium">6M High</div>
                    <div className="text-sm font-bold text-[#0F1F16] font-mono tabular-nums mt-0.5">
                      {formatINR(activePriceCropEval.economics.historicalMaxPrice)}
                    </div>
                  </div>
                </div>
              )}

              <div className="h-[235px] w-full notranslate">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={historicalPriceChartData}
                    margin={{ top: 10, right: 12, left: 6, bottom: 4 }}
                  >
                    <defs>
                      <linearGradient id="cropPriceFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#1B5E3A" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#1B5E3A" stopOpacity={0.03} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2EBE5" />
                    <XAxis
                      dataKey="monthLabel"
                      tick={{ fill: '#1D3126', fontSize: 12, fontWeight: 600 }}
                    />
                    <YAxis
                      domain={['auto', 'auto']}
                      tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`}
                      tick={{ fill: '#2B3E33', fontSize: 12 }}
                      width={68}
                    />
                    <Tooltip
                      formatter={(value, name) => [`${formatINR(Number(value))} / ${chartLabels.qtlUnit}`, String(name)]}
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #C7DBD0',
                        borderRadius: '10px',
                        fontSize: '13px',
                        color: '#0F1F16',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Area
                      type="monotone"
                      dataKey="maxPrice"
                      name={chartLabels.maxPriceLabel}
                      stroke="#74C69D"
                      strokeDasharray="4 4"
                      fill="none"
                      strokeWidth={1.5}
                    />
                    <Area
                      type="monotone"
                      dataKey="modalPrice"
                      name={chartLabels.modalPriceLabel}
                      stroke="#1B5E3A"
                      strokeWidth={2.5}
                      fill="url(#cropPriceFill)"
                    />
                    <Area
                      type="monotone"
                      dataKey="minPrice"
                      name={chartLabels.minPriceLabel}
                      stroke="#94A3B8"
                      strokeDasharray="4 4"
                      fill="none"
                      strokeWidth={1.5}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Reference Benchmark Data Transparency Banner */}
          <div className="p-4 rounded-xl bg-[#F4F9F6] border border-[#CFE3D6] flex items-start gap-3 text-sm text-[#2B3E33]">
            <Info className="w-5 h-5 text-[#1B5E3A] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Historical market prices and cultivation costs reflect seasonal Indian MSP, CACP cost-of-cultivation norms, and 6-month APMC benchmark trends adjusted for soil suitability. Actual harvest yields and daily local mandi rates vary with weather, seed variety, and market arrivals.
            </p>
          </div>

          {/* Categorized Crop Cards with Tab Switcher */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setActiveBucketTab('recommended')}
                  className={`px-4 py-2.5 rounded-xl text-sm font-bold inline-flex items-center gap-2 border transition-colors cursor-pointer ${
                    activeBucketTab === 'recommended'
                      ? 'bg-[#1B5E3A] text-white border-[#1B5E3A]'
                      : 'bg-white text-[#144A2C] border-[#C7DBD0] hover:bg-[#EAF4EE]'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Recommended Crops ({recommendations.recommended.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveBucketTab('needs_improvement')}
                  className={`px-4 py-2.5 rounded-xl text-sm font-bold inline-flex items-center gap-2 border transition-colors cursor-pointer ${
                    activeBucketTab === 'needs_improvement'
                      ? 'bg-[#A16207] text-white border-[#A16207]'
                      : 'bg-white text-[#854D0E] border-[#E6CFA3] hover:bg-[#FEF3C7]'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4" />
                  <span>Needs Soil Improvement ({recommendations.needsImprovement.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveBucketTab('avoid')}
                  className={`px-4 py-2.5 rounded-xl text-sm font-bold inline-flex items-center gap-2 border transition-colors cursor-pointer ${
                    activeBucketTab === 'avoid'
                      ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                      : 'bg-white text-[#991B1B] border-[#E8BABA] hover:bg-[#FEE2E2]'
                  }`}
                >
                  <XCircle className="w-4 h-4" />
                  <span>Avoid Under Current Conditions ({recommendations.avoid.length})</span>
                </button>
              </div>
            </div>

            {displayedBucketItems.length === 0 ? (
              <div className="bg-white border border-[#D4E2DA] rounded-xl p-6 text-sm text-[#3A5244]">
                No crops fell into this category for the current location and soil settings. Try another tab or adjust your water/soil parameters.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {displayedBucketItems.map((item) => renderEconomicsCard(item))}
              </div>
            )}
          </section>
        </>
      )}

      {/* Specific Crop Checker ("Should I Grow This Crop?") */}
      <section className="bg-white border border-[#C7DBD0] rounded-xl p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="text-lg font-bold text-[#0F1F16]">
            Check Any Specific Crop — Should I Grow This Crop?
          </h3>
          <p className="text-sm text-[#3A5244] mt-1">
            Verify soil suitability, estimated profit/loss, and ICAR fertilizer dosage for any crop in{' '}
            {resolvedLocation?.locationLabel || 'your verified farm region'}.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <select
            value={selectedCrop}
            onChange={(e) => setSelectedCrop(e.target.value)}
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#C7DBD0] text-base bg-white text-[#0F1F16]"
          >
            {(catalog.length > 0 ? catalog : [{ name: 'Paddy (Rice)' }, { name: 'Cotton' }, { name: 'Wheat' }, { name: 'Tomato' }]).map(
              (c) => (
                <option key={c.name} value={c.name}>
                  {language === 'en' ? c.name : `${getLocalizedCropName(c.name, language)} (${c.name})`}
                </option>
              )
            )}
          </select>
          <button
            type="button"
            onClick={() => void handleCheckSpecificCrop()}
            disabled={checkingCrop}
            className="px-5 py-2.5 rounded-xl bg-[#1B5E3A] hover:bg-[#144A2C] text-white text-sm sm:text-base font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            {checkingCrop ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span>Check Crop Suitability & Profit</span>
          </button>
        </div>

        {shouldGrowResult && (
          <div className="p-5 rounded-xl border border-[#CFE3D6] bg-[#F7FAF8] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="font-bold text-lg text-[#0F1F16]">
                  {language === 'en'
                    ? shouldGrowResult.evaluation.crop.name
                    : getLocalizedCropName(shouldGrowResult.evaluation.crop.name, language)}{' '}
                  — {shouldGrowResult.evaluation.verdict}
                </h4>
                <p className="text-sm text-[#3A5244] mt-0.5">
                  {shouldGrowResult.evaluation.crop.nutrientNotes}
                </p>
              </div>
              <span
                className={`px-3.5 py-1.5 rounded-lg text-sm font-mono font-bold tabular-nums ${
                  shouldGrowResult.evaluation.bucket === 'recommended'
                    ? 'bg-[#1B5E3A] text-white'
                    : shouldGrowResult.evaluation.bucket === 'needs_improvement'
                    ? 'bg-[#A16207] text-white'
                    : 'bg-[#B91C1C] text-white'
                }`}
              >
                Score: {shouldGrowResult.evaluation.suitabilityScore}/100
              </span>
            </div>

            {shouldGrowResult.evaluation.economics && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3 rounded-lg bg-white border border-[#DCE7E0]">
                  <div className="text-xs text-[#4B6154] font-semibold">Market Price</div>
                  <div className="text-base font-bold font-mono tabular-nums text-[#0F1F16] mt-0.5">
                    {formatINR(shouldGrowResult.evaluation.economics.currentModalPrice)} /qtl
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-white border border-[#DCE7E0]">
                  <div className="text-xs text-[#4B6154] font-semibold">Expected Yield</div>
                  <div className="text-base font-bold font-mono tabular-nums text-[#0F1F16] mt-0.5">
                    {shouldGrowResult.evaluation.economics.expectedYieldTotal} qtl ({parsedAreaAcres} ac)
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-white border border-[#DCE7E0]">
                  <div className="text-xs text-[#4B6154] font-semibold">Cultivation Cost</div>
                  <div className="text-base font-bold font-mono tabular-nums text-[#0F1F16] mt-0.5">
                    {formatINR(shouldGrowResult.evaluation.economics.totalCultivationCost)}
                  </div>
                </div>
                <div
                  className={`p-3 rounded-lg border ${
                    shouldGrowResult.evaluation.economics.isProfitable
                      ? 'bg-[#EAF4EE] border-[#B8DEC6]'
                      : 'bg-[#FEF2F2] border-[#F2C4C4]'
                  }`}
                >
                  <div className="text-xs font-semibold text-[#1D3126]">
                    {shouldGrowResult.evaluation.economics.isProfitable ? 'Est. Net Profit' : 'Est. Net Loss'}
                  </div>
                  <div
                    className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
                      shouldGrowResult.evaluation.economics.isProfitable ? 'text-[#0E4A29]' : 'text-[#B91C1C]'
                    }`}
                  >
                    {shouldGrowResult.evaluation.economics.isProfitable ? '+' : ''}
                    {formatINR(shouldGrowResult.evaluation.economics.totalEstimatedProfit)}
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div className="bg-white p-4 rounded-xl border border-[#DCE7E0] space-y-1.5">
                <div className="font-bold text-[#144A2C]">Why It Fits / Limitations</div>
                {shouldGrowResult.evaluation.reasonsMatched.map((r, i) => (
                  <p key={`r-${i}`} className="text-[#1D3126]">✓ {r}</p>
                ))}
                {shouldGrowResult.evaluation.limitingFactors.map((l, i) => (
                  <p key={`l-${i}`} className="text-[#991B1B]">✕ {l}</p>
                ))}
              </div>
              <div className="bg-white p-4 rounded-xl border border-[#DCE7E0] space-y-1.5">
                <div className="font-bold text-[#0F1F16]">
                  Recommended Fertilizer Plan ({shouldGrowResult.fertilizerPlan.areaAcres} acres)
                </div>
                {shouldGrowResult.fertilizerPlan.products.map((p, i) => (
                  <p key={i} className="text-[#1D3126]">
                    <strong>{p.fertilizer}:</strong> {p.quantityKgPerAcre} kg/acre (Total: {p.totalQuantityKg} kg)
                  </p>
                ))}
                <p className="text-xs text-[#4B6154] pt-1">
                  {shouldGrowResult.fertilizerPlan.confidenceNote}
                </p>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};

export default CropRecommendationView;

