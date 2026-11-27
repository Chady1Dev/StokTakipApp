import type { StockMovement, StockVariant } from '../types/inventory';
import { resolveColorHex } from '../utils/colors';

export const DEFAULT_STORE_CODE = 'TEKNOSA-SAMSUNG-01';
export const CRITICAL_STOCK_THRESHOLD = 5;

function makeValidEan13(prefix12: string): string {
  const digits = prefix12.replace(/\D/g, '').slice(0, 12).padEnd(12, '0');
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    sum += Number(digits[i]) * (i % 2 === 0 ? 1 : 3);
  }
  const check = (10 - (sum % 10)) % 10;
  return `${digits}${check}`;
}

const SEED_BLUE_256_EAN = makeValidEan13('880609510006');
const SEED_ULTRA_512_BLACK_EAN = makeValidEan13('880609510018');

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
    // 1. Galaxy S26 Ultra (256 GB, 512 GB, 1 TB)
    {
      series: 'S Serisi',
      model: 'Galaxy S26 Ultra',
      storage: '256 GB',
      colorName: 'Açık Mavi',
      skuCode: 'SM-S948BLBE-TUR',
      quantity: 2,
      eanPrefix: '880609510014',
      updatedBy: 'Sefa',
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
      updatedBy: 'Gül',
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
      updatedBy: 'Sefa',
      updatedAt: yesterdayMorning,
    },
    {
      series: 'S Serisi',
      model: 'Galaxy S26 Ultra',
      storage: '256 GB',
      colorName: 'Beyaz',
      skuCode: 'SM-S948BZWE-TUR',
      quantity: 4,
      eanPrefix: '880609510046',
      updatedBy: 'Gül',
      updatedAt: yesterdayAfternoon,
    },
    {
      series: 'S Serisi',
      model: 'Galaxy S26 Ultra',
      storage: '512 GB',
      colorName: 'Mor',
      skuCode: 'SM-S948BLVG-TUR',
      quantity: 1,
      eanPrefix: '880609510017',
      updatedBy: 'Gül',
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
      updatedBy: 'Sefa',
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
      updatedBy: 'Gül',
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
      updatedBy: 'Sefa',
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
      updatedBy: 'Sefa',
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
      updatedBy: 'Gül',
      updatedAt: yesterdayAfternoon,
    },

    // 2. Galaxy S26+ (256 GB, 512 GB)
    {
      series: 'S Serisi',
      model: 'Galaxy S26+',
      storage: '256 GB',
      colorName: 'Açık Mavi',
      skuCode: 'SM-S946BLBE-TUR',
      quantity: 6,
      eanPrefix: '880609510010',
      updatedBy: 'Sefa',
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
      updatedBy: 'Gül',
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
      updatedBy: 'Sefa',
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
      updatedBy: 'Gül',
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
      updatedBy: 'Sefa',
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
      updatedBy: 'Gül',
      updatedAt: yesterdayMorning,
    },

    // 3. Galaxy S26 (128 GB, 256 GB, 512 GB)
    {
      series: 'S Serisi',
      model: 'Galaxy S26',
      storage: '128 GB',
      colorName: 'Açık Mavi',
      skuCode: 'SM-S941BLBD-TUR',
      quantity: 4,
      eanPrefix: '880609510030',
      updatedBy: 'Gül',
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
      updatedBy: 'Sefa',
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
      updatedBy: 'Sefa',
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
      updatedBy: 'Gül',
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
      updatedBy: 'Sefa',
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
      updatedBy: 'Gül',
      updatedAt: todayTimes[0],
    },
    {
      series: 'S Serisi',
      model: 'Galaxy S26',
      storage: '512 GB',
      colorName: 'Siyah',
      skuCode: 'SM-S941BZKG-TUR',
      quantity: 4,
      eanPrefix: '880609510042',
      updatedBy: 'Sefa',
      updatedAt: todayTimes[1],
    },

    // 4. Galaxy S26 FE (128 GB, 256 GB)
    {
      series: 'S Serisi',
      model: 'Galaxy S26 FE',
      storage: '128 GB',
      colorName: 'Su Yeşili',
      skuCode: 'SM-S731BLGD-TUR',
      quantity: 4,
      eanPrefix: '880609510001',
      updatedBy: 'Sefa',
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
      updatedBy: 'Gül',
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
      updatedBy: 'Sefa',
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
      updatedBy: 'Gül',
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
      updatedBy: 'Sefa',
      updatedAt: yesterdayAfternoon,
    },

    // 5. Galaxy Z Fold8 Ultra (512 GB, 1 TB)
    {
      series: 'Z Serisi',
      model: 'Galaxy Z Fold8 Ultra',
      storage: '512 GB',
      colorName: 'Siyah',
      skuCode: 'SM-F978BZKG-TUR',
      quantity: 2,
      eanPrefix: '880609520101',
      updatedBy: 'Sefa',
      updatedAt: yesterdayMorning,
    },
    {
      series: 'Z Serisi',
      model: 'Galaxy Z Fold8 Ultra',
      storage: '512 GB',
      colorName: 'Titanyum Gri',
      skuCode: 'SM-F978BZTG-TUR',
      quantity: 1,
      eanPrefix: '880609520102',
      updatedBy: 'Gül',
      updatedAt: yesterdayAfternoon,
    },
    {
      series: 'Z Serisi',
      model: 'Galaxy Z Fold8 Ultra',
      storage: '1 TB',
      colorName: 'Siyah',
      skuCode: 'SM-F978BZKH-TUR',
      quantity: 1,
      eanPrefix: '880609520103',
      updatedBy: 'Sefa',
      updatedAt: todayTimes[1],
    },

    // 6. Galaxy Z Fold8 (256 GB, 512 GB)
    {
      series: 'Z Serisi',
      model: 'Galaxy Z Fold8',
      storage: '256 GB',
      colorName: 'Siyah',
      skuCode: 'SM-F976BZKE-TUR',
      quantity: 3,
      eanPrefix: '880609520002',
      updatedBy: 'Gül',
      updatedAt: todayTimes[2],
    },
    {
      series: 'Z Serisi',
      model: 'Galaxy Z Fold8',
      storage: '256 GB',
      colorName: 'Gümüş',
      skuCode: 'SM-F976BZSE-TUR',
      quantity: 2,
      eanPrefix: '880609520001',
      updatedBy: 'Sefa',
      updatedAt: yesterdayMorning,
    },
    {
      series: 'Z Serisi',
      model: 'Galaxy Z Fold8',
      storage: '256 GB',
      colorName: 'Lacivert',
      skuCode: 'SM-F976BZBE-TUR',
      quantity: 2,
      eanPrefix: '880609520020',
      updatedBy: 'Sefa',
      updatedAt: yesterdayAfternoon,
    },
    {
      series: 'Z Serisi',
      model: 'Galaxy Z Fold8',
      storage: '512 GB',
      colorName: 'Siyah',
      skuCode: 'SM-F976BZKG-TUR',
      quantity: 1,
      eanPrefix: '880609520004',
      updatedBy: 'Gül',
      updatedAt: todayTimes[3],
    },
    {
      series: 'Z Serisi',
      model: 'Galaxy Z Fold8',
      storage: '512 GB',
      colorName: 'Lacivert',
      skuCode: 'SM-F976BZBG-TUR',
      quantity: 2,
      eanPrefix: '880609520003',
      updatedBy: 'Sefa',
      updatedAt: yesterdayAfternoon,
    },

    // 7. Galaxy Z Flip8 (256 GB, 512 GB)
    {
      series: 'Z Serisi',
      model: 'Galaxy Z Flip8',
      storage: '256 GB',
      colorName: 'Siyah',
      skuCode: 'SM-F761BZKE-TUR',
      quantity: 4,
      eanPrefix: '880609520023',
      updatedBy: 'Sefa',
      updatedAt: yesterdayAfternoon,
    },
    {
      series: 'Z Serisi',
      model: 'Galaxy Z Flip8',
      storage: '256 GB',
      colorName: 'Açık Mavi',
      skuCode: 'SM-F761BLBE-TUR',
      quantity: 3,
      eanPrefix: '880609520010',
      updatedBy: 'Gül',
      updatedAt: yesterdayAfternoon,
    },
    {
      series: 'Z Serisi',
      model: 'Galaxy Z Flip8',
      storage: '256 GB',
      colorName: 'Su Yeşili',
      skuCode: 'SM-F761BLGE-TUR',
      quantity: 2,
      eanPrefix: '880609520011',
      updatedBy: 'Sefa',
      updatedAt: yesterdayMorning,
    },
    {
      series: 'Z Serisi',
      model: 'Galaxy Z Flip8',
      storage: '256 GB',
      colorName: 'Mor',
      skuCode: 'SM-F761BLVE-TUR',
      quantity: 2,
      eanPrefix: '880609520012',
      updatedBy: 'Gül',
      updatedAt: todayTimes[1],
    },
    {
      series: 'Z Serisi',
      model: 'Galaxy Z Flip8',
      storage: '512 GB',
      colorName: 'Siyah',
      skuCode: 'SM-F761BZKG-TUR',
      quantity: 2,
      eanPrefix: '880609520013',
      updatedBy: 'Sefa',
      updatedAt: yesterdayAfternoon,
    },

    // 8. Galaxy A57 5G (128 GB, 256 GB)
    {
      series: 'A Serisi',
      model: 'Galaxy A57 5G',
      storage: '128 GB',
      colorName: 'Grafit',
      skuCode: 'SM-A576BZAD-TUR',
      quantity: 8,
      eanPrefix: '880609530002',
      updatedBy: 'Sefa',
      updatedAt: todayTimes[0],
    },
    {
      series: 'A Serisi',
      model: 'Galaxy A57 5G',
      storage: '128 GB',
      colorName: 'Buz Mavisi',
      skuCode: 'SM-A576BLBD-TUR',
      quantity: 6,
      eanPrefix: '880609530001',
      updatedBy: 'Gül',
      updatedAt: yesterdayMorning,
    },
    {
      series: 'A Serisi',
      model: 'Galaxy A57 5G',
      storage: '128 GB',
      colorName: 'Beyaz',
      skuCode: 'SM-A576BZWD-TUR',
      quantity: 4,
      eanPrefix: '880609530020',
      updatedBy: 'Gül',
      updatedAt: yesterdayAfternoon,
    },
    {
      series: 'A Serisi',
      model: 'Galaxy A57 5G',
      storage: '256 GB',
      colorName: 'Grafit',
      skuCode: 'SM-A576BZAE-TUR',
      quantity: 6,
      eanPrefix: '880609530004',
      updatedBy: 'Sefa',
      updatedAt: todayTimes[5],
    },
    {
      series: 'A Serisi',
      model: 'Galaxy A57 5G',
      storage: '256 GB',
      colorName: 'Lila',
      skuCode: 'SM-A576BLVE-TUR',
      quantity: 5,
      eanPrefix: '880609530003',
      updatedBy: 'Gül',
      updatedAt: yesterdayAfternoon,
    },
    {
      series: 'A Serisi',
      model: 'Galaxy A57 5G',
      storage: '256 GB',
      colorName: 'Buz Mavisi',
      skuCode: 'SM-A576BLBE-TUR',
      quantity: 5,
      eanPrefix: '880609530021',
      updatedBy: 'Gül',
      updatedAt: yesterdayMorning,
    },

    // 9. Galaxy A37 5G (128 GB, 256 GB)
    {
      series: 'A Serisi',
      model: 'Galaxy A37 5G',
      storage: '128 GB',
      colorName: 'Siyah',
      skuCode: 'SM-A376BZKD-TUR',
      quantity: 7,
      eanPrefix: '880609530010',
      updatedBy: 'Sefa',
      updatedAt: yesterdayMorning,
    },
    {
      series: 'A Serisi',
      model: 'Galaxy A37 5G',
      storage: '128 GB',
      colorName: 'Beyaz',
      skuCode: 'SM-A376BZWD-TUR',
      quantity: 5,
      eanPrefix: '880609530011',
      updatedBy: 'Gül',
      updatedAt: yesterdayAfternoon,
    },
    {
      series: 'A Serisi',
      model: 'Galaxy A37 5G',
      storage: '128 GB',
      colorName: 'Lila',
      skuCode: 'SM-A376BLVD-TUR',
      quantity: 4,
      eanPrefix: '880609530023',
      updatedBy: 'Sefa',
      updatedAt: yesterdayMorning,
    },
    {
      series: 'A Serisi',
      model: 'Galaxy A37 5G',
      storage: '256 GB',
      colorName: 'Siyah',
      skuCode: 'SM-A376BZKE-TUR',
      quantity: 5,
      eanPrefix: '880609530013',
      updatedBy: 'Gül',
      updatedAt: yesterdayAfternoon,
    },
    {
      series: 'A Serisi',
      model: 'Galaxy A37 5G',
      storage: '256 GB',
      colorName: 'Zeytin Yeşili',
      skuCode: 'SM-A376BLGE-TUR',
      quantity: 4,
      eanPrefix: '880609530012',
      updatedBy: 'Sefa',
      updatedAt: todayTimes[2],
    },

    // 10. Galaxy A27 5G (128 GB, 256 GB)
    {
      series: 'A Serisi',
      model: 'Galaxy A27 5G',
      storage: '128 GB',
      colorName: 'Siyah',
      skuCode: 'SM-A276BZKD-TUR',
      quantity: 6,
      eanPrefix: '880609530101',
      updatedBy: 'Sefa',
      updatedAt: yesterdayMorning,
    },
    {
      series: 'A Serisi',
      model: 'Galaxy A27 5G',
      storage: '128 GB',
      colorName: 'Açık Mavi',
      skuCode: 'SM-A276BLBD-TUR',
      quantity: 4,
      eanPrefix: '880609530102',
      updatedBy: 'Gül',
      updatedAt: yesterdayAfternoon,
    },
    {
      series: 'A Serisi',
      model: 'Galaxy A27 5G',
      storage: '256 GB',
      colorName: 'Siyah',
      skuCode: 'SM-A276BZKE-TUR',
      quantity: 3,
      eanPrefix: '880609530103',
      updatedBy: 'Sefa',
      updatedAt: todayTimes[0],
    },

    // 11. Galaxy A18 LTE (128 GB)
    {
      series: 'A Serisi',
      model: 'Galaxy A18 LTE',
      storage: '128 GB',
      colorName: 'Siyah',
      skuCode: 'SM-A185FZKD-TUR',
      quantity: 8,
      eanPrefix: '880609530201',
      updatedBy: 'Gül',
      updatedAt: yesterdayMorning,
    },
    {
      series: 'A Serisi',
      model: 'Galaxy A18 LTE',
      storage: '128 GB',
      colorName: 'Açık Mavi',
      skuCode: 'SM-A185FLBD-TUR',
      quantity: 5,
      eanPrefix: '880609530202',
      updatedBy: 'Sefa',
      updatedAt: yesterdayAfternoon,
    },
    {
      series: 'A Serisi',
      model: 'Galaxy A18 LTE',
      storage: '128 GB',
      colorName: 'Gümüş',
      skuCode: 'SM-A185FZSD-TUR',
      quantity: 4,
      eanPrefix: '880609530203',
      updatedBy: 'Gül',
      updatedAt: yesterdayMorning,
    },

    // 12. Galaxy A17 (128 GB)
    {
      series: 'A Serisi',
      model: 'Galaxy A17',
      storage: '128 GB',
      colorName: 'Siyah',
      skuCode: 'SM-A175FZKD-TUR',
      quantity: 9,
      eanPrefix: '880609530301',
      updatedBy: 'Sefa',
      updatedAt: yesterdayMorning,
    },
    {
      series: 'A Serisi',
      model: 'Galaxy A17',
      storage: '128 GB',
      colorName: 'Açık Mavi',
      skuCode: 'SM-A175FLBD-TUR',
      quantity: 6,
      eanPrefix: '880609530302',
      updatedBy: 'Gül',
      updatedAt: yesterdayAfternoon,
    },
    {
      series: 'A Serisi',
      model: 'Galaxy A17',
      storage: '128 GB',
      colorName: 'Su Yeşili',
      skuCode: 'SM-A175FLGD-TUR',
      quantity: 4,
      eanPrefix: '880609530303',
      updatedBy: 'Sefa',
      updatedAt: todayTimes[1],
    },

    // 13. Galaxy A08 LTE (64 GB, 128 GB)
    {
      series: 'A Serisi',
      model: 'Galaxy A08 LTE',
      storage: '64 GB',
      colorName: 'Siyah',
      skuCode: 'SM-A085FZKC-TUR',
      quantity: 7,
      eanPrefix: '880609530401',
      updatedBy: 'Gül',
      updatedAt: yesterdayMorning,
    },
    {
      series: 'A Serisi',
      model: 'Galaxy A08 LTE',
      storage: '128 GB',
      colorName: 'Siyah',
      skuCode: 'SM-A085FZKD-TUR',
      quantity: 6,
      eanPrefix: '880609530402',
      updatedBy: 'Sefa',
      updatedAt: yesterdayAfternoon,
    },
    {
      series: 'A Serisi',
      model: 'Galaxy A08 LTE',
      storage: '128 GB',
      colorName: 'Açık Mavi',
      skuCode: 'SM-A085FLBD-TUR',
      quantity: 5,
      eanPrefix: '880609530403',
      updatedBy: 'Gül',
      updatedAt: yesterdayMorning,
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
    minStock: item.minStock ?? CRITICAL_STOCK_THRESHOLD,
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
  const zFold8Black256 = findVar('Galaxy Z Fold8', '256 GB', 'Siyah');
  const zFlip8Blue256 = findVar('Galaxy Z Flip8', '256 GB', 'Açık Mavi');
  const a57Graphite256 = findVar('Galaxy A57 5G', '256 GB', 'Grafit');
  const a37Black128 = findVar('Galaxy A37 5G', '128 GB', 'Siyah');
  const a17Black128 = findVar('Galaxy A17', '128 GB', 'Siyah');
  const s26FeMint256 = findVar('Galaxy S26 FE', '256 GB', 'Su Yeşili');

  const movements: StockMovement[] = [
    // Bugünkü hareketler (en yeniden eskiye sıralı)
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
      staffName: 'Gül',
      note: 'Kasko + 45W adaptör ile satıldı',
      createdAt: todayTimes[6],
    },
    {
      id: makeMoveUuid(2),
      storeCode,
      variantId: a57Graphite256.id,
      modelSnapshot: a57Graphite256.model,
      storageSnapshot: a57Graphite256.storage,
      colorSnapshot: a57Graphite256.colorName,
      type: 'sale',
      delta: -1,
      prevQty: 7,
      newQty: 6,
      staffName: 'Sefa',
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
      staffName: 'Sefa',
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
      staffName: 'Gül',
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
      staffName: 'Sefa',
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
      staffName: 'Sefa',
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
      staffName: 'Gül',
      note: 'Sabah stand tamamlama',
      createdAt: todayTimes[0],
    },

    // Dünkü hareketler
    {
      id: makeMoveUuid(8),
      storeCode,
      variantId: zFlip8Blue256.id,
      modelSnapshot: zFlip8Blue256.model,
      storageSnapshot: zFlip8Blue256.storage,
      colorSnapshot: zFlip8Blue256.colorName,
      type: 'sale',
      delta: -1,
      prevQty: 4,
      newQty: 3,
      staffName: 'Gül',
      createdAt: makeYesterdayIso(18, 45),
    },
    {
      id: makeMoveUuid(9),
      storeCode,
      variantId: zFold8Black256.id,
      modelSnapshot: zFold8Black256.model,
      storageSnapshot: zFold8Black256.storage,
      colorSnapshot: zFold8Black256.colorName,
      type: 'sale',
      delta: -1,
      prevQty: 4,
      newQty: 3,
      staffName: 'Sefa',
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
      staffName: 'Gül',
      createdAt: makeYesterdayIso(12, 10),
    },
    {
      id: makeMoveUuid(11),
      storeCode,
      variantId: a37Black128.id,
      modelSnapshot: a37Black128.model,
      storageSnapshot: a37Black128.storage,
      colorSnapshot: a37Black128.colorName,
      type: 'sale',
      delta: -1,
      prevQty: 8,
      newQty: 7,
      staffName: 'Sefa',
      createdAt: makeYesterdayIso(11, 15),
    },
    {
      id: makeMoveUuid(12),
      storeCode,
      variantId: a17Black128.id,
      modelSnapshot: a17Black128.model,
      storageSnapshot: a17Black128.storage,
      colorSnapshot: a17Black128.colorName,
      type: 'sale',
      delta: -2,
      prevQty: 11,
      newQty: 9,
      staffName: 'Gül',
      createdAt: makeYesterdayIso(10, 30),
    },
  ];

  return { variants, movements };
}
