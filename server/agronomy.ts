import {
  computeCropEconomics,
  isCropRegionalSpecialty,
  type CropEconomics,
} from './locationEconomics.ts';

export interface SoilLabInput {
  ph?: number | null;
  nitrogen_kg_ha?: number | null;
  phosphorus_kg_ha?: number | null;
  potassium_kg_ha?: number | null;
  organic_carbon_pct?: number | null;
  ec_ds_m?: number | null;
  soil_texture?: string | null;
  moisture_level?: string | null;
  climate_zone?: string | null;
  water_availability?: string | null;
}

export interface DeficiencyItem {
  parameter: string;
  measuredValue: string;
  rating: 'Low' | 'Optimal' | 'High' | 'Saline' | 'Acidic' | 'Alkaline';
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

export const CROP_PROFILES: CropProfile[] = [
  {
    name: 'Paddy (Rice)',
    category: 'Cereal',
    season: 'Kharif / Rabi',
    phMin: 5.5,
    phMax: 7.5,
    ecMax: 2.0,
    minN: 240,
    minP: 12,
    minK: 140,
    minOC: 0.5,
    preferredSoils: ['Clay Loam', 'Alluvial', 'Clay', 'Black Cotton'],
    waterNeed: 'High',
    climates: ['Tropical Humid', 'Subtropical', 'Coastal'],
    targetN_kg_ha: 120,
    targetP_kg_ha: 60,
    targetK_kg_ha: 40,
    typicalYieldQuintalsPerAcre: 22,
    durationDays: '120–145 days',
    nutrientNotes: 'Requires split nitrogen application (basal, tillering, panicle initiation) and zinc sulfate in zinc-deficient soils.',
    waterNotes: 'Requires assured canal or borewell irrigation; alternate wetting and drying saves 20–25% water.',
  },
  {
    name: 'Wheat',
    category: 'Cereal',
    season: 'Rabi',
    phMin: 6.0,
    phMax: 7.8,
    ecMax: 2.5,
    minN: 250,
    minP: 14,
    minK: 130,
    minOC: 0.45,
    preferredSoils: ['Loam', 'Alluvial', 'Clay Loam'],
    waterNeed: 'Moderate',
    climates: ['Subtropical', 'Temperate', 'Semi-Arid'],
    targetN_kg_ha: 120,
    targetP_kg_ha: 60,
    targetK_kg_ha: 40,
    typicalYieldQuintalsPerAcre: 18,
    durationDays: '115–130 days',
    nutrientNotes: 'Strong response to basal phosphorus and crown-root initiation nitrogen top-dressing.',
    waterNotes: 'Needs 4–5 timely irrigations, especially at crown-root initiation (21 days) and grain filling.',
  },
  {
    name: 'Cotton',
    category: 'Fibre / Cash Crop',
    season: 'Kharif',
    phMin: 6.0,
    phMax: 8.2,
    ecMax: 3.0,
    minN: 220,
    minP: 12,
    minK: 160,
    minOC: 0.45,
    preferredSoils: ['Black Cotton', 'Clay Loam', 'Alluvial', 'Loam'],
    waterNeed: 'Moderate',
    climates: ['Semi-Arid', 'Tropical Humid', 'Subtropical'],
    targetN_kg_ha: 100,
    targetP_kg_ha: 50,
    targetK_kg_ha: 50,
    typicalYieldQuintalsPerAcre: 9,
    durationDays: '150–180 days',
    nutrientNotes: 'High potassium demand during boll development; magnesium foliar spray prevents leaf reddening.',
    waterNotes: 'Deep-rooted; avoid waterlogging. Drip irrigation boosts boll retention significantly.',
  },
  {
    name: 'Maize (Corn)',
    category: 'Cereal',
    season: 'Kharif / Rabi',
    phMin: 5.8,
    phMax: 7.5,
    ecMax: 1.7,
    minN: 260,
    minP: 15,
    minK: 140,
    minOC: 0.5,
    preferredSoils: ['Loam', 'Alluvial', 'Red Loam', 'Sandy Loam'],
    waterNeed: 'Moderate',
    climates: ['Tropical Humid', 'Subtropical', 'Semi-Arid', 'Temperate'],
    targetN_kg_ha: 120,
    targetP_kg_ha: 60,
    targetK_kg_ha: 40,
    typicalYieldQuintalsPerAcre: 24,
    durationDays: '95–115 days',
    nutrientNotes: 'Heavy feeder of nitrogen and zinc; sensitive to waterlogging.',
    waterNotes: 'Critical moisture stages are tasseling and silking; ensure well-drained ridges.',
  },
  {
    name: 'Groundnut (Peanut)',
    category: 'Oilseed',
    season: 'Kharif / Rabi',
    phMin: 5.8,
    phMax: 7.2,
    ecMax: 1.5,
    minN: 160,
    minP: 14,
    minK: 120,
    minOC: 0.4,
    preferredSoils: ['Sandy Loam', 'Red Loam', 'Loam'],
    waterNeed: 'Low',
    climates: ['Semi-Arid', 'Tropical Humid', 'Coastal'],
    targetN_kg_ha: 25,
    targetP_kg_ha: 50,
    targetK_kg_ha: 45,
    typicalYieldQuintalsPerAcre: 9,
    durationDays: '105–120 days',
    nutrientNotes: 'Legume that fixes atmospheric nitrogen; requires calcium and sulfur (gypsum at pegging) for well-filled pods.',
    waterNotes: 'Tolerates dry spells; avoid excess water in heavy clay as pods rot easily.',
  },
  {
    name: 'Tomato',
    category: 'Vegetable',
    season: 'Rabi / Summer / Kharif',
    phMin: 6.0,
    phMax: 7.2,
    ecMax: 1.8,
    minN: 250,
    minP: 18,
    minK: 180,
    minOC: 0.6,
    preferredSoils: ['Loam', 'Sandy Loam', 'Red Loam', 'Alluvial'],
    waterNeed: 'Moderate',
    climates: ['Subtropical', 'Semi-Arid', 'Temperate', 'Tropical Humid'],
    targetN_kg_ha: 120,
    targetP_kg_ha: 80,
    targetK_kg_ha: 80,
    typicalYieldQuintalsPerAcre: 110,
    durationDays: '110–130 days',
    nutrientNotes: 'Needs high potassium for fruit firmness and calcium to prevent blossom-end rot.',
    waterNotes: 'Consistent drip moisture prevents fruit cracking; avoid overhead watering during fruiting.',
  },
  {
    name: 'Chili (Red / Green)',
    category: 'Spice / Vegetable',
    season: 'Kharif / Rabi',
    phMin: 6.0,
    phMax: 7.5,
    ecMax: 1.5,
    minN: 230,
    minP: 15,
    minK: 160,
    minOC: 0.55,
    preferredSoils: ['Black Cotton', 'Loam', 'Red Loam', 'Alluvial'],
    waterNeed: 'Moderate',
    climates: ['Tropical Humid', 'Semi-Arid', 'Subtropical'],
    targetN_kg_ha: 120,
    targetP_kg_ha: 60,
    targetK_kg_ha: 60,
    typicalYieldQuintalsPerAcre: 14,
    durationDays: '150–180 days',
    nutrientNotes: 'Responds well to organic manure plus balanced potash for pod color and pungency.',
    waterNotes: 'Requires light, frequent irrigation and strict drainage to prevent wilt.',
  },
  {
    name: 'Soybean',
    category: 'Oilseed / Pulse',
    season: 'Kharif',
    phMin: 6.0,
    phMax: 7.5,
    ecMax: 2.0,
    minN: 180,
    minP: 15,
    minK: 130,
    minOC: 0.45,
    preferredSoils: ['Black Cotton', 'Loam', 'Clay Loam'],
    waterNeed: 'Low',
    climates: ['Semi-Arid', 'Subtropical', 'Tropical Humid'],
    targetN_kg_ha: 30,
    targetP_kg_ha: 60,
    targetK_kg_ha: 40,
    typicalYieldQuintalsPerAcre: 8,
    durationDays: '90–105 days',
    nutrientNotes: 'Rhizobium seed inoculation reduces urea demand; sulfur and phosphorus drive oil content.',
    waterNotes: 'Mostly rainfed; one protective irrigation at pod filling safeguards yield.',
  },
  {
    name: 'Chickpea (Bengal Gram)',
    category: 'Pulse',
    season: 'Rabi',
    phMin: 6.0,
    phMax: 8.0,
    ecMax: 2.0,
    minN: 150,
    minP: 12,
    minK: 110,
    minOC: 0.35,
    preferredSoils: ['Black Cotton', 'Loam', 'Clay Loam', 'Sandy Loam'],
    waterNeed: 'Low',
    climates: ['Semi-Arid', 'Subtropical', 'Temperate'],
    targetN_kg_ha: 20,
    targetP_kg_ha: 40,
    targetK_kg_ha: 20,
    typicalYieldQuintalsPerAcre: 7,
    durationDays: '100–120 days',
    nutrientNotes: 'Low nitrogen requirement due to nodulation; phosphorus at sowing is key.',
    waterNotes: 'Thrives on residual soil moisture; 1–2 light irrigations max.',
  },
  {
    name: 'Pigeonpea (Red Gram / Tur)',
    category: 'Pulse',
    season: 'Kharif',
    phMin: 5.5,
    phMax: 7.8,
    ecMax: 1.8,
    minN: 150,
    minP: 12,
    minK: 110,
    minOC: 0.35,
    preferredSoils: ['Red Loam', 'Black Cotton', 'Loam', 'Sandy Loam'],
    waterNeed: 'Low',
    climates: ['Semi-Arid', 'Tropical Humid', 'Subtropical'],
    targetN_kg_ha: 25,
    targetP_kg_ha: 50,
    targetK_kg_ha: 25,
    typicalYieldQuintalsPerAcre: 6,
    durationDays: '150–180 days',
    nutrientNotes: 'Improves soil nitrogen for subsequent crops; needs basal phosphorus and sulfur.',
    waterNotes: 'Drought-hardy deep taproot; intolerant to standing water.',
  },
  {
    name: 'Sugarcane',
    category: 'Cash Crop',
    season: 'Annual (12 months)',
    phMin: 6.0,
    phMax: 7.8,
    ecMax: 2.0,
    minN: 280,
    minP: 16,
    minK: 180,
    minOC: 0.6,
    preferredSoils: ['Alluvial', 'Loam', 'Black Cotton', 'Clay Loam'],
    waterNeed: 'High',
    climates: ['Tropical Humid', 'Subtropical', 'Coastal'],
    targetN_kg_ha: 250,
    targetP_kg_ha: 80,
    targetK_kg_ha: 120,
    typicalYieldQuintalsPerAcre: 380,
    durationDays: '300–365 days',
    nutrientNotes: 'Very heavy nutrient feeder; needs rich FYM/pressmud and split potash/nitrogen.',
    waterNotes: 'High year-round irrigation requirement; subsurface drip maximizes cane sugar recovery.',
  },
  {
    name: 'Onion',
    category: 'Vegetable',
    season: 'Rabi / Kharif',
    phMin: 6.0,
    phMax: 7.5,
    ecMax: 1.5,
    minN: 220,
    minP: 15,
    minK: 160,
    minOC: 0.55,
    preferredSoils: ['Loam', 'Sandy Loam', 'Alluvial', 'Red Loam'],
    waterNeed: 'Moderate',
    climates: ['Semi-Arid', 'Subtropical', 'Temperate'],
    targetN_kg_ha: 100,
    targetP_kg_ha: 50,
    targetK_kg_ha: 50,
    typicalYieldQuintalsPerAcre: 90,
    durationDays: '110–130 days',
    nutrientNotes: 'Sulfur and potash improve bulb size, pungency, and storage life.',
    waterNotes: 'Shallow roots require frequent light watering; stop irrigation 10–15 days before harvest.',
  },
  {
    name: 'Turmeric',
    category: 'Spice',
    season: 'Kharif (Long duration)',
    phMin: 5.5,
    phMax: 7.2,
    ecMax: 1.4,
    minN: 240,
    minP: 16,
    minK: 190,
    minOC: 0.65,
    preferredSoils: ['Red Loam', 'Loam', 'Alluvial', 'Sandy Loam'],
    waterNeed: 'High',
    climates: ['Tropical Humid', 'Coastal', 'Subtropical'],
    targetN_kg_ha: 120,
    targetP_kg_ha: 60,
    targetK_kg_ha: 120,
    typicalYieldQuintalsPerAcre: 24,
    durationDays: '240–270 days',
    nutrientNotes: 'Heavy potassium and organic carbon feeder; mulching with green leaves boosts rhizome weight.',
    waterNotes: 'Needs regular moisture on raised beds with zero water stagnation.',
  },
  {
    name: 'Pearl Millet (Bajra)',
    category: 'Millet',
    season: 'Kharif / Summer',
    phMin: 6.0,
    phMax: 8.5,
    ecMax: 3.5,
    minN: 140,
    minP: 10,
    minK: 100,
    minOC: 0.3,
    preferredSoils: ['Sandy Loam', 'Red Loam', 'Loam', 'Sandy'],
    waterNeed: 'Low',
    climates: ['Semi-Arid', 'Arid', 'Subtropical'],
    targetN_kg_ha: 60,
    targetP_kg_ha: 30,
    targetK_kg_ha: 20,
    typicalYieldQuintalsPerAcre: 10,
    durationDays: '75–90 days',
    nutrientNotes: 'Resilient in low-fertility soils; responds well to modest nitrogen and FYM.',
    waterNotes: 'Excellent drought tolerance; ideal where rainfall or irrigation is limited.',
  },
  {
    name: 'Potato',
    category: 'Vegetable / Tuber',
    season: 'Rabi',
    phMin: 5.2,
    phMax: 6.8,
    ecMax: 1.7,
    minN: 260,
    minP: 18,
    minK: 190,
    minOC: 0.6,
    preferredSoils: ['Sandy Loam', 'Loam', 'Alluvial'],
    waterNeed: 'Moderate',
    climates: ['Temperate', 'Subtropical'],
    targetN_kg_ha: 150,
    targetP_kg_ha: 80,
    targetK_kg_ha: 120,
    typicalYieldQuintalsPerAcre: 95,
    durationDays: '90–110 days',
    nutrientNotes: 'Slightly acidic pH prevents common scab; high potassium increases tuber starch.',
    waterNotes: 'Even moisture during tuber bulking prevents hollow heart and knobby tubers.',
  },
  {
    name: 'Banana',
    category: 'Fruit Crop',
    season: 'Year-round',
    phMin: 6.0,
    phMax: 7.5,
    ecMax: 1.5,
    minN: 260,
    minP: 16,
    minK: 220,
    minOC: 0.7,
    preferredSoils: ['Alluvial', 'Loam', 'Clay Loam', 'Red Loam'],
    waterNeed: 'High',
    climates: ['Tropical Humid', 'Coastal', 'Subtropical'],
    targetN_kg_ha: 200,
    targetP_kg_ha: 60,
    targetK_kg_ha: 300,
    typicalYieldQuintalsPerAcre: 220,
    durationDays: '330–365 days',
    nutrientNotes: 'Exceptionally high potassium feeder; fertigation via drip gives uniform bunch weight.',
    waterNotes: 'Requires steady moisture throughout the year with windbreaks and drainage.',
  },
  {
    name: 'Sunflower',
    category: 'Oilseed',
    season: 'Rabi / Kharif / Summer',
    phMin: 6.0,
    phMax: 8.0,
    ecMax: 2.5,
    minN: 180,
    minP: 14,
    minK: 130,
    minOC: 0.4,
    preferredSoils: ['Black Cotton', 'Loam', 'Red Loam', 'Alluvial'],
    waterNeed: 'Low',
    climates: ['Semi-Arid', 'Subtropical', 'Tropical Humid'],
    targetN_kg_ha: 60,
    targetP_kg_ha: 60,
    targetK_kg_ha: 40,
    typicalYieldQuintalsPerAcre: 7.5,
    durationDays: '85–100 days',
    nutrientNotes: 'Boron foliar spray at ray-floret stage improves seed filling and oil percentage.',
    waterNotes: 'Moderate drought tolerance; critical water stages are bud initiation and flowering.',
  },
  {
    name: 'Mango (Orchard)',
    category: 'Fruit Crop',
    season: 'Perennial',
    phMin: 5.5,
    phMax: 7.5,
    ecMax: 1.5,
    minN: 180,
    minP: 12,
    minK: 150,
    minOC: 0.5,
    preferredSoils: ['Red Loam', 'Alluvial', 'Loam', 'Sandy Loam'],
    waterNeed: 'Low',
    climates: ['Tropical Humid', 'Semi-Arid', 'Subtropical', 'Coastal'],
    targetN_kg_ha: 80,
    targetP_kg_ha: 40,
    targetK_kg_ha: 80,
    typicalYieldQuintalsPerAcre: 35,
    durationDays: 'Perennial (Fruiting 3–5 yrs)',
    nutrientNotes: 'Requires deep, well-drained soil; annual post-harvest organic manure plus potash.',
    waterNotes: 'Dry pre-flowering spell induces flowering; irrigate only during fruit set and sizing.',
  },
];

function isFiniteNum(v: number | null | undefined): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/**
 * Computes a transparent, ICAR-grounded Soil Health Score ONLY from verified lab or sensor parameters.
 * Never fabricates missing parameters or scores a photograph alone.
 */
export function evaluateSoilLabParameters(input: SoilLabInput): SoilEvaluationResult {
  const deficiencies: DeficiencyItem[] = [];
  const improvementPlan: ImprovementStep[] = [];
  const missingParameters: string[] = [];

  let earnedPoints = 0;
  let possiblePoints = 0;
  let evaluatedCount = 0;

  // 1. Soil pH (Weight: 25 pts)
  if (isFiniteNum(input.ph)) {
    evaluatedCount++;
    possiblePoints += 25;
    const ph = input.ph;
    if (ph >= 6.0 && ph <= 7.5) {
      earnedPoints += 25;
      deficiencies.push({
        parameter: 'Soil pH',
        measuredValue: ph.toFixed(2),
        rating: 'Optimal',
        severity: 'Healthy',
        explanation: 'Neutral pH (6.0–7.5) maximizes availability of nitrogen, phosphorus, potassium, and micronutrients.',
        action: 'Maintain pH balance with annual compost or farmyard manure (FYM).',
      });
    } else if (ph < 6.0) {
      const pts = ph >= 5.5 ? 16 : ph >= 5.0 ? 10 : 5;
      earnedPoints += pts;
      const severe = ph < 5.5;
      deficiencies.push({
        parameter: 'Soil pH',
        measuredValue: ph.toFixed(2),
        rating: 'Acidic',
        severity: severe ? 'Critical' : 'Moderate',
        explanation: `Acidic soil (pH ${ph.toFixed(2)}) locks up phosphorus and calcium while increasing aluminum/iron toxicity risk.`,
        action: severe
          ? 'Apply agricultural lime (calcium carbonate) or dolomite 3–4 weeks before sowing, guided by a soil lab lime-requirement test.'
          : 'Incorporate organic compost and light agricultural lime before the next crop cycle.',
      });
      improvementPlan.push({
        priority: severe ? 'Immediate' : 'Pre-Sowing',
        targetParameter: 'Soil pH (Acidity Correction)',
        whatToImprove: `Raise soil pH from ${ph.toFixed(2)} toward the 6.2–7.0 optimal zone.`,
        whyItMatters: 'Acidic soil reduces root growth and prevents crops from absorbing applied phosphorus fertilizer.',
        farmerActionSteps: [
          'Confirm lime requirement rate at your nearest soil testing laboratory (typically 200–400 kg/acre agricultural lime for moderate acidity).',
          'Broadcast powdered limestone evenly and plough into the top 15 cm of moist soil 3–4 weeks before sowing.',
          'Avoid acid-forming fertilizers like ammonium sulfate; prefer organic compost alongside balanced NPK.',
        ],
        estimatedTimeline: '3–6 weeks before sowing; re-test pH after 1 season.',
      });
    } else {
      const pts = ph <= 8.2 ? 16 : ph <= 8.7 ? 10 : 5;
      earnedPoints += pts;
      const severe = ph > 8.4;
      deficiencies.push({
        parameter: 'Soil pH',
        measuredValue: ph.toFixed(2),
        rating: 'Alkaline',
        severity: severe ? 'Critical' : 'Moderate',
        explanation: `Alkaline soil (pH ${ph.toFixed(2)}) reduces availability of zinc, iron, boron, and phosphorus.`,
        action: severe
          ? 'Apply agricultural gypsum and green manure (dhaincha) with good field drainage.'
          : 'Add farmyard manure, compost, and zinc sulfate to buffer alkalinity.',
      });
      improvementPlan.push({
        priority: severe ? 'Immediate' : 'Pre-Sowing',
        targetParameter: 'Soil pH (Alkalinity / Sodicity Management)',
        whatToImprove: `Lower soil pH from ${ph.toFixed(2)} toward 7.0–7.5.`,
        whyItMatters: 'High alkalinity causes yellowing in young leaves due to iron and zinc lock-up.',
        farmerActionSteps: [
          'Apply gypsum based on lab gypsum-requirement testing if soil is sodic (pH > 8.5), followed by leaching irrigation.',
          'Incorporate 4–5 tonnes/acre of decomposed FYM or plough in a green manure crop such as Dhaincha (Sesbania).',
          'Use foliar chelated zinc/iron sprays if crops show interveinal yellowing.',
        ],
        estimatedTimeline: '1–2 crop seasons for sustained pH reduction.',
      });
    }
  } else {
    missingParameters.push('Soil pH');
  }

  // 2. Organic Carbon % (Weight: 20 pts — ICAR standard)
  if (isFiniteNum(input.organic_carbon_pct)) {
    evaluatedCount++;
    possiblePoints += 20;
    const oc = input.organic_carbon_pct;
    if (oc > 0.75) {
      earnedPoints += 20;
      deficiencies.push({
        parameter: 'Organic Carbon (OC)',
        measuredValue: `${oc.toFixed(2)}%`,
        rating: 'High',
        severity: 'Healthy',
        explanation: 'High organic carbon (>0.75%) supports strong microbial activity, water retention, and steady nutrient release.',
        action: 'Continue crop residue mulching and periodic organic manure application.',
      });
    } else if (oc >= 0.5) {
      earnedPoints += 14;
      deficiencies.push({
        parameter: 'Organic Carbon (OC)',
        measuredValue: `${oc.toFixed(2)}%`,
        rating: 'Optimal',
        severity: 'Healthy',
        explanation: 'Medium organic carbon (0.50–0.75%) provides moderate soil structure and fertility.',
        action: 'Add 2–3 tonnes/acre vermicompost or FYM annually to build carbon above 0.75%.',
      });
    } else {
      earnedPoints += 7;
      deficiencies.push({
        parameter: 'Organic Carbon (OC)',
        measuredValue: `${oc.toFixed(2)}%`,
        rating: 'Low',
        severity: 'Critical',
        explanation: 'Low organic carbon (<0.50%) weakens moisture retention, hardens topsoil, and reduces fertilizer efficiency.',
        action: 'Incorporate 4–5 tonnes/acre well-rotted FYM or vermicompost and avoid burning crop stubble.',
      });
      improvementPlan.push({
        priority: 'Long-Term',
        targetParameter: 'Organic Carbon Building',
        whatToImprove: `Increase Soil Organic Carbon from ${oc.toFixed(2)}% to at least 0.60%.`,
        whyItMatters: 'Organic matter acts like a sponge for water and nutrients, preventing fertilizers from washing away.',
        farmerActionSteps: [
          'Apply 4–5 tonnes/acre of decomposed farmyard manure or 1.5–2 tonnes/acre vermicompost during land preparation.',
          'Grow a short 45-day green manure crop (Sunhemp or Dhaincha) before Kharif and plough it into the soil before flowering.',
          'Retain crop residues as surface mulch instead of burning stubble.',
        ],
        estimatedTimeline: 'Continuous over 2–3 crop seasons.',
      });
    }
  } else {
    missingParameters.push('Organic Carbon (%)');
  }

  // 3. Available Nitrogen kg/ha (Weight: 20 pts — ICAR: Low <280, Med 280-560, High >560)
  if (isFiniteNum(input.nitrogen_kg_ha)) {
    evaluatedCount++;
    possiblePoints += 20;
    const n = input.nitrogen_kg_ha;
    if (n > 560) {
      earnedPoints += 20;
      deficiencies.push({
        parameter: 'Available Nitrogen (N)',
        measuredValue: `${Math.round(n)} kg/ha`,
        rating: 'High',
        severity: 'Healthy',
        explanation: 'High available nitrogen (>560 kg/ha). Avoid excessive urea to prevent lodging and pest buildup.',
        action: 'Reduce synthetic nitrogen dose by 25% below standard crop recommendation.',
      });
    } else if (n >= 280) {
      earnedPoints += 15;
      deficiencies.push({
        parameter: 'Available Nitrogen (N)',
        measuredValue: `${Math.round(n)} kg/ha`,
        rating: 'Optimal',
        severity: 'Healthy',
        explanation: 'Medium available nitrogen (280–560 kg/ha) supports healthy vegetative growth with standard split dosing.',
        action: 'Apply recommended crop nitrogen in 2–3 split doses using neem-coated urea.',
      });
    } else {
      earnedPoints += 7;
      deficiencies.push({
        parameter: 'Available Nitrogen (N)',
        measuredValue: `${Math.round(n)} kg/ha`,
        rating: 'Low',
        severity: 'Critical',
        explanation: 'Low nitrogen (<280 kg/ha) causes pale yellowing of older leaves, stunted plants, and reduced grain/fruit fill.',
        action: 'Increase crop nitrogen dose by ~25% in split applications and rotate with pulse/legume crops.',
      });
      improvementPlan.push({
        priority: 'In-Season',
        targetParameter: 'Nitrogen Replenishment',
        whatToImprove: `Supplement deficient soil nitrogen (${Math.round(n)} kg/ha) safely without leaching.`,
        whyItMatters: 'Nitrogen drives leaf chlorophyll and early canopy growth needed for strong yields.',
        farmerActionSteps: [
          'Split neem-coated urea into 3 doses (basal, active vegetative stage, and pre-flowering) instead of one heavy dump.',
          'Include a legume crop (Chickpea, Soybean, or Green Gram) in rotation or intercropping to naturally fix nitrogen.',
          'Use Azotobacter or Rhizobium biofertilizer seed treatment before sowing.',
        ],
        estimatedTimeline: 'Visible canopy recovery within 14–21 days of split application.',
      });
    }
  } else {
    missingParameters.push('Available Nitrogen (kg/ha)');
  }

  // 4. Available Phosphorus kg/ha (Weight: 15 pts — ICAR: Low <10, Med 10-25, High >25)
  if (isFiniteNum(input.phosphorus_kg_ha)) {
    evaluatedCount++;
    possiblePoints += 15;
    const p = input.phosphorus_kg_ha;
    if (p > 25) {
      earnedPoints += 15;
      deficiencies.push({
        parameter: 'Available Phosphorus (P)',
        measuredValue: `${p.toFixed(1)} kg/ha`,
        rating: 'High',
        severity: 'Healthy',
        explanation: 'High available phosphorus (>25 kg/ha) ensures vigorous rooting and flowering.',
        action: 'Cut DAP/SSP basal dose by 25% to save input costs and avoid zinc lock-up.',
      });
    } else if (p >= 10) {
      earnedPoints += 12;
      deficiencies.push({
        parameter: 'Available Phosphorus (P)',
        measuredValue: `${p.toFixed(1)} kg/ha`,
        rating: 'Optimal',
        severity: 'Healthy',
        explanation: 'Medium available phosphorus (10–25 kg/ha) meets standard crop establishment needs.',
        action: 'Apply full recommended basal phosphorus near the root zone at sowing.',
      });
    } else {
      earnedPoints += 6;
      deficiencies.push({
        parameter: 'Available Phosphorus (P)',
        measuredValue: `${p.toFixed(1)} kg/ha`,
        rating: 'Low',
        severity: 'Moderate',
        explanation: 'Low phosphorus (<10 kg/ha) restricts root development, delays maturity, and causes purplish lower leaves.',
        action: 'Apply basal DAP or Single Super Phosphate (SSP) banded near the seed furrow, paired with PSB biofertilizer.',
      });
      improvementPlan.push({
        priority: 'Pre-Sowing',
        targetParameter: 'Phosphorus Availability',
        whatToImprove: `Build root-zone phosphorus above 12 kg/ha (currently ${p.toFixed(1)} kg/ha).`,
        whyItMatters: 'Phosphorus powers early root establishment, flowering, and energy transfer inside the plant.',
        farmerActionSteps: [
          'Place full recommended phosphorus dose (DAP or SSP) 5 cm below and beside the seed at sowing time (phosphorus does not move easily in soil).',
          'Mix Phosphate Solubilizing Bacteria (PSB) with compost before field application to unlock fixed soil phosphorus.',
        ],
        estimatedTimeline: 'Apply at sowing; benefits root vigor within 2–3 weeks.',
      });
    }
  } else {
    missingParameters.push('Available Phosphorus (kg/ha)');
  }

  // 5. Available Potassium kg/ha (Weight: 10 pts — ICAR: Low <108, Med 108-280, High >280)
  if (isFiniteNum(input.potassium_kg_ha)) {
    evaluatedCount++;
    possiblePoints += 10;
    const k = input.potassium_kg_ha;
    if (k > 280) {
      earnedPoints += 10;
      deficiencies.push({
        parameter: 'Available Potassium (K)',
        measuredValue: `${Math.round(k)} kg/ha`,
        rating: 'High',
        severity: 'Healthy',
        explanation: 'High available potassium (>280 kg/ha) strengthens stalks, drought resilience, and fruit quality.',
        action: 'Reduce MOP fertilizer dose by 25% for field crops.',
      });
    } else if (k >= 108) {
      earnedPoints += 8;
      deficiencies.push({
        parameter: 'Available Potassium (K)',
        measuredValue: `${Math.round(k)} kg/ha`,
        rating: 'Optimal',
        severity: 'Healthy',
        explanation: 'Medium potassium (108–280 kg/ha) supports normal disease resistance and grain weight.',
        action: 'Apply standard basal potash recommendation.',
      });
    } else {
      earnedPoints += 4;
      deficiencies.push({
        parameter: 'Available Potassium (K)',
        measuredValue: `${Math.round(k)} kg/ha`,
        rating: 'Low',
        severity: 'Moderate',
        explanation: 'Low potassium (<108 kg/ha) leads to scorched leaf margins, weak stems, and smaller fruits/grains.',
        action: 'Apply Muriate of Potash (MOP) or Potassium Sulfate (for chloride-sensitive crops like potato/chili).',
      });
      improvementPlan.push({
        priority: 'Pre-Sowing',
        targetParameter: 'Potassium Supplementation',
        whatToImprove: `Raise exchangeable potassium above 120 kg/ha (currently ${Math.round(k)} kg/ha).`,
        whyItMatters: 'Potassium regulates plant water balance, disease resistance, and harvest weight.',
        farmerActionSteps: [
          'Apply recommended Muriate of Potash (MOP) as basal dose; use Sulfate of Potash (SOP) for vegetables, fruits, and chili.',
          'Return potash-rich crop residues (straw, banana stalks, wood ash in acidic soil) to the field.',
        ],
        estimatedTimeline: 'Apply before sowing and at fruit/boll setting if needed.',
      });
    }
  } else {
    missingParameters.push('Available Potassium (kg/ha)');
  }

  // 6. Electrical Conductivity EC dS/m (Weight: 10 pts)
  if (isFiniteNum(input.ec_ds_m)) {
    evaluatedCount++;
    possiblePoints += 10;
    const ec = input.ec_ds_m;
    if (ec < 1.0) {
      earnedPoints += 10;
      deficiencies.push({
        parameter: 'Electrical Conductivity (EC)',
        measuredValue: `${ec.toFixed(2)} dS/m`,
        rating: 'Optimal',
        severity: 'Healthy',
        explanation: 'Normal salinity (<1.0 dS/m). Safe for germination and salt-sensitive vegetables and pulses.',
        action: 'Maintain clean irrigation water and balanced fertilizer rates.',
      });
    } else if (ec <= 2.0) {
      earnedPoints += 6;
      deficiencies.push({
        parameter: 'Electrical Conductivity (EC)',
        measuredValue: `${ec.toFixed(2)} dS/m`,
        rating: 'High',
        severity: 'Moderate',
        explanation: 'Slightly saline (1.0–2.0 dS/m). Sensitive crops like onion, chili, and groundnut may lose yield.',
        action: 'Test irrigation borewell water quality and avoid excess chemical salts near seedlings.',
      });
    } else {
      earnedPoints += 2;
      deficiencies.push({
        parameter: 'Electrical Conductivity (EC)',
        measuredValue: `${ec.toFixed(2)} dS/m`,
        rating: 'Saline',
        severity: 'Critical',
        explanation: `High salinity (${ec.toFixed(2)} dS/m) draws water away from roots, causing poor germination and leaf tip burn.`,
        action: 'Leach excess salts with good-quality water, improve subsurface drainage, and choose salt-tolerant crops.',
      });
      improvementPlan.push({
        priority: 'Immediate',
        targetParameter: 'Soil Salinity Leaching (EC)',
        whatToImprove: `Reduce Electrical Conductivity from ${ec.toFixed(2)} dS/m to below 1.0 dS/m.`,
        whyItMatters: 'High soluble salts dehydrate germinating seeds and reduce yields by 25–50% in sensitive crops.',
        farmerActionSteps: [
          'Construct perimeter drainage trenches to allow excess salt-laden water to exit the root zone.',
          'Apply heavy pre-sowing leaching irrigation using low-salt water (canal or rainwater) before planting.',
          'Plant on the sloping shoulder of ridges rather than the ridge peak where salts accumulate.',
        ],
        estimatedTimeline: '1–2 pre-sowing leaching cycles; monitor irrigation water EC.',
      });
    }
  } else {
    missingParameters.push('Electrical Conductivity EC (dS/m)');
  }

  const score = possiblePoints > 0 ? Math.round((earnedPoints / possiblePoints) * 100) : null;

  let conditionLabel = 'Laboratory Data Required';
  let summary =
    'No laboratory or calibrated sensor parameters were provided. A soil photograph alone can only indicate surface color and visible texture — please enter lab readings for a verified soil health score.';

  if (score !== null) {
    if (score >= 80) {
      conditionLabel = 'Good Soil Health';
      summary = `Based on ${evaluatedCount} of 6 verified soil parameters, your soil is well balanced (${score}/100) with strong baseline productivity.`;
    } else if (score >= 60) {
      conditionLabel = 'Moderate — Targeted Amendments Advised';
      summary = `Based on ${evaluatedCount} of 6 verified parameters (${score}/100), your soil supports farming well but needs targeted correction for identified limiting nutrients.`;
    } else {
      conditionLabel = 'Needs Soil Reclamation & Nutrient Building';
      summary = `Based on ${evaluatedCount} of 6 verified parameters (${score}/100), critical soil constraints were detected. Follow the Soil Improvement Plan before heavy fertilizer investment.`;
    }
  }

  const methodology =
    evaluatedCount > 0
      ? `ICAR Soil Health Card weighted rubric across ${evaluatedCount}/6 supplied parameters (weights: pH 25, Organic Carbon 20, Nitrogen 20, Phosphorus 15, Potassium 10, EC 10; normalized over ${possiblePoints} available points). Missing parameters are excluded rather than estimated.`
      : 'Score withheld: requires at least one laboratory or calibrated sensor measurement.';

  return {
    score,
    maxPossibleScore: possiblePoints,
    parametersEvaluated: evaluatedCount,
    totalParameters: 6,
    methodology,
    missingParameters,
    conditionLabel,
    summary,
    deficiencies,
    improvementPlan,
  };
}

export interface CropSuitabilityEvaluation {
  crop: CropProfile;
  suitabilityScore: number;
  bucket: 'recommended' | 'needs_improvement' | 'avoid';
  verdict: 'Recommended' | 'Suitable With Soil Improvement' | 'Avoid Under Current Conditions';
  reasonsMatched: string[];
  limitingFactors: string[];
  requiredImprovements: string[];
  economics?: CropEconomics;
}

export interface LocationRecommendationOptions {
  region?: string | null;
  state?: string | null;
  areaAcres?: number;
}

export function evaluateCropAgainstSoil(
  crop: CropProfile,
  input: SoilLabInput,
  options?: LocationRecommendationOptions
): CropSuitabilityEvaluation {
  let score = 100;
  const reasonsMatched: string[] = [];
  const limitingFactors: string[] = [];
  const requiredImprovements: string[] = [];
  let hardBlocker = false;

  // pH check
  if (isFiniteNum(input.ph)) {
    const ph = input.ph;
    if (ph >= crop.phMin && ph <= crop.phMax) {
      reasonsMatched.push(`Soil pH (${ph.toFixed(1)}) is inside optimal range (${crop.phMin}–${crop.phMax}).`);
    } else {
      const diff = ph < crop.phMin ? crop.phMin - ph : ph - crop.phMax;
      if (diff > 1.2) {
        score -= 40;
        hardBlocker = true;
        limitingFactors.push(
          `Soil pH (${ph.toFixed(1)}) is far outside ${crop.name}'s tolerance (${crop.phMin}–${crop.phMax}).`
        );
      } else {
        score -= 22;
        limitingFactors.push(
          `Soil pH (${ph.toFixed(1)}) is slightly outside ideal range (${crop.phMin}–${crop.phMax}).`
        );
      }
      requiredImprovements.push(
        ph < crop.phMin
          ? `Apply agricultural lime 3–4 weeks pre-sowing to raise pH above ${crop.phMin}.`
          : `Apply gypsum + organic manure to reduce alkalinity toward ${crop.phMax}.`
      );
    }
  }

  // EC check
  if (isFiniteNum(input.ec_ds_m)) {
    const ec = input.ec_ds_m;
    if (ec <= crop.ecMax) {
      reasonsMatched.push(`Salinity EC (${ec.toFixed(2)} dS/m) is safe (limit ≤ ${crop.ecMax} dS/m).`);
    } else if (ec > crop.ecMax + 1.0) {
      score -= 40;
      hardBlocker = true;
      limitingFactors.push(
        `High salinity (${ec.toFixed(2)} dS/m) exceeds ${crop.name}'s maximum tolerance (${crop.ecMax} dS/m).`
      );
      requiredImprovements.push('Leach soluble salts with low-EC water and improve field drainage before sowing.');
    } else {
      score -= 20;
      limitingFactors.push(`Elevated salinity (${ec.toFixed(2)} dS/m) may moderately reduce yield.`);
      requiredImprovements.push('Use ridge-shoulder planting and organic mulch to reduce root-zone salt stress.');
    }
  }

  // Soil texture check
  if (input.soil_texture) {
    const tex = input.soil_texture.toLowerCase();
    const matched = crop.preferredSoils.some(
      (s) => tex.includes(s.toLowerCase()) || s.toLowerCase().includes(tex)
    );
    if (matched) {
      reasonsMatched.push(`${input.soil_texture} soil texture matches ${crop.name}'s root preference.`);
    } else {
      score -= 18;
      limitingFactors.push(
        `${input.soil_texture} soil is not ideal (prefers ${crop.preferredSoils.join(', ')}).`
      );
      requiredImprovements.push('Add organic matter/compost to improve soil aeration and moisture holding.');
    }
  }

  // Water availability check
  if (input.water_availability) {
    const water = input.water_availability;
    if (water === 'Low' && crop.waterNeed === 'High') {
      score -= 42;
      hardBlocker = true;
      limitingFactors.push(`${crop.name} requires high irrigation, which conflicts with Low water availability.`);
      requiredImprovements.push('Install assured irrigation or switch to low-water pulses, millets, or oilseeds.');
    } else if (water === 'Low' && crop.waterNeed === 'Moderate') {
      score -= 18;
      limitingFactors.push(`${crop.name} needs moderate water; Low water availability increases drought risk.`);
      requiredImprovements.push('Adopt drip irrigation and straw mulching to conserve moisture.');
    } else {
      reasonsMatched.push(`Water availability (${water}) supports ${crop.name}'s ${crop.waterNeed.toLowerCase()} water demand.`);
    }
  }

  // Climate check
  if (input.climate_zone) {
    const matchedClimate = crop.climates.some(
      (c) => c.toLowerCase() === input.climate_zone!.toLowerCase()
    );
    if (matchedClimate) {
      reasonsMatched.push(`${input.climate_zone} climate suits ${crop.name} (${crop.season}).`);
    } else {
      score -= 15;
      limitingFactors.push(
        `${input.climate_zone} climate is outside typical zones (${crop.climates.join(', ')}).`
      );
    }
  }

  // Nutrient checks
  if (isFiniteNum(input.nitrogen_kg_ha) && input.nitrogen_kg_ha < crop.minN) {
    score -= 10;
    limitingFactors.push(`Available Nitrogen (${Math.round(input.nitrogen_kg_ha)} kg/ha) is below target (${crop.minN} kg/ha).`);
    requiredImprovements.push(`Plan split nitrogen fertilization (target ${crop.targetN_kg_ha} kg N/ha) + organic compost.`);
  } else if (isFiniteNum(input.nitrogen_kg_ha)) {
    reasonsMatched.push(`Available Nitrogen (${Math.round(input.nitrogen_kg_ha)} kg/ha) meets baseline demand.`);
  }

  if (isFiniteNum(input.phosphorus_kg_ha) && input.phosphorus_kg_ha < crop.minP) {
    score -= 8;
    limitingFactors.push(`Available Phosphorus (${input.phosphorus_kg_ha.toFixed(1)} kg/ha) is below target (${crop.minP} kg/ha).`);
    requiredImprovements.push(`Apply basal DAP/SSP (${crop.targetP_kg_ha} kg P₂O₅/ha) banded near roots.`);
  }

  if (isFiniteNum(input.potassium_kg_ha) && input.potassium_kg_ha < crop.minK) {
    score -= 8;
    limitingFactors.push(`Available Potassium (${Math.round(input.potassium_kg_ha)} kg/ha) is below target (${crop.minK} kg/ha).`);
    requiredImprovements.push(`Supplement potash (${crop.targetK_kg_ha} kg K₂O/ha) as MOP or SOP.`);
  }

  if (isFiniteNum(input.organic_carbon_pct) && input.organic_carbon_pct < crop.minOC) {
    score -= 7;
    limitingFactors.push(`Organic Carbon (${input.organic_carbon_pct.toFixed(2)}%) is below preferred ${crop.minOC}%.`);
    requiredImprovements.push('Add 3–5 tonnes/acre well-decomposed FYM or vermicompost before land preparation.');
  }

  // Regional agro-climatic & local mandi strength bonus (never overrides hard soil/water blockers)
  const regionLabel = [options?.region, options?.state].filter(Boolean).join(', ');
  const regionalMatch = regionLabel ? isCropRegionalSpecialty(crop.name, regionLabel) : false;
  if (regionalMatch && !hardBlocker) {
    score = Math.min(100, score + 6);
    reasonsMatched.push(
      `Proven regional crop in ${options?.region || options?.state} with established local mandi demand.`
    );
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(score)));
  let bucket: 'recommended' | 'needs_improvement' | 'avoid';
  let verdict: 'Recommended' | 'Suitable With Soil Improvement' | 'Avoid Under Current Conditions';

  if (hardBlocker || finalScore < 52) {
    bucket = 'avoid';
    verdict = 'Avoid Under Current Conditions';
  } else if (finalScore >= 76 && limitingFactors.length <= 1) {
    bucket = 'recommended';
    verdict = 'Recommended';
  } else {
    bucket = 'needs_improvement';
    verdict = 'Suitable With Soil Improvement';
  }

  const economics = computeCropEconomics(crop, finalScore, {
    areaAcres: options?.areaAcres,
    region: options?.region,
    state: options?.state,
  });

  return {
    crop,
    suitabilityScore: finalScore,
    bucket,
    verdict,
    reasonsMatched,
    limitingFactors,
    requiredImprovements: Array.from(new Set(requiredImprovements)),
    economics,
  };
}

export function recommendCrops(input: SoilLabInput, options?: LocationRecommendationOptions) {
  const evaluations = CROP_PROFILES.map((crop) => evaluateCropAgainstSoil(crop, input, options)).sort(
    (a, b) => {
      if (b.suitabilityScore !== a.suitabilityScore) {
        return b.suitabilityScore - a.suitabilityScore;
      }
      return (b.economics?.estimatedProfitPerAcre || 0) - (a.economics?.estimatedProfitPerAcre || 0);
    }
  );

  return {
    recommended: evaluations.filter((e) => e.bucket === 'recommended'),
    needsImprovement: evaluations.filter((e) => e.bucket === 'needs_improvement'),
    avoid: evaluations.filter((e) => e.bucket === 'avoid'),
    allEvaluations: evaluations,
  };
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

export function calculateFertilizerPlan(
  cropName: string,
  areaAcres: number,
  soil: SoilLabInput
): FertilizerPlan {
  const crop =
    CROP_PROFILES.find((c) => c.name.toLowerCase() === cropName.toLowerCase()) || CROP_PROFILES[0];
  const safeAcres = Math.max(0.1, Number.isFinite(areaAcres) ? areaAcres : 1);
  const haFactor = 0.4047; // 1 acre = 0.4047 hectare

  const hasN = isFiniteNum(soil.nitrogen_kg_ha);
  const hasP = isFiniteNum(soil.phosphorus_kg_ha);
  const hasK = isFiniteNum(soil.potassium_kg_ha);
  const hasLabNPK = hasN && hasP && hasK;

  const adjustmentsApplied: string[] = [];

  // ICAR Soil Test Crop Response (STCR) +/-25% adjustment rule
  let nFactor = 1.0;
  if (hasN) {
    if (soil.nitrogen_kg_ha! < 280) {
      nFactor = 1.25;
      adjustmentsApplied.push('Low soil Nitrogen (<280 kg/ha): increased N dose by +25%.');
    } else if (soil.nitrogen_kg_ha! > 560) {
      nFactor = 0.75;
      adjustmentsApplied.push('High soil Nitrogen (>560 kg/ha): reduced N dose by -25%.');
    } else {
      adjustmentsApplied.push('Medium soil Nitrogen (280–560 kg/ha): standard 100% N dose.');
    }
  } else {
    adjustmentsApplied.push('Nitrogen lab reading not provided — showing standard ICAR baseline only.');
  }

  let pFactor = 1.0;
  if (hasP) {
    if (soil.phosphorus_kg_ha! < 10) {
      pFactor = 1.25;
      adjustmentsApplied.push('Low soil Phosphorus (<10 kg/ha): increased P₂O₅ dose by +25%.');
    } else if (soil.phosphorus_kg_ha! > 25) {
      pFactor = 0.75;
      adjustmentsApplied.push('High soil Phosphorus (>25 kg/ha): reduced P₂O₅ dose by -25%.');
    } else {
      adjustmentsApplied.push('Medium soil Phosphorus (10–25 kg/ha): standard 100% P₂O₅ dose.');
    }
  } else {
    adjustmentsApplied.push('Phosphorus lab reading not provided — showing standard ICAR baseline only.');
  }

  let kFactor = 1.0;
  if (hasK) {
    if (soil.potassium_kg_ha! < 108) {
      kFactor = 1.25;
      adjustmentsApplied.push('Low soil Potassium (<108 kg/ha): increased K₂O dose by +25%.');
    } else if (soil.potassium_kg_ha! > 280) {
      kFactor = 0.75;
      adjustmentsApplied.push('High soil Potassium (>280 kg/ha): reduced K₂O dose by -25%.');
    } else {
      adjustmentsApplied.push('Medium soil Potassium (108–280 kg/ha): standard 100% K₂O dose.');
    }
  } else {
    adjustmentsApplied.push('Potassium lab reading not provided — showing standard ICAR baseline only.');
  }

  const reqNPerAcre = crop.targetN_kg_ha * nFactor * haFactor;
  const reqPPerAcre = crop.targetP_kg_ha * pFactor * haFactor;
  const reqKPerAcre = crop.targetK_kg_ha * kFactor * haFactor;

  // DAP (18% N, 46% P2O5) supplies P first, then Urea (46% N) supplies remaining N, MOP (60% K2O) supplies K
  const dapPerAcre = Math.round((reqPPerAcre / 0.46) * 10) / 10;
  const nFromDap = dapPerAcre * 0.18;
  const remainingN = Math.max(0, reqNPerAcre - nFromDap);
  const ureaPerAcre = Math.round((remainingN / 0.46) * 10) / 10;
  const mopPerAcre = Math.round((reqKPerAcre / 0.6) * 10) / 10;

  const products = [
    {
      fertilizer: 'DAP (18-46-0)',
      nutrientSupplied: `Supplies ~${Math.round(reqPPerAcre)} kg P₂O₅ + ${Math.round(nFromDap)} kg N per acre`,
      quantityKgPerAcre: dapPerAcre,
      totalQuantityKg: Math.round(dapPerAcre * safeAcres * 10) / 10,
      applicationTiming: '100% basal application incorporated into soil at sowing / transplanting.',
      precaution: 'Do not place DAP in direct contact with seeds; keep 3–5 cm separation.',
    },
    {
      fertilizer: 'Neem-Coated Urea (46-0-0)',
      nutrientSupplied: `Supplies remaining ~${Math.round(remainingN)} kg N per acre`,
      quantityKgPerAcre: ureaPerAcre,
      totalQuantityKg: Math.round(ureaPerAcre * safeAcres * 10) / 10,
      applicationTiming: 'Apply in 2–3 split doses (basal, 25–30 days after sowing, and pre-flowering).',
      precaution: 'Apply on moist soil during late afternoon to reduce ammonia volatilization loss.',
    },
    {
      fertilizer:
        crop.name === 'Potato' || crop.name === 'Chili (Red / Green)' || crop.name === 'Tomato'
          ? 'Sulfate of Potash / MOP (0-0-50 / 0-0-60)'
          : 'Muriate of Potash — MOP (0-0-60)',
      nutrientSupplied: `Supplies ~${Math.round(reqKPerAcre)} kg K₂O per acre`,
      quantityKgPerAcre: mopPerAcre,
      totalQuantityKg: Math.round(mopPerAcre * safeAcres * 10) / 10,
      applicationTiming: 'Apply 50–100% as basal dose; for fruit/vegetable crops, split 50% at flowering.',
      precaution: 'Avoid excess chloride in saline soils (EC > 1.5 dS/m); prefer Sulfate of Potash.',
    },
  ];

  const organicRecommendations: string[] = [
    `Apply ${isFiniteNum(soil.organic_carbon_pct) && soil.organic_carbon_pct < 0.5 ? '4–5' : '2–3'} tonnes/acre of well-decomposed Farmyard Manure (FYM) or 1.5 tonnes/acre vermicompost 2 weeks before sowing.`,
    'Use crop-appropriate biofertilizers (Rhizobium for pulses/groundnut, Azospirillum/Azotobacter for cereals, PSB for phosphorus uptake).',
  ];

  const amendmentRecommendations: string[] = [];
  if (isFiniteNum(soil.ph) && soil.ph < 5.5) {
    amendmentRecommendations.push(
      `Soil is acidic (pH ${soil.ph.toFixed(1)}): Apply agricultural lime (200–400 kg/acre, verify exact lime requirement at your local soil lab) 3–4 weeks before sowing.`
    );
  }
  if (isFiniteNum(soil.ph) && soil.ph > 8.4) {
    amendmentRecommendations.push(
      `Soil is strongly alkaline (pH ${soil.ph.toFixed(1)}): Apply agricultural gypsum based on lab gypsum requirement + green manuring (Dhaincha).`
    );
  }
  if (isFiniteNum(soil.ec_ds_m) && soil.ec_ds_m > 2.0) {
    amendmentRecommendations.push(
      `High soil salinity (EC ${soil.ec_ds_m.toFixed(2)} dS/m): Leach salts with good-quality irrigation water before applying synthetic fertilizers.`
    );
  }

  return {
    cropName: crop.name,
    areaAcres: safeAcres,
    hasLabNPK,
    confidenceNote: hasLabNPK
      ? 'Calculated from your laboratory/sensor NPK readings using ICAR Soil Test Crop Response adjustment rules (±25%). Verify final dose with your local Krishi Vigyan Kendra (KVK) agronomist.'
      : 'Partial or missing lab NPK data: dosages below reflect standard ICAR crop baselines rather than soil-test-adjusted quantities. Enter verified lab NPK readings for tailored dosing.',
    adjustmentsApplied,
    products,
    organicRecommendations,
    amendmentRecommendations,
  };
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

const DEMO_MARKET_PRICES: Omit<MarketPriceRecord, 'source' | 'lastUpdated' | 'isDemoData'>[] = [
  { crop: 'Paddy (Rice)', variety: 'Common / Sona Masoori', market: 'Warangal APMC', state: 'Telangana', minPrice: 2250, maxPrice: 2520, modalPrice: 2380, unit: '₹ / Quintal', trend: 'Stable' },
  { crop: 'Wheat', variety: 'Sharbati / Lokwan', market: 'Indore APMC', state: 'Madhya Pradesh', minPrice: 2400, maxPrice: 2780, modalPrice: 2580, unit: '₹ / Quintal', trend: 'Up' },
  { crop: 'Cotton', variety: 'Long Staple Medium', market: 'Adilabad APMC', state: 'Telangana', minPrice: 6950, maxPrice: 7550, modalPrice: 7280, unit: '₹ / Quintal', trend: 'Stable' },
  { crop: 'Maize (Corn)', variety: 'Yellow Hybrid', market: 'Nizamabad APMC', state: 'Telangana', minPrice: 2150, maxPrice: 2420, modalPrice: 2290, unit: '₹ / Quintal', trend: 'Up' },
  { crop: 'Groundnut (Peanut)', variety: 'Bold / Pod', market: 'Rajkot APMC', state: 'Gujarat', minPrice: 6200, maxPrice: 6900, modalPrice: 6580, unit: '₹ / Quintal', trend: 'Stable' },
  { crop: 'Tomato', variety: 'Hybrid Local', market: 'Madanapalle APMC', state: 'Andhra Pradesh', minPrice: 1400, maxPrice: 2400, modalPrice: 1850, unit: '₹ / Quintal', trend: 'Down' },
  { crop: 'Chili (Red / Green)', variety: 'Teja / Guntur Dry', market: 'Guntur Mirchi Yard', state: 'Andhra Pradesh', minPrice: 14500, maxPrice: 17800, modalPrice: 16200, unit: '₹ / Quintal', trend: 'Up' },
  { crop: 'Soybean', variety: 'Yellow JS-335', market: 'Latur APMC', state: 'Maharashtra', minPrice: 4450, maxPrice: 4950, modalPrice: 4720, unit: '₹ / Quintal', trend: 'Stable' },
  { crop: 'Chickpea (Bengal Gram)', variety: 'Desi Bold', market: 'Akola APMC', state: 'Maharashtra', minPrice: 5450, maxPrice: 6050, modalPrice: 5750, unit: '₹ / Quintal', trend: 'Up' },
  { crop: 'Pigeonpea (Red Gram / Tur)', variety: 'Red Arhar', market: 'Kalaburagi APMC', state: 'Karnataka', minPrice: 7400, maxPrice: 8250, modalPrice: 7850, unit: '₹ / Quintal', trend: 'Up' },
  { crop: 'Sugarcane', variety: 'FRP Mill Benchmark', market: 'Kolhapur Sugar Belt', state: 'Maharashtra', minPrice: 315, maxPrice: 355, modalPrice: 340, unit: '₹ / Quintal', trend: 'Stable' },
  { crop: 'Onion', variety: 'Red Nasik', market: 'Lasalgaon APMC', state: 'Maharashtra', minPrice: 1650, maxPrice: 2350, modalPrice: 1980, unit: '₹ / Quintal', trend: 'Stable' },
  { crop: 'Turmeric', variety: 'Finger Polished', market: 'Nizamabad APMC', state: 'Telangana', minPrice: 12800, maxPrice: 15200, modalPrice: 13900, unit: '₹ / Quintal', trend: 'Up' },
  { crop: 'Pearl Millet (Bajra)', variety: 'Desi Hybrid', market: 'Jaipur APMC', state: 'Rajasthan', minPrice: 2450, maxPrice: 2720, modalPrice: 2625, unit: '₹ / Quintal', trend: 'Stable' },
  { crop: 'Potato', variety: 'Jyoti / Local', market: 'Agra APMC', state: 'Uttar Pradesh', minPrice: 1150, maxPrice: 1650, modalPrice: 1380, unit: '₹ / Quintal', trend: 'Down' },
  { crop: 'Banana', variety: 'Grand Naine', market: 'Jalgaon APMC', state: 'Maharashtra', minPrice: 1350, maxPrice: 1950, modalPrice: 1650, unit: '₹ / Quintal', trend: 'Stable' },
  { crop: 'Sunflower', variety: 'Hybrid Oilseed', market: 'Raichur APMC', state: 'Karnataka', minPrice: 6500, maxPrice: 7300, modalPrice: 6950, unit: '₹ / Quintal', trend: 'Stable' },
  { crop: 'Mango (Orchard)', variety: 'Banganapalli / Kesar', market: 'Vijayawada APMC', state: 'Andhra Pradesh', minPrice: 4200, maxPrice: 6400, modalPrice: 5200, unit: '₹ / Quintal', trend: 'Up' },
];

export async function fetchMarketPrices(stateFilter?: string, cropFilter?: string): Promise<{
  records: MarketPriceRecord[];
  isLiveApi: boolean;
  notice: string;
}> {
  const apiKey = process.env.DATA_GOV_IN_API_KEY?.trim();

  if (apiKey) {
    try {
      const params = new URLSearchParams({
        'api-key': apiKey,
        format: 'json',
        limit: '30',
      });
      if (stateFilter && stateFilter !== 'All') {
        params.set('filters[state.keyword]', stateFilter);
      }
      if (cropFilter && cropFilter !== 'All') {
        params.set('filters[commodity]', cropFilter.split(' ')[0]);
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const response = await fetch(
        `https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070?${params.toString()}`,
        { signal: controller.signal }
      );
      clearTimeout(timeout);

      if (response.ok) {
        const json = (await response.json()) as {
          records?: Array<{
            commodity?: string;
            variety?: string;
            market?: string;
            state?: string;
            min_price?: string;
            max_price?: string;
            modal_price?: string;
            arrival_date?: string;
          }>;
        };

        if (Array.isArray(json.records) && json.records.length > 0) {
          const liveRecords: MarketPriceRecord[] = json.records.map((r) => ({
            crop: r.commodity || 'Commodity',
            variety: r.variety || 'Standard',
            market: r.market || 'APMC Mandi',
            state: r.state || 'India',
            minPrice: Number(r.min_price) || 0,
            maxPrice: Number(r.max_price) || 0,
            modalPrice: Number(r.modal_price) || 0,
            unit: '₹ / Quintal',
            trend: 'Stable',
            source: 'AGMARKNET / data.gov.in (Live API)',
            lastUpdated: r.arrival_date || new Date().toISOString().slice(0, 10),
            isDemoData: false,
          }));
          return {
            records: liveRecords,
            isLiveApi: true,
            notice: 'Live mandi prices fetched directly from AGMARKNET (data.gov.in).',
          };
        }
      }
    } catch {
      // Fall through cleanly to clearly labelled demonstration reference data
    }
  }

  let filtered = DEMO_MARKET_PRICES;
  if (stateFilter && stateFilter !== 'All') {
    const byState = filtered.filter((r) => r.state.toLowerCase() === stateFilter.toLowerCase());
    if (byState.length > 0) filtered = byState;
  }
  if (cropFilter && cropFilter !== 'All') {
    const byCrop = filtered.filter((r) =>
      r.crop.toLowerCase().includes(cropFilter.toLowerCase())
    );
    if (byCrop.length > 0) filtered = byCrop;
  }

  return {
    records: filtered.map((r) => ({
      ...r,
      source: 'Demonstration Reference Data (MSP & Seasonal APMC Benchmarks)',
      lastUpdated: '2026-12-01 (Reference Benchmark)',
      isDemoData: true,
    })),
    isLiveApi: false,
    notice:
      'Showing clearly labelled Demonstration Reference Prices (based on Indian MSP & seasonal APMC benchmarks). Live AGMARKNET data requires a DATA_GOV_IN_API_KEY server secret. Actual local mandi rates vary daily — always verify at your local APMC before selling.',
  };
}

export async function fetchLocalWeather(lat: number, lng: number) {
  const safeLat = Math.max(-90, Math.min(90, lat));
  const safeLng = Math.max(-180, Math.min(180, lng));
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${safeLat}&longitude=${safeLng}&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m&daily=precipitation_sum,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=3`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    if (!res.ok) throw new Error('Weather API returned non-OK');
    const data = (await res.json()) as {
      current?: {
        temperature_2m: number;
        relative_humidity_2m: number;
        precipitation: number;
        wind_speed_10m: number;
        time: string;
      };
      daily?: {
        time: string[];
        precipitation_sum: number[];
        temperature_2m_max: number[];
        temperature_2m_min: number[];
      };
    };
    return {
      available: true,
      source: 'Open-Meteo Live Weather API',
      current: data.current,
      daily: data.daily,
    };
  } catch {
    clearTimeout(timeout);
    return {
      available: false,
      source: 'Weather service temporarily unreachable',
      current: null,
      daily: null,
    };
  }
}
