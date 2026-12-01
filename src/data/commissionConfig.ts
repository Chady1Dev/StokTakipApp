import { getModelDedupeKey } from './samsungCatalog';

export type ActiveCommissionCategory = 'FLAGSHIP' | 'MASS';

export type ActiveCommissionSegment =
  | 'Foldable'
  | 'Flagship High'
  | 'Flagship Low'
  | 'Mass High'
  | 'Mass Low';

export type CommissionTierKey = '80' | '90' | '100';

export const COMMISSION_TIER_KEYS: readonly CommissionTierKey[] = ['80', '90', '100'] as const;

export type CommissionRatesBySegment = Record<
  ActiveCommissionSegment,
  Record<CommissionTierKey, number>
>;

export const DEFAULT_FLAGSHIP_TARGET = 162;
export const DEFAULT_MASS_TARGET = 200;

export interface CommissionSegmentConfig {
  category: ActiveCommissionCategory;
  segment: ActiveCommissionSegment;
  models: readonly string[];
  ratesByTier: Record<CommissionTierKey, number>;
}

export const ACTIVE_COMMISSION_SEGMENTS: readonly CommissionSegmentConfig[] = [
  {
    category: 'FLAGSHIP',
    segment: 'Foldable',
    models: ['Galaxy Z Fold8 Ultra', 'Galaxy Z Fold8', 'Galaxy Z Flip8'],
    ratesByTier: { '80': 250, '90': 350, '100': 500 },
  },
  {
    category: 'FLAGSHIP',
    segment: 'Flagship High',
    models: ['Galaxy S26 Ultra', 'Galaxy S26+', 'Galaxy S26'],
    ratesByTier: { '80': 175, '90': 225, '100': 350 },
  },
  {
    category: 'FLAGSHIP',
    segment: 'Flagship Low',
    models: ['Galaxy S26 FE'],
    ratesByTier: { '80': 100, '90': 140, '100': 200 },
  },
  {
    category: 'MASS',
    segment: 'Mass High',
    models: ['Galaxy A57 5G'],
    ratesByTier: { '80': 30, '90': 40, '100': 60 },
  },
  {
    category: 'MASS',
    segment: 'Mass Low',
    models: [
      'Galaxy A37 5G',
      'Galaxy A27 5G',
      'Galaxy A18 LTE',
      'Galaxy A17',
      'Galaxy A08 LTE',
    ],
    ratesByTier: { '80': 20, '90': 30, '100': 40 },
  },
] as const;

export const DEFAULT_COMMISSION_RATES: CommissionRatesBySegment = {
  Foldable: { '80': 250, '90': 350, '100': 500 },
  'Flagship High': { '80': 175, '90': 225, '100': 350 },
  'Flagship Low': { '80': 100, '90': 140, '100': 200 },
  'Mass High': { '80': 30, '90': 40, '100': 60 },
  'Mass Low': { '80': 20, '90': 30, '100': 40 },
};

export function sanitizeCommissionRates(raw: unknown): CommissionRatesBySegment {
  const source =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : null;

  const result = {} as CommissionRatesBySegment;

  for (const cfg of ACTIVE_COMMISSION_SEGMENTS) {
    const segRaw =
      source &&
      source[cfg.segment] &&
      typeof source[cfg.segment] === 'object' &&
      !Array.isArray(source[cfg.segment])
        ? (source[cfg.segment] as Record<string, unknown>)
        : null;

    const defaults = DEFAULT_COMMISSION_RATES[cfg.segment];
    const segRates = {} as Record<CommissionTierKey, number>;

    for (const tier of COMMISSION_TIER_KEYS) {
      const val = segRaw ? segRaw[tier] : undefined;
      const num = typeof val === 'number' ? val : typeof val === 'string' ? Number(val) : NaN;
      segRates[tier] = Number.isFinite(num) && num >= 0 ? Math.round(num) : defaults[tier];
    }

    result[cfg.segment] = segRates;
  }

  return result;
}

export function areCommissionRatesEqual(
  a: CommissionRatesBySegment,
  b: CommissionRatesBySegment
): boolean {
  for (const cfg of ACTIVE_COMMISSION_SEGMENTS) {
    for (const tier of COMMISSION_TIER_KEYS) {
      if (a[cfg.segment][tier] !== b[cfg.segment][tier]) {
        return false;
      }
    }
  }
  return true;
}

export type CommissionTierPercentages = Record<CommissionTierKey, number>;
export type CommissionTiersByCategory = Record<
  ActiveCommissionCategory,
  CommissionTierPercentages
>;

export const DEFAULT_COMMISSION_TIER_PERCENTAGES: CommissionTierPercentages = {
  '80': 80,
  '90': 90,
  '100': 100,
};

export const DEFAULT_COMMISSION_TIERS_BY_CATEGORY: CommissionTiersByCategory = {
  FLAGSHIP: { '80': 80, '90': 90, '100': 100 },
  MASS: { '80': 80, '90': 90, '100': 100 },
};

export function sanitizeCategoryTierPercentages(raw: unknown): CommissionTierPercentages {
  const source =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : null;

  if (!source) {
    return { ...DEFAULT_COMMISSION_TIER_PERCENTAGES };
  }

  const parsed = {} as CommissionTierPercentages;
  for (const tier of COMMISSION_TIER_KEYS) {
    const val = source[tier];
    const num = typeof val === 'number' ? val : typeof val === 'string' ? Number(val) : NaN;
    if (!Number.isFinite(num) || num < 1 || num > 300) {
      return { ...DEFAULT_COMMISSION_TIER_PERCENTAGES };
    }
    parsed[tier] = Math.round(num);
  }

  if (!(parsed['80'] < parsed['90'] && parsed['90'] < parsed['100'])) {
    return { ...DEFAULT_COMMISSION_TIER_PERCENTAGES };
  }

  return parsed;
}

export function sanitizeCommissionTiersByCategory(raw: unknown): CommissionTiersByCategory {
  const source =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : null;

  return {
    FLAGSHIP: sanitizeCategoryTierPercentages(source?.FLAGSHIP),
    MASS: sanitizeCategoryTierPercentages(source?.MASS),
  };
}

export function areCommissionTiersEqual(
  a: CommissionTiersByCategory,
  b: CommissionTiersByCategory
): boolean {
  for (const cat of ['FLAGSHIP', 'MASS'] as const) {
    for (const tier of COMMISSION_TIER_KEYS) {
      if (a[cat][tier] !== b[cat][tier]) {
        return false;
      }
    }
  }
  return true;
}

const SEGMENT_BY_MODEL_KEY = new Map<string, CommissionSegmentConfig>();
for (const config of ACTIVE_COMMISSION_SEGMENTS) {
  for (const model of config.models) {
    SEGMENT_BY_MODEL_KEY.set(getModelDedupeKey(model), config);
  }
}

// A17'nin olası 4G/5G geçmiş satış kayıtlarını da Mass Low segmentine eşle
const MASS_LOW_CONFIG = ACTIVE_COMMISSION_SEGMENTS.find((c) => c.segment === 'Mass Low')!;
SEGMENT_BY_MODEL_KEY.set(getModelDedupeKey('Galaxy A17 4G'), MASS_LOW_CONFIG);
SEGMENT_BY_MODEL_KEY.set(getModelDedupeKey('Galaxy A17 5G'), MASS_LOW_CONFIG);

export function resolveCommissionSegment(rawModel: string): CommissionSegmentConfig | null {
  return SEGMENT_BY_MODEL_KEY.get(getModelDedupeKey(rawModel)) ?? null;
}
