import type { SeriesName, StockMovement, StockVariant } from '../types/inventory';
import { resolveColorHex } from '../utils/colors';

export const DEFAULT_STORE_CODE = 'TEKNOSA-SAMSUNG-01';
export const CRITICAL_STOCK_THRESHOLD = 5;

export interface CatalogVariantTemplate {
  series: SeriesName;
  model: string;
  storage: string;
  colorName: string;
  skuCode: string;
}

export const CATALOG_VARIANT_TEMPLATES: readonly CatalogVariantTemplate[] = [
  // 1. Galaxy S26 Ultra (256 GB, 512 GB, 1 TB)
  { series: 'S Serisi', model: 'Galaxy S26 Ultra', storage: '256 GB', colorName: 'Açık Mavi', skuCode: 'SM-S948BLBE-TUR' },
  { series: 'S Serisi', model: 'Galaxy S26 Ultra', storage: '256 GB', colorName: 'Siyah', skuCode: 'SM-S948BZKE-TUR' },
  { series: 'S Serisi', model: 'Galaxy S26 Ultra', storage: '256 GB', colorName: 'Titanyum Gri', skuCode: 'SM-S948BZTE-TUR' },
  { series: 'S Serisi', model: 'Galaxy S26 Ultra', storage: '256 GB', colorName: 'Beyaz', skuCode: 'SM-S948BZWE-TUR' },
  { series: 'S Serisi', model: 'Galaxy S26 Ultra', storage: '512 GB', colorName: 'Mor', skuCode: 'SM-S948BLVG-TUR' },
  { series: 'S Serisi', model: 'Galaxy S26 Ultra', storage: '512 GB', colorName: 'Siyah', skuCode: 'SM-S948BZKG-TUR' },
  { series: 'S Serisi', model: 'Galaxy S26 Ultra', storage: '512 GB', colorName: 'Beyaz', skuCode: 'SM-S948BZWG-TUR' },
  { series: 'S Serisi', model: 'Galaxy S26 Ultra', storage: '512 GB', colorName: 'Açık Mavi', skuCode: 'SM-S948BLBG-TUR' },
  { series: 'S Serisi', model: 'Galaxy S26 Ultra', storage: '1 TB', colorName: 'Siyah', skuCode: 'SM-S948BZKH-TUR' },
  { series: 'S Serisi', model: 'Galaxy S26 Ultra', storage: '1 TB', colorName: 'Titanyum Gri', skuCode: 'SM-S948BZTH-TUR' },

  // 2. Galaxy S26+ (256 GB, 512 GB)
  { series: 'S Serisi', model: 'Galaxy S26+', storage: '256 GB', colorName: 'Açık Mavi', skuCode: 'SM-S946BLBE-TUR' },
  { series: 'S Serisi', model: 'Galaxy S26+', storage: '256 GB', colorName: 'Siyah', skuCode: 'SM-S946BZKE-TUR' },
  { series: 'S Serisi', model: 'Galaxy S26+', storage: '256 GB', colorName: 'Beyaz', skuCode: 'SM-S946BZWE-TUR' },
  { series: 'S Serisi', model: 'Galaxy S26+', storage: '256 GB', colorName: 'Mor', skuCode: 'SM-S946BLVE-TUR' },
  { series: 'S Serisi', model: 'Galaxy S26+', storage: '512 GB', colorName: 'Siyah', skuCode: 'SM-S946BZKG-TUR' },
  { series: 'S Serisi', model: 'Galaxy S26+', storage: '512 GB', colorName: 'Açık Mavi', skuCode: 'SM-S946BLBG-TUR' },

  // 3. Galaxy S26 (128 GB, 256 GB, 512 GB)
  { series: 'S Serisi', model: 'Galaxy S26', storage: '128 GB', colorName: 'Açık Mavi', skuCode: 'SM-S941BLBD-TUR' },
  { series: 'S Serisi', model: 'Galaxy S26', storage: '128 GB', colorName: 'Siyah', skuCode: 'SM-S941BZKD-TUR' },
  { series: 'S Serisi', model: 'Galaxy S26', storage: '256 GB', colorName: 'Açık Mavi', skuCode: 'SM-S941BLBE-TUR' },
  { series: 'S Serisi', model: 'Galaxy S26', storage: '256 GB', colorName: 'Beyaz', skuCode: 'SM-S941BZWE-TUR' },
  { series: 'S Serisi', model: 'Galaxy S26', storage: '256 GB', colorName: 'Siyah', skuCode: 'SM-S941BZKE-TUR' },
  { series: 'S Serisi', model: 'Galaxy S26', storage: '256 GB', colorName: 'Mor', skuCode: 'SM-S941BLVE-TUR' },
  { series: 'S Serisi', model: 'Galaxy S26', storage: '512 GB', colorName: 'Siyah', skuCode: 'SM-S941BZKG-TUR' },

  // 4. Galaxy S26 FE (128 GB, 256 GB)
  { series: 'S Serisi', model: 'Galaxy S26 FE', storage: '128 GB', colorName: 'Su Yeşili', skuCode: 'SM-S731BLGD-TUR' },
  { series: 'S Serisi', model: 'Galaxy S26 FE', storage: '128 GB', colorName: 'Siyah', skuCode: 'SM-S731BZKD-TUR' },
  { series: 'S Serisi', model: 'Galaxy S26 FE', storage: '256 GB', colorName: 'Su Yeşili', skuCode: 'SM-S731BLGE-TUR' },
  { series: 'S Serisi', model: 'Galaxy S26 FE', storage: '256 GB', colorName: 'Siyah', skuCode: 'SM-S731BZKE-TUR' },
  { series: 'S Serisi', model: 'Galaxy S26 FE', storage: '256 GB', colorName: 'Açık Mavi', skuCode: 'SM-S731BLBE-TUR' },

  // 5. Galaxy Z Fold8 Ultra (512 GB, 1 TB)
  { series: 'Z Serisi', model: 'Galaxy Z Fold8 Ultra', storage: '512 GB', colorName: 'Siyah', skuCode: 'SM-F978BZKG-TUR' },
  { series: 'Z Serisi', model: 'Galaxy Z Fold8 Ultra', storage: '512 GB', colorName: 'Titanyum Gri', skuCode: 'SM-F978BZTG-TUR' },
  { series: 'Z Serisi', model: 'Galaxy Z Fold8 Ultra', storage: '1 TB', colorName: 'Siyah', skuCode: 'SM-F978BZKH-TUR' },

  // 6. Galaxy Z Fold8 (256 GB, 512 GB)
  { series: 'Z Serisi', model: 'Galaxy Z Fold8', storage: '256 GB', colorName: 'Siyah', skuCode: 'SM-F976BZKE-TUR' },
  { series: 'Z Serisi', model: 'Galaxy Z Fold8', storage: '256 GB', colorName: 'Gümüş', skuCode: 'SM-F976BZSE-TUR' },
  { series: 'Z Serisi', model: 'Galaxy Z Fold8', storage: '256 GB', colorName: 'Lacivert', skuCode: 'SM-F976BZBE-TUR' },
  { series: 'Z Serisi', model: 'Galaxy Z Fold8', storage: '512 GB', colorName: 'Siyah', skuCode: 'SM-F976BZKG-TUR' },
  { series: 'Z Serisi', model: 'Galaxy Z Fold8', storage: '512 GB', colorName: 'Lacivert', skuCode: 'SM-F976BZBG-TUR' },

  // 7. Galaxy Z Flip8 (256 GB, 512 GB)
  { series: 'Z Serisi', model: 'Galaxy Z Flip8', storage: '256 GB', colorName: 'Siyah', skuCode: 'SM-F761BZKE-TUR' },
  { series: 'Z Serisi', model: 'Galaxy Z Flip8', storage: '256 GB', colorName: 'Açık Mavi', skuCode: 'SM-F761BLBE-TUR' },
  { series: 'Z Serisi', model: 'Galaxy Z Flip8', storage: '256 GB', colorName: 'Su Yeşili', skuCode: 'SM-F761BLGE-TUR' },
  { series: 'Z Serisi', model: 'Galaxy Z Flip8', storage: '256 GB', colorName: 'Mor', skuCode: 'SM-F761BLVE-TUR' },
  { series: 'Z Serisi', model: 'Galaxy Z Flip8', storage: '512 GB', colorName: 'Siyah', skuCode: 'SM-F761BZKG-TUR' },

  // 8. Galaxy A57 5G (128 GB, 256 GB)
  { series: 'A Serisi', model: 'Galaxy A57 5G', storage: '128 GB', colorName: 'Grafit', skuCode: 'SM-A576BZAD-TUR' },
  { series: 'A Serisi', model: 'Galaxy A57 5G', storage: '128 GB', colorName: 'Buz Mavisi', skuCode: 'SM-A576BLBD-TUR' },
  { series: 'A Serisi', model: 'Galaxy A57 5G', storage: '128 GB', colorName: 'Beyaz', skuCode: 'SM-A576BZWD-TUR' },
  { series: 'A Serisi', model: 'Galaxy A57 5G', storage: '256 GB', colorName: 'Grafit', skuCode: 'SM-A576BZAE-TUR' },
  { series: 'A Serisi', model: 'Galaxy A57 5G', storage: '256 GB', colorName: 'Lila', skuCode: 'SM-A576BLVE-TUR' },
  { series: 'A Serisi', model: 'Galaxy A57 5G', storage: '256 GB', colorName: 'Buz Mavisi', skuCode: 'SM-A576BLBE-TUR' },

  // 9. Galaxy A37 5G (128 GB, 256 GB)
  { series: 'A Serisi', model: 'Galaxy A37 5G', storage: '128 GB', colorName: 'Siyah', skuCode: 'SM-A376BZKD-TUR' },
  { series: 'A Serisi', model: 'Galaxy A37 5G', storage: '128 GB', colorName: 'Beyaz', skuCode: 'SM-A376BZWD-TUR' },
  { series: 'A Serisi', model: 'Galaxy A37 5G', storage: '128 GB', colorName: 'Lila', skuCode: 'SM-A376BLVD-TUR' },
  { series: 'A Serisi', model: 'Galaxy A37 5G', storage: '256 GB', colorName: 'Siyah', skuCode: 'SM-A376BZKE-TUR' },
  { series: 'A Serisi', model: 'Galaxy A37 5G', storage: '256 GB', colorName: 'Zeytin Yeşili', skuCode: 'SM-A376BLGE-TUR' },

  // 10. Galaxy A27 5G (128 GB, 256 GB)
  { series: 'A Serisi', model: 'Galaxy A27 5G', storage: '128 GB', colorName: 'Siyah', skuCode: 'SM-A276BZKD-TUR' },
  { series: 'A Serisi', model: 'Galaxy A27 5G', storage: '128 GB', colorName: 'Açık Mavi', skuCode: 'SM-A276BLBD-TUR' },
  { series: 'A Serisi', model: 'Galaxy A27 5G', storage: '256 GB', colorName: 'Siyah', skuCode: 'SM-A276BZKE-TUR' },

  // 11. Galaxy A18 LTE (128 GB)
  { series: 'A Serisi', model: 'Galaxy A18 LTE', storage: '128 GB', colorName: 'Siyah', skuCode: 'SM-A185FZKD-TUR' },
  { series: 'A Serisi', model: 'Galaxy A18 LTE', storage: '128 GB', colorName: 'Açık Mavi', skuCode: 'SM-A185FLBD-TUR' },
  { series: 'A Serisi', model: 'Galaxy A18 LTE', storage: '128 GB', colorName: 'Gümüş', skuCode: 'SM-A185FZSD-TUR' },

  // 12. Galaxy A17 (128 GB)
  { series: 'A Serisi', model: 'Galaxy A17', storage: '128 GB', colorName: 'Siyah', skuCode: 'SM-A175FZKD-TUR' },
  { series: 'A Serisi', model: 'Galaxy A17', storage: '128 GB', colorName: 'Açık Mavi', skuCode: 'SM-A175FLBD-TUR' },
  { series: 'A Serisi', model: 'Galaxy A17', storage: '128 GB', colorName: 'Su Yeşili', skuCode: 'SM-A175FLGD-TUR' },

  // 13. Galaxy A08 LTE (64 GB, 128 GB)
  { series: 'A Serisi', model: 'Galaxy A08 LTE', storage: '64 GB', colorName: 'Siyah', skuCode: 'SM-A085FZKC-TUR' },
  { series: 'A Serisi', model: 'Galaxy A08 LTE', storage: '128 GB', colorName: 'Siyah', skuCode: 'SM-A085FZKD-TUR' },
  { series: 'A Serisi', model: 'Galaxy A08 LTE', storage: '128 GB', colorName: 'Açık Mavi', skuCode: 'SM-A085FLBD-TUR' },
];

function createTemplateVariantId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * 13 aktif Samsung modelinin varyant şablonlarını 0 stok adediyle oluşturur.
 * Gerçek dışı/uydurma stok veya satış hareketi üretmez.
 */
export function createCatalogZeroVariants(
  storeCode: string = DEFAULT_STORE_CODE,
  actor = 'Sistem'
): StockVariant[] {
  const nowIso = new Date().toISOString();
  return CATALOG_VARIANT_TEMPLATES.map((item) => ({
    id: createTemplateVariantId(),
    storeCode,
    series: item.series,
    model: item.model,
    storage: item.storage,
    colorName: item.colorName,
    colorHex: resolveColorHex(item.colorName),
    skuCode: item.skuCode,
    quantity: 0,
    minStock: CRITICAL_STOCK_THRESHOLD,
    barcodes: [],
    updatedAt: nowIso,
    updatedBy: actor,
  }));
}

export function createEmptyDataset(): { variants: StockVariant[]; movements: StockMovement[] } {
  return { variants: [], movements: [] };
}
