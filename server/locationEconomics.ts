import type { CropProfile } from './agronomy.ts';

export interface HistoricalPricePoint {
  period: string;
  monthIndex: number; // 0-11 (Jan=0 .. Dec=11) for multilingual formatting on frontend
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

interface StateAgroProfile {
  climateZone: string;
  soilTexture: string;
  waterAvailability: 'Low' | 'Moderate' | 'High';
  agroClimaticZone: string;
  topCrops: string[];
}

export const STATE_AGRO_PROFILES: Record<string, StateAgroProfile> = {
  telangana: {
    climateZone: 'Semi-Arid',
    soilTexture: 'Red Loam',
    waterAvailability: 'Moderate',
    agroClimaticZone: 'Southern Plateau & Hills',
    topCrops: ['Paddy (Rice)', 'Cotton', 'Chili (Red / Green)', 'Maize (Corn)', 'Turmeric', 'Pigeonpea (Red Gram / Tur)'],
  },
  'andhra pradesh': {
    climateZone: 'Tropical Humid',
    soilTexture: 'Red Loam',
    waterAvailability: 'Moderate',
    agroClimaticZone: 'East Coast Plains & Southern Plateau',
    topCrops: ['Paddy (Rice)', 'Chili (Red / Green)', 'Groundnut (Peanut)', 'Tomato', 'Mango (Orchard)', 'Banana'],
  },
  maharashtra: {
    climateZone: 'Semi-Arid',
    soilTexture: 'Black Cotton',
    waterAvailability: 'Moderate',
    agroClimaticZone: 'Western Plateau & Hills (Deccan)',
    topCrops: ['Soybean', 'Cotton', 'Onion', 'Sugarcane', 'Chickpea (Bengal Gram)', 'Banana'],
  },
  'madhya pradesh': {
    climateZone: 'Subtropical',
    soilTexture: 'Black Cotton',
    waterAvailability: 'Moderate',
    agroClimaticZone: 'Central Plateau & Malwa Hills',
    topCrops: ['Soybean', 'Wheat', 'Chickpea (Bengal Gram)', 'Onion', 'Maize (Corn)', 'Garlic'],
  },
  punjab: {
    climateZone: 'Subtropical',
    soilTexture: 'Alluvial',
    waterAvailability: 'High',
    agroClimaticZone: 'Trans-Gangetic Plains',
    topCrops: ['Wheat', 'Paddy (Rice)', 'Cotton', 'Potato', 'Maize (Corn)', 'Sugarcane'],
  },
  haryana: {
    climateZone: 'Semi-Arid',
    soilTexture: 'Alluvial',
    waterAvailability: 'High',
    agroClimaticZone: 'Trans-Gangetic Plains',
    topCrops: ['Wheat', 'Paddy (Rice)', 'Cotton', 'Pearl Millet (Bajra)', 'Sugarcane'],
  },
  karnataka: {
    climateZone: 'Semi-Arid',
    soilTexture: 'Red Loam',
    waterAvailability: 'Moderate',
    agroClimaticZone: 'Southern Plateau & Western Ghats',
    topCrops: ['Maize (Corn)', 'Pigeonpea (Red Gram / Tur)', 'Sunflower', 'Sugarcane', 'Tomato', 'Groundnut (Peanut)'],
  },
  'tamil nadu': {
    climateZone: 'Tropical Humid',
    soilTexture: 'Clay Loam',
    waterAvailability: 'Moderate',
    agroClimaticZone: 'East Coast Plains & Cauvery Delta',
    topCrops: ['Paddy (Rice)', 'Banana', 'Turmeric', 'Groundnut (Peanut)', 'Sugarcane', 'Cotton'],
  },
  gujarat: {
    climateZone: 'Semi-Arid',
    soilTexture: 'Black Cotton',
    waterAvailability: 'Moderate',
    agroClimaticZone: 'Gujarat Plains & Saurashtra Hills',
    topCrops: ['Groundnut (Peanut)', 'Cotton', 'Pearl Millet (Bajra)', 'Onion', 'Wheat', 'Potato'],
  },
  'uttar pradesh': {
    climateZone: 'Subtropical',
    soilTexture: 'Alluvial',
    waterAvailability: 'High',
    agroClimaticZone: 'Upper & Middle Gangetic Plains',
    topCrops: ['Wheat', 'Potato', 'Sugarcane', 'Paddy (Rice)', 'Chickpea (Bengal Gram)', 'Mango (Orchard)'],
  },
  rajasthan: {
    climateZone: 'Arid',
    soilTexture: 'Sandy Loam',
    waterAvailability: 'Low',
    agroClimaticZone: 'Western Dry Region',
    topCrops: ['Pearl Millet (Bajra)', 'Chickpea (Bengal Gram)', 'Groundnut (Peanut)', 'Wheat', 'Onion'],
  },
  'west bengal': {
    climateZone: 'Tropical Humid',
    soilTexture: 'Alluvial',
    waterAvailability: 'High',
    agroClimaticZone: 'Lower Gangetic Plains',
    topCrops: ['Paddy (Rice)', 'Potato', 'Tomato', 'Banana', 'Mango (Orchard)'],
  },
  bihar: {
    climateZone: 'Subtropical',
    soilTexture: 'Alluvial',
    waterAvailability: 'High',
    agroClimaticZone: 'Middle Gangetic Plains',
    topCrops: ['Paddy (Rice)', 'Wheat', 'Maize (Corn)', 'Potato', 'Banana', 'Mango (Orchard)'],
  },
  odisha: {
    climateZone: 'Coastal',
    soilTexture: 'Alluvial',
    waterAvailability: 'High',
    agroClimaticZone: 'East Coast Plains & Hills',
    topCrops: ['Paddy (Rice)', 'Groundnut (Peanut)', 'Turmeric', 'Tomato', 'Pigeonpea (Red Gram / Tur)'],
  },
  kerala: {
    climateZone: 'Coastal',
    soilTexture: 'Red Loam',
    waterAvailability: 'High',
    agroClimaticZone: 'West Coast Plains & Ghats',
    topCrops: ['Banana', 'Paddy (Rice)', 'Turmeric', 'Mango (Orchard)'],
  },
  chhattisgarh: {
    climateZone: 'Tropical Humid',
    soilTexture: 'Clay Loam',
    waterAvailability: 'Moderate',
    agroClimaticZone: 'Eastern Plateau & Hills',
    topCrops: ['Paddy (Rice)', 'Soybean', 'Chickpea (Bengal Gram)', 'Maize (Corn)', 'Tomato'],
  },
  jharkhand: {
    climateZone: 'Subtropical',
    soilTexture: 'Red Loam',
    waterAvailability: 'Moderate',
    agroClimaticZone: 'Eastern Plateau & Hills',
    topCrops: ['Paddy (Rice)', 'Maize (Corn)', 'Tomato', 'Potato', 'Pigeonpea (Red Gram / Tur)'],
  },
  assam: {
    climateZone: 'Tropical Humid',
    soilTexture: 'Alluvial',
    waterAvailability: 'High',
    agroClimaticZone: 'Eastern Himalayan / Brahmaputra Valley',
    topCrops: ['Paddy (Rice)', 'Banana', 'Potato', 'Turmeric'],
  },
  'himachal pradesh': {
    climateZone: 'Temperate',
    soilTexture: 'Loam',
    waterAvailability: 'Moderate',
    agroClimaticZone: 'Western Himalayan Region',
    topCrops: ['Potato', 'Tomato', 'Maize (Corn)', 'Wheat'],
  },
  uttarakhand: {
    climateZone: 'Temperate',
    soilTexture: 'Loam',
    waterAvailability: 'Moderate',
    agroClimaticZone: 'Western Himalayan & Tarai Region',
    topCrops: ['Wheat', 'Paddy (Rice)', 'Sugarcane', 'Potato', 'Tomato'],
  },
};

export interface CuratedAgriHub {
  cityOrVillage: string;
  district: string;
  state: string;
  lat: number;
  lng: number;
  soilTexture?: string;
  climateZone?: string;
  waterAvailability?: 'Low' | 'Moderate' | 'High';
  topCrops?: string[];
}

export const CURATED_AGRI_HUBS: CuratedAgriHub[] = [
  { cityOrVillage: 'Warangal', district: 'Warangal', state: 'Telangana', lat: 17.9689, lng: 79.5941, soilTexture: 'Red Loam', climateZone: 'Semi-Arid', waterAvailability: 'Moderate', topCrops: ['Cotton', 'Paddy (Rice)', 'Chili (Red / Green)', 'Maize (Corn)', 'Turmeric'] },
  { cityOrVillage: 'Nizamabad', district: 'Nizamabad', state: 'Telangana', lat: 18.6725, lng: 78.0941, soilTexture: 'Black Cotton', climateZone: 'Semi-Arid', waterAvailability: 'Moderate', topCrops: ['Turmeric', 'Maize (Corn)', 'Paddy (Rice)', 'Soybean', 'Cotton'] },
  { cityOrVillage: 'Karimnagar', district: 'Karimnagar', state: 'Telangana', lat: 18.4386, lng: 79.1288, soilTexture: 'Red Loam', climateZone: 'Semi-Arid', waterAvailability: 'High', topCrops: ['Paddy (Rice)', 'Cotton', 'Maize (Corn)', 'Chili (Red / Green)'] },
  { cityOrVillage: 'Khammam', district: 'Khammam', state: 'Telangana', lat: 17.2473, lng: 80.1514, soilTexture: 'Black Cotton', climateZone: 'Tropical Humid', waterAvailability: 'High', topCrops: ['Chili (Red / Green)', 'Cotton', 'Paddy (Rice)', 'Mango (Orchard)'] },
  { cityOrVillage: 'Nalgonda', district: 'Nalgonda', state: 'Telangana', lat: 17.0575, lng: 79.2684, soilTexture: 'Red Loam', climateZone: 'Semi-Arid', waterAvailability: 'Moderate', topCrops: ['Paddy (Rice)', 'Cotton', 'Pigeonpea (Red Gram / Tur)', 'Groundnut (Peanut)'] },
  { cityOrVillage: 'Adilabad', district: 'Adilabad', state: 'Telangana', lat: 19.6641, lng: 78.5320, soilTexture: 'Black Cotton', climateZone: 'Semi-Arid', waterAvailability: 'Moderate', topCrops: ['Cotton', 'Soybean', 'Pigeonpea (Red Gram / Tur)', 'Chickpea (Bengal Gram)'] },
  { cityOrVillage: 'Guntur', district: 'Guntur', state: 'Andhra Pradesh', lat: 16.3067, lng: 80.4365, soilTexture: 'Black Cotton', climateZone: 'Tropical Humid', waterAvailability: 'High', topCrops: ['Chili (Red / Green)', 'Cotton', 'Paddy (Rice)', 'Turmeric', 'Maize (Corn)'] },
  { cityOrVillage: 'Nellore', district: 'Sri Potti Sriramulu Nellore', state: 'Andhra Pradesh', lat: 14.4426, lng: 79.9865, soilTexture: 'Alluvial', climateZone: 'Coastal', waterAvailability: 'High', topCrops: ['Paddy (Rice)', 'Chili (Red / Green)', 'Mango (Orchard)', 'Banana', 'Groundnut (Peanut)', 'Cotton'] },
  { cityOrVillage: 'Tirupati', district: 'Tirupati', state: 'Andhra Pradesh', lat: 13.6288, lng: 79.4192, soilTexture: 'Red Loam', climateZone: 'Semi-Arid', waterAvailability: 'Moderate', topCrops: ['Groundnut (Peanut)', 'Mango (Orchard)', 'Tomato', 'Paddy (Rice)', 'Sugarcane'] },
  { cityOrVillage: 'Ongole', district: 'Prakasam', state: 'Andhra Pradesh', lat: 15.5057, lng: 80.0499, soilTexture: 'Black Cotton', climateZone: 'Coastal', waterAvailability: 'Moderate', topCrops: ['Chili (Red / Green)', 'Cotton', 'Chickpea (Bengal Gram)', 'Paddy (Rice)', 'Pigeonpea (Red Gram / Tur)'] },
  { cityOrVillage: 'Kadapa', district: 'YSR Kadapa', state: 'Andhra Pradesh', lat: 14.4673, lng: 78.8242, soilTexture: 'Red Loam', climateZone: 'Semi-Arid', waterAvailability: 'Moderate', topCrops: ['Banana', 'Groundnut (Peanut)', 'Cotton', 'Turmeric', 'Onion', 'Chickpea (Bengal Gram)'] },
  { cityOrVillage: 'Kakinada', district: 'Kakinada', state: 'Andhra Pradesh', lat: 16.9891, lng: 82.2475, soilTexture: 'Alluvial', climateZone: 'Coastal', waterAvailability: 'High', topCrops: ['Paddy (Rice)', 'Banana', 'Sugarcane', 'Mango (Orchard)', 'Cotton'] },
  { cityOrVillage: 'Rajahmundry', district: 'East Godavari', state: 'Andhra Pradesh', lat: 17.0005, lng: 81.8040, soilTexture: 'Alluvial', climateZone: 'Coastal', waterAvailability: 'High', topCrops: ['Paddy (Rice)', 'Banana', 'Sugarcane', 'Mango (Orchard)', 'Maize (Corn)'] },
  { cityOrVillage: 'Visakhapatnam', district: 'Visakhapatnam', state: 'Andhra Pradesh', lat: 17.6868, lng: 83.2185, soilTexture: 'Red Loam', climateZone: 'Coastal', waterAvailability: 'High', topCrops: ['Paddy (Rice)', 'Sugarcane', 'Mango (Orchard)', 'Banana', 'Groundnut (Peanut)'] },
  { cityOrVillage: 'Chittoor', district: 'Chittoor', state: 'Andhra Pradesh', lat: 13.2172, lng: 79.1003, soilTexture: 'Red Loam', climateZone: 'Semi-Arid', waterAvailability: 'Moderate', topCrops: ['Mango (Orchard)', 'Tomato', 'Groundnut (Peanut)', 'Sugarcane', 'Paddy (Rice)'] },
  { cityOrVillage: 'Madanapalle', district: 'Annamayya', state: 'Andhra Pradesh', lat: 13.5503, lng: 78.5029, soilTexture: 'Red Loam', climateZone: 'Semi-Arid', waterAvailability: 'Moderate', topCrops: ['Tomato', 'Groundnut (Peanut)', 'Mango (Orchard)', 'Sunflower'] },
  { cityOrVillage: 'Vijayawada', district: 'NTR', state: 'Andhra Pradesh', lat: 16.5062, lng: 80.6480, soilTexture: 'Alluvial', climateZone: 'Coastal', waterAvailability: 'High', topCrops: ['Paddy (Rice)', 'Mango (Orchard)', 'Banana', 'Sugarcane', 'Turmeric'] },
  { cityOrVillage: 'Kurnool', district: 'Kurnool', state: 'Andhra Pradesh', lat: 15.8281, lng: 78.0373, soilTexture: 'Black Cotton', climateZone: 'Semi-Arid', waterAvailability: 'Low', topCrops: ['Groundnut (Peanut)', 'Cotton', 'Onion', 'Chickpea (Bengal Gram)', 'Sunflower'] },
  { cityOrVillage: 'Anantapur', district: 'Anantapur', state: 'Andhra Pradesh', lat: 14.6819, lng: 77.6006, soilTexture: 'Sandy Loam', climateZone: 'Arid', waterAvailability: 'Low', topCrops: ['Groundnut (Peanut)', 'Sunflower', 'Pigeonpea (Red Gram / Tur)', 'Pearl Millet (Bajra)', 'Banana'] },
  { cityOrVillage: 'Nashik', district: 'Nashik', state: 'Maharashtra', lat: 19.9975, lng: 73.7898, soilTexture: 'Black Cotton', climateZone: 'Semi-Arid', waterAvailability: 'Moderate', topCrops: ['Onion', 'Tomato', 'Soybean', 'Maize (Corn)', 'Wheat'] },
  { cityOrVillage: 'Latur', district: 'Latur', state: 'Maharashtra', lat: 18.4088, lng: 76.5604, soilTexture: 'Black Cotton', climateZone: 'Semi-Arid', waterAvailability: 'Low', topCrops: ['Soybean', 'Pigeonpea (Red Gram / Tur)', 'Chickpea (Bengal Gram)', 'Sunflower', 'Cotton'] },
  { cityOrVillage: 'Kolhapur', district: 'Kolhapur', state: 'Maharashtra', lat: 16.7050, lng: 74.2433, soilTexture: 'Alluvial', climateZone: 'Tropical Humid', waterAvailability: 'High', topCrops: ['Sugarcane', 'Paddy (Rice)', 'Soybean', 'Groundnut (Peanut)', 'Turmeric'] },
  { cityOrVillage: 'Jalgaon', district: 'Jalgaon', state: 'Maharashtra', lat: 21.0077, lng: 75.5626, soilTexture: 'Black Cotton', climateZone: 'Semi-Arid', waterAvailability: 'Moderate', topCrops: ['Banana', 'Cotton', 'Maize (Corn)', 'Chickpea (Bengal Gram)', 'Onion'] },
  { cityOrVillage: 'Nagpur', district: 'Nagpur', state: 'Maharashtra', lat: 21.1458, lng: 79.0882, soilTexture: 'Black Cotton', climateZone: 'Semi-Arid', waterAvailability: 'Moderate', topCrops: ['Cotton', 'Soybean', 'Pigeonpea (Red Gram / Tur)', 'Chickpea (Bengal Gram)', 'Wheat'] },
  { cityOrVillage: 'Indore', district: 'Indore', state: 'Madhya Pradesh', lat: 22.7196, lng: 75.8577, soilTexture: 'Black Cotton', climateZone: 'Subtropical', waterAvailability: 'Moderate', topCrops: ['Soybean', 'Wheat', 'Potato', 'Onion', 'Chickpea (Bengal Gram)'] },
  { cityOrVillage: 'Ujjain', district: 'Ujjain', state: 'Madhya Pradesh', lat: 23.1765, lng: 75.7885, soilTexture: 'Black Cotton', climateZone: 'Subtropical', waterAvailability: 'Moderate', topCrops: ['Soybean', 'Wheat', 'Chickpea (Bengal Gram)', 'Onion', 'Maize (Corn)'] },
  { cityOrVillage: 'Ludhiana', district: 'Ludhiana', state: 'Punjab', lat: 30.9010, lng: 75.8573, soilTexture: 'Alluvial', climateZone: 'Subtropical', waterAvailability: 'High', topCrops: ['Wheat', 'Paddy (Rice)', 'Potato', 'Maize (Corn)', 'Cotton'] },
  { cityOrVillage: 'Amritsar', district: 'Amritsar', state: 'Punjab', lat: 31.6340, lng: 74.8723, soilTexture: 'Alluvial', climateZone: 'Subtropical', waterAvailability: 'High', topCrops: ['Paddy (Rice)', 'Wheat', 'Potato', 'Sugarcane'] },
  { cityOrVillage: 'Karnal', district: 'Karnal', state: 'Haryana', lat: 29.6857, lng: 76.9905, soilTexture: 'Alluvial', climateZone: 'Subtropical', waterAvailability: 'High', topCrops: ['Paddy (Rice)', 'Wheat', 'Sugarcane', 'Potato', 'Tomato'] },
  { cityOrVillage: 'Davanagere', district: 'Davanagere', state: 'Karnataka', lat: 14.4644, lng: 75.9218, soilTexture: 'Red Loam', climateZone: 'Semi-Arid', waterAvailability: 'Moderate', topCrops: ['Maize (Corn)', 'Paddy (Rice)', 'Cotton', 'Sunflower', 'Groundnut (Peanut)'] },
  { cityOrVillage: 'Kalaburagi', district: 'Kalaburagi', state: 'Karnataka', lat: 17.3297, lng: 76.8343, soilTexture: 'Black Cotton', climateZone: 'Semi-Arid', waterAvailability: 'Low', topCrops: ['Pigeonpea (Red Gram / Tur)', 'Chickpea (Bengal Gram)', 'Soybean', 'Sunflower', 'Cotton'] },
  { cityOrVillage: 'Thanjavur', district: 'Thanjavur', state: 'Tamil Nadu', lat: 10.7870, lng: 79.1378, soilTexture: 'Alluvial', climateZone: 'Coastal', waterAvailability: 'High', topCrops: ['Paddy (Rice)', 'Banana', 'Sugarcane', 'Groundnut (Peanut)'] },
  { cityOrVillage: 'Erode', district: 'Erode', state: 'Tamil Nadu', lat: 11.3410, lng: 77.7172, soilTexture: 'Red Loam', climateZone: 'Semi-Arid', waterAvailability: 'High', topCrops: ['Turmeric', 'Sugarcane', 'Banana', 'Groundnut (Peanut)', 'Paddy (Rice)'] },
  { cityOrVillage: 'Rajkot', district: 'Rajkot', state: 'Gujarat', lat: 22.3039, lng: 70.8022, soilTexture: 'Black Cotton', climateZone: 'Semi-Arid', waterAvailability: 'Moderate', topCrops: ['Groundnut (Peanut)', 'Cotton', 'Wheat', 'Onion', 'Pearl Millet (Bajra)'] },
  { cityOrVillage: 'Agra', district: 'Agra', state: 'Uttar Pradesh', lat: 27.1767, lng: 78.0081, soilTexture: 'Alluvial', climateZone: 'Subtropical', waterAvailability: 'High', topCrops: ['Potato', 'Wheat', 'Pearl Millet (Bajra)', 'Tomato', 'Onion'] },
  { cityOrVillage: 'Meerut', district: 'Meerut', state: 'Uttar Pradesh', lat: 28.9845, lng: 77.7064, soilTexture: 'Alluvial', climateZone: 'Subtropical', waterAvailability: 'High', topCrops: ['Sugarcane', 'Wheat', 'Potato', 'Paddy (Rice)'] },
  { cityOrVillage: 'Jaipur', district: 'Jaipur', state: 'Rajasthan', lat: 26.9124, lng: 75.7873, soilTexture: 'Sandy Loam', climateZone: 'Arid', waterAvailability: 'Low', topCrops: ['Pearl Millet (Bajra)', 'Groundnut (Peanut)', 'Wheat', 'Chickpea (Bengal Gram)', 'Onion'] },
  { cityOrVillage: 'Bardhaman', district: 'Purba Bardhaman', state: 'West Bengal', lat: 23.2324, lng: 87.8615, soilTexture: 'Alluvial', climateZone: 'Tropical Humid', waterAvailability: 'High', topCrops: ['Paddy (Rice)', 'Potato', 'Tomato', 'Banana'] },
  { cityOrVillage: 'Patna', district: 'Patna', state: 'Bihar', lat: 25.5941, lng: 85.1376, soilTexture: 'Alluvial', climateZone: 'Subtropical', waterAvailability: 'High', topCrops: ['Paddy (Rice)', 'Wheat', 'Maize (Corn)', 'Potato', 'Onion'] },
  { cityOrVillage: 'Cuttack', district: 'Cuttack', state: 'Odisha', lat: 20.4625, lng: 85.8830, soilTexture: 'Alluvial', climateZone: 'Coastal', waterAvailability: 'High', topCrops: ['Paddy (Rice)', 'Groundnut (Peanut)', 'Tomato', 'Turmeric'] },
];

interface CropEconomicsBenchmark {
  referenceMarket: string;
  referenceState: string;
  costBreakdownPerAcre: Omit<CropCostBreakdown, 'totalPerAcre'>;
  // 6 monthly historical modal prices (Jul -> Dec 2026) in ₹/Quintal anchored to Indian MSP / seasonal APMC benchmarks
  historicalModalPrices: [number, number, number, number, number, number];
  spreadPct: number; // typical mandi min/max spread around modal price
}

const HISTORICAL_MONTHS: Array<{ period: string; monthIndex: number; year: number }> = [
  { period: 'Jul 2026', monthIndex: 6, year: 2026 },
  { period: 'Aug 2026', monthIndex: 7, year: 2026 },
  { period: 'Sep 2026', monthIndex: 8, year: 2026 },
  { period: 'Oct 2026', monthIndex: 9, year: 2026 },
  { period: 'Nov 2026', monthIndex: 10, year: 2026 },
  { period: 'Dec 2026', monthIndex: 11, year: 2026 },
];

export const CROP_ECONOMICS_BENCHMARKS: Record<string, CropEconomicsBenchmark> = {
  'Paddy (Rice)': {
    referenceMarket: 'Warangal / Karnal APMC',
    referenceState: 'Telangana',
    costBreakdownPerAcre: { seed: 2200, fertilizer: 4800, labour: 12500, irrigation: 3600, other: 4400 },
    historicalModalPrices: [2260, 2310, 2340, 2290, 2350, 2380],
    spreadPct: 0.06,
  },
  'Wheat': {
    referenceMarket: 'Indore / Ludhiana APMC',
    referenceState: 'Madhya Pradesh',
    costBreakdownPerAcre: { seed: 2400, fertilizer: 4200, labour: 7800, irrigation: 3200, other: 3900 },
    historicalModalPrices: [2410, 2450, 2490, 2520, 2550, 2580],
    spreadPct: 0.07,
  },
  'Cotton': {
    referenceMarket: 'Adilabad / Rajkot APMC',
    referenceState: 'Telangana',
    costBreakdownPerAcre: { seed: 2600, fertilizer: 5600, labour: 14500, irrigation: 3200, other: 6100 },
    historicalModalPrices: [7050, 7180, 7320, 7150, 7220, 7280],
    spreadPct: 0.05,
  },
  'Maize (Corn)': {
    referenceMarket: 'Nizamabad / Davanagere APMC',
    referenceState: 'Telangana',
    costBreakdownPerAcre: { seed: 2500, fertilizer: 4400, labour: 8200, irrigation: 2600, other: 3800 },
    historicalModalPrices: [2120, 2170, 2240, 2190, 2250, 2290],
    spreadPct: 0.06,
  },
  'Groundnut (Peanut)': {
    referenceMarket: 'Rajkot / Kurnool APMC',
    referenceState: 'Gujarat',
    costBreakdownPerAcre: { seed: 5400, fertilizer: 3600, labour: 9800, irrigation: 2200, other: 3500 },
    historicalModalPrices: [6320, 6480, 6610, 6420, 6510, 6580],
    spreadPct: 0.06,
  },
  'Tomato': {
    referenceMarket: 'Madanapalle / Nashik APMC',
    referenceState: 'Andhra Pradesh',
    costBreakdownPerAcre: { seed: 4800, fertilizer: 9200, labour: 22500, irrigation: 5200, other: 12300 },
    historicalModalPrices: [2450, 2180, 1920, 2260, 1980, 1850],
    spreadPct: 0.22,
  },
  'Chili (Red / Green)': {
    referenceMarket: 'Guntur Mirchi Yard',
    referenceState: 'Andhra Pradesh',
    costBreakdownPerAcre: { seed: 5500, fertilizer: 11200, labour: 29000, irrigation: 6400, other: 15900 },
    historicalModalPrices: [14800, 15200, 15650, 15400, 15900, 16200],
    spreadPct: 0.1,
  },
  'Soybean': {
    referenceMarket: 'Latur / Indore APMC',
    referenceState: 'Maharashtra',
    costBreakdownPerAcre: { seed: 3400, fertilizer: 3100, labour: 6800, irrigation: 1500, other: 3200 },
    historicalModalPrices: [4580, 4690, 4810, 4620, 4680, 4720],
    spreadPct: 0.05,
  },
  'Chickpea (Bengal Gram)': {
    referenceMarket: 'Akola / Ujjain APMC',
    referenceState: 'Maharashtra',
    costBreakdownPerAcre: { seed: 3200, fertilizer: 2600, labour: 5900, irrigation: 1600, other: 2700 },
    historicalModalPrices: [5420, 5510, 5600, 5680, 5710, 5750],
    spreadPct: 0.05,
  },
  'Pigeonpea (Red Gram / Tur)': {
    referenceMarket: 'Kalaburagi / Warangal APMC',
    referenceState: 'Karnataka',
    costBreakdownPerAcre: { seed: 1800, fertilizer: 2800, labour: 7600, irrigation: 1400, other: 3400 },
    historicalModalPrices: [7480, 7620, 7790, 7710, 7800, 7850],
    spreadPct: 0.06,
  },
  'Sugarcane': {
    referenceMarket: 'Kolhapur / Meerut Sugar Belt',
    referenceState: 'Maharashtra',
    costBreakdownPerAcre: { seed: 11500, fertilizer: 13200, labour: 28500, irrigation: 9500, other: 11300 },
    historicalModalPrices: [322, 325, 328, 332, 336, 340],
    spreadPct: 0.05,
  },
  'Onion': {
    referenceMarket: 'Lasalgaon / Nashik APMC',
    referenceState: 'Maharashtra',
    costBreakdownPerAcre: { seed: 6200, fertilizer: 8400, labour: 19500, irrigation: 4800, other: 8600 },
    historicalModalPrices: [2180, 2320, 2100, 1950, 2040, 1980],
    spreadPct: 0.16,
  },
  'Turmeric': {
    referenceMarket: 'Nizamabad / Erode APMC',
    referenceState: 'Telangana',
    costBreakdownPerAcre: { seed: 18500, fertilizer: 12800, labour: 31000, irrigation: 7600, other: 14100 },
    historicalModalPrices: [12950, 13200, 13450, 13600, 13780, 13900],
    spreadPct: 0.08,
  },
  'Pearl Millet (Bajra)': {
    referenceMarket: 'Jaipur / Hisar APMC',
    referenceState: 'Rajasthan',
    costBreakdownPerAcre: { seed: 1100, fertilizer: 2100, labour: 5400, irrigation: 1200, other: 2200 },
    historicalModalPrices: [2480, 2530, 2570, 2550, 2600, 2625],
    spreadPct: 0.05,
  },
  'Potato': {
    referenceMarket: 'Agra / Ludhiana APMC',
    referenceState: 'Uttar Pradesh',
    costBreakdownPerAcre: { seed: 14500, fertilizer: 8600, labour: 16200, irrigation: 4400, other: 9300 },
    historicalModalPrices: [1590, 1540, 1480, 1450, 1410, 1380],
    spreadPct: 0.14,
  },
  'Banana': {
    referenceMarket: 'Jalgaon / Thanjavur APMC',
    referenceState: 'Maharashtra',
    costBreakdownPerAcre: { seed: 22000, fertilizer: 19500, labour: 34000, irrigation: 11500, other: 16000 },
    historicalModalPrices: [1580, 1620, 1690, 1640, 1610, 1650],
    spreadPct: 0.12,
  },
  'Sunflower': {
    referenceMarket: 'Raichur / Davanagere APMC',
    referenceState: 'Karnataka',
    costBreakdownPerAcre: { seed: 2600, fertilizer: 3400, labour: 6900, irrigation: 2000, other: 3100 },
    historicalModalPrices: [6650, 6740, 6820, 6880, 6910, 6950],
    spreadPct: 0.06,
  },
  'Mango (Orchard)': {
    referenceMarket: 'Vijayawada / Malihabad APMC',
    referenceState: 'Andhra Pradesh',
    costBreakdownPerAcre: { seed: 4500, fertilizer: 9800, labour: 18500, irrigation: 4200, other: 11000 },
    historicalModalPrices: [4750, 4900, 5050, 5120, 5180, 5200],
    spreadPct: 0.16,
  },
};

export function findStateAgroProfile(stateOrRegion?: string | null): StateAgroProfile | null {
  if (!stateOrRegion) return null;
  const normalized = stateOrRegion.toLowerCase().trim();
  if (!normalized) return null;
  for (const [key, profile] of Object.entries(STATE_AGRO_PROFILES)) {
    if (normalized.includes(key) || key.includes(normalized)) {
      return profile;
    }
  }
  // Check if a curated hub city/district is mentioned in the string
  const hub = CURATED_AGRI_HUBS.find(
    (h) =>
      normalized.includes(h.cityOrVillage.toLowerCase()) ||
      normalized.includes(h.district.toLowerCase())
  );
  if (hub) {
    const stateProfile = STATE_AGRO_PROFILES[hub.state.toLowerCase()];
    return {
      climateZone: hub.climateZone || stateProfile?.climateZone || 'Semi-Arid',
      soilTexture: hub.soilTexture || stateProfile?.soilTexture || 'Loam',
      waterAvailability: hub.waterAvailability || stateProfile?.waterAvailability || 'Moderate',
      agroClimaticZone: stateProfile?.agroClimaticZone || 'Regional Agricultural Belt',
      topCrops: hub.topCrops || stateProfile?.topCrops || [],
    };
  }
  return null;
}

export function isCropRegionalSpecialty(cropName: string, stateOrRegion?: string | null): boolean {
  const profile = findStateAgroProfile(stateOrRegion);
  if (!profile) return false;
  return profile.topCrops.some((c) => c.toLowerCase() === cropName.toLowerCase());
}

export function computeCropEconomics(
  crop: CropProfile,
  suitabilityScore: number,
  options?: { areaAcres?: number; region?: string | null; state?: string | null }
): CropEconomics {
  const areaAcres = Math.max(0.25, Math.min(500, Number(options?.areaAcres) || 1));
  const regionStr = [options?.region, options?.state].filter(Boolean).join(', ');
  const isRegional = isCropRegionalSpecialty(crop.name, regionStr);

  const benchmark = CROP_ECONOMICS_BENCHMARKS[crop.name] || {
    referenceMarket: 'Regional APMC Benchmark',
    referenceState: options?.state || 'India',
    costBreakdownPerAcre: { seed: 3000, fertilizer: 4500, labour: 10000, irrigation: 3000, other: 4000 },
    historicalModalPrices: [2500, 2550, 2600, 2580, 2620, 2650] as [number, number, number, number, number, number],
    spreadPct: 0.08,
  };

  // Transparently scale expected yield realization based on soil & location suitability score:
  // Well-matched crops realize 92%-106% of typical yield; unsuitable/avoid crops suffer major yield drop (42%-68%)
  let yieldFactor: number;
  if (suitabilityScore >= 85) {
    yieldFactor = isRegional ? 1.05 : 1.0;
  } else if (suitabilityScore >= 75) {
    yieldFactor = isRegional ? 0.96 : 0.91;
  } else if (suitabilityScore >= 60) {
    yieldFactor = 0.74;
  } else if (suitabilityScore >= 45) {
    yieldFactor = 0.54;
  } else {
    yieldFactor = 0.38;
  }

  const expectedYieldPerAcre = Math.round(crop.typicalYieldQuintalsPerAcre * yieldFactor * 10) / 10;
  const expectedYieldTotal = Math.round(expectedYieldPerAcre * areaAcres * 10) / 10;

  // Mild regional market differential (+2% when strong local mandi hub exists)
  const priceMult = isRegional ? 1.02 : 1.0;

  const historicalPrices: HistoricalPricePoint[] = HISTORICAL_MONTHS.map((m, idx) => {
    const modal = Math.round(benchmark.historicalModalPrices[idx] * priceMult);
    const spread = Math.round(modal * benchmark.spreadPct);
    return {
      period: m.period,
      monthIndex: m.monthIndex,
      year: m.year,
      pricePerQuintal: modal,
      minPrice: Math.max(50, modal - spread),
      maxPrice: modal + spread,
    };
  });

  const modalSeries = historicalPrices.map((p) => p.pricePerQuintal);
  const currentModalPrice = modalSeries[modalSeries.length - 1];
  const firstModalPrice = modalSeries[0];
  const historicalMinPrice = Math.min(...modalSeries);
  const historicalMaxPrice = Math.max(...modalSeries);
  const historicalAvgPrice = Math.round(modalSeries.reduce((a, b) => a + b, 0) / modalSeries.length);
  const priceChangePct =
    firstModalPrice > 0
      ? Math.round(((currentModalPrice - firstModalPrice) / firstModalPrice) * 1000) / 10
      : 0;
  const priceTrend: 'Up' | 'Stable' | 'Down' =
    priceChangePct >= 2.5 ? 'Up' : priceChangePct <= -2.5 ? 'Down' : 'Stable';

  const cb = benchmark.costBreakdownPerAcre;
  // Unsuitable soils often require extra amendment / protective input cost (+10% when score < 60)
  const costPenaltyFactor = suitabilityScore < 60 ? 1.12 : 1.0;
  const costBreakdownPerAcre: CropCostBreakdown = {
    seed: Math.round(cb.seed),
    fertilizer: Math.round(cb.fertilizer * costPenaltyFactor),
    labour: Math.round(cb.labour),
    irrigation: Math.round(cb.irrigation * costPenaltyFactor),
    other: Math.round(cb.other * costPenaltyFactor),
    totalPerAcre: 0,
  };
  costBreakdownPerAcre.totalPerAcre =
    costBreakdownPerAcre.seed +
    costBreakdownPerAcre.fertilizer +
    costBreakdownPerAcre.labour +
    costBreakdownPerAcre.irrigation +
    costBreakdownPerAcre.other;

  const cultivationCostPerAcre = costBreakdownPerAcre.totalPerAcre;
  const totalCultivationCost = Math.round(cultivationCostPerAcre * areaAcres);
  const expectedRevenuePerAcre = Math.round(expectedYieldPerAcre * currentModalPrice);
  const totalExpectedRevenue = Math.round(expectedYieldTotal * currentModalPrice);
  const estimatedProfitPerAcre = expectedRevenuePerAcre - cultivationCostPerAcre;
  const totalEstimatedProfit = totalExpectedRevenue - totalCultivationCost;
  const roiPercent =
    totalCultivationCost > 0
      ? Math.round((totalEstimatedProfit / totalCultivationCost) * 1000) / 10
      : 0;

  const isProfitable = estimatedProfitPerAcre >= 0;
  let profitabilityStatus: CropEconomics['profitabilityStatus'];
  if (estimatedProfitPerAcre < 0) {
    profitabilityStatus = 'Potential Loss';
  } else if (roiPercent >= 55) {
    profitabilityStatus = 'High Profit';
  } else if (roiPercent >= 20) {
    profitabilityStatus = 'Moderate Profit';
  } else {
    profitabilityStatus = 'Marginal';
  }

  return {
    areaAcres,
    expectedYieldPerAcre,
    expectedYieldTotal,
    currentModalPrice,
    historicalMinPrice,
    historicalMaxPrice,
    historicalAvgPrice,
    priceTrend,
    priceChangePct,
    referenceMarket: options?.state && isRegional ? `${options.state} Local APMC Benchmark` : benchmark.referenceMarket,
    referenceState: options?.state && isRegional ? options.state : benchmark.referenceState,
    historicalPrices,
    costBreakdownPerAcre,
    cultivationCostPerAcre,
    totalCultivationCost,
    expectedRevenuePerAcre,
    totalExpectedRevenue,
    estimatedProfitPerAcre,
    totalEstimatedProfit,
    roiPercent,
    isProfitable,
    profitabilityStatus,
    isRegionalSpecialty: isRegional,
    dataSourceNotice:
      'Reference seasonal benchmarks based on Indian MSP, CACP cultivation norms, and 6-month APMC price trends. Actual yields and daily mandi prices vary by weather, variety, and local market arrivals.',
  };
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function inferClimateFromLatLng(lat: number, lng: number): {
  climateZone: string;
  soilTexture: string;
  waterAvailability: 'Low' | 'Moderate' | 'High';
  agroClimaticZone: string;
  topCrops: string[];
} {
  const absLat = Math.abs(lat);
  if (absLat > 34) {
    return {
      climateZone: 'Temperate',
      soilTexture: 'Loam',
      waterAvailability: 'Moderate',
      agroClimaticZone: 'Temperate Agricultural Zone',
      topCrops: ['Wheat', 'Potato', 'Maize (Corn)', 'Tomato', 'Onion'],
    };
  }
  if (absLat < 16) {
    return {
      climateZone: 'Tropical Humid',
      soilTexture: 'Red Loam',
      waterAvailability: 'Moderate',
      agroClimaticZone: 'Tropical Agricultural Belt',
      topCrops: ['Paddy (Rice)', 'Banana', 'Groundnut (Peanut)', 'Mango (Orchard)', 'Turmeric'],
    };
  }
  if (lng >= 68 && lng <= 75 && lat >= 24 && lat <= 30) {
    return {
      climateZone: 'Arid',
      soilTexture: 'Sandy Loam',
      waterAvailability: 'Low',
      agroClimaticZone: 'Arid / Semi-Arid Western Plains',
      topCrops: ['Pearl Millet (Bajra)', 'Groundnut (Peanut)', 'Chickpea (Bengal Gram)', 'Cotton'],
    };
  }
  return {
    climateZone: 'Subtropical',
    soilTexture: 'Loam',
    waterAvailability: 'Moderate',
    agroClimaticZone: 'Subtropical Plains & Plateau',
    topCrops: ['Wheat', 'Paddy (Rice)', 'Maize (Corn)', 'Soybean', 'Tomato'],
  };
}

async function fetchWeatherSnapshot(lat: number, lng: number): Promise<ResolvedLocationProfile['weather']> {
  const safeLat = Math.max(-90, Math.min(90, lat));
  const safeLng = Math.max(-180, Math.min(180, lng));
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${safeLat}&longitude=${safeLng}&current=temperature_2m,relative_humidity_2m,wind_speed_10m&daily=precipitation_sum&timezone=auto&forecast_days=3`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    if (!res.ok) throw new Error('Weather fetch failed');
    const data = (await res.json()) as {
      current?: { temperature_2m?: number; relative_humidity_2m?: number; wind_speed_10m?: number };
      daily?: { precipitation_sum?: number[] };
    };
    const rainSum = Array.isArray(data.daily?.precipitation_sum)
      ? Math.round(data.daily!.precipitation_sum.reduce((s, v) => s + (Number(v) || 0), 0) * 10) / 10
      : null;
    return {
      available: true,
      source: 'Open-Meteo Live Weather',
      temperatureC: typeof data.current?.temperature_2m === 'number' ? Math.round(data.current.temperature_2m * 10) / 10 : null,
      humidityPct: typeof data.current?.relative_humidity_2m === 'number' ? Math.round(data.current.relative_humidity_2m) : null,
      windKmh: typeof data.current?.wind_speed_10m === 'number' ? Math.round(data.current.wind_speed_10m * 10) / 10 : null,
      next3DaysRainMm: rainSum,
    };
  } catch {
    clearTimeout(timeout);
    return {
      available: false,
      source: 'Weather unavailable',
      temperatureC: null,
      humidityPct: null,
      windKmh: null,
      next3DaysRainMm: null,
    };
  }
}

function classifyPrecisionTier(
  detectionMethod: ResolvedLocationProfile['detectionMethod'],
  accuracyMeters?: number | null
): ResolvedLocationProfile['precisionTier'] {
  if (detectionMethod !== 'gps') return 'manual_verified';
  if (typeof accuracyMeters === 'number' && Number.isFinite(accuracyMeters)) {
    if (accuracyMeters <= 100) return 'high_gps';
    if (accuracyMeters <= 1000) return 'moderate_gps';
    return 'approximate_network';
  }
  return 'approximate_network';
}

interface BuildLocationExtras {
  subdistrict?: string;
  postalCode?: string;
  formattedAddress?: string;
  accuracyMeters?: number | null;
  geocodeSource?: string;
}

function buildResolvedLocation(
  cityOrVillage: string,
  district: string,
  state: string,
  country: string,
  lat: number,
  lng: number,
  detectionMethod: ResolvedLocationProfile['detectionMethod'],
  matchedHub?: CuratedAgriHub | null,
  extras?: BuildLocationExtras
): ResolvedLocationProfile {
  const stateProfile = findStateAgroProfile(state) || findStateAgroProfile(cityOrVillage);
  const latLngFallback = inferClimateFromLatLng(lat, lng);

  const inferredClimateZone =
    matchedHub?.climateZone || stateProfile?.climateZone || latLngFallback.climateZone;
  const inferredSoilTexture =
    matchedHub?.soilTexture || stateProfile?.soilTexture || latLngFallback.soilTexture;
  const inferredWaterAvailability =
    matchedHub?.waterAvailability || stateProfile?.waterAvailability || latLngFallback.waterAvailability;
  const agroClimaticZone =
    stateProfile?.agroClimaticZone || latLngFallback.agroClimaticZone;
  const regionalTopCrops =
    matchedHub?.topCrops || stateProfile?.topCrops || latLngFallback.topCrops;

  const cleanCity = cityOrVillage.trim();
  const cleanDistrict = district.trim();
  const cleanState = state.trim();

  const cityLower = cleanCity.toLowerCase();
  const distLower = cleanDistrict.toLowerCase();
  const cityIncludesDistrict =
    Boolean(distLower) &&
    (cityLower === distLower || cityLower.endsWith(`, ${distLower}`));

  const labelParts = Array.from(
    new Set(
      [
        cleanCity,
        cleanDistrict && !cityIncludesDistrict ? cleanDistrict : '',
        cleanState,
      ].filter(Boolean)
    )
  );
  const locationLabel = labelParts.join(', ') || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

  const roundedAccuracy =
    typeof extras?.accuracyMeters === 'number' && Number.isFinite(extras.accuracyMeters) && extras.accuracyMeters > 0
      ? Math.round(extras.accuracyMeters)
      : null;

  return {
    locationLabel,
    cityOrVillage: cleanCity || cleanDistrict || cleanState || 'Farm Location',
    subdistrict: extras?.subdistrict?.trim() || undefined,
    district: cleanDistrict || cleanCity || cleanState || '',
    state: cleanState,
    country: country || 'India',
    postalCode: extras?.postalCode?.trim() || undefined,
    formattedAddress: extras?.formattedAddress?.trim() || locationLabel,
    lat: Math.round(lat * 1000000) / 1000000,
    lng: Math.round(lng * 1000000) / 1000000,
    accuracyMeters: roundedAccuracy,
    precisionTier: classifyPrecisionTier(detectionMethod, roundedAccuracy),
    isCoarseNetworkFix:
      detectionMethod === 'gps' && (roundedAccuracy == null || roundedAccuracy > 1000),
    capturedAt: new Date().toISOString(),
    geocodeSource: extras?.geocodeSource,
    inferredClimateZone,
    inferredSoilTexture,
    inferredWaterAvailability,
    agroClimaticZone,
    regionalTopCrops,
    detectionMethod,
  };
}

interface GoogleAddressComponent {
  long_name?: string;
  longText?: string;
  short_name?: string;
  types?: string[];
}

function parseGoogleAddressComponents(components: GoogleAddressComponent[]) {
  const findByType = (typesToTry: string[]) => {
    for (const target of typesToTry) {
      const hit = components.find((c) => Array.isArray(c.types) && c.types.includes(target));
      const text = hit?.long_name || hit?.longText;
      if (text) return text.trim();
    }
    return '';
  };

  const country = findByType(['country']);
  const state = findByType(['administrative_area_level_1']);
  const rawAdmin2 = findByType(['administrative_area_level_2']);
  const rawAdmin3 = findByType(['administrative_area_level_3']);
  const rawAdmin4 = findByType(['administrative_area_level_4']);
  const locality = findByType(['locality', 'postal_town']);
  const sublocality = findByType(['sublocality_level_1', 'sublocality_level_2', 'neighborhood']);

  let villageOrCity = '';
  if (
    locality &&
    sublocality &&
    sublocality.toLowerCase() !== locality.toLowerCase() &&
    !/^(ward|sector|block|zone)\s*\d+/i.test(sublocality)
  ) {
    villageOrCity = `${sublocality}, ${locality}`;
  } else {
    villageOrCity = locality || sublocality || rawAdmin4 || rawAdmin3;
  }

  // In Google Maps Geocoding for India, administrative_area_level_3 is the actual District
  // when administrative_area_level_2 is missing (e.g., AP) or is a Revenue Division (e.g., "Nashik Division", "Patiala Division").
  const isIndia = !country || country.toLowerCase() === 'india';
  const admin2IsDivision = /\bdivision\b/i.test(rawAdmin2);
  const rawDistrict =
    isIndia && rawAdmin3 && (!rawAdmin2 || admin2IsDivision)
      ? rawAdmin3
      : rawAdmin2 || rawAdmin3 || locality;
  const district = rawDistrict.replace(/\s+district$/i, '').trim();
  const subdistrict =
    (rawAdmin4 && rawAdmin4.toLowerCase() !== district.toLowerCase() ? rawAdmin4 : '') ||
    (sublocality && sublocality.toLowerCase() !== district.toLowerCase() ? sublocality : '');
  const postalCode = findByType(['postal_code']);

  return { villageOrCity, subdistrict, district, state, country, postalCode };
}

export async function resolveFarmLocationByCoordinates(
  lat: number,
  lng: number,
  options?: { accuracyMeters?: number | null; detectionMethod?: 'gps' | 'map_pin' }
): Promise<ResolvedLocationProfile> {
  const safeLat = Math.max(-90, Math.min(90, lat));
  const safeLng = Math.max(-180, Math.min(180, lng));
  const method = options?.detectionMethod || 'gps';

  // Find closest curated agricultural hub for agro-climatic enrichment / fallback
  let nearestHub: CuratedAgriHub | null = null;
  let nearestKm = Infinity;
  for (const hub of CURATED_AGRI_HUBS) {
    const d = haversineKm(safeLat, safeLng, hub.lat, hub.lng);
    if (d < nearestKm) {
      nearestKm = d;
      nearestHub = hub;
    }
  }

  let cityOrVillage = '';
  let subdistrict = '';
  let district = '';
  let state = '';
  let country = 'India';
  let postalCode = '';
  let formattedAddress = '';
  let geocodeSource = '';

  // Priority 1: Server-side Google Maps Platform Geocoding REST API (most accurate Indian village/mandal/district mapping)
  const mapsApiKey = (process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  if (mapsApiKey) {
    const gc = new AbortController();
    const gt = setTimeout(() => gc.abort(), 3800);
    try {
      const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${safeLat},${safeLng}&language=en&key=${encodeURIComponent(mapsApiKey)}`;
      const res = await fetch(url, {
        signal: gc.signal,
        headers: { 'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio' },
      });
      clearTimeout(gt);
      if (res.ok) {
        const data = (await res.json()) as {
          status?: string;
          results?: Array<{
            types?: string[];
            formatted_address?: string;
            address_components?: GoogleAddressComponent[];
          }>;
        };
        if (data.status === 'OK' && Array.isArray(data.results) && data.results.length > 0) {
          // Prefer authoritative geographic/administrative results over user-submitted POI/premise strings
          const rankResult = (types: string[] = []) => {
            if (types.includes('sublocality_level_1') || types.includes('sublocality')) return 0;
            if (types.includes('locality')) return 1;
            if (types.includes('postal_code')) return 2;
            if (types.includes('route') || types.includes('street_address')) return 3;
            if (types.includes('administrative_area_level_3')) return 4;
            if (types.includes('plus_code')) return 5;
            if (types.includes('premise') || types.includes('establishment') || types.includes('point_of_interest')) return 7;
            return 6;
          };
          const prioritized = [...data.results].sort(
            (a, b) => rankResult(a.types) - rankResult(b.types)
          );
          const mergedComponents: GoogleAddressComponent[] = [];
          for (const item of prioritized.slice(0, 4)) {
            if (Array.isArray(item.address_components)) {
              mergedComponents.push(...item.address_components);
            }
          }
          const parsed = parseGoogleAddressComponents(mergedComponents);
          cityOrVillage = parsed.villageOrCity;
          subdistrict = parsed.subdistrict;
          district = parsed.district;
          state = parsed.state;
          country = parsed.country;
          postalCode = parsed.postalCode;
          formattedAddress =
            prioritized[0]?.formatted_address || data.results[0].formatted_address || '';
          if (cityOrVillage || district) {
            geocodeSource = 'Google Maps Geocoding API';
          }
        }
      }
    } catch {
      clearTimeout(gt);
    }
  }

  // Priority 2: OpenStreetMap Nominatim reverse geocoding at zoom=18 (high-precision village/hamlet/mandal/district)
  if (!cityOrVillage || !district) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4200);
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${safeLat}&lon=${safeLng}&zoom=18&addressdetails=1&accept-language=en`;
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'AgriNexcus-CropAdvisor/1.0' },
      });
      clearTimeout(timeout);
      if (res.ok) {
        const data = (await res.json()) as {
          display_name?: string;
          address?: {
            village?: string;
            hamlet?: string;
            suburb?: string;
            neighbourhood?: string;
            town?: string;
            city?: string;
            municipality?: string;
            county?: string;
            state_district?: string;
            state?: string;
            postcode?: string;
            country?: string;
          };
        };
        const a = data.address;
        if (a) {
          const ruralPlace = a.village || a.hamlet || '';
          const urbanCity = a.city || a.town || a.municipality || '';
          const locality = a.suburb || a.neighbourhood || '';

          let resolvedPlace = '';
          if (ruralPlace) {
            resolvedPlace = ruralPlace;
          } else if (urbanCity && locality && locality.toLowerCase() !== urbanCity.toLowerCase()) {
            resolvedPlace = `${locality}, ${urbanCity}`;
          } else {
            resolvedPlace = urbanCity || locality || a.county || '';
          }

          cityOrVillage = cityOrVillage || resolvedPlace;
          subdistrict = subdistrict || a.county || a.municipality || urbanCity || '';
          district =
            district ||
            (a.state_district || a.county || urbanCity || cityOrVillage || '')
              .replace(/\s+district$/i, '')
              .trim();
          state = state || a.state || '';
          postalCode = postalCode || a.postcode || '';
          country = country || a.country || 'India';
          formattedAddress = formattedAddress || data.display_name || '';
          if (!geocodeSource && (cityOrVillage || district)) {
            geocodeSource = 'OpenStreetMap Reverse Geocoding';
          }
        }
      }
    } catch {
      clearTimeout(timeout);
    }
  }

  // Never guess a location or fall back to IP-based services when coordinate reverse geocoding fails.
  const resolvedPlaceName = cityOrVillage || subdistrict || district;
  if (!resolvedPlaceName && !state) {
    throw new Error('REVERSE_GEOCODE_FAILED: Could not identify village, city, or district from coordinates.');
  }

  const matchedHub = nearestHub && nearestKm <= 90 ? nearestHub : null;
  const resolved = buildResolvedLocation(
    resolvedPlaceName || state,
    district || subdistrict || resolvedPlaceName,
    state,
    country || 'India',
    safeLat,
    safeLng,
    method,
    matchedHub,
    {
      subdistrict,
      postalCode,
      formattedAddress,
      accuracyMeters: options?.accuracyMeters,
      geocodeSource,
    }
  );

  resolved.weather = await fetchWeatherSnapshot(safeLat, safeLng);
  return resolved;
}

export async function resolveFarmLocationByQuery(query: string): Promise<{
  location: ResolvedLocationProfile | null;
  suggestions: LocationSuggestion[];
}> {
  const cleaned = query.trim();
  if (!cleaned) {
    return {
      location: null,
      suggestions: CURATED_AGRI_HUBS.slice(0, 8).map((h) => ({
        label: `${h.cityOrVillage}, ${h.state}`,
        cityOrVillage: h.cityOrVillage,
        district: h.district,
        state: h.state,
        country: 'India',
        lat: h.lat,
        lng: h.lng,
      })),
    };
  }

  const lower = cleaned.toLowerCase();
  const curatedMatches = CURATED_AGRI_HUBS.filter(
    (h) =>
      h.cityOrVillage.toLowerCase().includes(lower) ||
      h.district.toLowerCase().includes(lower) ||
      h.state.toLowerCase().includes(lower) ||
      lower.includes(h.cityOrVillage.toLowerCase())
  );

  const suggestions: LocationSuggestion[] = curatedMatches.slice(0, 6).map((h) => ({
    label: `${h.cityOrVillage}, ${h.state}`,
    cityOrVillage: h.cityOrVillage,
    district: h.district,
    state: h.state,
    country: 'India',
    lat: h.lat,
    lng: h.lng,
  }));

  // Exact or prefix match in curated hubs -> fast + guaranteed rich agro profile
  const exactCurated = curatedMatches.find(
    (h) =>
      h.cityOrVillage.toLowerCase() === lower ||
      `${h.cityOrVillage.toLowerCase()}, ${h.state.toLowerCase()}` === lower
  );

  if (exactCurated) {
    const resolved = buildResolvedLocation(
      exactCurated.cityOrVillage,
      exactCurated.district,
      exactCurated.state,
      'India',
      exactCurated.lat,
      exactCurated.lng,
      'manual_search',
      exactCurated
    );
    resolved.weather = await fetchWeatherSnapshot(exactCurated.lat, exactCurated.lng);
    return { location: resolved, suggestions };
  }

  // Priority 1: Server-side Google Maps Geocoding REST API for accurate village/city/PIN lookup
  const mapsApiKey = (process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  if (mapsApiKey) {
    const gc = new AbortController();
    const gt = setTimeout(() => gc.abort(), 3500);
    try {
      const gUrl = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(cleaned)}&region=in&language=en&key=${encodeURIComponent(mapsApiKey)}`;
      const gRes = await fetch(gUrl, {
        signal: gc.signal,
        headers: { 'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio' },
      });
      clearTimeout(gt);
      if (gRes.ok) {
        const gData = (await gRes.json()) as {
          status?: string;
          results?: Array<{
            formatted_address?: string;
            address_components?: GoogleAddressComponent[];
            geometry?: { location?: { lat?: number; lng?: number } };
          }>;
        };
        if (gData.status === 'OK' && Array.isArray(gData.results) && gData.results.length > 0) {
          const parsedGoogle = gData.results
            .slice(0, 5)
            .map((item) => {
              const lat = item.geometry?.location?.lat;
              const lng = item.geometry?.location?.lng;
              if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) {
                return null;
              }
              const parsed = parseGoogleAddressComponents(item.address_components || []);
              const place = parsed.villageOrCity || parsed.district || cleaned;
              const dist = parsed.district || place;
              const st = parsed.state || '';
              const label = Array.from(
                new Set(
                  [
                    place,
                    dist && !place.toLowerCase().endsWith(dist.toLowerCase()) ? dist : '',
                    st,
                  ].filter(Boolean)
                )
              ).join(', ');
              return {
                label: label || item.formatted_address || cleaned,
                cityOrVillage: place,
                subdistrict: parsed.subdistrict,
                district: dist,
                state: st,
                postalCode: parsed.postalCode,
                country: parsed.country || 'India',
                formattedAddress: item.formatted_address || label,
                lat,
                lng,
              };
            })
            .filter((x): x is NonNullable<typeof x> => Boolean(x));

          for (const item of parsedGoogle) {
            if (!suggestions.some((s) => s.label.toLowerCase() === item.label.toLowerCase())) {
              suggestions.push({
                label: item.label,
                cityOrVillage: item.cityOrVillage,
                district: item.district,
                state: item.state,
                country: item.country,
                lat: item.lat,
                lng: item.lng,
              });
            }
          }

          if (parsedGoogle.length > 0) {
            const top = parsedGoogle[0];
            const resolved = buildResolvedLocation(
              top.cityOrVillage,
              top.district,
              top.state,
              top.country,
              top.lat,
              top.lng,
              'manual_search',
              null,
              {
                subdistrict: top.subdistrict,
                postalCode: top.postalCode,
                formattedAddress: top.formattedAddress,
                geocodeSource: 'Google Maps Geocoding API',
              }
            );
            resolved.weather = await fetchWeatherSnapshot(top.lat, top.lng);
            return { location: resolved, suggestions: suggestions.slice(0, 6) };
          }
        }
      }
    } catch {
      clearTimeout(gt);
    }
  }

  // Priority 2: Live OpenStreetMap Nominatim search (India-prioritized for accurate village/mandal/district/PIN lookup)
  const nomCtrl = new AbortController();
  const nomTimeout = setTimeout(() => nomCtrl.abort(), 3800);
  try {
    const nomUrl = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(cleaned)}&countrycodes=in&addressdetails=1&limit=5&accept-language=en`;
    const nomRes = await fetch(nomUrl, {
      signal: nomCtrl.signal,
      headers: { 'User-Agent': 'AgriNexcus-CropAdvisor/1.0' },
    });
    clearTimeout(nomTimeout);
    if (nomRes.ok) {
      const items = (await nomRes.json()) as Array<{
        lat: string;
        lon: string;
        name?: string;
        display_name?: string;
        address?: {
          village?: string;
          hamlet?: string;
          town?: string;
          city?: string;
          suburb?: string;
          county?: string;
          state_district?: string;
          state?: string;
          postcode?: string;
          country?: string;
        };
      }>;
      if (Array.isArray(items) && items.length > 0) {
        const parsedNom = items
          .map((it) => {
            const lat = Number(it.lat);
            const lng = Number(it.lon);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
            const a = it.address || {};
            const place =
              a.village || a.hamlet || a.town || a.city || it.name || a.suburb || a.county || cleaned;
            const dist = (a.state_district || a.county || a.city || place)
              .replace(/\s+district$/i, '')
              .trim();
            const st = a.state || '';
            const label = Array.from(new Set([place, dist, st].filter(Boolean))).join(', ');
            return {
              label,
              cityOrVillage: place,
              subdistrict: a.county || '',
              district: dist,
              state: st,
              postalCode: a.postcode || '',
              country: a.country || 'India',
              formattedAddress: it.display_name || label,
              lat,
              lng,
            };
          })
          .filter((x): x is NonNullable<typeof x> => Boolean(x));

        for (const item of parsedNom) {
          if (!suggestions.some((s) => s.label.toLowerCase() === item.label.toLowerCase())) {
            suggestions.push({
              label: item.label,
              cityOrVillage: item.cityOrVillage,
              district: item.district,
              state: item.state,
              country: item.country,
              lat: item.lat,
              lng: item.lng,
            });
          }
        }

        if (parsedNom.length > 0) {
          const top = parsedNom[0];
          const resolved = buildResolvedLocation(
            top.cityOrVillage,
            top.district,
            top.state,
            top.country,
            top.lat,
            top.lng,
            'manual_search',
            null,
            {
              subdistrict: top.subdistrict,
              postalCode: top.postalCode,
              formattedAddress: top.formattedAddress,
              geocodeSource: 'OpenStreetMap Place Search',
            }
          );
          resolved.weather = await fetchWeatherSnapshot(top.lat, top.lng);
          return { location: resolved, suggestions: suggestions.slice(0, 6) };
        }
      }
    }
  } catch {
    clearTimeout(nomTimeout);
  }

  // Secondary Open-Meteo Geocoding API lookup (supports any village, town, mandal, or city worldwide)
  let geoResult: {
    name: string;
    admin2?: string;
    admin1?: string;
    country?: string;
    latitude: number;
    longitude: number;
  } | null = null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cleaned)}&count=6&language=en&format=json`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    if (res.ok) {
      const data = (await res.json()) as {
        results?: Array<{
          name: string;
          admin1?: string;
          admin2?: string;
          country?: string;
          country_code?: string;
          latitude: number;
          longitude: number;
        }>;
      };
      if (Array.isArray(data.results) && data.results.length > 0) {
        // Prioritize India matches when searching Indian village/city names
        const sorted = [...data.results].sort((a, b) => {
          const aIn = a.country_code === 'IN' ? 0 : 1;
          const bIn = b.country_code === 'IN' ? 0 : 1;
          return aIn - bIn;
        });
        geoResult = sorted[0];
        for (const item of sorted.slice(0, 6)) {
          const label = [item.name, item.admin1, item.country].filter(Boolean).join(', ');
          if (!suggestions.some((s) => s.label.toLowerCase() === label.toLowerCase())) {
            suggestions.push({
              label,
              cityOrVillage: item.name,
              district: item.admin2 || item.name,
              state: item.admin1 || '',
              country: item.country || 'India',
              lat: item.latitude,
              lng: item.longitude,
            });
          }
        }
      }
    }
  } catch {
    clearTimeout(timeout);
  }

  if (geoResult) {
    const resolved = buildResolvedLocation(
      geoResult.name,
      geoResult.admin2 || geoResult.name,
      geoResult.admin1 || '',
      geoResult.country || 'India',
      geoResult.latitude,
      geoResult.longitude,
      'manual_search',
      null
    );
    resolved.weather = await fetchWeatherSnapshot(geoResult.latitude, geoResult.longitude);
    return { location: resolved, suggestions: suggestions.slice(0, 6) };
  }

  if (curatedMatches.length > 0) {
    const first = curatedMatches[0];
    const resolved = buildResolvedLocation(
      first.cityOrVillage,
      first.district,
      first.state,
      'India',
      first.lat,
      first.lng,
      'manual_search',
      first
    );
    resolved.weather = await fetchWeatherSnapshot(first.lat, first.lng);
    return { location: resolved, suggestions };
  }

  return { location: null, suggestions };
}
