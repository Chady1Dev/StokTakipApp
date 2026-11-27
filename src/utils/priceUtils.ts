import { canonicalizeStorage } from '../data/samsungCatalog';
import { normalizeTurkish } from './colors';
import { normalizeModelName } from './noteParser';

export interface ParsedPriceEntry {
  model: string;
  storage?: string;
  price: number;
  rawLine: string;
}

const MAX_PRICE_TEXT_LENGTH = 50_000;
const MAX_PRICE_TRY = 9_999_999;

/**
 * Tam TL fiyatını Türkçe biçimde formatlar (ör. 89999 -> "₺89.999").
 */
export function formatTryPrice(price: number): string {
  const safe = Math.max(0, Math.round(price));
  return `₺${new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 }).format(safe)}`;
}

/**
 * Türkçe veya düz fiyat girdisini tam sayı TL'ye çevirir (ör. "₺89.999,00 TL" -> 89999).
 */
export function parseTryPriceInput(raw: string): number | null {
  let cleaned = raw
    .replace(/[₺]/g, '')
    .replace(/\b(tl|try)\b/gi, '')
    .trim();

  if (!cleaned) {
    return null;
  }

  // Boşlukları temizle (ör. "89 999")
  cleaned = cleaned.replace(/\s+/g, '');

  // Türkçe ondalık kısmı kaldır (",00" veya ",90")
  cleaned = cleaned.replace(/,(\d{1,2})$/, '');

  // Eğer binlik nokta yoksa ve sonunda ".00" gibi 1-2 haneli İngilizce ondalık varsa kaldır
  if (!cleaned.includes(',') && /^\d+\.\d{1,2}$/.test(cleaned)) {
    cleaned = cleaned.replace(/\.\d{1,2}$/, '');
  }

  // Türkçe binlik ayraçlarını kaldır
  cleaned = cleaned.replace(/\./g, '');

  if (!/^\d+$/.test(cleaned)) {
    return null;
  }

  const parsed = Number.parseInt(cleaned, 10);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > MAX_PRICE_TRY) {
    return null;
  }
  return parsed;
}

/**
 * Teknosa arama sayfası URL'sini üretir (Samsung ön ekini gerektiğinde ekler).
 */
export function buildTeknosaSearchUrl(
  model: string,
  storage?: string,
  colorName?: string
): string {
  const trimmedModel = model.trim();
  const baseQuery = /^samsung\b/i.test(trimmedModel)
    ? trimmedModel
    : `Samsung ${trimmedModel}`;
  const parts = [baseQuery];
  if (storage?.trim()) {
    parts.push(storage.trim());
  }
  if (colorName?.trim()) {
    parts.push(colorName.trim());
  }
  return `https://www.teknosa.com/arama/?s=${encodeURIComponent(parts.join(' '))}`;
}

/**
 * Fiyatın son güncellenme zamanını kısa Türkçe etikete çevirir.
 * 3 günden eski fiyatlar `isStale: true` ile doğrulama uyarısı verir.
 */
export function formatPriceFreshness(
  iso?: string
): { label: string; isStale: boolean } | null {
  if (!iso || !iso.trim()) {
    return null;
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targetStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayDiff = Math.round((todayStart.getTime() - targetStart.getTime()) / 86_400_000);

  if (dayDiff <= 0) {
    const timeStr = date.toLocaleTimeString('tr-TR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    return { label: `Bugün ${timeStr}`, isStale: false };
  }

  if (dayDiff <= 3) {
    const dateTimeStr = date.toLocaleString('tr-TR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
    return { label: dateTimeStr, isStale: false };
  }

  return {
    label: `${dayDiff} gün önce — doğrulayın`,
    isStale: true,
  };
}

/**
 * Yalnızca https://teknosa.com veya alt alan adlarına ait güvenli URL'leri kabul eder.
 */
export function sanitizeTeknosaUrl(raw?: string | null): string | undefined {
  if (typeof raw !== 'string') {
    return undefined;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return undefined;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return undefined;
    }
    const host = parsed.hostname.toLowerCase();
    if (host === 'teknosa.com' || host.endsWith('.teknosa.com')) {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/**
 * WhatsApp, Excel veya Teknosa metinlerinden yapıştırılan toplu fiyat listesini ayrıştırır.
 * Örnekler:
 *   "S26 Ultra 512 GB: 99.999 TL"
 *   "Galaxy A56 5G 256GB - 24.999 ₺"
 *   "Z Fold7 512\t109.999"
 */
export function parsePriceListText(text: string): ParsedPriceEntry[] {
  const bounded =
    text.length > MAX_PRICE_TEXT_LENGTH ? text.slice(0, MAX_PRICE_TEXT_LENGTH) : text;

  const lines = bounded
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-•*]\s*/, '').trim())
    .filter(Boolean);

  const deduped = new Map<string, ParsedPriceEntry>();

  for (const rawLine of lines) {
    // 1. Tab, ":", " - ", " – ", "—" veya "=" ile ayrılmış sağ taraftaki fiyatı yakalamayı dene
    let leftPart = '';
    let pricePart = '';

    const delimMatch = rawLine.match(/^(.+?)(?:\t+|[:=]|(?:\s[-–—]\s))\s*([₺]?\s*[\d.\s]+(?:,\d{1,2})?\s*(?:₺|TL|TRY)?)$/i);
    if (delimMatch) {
      leftPart = delimMatch[1].trim();
      pricePart = delimMatch[2].trim();
    } else {
      // Satır sonundaki fiyat belirtecini yakala (ör. "Galaxy A56 5G 256GB 24.999 ₺" veya "S26 49999")
      const trailingMatch = rawLine.match(
        /^(.+?)\s+([₺]?\s*\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?\s*(?:₺|TL|TRY)?|[₺]\s*\d+(?:,\d{1,2})?\s*(?:TL|TRY)?|\d{4,7}(?:,\d{1,2})?\s*(?:₺|TL|TRY)?|\d{1,3}(?:,\d{1,2})?\s*(?:₺|TL|TRY))$/i
      );
      if (trailingMatch) {
        leftPart = trailingMatch[1].trim();
        pricePart = trailingMatch[2].trim();
      }
    }

    if (!leftPart || !pricePart) {
      continue;
    }

    const hasCurrencyMarker = /(?:₺|\btl\b|\btry\b)/i.test(pricePart);
    const parsedPrice = parseTryPriceInput(pricePart);
    if (parsedPrice === null) {
      continue;
    }
    // Para birimi yoksa < 1000 sayıları depolama / model numarası sanmamak için yoksay
    if (!hasCurrencyMarker && parsedPrice < 1000) {
      continue;
    }

    // Sol taraftan opsiyonel depolamayı çıkar ("512 GB", "256", "1 TB")
    let modelRaw = leftPart;
    let storage: string | undefined;

    const storageMatch = leftPart.match(
      /(?:^|\s)((?:32|64|128|256|512)\s*(?:gb)?|1\s*tb|2\s*tb)\s*$/i
    );
    if (storageMatch && storageMatch.index !== undefined) {
      const candidateModel = leftPart.slice(0, storageMatch.index).trim();
      if (candidateModel) {
        modelRaw = candidateModel;
        const rawStorageToken = storageMatch[1].trim();
        const storageWithUnit = /(?:gb|tb)$/i.test(rawStorageToken)
          ? rawStorageToken
          : rawStorageToken === '1' || rawStorageToken === '2'
            ? `${rawStorageToken} TB`
            : `${rawStorageToken} GB`;
        storage = canonicalizeStorage(storageWithUnit) || storageWithUnit;
      }
    }

    const model = normalizeModelName(modelRaw);
    if (!model || model === 'Galaxy Model') {
      continue;
    }

    const key = `${normalizeTurkish(model)}::${normalizeTurkish(storage ?? '')}`;
    deduped.set(key, {
      model,
      storage,
      price: parsedPrice,
      rawLine,
    });
  }

  return Array.from(deduped.values());
}
