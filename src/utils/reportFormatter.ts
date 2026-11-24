import type { StockMovement, StockVariant } from '../types/inventory';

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

  const grouped = new Map<string, StockVariant[]>();
  for (const variant of variants) {
    const key = `${variant.model} (${variant.storage})`;
    const list = grouped.get(key) ?? [];
    list.push(variant);
    grouped.set(key, list);
  }

  const lines: string[] = [
    `📱 *${storeName} — Güncel Stok Raporu*`,
    `🕒 ${nowStr}`,
    `📦 Toplam: *${totalDevices} adet* (${variants.length} varyant)`,
  ];

  if (lowCount > 0 || outCount > 0) {
    lines.push(`⚠️ Kritik: ${lowCount} • ❌ Tükendi: ${outCount}`);
  }

  lines.push('');

  for (const [groupTitle, groupVariants] of grouped.entries()) {
    const groupTotal = groupVariants.reduce((sum, v) => sum + v.quantity, 0);
    lines.push(`*${groupTitle}* — Toplam ${groupTotal}`);
    for (const v of groupVariants) {
      const badge =
        v.quantity === 0 ? ' ❌ TÜKENDİ' : v.quantity <= v.minStock ? ' ⚠️ Kritik' : '';
      lines.push(`  • ${v.colorName}: *${v.quantity}*${badge}`);
    }
    lines.push('');
  }

  return lines.join('\n').trim();
}

/**
 * Belirtilen günün satış özetini WhatsApp paylaşımına uygun biçimde oluşturur.
 */
export function formatDailySalesReport(
  movements: StockMovement[],
  date: Date = new Date()
): string {
  const daySales = movements.filter((m) => {
    if (m.type !== 'sale') {
      return false;
    }
    const created = new Date(m.createdAt);
    return !Number.isNaN(created.getTime()) && isSameCalendarDay(created, date);
  });

  const dateStr = formatTrDateOnly(date);

  if (daySales.length === 0) {
    return `📊 *Samsung Standı Günlük Satış Özeti*\n📅 ${dateStr}\n\nBugün henüz satış kaydı bulunmuyor.`;
  }

  const totalSold = daySales.reduce((sum, m) => sum + Math.abs(m.delta), 0);

  const byStaff = new Map<string, number>();
  for (const m of daySales) {
    const staff = m.staffName || 'Sistem';
    byStaff.set(staff, (byStaff.get(staff) ?? 0) + Math.abs(m.delta));
  }

  const lines: string[] = [
    `📊 *Samsung Standı Günlük Satış Özeti*`,
    `📅 ${dateStr}`,
    `✅ Toplam Satılan: *${totalSold} adet*`,
    '',
    '*Danışman Dağılımı:*',
  ];

  for (const [staff, count] of byStaff.entries()) {
    lines.push(`• ${staff}: *${count} adet*`);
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
    const imeiPart = m.imeiNote ? ` [IMEI: ${m.imeiNote}]` : '';
    lines.push(
      `• ${time} — *${m.modelSnapshot}* ${m.storageSnapshot} ${m.colorSnapshot} (-${qty}) • ${m.staffName}${imeiPart}`
    );
  }

  return lines.join('\n');
}
