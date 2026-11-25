import type { StockMovement, StockVariant } from '../types/inventory';
import { canonicalizeModelName, canonicalizeStorage } from '../data/samsungCatalog';
import { normalizeTurkish } from './colors';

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
  storeName = 'Teknosa Samsung Standı'
): string {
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
    lines.push(`*${title}* — Toplam ${groupTotal}`);
    for (const v of items) {
      const badge =
        v.quantity === 0 ? ' ❌ TÜKENDİ' : v.quantity <= v.minStock ? ' ⚠️ Kritik' : '';
      lines.push(`  • ${sanitizeWhatsAppText(v.colorName)}: *${v.quantity}*${badge}`);
    }
    lines.push('');
  }

  return lines.join('\n').trim();
}

/**
 * Belirtilen günün net satış özetini WhatsApp paylaşımına uygun biçimde oluşturur.
 * İade/Geri Al (`return`) hareketleri günlük satış ve danışman netinden düşülür.
 */
export function formatDailySalesReport(
  movements: StockMovement[],
  date: Date = new Date()
): string {
  const dayMovements = movements.filter((m) => {
    if (m.type !== 'sale' && m.type !== 'return') {
      return false;
    }
    const created = new Date(m.createdAt);
    return !Number.isNaN(created.getTime()) && isSameCalendarDay(created, date);
  });

  const daySales = dayMovements.filter((m) => m.type === 'sale');
  const dayReturns = dayMovements.filter((m) => m.type === 'return');

  const grossSold = daySales.reduce((sum, m) => sum + Math.abs(m.delta), 0);
  const totalReturned = dayReturns.reduce((sum, m) => sum + Math.abs(m.delta), 0);
  const netSold = Math.max(0, grossSold - totalReturned);

  const dateStr = formatTrDateOnly(date);

  if (daySales.length === 0 || netSold === 0) {
    return `📊 *Samsung Standı Günlük Satış Özeti*\n📅 ${dateStr}\n\nBugün henüz satış kaydı bulunmuyor.`;
  }

  const byStaff = new Map<string, { displayName: string; net: number }>();
  for (const m of dayMovements) {
    const rawStaff = sanitizeWhatsAppText(m.staffName || 'Sistem') || 'Sistem';
    const key = rawStaff.toLocaleLowerCase('tr-TR');
    const prev = byStaff.get(key) ?? { displayName: rawStaff, net: 0 };
    const qty = Math.abs(m.delta);
    prev.net += m.type === 'sale' ? qty : -qty;
    byStaff.set(key, prev);
  }

  const lines: string[] = [
    `📊 *Samsung Standı Günlük Satış Özeti*`,
    `📅 ${dateStr}`,
    `✅ Toplam Satılan: *${netSold} adet*`,
    '',
    '*Danışman Dağılımı:*',
  ];

  for (const { displayName, net } of byStaff.values()) {
    if (net > 0) {
      lines.push(`• ${displayName}: *${net} adet*`);
    }
  }

  lines.push('', '*Satış Detayları:*');

  const sorted = [...daySales].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  for (const m of sorted) {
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

  return lines.join('\n');
}
