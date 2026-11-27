import type { SeriesName } from '../types/inventory';
import { normalizeTurkish } from '../utils/colors';

export const ACTIVE_SERIES: SeriesName[] = ['S Serisi', 'A Serisi', 'Z Serisi'];

export const CATALOG_SERIES: SeriesName[] = [
  'S Serisi',
  'A Serisi',
  'Z Serisi',
  'Note Serisi',
  'M Serisi',
  'Diğer',
];

export const SAMSUNG_MODEL_CATALOG: Record<SeriesName, string[]> = {
  'S Serisi': [
    'Galaxy S26 Ultra',
    'Galaxy S26+',
    'Galaxy S26',
    'Galaxy S26 FE',
  ],
  'A Serisi': [
    'Galaxy A57 5G',
    'Galaxy A37 5G',
    'Galaxy A27 5G',
    'Galaxy A18 LTE',
    'Galaxy A17',
    'Galaxy A08 LTE',
  ],
  'Z Serisi': [
    'Galaxy Z Fold8 Ultra',
    'Galaxy Z Fold8',
    'Galaxy Z Flip8',
  ],
  'Note Serisi': [],
  'M Serisi': [],
  Diğer: [],
};

export interface CatalogModelEntry {
  model: string;
  series: SeriesName;
}

export const ALL_CATALOG_MODELS: CatalogModelEntry[] = CATALOG_SERIES.flatMap((series) =>
  SAMSUNG_MODEL_CATALOG[series].map((model) => ({ model, series }))
);

export const ACTIVE_13_MODELS: readonly string[] = ALL_CATALOG_MODELS.map((entry) => entry.model);

const CATALOG_RANK_MAP = new Map<string, number>(
  ALL_CATALOG_MODELS.map((entry, idx) => [normalizeTurkish(entry.model), idx])
);

export function getCatalogModelRank(model: string): number {
  const rank = CATALOG_RANK_MAP.get(normalizeTurkish(model));
  return rank === undefined ? Number.MAX_SAFE_INTEGER : rank;
}

const CATALOG_CANONICAL_MAP = new Map<string, string>(
  ALL_CATALOG_MODELS.map((entry) => [normalizeTurkish(entry.model), entry.model])
);

const CATALOG_ALIAS_MAP = new Map<string, string>([
  [normalizeTurkish('Galaxy A16 4G'), 'Galaxy A16 (4G)'],
  [normalizeTurkish('Galaxy A57'), 'Galaxy A57 5G'],
  [normalizeTurkish('Galaxy A37'), 'Galaxy A37 5G'],
  [normalizeTurkish('Galaxy A27'), 'Galaxy A27 5G'],
  [normalizeTurkish('Galaxy A18'), 'Galaxy A18 LTE'],
  [normalizeTurkish('Galaxy A08'), 'Galaxy A08 LTE'],
]);

const UPPERCASE_MODEL_TOKENS = new Set(['FE', 'LTE', '4G', '5G']);

function normalizeModelTokenText(raw: string): string {
  let text = raw
    .replace(/^samsung\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!text) {
    return '';
  }

  text = text
    .replace(/\b([samSAM])\s+(\d+)/g, (_, letter: string, num: string) => `${letter.toUpperCase()}${num}`)
    .replace(/\s*\+\s*/g, '+')
    .replace(/\bplus\b/gi, '+')
    .replace(/\s*\+/g, '+')
    .replace(/\bfe\b/gi, 'FE')
    .replace(/\bultra\b/gi, 'Ultra')
    .replace(/\bnote\b/gi, 'Note')
    .replace(/\bedge\b/gi, 'Edge')
    .replace(/\blte\b/gi, 'LTE')
    .replace(/\b4g\b/gi, '4G')
    .replace(/\b5g\b/gi, '5G')
    .replace(/\bz[\s-]*fold\s*(\d+)/gi, (_, n: string) => `Z Fold${n}`)
    .replace(/\bz[\s-]*flip\s*(\d+)/gi, (_, n: string) => `Z Flip${n}`)
    .replace(/^galaxy\s+/i, 'Galaxy ')
    .replace(/\s+/g, ' ')
    .trim();

  return text;
}

function formatCustomModelCasing(text: string): string {
  return text
    .split(' ')
    .map((word) => {
      if (!word) {
        return word;
      }
      const upper = word.toUpperCase();
      if (UPPERCASE_MODEL_TOKENS.has(upper)) {
        return upper;
      }
      if (/^[samSAM]\d+\+?$/.test(word)) {
        return word.charAt(0).toUpperCase() + word.slice(1);
      }
      if (/^(?:Fold|Flip)\d+$/i.test(word)) {
        return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

function lookupCatalogModel(candidate: string): string | undefined {
  const norm = normalizeTurkish(candidate);
  return CATALOG_CANONICAL_MAP.get(norm) ?? CATALOG_ALIAS_MAP.get(norm);
}

/**
 * Model adını katalogdaki resmi biçimine (veya tutarlı tekil biçime) dönüştürür.
 * "4G", "5G", "LTE" gibi ağ ayrımlarını korurken "Samsung " ön eki ve büyük/küçük harf
 * farklılıklarından kaynaklı mükerrer model oluşumunu engeller.
 */
export function canonicalizeModelName(rawModel: string): string {
  const normalized = normalizeModelTokenText(rawModel);
  if (!normalized) {
    return '';
  }

  const exact = lookupCatalogModel(normalized);
  if (exact) {
    return exact;
  }

  // Başında "Galaxy" eksikse ama "Galaxy <model>" katalogda varsa eşle
  if (!/^galaxy\s+/i.test(normalized)) {
    const withGalaxy = lookupCatalogModel(`Galaxy ${normalized}`);
    if (withGalaxy) {
      return withGalaxy;
    }
    // Katalogda olmayan Samsung serisi kısa adlarında da (ör. "S27 Ultra", "A99 5G") tutarlı ön ek kullan
    if (/^(?:[SAM]\d+|Z\s*(?:Fold|Flip)\d+|Note\s*\d+)/i.test(normalized)) {
      return formatCustomModelCasing(`Galaxy ${normalized}`);
    }
  }

  return formatCustomModelCasing(normalized);
}

/**
 * Aynı modelin farklı yazımlarını tek anahtarda toplar (ör. "Samsung Galaxy S26 Ultra" == "galaxy s26 ultra").
 * 4G ve 5G modelleri ayrı anahtar üretir.
 */
export function getModelDedupeKey(rawModel: string): string {
  const canonical = canonicalizeModelName(rawModel) || rawModel.trim();
  return normalizeTurkish(canonical);
}

const ACTIVE_13_KEY_SET = new Set<string>(
  ACTIVE_13_MODELS.map((model) => getModelDedupeKey(model))
);

/**
 * Modelin aktif 13 satış modelinden biri olup olmadığını kontrol eder.
 */
export function isActiveCatalogModel(rawModel: string): boolean {
  return ACTIVE_13_KEY_SET.has(getModelDedupeKey(rawModel));
}

/**
 * Depolama kapasitesini standart `"128 GB"` / `"1 TB"` formatına dönüştürür.
 */
export function canonicalizeStorage(rawStorage: string): string {
  const collapsed = rawStorage.trim().replace(/\s+/g, ' ');
  const match = collapsed.match(/^(\d+)\s*(tb|gb)$/i);
  if (!match) {
    return collapsed;
  }
  return `${match[1]} ${match[2].toUpperCase()}`;
}

/**
 * Bir varyant için büyük/küçük harf ve Türkçe karakter duyarsız tekil anahtar üretir.
 */
export function buildVariantKey(model: string, storage: string, colorName: string): string {
  return `${getModelDedupeKey(model)}::${normalizeTurkish(canonicalizeStorage(storage))}::${normalizeTurkish(colorName)}`;
}
