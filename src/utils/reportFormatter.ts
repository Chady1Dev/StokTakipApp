import type { StockMovement, StockVariant } from '../types/inventory';
import { canonicalizeModelName, canonicalizeStorage } from '../data/samsungCatalog';
import { normalizeTurkish } from './colors';
import { isReportMovement, isTransferReversal } from './movements';
import { formatTryPrice } from './priceUtils';
import type { PeriodSalesAnalytics } from './salesReportAnalytics';

function formatTrDateTime(date: Date): string {
  return date.toLocaleString('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatTrDateOnly(date: Date): string {
  return date.toLocaleDateString('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function isSameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * WhatsApp mesaj biçimlendirmesini ve satır sonu yapısını bozabilecek karakterleri temizler.
 */
export function sanitizeWhatsAppText(input: string): string {
  return input
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[*_~`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Paylaşılan raporlarda 15 haneli IMEI bilgisinin yalnızca son 4 hanesini gösterir.
 */
export function maskImei(imei: string): string {
  const clean = imei.replace(/[\s-]/g, '').trim();
  if (clean.length <= 4) {
    return sanitizeWhatsAppText(clean);
  }
  return `***${clean.slice(-4)}`;
}

/**
 * Mağaza stok durumunu WhatsApp paylaşımına uygun özet metin olarak biçimlendirir.
 */
export function formatWhatsAppStockReport(
  variants: StockVariant[],
  storeName = 'Teknosa Samsung Standı',
  options?: { includePrices?: boolean }
): string {
  const includePrices = Boolean(options?.includePrices);
  const nowStr = formatTrDateTime(new Date());
  const totalDevices = variants.reduce((sum, v) => sum + v.quantity, 0);
  const outCount = variants.filter((v) => v.quantity === 0).length;
  const lowCount = variants.filter((v) => v.quantity > 0 && v.quantity <= v.minStock).length;

  const grouped = new Map<string, { title: string; items: StockVariant[] }>();
  for (const variant of variants) {
    const model = sanitizeWhatsAppText(canonicalizeModelName(variant.model) || variant.model);
    const storage = sanitizeWhatsAppText(canonicalizeStorage(variant.storage) || variant.storage);
    const normKey = `${normalizeTurkish(model)}::${normalizeTurkish(storage)}`;
    const existing = grouped.get(normKey);
    if (existing) {
      existing.items.push(variant);
    } else {
      grouped.set(normKey, {
        title: `${model} (${storage})`,
        items: [variant],
      });
    }
  }

  const lines: string[] = [
    `📱 *${sanitizeWhatsAppText(storeName)} — Güncel Stok Raporu*`,
    `🕒 ${nowStr}`,
    `📦 Toplam: *${totalDevices} adet* (${variants.length} varyant)`,
  ];

  if (lowCount > 0 || outCount > 0) {
    lines.push(`⚠️ Kritik: ${lowCount} • ❌ Tükendi: ${outCount}`);
  }

  lines.push('');

  for (const { title, items } of grouped.values()) {
    const groupTotal = items.reduce((sum, v) => sum + v.quantity, 0);
    const pricedValues = items
      .map((v) => v.teknosaPrice)
      .filter((p): p is number => typeof p === 'number' && Number.isFinite(p) && p > 0);
    const allSameGroupPrice =
      includePrices &&
      pricedValues.length > 0 &&
      pricedValues.length === items.length &&
      pricedValues.every((p) => p === pricedValues[0]);
    const headerPriceSuffix = allSameGroupPrice ? ` • ${formatTryPrice(pricedValues[0])}` : '';

    lines.push(`*${title}* — Toplam ${groupTotal}${headerPriceSuffix}`);
    for (const v of items) {
      const badge =
        v.quantity === 0 ? ' ❌ TÜKENDİ' : v.quantity <= v.minStock ? ' ⚠️ Kritik' : '';
      const rowPriceSuffix =
        includePrices &&
        !allSameGroupPrice &&
        typeof v.teknosaPrice === 'number' &&
        v.teknosaPrice > 0
          ? ` (${formatTryPrice(v.teknosaPrice)})`
          : '';
      lines.push(
        `  • ${sanitizeWhatsAppText(v.colorName)}: *${v.quantity}*${rowPriceSuffix}${badge}`
      );
    }
    lines.push('');
  }

  return lines.join('\n').trim();
}

/**
 * Belirtilen günün net satış özetini (ve varsa ayrı mağaza sevklerini) WhatsApp paylaşımına uygun biçimde oluşturur.
 * İade/Geri Al (`return`) hareketleri günlük satış ve danışman netinden düşülür.
 * Mağaza sevkleri (`transfer`) satış toplamına ve danışman satışına dahil edilmez.
 */
export function formatDailySalesReport(
  movements: StockMovement[],
  date: Date = new Date()
): string {
  const dayMovements = movements.filter((m) => {
    if (!isReportMovement(m)) {
      return false;
    }
    const created = new Date(m.createdAt);
    return !Number.isNaN(created.getTime()) && isSameCalendarDay(created, date);
  });

  const daySales = dayMovements.filter((m) => m.type === 'sale');
  const dayReturns = dayMovements.filter((m) => m.type === 'return');
  const dayTransfers = dayMovements.filter((m) => m.type === 'transfer');

  const grossSold = daySales.reduce((sum, m) => sum + Math.abs(m.delta), 0);
  const totalReturned = dayReturns.reduce((sum, m) => sum + Math.abs(m.delta), 0);
  const netSold = Math.max(0, grossSold - totalReturned);
  const transfersUndone = dayMovements
    .filter(isTransferReversal)
    .reduce((sum, m) => sum + m.delta, 0);
  const totalTransferred = Math.max(
    0,
    dayTransfers.reduce((sum, m) => sum + Math.abs(m.delta), 0) - transfersUndone
  );

  const dateStr = formatTrDateOnly(date);

  if ((daySales.length === 0 || netSold === 0) && totalTransferred === 0) {
    return `📊 *Samsung Standı Günlük Satış Özeti*\n📅 ${dateStr}\n\nBugün henüz satış kaydı bulunmuyor.`;
  }

  const lines: string[] = [
    `📊 *Samsung Standı Günlük Satış Özeti*`,
    `📅 ${dateStr}`,
    `✅ Toplam Satılan: *${netSold} adet*`,
  ];

  if (netSold > 0) {
    const byStaff = new Map<string, { displayName: string; net: number }>();
    for (const m of dayMovements) {
      if (m.type !== 'sale' && m.type !== 'return') {
        continue;
      }
      const rawStaff = sanitizeWhatsAppText(m.staffName || 'Sistem') || 'Sistem';
      const key = rawStaff.toLocaleLowerCase('tr-TR');
      const prev = byStaff.get(key) ?? { displayName: rawStaff, net: 0 };
      const qty = Math.abs(m.delta);
      prev.net += m.type === 'sale' ? qty : -qty;
      byStaff.set(key, prev);
    }

    lines.push('', '*Danışman Dağılımı:*');
    for (const { displayName, net } of byStaff.values()) {
      if (net > 0) {
        lines.push(`• ${displayName}: *${net} adet*`);
      }
    }

    lines.push('', '*Satış Detayları:*');
    const sortedSales = [...daySales].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    for (const m of sortedSales) {
      const time = new Date(m.createdAt).toLocaleTimeString('tr-TR', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const qty = Math.abs(m.delta);
      const imeiPart = m.imeiNote ? ` [IMEI: ${maskImei(m.imeiNote)}]` : '';
      lines.push(
        `• ${time} — *${sanitizeWhatsAppText(m.modelSnapshot)}* ${sanitizeWhatsAppText(m.storageSnapshot)} ${sanitizeWhatsAppText(m.colorSnapshot)} (-${qty}) • ${sanitizeWhatsAppText(m.staffName)}${imeiPart}`
      );
    }
  } else {
    lines.push('', 'Bugün satış kaydı bulunmuyor.');
  }

  if (totalTransferred > 0) {
    lines.push('', `🚚 *Mağaza Sevkleri (${totalTransferred} adet — satışa dahil değildir):*`);
    const sortedTransfers = [...dayTransfers].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    for (const m of sortedTransfers) {
      const time = new Date(m.createdAt).toLocaleTimeString('tr-TR', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const qty = Math.abs(m.delta);
      const notePart = m.note ? ` (${sanitizeWhatsAppText(m.note)})` : '';
      lines.push(
        `• ${time} — *${sanitizeWhatsAppText(m.modelSnapshot)}* ${sanitizeWhatsAppText(m.storageSnapshot)} ${sanitizeWhatsAppText(m.colorSnapshot)} (-${qty}) • ${sanitizeWhatsAppText(m.staffName)}${notePart}`
      );
    }
    if (transfersUndone > 0) {
      lines.push(`↩️ Geri alınan sevk: ${transfersUndone} adet`);
    }
  }

  return lines.join('\n');
}

function escapeCsvCell(raw: string): string {
  const safeFormula = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  const cleaned = safeFormula.replace(/[\r\n]+/g, ' ').trim();
  if (/[;"\n]/.test(cleaned)) {
    return `"${cleaned.replace(/"/g, '""')}"`;
  }
  return cleaned;
}

/**
 * Seçili dönem ve seri bazlı satış analizini WhatsApp paylaşımına uygun metin olarak üretir.
 */
export function formatPeriodSalesReport(
  analytics: PeriodSalesAnalytics,
  options: {
    startDateLabel: string;
    endDateLabel: string;
    staffFilter?: string;
    seriesFilter?: string;
  }
): string {
  const periodLabel =
    options.startDateLabel === options.endDateLabel
      ? options.startDateLabel
      : `${options.startDateLabel} – ${options.endDateLabel}`;

  const lines: string[] = [
    '📊 *Samsung Standı Dönem Satış Raporu*',
    `📅 ${sanitizeWhatsAppText(periodLabel)}`,
  ];

  const filterParts: string[] = [];
  if (
    options.staffFilter &&
    options.staffFilter !== 'Tümü' &&
    options.staffFilter !== 'Tüm Danışmanlar'
  ) {
    filterParts.push(`Danışman: ${sanitizeWhatsAppText(options.staffFilter)}`);
  }
  if (options.seriesFilter && options.seriesFilter !== 'Tümü') {
    filterParts.push(`Seri: ${sanitizeWhatsAppText(options.seriesFilter)}`);
  }
  if (filterParts.length > 0) {
    lines.push(`🔎 ${filterParts.join(' • ')}`);
  }

  lines.push(
    `✅ Net Satış: *${analytics.netSold} adet* (Günlük Ort: ${analytics.dailyAverage})`
  );
  if (analytics.returnedCount > 0) {
    lines.push(`↩️ İade: ${analytics.returnedCount} adet (Brüt: ${analytics.grossSold})`);
  }
  if (analytics.transferredCount > 0) {
    lines.push(`🚚 Mağaza Sevki (Satış Hariç): ${analytics.transferredCount} adet`);
  }

  if (analytics.staffBreakdown.length > 0) {
    lines.push('', '*Danışman Dağılımı:*');
    for (const s of analytics.staffBreakdown) {
      lines.push(`• ${sanitizeWhatsAppText(s.staffName)}: *${s.netSold} adet*`);
    }
  }

  if (analytics.seriesBreakdown.length > 0) {
    lines.push('', '*Seri Bazlı Dağılım:*');
    for (const item of analytics.seriesBreakdown) {
      lines.push(`• *${item.series}*: ${item.netSold} adet (%${item.sharePercent})`);
      for (const m of item.models) {
        lines.push(`   - ${sanitizeWhatsAppText(m.model)}: ${m.netSold}`);
      }
    }
  } else {
    lines.push('', 'Seçili tarih aralığında net satış kaydı bulunmuyor.');
  }

  return lines.join('\n');
}

/**
 * Seçili dönem ve seri satış analizini Türkçe Excel uyumlu (UTF-8 BOM + `;`) CSV olarak üretir.
 */
export function formatPeriodSalesCsv(
  analytics: PeriodSalesAnalytics,
  options: { startDateLabel: string; endDateLabel: string }
): string {
  const periodLabel =
    options.startDateLabel === options.endDateLabel
      ? options.startDateLabel
      : `${options.startDateLabel} - ${options.endDateLabel}`;

  const rows: string[] = ['Dönem;Seri;Model;Net Satış (Adet);Seri Payı (%)'];

  for (const s of analytics.seriesBreakdown) {
    if (s.models.length > 0) {
      for (const m of s.models) {
        rows.push(
          [
            escapeCsvCell(periodLabel),
            escapeCsvCell(s.series),
            escapeCsvCell(m.model),
            String(m.netSold),
            String(s.sharePercent).replace('.', ','),
          ].join(';')
        );
      }
    } else {
      rows.push(
        [
          escapeCsvCell(periodLabel),
          escapeCsvCell(s.series),
          '-',
          String(s.netSold),
          String(s.sharePercent).replace('.', ','),
        ].join(';')
      );
    }
  }

  rows.push(
    [
      escapeCsvCell(periodLabel),
      'TOPLAM',
      'Net Satış',
      String(analytics.netSold),
      analytics.netSold > 0 ? '100' : '0',
    ].join(';')
  );

  if (analytics.transferredCount > 0) {
    rows.push(
      [
        escapeCsvCell(periodLabel),
        'BİLGİ',
        'Mağaza Sevki (Satış Hariç)',
        String(analytics.transferredCount),
        '0',
      ].join(';')
    );
  }

  return `\uFEFF${rows.join('\r\n')}`;
}
