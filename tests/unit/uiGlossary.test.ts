import { describe, expect, it } from 'vitest';
import {
  WEBSITE_UI_GLOSSARY,
  buildStaticDictionaryFromGlossary,
  getWebsiteUiGlossary,
  type SupportedUiLang,
} from '../../shared/uiGlossary.ts';

describe('shared/uiGlossary — multilingual glossary & dictionary builder', () => {
  it('contains complete non-empty glossary keys for all 7 supported languages', () => {
    const langs: SupportedUiLang[] = ['en', 'te', 'hi', 'ta', 'kn', 'mr', 'bn'];
    const enKeys = Object.keys(WEBSITE_UI_GLOSSARY.en);

    for (const lang of langs) {
      const glossary = getWebsiteUiGlossary(lang);
      expect(Object.keys(glossary)).toEqual(enKeys);
      for (const key of enKeys) {
        expect(String(glossary[key as keyof typeof glossary]).trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('falls back to English for unsupported language codes', () => {
    expect(getWebsiteUiGlossary('fr')).toEqual(WEBSITE_UI_GLOSSARY.en);
    expect(getWebsiteUiGlossary('')).toEqual(WEBSITE_UI_GLOSSARY.en);
  });

  it('maps English UI labels to regional translations in static dictionaries', () => {
    const te = buildStaticDictionaryFromGlossary('te');
    const hi = buildStaticDictionaryFromGlossary('hi');

    expect(te['Dashboard']).toBe(WEBSITE_UI_GLOSSARY.te.dashboard);
    expect(te['Soil Analysis']).toBe(WEBSITE_UI_GLOSSARY.te.soilAnalysis);
    expect(hi['Crop Recommendation']).toBe(WEBSITE_UI_GLOSSARY.hi.cropRecommendation);
  });
});
