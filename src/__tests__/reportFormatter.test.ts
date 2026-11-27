import { describe, expect, it } from 'vitest';
import type { StockMovement, StockVariant } from '../types/inventory';
import {
  formatDailySalesReport,
  formatWhatsAppStockReport,
} from '../utils/reportFormatter';

describe('reportFormatter', () => {
  it('formats WhatsApp stock report with flagship models, storage tiers, color counts, and critical/out badges', () => {
    const variants: StockVariant[] = [
      {
        id: 'v-1',
        storeCode: 'TEKNOSA-SAMSUNG-01',
        series: 'S Serisi',
        model: 'Galaxy S26 Ultra',
        storage: '512 GB',
        colorName: 'Siyah',
        colorHex: '#1F2937',
        quantity: 12,
        minStock: 2,
        barcodes: ['8806095100188'],
        updatedAt: '2026-05-15T10:00:00.000Z',
        updatedBy: 'Sefa',
      },
      {
        id: 'v-2',
        storeCode: 'TEKNOSA-SAMSUNG-01',
        series: 'S Serisi',
        model: 'Galaxy S26 Ultra',
        storage: '512 GB',
        colorName: 'Mor',
        colorHex: '#A855F7',
        quantity: 1,
        minStock: 2,
        barcodes: ['8806095100171'],
        updatedAt: '2026-05-15T10:05:00.000Z',
        updatedBy: 'Gül',
      },
      {
        id: 'v-3',
        storeCode: 'TEKNOSA-SAMSUNG-01',
        series: 'S Serisi',
        model: 'Galaxy S26 Ultra',
        storage: '512 GB',
        colorName: 'Açık Mavi',
        colorHex: '#93C5FD',
        quantity: 0,
        minStock: 2,
        barcodes: ['8806095100201'],
        updatedAt: '2026-05-15T10:10:00.000Z',
        updatedBy: 'Sefa',
      },
      {
        id: 'v-4',
        storeCode: 'TEKNOSA-SAMSUNG-01',
        series: 'Z Serisi',
        model: 'Galaxy Z Fold7',
        storage: '256 GB',
        colorName: 'Gümüş',
        colorHex: '#CBD5E1',
        quantity: 5,
        minStock: 2,
        barcodes: ['8806095200018'],
        updatedAt: '2026-05-15T10:15:00.000Z',
        updatedBy: 'Gül',
      },
    ];

    const report = formatWhatsAppStockReport(variants);

    expect(report).toContain('Teknosa Samsung Standı — Güncel Stok Raporu');
    expect(report).toContain('Toplam: *18 adet* (4 varyant)');
    expect(report).toContain('⚠️ Kritik: 1 • ❌ Tükendi: 1');
    expect(report).toContain('*Galaxy S26 Ultra (512 GB)* — Toplam 13');
    expect(report).toContain('*Galaxy Z Fold7 (256 GB)* — Toplam 5');
    expect(report).toContain('Siyah: *12*');
    expect(report).toContain('Mor: *1* ⚠️ Kritik');
    expect(report).toContain('Açık Mavi: *0* ❌ TÜKENDİ');
    expect(report).toContain('Gümüş: *5*');
  });

  it('summarizes daily sales count and staff breakdown (Sefa & Gül), ignoring non-sales and other days', () => {
    const targetDay = new Date(2026, 4, 15, 16, 0, 0, 0);
    const todayMorning = new Date(2026, 4, 15, 10, 30, 0, 0).toISOString();
    const todayNoon = new Date(2026, 4, 15, 12, 45, 0, 0).toISOString();
    const todayAfternoon = new Date(2026, 4, 15, 15, 10, 0, 0).toISOString();
    const yesterday = new Date(2026, 4, 14, 18, 0, 0, 0).toISOString();

    const movements: StockMovement[] = [
      {
        id: 'm-1',
        storeCode: 'TEKNOSA-SAMSUNG-01',
        variantId: 'v-1',
        modelSnapshot: 'Galaxy S26 Ultra',
        storageSnapshot: '512 GB',
        colorSnapshot: 'Siyah',
        type: 'sale',
        delta: -1,
        prevQty: 12,
        newQty: 11,
        imeiNote: '354812091234567',
        staffName: 'Sefa',
        createdAt: todayAfternoon,
      },
      {
        id: 'm-2',
        storeCode: 'TEKNOSA-SAMSUNG-01',
        variantId: 'v-2',
        modelSnapshot: 'Galaxy S26',
        storageSnapshot: '256 GB',
        colorSnapshot: 'Açık Mavi',
        type: 'sale',
        delta: -1,
        prevQty: 11,
        newQty: 10,
        staffName: 'Gül',
        createdAt: todayNoon,
      },
      {
        id: 'm-3',
        storeCode: 'TEKNOSA-SAMSUNG-01',
        variantId: 'v-3',
        modelSnapshot: 'Galaxy A56 5G',
        storageSnapshot: '128 GB',
        colorSnapshot: 'Grafit',
        type: 'sale',
        delta: -1,
        prevQty: 9,
        newQty: 8,
        staffName: 'Sefa',
        createdAt: todayMorning,
      },
      {
        id: 'm-4',
        storeCode: 'TEKNOSA-SAMSUNG-01',
        variantId: 'v-1',
        modelSnapshot: 'Galaxy S26 Ultra',
        storageSnapshot: '512 GB',
        colorSnapshot: 'Siyah',
        type: 'restock',
        delta: 4,
        prevQty: 8,
        newQty: 12,
        staffName: 'Sefa',
        createdAt: todayMorning,
      },
      {
        id: 'm-5',
        storeCode: 'TEKNOSA-SAMSUNG-01',
        variantId: 'v-4',
        modelSnapshot: 'Galaxy Z Fold7',
        storageSnapshot: '256 GB',
        colorSnapshot: 'Siyah',
        type: 'sale',
        delta: -1,
        prevQty: 4,
        newQty: 3,
        staffName: 'Gül',
        createdAt: yesterday,
      },
    ];

    const summary = formatDailySalesReport(movements, targetDay);

    expect(summary).toContain('Samsung Standı Günlük Satış Özeti');
    expect(summary).toContain('Toplam Satılan: *3 adet*');
    expect(summary).toContain('• Sefa: *2 adet*');
    expect(summary).toContain('• Gül: *1 adet*');
    expect(summary).toContain('Galaxy S26 Ultra');
    expect(summary).toContain('[IMEI: ***4567]');
    expect(summary).not.toContain('354812091234567');
    expect(summary).not.toContain('Galaxy Z Fold7');
  });

  it('handles a zero-sales day cleanly', () => {
    const targetDay = new Date(2026, 4, 15, 16, 0, 0, 0);
    const movements: StockMovement[] = [
      {
        id: 'm-restock',
        storeCode: 'TEKNOSA-SAMSUNG-01',
        variantId: 'v-1',
        modelSnapshot: 'Galaxy S26 Ultra',
        storageSnapshot: '512 GB',
        colorSnapshot: 'Siyah',
        type: 'restock',
        delta: 2,
        prevQty: 10,
        newQty: 12,
        staffName: 'Sefa',
        createdAt: new Date(2026, 4, 15, 10, 0, 0, 0).toISOString(),
      },
    ];

    const emptyReport = formatDailySalesReport(movements, targetDay);
    expect(emptyReport).toContain('Bugün henüz satış kaydı bulunmuyor.');
    expect(formatDailySalesReport([], targetDay)).toContain('Bugün henüz satış kaydı bulunmuyor.');
  });

  it('excludes store transfers from net sales & staff counts and lists them under Mağaza Sevkleri', () => {
    const targetDay = new Date(2026, 4, 15, 17, 0, 0, 0);
    const movements: StockMovement[] = [
      {
        id: 'm-sale',
        storeCode: 'TEKNOSA-SAMSUNG-01',
        variantId: 'v-1',
        modelSnapshot: 'Galaxy S26 Ultra',
        storageSnapshot: '512 GB',
        colorSnapshot: 'Siyah',
        type: 'sale',
        delta: -1,
        prevQty: 10,
        newQty: 9,
        staffName: 'Sefa',
        createdAt: new Date(2026, 4, 15, 11, 0, 0, 0).toISOString(),
      },
      {
        id: 'm-transfer',
        storeCode: 'TEKNOSA-SAMSUNG-01',
        variantId: 'v-2',
        modelSnapshot: 'Galaxy A56 5G',
        storageSnapshot: '256 GB',
        colorSnapshot: 'Grafit',
        type: 'transfer',
        delta: -2,
        prevQty: 6,
        newQty: 4,
        staffName: 'Gül',
        note: 'İstinyePark şube sevki',
        createdAt: new Date(2026, 4, 15, 14, 0, 0, 0).toISOString(),
      },
    ];

    const summary = formatDailySalesReport(movements, targetDay);
    expect(summary).toContain('Toplam Satılan: *1 adet*');
    expect(summary).toContain('• Sefa: *1 adet*');
    expect(summary).not.toContain('• Gül: *2 adet*');
    expect(summary).toContain('Mağaza Sevkleri (2 adet — satışa dahil değildir)');
    expect(summary).toContain('İstinyePark şube sevki');

    const transferOnlySummary = formatDailySalesReport([movements[1]], targetDay);
    expect(transferOnlySummary).toContain('Toplam Satılan: *0 adet*');
    expect(transferOnlySummary).toContain('Mağaza Sevkleri (2 adet — satışa dahil değildir)');
  });

  it('includes formatted Teknosa prices in WhatsApp stock report only when includePrices is enabled', () => {
    const variants: StockVariant[] = [
      {
        id: 'v-p1',
        storeCode: 'TEKNOSA-SAMSUNG-01',
        series: 'S Serisi',
        model: 'Galaxy S26 Ultra',
        storage: '512 GB',
        colorName: 'Siyah',
        colorHex: '#1F2937',
        quantity: 4,
        minStock: 2,
        barcodes: [],
        teknosaPrice: 99999,
        updatedAt: '2026-05-15T10:00:00.000Z',
        updatedBy: 'Sefa',
      },
    ];

    expect(formatWhatsAppStockReport(variants)).not.toContain('₺99.999');
    expect(formatWhatsAppStockReport(variants, undefined, { includePrices: true })).toContain(
      '₺99.999'
    );
  });
});
