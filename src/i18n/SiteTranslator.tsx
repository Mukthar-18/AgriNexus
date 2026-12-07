import { useEffect, useRef, useState } from 'react';
import type { LanguageCode } from '../types';
import { STATIC_TRANSLATIONS } from './staticDictionary';

interface TextMeta {
  original: string;
  applied: string;
}

type AttrName = 'placeholder' | 'title' | 'aria-label';
const TRANSLATABLE_ATTRS: AttrName[] = ['placeholder', 'title', 'aria-label'];

const SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'TEMPLATE',
  'SVG',
  'TEXTAREA',
  'CODE',
  'PRE',
]);

// Symbols/acronyms/brand strings that should stay untouched when standing alone
const PRESERVE_EXACT = new Set([
  'AgriNexcus',
  'pH',
  'NPK',
  'EC',
  'OC',
  'N',
  'P',
  'K',
  'PDF',
  'GPS',
  'OCR',
  'CSV',
  'ICAR',
  'KVK',
  'kg/ha',
  'dS/m',
  'APMC',
  'MSP',
]);

// Persistent client-side in-memory translation cache per language
const clientCache = new Map<LanguageCode, Map<string, string>>();

function getLangCache(lang: LanguageCode): Map<string, string> {
  let map = clientCache.get(lang);
  if (!map) {
    map = new Map<string, string>();
    if (lang !== 'en') {
      const staticMap = STATIC_TRANSLATIONS[lang];
      if (staticMap) {
        for (const [k, v] of Object.entries(staticMap)) {
          map.set(k, v);
        }
      }
    }
    clientCache.set(lang, map);
  }
  return map;
}

// Track original English baselines without leaking detached DOM nodes
const textMetaMap = new WeakMap<Text, TextMeta>();
const attrMetaMap = new WeakMap<Element, Partial<Record<AttrName, TextMeta>>>();
const trackedTexts = new Set<Text>();
const trackedAttrElements = new Set<Element>();

function shouldSkipElement(el: Element | null): boolean {
  let curr: Element | null = el;
  while (curr) {
    if (SKIP_TAGS.has(curr.tagName)) return true;
    if (
      curr.classList?.contains('notranslate') ||
      curr.classList?.contains('gm-style') ||
      curr.getAttribute('translate') === 'no' ||
      curr.getAttribute('data-notranslate') === 'true'
    ) {
      return true;
    }
    curr = curr.parentElement;
  }
  return false;
}

function isTranslatableText(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 780) return false;
  if (PRESERVE_EXACT.has(trimmed)) return false;
  // Skip handles, URLs, emails, pure numbers/units
  if (/^@[a-zA-Z0-9_.-]+$/.test(trimmed)) return false;
  if (/^https?:\/\//i.test(trimmed)) return false;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return false;
  // Skip text already written in Indic scripts (e.g. native AI replies containing "pH" or "NPK")
  const indicMatches = trimmed.match(/[\u0900-\u0D7F]/g);
  const latinMatches = trimmed.match(/[A-Za-z]/g);
  if (!latinMatches || latinMatches.length < 2) return false;
  if (indicMatches && indicMatches.length >= 3 && indicMatches.length >= latinMatches.length) {
    return false;
  }
  return true;
}

function preserveWhitespace(original: string, translatedCore: string): string {
  const leading = original.match(/^\s*/)?.[0] ?? '';
  const trailing = original.match(/\s*$/)?.[0] ?? '';
  return `${leading}${translatedCore}${trailing}`;
}

function getOriginalForText(node: Text): string {
  const currentVal = node.nodeValue ?? '';
  const meta = textMetaMap.get(node);
  if (!meta) {
    textMetaMap.set(node, { original: currentVal, applied: currentVal });
    trackedTexts.add(node);
    return currentVal;
  }
  // If React updated the text node independently, treat the new string as the fresh original
  if (currentVal !== meta.applied) {
    meta.original = currentVal;
    meta.applied = currentVal;
  }
  return meta.original;
}

function getOriginalForAttr(el: Element, attr: AttrName): string | null {
  const currentVal = el.getAttribute(attr);
  if (currentVal === null) return null;
  let record = attrMetaMap.get(el);
  if (!record) {
    record = {};
    attrMetaMap.set(el, record);
    trackedAttrElements.add(el);
  }
  const meta = record[attr];
  if (!meta) {
    record[attr] = { original: currentVal, applied: currentVal };
    return currentVal;
  }
  if (currentVal !== meta.applied) {
    meta.original = currentVal;
    meta.applied = currentVal;
  }
  return meta.original;
}

function pruneDetachedNodes() {
  for (const node of trackedTexts) {
    if (!node.isConnected) trackedTexts.delete(node);
  }
  for (const el of trackedAttrElements) {
    if (!el.isConnected) trackedAttrElements.delete(el);
  }
}

export function useSiteTranslator(language: LanguageCode): { isTranslating: boolean } {
  const [isTranslating, setIsTranslating] = useState(false);
  const activeLangRef = useRef<LanguageCode>(language);
  const applyingRef = useRef<boolean>(false);
  const inFlightKeysRef = useRef<Set<string>>(new Set());
  const pendingCountRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);

  activeLangRef.current = language;

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    const root = document.getElementById('root') || document.body;
    if (!root) return;

    const restoreAllToEnglish = () => {
      applyingRef.current = true;
      try {
        pruneDetachedNodes();
        for (const node of trackedTexts) {
          const meta = textMetaMap.get(node);
          if (meta && node.nodeValue !== meta.original) {
            node.nodeValue = meta.original;
            meta.applied = meta.original;
          }
        }
        for (const el of trackedAttrElements) {
          const record = attrMetaMap.get(el);
          if (!record) continue;
          for (const attr of TRANSLATABLE_ATTRS) {
            const meta = record[attr];
            if (meta && el.getAttribute(attr) !== meta.original) {
              el.setAttribute(attr, meta.original);
              meta.applied = meta.original;
            }
          }
        }
      } finally {
        applyingRef.current = false;
      }
    };

    const applyCachedAndCollectMissing = (lang: LanguageCode): string[] => {
      const cache = getLangCache(lang);
      const missingSet = new Set<string>();

      applyingRef.current = true;
      try {
        // 1. Walk all text nodes under #root
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let currentNode = walker.nextNode();
        while (currentNode) {
          const textNode = currentNode as Text;
          const parent = textNode.parentElement;
          if (parent && !shouldSkipElement(parent)) {
            const orig = getOriginalForText(textNode);
            if (isTranslatableText(orig)) {
              const core = orig.trim();
              const cached = cache.get(core);
              if (cached) {
                const nextVal = preserveWhitespace(orig, cached);
                const meta = textMetaMap.get(textNode)!;
                if (textNode.nodeValue !== nextVal) {
                  textNode.nodeValue = nextVal;
                }
                meta.applied = nextVal;
              } else {
                // Ensure baseline English while fetching if switching between two non-English languages
                const meta = textMetaMap.get(textNode)!;
                if (textNode.nodeValue !== meta.original) {
                  textNode.nodeValue = meta.original;
                  meta.applied = meta.original;
                }
                if (!inFlightKeysRef.current.has(`${lang}::${core}`)) {
                  missingSet.add(core);
                }
              }
            }
          }
          currentNode = walker.nextNode();
        }

        // 2. Walk translatable attributes (placeholder, title, aria-label)
        const attrSelector = '[placeholder],[title],[aria-label]';
        const elements = root.querySelectorAll(attrSelector);
        elements.forEach((el) => {
          if (shouldSkipElement(el)) return;
          for (const attr of TRANSLATABLE_ATTRS) {
            const orig = getOriginalForAttr(el, attr);
            if (!orig || !isTranslatableText(orig)) continue;
            const core = orig.trim();
            const cached = cache.get(core);
            const record = attrMetaMap.get(el)!;
            const meta = record[attr]!;
            if (cached) {
              const nextVal = preserveWhitespace(orig, cached);
              if (el.getAttribute(attr) !== nextVal) {
                el.setAttribute(attr, nextVal);
              }
              meta.applied = nextVal;
            } else {
              if (el.getAttribute(attr) !== meta.original) {
                el.setAttribute(attr, meta.original);
                meta.applied = meta.original;
              }
              if (!inFlightKeysRef.current.has(`${lang}::${core}`)) {
                missingSet.add(core);
              }
            }
          }
        });
      } finally {
        applyingRef.current = false;
      }

      return Array.from(missingSet);
    };

    const translatePageNow = async () => {
      const targetLang = activeLangRef.current;
      if (targetLang === 'en') {
        restoreAllToEnglish();
        setIsTranslating(false);
        return;
      }

      const missing = applyCachedAndCollectMissing(targetLang);
      if (missing.length === 0) return;

      // Chunk missing texts into smaller parallel batches of 35 for minimal first-paint translation delay
      const batches: string[][] = [];
      for (let i = 0; i < missing.length; i += 35) {
        batches.push(missing.slice(i, i + 35));
      }

      const keysToMark = missing.map((t) => `${targetLang}::${t}`);
      keysToMark.forEach((k) => inFlightKeysRef.current.add(k));

      pendingCountRef.current += 1;
      setIsTranslating(true);

      try {
        const cache = getLangCache(targetLang);
        await Promise.all(
          batches.map(async (batch) => {
            const resp = await fetch('/api/translate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ targetLang, texts: batch }),
            });
            if (!resp.ok) return;
            const data = (await resp.json()) as { translations?: Record<string, string> };
            if (data.translations) {
              for (const [orig, tr] of Object.entries(data.translations)) {
                if (tr) cache.set(orig, tr);
              }
              // Paint each batch immediately as soon as it resolves!
              if (activeLangRef.current === targetLang) {
                applyCachedAndCollectMissing(targetLang);
              }
            }
          })
        );
      } catch {
        // Silently keep English fallback for uncached strings if offline
      } finally {
        keysToMark.forEach((k) => inFlightKeysRef.current.delete(k));
        pendingCountRef.current = Math.max(0, pendingCountRef.current - 1);
        if (pendingCountRef.current === 0) {
          setIsTranslating(false);
        }
      }
    };

    const scheduleScan = () => {
      if (activeLangRef.current === 'en') return;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        void translatePageNow();
      }, 25);
    };

    // Run immediately on language mount / change
    void translatePageNow();

    // Observe dynamic React route switches, modals, forms, and API results
    const observer = new MutationObserver((mutations) => {
      if (applyingRef.current || activeLangRef.current === 'en') return;
      let relevant = false;
      for (const m of mutations) {
        if (m.type === 'childList' && m.addedNodes.length > 0) {
          relevant = true;
          break;
        }
        if (m.type === 'characterData') {
          const textNode = m.target as Text;
          const meta = textMetaMap.get(textNode);
          if (!meta || textNode.nodeValue !== meta.applied) {
            relevant = true;
            break;
          }
        }
        if (m.type === 'attributes' && m.target instanceof Element && m.attributeName) {
          const attr = m.attributeName as AttrName;
          const record = attrMetaMap.get(m.target);
          const meta = record?.[attr];
          if (!meta || m.target.getAttribute(attr) !== meta.applied) {
            relevant = true;
            break;
          }
        }
      }
      if (relevant) {
        scheduleScan();
      }
    });

    observer.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: TRANSLATABLE_ATTRS,
    });

    return () => {
      observer.disconnect();
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [language]);

  return { isTranslating };
}
