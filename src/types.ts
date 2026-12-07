export type NavSection =
  | 'dashboard'
  | 'soil-analysis'
  | 'upload-report'
  | 'crop-recommendation'
  | 'plant-scanner'
  | 'disease-detection'
  | 'profit-market'
  | 'fertilizers'
  | 'nearby-shops'
  | 'history'
  | 'voice-assistant'
  | 'chatbot'
  | 'how-to-use'
  | 'profile';

export type LanguageCode = 'en' | 'te' | 'hi' | 'ta' | 'kn' | 'mr' | 'bn';

export interface DiseaseLaunchRequest {
  mode: 'camera' | 'upload';
  file?: File;
  autoAnalyze?: boolean;
  nonce: number;
}

export interface LanguageOption {
  code: LanguageCode;
  label: string;
  nativeLabel: string;
  speechLocale: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'en', label: 'English', nativeLabel: 'English', speechLocale: 'en-IN' },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు', speechLocale: 'te-IN' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', speechLocale: 'hi-IN' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்', speechLocale: 'ta-IN' },
  { code: 'kn', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', speechLocale: 'kn-IN' },
  { code: 'mr', label: 'Marathi', nativeLabel: 'मराठी', speechLocale: 'mr-IN' },
  { code: 'bn', label: 'Bengali', nativeLabel: 'বাংলা', speechLocale: 'bn-IN' },
];

export interface UserProfile {
  id: number;
  username: string;
  full_name: string;
  state_region: string;
  district: string;
  farm_size_acres: number;
  preferred_language: LanguageCode;
  is_demo: number;
}

export interface UserPreferences {
  preferred_language: LanguageCode;
  default_area_unit: 'acres' | 'hectares';
  voice_speed: number;
  voice_enabled: number;
}

export interface DeficiencyItem {
  parameter: string;
  measuredValue: string;
  rating: string;
  severity: 'Critical' | 'Moderate' | 'Healthy';
  explanation: string;
  action: string;
}

export interface ImprovementStep {
  priority: 'Immediate' | 'Pre-Sowing' | 'In-Season' | 'Long-Term';
  targetParameter: string;
  whatToImprove: string;
  whyItMatters: string;
  farmerActionSteps: string[];
  estimatedTimeline: string;
}

export interface SoilEvaluationResult {
  score: number | null;
  maxPossibleScore: number;
  parametersEvaluated: number;
  totalParameters: number;
  methodology: string;
  missingParameters: string[];
  conditionLabel: string;
  summary: string;
  deficiencies: DeficiencyItem[];
  improvementPlan: ImprovementStep[];
}

export interface SoilImageObservation {
  isValidSoilImage: boolean;
  imageQuality: 'Good' | 'Acceptable' | 'Poor';
  qualityNotes: string;
  visualColor: string;
  preliminarySoilClass: string;
  visibleTextureAppearance: string;
  visibleMoistureCue: string;
  visibleOrganicResidue: string;
  scientificLimitationNotice: string;
  suggestedNextLabTests: string[];
}

export interface SoilAnalysisRecord {
  id: number;
  plot_name: string;
  source_type: 'image_preliminary' | 'lab_verified' | 'sensor_measured' | 'combined';
  ph: number | null;
  nitrogen_kg_ha: number | null;
  phosphorus_kg_ha: number | null;
  potassium_kg_ha: number | null;
  organic_carbon_pct: number | null;
  ec_ds_m: number | null;
  soil_texture: string | null;
  climate_zone: string | null;
  water_availability: string | null;
  assessment_score: number | null;
  score_methodology: string | null;
  deficiencies: DeficiencyItem[];
  soil_condition_summary: string | null;
  improvement_plan: ImprovementStep[];
  created_at: string;
}

export interface CropProfile {
  name: string;
  category: string;
  season: string;
  phMin: number;
  phMax: number;
  ecMax: number;
  minN: number;
  minP: number;
  minK: number;
  minOC: number;
  preferredSoils: string[];
  waterNeed: 'Low' | 'Moderate' | 'High';
  climates: string[];
  targetN_kg_ha: number;
  targetP_kg_ha: number;
  targetK_kg_ha: number;
  typicalYieldQuintalsPerAcre: number;
  durationDays: string;
  nutrientNotes: string;
  waterNotes: string;
}

export interface HistoricalPricePoint {
  period: string;
  monthIndex: number;
  year: number;
  pricePerQuintal: number;
  minPrice: number;
  maxPrice: number;
}

export interface CropCostBreakdown {
  seed: number;
  fertilizer: number;
  labour: number;
  irrigation: number;
  other: number;
  totalPerAcre: number;
}

export interface CropEconomics {
  areaAcres: number;
  expectedYieldPerAcre: number;
  expectedYieldTotal: number;
  currentModalPrice: number;
  historicalMinPrice: number;
  historicalMaxPrice: number;
  historicalAvgPrice: number;
  priceTrend: 'Up' | 'Stable' | 'Down';
  priceChangePct: number;
  referenceMarket: string;
  referenceState: string;
  historicalPrices: HistoricalPricePoint[];
  costBreakdownPerAcre: CropCostBreakdown;
  cultivationCostPerAcre: number;
  totalCultivationCost: number;
  expectedRevenuePerAcre: number;
  totalExpectedRevenue: number;
  estimatedProfitPerAcre: number;
  totalEstimatedProfit: number;
  roiPercent: number;
  isProfitable: boolean;
  profitabilityStatus: 'High Profit' | 'Moderate Profit' | 'Marginal' | 'Potential Loss';
  isRegionalSpecialty: boolean;
  dataSourceNotice: string;
}

export interface ResolvedLocationProfile {
  locationLabel: string;
  cityOrVillage: string;
  subdistrict?: string;
  district: string;
  state: string;
  country: string;
  postalCode?: string;
  formattedAddress?: string;
  lat: number;
  lng: number;
  accuracyMeters?: number | null;
  precisionTier?: 'high_gps' | 'moderate_gps' | 'approximate_network' | 'manual_verified';
  geocodeSource?: string;
  inferredClimateZone: string;
  inferredSoilTexture: string;
  inferredWaterAvailability: 'Low' | 'Moderate' | 'High';
  agroClimaticZone: string;
  regionalTopCrops: string[];
  detectionMethod: 'gps' | 'manual_search' | 'map_pin';
  capturedAt?: string;
  isCoarseNetworkFix?: boolean;
  weather?: {
    available: boolean;
    source: string;
    temperatureC: number | null;
    humidityPct: number | null;
    windKmh: number | null;
    next3DaysRainMm: number | null;
  };
}

export interface LocationSuggestion {
  label: string;
  cityOrVillage: string;
  district: string;
  state: string;
  country: string;
  lat: number;
  lng: number;
}

export interface CropSuitabilityEvaluation {
  crop: CropProfile;
  suitabilityScore: number;
  bucket: 'recommended' | 'needs_improvement' | 'avoid';
  verdict: string;
  reasonsMatched: string[];
  limitingFactors: string[];
  requiredImprovements: string[];
  economics?: CropEconomics;
}

export interface FertilizerPlan {
  cropName: string;
  areaAcres: number;
  hasLabNPK: boolean;
  confidenceNote: string;
  adjustmentsApplied: string[];
  products: Array<{
    fertilizer: string;
    nutrientSupplied: string;
    quantityKgPerAcre: number | null;
    totalQuantityKg: number | null;
    applicationTiming: string;
    precaution: string;
  }>;
  organicRecommendations: string[];
  amendmentRecommendations: string[];
}

export interface MarketPriceRecord {
  crop: string;
  variety: string;
  market: string;
  state: string;
  minPrice: number;
  maxPrice: number;
  modalPrice: number;
  unit: string;
  trend: 'Up' | 'Stable' | 'Down';
  source: string;
  lastUpdated: string;
  isDemoData: boolean;
}

export interface PlantScanRecord {
  id: number;
  plant_name: string;
  scientific_name: string;
  confidence_level: string;
  confidence_notes: string;
  plant_info: string;
  fruit_info: string;
  suitable_soil: string;
  preferred_ph_min: number;
  preferred_ph_max: number;
  farmer_soil_compatibility: string;
  created_at: string;
}

export interface DiseaseDetectionRecord {
  id: number;
  crop_name: string;
  is_healthy: number;
  disease_name: string;
  pathogen_type: string | null;
  severity_level: string;
  severity_score_pct: number;
  confidence_level: string;
  symptoms: string[];
  precautions: string[];
  organic_treatments: string[];
  chemical_treatments: string[];
  voice_explanation: string;
  language: string;
  created_at: string;
}

export interface ProfitCalculationRecord {
  id: number;
  crop_name: string;
  area_acres: number;
  expected_yield_quintals: number;
  selling_price_per_quintal: number;
  seed_cost: number;
  fertilizer_cost: number;
  labour_cost: number;
  irrigation_cost: number;
  other_cost: number;
  total_cost: number;
  expected_revenue: number;
  estimated_profit: number;
  market_source: string;
  market_location: string;
  is_demo_price: number;
  created_at: string;
}

export interface UploadedReportRecord {
  id: number;
  original_filename: string;
  mime_type: string;
  file_size_bytes: number;
  ocr_status: string;
  extracted_parameters: Record<string, unknown>;
  missing_fields: string[];
  ai_summary: string;
  regional_language: string;
  regional_explanation: string | null;
  verified_by_farmer: number;
  created_at: string;
}

export interface SavedPdfRecord {
  id: number;
  report_type: string;
  title: string;
  reference_id: number | null;
  created_at: string;
}

export interface HistoryOverview {
  soilAnalyses: SoilAnalysisRecord[];
  uploadedReports: UploadedReportRecord[];
  cropRecommendations: Array<{
    id: number;
    soil_type: string;
    climate: string;
    water_availability: string;
    region: string;
    recommended_crops: CropSuitabilityEvaluation[];
    needs_improvement_crops: CropSuitabilityEvaluation[];
    avoid_crops: CropSuitabilityEvaluation[];
    created_at: string;
  }>;
  plantScans: PlantScanRecord[];
  diseaseDetections?: DiseaseDetectionRecord[];
  profitCalculations: ProfitCalculationRecord[];
  savedPdfs: SavedPdfRecord[];
}
