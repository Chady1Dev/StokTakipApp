import { describe, expect, it } from 'vitest';
import type { StockMovement, StockVariant } from '../types/inventory';
import { formatPeriodSalesCsv, formatPeriodSalesReport } from '../utils/reportFormatter';
import { computePeriodSalesReport } from '../utils/salesReportAnalytics';

function makeVariant(overrides: Partial<StockVariant> & Pick<StockVariant, 'id' | 'series' | 'model'>): StockVariant {
  return {
    storeCode: 'TEKNOSA-SAMSUNG-01',
    storage: '256 GB',
    colorName: 'Siyah',
    colorHex: '#1F2937',
    quantity: 5,
    minStock: 2,
    barcodes: [],
    updatedAt: '2026-11-20T10:00:00.000Z',
    updatedBy: 'Sefa',
    ...overrides,
  };
}

function makeMovement(
  overrides: Partial<StockMovement> &
    Pick<StockMovement, 'id' | 'modelSnapshot' | 'type' | 'delta' | 'staffName' | 'createdAt'>
): StockMovement {
  return {
    storeCode: 'TEKNOSA-SAMSUNG-01',
    variantId: null,
    storageSnapshot: '256 GB',
    colorSnapshot: 'Siyah',
    prevQty: 5,
    newQty: 4,
    ...overrides,
  };
}

describe('salesReportAnalytics & period report formatters', () => {
  const variants: StockVariant[] = [
    makeVariant({ id: 'v-s26', series: 'S Serisi', model: 'Galaxy S26 Ultra' }),
    makeVariant({ id: 'v-a56', series: 'A Serisi', model: 'Galaxy A56 5G' }),
    makeVariant({ id: 'v-z7', series: 'Z Serisi', model: 'Galaxy Z Fold7' }),
    makeVariant({ id: 'v-other', series: 'Diğer', model: 'Galaxy Watch7' }),
  ];

  const day1Start = new Date(2026, 10, 10, 10, 0, 0, 0).toISOString();
  const day1Noon = new Date(2026, 10, 10, 13, 30, 0, 0).toISOString();
  const day2Morning = new Date(2026, 10, 11, 9, 15, 0, 0).toISOString();
  const day3Afternoon = new Date(2026, 10, 12, 16, 45, 0, 0).toISOString();
  const outOfRange = new Date(2026, 10, 15, 12, 0, 0, 0).toISOString();

  const movements: StockMovement[] = [
    // S Serisi: 3 satış - 1 iade = 2 net (Sefa 2, Gül 0 net -> Gül 1 satış - 1 iade)
    makeMovement({
      id: 'm-1',
      variantId: 'v-s26',
      modelSnapshot: 'Galaxy S26 Ultra',
      type: 'sale',
      delta: -2,
      staffName: 'Sefa',
      createdAt: day1Start,
    }),
    makeMovement({
      id: 'm-2',
      variantId: 'v-s26',
      modelSnapshot: 'Galaxy S26 Ultra',
      type: 'sale',
      delta: -1,
      staffName: 'Gül',
      createdAt: day1Noon,
    }),
    makeMovement({
      id: 'm-3',
      variantId: 'v-s26',
      modelSnapshot: 'Galaxy S26 Ultra',
      type: 'return',
      delta: 1,
      staffName: 'Gül',
      createdAt: day2Morning,
    }),
    // A Serisi: 2 satış
    makeMovement({
      id: 'm-4',
      variantId: 'v-a56',
      modelSnapshot: 'Galaxy A56 5G',
      type: 'sale',
      delta: -2,
      staffName: 'Gül',
      createdAt: day2Morning,
    }),
    // Z Serisi: 1 satış
    makeMovement({
      id: 'm-5',
      variantId: 'v-z7',
      modelSnapshot: 'Galaxy Z Fold7',
      type: 'sale',
      delta: -1,
      staffName: 'Sefa',
      createdAt: day3Afternoon,
    }),
    // Note Serisi & M Serisi (silinmiş varyant -> variantId: null, inferSeriesFromModel fallback!)
    makeMovement({
      id: 'm-6',
      variantId: null,
      modelSnapshot: 'Galaxy Note 20 Ultra',
      type: 'sale',
      delta: -1,
      staffName: 'Sefa',
      createdAt: day3Afternoon,
    }),
    makeMovement({
      id: 'm-7',
      variantId: null,
      modelSnapshot: 'Galaxy M52 5G',
      type: 'sale',
      delta: -1,
      staffName: 'Gül',
      createdAt: day3Afternoon,
    }),
    // Diğer serisi (variant lookup üzerinden)
    makeMovement({
      id: 'm-8',
      variantId: 'v-other',
      modelSnapshot: 'Galaxy Watch7',
      type: 'sale',
      delta: -1,
      staffName: 'Sefa',
      createdAt: day3Afternoon,
    }),
    // Sevk (transfer): satışa, seriye ve danışmana dahil edilmemeli; sadece transferredCount'a yazılmalı
    makeMovement({
      id: 'm-transfer',
      variantId: 'v-a56',
      modelSnapshot: 'Galaxy A56 5G',
      type: 'transfer',
      delta: -4,
      staffName: 'Gül',
      createdAt: day2Morning,
    }),
    // Restock & Init: raporda yoksayılmalı
    makeMovement({
      id: 'm-restock',
      variantId: 'v-s26',
      modelSnapshot: 'Galaxy S26 Ultra',
      type: 'restock',
      delta: 10,
      staffName: 'Sefa',
      createdAt: day1Start,
    }),
    // Tarih aralığı dışı
    makeMovement({
      id: 'm-outside',
      variantId: 'v-s26',
      modelSnapshot: 'Galaxy S26 Ultra',
      type: 'sale',
      delta: -5,
      staffName: 'Sefa',
      createdAt: outOfRange,
    }),
  ];

  it('classifies all 6 series, computes net sales/shares, excludes transfers, and respects date boundaries', () => {
    const startDate = new Date(2026, 10, 10);
    const endDate = new Date(2026, 10, 12);
    const report = computePeriodSalesReport(movements, variants, { startDate, endDate });

    // Brüt: 2 + 1 + 2 + 1 + 1 + 1 + 1 = 9, İade: 1 -> Net: 8, Sevk: 4
    expect(report.grossSold).toBe(9);
    expect(report.returnedCount).toBe(1);
    expect(report.netSold).toBe(8);
    expect(report.transferredCount).toBe(4);
    expect(report.totalDays).toBe(3);
    expect(report.activeDays).toBe(3);
    expect(report.dailyAverage).toBe(2.7);

    // Tüm 6 seri doğru sınıflandırılmış olmalı (silinmiş Note/M dahil)
    expect(report.seriesBreakdown.map((s) => s.series)).toEqual([
      'S Serisi',
      'A Serisi',
      'Z Serisi',
      'Note Serisi',
      'M Serisi',
      'Diğer',
    ]);

    const sSeries = report.seriesBreakdown.find((s) => s.series === 'S Serisi')!;
    expect(sSeries.netSold).toBe(2);
    expect(sSeries.grossSold).toBe(3);
    expect(sSeries.returnedCount).toBe(1);
    expect(sSeries.sharePercent).toBe(25);
    expect(sSeries.models).toEqual([{ model: 'Galaxy S26 Ultra', netSold: 2 }]);
    expect(sSeries.byStaff).toEqual([{ staffName: 'Sefa', netSold: 2 }]);

    const aSeries = report.seriesBreakdown.find((s) => s.series === 'A Serisi')!;
    // Sevk (-4) A Serisi satışına kesinlikle eklenmemeli
    expect(aSeries.netSold).toBe(2);

    // Danışman netleri: Sefa = 2+1+1+1 = 5, Gül = 1-1+2+1 = 3 (4 sevk hariç)
    expect(report.staffBreakdown).toEqual([
      expect.objectContaining({ staffName: 'Sefa', netSold: 5 }),
      expect.objectContaining({ staffName: 'Gül', netSold: 3 }),
    ]);

    // Günlük kırılım yeniden eskiye sıralı olmalı ve 11.11'de +4 sevk içermeli
    expect(report.dailyBreakdown).toHaveLength(3);
    const nov11 = report.dailyBreakdown.find((d) => d.dateKey === '2026-11-11')!;
    expect(nov11.netSold).toBe(1); // +2 A56 sale - 1 S26 return
    expect(nov11.transferredCount).toBe(4);
  });

  it('supports staffFilter, seriesFilter, and swapped start/end dates', () => {
    const startDate = new Date(2026, 10, 12);
    const endDate = new Date(2026, 10, 10);

    const gülReport = computePeriodSalesReport(movements, variants, {
      startDate,
      endDate,
      staffFilter: 'Gül',
    });
    expect(gülReport.netSold).toBe(3);
    expect(gülReport.transferredCount).toBe(4);
    expect(gülReport.staffBreakdown).toEqual([
      expect.objectContaining({ staffName: 'Gül', netSold: 3 }),
    ]);

    const aOnlyReport = computePeriodSalesReport(movements, variants, {
      startDate,
      endDate,
      seriesFilter: 'A Serisi',
    });
    expect(aOnlyReport.netSold).toBe(2);
    expect(aOnlyReport.transferredCount).toBe(4);
    expect(aOnlyReport.seriesBreakdown).toHaveLength(1);
    expect(aOnlyReport.seriesBreakdown[0].series).toBe('A Serisi');
  });

  it('formats WhatsApp period summary and Excel CSV safely with UTF-8 BOM and formula-injection escaping', () => {
    const startDate = new Date(2026, 10, 10);
    const endDate = new Date(2026, 10, 12);
    const analytics = computePeriodSalesReport(movements, variants, { startDate, endDate });

    const text = formatPeriodSalesReport(analytics, {
      startDateLabel: '10.11.2026',
      endDateLabel: '12.11.2026',
      staffFilter: 'Tüm Danışmanlar',
      seriesFilter: 'Tümü',
    });
    expect(text).toContain('Samsung Standı Dönem Satış Raporu');
    expect(text).toContain('10.11.2026 – 12.11.2026');
    expect(text).toContain('Net Satış: *8 adet*');
    expect(text).toContain('Mağaza Sevki (Satış Hariç): 4 adet');
    expect(text).toContain('*S Serisi*: 2 adet (%25)');

    // Formula-injection güvenli CSV testi (=SUM(...) model adıyla)
    const formulaAnalytics = computePeriodSalesReport(
      [
        makeMovement({
          id: 'm-f',
          modelSnapshot: '=CMD|calc',
          type: 'sale',
          delta: -1,
          staffName: 'Sefa',
          createdAt: day1Start,
        }),
      ],
      [],
      { startDate, endDate }
    );
    const csv = formatPeriodSalesCsv(formulaAnalytics, {
      startDateLabel: '10.11.2026',
      endDateLabel: '12.11.2026',
    });

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Dönem;Seri;Model;Net Satış (Adet);Seri Payı (%)');
    expect(csv).toContain("'=CMD|calc");
    expect(csv).toContain(';100');

    const emptyText = formatPeriodSalesReport(
      computePeriodSalesReport([], variants, { startDate, endDate }),
      { startDateLabel: '10.11.2026', endDateLabel: '10.11.2026' }
    );
    expect(emptyText).toContain('Seçili tarih aralığında net satış kaydı bulunmuyor.');
  });
});
