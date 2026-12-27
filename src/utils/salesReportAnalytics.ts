import type { SeriesName, StockMovement, StockVariant } from '../types/inventory';
import {
  CATALOG_SERIES,
  canonicalizeModelName,
  getModelDedupeKey,
} from '../data/samsungCatalog';
import { isReportMovement } from './movements';
import { inferSeriesFromModel } from './noteParser';

export interface SeriesSalesSummary {
  series: SeriesName;
  netSold: number;
  grossSold: number;
  returnedCount: number;
  sharePercent: number;
  models: Array<{ model: string; netSold: number }>;
  byStaff: Array<{ staffName: string; netSold: number }>;
}

export interface DailySalesBucket {
  dateKey: string;
  dateLabel: string;
  netSold: number;
  transferredCount: number;
  bySeries: Partial<Record<SeriesName, number>>;
}

export interface PeriodSalesAnalytics {
  netSold: number;
  grossSold: number;
  returnedCount: number;
  transferredCount: number;
  activeDays: number;
  totalDays: number;
  dailyAverage: number;
  staffBreakdown: Array<{
    staffName: string;
    netSold: number;
    bySeries: Partial<Record<SeriesName, number>>;
  }>;
  seriesBreakdown: SeriesSalesSummary[];
  dailyBreakdown: DailySalesBucket[];
}

export interface PeriodSalesReportOptions {
  startDate?: Date;
  endDate?: Date;
  staffFilter?: string;
  seriesFilter?: SeriesName | 'Tümü';
}

function toLocalDayStart(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

function toLocalDayEnd(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatTrDateLabel(date: Date): string {
  return date.toLocaleDateString('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/**
 * Seçili tarih aralığı, danışman ve seri filtrelerine göre net satış, iade,
 * seri dağılımı (prim/hedef takibi için) ve günlük kırılımı hesaplar.
 * Mağaza sevkleri (`transfer`) satış toplamına dahil edilmez, ayrı izlenir.
 */
export function computePeriodSalesReport(
  movements: StockMovement[],
  variants: StockVariant[],
  options?: PeriodSalesReportOptions
): PeriodSalesAnalytics {
  const seriesByVariantId = new Map<string, SeriesName>();
  const seriesByModelKey = new Map<string, SeriesName>();

  for (const v of variants) {
    seriesByVariantId.set(v.id, v.series);
    const modelKey = getModelDedupeKey(v.model);
    if (modelKey && !seriesByModelKey.has(modelKey)) {
      seriesByModelKey.set(modelKey, v.series);
    }
  }

  let startMs: number | null = null;
  let endMs: number | null = null;
  if (options?.startDate && !Number.isNaN(options.startDate.getTime())) {
    startMs = toLocalDayStart(options.startDate).getTime();
  }
  if (options?.endDate && !Number.isNaN(options.endDate.getTime())) {
    endMs = toLocalDayEnd(options.endDate).getTime();
  }
  if (startMs !== null && endMs !== null && startMs > endMs) {
    const tmp = startMs;
    startMs = toLocalDayStart(options!.endDate!).getTime();
    endMs = toLocalDayEnd(new Date(tmp)).getTime();
  }

  const rawStaffFilter = options?.staffFilter?.trim();
  const hasStaffFilter =
    Boolean(rawStaffFilter) &&
    rawStaffFilter !== 'Tümü' &&
    rawStaffFilter !== 'Tüm Danışmanlar';
  const staffFilterKey = rawStaffFilter ? rawStaffFilter.toLocaleLowerCase('tr-TR') : '';

  const seriesFilter = options?.seriesFilter;
  const hasSeriesFilter = Boolean(seriesFilter) && seriesFilter !== 'Tümü';

  let grossSold = 0;
  let returnedCount = 0;
  let transferredCount = 0;

  const seriesAccum = new Map<
    SeriesName,
    {
      grossSold: number;
      returnedCount: number;
      models: Map<string, { displayName: string; net: number }>;
      byStaff: Map<string, { displayName: string; net: number }>;
    }
  >();

  const staffAccum = new Map<
    string,
    {
      displayName: string;
      net: number;
      bySeries: Partial<Record<SeriesName, number>>;
    }
  >();

  const dailyAccum = new Map<
    string,
    {
      dateKey: string;
      dateLabel: string;
      net: number;
      transferredCount: number;
      bySeries: Partial<Record<SeriesName, number>>;
    }
  >();

  for (const m of movements) {
    if (!isReportMovement(m)) {
      continue;
    }

    const created = new Date(m.createdAt);
    const createdMs = created.getTime();
    if (Number.isNaN(createdMs)) {
      continue;
    }
    if (startMs !== null && createdMs < startMs) {
      continue;
    }
    if (endMs !== null && createdMs > endMs) {
      continue;
    }

    const actorDisplay = (m.staffName || 'Sistem').trim() || 'Sistem';
    const actorKey = actorDisplay.toLocaleLowerCase('tr-TR');
    if (hasStaffFilter && actorKey !== staffFilterKey) {
      continue;
    }

    const resolvedSeries =
      (m.variantId ? seriesByVariantId.get(m.variantId) : undefined) ??
      seriesByModelKey.get(getModelDedupeKey(m.modelSnapshot)) ??
      inferSeriesFromModel(m.modelSnapshot);

    if (hasSeriesFilter && resolvedSeries !== seriesFilter) {
      continue;
    }

    const qty = Math.abs(m.delta);
    const dateKey = toLocalDateKey(created);
    const dayEntry = dailyAccum.get(dateKey) ?? {
      dateKey,
      dateLabel: formatTrDateLabel(created),
      net: 0,
      transferredCount: 0,
      bySeries: {},
    };

    if (m.type === 'transfer' || m.type === 'adjust') {
      const signedTransfer = m.type === 'transfer' ? qty : -qty;
      transferredCount += signedTransfer;
      dayEntry.transferredCount += signedTransfer;
      dailyAccum.set(dateKey, dayEntry);
      continue;
    }

    const signedQty = m.type === 'sale' ? qty : -qty;
    if (m.type === 'sale') {
      grossSold += qty;
    } else {
      returnedCount += qty;
    }

    // Seri birikimi
    const sBucket = seriesAccum.get(resolvedSeries) ?? {
      grossSold: 0,
      returnedCount: 0,
      models: new Map(),
      byStaff: new Map(),
    };
    if (m.type === 'sale') {
      sBucket.grossSold += qty;
    } else {
      sBucket.returnedCount += qty;
    }

    const canonicalModel = canonicalizeModelName(m.modelSnapshot) || m.modelSnapshot;
    const modelKey = getModelDedupeKey(canonicalModel);
    const prevModel = sBucket.models.get(modelKey) ?? { displayName: canonicalModel, net: 0 };
    prevModel.net += signedQty;
    sBucket.models.set(modelKey, prevModel);

    const prevSeriesStaff = sBucket.byStaff.get(actorKey) ?? {
      displayName: actorDisplay,
      net: 0,
    };
    prevSeriesStaff.net += signedQty;
    sBucket.byStaff.set(actorKey, prevSeriesStaff);
    seriesAccum.set(resolvedSeries, sBucket);

    // Danışman birikimi
    const staffEntry = staffAccum.get(actorKey) ?? {
      displayName: actorDisplay,
      net: 0,
      bySeries: {},
    };
    staffEntry.net += signedQty;
    staffEntry.bySeries[resolvedSeries] = (staffEntry.bySeries[resolvedSeries] ?? 0) + signedQty;
    staffAccum.set(actorKey, staffEntry);

    // Günlük birikim
    dayEntry.net += signedQty;
    dayEntry.bySeries[resolvedSeries] = (dayEntry.bySeries[resolvedSeries] ?? 0) + signedQty;
    dailyAccum.set(dateKey, dayEntry);
  }

  const netSold = Math.max(0, grossSold - returnedCount);

  const rawSeriesList = CATALOG_SERIES.flatMap((series) => {
    const bucket = seriesAccum.get(series);
    if (!bucket || (bucket.grossSold === 0 && bucket.returnedCount === 0)) {
      return [];
    }
    const seriesNet = Math.max(0, bucket.grossSold - bucket.returnedCount);
    const models = Array.from(bucket.models.values())
      .map((entry) => ({ model: entry.displayName, netSold: Math.max(0, entry.net) }))
      .filter((entry) => entry.netSold > 0)
      .sort((a, b) => b.netSold - a.netSold || a.model.localeCompare(b.model, 'tr'));

    const byStaff = Array.from(bucket.byStaff.values())
      .map((entry) => ({ staffName: entry.displayName, netSold: Math.max(0, entry.net) }))
      .filter((entry) => entry.netSold > 0)
      .sort((a, b) => b.netSold - a.netSold || a.staffName.localeCompare(b.staffName, 'tr'));

    return [
      {
        series,
        netSold: seriesNet,
        grossSold: bucket.grossSold,
        returnedCount: bucket.returnedCount,
        sharePercent: 0,
        models,
        byStaff,
      },
    ];
  });

  const shareDenom = rawSeriesList.reduce((sum, s) => sum + s.netSold, 0);
  const seriesBreakdown: SeriesSalesSummary[] = rawSeriesList.map((item) => ({
    ...item,
    sharePercent:
      shareDenom > 0 ? Math.round((item.netSold / shareDenom) * 1000) / 10 : 0,
  }));

  const staffBreakdown = Array.from(staffAccum.values())
    .map((entry) => {
      const clampedNet = Math.max(0, entry.net);
      const cleanBySeries: Partial<Record<SeriesName, number>> = {};
      for (const s of CATALOG_SERIES) {
        const val = entry.bySeries[s];
        if (typeof val === 'number' && val > 0) {
          cleanBySeries[s] = val;
        }
      }
      return {
        staffName: entry.displayName,
        netSold: clampedNet,
        bySeries: cleanBySeries,
      };
    })
    .filter((entry) => entry.netSold > 0)
    .sort((a, b) => b.netSold - a.netSold || a.staffName.localeCompare(b.staffName, 'tr'));

  const dailyBreakdown: DailySalesBucket[] = Array.from(dailyAccum.values())
    .map((day) => {
      const cleanBySeries: Partial<Record<SeriesName, number>> = {};
      for (const s of CATALOG_SERIES) {
        const val = day.bySeries[s];
        if (typeof val === 'number' && val > 0) {
          cleanBySeries[s] = val;
        }
      }
      return {
        dateKey: day.dateKey,
        dateLabel: day.dateLabel,
        netSold: Math.max(0, day.net),
        transferredCount: Math.max(0, day.transferredCount),
        bySeries: cleanBySeries,
      };
    })
    .filter((day) => day.netSold > 0 || day.transferredCount > 0)
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey));

  const activeDays = dailyBreakdown.filter((d) => d.netSold > 0).length;

  let totalDays = Math.max(1, dailyBreakdown.length);
  if (startMs !== null && endMs !== null) {
    const startDay = toLocalDayStart(new Date(startMs)).getTime();
    const endDay = toLocalDayStart(new Date(endMs)).getTime();
    totalDays = Math.max(1, Math.round((endDay - startDay) / 86_400_000) + 1);
  }

  const dailyAverage = Math.round((netSold / totalDays) * 10) / 10;

  return {
    netSold,
    grossSold,
    returnedCount,
    transferredCount: Math.max(0, transferredCount),
    activeDays,
    totalDays,
    dailyAverage,
    staffBreakdown,
    seriesBreakdown,
    dailyBreakdown,
  };
}
