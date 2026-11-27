/**
 * PASIF PRIM REFERANS TASLAĞI (AKTİF DEĞİL)
 *
 * Bu dosya yalnızca kullanıcının paylaştığı "Other Cities" %80 / %90 / %100
 * adet başı destek (prim) tablosunu ilerideki entegrasyon için yapısal olarak
 * saklar. Kesin segment eşlemeleri ve hedef hesaplama kuralları netleşene kadar
 * canlı arayüzde veya hesaplamalarda kullanılmaz.
 */

export type CommissionCategory =
  | 'FLAGSHIP'
  | 'MASS'
  | 'TAB'
  | 'Wearable'
  | 'Accessory';

export type CommissionSegment =
  | 'Foldable'
  | 'Flagship High'
  | 'Flagship Low'
  | 'Mass High'
  | 'Mass Low'
  | 'Tab S'
  | 'Tab A'
  | 'Watch'
  | 'Buds'
  | 'Case Keyboard'
  | 'Acc-Other';

export type CommissionTierKey = '80' | '90' | '100';

export interface CommissionRateRow {
  category: CommissionCategory;
  segment: CommissionSegment;
  ratesByTier: Record<CommissionTierKey, number>;
}

export const OTHER_CITIES_COMMISSION_DRAFT: readonly CommissionRateRow[] = [
  {
    category: 'FLAGSHIP',
    segment: 'Foldable',
    ratesByTier: { '80': 250, '90': 350, '100': 500 },
  },
  {
    category: 'FLAGSHIP',
    segment: 'Flagship High',
    ratesByTier: { '80': 175, '90': 225, '100': 350 },
  },
  {
    category: 'FLAGSHIP',
    segment: 'Flagship Low',
    ratesByTier: { '80': 100, '90': 140, '100': 200 },
  },
  {
    category: 'MASS',
    segment: 'Mass High',
    ratesByTier: { '80': 30, '90': 40, '100': 60 },
  },
  {
    category: 'MASS',
    segment: 'Mass Low',
    ratesByTier: { '80': 20, '90': 30, '100': 40 },
  },
  {
    category: 'TAB',
    segment: 'Tab S',
    ratesByTier: { '80': 60, '90': 75, '100': 125 },
  },
  {
    category: 'TAB',
    segment: 'Tab A',
    ratesByTier: { '80': 20, '90': 30, '100': 40 },
  },
  {
    category: 'Wearable',
    segment: 'Watch',
    ratesByTier: { '80': 100, '90': 140, '100': 200 },
  },
  {
    category: 'Wearable',
    segment: 'Buds',
    ratesByTier: { '80': 100, '90': 140, '100': 200 },
  },
  {
    category: 'Accessory',
    segment: 'Case Keyboard',
    ratesByTier: { '80': 20, '90': 30, '100': 50 },
  },
  {
    category: 'Accessory',
    segment: 'Acc-Other',
    ratesByTier: { '80': 7.5, '90': 12.5, '100': 20 },
  },
] as const;
