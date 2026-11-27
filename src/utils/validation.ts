import type { MovementType, SeriesName, StockMovement, StockVariant } from '../types/inventory';
import { canonicalizeModelName, canonicalizeStorage } from '../data/samsungCatalog';
import { CRITICAL_STOCK_THRESHOLD } from '../data/seedData';
import { canonicalizeColorName, resolveColorHex } from './colors';
import { sanitizeTeknosaUrl } from './priceUtils';

const VALID_SERIES = new Set<SeriesName>([
  'S Serisi',
  'A Serisi',
  'Z Serisi',
  'Note Serisi',
  'M Serisi',
  'Diğer',
]);

const VALID_MOVEMENT_TYPES = new Set<MovementType>([
  'sale',
  'transfer',
  'restock',
  'adjust',
  'return',
  'init',
]);

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const MAX_BACKUP_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_BACKUP_RECORDS = 5000;

export function sanitizeNonNegativeInt(value: unknown, fallback = 0): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) {
    return fallback;
  }
  return Math.max(0, Math.floor(num));
}

export function sanitizeSignedInt(value: unknown, fallback = 0): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) {
    return fallback;
  }
  return Math.trunc(num);
}

function safeJsonParse(raw: string): unknown {
  return JSON.parse(raw, (key, val: unknown) => {
    if (DANGEROUS_KEYS.has(key)) {
      return undefined;
    }
    return val;
  });
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

export function validateAndSanitizeVariant(raw: unknown): StockVariant | null {
  if (!isPlainRecord(raw)) {
    return null;
  }
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const storeCode = typeof raw.storeCode === 'string' ? raw.storeCode.trim() : '';
  const rawModel = typeof raw.model === 'string' ? raw.model.trim() : '';
  const rawStorage = typeof raw.storage === 'string' ? raw.storage.trim() : '';
  const rawColorName = typeof raw.colorName === 'string' ? raw.colorName.trim() : '';

  if (!id || !rawModel || !rawStorage || !rawColorName) {
    return null;
  }

  const quantity =
    typeof raw.quantity === 'number' && Number.isFinite(raw.quantity) && raw.quantity >= 0
      ? Math.floor(raw.quantity)
      : null;
  if (quantity === null) {
    return null;
  }

  const minStock =
    raw.minStock === undefined
      ? CRITICAL_STOCK_THRESHOLD
      : typeof raw.minStock === 'number' && Number.isFinite(raw.minStock) && raw.minStock >= 0
        ? Math.floor(raw.minStock)
        : CRITICAL_STOCK_THRESHOLD;

  const series: SeriesName = VALID_SERIES.has(raw.series as SeriesName)
    ? (raw.series as SeriesName)
    : 'Diğer';

  const model = canonicalizeModelName(rawModel) || rawModel;
  const storage = canonicalizeStorage(rawStorage) || rawStorage;
  const colorName = canonicalizeColorName(rawColorName) || rawColorName;
  const colorHex =
    typeof raw.colorHex === 'string' && HEX_COLOR_RE.test(raw.colorHex.trim())
      ? raw.colorHex.trim()
      : resolveColorHex(colorName);

  const barcodes = Array.isArray(raw.barcodes)
    ? Array.from(
        new Set(
          raw.barcodes
            .filter((b): b is string => typeof b === 'string' && b.trim().length > 0)
            .map((b) => b.trim().replace(/[\s-]/g, ''))
        )
      )
    : [];

  const teknosaPrice =
    typeof raw.teknosaPrice === 'number' &&
    Number.isFinite(raw.teknosaPrice) &&
    raw.teknosaPrice >= 0
      ? Math.round(raw.teknosaPrice)
      : undefined;
  const teknosaUrl =
    typeof raw.teknosaUrl === 'string' ? sanitizeTeknosaUrl(raw.teknosaUrl) : undefined;
  const priceUpdatedAt =
    typeof raw.priceUpdatedAt === 'string' && raw.priceUpdatedAt.trim()
      ? raw.priceUpdatedAt.trim()
      : undefined;

  return {
    id,
    storeCode: storeCode || 'TEKNOSA-SAMSUNG-01',
    series,
    model,
    storage,
    colorName,
    colorHex,
    skuCode: typeof raw.skuCode === 'string' && raw.skuCode.trim() ? raw.skuCode.trim() : undefined,
    quantity,
    minStock,
    barcodes,
    ...(teknosaPrice !== undefined ? { teknosaPrice } : {}),
    ...(teknosaUrl ? { teknosaUrl } : {}),
    ...(priceUpdatedAt ? { priceUpdatedAt } : {}),
    updatedAt:
      typeof raw.updatedAt === 'string' && raw.updatedAt.trim()
        ? raw.updatedAt
        : new Date().toISOString(),
    updatedBy:
      typeof raw.updatedBy === 'string' && raw.updatedBy.trim() ? raw.updatedBy.trim() : 'Sistem',
  };
}

export function validateAndSanitizeMovement(raw: unknown): StockMovement | null {
  if (!isPlainRecord(raw)) {
    return null;
  }
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const modelSnapshot = typeof raw.modelSnapshot === 'string' ? raw.modelSnapshot.trim() : '';
  const storageSnapshot =
    typeof raw.storageSnapshot === 'string' ? raw.storageSnapshot.trim() : '';
  const colorSnapshot = typeof raw.colorSnapshot === 'string' ? raw.colorSnapshot.trim() : '';
  const type = raw.type as MovementType;

  if (
    !id ||
    !modelSnapshot ||
    !storageSnapshot ||
    !colorSnapshot ||
    !VALID_MOVEMENT_TYPES.has(type)
  ) {
    return null;
  }

  const prevQty =
    typeof raw.prevQty === 'number' && Number.isFinite(raw.prevQty) && raw.prevQty >= 0
      ? Math.floor(raw.prevQty)
      : 0;
  const newQty =
    typeof raw.newQty === 'number' && Number.isFinite(raw.newQty) && raw.newQty >= 0
      ? Math.floor(raw.newQty)
      : 0;
  const delta =
    typeof raw.delta === 'number' && Number.isFinite(raw.delta) ? Math.trunc(raw.delta) : 0;

  return {
    id,
    storeCode:
      typeof raw.storeCode === 'string' && raw.storeCode.trim()
        ? raw.storeCode.trim()
        : 'TEKNOSA-SAMSUNG-01',
    variantId: typeof raw.variantId === 'string' && raw.variantId.trim() ? raw.variantId : null,
    modelSnapshot,
    storageSnapshot,
    colorSnapshot,
    type,
    delta,
    prevQty,
    newQty,
    barcodeUsed:
      typeof raw.barcodeUsed === 'string' && raw.barcodeUsed.trim()
        ? raw.barcodeUsed.trim()
        : undefined,
    imeiNote:
      typeof raw.imeiNote === 'string' && raw.imeiNote.trim() ? raw.imeiNote.trim() : undefined,
    staffName:
      typeof raw.staffName === 'string' && raw.staffName.trim() ? raw.staffName.trim() : 'Sistem',
    note: typeof raw.note === 'string' && raw.note.trim() ? raw.note.trim() : undefined,
    createdAt:
      typeof raw.createdAt === 'string' && raw.createdAt.trim()
        ? raw.createdAt
        : new Date().toISOString(),
  };
}

export function sanitizeStoredVariants(raw: unknown): StockVariant[] | null {
  if (!Array.isArray(raw)) {
    return null;
  }
  const result: StockVariant[] = [];
  for (const item of raw) {
    const clean = validateAndSanitizeVariant(item);
    if (clean) {
      result.push(clean);
    }
  }
  return result;
}

export function sanitizeStoredMovements(raw: unknown): StockMovement[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const result: StockMovement[] = [];
  for (const item of raw) {
    const clean = validateAndSanitizeMovement(item);
    if (clean) {
      result.push(clean);
    }
  }
  return result;
}

export function validateBackupPayload(
  jsonText: string
):
  | { ok: true; variants: StockVariant[]; movements: StockMovement[] }
  | { ok: false; message: string } {
  if (jsonText.length > MAX_BACKUP_FILE_BYTES) {
    return { ok: false, message: 'Yedek dosyası çok büyük (en fazla 2 MB).' };
  }

  let parsed: unknown;
  try {
    parsed = safeJsonParse(jsonText);
  } catch {
    return { ok: false, message: 'JSON formatı ayrıştırılamadı.' };
  }

  if (!isPlainRecord(parsed) || !Array.isArray(parsed.variants)) {
    return { ok: false, message: 'Geçersiz yedek dosyası: variants dizisi bulunamadı.' };
  }

  if (parsed.variants.length > MAX_BACKUP_RECORDS) {
    return {
      ok: false,
      message: `Yedek dosyası çok fazla varyant içeriyor (en fazla ${MAX_BACKUP_RECORDS}).`,
    };
  }

  const variants: StockVariant[] = [];
  for (let i = 0; i < parsed.variants.length; i += 1) {
    const clean = validateAndSanitizeVariant(parsed.variants[i]);
    if (!clean) {
      return {
        ok: false,
        message: `Geçersiz yedek dosyası: ${i + 1}. varyant kaydı hatalı veya eksik.`,
      };
    }
    variants.push(clean);
  }

  const rawMovements = parsed.movements;
  if (rawMovements !== undefined && !Array.isArray(rawMovements)) {
    return { ok: false, message: 'Geçersiz yedek dosyası: movements alanı dizi olmalıdır.' };
  }

  const movements: StockMovement[] = [];
  if (Array.isArray(rawMovements)) {
    if (rawMovements.length > MAX_BACKUP_RECORDS) {
      return {
        ok: false,
        message: `Yedek dosyası çok fazla hareket içeriyor (en fazla ${MAX_BACKUP_RECORDS}).`,
      };
    }
    for (let i = 0; i < rawMovements.length; i += 1) {
      const clean = validateAndSanitizeMovement(rawMovements[i]);
      if (!clean) {
        return {
          ok: false,
          message: `Geçersiz yedek dosyası: ${i + 1}. hareket kaydı hatalı.`,
        };
      }
      movements.push(clean);
    }
  }

  return { ok: true, variants, movements };
}
