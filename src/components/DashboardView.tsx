import React, { useEffect, useState } from 'react';
import {
  FlaskConical,
  FileUp,
  Sprout,
  Camera,
  TrendingUp,
  MapPin,
  Mic,
  MessageSquare,
  ArrowRight,
  CloudSun,
  History,
  ShieldAlert,
  Upload,
  X,
  Droplets,
  FileText,
  Leaf,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { MAX_VERIFIED_GPS_ACCURACY_METERS, formatAccuracyMeters } from '../lib/preciseGps';
import VerifiedLocationMap from './VerifiedLocationMap';
import {
  SUPPORTED_LANGUAGES,
  type DiseaseLaunchRequest,
  type HistoryOverview,
  type LanguageCode,
  type NavSection,
  type ResolvedLocationProfile,
  type UserProfile,
} from '../types';

interface DashboardViewProps {
  user: UserProfile;
  history: HistoryOverview | null;
  language: LanguageCode;
  verifiedLocation: ResolvedLocationProfile | null;
  onLocationVerified: (loc: ResolvedLocationProfile) => void;
  onNavigate: (section: NavSection) => void;
  onStartDiseaseDetection: (request: DiseaseLaunchRequest) => void;
}

interface WeatherResponse {
  available: boolean;
  source: string;
  current: {
    temperature_2m: number;
    relative_humidity_2m: number;
    precipitation: number;
    wind_speed_10m: number;
    time: string;
  } | null;
}

export default function DashboardView({
  user,
  history,
  language,
  verifiedLocation,
  onLocationVerified,
  onNavigate,
  onStartDiseaseDetection,
}: DashboardViewProps) {
  const [weather, setWeather] = useState<WeatherResponse | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [diseaseModalOpen, setDiseaseModalOpen] = useState(false);
  const [diseaseUploadError, setDiseaseUploadError] = useState<string | null>(null);

  useEffect(() => {
    if (!diseaseModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDiseaseModalOpen(false);
        setDiseaseUploadError(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [diseaseModalOpen]);

  const currentLangOption =
    SUPPORTED_LANGUAGES.find((l) => l.code === language) || SUPPORTED_LANGUAGES[0];

  const handleOpenDiseaseChooser = () => {
    setDiseaseUploadError(null);
    setDiseaseModalOpen(true);
  };

  const handleModalTakePicture = () => {
    setDiseaseModalOpen(false);
    setDiseaseUploadError(null);
    onStartDiseaseDetection({
      mode: 'camera',
      autoAnalyze: true,
      nonce: Date.now(),
    });
  };

  const handleModalUploadChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] || null;
    e.target.value = '';
    if (!selected) return;
    if (selected.size > 8 * 1024 * 1024) {
      setDiseaseUploadError('Image exceeds 8 MB. Please select a smaller JPG, PNG, or WebP photo.');
      return;
    }
    setDiseaseUploadError(null);
    setDiseaseModalOpen(false);
    onStartDiseaseDetection({
      mode: 'upload',
      file: selected,
      autoAnalyze: true,
      nonce: Date.now(),
    });
  };

  const weatherLat = verifiedLocation?.lat ?? null;
  const weatherLng = verifiedLocation?.lng ?? null;

  useEffect(() => {
    if (weatherLat == null || weatherLng == null) {
      setWeather(null);
      setWeatherLoading(false);
      return;
    }
    let active = true;
    setWeatherLoading(true);
    apiRequest<WeatherResponse>(
      `/api/weather?lat=${weatherLat}&lng=${weatherLng}&_ts=${Date.now()}`,
      { cache: 'no-store' }
    )
      .then((res) => {
        if (active) setWeather(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setWeatherLoading(false);
      });
    return () => {
      active = false;
    };
  }, [weatherLat, weatherLng]);

  const latestVerifiedSoil = history?.soilAnalyses.find((s) => s.source_type !== 'image_preliminary') || null;
  const latestProfit = history?.profitCalculations[0] || null;
  const totalRecords =
    (history?.soilAnalyses.length || 0) +
    (history?.uploadedReports.length || 0) +
    (history?.plantScans.length || 0) +
    (history?.diseaseDetections?.length || 0) +
    (history?.profitCalculations.length || 0);

  const workflowCards: Array<{
    id: NavSection;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    title: string;
    meta: string;
    desc: string;
    cta: string;
  }> = [
    {
      id: 'crop-recommendation',
      icon: Sprout,
      title: 'Location-Based Crop Recommendations',
      meta: 'GPS & City Search · Profit & Price Charts',
      desc: 'Detect your farm location or pick any village or city to get suitable crops with historical market prices, cultivation costs, expected yield, and profit charts.',
      cta: 'Explore Crop Recommendations',
    },
    {
      id: 'disease-detection',
      icon: ShieldAlert,
      title: 'AI Crop Disease Detection',
      meta: 'Camera / Upload · Voice Remedies',
      desc: 'Scan or upload a plant photo to detect possible diseases, symptoms, severity, precautions, and treatments with voice explanations in your language.',
      cta: 'Scan or Upload Plant Photo',
    },
    {
      id: 'plant-scanner',
      icon: Camera,
      title: 'Plant & Fruit Scanner',
      meta: 'Vision AI · Soil Compatibility',
      desc: 'Upload a crop leaf or fruit photo for plant identification with calibrated confidence and compatibility checks against your saved soil test.',
      cta: 'Open Plant Scanner',
    },
    {
      id: 'profit-market',
      icon: TrendingUp,
      title: 'Profit & Market Analysis',
      meta: 'Mandi Prices · Multi-Crop Compare',
      desc: 'Estimate revenue, itemized cultivation costs, and net profit or loss across multiple crops with transparent market price provenance.',
      cta: 'Calculate Farm Profit',
    },
    {
      id: 'fertilizers',
      icon: Leaf,
      title: 'Fertilizer Recommendations',
      meta: 'ICAR STCR Dosage · Organic & NPK Plan',
      desc: 'Generate soil-test-adjusted Urea, DAP, and Potash dosages per acre alongside organic manure and soil pH correction schedules.',
      cta: 'View Fertilizer Plan',
    },
    {
      id: 'nearby-shops',
      icon: MapPin,
      title: 'Nearby Fertilizer Shops',
      meta: 'Interactive Map · Live Directions',
      desc: 'Locate verified agricultural input dealers, seed stores, and soil testing labs near your farm with contact details and driving directions.',
      cta: 'Find Nearby Dealers',
    },
    {
      id: 'voice-assistant',
      icon: Mic,
      title: 'Multilingual Voice Assistant',
      meta: 'Telugu · Hindi · English + 4 More',
      desc: 'Ask farming questions by speaking naturally and hear soil test explanations and remedies read aloud clearly in your regional language.',
      cta: 'Start Voice Guidance',
    },
    {
      id: 'chatbot',
      icon: MessageSquare,
      title: 'AI Farming Chatbot',
      meta: 'Soil-Context Aware Advisor',
      desc: 'Chat with an agricultural advisor grounded in your saved soil reports for tailored fertilizer, irrigation, pest, and crop care answers.',
      cta: 'Open Farming Chat',
    },
  ];

  return (
    <div className="space-y-11 sm:space-y-12 pb-6">
      {/* Section 1: Hero Banner — Single Dominant Focal Anchor */}
      <section className="rounded-2xl bg-white border border-[#BDD1C5] shadow-[0_2px_10px_rgba(13,51,31,0.05)] overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-7 sm:p-10 lg:p-11 flex flex-col justify-between gap-8 min-w-0">
          <div className="space-y-3.5">
            <p className="text-[15px] sm:text-base font-bold text-[#144A2C] leading-snug break-words">
              {verifiedLocation
                ? `${verifiedLocation.cityOrVillage}${verifiedLocation.district && verifiedLocation.district.toLowerCase() !== verifiedLocation.cityOrVillage.toLowerCase() ? `, ${verifiedLocation.district}` : ''}${verifiedLocation.state ? `, ${verifiedLocation.state}` : ''} · `
                : 'Farm location not set yet · '}
              {user.farm_size_acres} Acres
              {verifiedLocation?.detectionMethod === 'gps' &&
              verifiedLocation.accuracyMeters != null &&
              verifiedLocation.accuracyMeters <= MAX_VERIFIED_GPS_ACCURACY_METERS
                ? ` · GPS ${formatAccuracyMeters(verifiedLocation.accuracyMeters)}`
                : ''}
              {user.is_demo === 1 ? ' · Sample Evaluation Workspace' : ''}
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-[2.6rem] font-extrabold text-[#07170F] tracking-tight leading-[1.18] break-words">
              Welcome back, {user.full_name.split(' ')[0]}
            </h1>
            <p className="text-base sm:text-[18px] text-[#172C21] max-w-2xl leading-[1.7] font-normal">
              Monitor your verified soil test parameters, check location-based crop suitability and market trends before sowing,
              and get clear regional-language farming guidance backed by agricultural standards.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3.5 sm:gap-4 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('soil-analysis')}
              className="px-6 py-3.5 rounded-xl bg-[#1B5E3A] hover:bg-[#144A2C] text-white text-base font-bold flex items-center justify-center gap-2.5 transition-colors cursor-pointer min-h-[50px] shadow-xs"
            >
              <FlaskConical className="w-5 h-5 shrink-0" strokeWidth={2.2} />
              <span>Run Soil Analysis</span>
            </button>
            <button
              type="button"
              onClick={handleOpenDiseaseChooser}
              className="px-6 py-3.5 rounded-xl border-2 border-[#1B5E3A] bg-[#E6F4EC] hover:bg-[#D4EBDD] text-[#0A2E1B] text-base font-bold flex items-center justify-center gap-2.5 transition-colors cursor-pointer min-h-[50px]"
            >
              <ShieldAlert className="w-5 h-5 text-[#0E4A29] shrink-0" strokeWidth={2.2} />
              <span>AI Crop Disease Detection</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('upload-report')}
              className="px-6 py-3.5 rounded-xl border-2 border-[#ACC4B6] bg-white hover:bg-[#EEF6F1] hover:border-[#1B5E3A] text-[#0A1F14] text-base font-bold flex items-center justify-center gap-2.5 transition-colors cursor-pointer min-h-[50px]"
            >
              <FileUp className="w-5 h-5 text-[#144A2C] shrink-0" strokeWidth={2.2} />
              <span>Upload Lab Report (OCR)</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[260px] lg:min-h-[360px] bg-[#0D331F]">
          <img
            src="/src/assets/images/soil_lab_testing_1796569789398.jpg"
            alt="Agricultural soil testing bench with soil sample vials and sieve"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover lg:absolute lg:inset-0"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#061B10]/95 via-[#092416]/50 to-transparent flex items-end p-7 sm:p-8">
            <div className="text-white space-y-1.5">
              <div className="text-sm sm:text-[15px] font-bold text-[#D9F5E5] tracking-wide">
                Scientific Transparency Standard
              </div>
              <div className="text-base sm:text-lg font-bold leading-snug text-white">
                Photo observations are strictly separated from lab-verified NPK &amp; pH readings
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Key Farm Overview Metrics — Equal Height, Generous Width & High Contrast */}
      <section aria-labelledby="dashboard-overview-heading" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2
              id="dashboard-overview-heading"
              className="text-2xl sm:text-[26px] font-extrabold text-[#07170F] tracking-tight leading-snug"
            >
              Farm Health &amp; Field Snapshot
            </h2>
            <p className="text-[15px] sm:text-base text-[#1C3326] mt-1 leading-relaxed">
              Your latest verified soil readings, local weather conditions, and saved farm records at a glance.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-6 lg:gap-7 items-stretch">
          {/* Metric 1: Latest Verified Soil Score */}
          <div className="h-full min-h-[205px] p-7 sm:p-8 rounded-2xl bg-white border border-[#BDD1C5] shadow-[0_1px_3px_rgba(13,51,31,0.04)] flex flex-col justify-between gap-4 min-w-0">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base sm:text-[17px] font-extrabold text-[#0A1F14] leading-snug">
                Latest Verified Soil Score
              </h3>
              <div className="w-12 h-12 rounded-xl bg-[#E2F1E8] border border-[#C1DEC9] text-[#0E4A29] flex items-center justify-center shrink-0">
                <FlaskConical className="w-6 h-6" strokeWidth={2.2} />
              </div>
            </div>
            <div className="flex flex-wrap items-baseline gap-2.5">
              <span className="text-4xl font-extrabold font-mono tabular-nums text-[#07170F] tracking-tight">
                {latestVerifiedSoil?.assessment_score != null
                  ? `${latestVerifiedSoil.assessment_score}`
                  : '—'}
              </span>
              <span className="text-[15px] font-semibold text-[#1B3A2A]">
                {latestVerifiedSoil?.assessment_score != null ? '/ 100 (ICAR rubric)' : 'No lab test yet'}
              </span>
            </div>
            <p className="text-[15px] font-medium text-[#1D3528] leading-relaxed break-words pt-2 border-t border-[#E6EFEA]">
              {latestVerifiedSoil
                ? `${latestVerifiedSoil.plot_name}`
                : 'Enter lab values or upload a soil report to calculate score'}
            </p>
          </div>

          {/* Metric 2: Latest Lab pH & Organic Carbon */}
          <div className="h-full min-h-[205px] p-7 sm:p-8 rounded-2xl bg-white border border-[#BDD1C5] shadow-[0_1px_3px_rgba(13,51,31,0.04)] flex flex-col justify-between gap-4 min-w-0">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base sm:text-[17px] font-extrabold text-[#0A1F14] leading-snug">
                Latest Lab pH &amp; Organic Carbon
              </h3>
              <div className="w-12 h-12 rounded-xl bg-[#E2F1E8] border border-[#C1DEC9] text-[#0E4A29] flex items-center justify-center shrink-0">
                <Droplets className="w-6 h-6" strokeWidth={2.2} />
              </div>
            </div>
            <div className="flex flex-wrap items-baseline gap-2.5 font-mono tabular-nums">
              <span className="text-4xl font-extrabold text-[#07170F] tracking-tight">
                {latestVerifiedSoil?.ph != null ? latestVerifiedSoil.ph.toFixed(1) : '—'}
              </span>
              <span className="text-base font-bold text-[#1B3A2A]">pH</span>
              {latestVerifiedSoil?.organic_carbon_pct != null && (
                <span className="text-base text-[#6E441E] font-bold">
                  · {latestVerifiedSoil.organic_carbon_pct.toFixed(2)}% OC
                </span>
              )}
            </div>
            <p className="text-[15px] font-medium text-[#1D3528] leading-relaxed break-words pt-2 border-t border-[#E6EFEA]">
              {latestVerifiedSoil?.nitrogen_kg_ha != null
                ? `N: ${Math.round(latestVerifiedSoil.nitrogen_kg_ha)} · P: ${latestVerifiedSoil.phosphorus_kg_ha ?? '—'} · K: ${latestVerifiedSoil.potassium_kg_ha ?? '—'} kg/ha`
                : 'Awaiting verified NPK nutrient profile'}
            </p>
          </div>

          {/* Metric 3: Local Field Weather */}
          <div className="h-full min-h-[205px] p-7 sm:p-8 rounded-2xl bg-white border border-[#BDD1C5] shadow-[0_1px_3px_rgba(13,51,31,0.04)] flex flex-col justify-between gap-4 min-w-0">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base sm:text-[17px] font-extrabold text-[#0A1F14] leading-snug">
                Local Field Weather
              </h3>
              <div className="w-12 h-12 rounded-xl bg-[#E2F1E8] border border-[#C1DEC9] text-[#0E4A29] flex items-center justify-center shrink-0">
                <CloudSun className="w-6 h-6" strokeWidth={2.2} />
              </div>
            </div>
            <div className="flex flex-wrap items-baseline gap-2.5 font-mono tabular-nums">
              <span className="text-4xl font-extrabold text-[#07170F] tracking-tight">
                {verifiedLocation && weather?.current ? `${Math.round(weather.current.temperature_2m)}°C` : '—'}
              </span>
              <span className="text-[15px] font-semibold text-[#1B3A2A] font-sans">
                {!verifiedLocation
                  ? 'Verify location'
                  : weatherLoading
                  ? 'Updating...'
                  : weather?.current
                  ? `Humidity ${weather.current.relative_humidity_2m}%`
                  : 'Weather unavailable'}
              </span>
            </div>
            <div className="text-[15px] font-medium text-[#1D3528] leading-relaxed break-words pt-2 border-t border-[#E6EFEA]">
              {!verifiedLocation ? (
                <button
                  type="button"
                  onClick={() => {
                    document
                      .getElementById('dashboard-location-section')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }}
                  className="font-bold text-[#0E4A29] hover:underline inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <MapPin className="w-4 h-4 shrink-0" />
                  <span>Set Farm Location</span>
                </button>
              ) : weather?.current ? (
                `${verifiedLocation.cityOrVillage} · Rain: ${weather.current.precipitation} mm · Wind: ${weather.current.wind_speed_10m} km/h`
              ) : (
                weather?.source || 'Open-Meteo live climate feed'
              )}
            </div>
          </div>

          {/* Metric 4: Saved Farm Records */}
          <div className="h-full min-h-[205px] p-7 sm:p-8 rounded-2xl bg-white border border-[#BDD1C5] shadow-[0_1px_3px_rgba(13,51,31,0.04)] flex flex-col justify-between gap-4 min-w-0">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base sm:text-[17px] font-extrabold text-[#0A1F14] leading-snug">
                Saved Farm Records
              </h3>
              <div className="w-12 h-12 rounded-xl bg-[#E2F1E8] border border-[#C1DEC9] text-[#0E4A29] flex items-center justify-center shrink-0">
                <FileText className="w-6 h-6" strokeWidth={2.2} />
              </div>
            </div>
            <div className="flex flex-wrap items-baseline gap-2.5 font-mono tabular-nums">
              <span className="text-4xl font-extrabold text-[#07170F] tracking-tight">{totalRecords}</span>
              <span className="text-[15px] font-semibold text-[#1B3A2A]">records archived</span>
            </div>
            <p className="text-[15px] font-medium text-[#1D3528] leading-relaxed break-words pt-2 border-t border-[#E6EFEA]">
              {latestProfit
                ? `Last estimate: ${latestProfit.crop_name} (₹${latestProfit.estimated_profit.toLocaleString('en-IN')})`
                : 'Soil tests, disease scans & profit plans'}
            </p>
          </div>
        </div>
      </section>

      {/* Section 2B: High-Accuracy GPS & Interactive Farm Location Verification */}
      <section id="dashboard-location-section" aria-labelledby="dashboard-location-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2
              id="dashboard-location-heading"
              className="text-2xl sm:text-[26px] font-extrabold text-[#07170F] tracking-tight leading-snug"
            >
              Precise Farm Location &amp; GPS Map
            </h2>
            <p className="text-[15px] sm:text-base text-[#1C3326] mt-1 leading-relaxed max-w-3xl">
              Your verified village, district, and coordinates automatically power local weather, crop recommendations, and nearby fertilizer dealers.
            </p>
          </div>
        </div>

        <VerifiedLocationMap
          location={verifiedLocation}
          onLocationVerified={onLocationVerified}
          mapHeightClass="h-[290px] sm:h-[330px]"
          compact={false}
        />
      </section>

      {/* Section 3: Core Modules Action Grid — Spacious 2-Col / 3-Col Cards with Equal Alignment */}
      <section aria-labelledby="dashboard-tools-heading" className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2
              id="dashboard-tools-heading"
              className="text-2xl sm:text-[28px] font-extrabold text-[#07170F] tracking-tight leading-snug"
            >
              Farming Tools &amp; Workflows
            </h2>
            <p className="text-[15px] sm:text-base text-[#1C3326] mt-1.5 leading-relaxed max-w-2xl">
              Select any workspace tool below to analyze crops, diagnose plant health, compare profits, or find nearby dealers.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('how-to-use')}
            className="px-4 py-2.5 rounded-xl border border-[#BDD1C5] bg-white hover:bg-[#EAF4EE] hover:border-[#1B5E3A] text-[15px] font-bold text-[#0E4A29] transition-colors cursor-pointer min-h-[44px]"
          >
            Read Farmer Guide
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-6 lg:gap-7 items-stretch">
          {workflowCards.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  item.id === 'disease-detection'
                    ? handleOpenDiseaseChooser()
                    : onNavigate(item.id)
                }
                className="h-full min-h-[272px] text-left p-7 sm:p-8 rounded-2xl bg-white border border-[#BDD1C5] hover:border-[#1B5E3A] hover:shadow-[0_6px_20px_rgba(14,74,41,0.08)] hover:bg-[#FAFDFB] transition-all duration-200 flex flex-col justify-between gap-5 group cursor-pointer min-w-0"
              >
                <div className="space-y-4 min-w-0">
                  <div className="flex items-center justify-between gap-4">
                    <div className="w-14 h-14 rounded-xl bg-[#E2F1E8] border border-[#C1DEC9] text-[#0E4A29] group-hover:bg-[#1B5E3A] group-hover:text-white group-hover:border-[#1B5E3A] transition-colors flex items-center justify-center shrink-0">
                      <Icon className="w-7 h-7" strokeWidth={2.2} />
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-[#F0F7F3] group-hover:bg-[#E2F1E8] text-[#144A2C] flex items-center justify-center shrink-0 transition-colors">
                      <ArrowRight className="w-5 h-5 group-hover:translate-x-0.5 transition-transform" strokeWidth={2.2} />
                    </div>
                  </div>

                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#14532D] leading-snug break-words">
                      {item.meta}
                    </p>
                    <h3 className="text-xl sm:text-[22px] font-extrabold text-[#07170F] leading-[1.3] mt-1.5 break-words">
                      {item.title}
                    </h3>
                    <p className="text-[16px] text-[#182E22] mt-3 leading-[1.68] break-words font-normal">
                      {item.desc}
                    </p>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#E4EDE7] flex items-center justify-between gap-2 text-[15px] font-bold text-[#144A2C] group-hover:text-[#0B3A21]">
                  <span className="break-words">{item.cta}</span>
                  <ArrowRight className="w-4 h-4 shrink-0 group-hover:translate-x-0.5 transition-transform" strokeWidth={2.4} />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 4: Recent Soil Test History & Before/After Tracker */}
      <section
        aria-labelledby="dashboard-history-heading"
        className="rounded-2xl bg-white border border-[#BDD1C5] shadow-[0_1px_3px_rgba(13,51,31,0.04)] p-7 sm:p-9 lg:p-10 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="dashboard-history-heading"
              className="text-2xl sm:text-[26px] font-extrabold text-[#07170F] tracking-tight leading-snug"
            >
              Recent Soil Test History
            </h2>
            <p className="text-[15px] sm:text-base text-[#1C3326] mt-1.5 leading-relaxed max-w-2xl">
              Compare pre-treatment and post-treatment lab reports to track soil recovery over time.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="px-5 py-3 rounded-xl border-2 border-[#ACC4B6] bg-white hover:bg-[#EAF4EE] hover:border-[#1B5E3A] text-[15px] font-bold text-[#0A1F14] flex items-center gap-2.5 cursor-pointer min-h-[48px] shrink-0 transition-colors"
          >
            <History className="w-5 h-5 text-[#144A2C] shrink-0" strokeWidth={2.2} />
            <span>Open Full History &amp; Before/After Tracker</span>
          </button>
        </div>

        {!history || history.soilAnalyses.length === 0 ? (
          <div className="py-12 text-center border-t border-[#D6E4DC]">
            <p className="text-base sm:text-lg font-medium text-[#182E22]">No soil analyses saved yet.</p>
            <button
              type="button"
              onClick={() => onNavigate('soil-analysis')}
              className="mt-5 px-6 py-3 rounded-xl bg-[#1B5E3A] hover:bg-[#144A2C] text-white text-base font-bold cursor-pointer min-h-[48px]"
            >
              Record Your First Soil Test
            </button>
          </div>
        ) : (
          <>
            {/* Mobile Card Layout (prevents cramped horizontal scrolling on phones) */}
            <div className="grid grid-cols-1 gap-4 md:hidden">
              {history.soilAnalyses.slice(0, 5).map((row) => (
                <div
                  key={row.id}
                  className="p-5 rounded-xl bg-[#F8FBF9] border border-[#CFE0D6] space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-base font-extrabold text-[#07170F] break-words">
                        {row.plot_name}
                      </div>
                      <div className="text-sm font-medium text-[#244031] mt-0.5">
                        {new Date(row.created_at).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}{' '}
                        ·{' '}
                        {row.source_type === 'lab_verified' && 'Lab Verified'}
                        {row.source_type === 'sensor_measured' && 'Sensor Measured'}
                        {row.source_type === 'combined' && 'Photo + Lab Verified'}
                        {row.source_type === 'image_preliminary' && 'Photo Preliminary Only'}
                      </div>
                    </div>
                    <div className="text-base font-mono tabular-nums font-extrabold text-[#0E4A29] shrink-0">
                      {row.assessment_score != null ? `${row.assessment_score}/100` : 'Unscored'}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-[#DCE9E1] text-sm font-mono tabular-nums text-[#0A1F14]">
                    <div>
                      <span className="block text-xs font-sans font-semibold text-[#2B4638]">pH</span>
                      <span className="font-bold">{row.ph != null ? row.ph.toFixed(1) : '—'}</span>
                    </div>
                    <div>
                      <span className="block text-xs font-sans font-semibold text-[#2B4638]">OC %</span>
                      <span className="font-bold">
                        {row.organic_carbon_pct != null ? `${row.organic_carbon_pct.toFixed(2)}%` : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-xs font-sans font-semibold text-[#2B4638]">N / P / K</span>
                      <span className="font-bold">
                        {row.nitrogen_kg_ha != null ? Math.round(row.nitrogen_kg_ha) : '—'}/
                        {row.phosphorus_kg_ha != null ? row.phosphorus_kg_ha.toFixed(0) : '—'}/
                        {row.potassium_kg_ha != null ? Math.round(row.potassium_kg_ha) : '—'}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop & Tablet High-Contrast Table */}
            <div className="hidden md:block overflow-x-auto -mx-2 px-2">
              <table className="w-full text-left border-collapse text-base min-w-[740px]">
                <thead>
                  <tr className="border-b-2 border-[#C7DBD0] text-[15px] text-[#0A1F14] bg-[#EDF5F0]">
                    <th className="py-4 px-5 font-extrabold">Plot / Report</th>
                    <th className="py-4 px-5 font-extrabold">Verification Tier</th>
                    <th className="py-4 px-5 font-extrabold text-right whitespace-nowrap">pH</th>
                    <th className="py-4 px-5 font-extrabold text-right whitespace-nowrap">N / P / K (kg/ha)</th>
                    <th className="py-4 px-5 font-extrabold text-right whitespace-nowrap">OC %</th>
                    <th className="py-4 px-5 font-extrabold text-right whitespace-nowrap">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE8E0]">
                  {history.soilAnalyses.slice(0, 5).map((row) => (
                    <tr key={row.id} className="hover:bg-[#F3F8F5] transition-colors">
                      <td className="py-4.5 px-5 font-bold text-[#07170F]">
                        <div className="leading-snug">{row.plot_name}</div>
                        <div className="text-sm text-[#244031] font-medium mt-1">
                          {new Date(row.created_at).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </div>
                      </td>
                      <td className="py-4.5 px-5 text-[15px] font-semibold text-[#182E22]">
                        {row.source_type === 'lab_verified' && 'Lab Verified'}
                        {row.source_type === 'sensor_measured' && 'Sensor Measured'}
                        {row.source_type === 'combined' && 'Photo + Lab Verified'}
                        {row.source_type === 'image_preliminary' && 'Photo Preliminary Only'}
                      </td>
                      <td className="py-4.5 px-5 text-right font-mono tabular-nums font-semibold text-[#07170F] whitespace-nowrap">
                        {row.ph != null ? row.ph.toFixed(1) : '—'}
                      </td>
                      <td className="py-4.5 px-5 text-right font-mono tabular-nums font-semibold text-[#07170F] whitespace-nowrap">
                        {row.nitrogen_kg_ha != null ? Math.round(row.nitrogen_kg_ha) : '—'} /{' '}
                        {row.phosphorus_kg_ha != null ? row.phosphorus_kg_ha.toFixed(0) : '—'} /{' '}
                        {row.potassium_kg_ha != null ? Math.round(row.potassium_kg_ha) : '—'}
                      </td>
                      <td className="py-4.5 px-5 text-right font-mono tabular-nums font-semibold text-[#07170F] whitespace-nowrap">
                        {row.organic_carbon_pct != null ? `${row.organic_carbon_pct.toFixed(2)}%` : '—'}
                      </td>
                      <td className="py-4.5 px-5 text-right font-mono tabular-nums font-extrabold text-[#0E4A29] whitespace-nowrap">
                        {row.assessment_score != null ? `${row.assessment_score}/100` : 'Unscored'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* AI Crop Disease Detection Option Modal: Take a Picture vs Upload Picture */}
      {diseaseModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="disease-chooser-title"
          onClick={() => {
            setDiseaseModalOpen(false);
            setDiseaseUploadError(null);
          }}
        >
          <div
            className="w-full max-w-2xl rounded-2xl bg-white border border-[#BDD1C5] shadow-2xl p-7 sm:p-8 space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-4 min-w-0">
                <div className="w-14 h-14 rounded-xl bg-[#E2F1E8] border border-[#C1DEC9] text-[#0E4A29] flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-7 h-7" strokeWidth={2.2} />
                </div>
                <div className="min-w-0">
                  <h2
                    id="disease-chooser-title"
                    className="text-2xl font-extrabold text-[#07170F] leading-snug"
                  >
                    AI Crop Disease Detection
                  </h2>
                  <p className="text-[15px] sm:text-base text-[#182E22] mt-1.5 leading-[1.65]">
                    Choose how you want to inspect your crop leaf, stem, or fruit photo. Possible diseases, precautions, and treatments will be shown in your selected language.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDiseaseModalOpen(false);
                  setDiseaseUploadError(null);
                }}
                aria-label="Close modal"
                className="w-11 h-11 rounded-xl hover:bg-[#EAF4EE] text-[#07170F] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 items-stretch">
              <button
                type="button"
                onClick={handleModalTakePicture}
                className="min-h-[200px] p-6 sm:p-7 rounded-2xl border-2 border-[#1B5E3A] bg-[#EDF7F1] hover:bg-[#DFEFE5] text-left transition-colors flex flex-col justify-between gap-4 cursor-pointer group"
              >
                <div className="w-14 h-14 rounded-xl bg-[#1B5E3A] text-white flex items-center justify-center shrink-0">
                  <Camera className="w-7 h-7" strokeWidth={2.2} />
                </div>
                <div>
                  <div className="text-xl font-extrabold text-[#0A2E1B] leading-snug">
                    Take a Picture
                  </div>
                  <p className="text-[15px] text-[#182E22] mt-1.5 leading-relaxed">
                    Open your camera to capture a live close-up photo of the affected plant.
                  </p>
                </div>
              </button>

              <label className="min-h-[200px] p-6 sm:p-7 rounded-2xl border-2 border-[#ACC4B6] hover:border-[#1B5E3A] bg-white hover:bg-[#F4FAF6] text-left transition-colors flex flex-col justify-between gap-4 cursor-pointer group">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleModalUploadChange}
                  className="sr-only"
                />
                <div className="w-14 h-14 rounded-xl bg-[#E2F1E8] border border-[#C1DEC9] text-[#0E4A29] flex items-center justify-center shrink-0">
                  <Upload className="w-7 h-7" strokeWidth={2.2} />
                </div>
                <div>
                  <div className="text-xl font-extrabold text-[#07170F] leading-snug">
                    Upload Picture
                  </div>
                  <p className="text-[15px] text-[#182E22] mt-1.5 leading-relaxed">
                    Select an existing leaf, stem, or fruit image from your gallery or device files.
                  </p>
                </div>
              </label>
            </div>

            {diseaseUploadError && (
              <div className="p-4 rounded-xl bg-[#FEF2F2] border border-[#F5A8A8] text-[15px] font-medium text-[#991B1B]">
                {diseaseUploadError}
              </div>
            )}

            <div className="pt-4 border-t border-[#DCE8E0] flex flex-wrap items-center justify-between gap-3 text-[15px] text-[#182E22]">
              <div>
                Selected language:{' '}
                <strong className="text-[#07170F] notranslate">
                  {currentLangOption.nativeLabel}
                </strong>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDiseaseModalOpen(false);
                  onNavigate('disease-detection');
                }}
                className="font-bold text-[#0E4A29] hover:underline cursor-pointer"
              >
                Open Disease Scanner Page
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
