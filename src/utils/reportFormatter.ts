import type { StockMovement, StockVariant } from '../types/inventory';
import { canonicalizeModelName, canonicalizeStorage } from '../data/samsungCatalog';
import { normalizeTurkish } from './colors';
import { formatTryPrice } from './priceUtils';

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
    if (m.type !== 'sale' && m.type !== 'return' && m.type !== 'transfer') {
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
  const totalTransferred = dayTransfers.reduce((sum, m) => sum + Math.abs(m.delta), 0);

  const dateStr = formatTrDateOnly(date);

  if ((daySales.length === 0 || netSold === 0) && dayTransfers.length === 0) {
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

  if (dayTransfers.length > 0) {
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
  }

  return lines.join('\n');
}
