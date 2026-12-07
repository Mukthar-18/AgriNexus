import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { getWebsiteUiGlossary } from '../shared/uiGlossary.ts';

function createGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function createTtsClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

let cachedAi: GoogleGenAI | null = null;
let cachedTtsAi: GoogleGenAI | null = null;

function getAi(): GoogleGenAI {
  if (!cachedAi) cachedAi = createGeminiClient();
  return cachedAi;
}

function getTtsAi(): GoogleGenAI {
  if (!cachedTtsAi) cachedTtsAi = createTtsClient();
  return cachedTtsAi;
}

export const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  te: 'Telugu (తెలుగు)',
  hi: 'Hindi (हिन्दी)',
  ta: 'Tamil (தமிழ்)',
  kn: 'Kannada (ಕನ್ನಡ)',
  mr: 'Marathi (मराठी)',
  bn: 'Bengali (বাংলা)',
};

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

export async function analyzeSoilPhoto(
  base64Data: string,
  mimeType: string,
  languageCode: string
): Promise<SoilImageObservation> {
  const ai = getAi();
  const lang = LANGUAGE_NAMES[languageCode] || 'English';

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType,
            data: base64Data,
          },
        },
        {
          text: `You are a certified soil agronomy visual inspector. Inspect this uploaded image strictly for PRELIMINARY VISUAL OBSERVATIONS ONLY.
CRITICAL SCIENTIFIC INTEGRITY RULES:
1. First validate if the photo actually shows soil/field earth clearly and assess lighting/focus quality. If it is NOT soil or is too dark/blurry, set isValidSoilImage to false and explain why.
2. NEVER estimate, guess, or fabricate laboratory values like soil pH, Nitrogen (N), Phosphorus (P), Potassium (K), Organic Carbon %, or EC from a photo.
3. Only describe observable physical cues: soil surface color (e.g., dark brown/black, reddish-brown, pale sandy), preliminary visual soil class (e.g., Likely Black Cotton / Red Loam / Alluvial / Sandy Loam — visual estimate only), visible aggregate/crumb/clod texture, apparent surface moisture sheen, and visible organic matter/crop residue.
4. Always include a clear scientificLimitationNotice stating that laboratory soil testing or calibrated sensors are required to measure pH, NPK, organic carbon, and salinity.
5. Write all descriptive text clearly in ${lang} (keep enum fields isValidSoilImage and imageQuality exact).`,
        },
      ],
    },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          isValidSoilImage: { type: Type.BOOLEAN },
          imageQuality: { type: Type.STRING, description: 'One of: Good, Acceptable, Poor' },
          qualityNotes: { type: Type.STRING },
          visualColor: { type: Type.STRING },
          preliminarySoilClass: { type: Type.STRING },
          visibleTextureAppearance: { type: Type.STRING },
          visibleMoistureCue: { type: Type.STRING },
          visibleOrganicResidue: { type: Type.STRING },
          scientificLimitationNotice: { type: Type.STRING },
          suggestedNextLabTests: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: [
          'isValidSoilImage',
          'imageQuality',
          'qualityNotes',
          'visualColor',
          'preliminarySoilClass',
          'visibleTextureAppearance',
          'visibleMoistureCue',
          'visibleOrganicResidue',
          'scientificLimitationNotice',
          'suggestedNextLabTests',
        ],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as SoilImageObservation;
  return parsed;
}

export interface ExtractedSoilReport {
  documentLooksLikeSoilReport: boolean;
  labName: string | null;
  sampleDate: string | null;
  plotOrLocation: string | null;
  ph: number | null;
  nitrogen_kg_ha: number | null;
  phosphorus_kg_ha: number | null;
  potassium_kg_ha: number | null;
  organic_carbon_pct: number | null;
  ec_ds_m: number | null;
  soil_texture: string | null;
  additionalMicronutrients: string[];
  missingOrUnreadableFields: string[];
  ocrConfidenceNotes: string;
  farmerFriendlySummary: string;
  regionalLanguageExplanation: string;
}

export async function extractAndExplainSoilReport(
  base64Data: string,
  mimeType: string,
  languageCode: string
): Promise<ExtractedSoilReport> {
  const ai = getAi();
  const lang = LANGUAGE_NAMES[languageCode] || 'English';

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType,
            data: base64Data,
          },
        },
        {
          text: `You are an agricultural soil test report OCR and interpretation specialist.
Extract laboratory soil parameters from this uploaded PDF or image report.
CRITICAL ACCURACY RULES:
1. Extract ONLY values that are clearly printed/written in the uploaded document.
2. If a parameter (ph, nitrogen_kg_ha, phosphorus_kg_ha, potassium_kg_ha, organic_carbon_pct, ec_ds_m, soil_texture) is NOT present or is unreadable/blurry, YOU MUST return null for that field and add its human-readable name to missingOrUnreadableFields. NEVER invent, guess, or default any laboratory measurement.
3. Convert units carefully to kg/ha for N, P, K (if given in ppm/mg/kg, note the conversion in ocrConfidenceNotes or extract accurately).
4. Write farmerFriendlySummary in clear, simple English (3-5 sentences) explaining what the extracted numbers mean and reminding the farmer to verify any missing fields.
5. Write regionalLanguageExplanation in simple, warm, everyday ${lang} suitable for reading aloud to a farmer (avoiding jargon; explain pH, N, P, K in everyday farming terms).`,
        },
      ],
    },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          documentLooksLikeSoilReport: { type: Type.BOOLEAN },
          labName: { type: Type.STRING, nullable: true },
          sampleDate: { type: Type.STRING, nullable: true },
          plotOrLocation: { type: Type.STRING, nullable: true },
          ph: { type: Type.NUMBER, nullable: true },
          nitrogen_kg_ha: { type: Type.NUMBER, nullable: true },
          phosphorus_kg_ha: { type: Type.NUMBER, nullable: true },
          potassium_kg_ha: { type: Type.NUMBER, nullable: true },
          organic_carbon_pct: { type: Type.NUMBER, nullable: true },
          ec_ds_m: { type: Type.NUMBER, nullable: true },
          soil_texture: { type: Type.STRING, nullable: true },
          additionalMicronutrients: { type: Type.ARRAY, items: { type: Type.STRING } },
          missingOrUnreadableFields: { type: Type.ARRAY, items: { type: Type.STRING } },
          ocrConfidenceNotes: { type: Type.STRING },
          farmerFriendlySummary: { type: Type.STRING },
          regionalLanguageExplanation: { type: Type.STRING },
        },
        required: [
          'documentLooksLikeSoilReport',
          'additionalMicronutrients',
          'missingOrUnreadableFields',
          'ocrConfidenceNotes',
          'farmerFriendlySummary',
          'regionalLanguageExplanation',
        ],
      },
    },
  });

  return JSON.parse((response.text ?? '{}').trim()) as ExtractedSoilReport;
}

export interface PlantScanResult {
  isPlantOrFruit: boolean;
  plantName: string;
  scientificName: string;
  confidenceLevel: 'High' | 'Moderate' | 'Low / Uncertain';
  confidenceNotes: string;
  plantInfo: string;
  fruitInfo: string;
  suitableSoil: string;
  preferredPhMin: number;
  preferredPhMax: number;
  climateIrrigation: string;
  nutrientRequirements: string;
  commonDeficiencies: string[];
  visibleHealthObservations: string;
  farmerSoilCompatibility: string;
}

export async function identifyPlantOrFruit(
  base64Data: string,
  mimeType: string,
  languageCode: string,
  latestSoilContext: string
): Promise<PlantScanResult> {
  const ai = getAi();
  const lang = LANGUAGE_NAMES[languageCode] || 'English';

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType,
            data: base64Data,
          },
        },
        {
          text: `You are an expert agricultural botanist and horticulturalist.
Analyze this uploaded photograph to identify the plant, crop, leaf, or fruit.
Farmer's latest soil profile context:
${latestSoilContext}

ACCURACY & HONESTY RULES:
1. If the photo does not clearly depict a plant, leaf, crop, or fruit, set isPlantOrFruit to false and explain politely.
2. Provide honest confidenceLevel ("High", "Moderate", or "Low / Uncertain") and explain why in confidenceNotes. If visual traits are ambiguous or blurry, openly acknowledge uncertainty and recommend verifying with a local agricultural officer.
3. Provide practical agronomic details: plantInfo, fruitInfo (or state "Not a fruit-bearing crop stage / grain or foliage crop" when not applicable), suitableSoil, preferredPhMin, preferredPhMax, climateIrrigation, nutrientRequirements, commonDeficiencies, and visibleHealthObservations (note any visible chlorosis, spots, or healthy foliage without diagnosing plant disease with false certainty).
4. In farmerSoilCompatibility, explicitly compare the identified plant's soil/pH requirements with the farmer's soil context above (or note if the farmer has not yet entered a lab soil test).
5. Write all descriptive explanations clearly in ${lang}.`,
        },
      ],
    },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          isPlantOrFruit: { type: Type.BOOLEAN },
          plantName: { type: Type.STRING },
          scientificName: { type: Type.STRING },
          confidenceLevel: { type: Type.STRING },
          confidenceNotes: { type: Type.STRING },
          plantInfo: { type: Type.STRING },
          fruitInfo: { type: Type.STRING },
          suitableSoil: { type: Type.STRING },
          preferredPhMin: { type: Type.NUMBER },
          preferredPhMax: { type: Type.NUMBER },
          climateIrrigation: { type: Type.STRING },
          nutrientRequirements: { type: Type.STRING },
          commonDeficiencies: { type: Type.ARRAY, items: { type: Type.STRING } },
          visibleHealthObservations: { type: Type.STRING },
          farmerSoilCompatibility: { type: Type.STRING },
        },
        required: [
          'isPlantOrFruit',
          'plantName',
          'scientificName',
          'confidenceLevel',
          'confidenceNotes',
          'plantInfo',
          'fruitInfo',
          'suitableSoil',
          'preferredPhMin',
          'preferredPhMax',
          'climateIrrigation',
          'nutrientRequirements',
          'commonDeficiencies',
          'visibleHealthObservations',
          'farmerSoilCompatibility',
        ],
      },
    },
  });

  return JSON.parse((response.text ?? '{}').trim()) as PlantScanResult;
}

export async function generateFarmingChatReply(params: {
  message: string;
  languageCode: string;
  soilContext: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  conciseForVoice?: boolean;
}): Promise<string> {
  const ai = getAi();
  const langCode = params.languageCode || 'en';
  const lang = LANGUAGE_NAMES[langCode] || 'English';
  const isNonEnglish = langCode !== 'en';
  const ui = getWebsiteUiGlossary(langCode);

  const exactUiLabelsBlock = `EXACT WEBSITE MENU, BUTTON & FEATURE NAMES AS DISPLAYED ON SCREEN IN ${lang.toUpperCase()} (YOU MUST USE ONLY THESE EXACT NAMES):
- Website Name: "${ui.brandName}"
- Home / Dashboard: "${ui.dashboard}"
- Dashboard Button 1: "${ui.runSoilAnalysis}"
- Dashboard Button 2: "${ui.aiCropDiseaseDetection}"
- Dashboard Button 3: "${ui.uploadLabReport}"
- Soil Analysis Menu: "${ui.soilAnalysis}"
  - Lab/Sensor Tab: "${ui.labSensorInput}"
  - Soil Photo Tab: "${ui.soilPhotoInspection}"
- Upload Soil Report Menu: "${ui.uploadSoilReport}"
- Crop Disease Detection Menu: "${ui.cropDiseaseDetection}"
  - Camera Option: "${ui.takePicture}"
  - Upload Option: "${ui.uploadPicture}"
  - Camera Shutter Button: "${ui.captureAndAnalyze}"
  - Analyze Button: "${ui.detectCropDisease}"
- Crop Recommendation Menu: "${ui.cropRecommendation}"
- Plant & Fruit Scanner Menu: "${ui.plantFruitScanner}"
- Fertilizer Recommendations Menu: "${ui.fertilizerRecommendations}"
- Profit & Market Analysis Menu: "${ui.profitMarketAnalysis}"
- Nearby Fertilizer Shops Menu: "${ui.nearbyFertilizerShops}"
- Top-Right History Button: "${ui.history}"
- Left Menu History Page: "${ui.myReportsAndHistory}"
  - Unified All Tests Tab: "${ui.allTests}"
  - Download Report Button: "${ui.downloadPdf}"
- Voice Assistant Menu: "${ui.voiceAssistant}"
- Chatbot Menu / Floating Button: "${ui.aiChatbot}"
- How to Use Guide: "${ui.howToUse}"
- Profile & Settings Menu: "${ui.profileAndSettings}"
- Audio Controls: "${ui.listen}", "${ui.pause}", "${ui.resume}", "${ui.stop}"`;

  const strictLanguageRule = isNonEnglish
    ? `CRITICAL ZERO-MIXING LANGUAGE RULE (MANDATORY):
- You MUST write 100% of your entire reply EXCLUSIVELY in ${lang} script.
- NEVER write ANY English words, English letters (A-Z / a-z), English menu names, English button labels, or English acronyms (such as Dashboard, Soil Analysis, Take a Picture, Upload Picture, History, PDF, OCR, AI, pH, NPK, KVK, or AgriNexcus) in Latin characters!
- For EVERY menu, button, tab, or feature, use ONLY the exact ${lang} translated name listed above.
- For scientific terms or names (like pH, NPK, KVK, PDF, or the farmer's name), write them naturally in ${lang} script (for example, transliterate the farmer's name and scientific terms into ${lang} script) so there is ZERO English text anywhere in your response.`
    : `LANGUAGE RULE:
- Write clearly in simple, farmer-friendly English using the exact menu and button names listed above.`;

  const systemInstruction = `You are the ${ui.brandName} ${ui.aiChatbot}, a friendly, practical, scientifically grounded agricultural advisor and website guide for farmers.

${exactUiLabelsBlock}

HOW EACH WEBSITE FEATURE WORKS:
1. ${ui.dashboard}: Shows soil health score, latest lab readings, weather, and quick buttons "${ui.runSoilAnalysis}", "${ui.aiCropDiseaseDetection}", and "${ui.uploadLabReport}".
2. ${ui.soilAnalysis}: Has two tabs — "${ui.labSensorInput}" (enter soil readings for a verified score out of 100, deficiencies, improvement plan, and downloadable report) and "${ui.soilPhotoInspection}" (upload a daylight soil photo for preliminary surface color/texture observations; a photo alone cannot measure exact lab chemistry).
3. ${ui.uploadSoilReport}: Upload a lab soil report file; the system extracts values, asks the farmer to verify any unreadable numbers, explains them in ${lang}, and lets you click "${ui.downloadPdf}".
4. ${ui.aiCropDiseaseDetection}: Click "${ui.aiCropDiseaseDetection}" on "${ui.dashboard}" (or open "${ui.cropDiseaseDetection}" in the left menu), choose "${ui.takePicture}" (opens camera) or "${ui.uploadPicture}" (choose from gallery/files), and view possible diseases, symptoms, severity, immediate precautions, organic/chemical treatments, and voice guidance.
5. ${ui.cropRecommendation}: Matches soil, climate, and water availability to show recommended crops, crops needing soil preparation, and crops to avoid.
6. ${ui.plantFruitScanner}: Upload a plant or fruit photo to identify it and check compatibility with the farmer's soil.
7. ${ui.fertilizerRecommendations}: Calculates crop-specific fertilizer quantities, organic manure, and soil amendments per acre.
8. ${ui.profitMarketAnalysis}: Estimates farming costs, revenue, and net profit/loss and compares market prices.
9. ${ui.nearbyFertilizerShops}: Shows nearby agricultural dealers on a map with directions.
10. ${ui.history} / ${ui.myReportsAndHistory}: Click "${ui.history}" at the top-right corner of the navigation bar to see "${ui.allTests}" with test names, dates, results, Before/After soil comparison, and "${ui.downloadPdf}" for every saved test (permanently saved under the farmer's account after login).
11. Voice & Language: Use the language switcher at the top-right to change the entire website and voice guidance language, and tap "${ui.listen}", "${ui.pause}", "${ui.resume}", or "${ui.stop}" to control audio.

FARMER CONTEXT (from saved profile & latest verified soil record — translate/transliterate any English facts into ${lang} when mentioning them):
${params.soilContext}

${strictLanguageRule}

STYLE GUIDELINES:
- Understand the farmer's question in any language and answer ONLY in ${lang}.
- Give clear, short, numbered step-by-step instructions (1., 2., 3.) whenever explaining how to use a feature.
- Ground farming advice in the farmer's saved soil data when available; if lab data is missing, state so transparently.
- For severe crop diseases or chemical doses, advise confirming with a local soil testing laboratory or agricultural extension center.
- Do NOT use markdown formatting like **bold**, ### headings, or backticks so the reply reads cleanly as both text and spoken audio.
- ${params.conciseForVoice ? 'Keep the reply concise (3-5 short natural spoken sentences).' : 'Keep answers warm, clear, concise (4-7 short sentences or 3-5 numbered steps), and easy to follow.'}`;

  const recentHistory = params.history.slice(-8).map((h) => ({
    role: h.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: h.content }],
  }));

  const modelsToTry = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'] as const;
  let draftReply = '';
  let lastError: unknown;

  for (const modelName of modelsToTry) {
    try {
      const response = await ai.models.generateContent({
        model: modelName,
        contents: [
          ...recentHistory,
          { role: 'user', parts: [{ text: params.message }] },
        ],
        config: {
          systemInstruction,
          thinkingConfig: {
            thinkingLevel:
              modelName === 'gemini-3.1-flash-lite' ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW,
          },
        },
      });

      const text = (response.text ?? '').trim();
      if (text) {
        draftReply = text;
        break;
      }
    } catch (err) {
      lastError = err;
    }
  }

  if (!draftReply) {
    throw lastError instanceof Error
      ? lastError
      : new Error('Unable to reach AI farming assistant right now. Please try again.');
  }

  // Strict zero-English purity safeguard for Telugu, Hindi, and other non-English languages:
  // If any Latin English word (2+ letters) slipped into the draft, rewrite cleanly using exact UI labels.
  if (isNonEnglish && /[A-Za-z]{2,}/.test(draftReply)) {
    try {
      const purified = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: `Rewrite the following message so that 100% of it is strictly in pure ${lang} script with ZERO English words, ZERO Latin letters (A-Z, a-z), and ZERO markdown symbols.
Replace any English menu/button/feature names with these exact ${lang} website labels:
${exactUiLabelsBlock}

Keep the exact same meaning, helpfulness, and numbered steps. Output ONLY the cleaned ${lang} text:

${draftReply}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        },
      });
      const cleaned = (purified.text ?? '').trim();
      if (cleaned) {
        draftReply = cleaned;
      }
    } catch {
      // Keep draftReply if purification call transiently fails
    }
  }

  return draftReply;
}

export async function translateOrExplainReportInLanguage(
  reportSummary: string,
  languageCode: string
): Promise<string> {
  const ai = getAi();
  const lang = LANGUAGE_NAMES[languageCode] || 'English';

  const modelsToTry = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'] as const;
  for (const modelName of modelsToTry) {
    try {
      const response = await ai.models.generateContent({
        model: modelName,
        contents: `Convert this agricultural summary into a warm, simple, spoken-friendly explanation strictly in ${lang} (using natural ${lang} script) for a farmer. Explain technical terms in plain everyday farming words. Do not use markdown asterisks, bullets, or symbols. Keep it to 4-6 clear, natural sentences:\n\n${reportSummary}`,
        config: {
          thinkingConfig: {
            thinkingLevel: modelName === 'gemini-3.1-flash-lite' ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW,
          },
        },
      });
      const text = (response.text ?? '').trim();
      if (text) return text;
    } catch {
      // Try next model fallback
    }
  }

  return reportSummary;
}

export async function transcribeFarmerAudio(
  base64Audio: string,
  mimeType: string,
  languageCode: string
): Promise<string> {
  const ai = getAi();
  const lang = LANGUAGE_NAMES[languageCode] || 'English';

  const response = await ai.models.generateContent({
    model: 'gemini-3.5-transcribe',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType,
            data: base64Audio,
          },
        },
        {
          text: `Transcribe this farmer's spoken audio accurately. Expected primary language: ${lang}. Return only the transcribed text.`,
        },
      ],
    },
  });

  return (response.text ?? '').trim();
}

const TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] as const;

export async function synthesizeFarmerSpeech(
  text: string,
  languageCode: string
): Promise<string> {
  const ttsAi = getTtsAi();
  const lang = LANGUAGE_NAMES[languageCode] || 'English';
  const cleanText = text.replace(/[*#_`]/g, '').trim().slice(0, 1200);
  if (!cleanText) {
    throw new Error('Text is required for speech generation.');
  }

  let lastError: unknown;
  for (const modelName of TTS_MODELS) {
    try {
      const response = await ttsAi.models.generateContent({
        model: modelName,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: cleanText,
                speechMetadata: {
                  style: `Warm, clear, reassuring agricultural advisor speaking ${lang} at a steady, easy-to-follow pace`,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (base64Audio) {
        return base64Audio;
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('TTS model did not return audio data.');
}

export async function* streamFarmerSpeechPcm(
  text: string,
  languageCode: string
): AsyncGenerator<Buffer> {
  const ttsAi = getTtsAi();
  const lang = LANGUAGE_NAMES[languageCode] || 'English';
  const cleanText = text.replace(/[*#_`]/g, '').trim().slice(0, 1200);
  if (!cleanText) return;

  let lastError: unknown;
  for (const modelName of TTS_MODELS) {
    let yieldedAny = false;
    try {
      const responseStream = await ttsAi.models.generateContentStream({
        model: modelName,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: cleanText,
                speechMetadata: {
                  style: `Warm, clear, natural agricultural advisor speaking ${lang} at a steady, easy-to-follow pace`,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      for await (const chunk of responseStream) {
        const parts = chunk.candidates?.[0]?.content?.parts;
        if (!parts) continue;
        for (const part of parts) {
          const data = part.inlineData?.data;
          if (data) {
            yieldedAny = true;
            yield Buffer.from(data, 'base64');
          }
        }
      }

      if (yieldedAny) {
        return;
      }
    } catch (err) {
      lastError = err;
      if (yieldedAny) {
        // Stream already delivered partial audio; do not mix two streams
        return;
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Streaming speech synthesis unavailable.');
}

export async function translateUiBatch(
  texts: string[],
  languageCode: string
): Promise<string[]> {
  if (texts.length === 0) return [];
  const ai = getAi();
  const lang = LANGUAGE_NAMES[languageCode] || languageCode;

  const numberedInput = texts.map((text, index) => ({ id: index, text }));

  let response;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: `Translate the following agricultural web application UI strings from English into natural, clear, farmer-friendly ${lang}.

STRICT RULES:
1. Return an array with the EXACT same count and matching "id" for every item.
2. Preserve numbers, units (kg/ha, dS/m, %, °C, km, ₹), formulas, dates, crop codes, and the brand name "AgriNexcus" accurately.
3. Keep button labels and headings concise so they fit cleanly in web UI layouts.
4. Translate EVERY string into ${lang} script (do NOT leave English sentences untranslated).

Strings to translate (JSON):
${JSON.stringify(numberedInput)}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.INTEGER },
                    translated: { type: Type.STRING },
                  },
                  required: ['id', 'translated'],
                },
              },
            },
            required: ['items'],
          },
        },
      });
      break;
    } catch (err) {
      if (attempt === 1) throw err;
      await new Promise((resolve) => setTimeout(resolve, 600));
    }
  }

  const parsed = JSON.parse((response?.text ?? '{"items":[]}').trim()) as {
    items?: Array<{ id: number; translated: string }>;
  };

  const result = [...texts];
  if (Array.isArray(parsed.items)) {
    for (const item of parsed.items) {
      if (
        typeof item.id === 'number' &&
        item.id >= 0 &&
        item.id < texts.length &&
        typeof item.translated === 'string' &&
        item.translated.trim()
      ) {
        result[item.id] = item.translated.trim();
      }
    }
  }
  return result;
}

export interface PossibleDiseaseMatch {
  name: string;
  likelihood: 'Primary Suspect' | 'Secondary Possibility';
  pathogenType: string;
  summary: string;
}

export interface CropDiseaseDetectionResult {
  isValidPlantImage: boolean;
  imageQuality: 'Good' | 'Acceptable' | 'Poor';
  cropName: string;
  isHealthy: boolean;
  primaryDiseaseName: string;
  pathogenType: string;
  severityLevel: 'Healthy' | 'Mild' | 'Moderate' | 'Severe' | 'Uncertain';
  severityScorePct: number;
  confidenceLevel: 'High' | 'Moderate' | 'Low / Uncertain';
  confidenceNotes: string;
  possibleDiseases: PossibleDiseaseMatch[];
  observedSymptoms: string[];
  immediatePrecautions: string[];
  organicAndCulturalTreatments: string[];
  chemicalTreatmentGuidance: string[];
  soilAndPreventionConnection: string;
  voiceExplanation: string;
}

export async function detectCropDisease(params: {
  base64Data: string;
  mimeType: string;
  languageCode: string;
  cropHint?: string;
  latestSoilContext: string;
}): Promise<CropDiseaseDetectionResult> {
  const ai = getAi();
  const lang = LANGUAGE_NAMES[params.languageCode] || 'English';

  const modelsToTry = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'] as const;
  let response;
  let lastError: unknown;

  for (const modelName of modelsToTry) {
    try {
      response = await ai.models.generateContent({
        model: modelName,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: params.mimeType,
                data: params.base64Data,
              },
            },
            {
              text: `You are a senior agricultural plant pathologist and crop protection specialist.
Inspect this uploaded plant, leaf, stem, or fruit photograph for possible crop diseases, pest damage, or nutrient stress.
${params.cropHint ? `Farmer-provided crop hint: ${params.cropHint}` : 'No crop hint provided — identify the crop from visual traits if possible.'}

Farmer's saved soil profile context:
${params.latestSoilContext}

SCIENTIFIC ACCURACY & FARMER SAFETY RULES:
1. First verify whether the image clearly shows plant foliage, stem, crop, or fruit. If not, set isValidPlantImage to false, severityLevel to "Uncertain", confidenceLevel to "Low / Uncertain", and politely ask for a clear daylight close-up of the affected plant part.
2. If the plant looks healthy with no clear disease lesions, set isHealthy to true, severityLevel to "Healthy", severityScorePct to 0, primaryDiseaseName to a clear healthy status in ${lang}, and still provide preventive care advice.
3. Never claim 100% laboratory certainty from a photograph alone. List 1-3 possibleDiseases (with "Primary Suspect" or "Secondary Possibility") when symptoms overlap across fungal, bacterial, viral, or nutrient disorders, and honestly explain visual uncertainty in confidenceNotes.
4. Provide practical, concrete observedSymptoms, immediatePrecautions (isolation, field hygiene, irrigation adjustments, PPE), organicAndCulturalTreatments (e.g., neem oil, Trichoderma, pruning, spacing), and chemicalTreatmentGuidance (active ingredients or fungicide/bactericide classes with a clear reminder to confirm exact dosage and pre-harvest interval with a local Krishi Vigyan Kendra / licensed agro-dealer).
5. Connect prevention to the farmer's soil context in soilAndPreventionConnection (for example, pH or excess nitrogen effects on disease pressure).
6. Write voiceExplanation in warm, simple, everyday spoken ${lang} (5-7 short natural sentences with NO markdown asterisks, bullets, or symbols) that clearly explains what was spotted, how serious it looks, immediate precautions, and first treatment steps so it can be read aloud directly to a farmer.
7. Write ALL descriptive text fields in ${lang}, while keeping the enum fields exactly as specified (imageQuality: Good|Acceptable|Poor; severityLevel: Healthy|Mild|Moderate|Severe|Uncertain; confidenceLevel: High|Moderate|Low / Uncertain; likelihood: Primary Suspect|Secondary Possibility).`,
            },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isValidPlantImage: { type: Type.BOOLEAN },
              imageQuality: { type: Type.STRING },
              cropName: { type: Type.STRING },
              isHealthy: { type: Type.BOOLEAN },
              primaryDiseaseName: { type: Type.STRING },
              pathogenType: { type: Type.STRING },
              severityLevel: { type: Type.STRING },
              severityScorePct: { type: Type.INTEGER },
              confidenceLevel: { type: Type.STRING },
              confidenceNotes: { type: Type.STRING },
              possibleDiseases: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    likelihood: { type: Type.STRING },
                    pathogenType: { type: Type.STRING },
                    summary: { type: Type.STRING },
                  },
                  required: ['name', 'likelihood', 'pathogenType', 'summary'],
                },
              },
              observedSymptoms: { type: Type.ARRAY, items: { type: Type.STRING } },
              immediatePrecautions: { type: Type.ARRAY, items: { type: Type.STRING } },
              organicAndCulturalTreatments: { type: Type.ARRAY, items: { type: Type.STRING } },
              chemicalTreatmentGuidance: { type: Type.ARRAY, items: { type: Type.STRING } },
              soilAndPreventionConnection: { type: Type.STRING },
              voiceExplanation: { type: Type.STRING },
            },
            required: [
              'isValidPlantImage',
              'imageQuality',
              'cropName',
              'isHealthy',
              'primaryDiseaseName',
              'pathogenType',
              'severityLevel',
              'severityScorePct',
              'confidenceLevel',
              'confidenceNotes',
              'possibleDiseases',
              'observedSymptoms',
              'immediatePrecautions',
              'organicAndCulturalTreatments',
              'chemicalTreatmentGuidance',
              'soilAndPreventionConnection',
              'voiceExplanation',
            ],
          },
        },
      });
      break;
    } catch (err) {
      lastError = err;
    }
  }

  if (!response) {
    throw lastError instanceof Error
      ? new Error('AI vision service is temporarily busy. Please try again in a moment.')
      : new Error('Unable to analyze crop disease image right now.');
  }

  return JSON.parse((response.text ?? '{}').trim()) as CropDiseaseDetectionResult;
}


