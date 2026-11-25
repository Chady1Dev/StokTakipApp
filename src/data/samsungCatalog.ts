import type { SeriesName } from '../types/inventory';
import { normalizeTurkish } from '../utils/colors';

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
    'Galaxy S25 Ultra',
    'Galaxy S25+',
    'Galaxy S25 Edge',
    'Galaxy S25',
    'Galaxy S25 FE',
    'Galaxy S24 Ultra',
    'Galaxy S24+',
    'Galaxy S24',
    'Galaxy S24 FE',
    'Galaxy S23 Ultra',
    'Galaxy S23+',
    'Galaxy S23 FE',
    'Galaxy S22 Ultra',
    'Galaxy S21 FE',
    'Galaxy S20+',
    'Galaxy S10+',
  ],
  'A Serisi': [
    'Galaxy A73',
    'Galaxy A72',
    'Galaxy A57 5G',
    'Galaxy A56 5G',
    'Galaxy A55',
    'Galaxy A54',
    'Galaxy A52',
    'Galaxy A37 5G',
    'Galaxy A36 5G',
    'Galaxy A35',
    'Galaxy A32',
    'Galaxy A27 5G',
    'Galaxy A26 5G',
    'Galaxy A25 5G',
    'Galaxy A18 LTE',
    'Galaxy A17 5G',
    'Galaxy A17 4G',
    'Galaxy A16 5G',
    'Galaxy A16 (4G)',
    'Galaxy A08 LTE',
    'Galaxy A07 5G',
    'Galaxy A06',
  ],
  'Z Serisi': [
    'Galaxy Z Fold8 Ultra',
    'Galaxy Z Fold8',
    'Galaxy Z Fold7',
    'Galaxy Z Fold6',
    'Galaxy Z Fold5',
    'Galaxy Z Fold4',
    'Galaxy Z Flip8',
    'Galaxy Z Flip7',
    'Galaxy Z Flip7 FE',
    'Galaxy Z Flip6',
    'Galaxy Z Flip5',
    'Galaxy Z Flip4',
  ],
  'Note Serisi': [
    'Galaxy Note 20 Ultra',
    'Galaxy Note 20',
    'Galaxy Note 10+',
    'Galaxy Note 10 Lite',
  ],
  'M Serisi': [
    'Galaxy M52 5G',
    'Galaxy M34 5G',
    'Galaxy M15 5G',
    'Galaxy M14 5G',
  ],
  Diğer: [],
};

export interface CatalogModelEntry {
  model: string;
  series: SeriesName;
}

export const ALL_CATALOG_MODELS: CatalogModelEntry[] = CATALOG_SERIES.flatMap((series) =>
  SAMSUNG_MODEL_CATALOG[series].map((model) => ({ model, series }))
);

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

/**
 * Model adını katalogdaki resmi biçimine (veya temizlenmiş baş harfi büyük biçime) dönüştürür.
 */
export function canonicalizeModelName(rawModel: string): string {
  const collapsed = rawModel.trim().replace(/\s+/g, ' ');
  if (!collapsed) {
    return '';
  }
  const exact = CATALOG_CANONICAL_MAP.get(normalizeTurkish(collapsed));
  if (exact) {
    return exact;
  }
  // Başında "Galaxy" eksikse ama "Galaxy <model>" katalogda varsa eşle
  if (!/^galaxy\s+/i.test(collapsed)) {
    const withGalaxy = CATALOG_CANONICAL_MAP.get(normalizeTurkish(`Galaxy ${collapsed}`));
    if (withGalaxy) {
      return withGalaxy;
    }
  }
  return collapsed;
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
  return `${normalizeTurkish(canonicalizeModelName(model))}::${normalizeTurkish(canonicalizeStorage(storage))}::${normalizeTurkish(colorName)}`;
}
