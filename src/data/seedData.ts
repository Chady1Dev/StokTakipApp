import type { StockMovement, StockVariant } from '../types/inventory';
import { makeValidEan13 } from '../utils/barcode';
import { resolveColorHex } from '../utils/colors';

export const DEFAULT_STORE_CODE = 'TEKNOSA-SAMSUNG-01';

const SEED_BLUE_256_EAN = makeValidEan13('880609510006');
const SEED_ULTRA_512_BLACK_EAN = makeValidEan13('880609510018');

export const DEMO_TEST_BARCODES = {
  knownUltraBlack: {
    label: 'S26 Ultra 512GB Siyah',
    code: SEED_ULTRA_512_BLACK_EAN,
  },
  knownS26Blue: {
    label: 'S26 256GB Açık Mavi',
    code: SEED_BLUE_256_EAN,
  },
  unknownNew: {
    label: 'Yeni Kutu (Tanımsız EAN)',
    code: makeValidEan13('880609599901'),
  },
  sampleImei: {
    label: 'Örnek IMEI (15 Hane)',
    code: '354812091234567',
  },
} as const;

function makeSeedUuid(index: number): string {
  const suffix = String(index).padStart(12, '0');
  return `10000000-0000-4000-8000-${suffix}`;
}

function makeMoveUuid(index: number): string {
  const suffix = String(index).padStart(12, '0');
  return `20000000-0000-4000-8000-${suffix}`;
}

function buildTodayTimestamps(count: number): string[] {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 5, 0, 0);
  const nineAm = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9, 30, 0, 0);

  const windowStart =
    now.getTime() > nineAm.getTime() + 60 * 60 * 1000
      ? nineAm.getTime()
      : startOfDay.getTime();
  const windowEnd = Math.max(windowStart + count * 60 * 1000, now.getTime() - 5 * 60 * 1000);
  const step = Math.floor((windowEnd - windowStart) / count);

  return Array.from({ length: count }, (_, idx) => {
    const ts = Math.min(now.getTime(), windowStart + step * (idx + 1));
    return new Date(ts).toISOString();
  });
}

function makeYesterdayIso(hour: number, minute: number): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export function createSeedData(storeCode: string = DEFAULT_STORE_CODE): {
  variants: StockVariant[];
  movements: StockMovement[];
} {
  const yesterdayMorning = makeYesterdayIso(10, 15);
  const yesterdayAfternoon = makeYesterdayIso(15, 40);
  const todayTimes = buildTodayTimestamps(7);

  const rawVariants: Array<{
    series: StockVariant['series'];
    model: string;
    storage: string;
    colorName: string;
    skuCode: string;
    quantity: number;
    minStock?: number;
    eanPrefix: string;
    explicitBarcode?: string;
    updatedBy: string;
    updatedAt: string;
  }> = [
    // Galaxy S26 FE
    {
      series: 'S Serisi',
      model: 'Galaxy S26 FE',
      storage: '128 GB',
      colorName: 'Su Yeşili',
      skuCode: 'SM-S731BLGD-TUR',
      quantity: 4,
      eanPrefix: '880609510001',
      updatedBy: 'Mert',
      updatedAt: yesterdayMorning,
    },
    {
      series: 'S Serisi',
      model: 'Galaxy S26 FE',
      storage: '128 GB',
      colorName: 'Siyah',
      skuCode: 'SM-S731BZKD-TUR',
      quantity: 3,
      eanPrefix: '880609510002',
      updatedBy: 'Selin',
      updatedAt: yesterdayAfternoon,
    },
    {
      series: 'S Serisi',
      model: 'Galaxy S26 FE',
      storage: '256 GB',
      colorName: 'Su Yeşili',
      skuCode: 'SM-S731BLGE-TUR',
      quantity: 5,
      eanPrefix: '880609510003',
      updatedBy: 'Mert',
      updatedAt: todayTimes[0],
    },
    {
      series: 'S Serisi',
      model: 'Galaxy S26 FE',
      storage: '256 GB',
      colorName: 'Siyah',
      skuCode: 'SM-S731BZKE-TUR',
      quantity: 6,
      eanPrefix: '880609510004',
      updatedBy: 'Selin',
      updatedAt: todayTimes[1],
    },
    {
      series: 'S Serisi',
      model: 'Galaxy S26 FE',
      storage: '256 GB',
      colorName: 'Açık Mavi',
      skuCode: 'SM-S731BLBE-TUR',
      quantity: 3,
      eanPrefix: '880609510005',
      updatedBy: 'Mert',
      updatedAt: yesterdayAfternoon,
    },

    // Galaxy S26 (128 GB & 256 GB)
    {
      series: 'S Serisi',
      model: 'Galaxy S26',
      storage: '128 GB',
      colorName: 'Açık Mavi',
      skuCode: 'SM-S941BLBD-TUR',
      quantity: 4,
      eanPrefix: '880609510030',
      updatedBy: 'Selin',
      updatedAt: yesterdayMorning,
    },
    {
      series: 'S Serisi',
      model: 'Galaxy S26',
      storage: '128 GB',
      colorName: 'Siyah',
      skuCode: 'SM-S941BZKD-TUR',
      quantity: 5,
      eanPrefix: '880609510031',
      updatedBy: 'Mert',
      updatedAt: yesterdayAfternoon,
    },
    {
      series: 'S Serisi',
      model: 'Galaxy S26',
      storage: '256 GB',
      colorName: 'Açık Mavi',
      skuCode: 'SM-S941BLBE-TUR',
      quantity: 11,
      eanPrefix: '880609510006',
      explicitBarcode: SEED_BLUE_256_EAN,
      updatedBy: 'Mert',
      updatedAt: todayTimes[2],
    },
    {
      series: 'S Serisi',
      model: 'Galaxy S26',
      storage: '256 GB',
      colorName: 'Beyaz',
      skuCode: 'SM-S941BZWE-TUR',
      quantity: 7,
      eanPrefix: '880609510007',
      updatedBy: 'Selin',
      updatedAt: yesterdayAfternoon,
    },
    {
      series: 'S Serisi',
      model: 'Galaxy S26',
      storage: '256 GB',
      colorName: 'Siyah',
      skuCode: 'SM-S941BZKE-TUR',
      quantity: 11,
      eanPrefix: '880609510008',
      updatedBy: 'Mert',
      updatedAt: todayTimes[3],
    },
    {
      series: 'S Serisi',
      model: 'Galaxy S26',
      storage: '256 GB',
      colorName: 'Mor',
      skuCode: 'SM-S941BLVE-TUR',
      quantity: 13,
      eanPrefix: '880609510009',
      updatedBy: 'Selin',
      updatedAt: todayTimes[0],
    },

    // Galaxy S26+ (256 GB & 512 GB)
    {
      series: 'S Serisi',
      model: 'Galaxy S26+',
      storage: '256 GB',
      colorName: 'Açık Mavi',
      skuCode: 'SM-S946BLBE-TUR',
      quantity: 6,
      eanPrefix: '880609510010',
      updatedBy: 'Mert',
      updatedAt: yesterdayMorning,
    },
    {
      series: 'S Serisi',
      model: 'Galaxy S26+',
      storage: '256 GB',
      colorName: 'Siyah',
      skuCode: 'SM-S946BZKE-TUR',
      quantity: 2,
      eanPrefix: '880609510011',
      updatedBy: 'Selin',
      updatedAt: todayTimes[4],
    },
    {
      series: 'S Serisi',
      model: 'Galaxy S26+',
      storage: '256 GB',
      colorName: 'Beyaz',
      skuCode: 'SM-S946BZWE-TUR',
      quantity: 4,
      eanPrefix: '880609510012',
      updatedBy: 'Mert',
      updatedAt: yesterdayAfternoon,
    },
    {
      series: 'S Serisi',
      model: 'Galaxy S26+',
      storage: '256 GB',
      colorName: 'Mor',
      skuCode: 'SM-S946BLVE-TUR',
      quantity: 3,
      eanPrefix: '880609510013',
      updatedBy: 'Selin',
      updatedAt: yesterdayMorning,
    },
    {
      series: 'S Serisi',
      model: 'Galaxy S26+',
      storage: '512 GB',
      colorName: 'Siyah',
      skuCode: 'SM-S946BZKG-TUR',
      quantity: 3,
      eanPrefix: '880609510032',
      updatedBy: 'Mert',
      updatedAt: yesterdayAfternoon,
    },
    {
      series: 'S Serisi',
      model: 'Galaxy S26+',
      storage: '512 GB',
      colorName: 'Açık Mavi',
      skuCode: 'SM-S946BLBG-TUR',
      quantity: 2,
      eanPrefix: '880609510033',
      updatedBy: 'Selin',
      updatedAt: yesterdayMorning,
    },

    // Galaxy S26 Ultra (256 GB, 512 GB, 1 TB)
    {
      series: 'S Serisi',
      model: 'Galaxy S26 Ultra',
      storage: '256 GB',
      colorName: 'Açık Mavi',
      skuCode: 'SM-S948BLBE-TUR',
      quantity: 2,
      eanPrefix: '880609510014',
      updatedBy: 'Mert',
      updatedAt: yesterdayAfternoon,
    },
    {
      series: 'S Serisi',
      model: 'Galaxy S26 Ultra',
      storage: '256 GB',
      colorName: 'Siyah',
      skuCode: 'SM-S948BZKE-TUR',
      quantity: 5,
      eanPrefix: '880609510015',
      updatedBy: 'Selin',
      updatedAt: todayTimes[5],
    },
    {
      series: 'S Serisi',
      model: 'Galaxy S26 Ultra',
      storage: '256 GB',
      colorName: 'Titanyum Gri',
      skuCode: 'SM-S948BZTE-TUR',
      quantity: 3,
      eanPrefix: '880609510016',
      updatedBy: 'Mert',
      updatedAt: yesterdayMorning,
    },
    {
      series: 'S Serisi',
      model: 'Galaxy S26 Ultra',
      storage: '512 GB',
      colorName: 'Mor',
      skuCode: 'SM-S948BLVG-TUR',
      quantity: 1,
      eanPrefix: '880609510017',
      updatedBy: 'Selin',
      updatedAt: todayTimes[6],
    },
    {
      series: 'S Serisi',
      model: 'Galaxy S26 Ultra',
      storage: '512 GB',
      colorName: 'Siyah',
      skuCode: 'SM-S948BZKG-TUR',
      quantity: 12,
      eanPrefix: '880609510018',
      explicitBarcode: SEED_ULTRA_512_BLACK_EAN,
      updatedBy: 'Mert',
      updatedAt: todayTimes[1],
    },
    {
      series: 'S Serisi',
      model: 'Galaxy S26 Ultra',
      storage: '512 GB',
      colorName: 'Beyaz',
      skuCode: 'SM-S948BZWG-TUR',
      quantity: 4,
      eanPrefix: '880609510019',
      updatedBy: 'Selin',
      updatedAt: yesterdayAfternoon,
    },
    {
      series: 'S Serisi',
      model: 'Galaxy S26 Ultra',
      storage: '512 GB',
      colorName: 'Açık Mavi',
      skuCode: 'SM-S948BLBG-TUR',
      quantity: 0,
      eanPrefix: '880609510020',
      updatedBy: 'Mert',
      updatedAt: todayTimes[4],
    },
    {
      series: 'S Serisi',
      model: 'Galaxy S26 Ultra',
      storage: '1 TB',
      colorName: 'Siyah',
      skuCode: 'SM-S948BZKH-TUR',
      quantity: 2,
      eanPrefix: '880609510021',
      updatedBy: 'Mert',
      updatedAt: yesterdayMorning,
    },
    {
      series: 'S Serisi',
      model: 'Galaxy S26 Ultra',
      storage: '1 TB',
      colorName: 'Titanyum Gri',
      skuCode: 'SM-S948BZTH-TUR',
      quantity: 1,
      eanPrefix: '880609510022',
      updatedBy: 'Selin',
      updatedAt: yesterdayAfternoon,
    },

    // Galaxy Z Fold7 (256 GB, 512 GB)
    {
      series: 'Z Serisi',
      model: 'Galaxy Z Fold7',
      storage: '256 GB',
      colorName: 'Gümüş',
      skuCode: 'SM-F966BZSE-TUR',
      quantity: 2,
      eanPrefix: '880609520001',
      updatedBy: 'Mert',
      updatedAt: yesterdayMorning,
    },
    {
      series: 'Z Serisi',
      model: 'Galaxy Z Fold7',
      storage: '256 GB',
      colorName: 'Siyah',
      skuCode: 'SM-F966BZKE-TUR',
      quantity: 3,
      eanPrefix: '880609520002',
      updatedBy: 'Selin',
      updatedAt: todayTimes[2],
    },
    {
      series: 'Z Serisi',
      model: 'Galaxy Z Fold7',
      storage: '512 GB',
      colorName: 'Lacivert',
      skuCode: 'SM-F966BZBG-TUR',
      quantity: 2,
      eanPrefix: '880609520003',
      updatedBy: 'Mert',
      updatedAt: yesterdayAfternoon,
    },
    {
      series: 'Z Serisi',
      model: 'Galaxy Z Fold7',
      storage: '512 GB',
      colorName: 'Siyah',
      skuCode: 'SM-F966BZKG-TUR',
      quantity: 1,
      eanPrefix: '880609520004',
      updatedBy: 'Selin',
      updatedAt: todayTimes[3],
    },

    // Galaxy Z Flip7 (256 GB, 512 GB)
    {
      series: 'Z Serisi',
      model: 'Galaxy Z Flip7',
      storage: '256 GB',
      colorName: 'Su Yeşili',
      skuCode: 'SM-F751BLGE-TUR',
      quantity: 4,
      eanPrefix: '880609520010',
      updatedBy: 'Selin',
      updatedAt: yesterdayAfternoon,
    },
    {
      series: 'Z Serisi',
      model: 'Galaxy Z Flip7',
      storage: '256 GB',
      colorName: 'Mor',
      skuCode: 'SM-F751BLVE-TUR',
      quantity: 3,
      eanPrefix: '880609520011',
      updatedBy: 'Mert',
      updatedAt: yesterdayMorning,
    },
    {
      series: 'Z Serisi',
      model: 'Galaxy Z Flip7',
      storage: '256 GB',
      colorName: 'Sarı',
      skuCode: 'SM-F751BZYE-TUR',
      quantity: 2,
      eanPrefix: '880609520012',
      updatedBy: 'Selin',
      updatedAt: todayTimes[1],
    },
    {
      series: 'Z Serisi',
      model: 'Galaxy Z Flip7',
      storage: '512 GB',
      colorName: 'Siyah',
      skuCode: 'SM-F751BZKG-TUR',
      quantity: 2,
      eanPrefix: '880609520013',
      updatedBy: 'Mert',
      updatedAt: yesterdayAfternoon,
    },

    // Galaxy A56 5G (128 GB, 256 GB)
    {
      series: 'A Serisi',
      model: 'Galaxy A56 5G',
      storage: '128 GB',
      colorName: 'Buz Mavisi',
      skuCode: 'SM-A566BLBD-TUR',
      quantity: 7,
      eanPrefix: '880609530001',
      updatedBy: 'Selin',
      updatedAt: yesterdayMorning,
    },
    {
      series: 'A Serisi',
      model: 'Galaxy A56 5G',
      storage: '128 GB',
      colorName: 'Grafit',
      skuCode: 'SM-A566BZAD-TUR',
      quantity: 9,
      eanPrefix: '880609530002',
      updatedBy: 'Mert',
      updatedAt: todayTimes[0],
    },
    {
      series: 'A Serisi',
      model: 'Galaxy A56 5G',
      storage: '256 GB',
      colorName: 'Lila',
      skuCode: 'SM-A566BLVE-TUR',
      quantity: 5,
      eanPrefix: '880609530003',
      updatedBy: 'Selin',
      updatedAt: yesterdayAfternoon,
    },
    {
      series: 'A Serisi',
      model: 'Galaxy A56 5G',
      storage: '256 GB',
      colorName: 'Grafit',
      skuCode: 'SM-A566BZAE-TUR',
      quantity: 6,
      eanPrefix: '880609530004',
      updatedBy: 'Mert',
      updatedAt: todayTimes[5],
    },

    // Galaxy A36 5G (128 GB, 256 GB)
    {
      series: 'A Serisi',
      model: 'Galaxy A36 5G',
      storage: '128 GB',
      colorName: 'Siyah',
      skuCode: 'SM-A366BZKD-TUR',
      quantity: 8,
      eanPrefix: '880609530010',
      updatedBy: 'Mert',
      updatedAt: yesterdayMorning,
    },
    {
      series: 'A Serisi',
      model: 'Galaxy A36 5G',
      storage: '128 GB',
      colorName: 'Beyaz',
      skuCode: 'SM-A366BZWD-TUR',
      quantity: 6,
      eanPrefix: '880609530011',
      updatedBy: 'Selin',
      updatedAt: yesterdayAfternoon,
    },
    {
      series: 'A Serisi',
      model: 'Galaxy A36 5G',
      storage: '256 GB',
      colorName: 'Zeytin Yeşili',
      skuCode: 'SM-A366BLGE-TUR',
      quantity: 4,
      eanPrefix: '880609530012',
      updatedBy: 'Mert',
      updatedAt: todayTimes[2],
    },
    {
      series: 'A Serisi',
      model: 'Galaxy A36 5G',
      storage: '256 GB',
      colorName: 'Siyah',
      skuCode: 'SM-A366BZKE-TUR',
      quantity: 5,
      eanPrefix: '880609530013',
      updatedBy: 'Selin',
      updatedAt: yesterdayAfternoon,
    },
  ];

  const variants: StockVariant[] = rawVariants.map((item, idx) => ({
    id: makeSeedUuid(idx + 1),
    storeCode,
    series: item.series,
    model: item.model,
    storage: item.storage,
    colorName: item.colorName,
    colorHex: resolveColorHex(item.colorName),
    skuCode: item.skuCode,
    quantity: item.quantity,
    minStock: item.minStock ?? 2,
    barcodes: [item.explicitBarcode ?? makeValidEan13(item.eanPrefix)],
    updatedAt: item.updatedAt,
    updatedBy: item.updatedBy,
  }));

  const findVar = (model: string, storage: string, colorName: string): StockVariant => {
    const found = variants.find(
      (v) => v.model === model && v.storage === storage && v.colorName === colorName
    );
    if (!found) {
      throw new Error(`Seed varyantı bulunamadı: ${model} ${storage} ${colorName}`);
    }
    return found;
  };

  const s26Blue256 = findVar('Galaxy S26', '256 GB', 'Açık Mavi');
  const s26Black256 = findVar('Galaxy S26', '256 GB', 'Siyah');
  const s26UltraBlack512 = findVar('Galaxy S26 Ultra', '512 GB', 'Siyah');
  const s26UltraBlue512 = findVar('Galaxy S26 Ultra', '512 GB', 'Açık Mavi');
  const s26UltraViolet512 = findVar('Galaxy S26 Ultra', '512 GB', 'Mor');
  const s26PlusBlack256 = findVar('Galaxy S26+', '256 GB', 'Siyah');
  const zFoldBlack256 = findVar('Galaxy Z Fold7', '256 GB', 'Siyah');
  const zFlipYellow256 = findVar('Galaxy Z Flip7', '256 GB', 'Sarı');
  const a56Graphite256 = findVar('Galaxy A56 5G', '256 GB', 'Grafit');
  const s26FeMint256 = findVar('Galaxy S26 FE', '256 GB', 'Su Yeşili');

  const movements: StockMovement[] = [
    // Bugünkü 7 hareket (en yeniden eskiye sıralı tutulur)
    {
      id: makeMoveUuid(1),
      storeCode,
      variantId: s26UltraViolet512.id,
      modelSnapshot: s26UltraViolet512.model,
      storageSnapshot: s26UltraViolet512.storage,
      colorSnapshot: s26UltraViolet512.colorName,
      type: 'sale',
      delta: -1,
      prevQty: 2,
      newQty: 1,
      barcodeUsed: s26UltraViolet512.barcodes[0],
      imeiNote: '354812091234567',
      staffName: 'Selin',
      note: 'Kasko + 45W adaptör ile satıldı',
      createdAt: todayTimes[6],
    },
    {
      id: makeMoveUuid(2),
      storeCode,
      variantId: a56Graphite256.id,
      modelSnapshot: a56Graphite256.model,
      storageSnapshot: a56Graphite256.storage,
      colorSnapshot: a56Graphite256.colorName,
      type: 'sale',
      delta: -1,
      prevQty: 7,
      newQty: 6,
      barcodeUsed: a56Graphite256.barcodes[0],
      staffName: 'Mert',
      createdAt: todayTimes[5],
    },
    {
      id: makeMoveUuid(3),
      storeCode,
      variantId: s26UltraBlue512.id,
      modelSnapshot: s26UltraBlue512.model,
      storageSnapshot: s26UltraBlue512.storage,
      colorSnapshot: s26UltraBlue512.colorName,
      type: 'sale',
      delta: -1,
      prevQty: 1,
      newQty: 0,
      barcodeUsed: s26UltraBlue512.barcodes[0],
      imeiNote: '354812096543210',
      staffName: 'Mert',
      note: 'Son adet satıldı — depodan talep açılacak',
      createdAt: todayTimes[4],
    },
    {
      id: makeMoveUuid(4),
      storeCode,
      variantId: s26Black256.id,
      modelSnapshot: s26Black256.model,
      storageSnapshot: s26Black256.storage,
      colorSnapshot: s26Black256.colorName,
      type: 'return',
      delta: 1,
      prevQty: 10,
      newQty: 11,
      barcodeUsed: s26Black256.barcodes[0],
      staffName: 'Selin',
      note: 'Müşteri açılmamış kutu renk değişimi iadesi',
      createdAt: todayTimes[3],
    },
    {
      id: makeMoveUuid(5),
      storeCode,
      variantId: s26Blue256.id,
      modelSnapshot: s26Blue256.model,
      storageSnapshot: s26Blue256.storage,
      colorSnapshot: s26Blue256.colorName,
      type: 'sale',
      delta: -1,
      prevQty: 12,
      newQty: 11,
      barcodeUsed: s26Blue256.barcodes[0],
      staffName: 'Mert',
      createdAt: todayTimes[2],
    },
    {
      id: makeMoveUuid(6),
      storeCode,
      variantId: s26UltraBlack512.id,
      modelSnapshot: s26UltraBlack512.model,
      storageSnapshot: s26UltraBlack512.storage,
      colorSnapshot: s26UltraBlack512.colorName,
      type: 'restock',
      delta: 4,
      prevQty: 8,
      newQty: 12,
      barcodeUsed: s26UltraBlack512.barcodes[0],
      staffName: 'Mert',
      note: 'Sabah merkez depo sevkiyatı',
      createdAt: todayTimes[1],
    },
    {
      id: makeMoveUuid(7),
      storeCode,
      variantId: s26FeMint256.id,
      modelSnapshot: s26FeMint256.model,
      storageSnapshot: s26FeMint256.storage,
      colorSnapshot: s26FeMint256.colorName,
      type: 'restock',
      delta: 3,
      prevQty: 2,
      newQty: 5,
      barcodeUsed: s26FeMint256.barcodes[0],
      staffName: 'Selin',
      note: 'Sabah stand tamamlama',
      createdAt: todayTimes[0],
    },

    // Dünkü 3 hareket
    {
      id: makeMoveUuid(8),
      storeCode,
      variantId: zFlipYellow256.id,
      modelSnapshot: zFlipYellow256.model,
      storageSnapshot: zFlipYellow256.storage,
      colorSnapshot: zFlipYellow256.colorName,
      type: 'sale',
      delta: -1,
      prevQty: 3,
      newQty: 2,
      barcodeUsed: zFlipYellow256.barcodes[0],
      staffName: 'Selin',
      createdAt: makeYesterdayIso(18, 45),
    },
    {
      id: makeMoveUuid(9),
      storeCode,
      variantId: zFoldBlack256.id,
      modelSnapshot: zFoldBlack256.model,
      storageSnapshot: zFoldBlack256.storage,
      colorSnapshot: zFoldBlack256.colorName,
      type: 'sale',
      delta: -1,
      prevQty: 4,
      newQty: 3,
      barcodeUsed: zFoldBlack256.barcodes[0],
      staffName: 'Mert',
      createdAt: makeYesterdayIso(15, 20),
    },
    {
      id: makeMoveUuid(10),
      storeCode,
      variantId: s26PlusBlack256.id,
      modelSnapshot: s26PlusBlack256.model,
      storageSnapshot: s26PlusBlack256.storage,
      colorSnapshot: s26PlusBlack256.colorName,
      type: 'sale',
      delta: -1,
      prevQty: 3,
      newQty: 2,
      barcodeUsed: s26PlusBlack256.barcodes[0],
      staffName: 'Selin',
      createdAt: makeYesterdayIso(12, 10),
    },
  ];

  return { variants, movements };
}
