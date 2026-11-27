import { getModelDedupeKey } from './samsungCatalog';

export type ActiveCommissionCategory = 'FLAGSHIP' | 'MASS';

export type ActiveCommissionSegment =
  | 'Foldable'
  | 'Flagship High'
  | 'Flagship Low'
  | 'Mass High'
  | 'Mass Low';

export type CommissionTierKey = '80' | '90' | '100';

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
