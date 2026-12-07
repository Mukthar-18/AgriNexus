import type { LanguageCode } from '../types';

export interface CropRecChartLabels {
  costLabel: string;
  revenueLabel: string;
  profitLossLabel: string;
  pricePerQuintalLabel: string;
  minPriceLabel: string;
  maxPriceLabel: string;
  modalPriceLabel: string;
  profitBadge: string;
  lossBadge: string;
  qtlUnit: string;
  acreUnit: string;
  perAcreSuffix: string;
  monthsShort: string[]; // 12 items Jan..Dec
  cropNames: Record<string, string>;
}

const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const CROP_NAMES_TE: Record<string, string> = {
  'Paddy (Rice)': 'వరి (బియ్యం)',
  'Wheat': 'గోధుమ',
  'Cotton': 'పత్తి',
  'Maize (Corn)': 'మొక్కజొన్న',
  'Groundnut (Peanut)': 'వేరుశెనగ',
  'Tomato': 'టమోటా',
  'Chili (Red / Green)': 'మిరప',
  'Soybean': 'సోయాబీన్',
  'Chickpea (Bengal Gram)': 'శనగలు',
  'Pigeonpea (Red Gram / Tur)': 'కందులు',
  'Sugarcane': 'చెరకు',
  'Onion': 'ఉల్లిపాయ',
  'Turmeric': 'పసుపు',
  'Pearl Millet (Bajra)': 'సజ్జలు',
  'Potato': 'బంగాళాదుంప',
  'Banana': 'అరటి',
  'Sunflower': 'పొద్దుతిరుగుడు',
  'Mango (Orchard)': 'మామిడి',
};

const CROP_NAMES_HI: Record<string, string> = {
  'Paddy (Rice)': 'धान (चावल)',
  'Wheat': 'गेहूं',
  'Cotton': 'कपास',
  'Maize (Corn)': 'मक्का',
  'Groundnut (Peanut)': 'मूंगफली',
  'Tomato': 'टमाटर',
  'Chili (Red / Green)': 'मिर्च',
  'Soybean': 'सोयाबीन',
  'Chickpea (Bengal Gram)': 'चना',
  'Pigeonpea (Red Gram / Tur)': 'अरहर (तूर)',
  'Sugarcane': 'गन्ना',
  'Onion': 'प्याज',
  'Turmeric': 'हल्दी',
  'Pearl Millet (Bajra)': 'बाजरा',
  'Potato': 'आलू',
  'Banana': 'केला',
  'Sunflower': 'सूरजमुखी',
  'Mango (Orchard)': 'आम',
};

const CROP_NAMES_TA: Record<string, string> = {
  'Paddy (Rice)': 'நெல்',
  'Wheat': 'கோதுமை',
  'Cotton': 'பருத்தி',
  'Maize (Corn)': 'மக்காச்சோளம்',
  'Groundnut (Peanut)': 'நிலக்கடலை',
  'Tomato': 'தக்காளி',
  'Chili (Red / Green)': 'மிளகாய்',
  'Soybean': 'சோயாபீன்ஸ்',
  'Chickpea (Bengal Gram)': 'கொண்டைக்கடலை',
  'Pigeonpea (Red Gram / Tur)': 'துவரை',
  'Sugarcane': 'கரும்பு',
  'Onion': 'வெங்காயம்',
  'Turmeric': 'மஞ்சள்',
  'Pearl Millet (Bajra)': 'கம்பு',
  'Potato': 'உருளைக்கிழங்கு',
  'Banana': 'வாழை',
  'Sunflower': 'சூரியகாந்தி',
  'Mango (Orchard)': 'மாம்பழம்',
};

const CROP_NAMES_KN: Record<string, string> = {
  'Paddy (Rice)': 'ಭತ್ತ',
  'Wheat': 'ಗೋಧಿ',
  'Cotton': 'ಹತ್ತಿ',
  'Maize (Corn)': 'ಮೆಕ್ಕೆಜೋಳ',
  'Groundnut (Peanut)': 'ಶೇಂಗಾ',
  'Tomato': 'ಟೊಮ್ಯಾಟೊ',
  'Chili (Red / Green)': 'ಮೆಣಸಿನಕಾಯಿ',
  'Soybean': 'ಸೋಯಾಬೀನ್',
  'Chickpea (Bengal Gram)': 'ಕಡಲೆ',
  'Pigeonpea (Red Gram / Tur)': 'ತೊಗರಿ',
  'Sugarcane': 'ಕಬ್ಬು',
  'Onion': 'ಈರುಳ್ಳಿ',
  'Turmeric': 'ಅರಿಶಿನ',
  'Pearl Millet (Bajra)': 'ಸಜ್ಜೆ',
  'Potato': 'ಆಲೂಗಡ್ಡೆ',
  'Banana': 'ಬಾಳೆ',
  'Sunflower': 'ಸೂರ್ಯಕಾಂತಿ',
  'Mango (Orchard)': 'ಮಾವು',
};

const CROP_NAMES_MR: Record<string, string> = {
  'Paddy (Rice)': 'भात (तांदूळ)',
  'Wheat': 'गहू',
  'Cotton': 'कापूस',
  'Maize (Corn)': 'मका',
  'Groundnut (Peanut)': 'भुईमूग',
  'Tomato': 'टोमॅटो',
  'Chili (Red / Green)': 'मिरची',
  'Soybean': 'सोयाबीन',
  'Chickpea (Bengal Gram)': 'हरभरा',
  'Pigeonpea (Red Gram / Tur)': 'तूर',
  'Sugarcane': 'ऊस',
  'Onion': 'कांदा',
  'Turmeric': 'हळद',
  'Pearl Millet (Bajra)': 'बाजरी',
  'Potato': 'बटाटा',
  'Banana': 'केळी',
  'Sunflower': 'सूर्यफूल',
  'Mango (Orchard)': 'आंबा',
};

const CROP_NAMES_BN: Record<string, string> = {
  'Paddy (Rice)': 'ধান',
  'Wheat': 'গম',
  'Cotton': 'তুলা',
  'Maize (Corn)': 'ভুট্টা',
  'Groundnut (Peanut)': 'চিনাবাদাম',
  'Tomato': 'টমেটো',
  'Chili (Red / Green)': 'মরিচ',
  'Soybean': 'সয়াবিন',
  'Chickpea (Bengal Gram)': 'ছোলা',
  'Pigeonpea (Red Gram / Tur)': 'অড়হর',
  'Sugarcane': 'আখ',
  'Onion': 'পেঁয়াজ',
  'Turmeric': 'হলুদ',
  'Pearl Millet (Bajra)': 'বাজরা',
  'Potato': 'আলু',
  'Banana': 'কলা',
  'Sunflower': 'সূর্যমুখী',
  'Mango (Orchard)': 'আম',
};

const LABELS_BY_LANG: Record<LanguageCode, CropRecChartLabels> = {
  en: {
    costLabel: 'Cultivation Cost (₹)',
    revenueLabel: 'Expected Revenue (₹)',
    profitLossLabel: 'Est. Profit / Loss (₹)',
    pricePerQuintalLabel: 'Market Price (₹/qtl)',
    minPriceLabel: 'Mandi Low',
    maxPriceLabel: 'Mandi High',
    modalPriceLabel: 'Modal Price',
    profitBadge: 'Est. Profit',
    lossBadge: 'Est. Loss',
    qtlUnit: 'qtl',
    acreUnit: 'acre',
    perAcreSuffix: '/acre',
    monthsShort: EN_MONTHS,
    cropNames: {},
  },
  te: {
    costLabel: 'సాగు ఖర్చు (₹)',
    revenueLabel: 'అంచనా ఆదాయం (₹)',
    profitLossLabel: 'అంచనా లాభం / నష్టం (₹)',
    pricePerQuintalLabel: 'మార్కెట్ ధర (₹/క్వింటాల్)',
    minPriceLabel: 'కనిష్ట ధర',
    maxPriceLabel: 'గరిష్ట ధర',
    modalPriceLabel: 'సగటు మార్కెట్ ధర',
    profitBadge: 'అంచనా లాభం',
    lossBadge: 'అంచనా నష్టం',
    qtlUnit: 'క్వింటాళ్లు',
    acreUnit: 'ఎకరం',
    perAcreSuffix: '/ఎకరం',
    monthsShort: ['జన', 'ఫిబ్ర', 'మార్చి', 'ఏప్రి', 'మే', 'జూన్', 'జూలై', 'ఆగ', 'సెప్టె', 'అక్టో', 'నవం', 'డిసెం'],
    cropNames: CROP_NAMES_TE,
  },
  hi: {
    costLabel: 'खेती की लागत (₹)',
    revenueLabel: 'अनुमानित आय (₹)',
    profitLossLabel: 'अनुमानित लाभ / हानि (₹)',
    pricePerQuintalLabel: 'बाजार भाव (₹/क्विंटल)',
    minPriceLabel: 'न्यूनतम भाव',
    maxPriceLabel: 'अधिकतम भाव',
    modalPriceLabel: 'मॉडल भाव',
    profitBadge: 'अनुमानित लाभ',
    lossBadge: 'अनुमानित हानि',
    qtlUnit: 'क्विंटल',
    acreUnit: 'एकड़',
    perAcreSuffix: '/एकड़',
    monthsShort: ['जन', 'फर', 'मार्च', 'अप्रै', 'मई', 'जून', 'जुल', 'अग', 'सित', 'अक्टू', 'नव', 'दिस'],
    cropNames: CROP_NAMES_HI,
  },
  ta: {
    costLabel: 'சாகுபடி செலவு (₹)',
    revenueLabel: 'எதிர்பார்க்கப்படும் வருவாய் (₹)',
    profitLossLabel: 'மதிப்பிடப்பட்ட லாபம் / நஷ்டம் (₹)',
    pricePerQuintalLabel: 'சந்தை விலை (₹/குவிண்டால்)',
    minPriceLabel: 'குறைந்த விலை',
    maxPriceLabel: 'அதிக விலை',
    modalPriceLabel: 'சராசரி விலை',
    profitBadge: 'லாபம்',
    lossBadge: 'நஷ்டம்',
    qtlUnit: 'குவிண்டால்',
    acreUnit: 'ஏக்கர்',
    perAcreSuffix: '/ஏக்கர்',
    monthsShort: EN_MONTHS,
    cropNames: CROP_NAMES_TA,
  },
  kn: {
    costLabel: 'ಬೇಸಾಯ ವೆಚ್ಚ (₹)',
    revenueLabel: 'ನಿರೀಕ್ಷಿತ ಆದಾಯ (₹)',
    profitLossLabel: 'ಅಂದಾಜು ಲಾಭ / ನಷ್ಟ (₹)',
    pricePerQuintalLabel: 'ಮಾರುಕಟ್ಟೆ ಬೆಲೆ (₹/ಕ್ವಿಂಟಲ್)',
    minPriceLabel: 'ಕನಿಷ್ಠ ಬೆಲೆ',
    maxPriceLabel: 'ಗರಿಷ್ಠ ಬೆಲೆ',
    modalPriceLabel: 'ಸರಾಸರಿ ಬೆಲೆ',
    profitBadge: 'ಲಾಭ',
    lossBadge: 'ನಷ್ಟ',
    qtlUnit: 'ಕ್ವಿಂಟಲ್',
    acreUnit: 'ಎಕರೆ',
    perAcreSuffix: '/ಎಕರೆ',
    monthsShort: EN_MONTHS,
    cropNames: CROP_NAMES_KN,
  },
  mr: {
    costLabel: 'लागवड खर्च (₹)',
    revenueLabel: 'अपेक्षित उत्पन्न (₹)',
    profitLossLabel: 'अंदाजे नफा / तोटा (₹)',
    pricePerQuintalLabel: 'बाजारभाव (₹/क्विंटल)',
    minPriceLabel: 'किमान दर',
    maxPriceLabel: 'कमाल दर',
    modalPriceLabel: 'सरासरी दर',
    profitBadge: 'नफा',
    lossBadge: 'तोटा',
    qtlUnit: 'क्विंटल',
    acreUnit: 'एकर',
    perAcreSuffix: '/एकर',
    monthsShort: EN_MONTHS,
    cropNames: CROP_NAMES_MR,
  },
  bn: {
    costLabel: 'চাষের খরচ (₹)',
    revenueLabel: 'প্রত্যাশিত আয় (₹)',
    profitLossLabel: 'আনুমানিক লাভ / ক্ষতি (₹)',
    pricePerQuintalLabel: 'বাজার দর (₹/কুইন্টাল)',
    minPriceLabel: 'সর্বনিম্ন দর',
    maxPriceLabel: 'সর্বোচ্চ দর',
    modalPriceLabel: 'গড় দর',
    profitBadge: 'লাভ',
    lossBadge: 'ক্ষতি',
    qtlUnit: 'কুইন্টাল',
    acreUnit: 'একর',
    perAcreSuffix: '/একর',
    monthsShort: EN_MONTHS,
    cropNames: CROP_NAMES_BN,
  },
};

export function getCropRecChartLabels(language: LanguageCode): CropRecChartLabels {
  return LABELS_BY_LANG[language] || LABELS_BY_LANG.en;
}

export function getLocalizedCropName(cropName: string, language: LanguageCode): string {
  const labels = getCropRecChartLabels(language);
  return labels.cropNames[cropName] || cropName;
}

export function getShortLocalizedCropName(cropName: string, language: LanguageCode): string {
  const localized = getLocalizedCropName(cropName, language);
  // Strip parenthetical for compact chart X-axis labels
  const stripped = localized.replace(/\s*\([^)]*\)/g, '').trim();
  return stripped.length > 14 ? `${stripped.slice(0, 13)}…` : stripped;
}

export function formatLocalizedMonth(monthIndex: number, year: number, language: LanguageCode): string {
  const labels = getCropRecChartLabels(language);
  const m = labels.monthsShort[monthIndex] || EN_MONTHS[monthIndex] || '';
  return `${m} ${String(year).slice(-2)}`;
}
