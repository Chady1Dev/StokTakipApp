import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type {
  CloudConfig,
  MemberRole,
  MemberStatus,
  MonthlyTargetConfig,
  MovementType,
  OnlinePeer,
  SeriesName,
  StockMovement,
  StockVariant,
  StoreMemberProfile,
  SyncStatus,
} from '../types/inventory';
import { DEFAULT_STORE_CODE } from '../data/seedData';
import {
  sanitizeCommissionRates,
  sanitizeCommissionTiersByCategory,
} from '../data/commissionConfig';
import { normalizeTurkish } from '../utils/colors';
import { isReportMovement } from '../utils/movements';
import { sanitizeTeknosaUrl } from '../utils/priceUtils';

export interface CloudAuthUser {
  id: string;
  email: string;
  fullName?: string;
}

interface StoreMemberRow {
  user_id: string;
  email: string;
  full_name: string | null;
  staff_name: string | null;
  store_code: string;
  role: string;
  status: string;
  auth_provider: string;
  created_at: string;
  updated_at: string;
  approved_at: string | null;
  approved_by: string | null;
}

function rowToStoreMember(row: StoreMemberRow): StoreMemberProfile {
  const role: MemberRole = row.role === 'super_admin' ? 'super_admin' : 'member';
  const status: MemberStatus =
    row.status === 'approved' ||
    row.status === 'rejected' ||
    row.status === 'disabled'
      ? row.status
      : 'pending';
  return {
    userId: row.user_id,
    email: row.email,
    ...(row.full_name ? { fullName: row.full_name } : {}),
    ...(row.staff_name ? { staffName: row.staff_name } : {}),
    storeCode: row.store_code || DEFAULT_STORE_CODE,
    role,
    status,
    authProvider: row.auth_provider || 'email',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...(row.approved_at ? { approvedAt: row.approved_at } : {}),
    ...(row.approved_by ? { approvedBy: row.approved_by } : {}),
  };
}

function extractUserFullName(
  userMetadata?: Record<string, unknown> | null
): string | undefined {
  if (!userMetadata) {
    return undefined;
  }
  const raw =
    typeof userMetadata.full_name === 'string'
      ? userMetadata.full_name
      : typeof userMetadata.name === 'string'
        ? userMetadata.name
        : '';
  const clean = raw.trim();
  return clean || undefined;
}

interface StockVariantRow {
  id: string;
  store_code: string;
  series: string;
  model: string;
  storage: string;
  color_name: string;
  color_hex: string;
  sku_code: string | null;
  quantity: number;
  min_stock: number;
  barcodes: string[] | null;
  teknosa_price?: number | null;
  teknosa_url?: string | null;
  price_updated_at?: string | null;
  updated_at: string;
  updated_by: string;
}

interface StockMovementRow {
  id: string;
  store_code: string;
  variant_id: string | null;
  model_snapshot: string;
  storage_snapshot: string;
  color_snapshot: string;
  type: MovementType;
  delta: number;
  prev_qty: number;
  new_qty: number;
  barcode_used: string | null;
  imei_note: string | null;
  staff_name: string;
  note: string | null;
  created_at: string;
}

interface AdjustRpcResult {
  variant: StockVariantRow;
  movement: StockMovementRow;
}

export interface StoreRealtimeCallbacks {
  onVariantChange: (
    eventType: 'INSERT' | 'UPDATE' | 'DELETE',
    variant: StockVariant | null,
    oldId?: string
  ) => void;
  onMovementInsert: (movement: StockMovement) => void;
  onPresenceSync: (peers: OnlinePeer[]) => void;
  onStatusChange: (state: SyncStatus['state'], errorMessage?: string) => void;
}

const VALID_SERIES: SeriesName[] = [
  'S Serisi',
  'A Serisi',
  'Z Serisi',
  'Note Serisi',
  'M Serisi',
  'Diğer',
];

function normalizeSeries(value: string): SeriesName {
  return VALID_SERIES.includes(value as SeriesName) ? (value as SeriesName) : 'Diğer';
}

export function rowToVariant(row: StockVariantRow): StockVariant {
  const teknosaPrice =
    typeof row.teknosa_price === 'number' &&
    Number.isFinite(row.teknosa_price) &&
    row.teknosa_price >= 0
      ? Math.round(row.teknosa_price)
      : undefined;
  const teknosaUrl = sanitizeTeknosaUrl(row.teknosa_url);
  const priceUpdatedAt =
    typeof row.price_updated_at === 'string' && row.price_updated_at.trim()
      ? row.price_updated_at.trim()
      : undefined;

  return {
    id: row.id,
    storeCode: row.store_code,
    series: normalizeSeries(row.series),
    model: row.model,
    storage: row.storage,
    colorName: row.color_name,
    colorHex: row.color_hex,
    skuCode: row.sku_code ?? undefined,
    quantity: row.quantity,
    minStock: row.min_stock,
    barcodes: Array.isArray(row.barcodes) ? row.barcodes : [],
    ...(teknosaPrice !== undefined ? { teknosaPrice } : {}),
    ...(teknosaUrl ? { teknosaUrl } : {}),
    ...(priceUpdatedAt ? { priceUpdatedAt } : {}),
    updatedAt: row.updated_at,
    updatedBy: row.updated_by,
  };
}

export function variantToRow(variant: StockVariant): StockVariantRow {
  const row: StockVariantRow = {
    id: variant.id,
    store_code: variant.storeCode,
    series: variant.series,
    model: variant.model,
    storage: variant.storage,
    color_name: variant.colorName,
    color_hex: variant.colorHex,
    sku_code: variant.skuCode ?? null,
    quantity: variant.quantity,
    min_stock: variant.minStock,
    barcodes: variant.barcodes,
    updated_at: variant.updatedAt,
    updated_by: variant.updatedBy,
  };
  if (
    variant.teknosaPrice !== undefined ||
    variant.teknosaUrl !== undefined ||
    variant.priceUpdatedAt !== undefined
  ) {
    row.teknosa_price = variant.teknosaPrice ?? null;
    row.teknosa_url = sanitizeTeknosaUrl(variant.teknosaUrl) ?? null;
    row.price_updated_at = variant.priceUpdatedAt ?? null;
  }
  return row;
}

export function rowToMovement(row: StockMovementRow): StockMovement {
  return {
    id: row.id,
    storeCode: row.store_code,
    variantId: row.variant_id,
    modelSnapshot: row.model_snapshot,
    storageSnapshot: row.storage_snapshot,
    colorSnapshot: row.color_snapshot,
    type: row.type,
    delta: row.delta,
    prevQty: row.prev_qty,
    newQty: row.new_qty,
    barcodeUsed: row.barcode_used ?? undefined,
    imeiNote: row.imei_note ?? undefined,
    staffName: row.staff_name,
    note: row.note ?? undefined,
    createdAt: row.created_at,
  };
}

export function movementToRow(movement: StockMovement): StockMovementRow {
  return {
    id: movement.id,
    store_code: movement.storeCode,
    variant_id: movement.variantId,
    model_snapshot: movement.modelSnapshot,
    storage_snapshot: movement.storageSnapshot,
    color_snapshot: movement.colorSnapshot,
    type: movement.type,
    delta: movement.delta,
    prev_qty: movement.prevQty,
    new_qty: movement.newQty,
    barcode_used: movement.barcodeUsed ?? null,
    imei_note: movement.imeiNote ?? null,
    staff_name: movement.staffName,
    note: movement.note ?? null,
    created_at: movement.createdAt,
  };
}

export const MISSING_TABLE_TR_MESSAGE =
  "Supabase projesi erişilebilir ancak tablolar henüz oluşturulmamış. Aşağıdaki SQL şemasını kopyalayıp Supabase SQL Editor'da çalıştırdıktan sonra tekrar deneyin.";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class SyncServiceError extends Error {
  code?: string;
  status?: number;
  details?: string;
  retryable: boolean;

  constructor(
    message: string,
    options?: {
      code?: string;
      status?: number;
      details?: string;
      retryable?: boolean;
    }
  ) {
    super(message);
    this.name = 'SyncServiceError';
    this.code = options?.code;
    this.status = options?.status;
    this.details = options?.details;
    this.retryable = options?.retryable ?? true;
  }
}

export function isRetryableSyncError(err: unknown): boolean {
  if (err instanceof SyncServiceError) {
    return err.retryable;
  }

  const nonRetryablePattern =
    /Yetersiz stok|Varyant bulunamadı|Mağaza kodu boş|Varyant kimliği|Geçersiz (stok|hareket)|Satış işlemi|Sevk işlemi|Satış veya sevk|Stok girişi|duplicate key|violates (unique|check) constraint|Secret key tarayıcıda kullanılmaz|zorunludur/i;

  if (err && typeof err === 'object') {
    const e = err as { code?: string; status?: number; message?: string; details?: string };
    const code = String(e.code ?? '').toUpperCase();
    const status = typeof e.status === 'number' ? e.status : undefined;
    const combined = `${e.message ?? ''} ${e.details ?? ''}`;

    if (
      code === 'P0001' ||
      /^22\w{3}$/.test(code) ||
      /^23\w{3}$/.test(code) ||
      code === '42501' ||
      code === '42703' ||
      code === '42P01' ||
      code === 'PGRST204' ||
      code === 'PGRST205' ||
      code === 'PGRST116'
    ) {
      return false;
    }

    if (status !== undefined && status >= 400 && status < 500 && status !== 408 && status !== 429) {
      return false;
    }

    if (nonRetryablePattern.test(combined)) {
      return false;
    }
  }

  if (err instanceof Error && nonRetryablePattern.test(err.message)) {
    return false;
  }

  return true;
}

function toSyncError(
  contextMessage: string,
  err: { code?: string; status?: number; message?: string; details?: string }
): SyncServiceError {
  if (isMissingTableError(err)) {
    return new SyncServiceError(MISSING_TABLE_TR_MESSAGE, {
      code: err.code ?? 'PGRST205',
      status: err.status ?? 404,
      details: err.details,
      retryable: false,
    });
  }

  const rawMessage = err.message ?? 'Bilinmeyen senkronizasyon hatası';
  const retryable = isRetryableSyncError(err);
  return new SyncServiceError(`${contextMessage}: ${rawMessage}`, {
    code: err.code,
    status: err.status,
    details: err.details,
    retryable,
  });
}

export function isSecretSupabaseKey(key: string): boolean {
  const trimmed = key.trim();
  if (!trimmed) {
    return false;
  }
  if (trimmed.startsWith('sb_secret_')) {
    return true;
  }

  const parts = trimmed.split('.');
  if (parts.length === 3 && parts[1]) {
    try {
      let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      while (base64.length % 4 !== 0) {
        base64 += '=';
      }
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      const payload = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
      if (payload.role === 'service_role') {
        return true;
      }
    } catch {
      return false;
    }
  }

  return false;
}

export function isMissingTableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return (
      typeof err === 'string' &&
      (/PGRST205|does not exist|Could not find the table|404|tablolar henüz oluşturulmamış/i.test(
        err
      ) ||
        err.includes(MISSING_TABLE_TR_MESSAGE))
    );
  }
  const e = err as { code?: string; message?: string; status?: number; details?: string };
  if (e.code === 'PGRST205' || e.code === '42P01' || e.status === 404) {
    return true;
  }
  const combined = `${e.message ?? ''} ${e.details ?? ''}`;
  return (
    combined.includes(MISSING_TABLE_TR_MESSAGE) ||
    /PGRST205|Could not find the table|does not exist|relation .* does not exist|tablolar henüz oluşturulmamış/i.test(
      combined
    )
  );
}

export const MISSING_MIGRATION_004_TR_MESSAGE =
  "Supabase veritabanında 004_transfer_and_prices.sql migrasyonu henüz çalıştırılmamış. Lütfen Supabase SQL Editor'da çalıştırın.";

function isMissingMigration004Error(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }
  const e = err as { code?: string; message?: string; details?: string };
  const code = String(e.code ?? '').toUpperCase();
  const combined = `${e.message ?? ''} ${e.details ?? ''}`;
  if (
    (code === '42703' || code === 'PGRST204') &&
    /teknosa_price|teknosa_url|price_updated_at/i.test(combined)
  ) {
    return true;
  }
  return /stock_movements_type_check|Geçersiz hareket tipi:\s*transfer/i.test(combined);
}

export function formatSupabaseError(err: unknown, fallback = 'Supabase bağlantısı başarısız.'): string {
  if (isMissingMigration004Error(err)) {
    return MISSING_MIGRATION_004_TR_MESSAGE;
  }
  if (isMissingTableError(err)) {
    return MISSING_TABLE_TR_MESSAGE;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  if (err && typeof err === 'object' && 'message' in err && typeof (err as { message?: unknown }).message === 'string') {
    return (err as { message: string }).message;
  }
  return fallback;
}

const REST_TIMEOUT_MS = 20_000;

/** Zayıf bağlantıda askıda kalan veri istekleri sonsuza kadar beklenmez. */
const fetchWithTimeout: typeof fetch = (input, init) => {
  const url = input instanceof Request ? input.url : String(input);
  if (init?.signal || !url.includes('/rest/v1/') || typeof AbortSignal.timeout !== 'function') {
    return fetch(input, init);
  }
  return fetch(input, { ...init, signal: AbortSignal.timeout(REST_TIMEOUT_MS) });
};

const clientCache = new Map<string, SupabaseClient>();

function getSupabaseClient(config: CloudConfig): SupabaseClient {
  const url = config.url.trim().replace(/\/+$/, '');
  const anonKey = config.anonKey.trim();
  if (!url || !anonKey) {
    throw new Error('Supabase URL ve Publishable / Anon Key alanları zorunludur.');
  }
  if (isSecretSupabaseKey(anonKey)) {
    throw new Error(
      'Güvenlik uyarısı: Secret key tarayıcıda kullanılmaz; sadece Publishable / Anon key girin!'
    );
  }

  const cacheKey = `${url}::${anonKey}`;
  const existing = clientCache.get(cacheKey);
  if (existing) {
    return existing;
  }

  const client = createClient(url, anonKey, {
    global: { fetch: fetchWithTimeout },
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
    realtime: {
      params: {
        eventsPerSecond: 10,
      },
    },
  });

  clientCache.set(cacheKey, client);
  return client;
}

export function getEnvCloudDefaults(): CloudConfig {
  if (import.meta.env.MODE === 'test') {
    return {
      url: '',
      anonKey: '',
      storeCode: DEFAULT_STORE_CODE,
      enabled: false,
    };
  }

  const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';
  const storeCode =
    (import.meta.env.VITE_STORE_CODE as string | undefined)?.trim() || DEFAULT_STORE_CODE;

  return {
    url,
    anonKey: isSecretSupabaseKey(anonKey) ? '' : anonKey,
    storeCode,
    enabled: Boolean(url && anonKey && !isSecretSupabaseKey(anonKey) && storeCode),
  };
}

export async function fetchStoreSnapshot(config: CloudConfig): Promise<{
  variants: StockVariant[];
  movements: StockMovement[];
}> {
  const client = getSupabaseClient(config);

  const [variantsRes, movementsRes] = await Promise.all([
    client
      .from('stock_variants')
      .select('*')
      .eq('store_code', config.storeCode)
      .order('series', { ascending: true })
      .order('model', { ascending: true })
      .order('storage', { ascending: true }),
    client
      .from('stock_movements')
      .select('*')
      .eq('store_code', config.storeCode)
      .order('created_at', { ascending: false })
      .limit(200),
  ]);

  if (variantsRes.error) {
    if (isMissingTableError(variantsRes.error)) {
      throw new Error(MISSING_TABLE_TR_MESSAGE);
    }
    throw new Error(`Varyantlar okunamadı: ${variantsRes.error.message}`);
  }
  if (movementsRes.error) {
    if (isMissingTableError(movementsRes.error)) {
      throw new Error(MISSING_TABLE_TR_MESSAGE);
    }
    throw new Error(`Hareketler okunamadı: ${movementsRes.error.message}`);
  }

  const variants = ((variantsRes.data ?? []) as StockVariantRow[]).map(rowToVariant);
  const movements = ((movementsRes.data ?? []) as StockMovementRow[]).map(rowToMovement);

  return { variants, movements };
}

export async function fetchMovementsByDateRange(
  config: CloudConfig,
  startIso: string,
  endIso: string
): Promise<StockMovement[]> {
  const client = getSupabaseClient(config);
  const PAGE_SIZE = 1000;
  const MAX_PAGES = 10;
  const rows: StockMovementRow[] = [];

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const from = page * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    const { data, error } = await client
      .from('stock_movements')
      .select('*')
      .eq('store_code', config.storeCode)
      .gte('created_at', startIso)
      .lte('created_at', endIso)
      .in('type', ['sale', 'return', 'transfer', 'adjust'])
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      if (isMissingTableError(error)) {
        throw new Error(MISSING_TABLE_TR_MESSAGE);
      }
      throw toSyncError('Tarih aralığı satış hareketleri okunamadı', error);
    }

    const chunk = (data ?? []) as StockMovementRow[];
    rows.push(...chunk);
    if (chunk.length < PAGE_SIZE) {
      break;
    }
  }

  return rows.map(rowToMovement).filter(isReportMovement);
}

interface MonthlyTargetRow {
  store_code: string;
  month_key: string;
  flagship_target: number;
  mass_target: number;
  commission_rates?: unknown;
  tier_percentages?: unknown;
  updated_at: string;
  updated_by: string;
}

export const MISSING_MIGRATION_006_TR_MESSAGE =
  "Supabase veritabanında 006_monthly_targets.sql migrasyonu henüz çalıştırılmamış. Lütfen Supabase SQL Editor'da çalıştırın.";

function isUndefinedColumnError(error: { code?: string; message?: string }): boolean {
  const msg = (error.message ?? '').toLowerCase();
  return (
    error.code === '42703' ||
    msg.includes('commission_rates') ||
    msg.includes('tier_percentages')
  );
}

function rowToMonthlyTarget(row: MonthlyTargetRow): MonthlyTargetConfig {
  return {
    monthKey: row.month_key,
    flagshipTarget: Math.max(0, Math.round(row.flagship_target)),
    massTarget: Math.max(0, Math.round(row.mass_target)),
    ...(row.commission_rates ? { commissionRates: sanitizeCommissionRates(row.commission_rates) } : {}),
    ...(row.tier_percentages
      ? { tierPercentages: sanitizeCommissionTiersByCategory(row.tier_percentages) }
      : {}),
    updatedAt: row.updated_at,
    updatedBy: row.updated_by,
  };
}

export async function fetchMonthlyTargetsCloud(
  config: CloudConfig
): Promise<MonthlyTargetConfig[]> {
  const client = getSupabaseClient(config);
  const { data, error } = await client
    .from('monthly_targets')
    .select(
      'store_code, month_key, flagship_target, mass_target, commission_rates, tier_percentages, updated_at, updated_by'
    )
    .eq('store_code', config.storeCode)
    .order('month_key', { ascending: false });

  if (error) {
    if (isUndefinedColumnError(error)) {
      const legacy = await client
        .from('monthly_targets')
        .select('store_code, month_key, flagship_target, mass_target, updated_at, updated_by')
        .eq('store_code', config.storeCode)
        .order('month_key', { ascending: false });
      if (legacy.error) {
        if (isMissingTableError(legacy.error)) {
          return [];
        }
        throw toSyncError('Aylık hedefler okunamadı', legacy.error);
      }
      return ((legacy.data ?? []) as MonthlyTargetRow[]).map(rowToMonthlyTarget);
    }
    if (isMissingTableError(error)) {
      return [];
    }
    throw toSyncError('Aylık hedefler okunamadı', error);
  }

  return ((data ?? []) as MonthlyTargetRow[]).map(rowToMonthlyTarget);
}

export async function upsertMonthlyTargetCloud(
  config: CloudConfig,
  target: MonthlyTargetConfig
): Promise<MonthlyTargetConfig> {
  const client = getSupabaseClient(config);
  const basePayload = {
    store_code: config.storeCode,
    month_key: target.monthKey,
    flagship_target: Math.max(0, Math.round(target.flagshipTarget)),
    mass_target: Math.max(0, Math.round(target.massTarget)),
    updated_at: target.updatedAt,
    updated_by: target.updatedBy,
  };

  const { data, error } = await client
    .from('monthly_targets')
    .upsert(
      {
        ...basePayload,
        commission_rates: target.commissionRates ?? null,
        tier_percentages: target.tierPercentages ?? null,
      },
      { onConflict: 'store_code,month_key' }
    )
    .select(
      'store_code, month_key, flagship_target, mass_target, commission_rates, tier_percentages, updated_at, updated_by'
    )
    .single();

  if (error) {
    if (isUndefinedColumnError(error)) {
      const legacy = await client
        .from('monthly_targets')
        .upsert(basePayload, { onConflict: 'store_code,month_key' })
        .select('store_code, month_key, flagship_target, mass_target, updated_at, updated_by')
        .single();
      if (legacy.error) {
        if (isMissingTableError(legacy.error)) {
          throw new SyncServiceError(MISSING_MIGRATION_006_TR_MESSAGE, {
            code: legacy.error.code ?? 'PGRST205',
            status: 404,
            retryable: false,
          });
        }
        throw toSyncError('Aylık hedef kaydedilemedi', legacy.error);
      }
      return rowToMonthlyTarget(legacy.data as MonthlyTargetRow);
    }
    if (isMissingTableError(error)) {
      throw new SyncServiceError(MISSING_MIGRATION_006_TR_MESSAGE, {
        code: error.code ?? 'PGRST205',
        status: 404,
        retryable: false,
      });
    }
    throw toSyncError('Aylık hedef kaydedilemedi', error);
  }

  return rowToMonthlyTarget(data as MonthlyTargetRow);
}

export async function rpcAdjustStock(
  config: CloudConfig,
  params: {
    variantId: string;
    delta: number;
    type: MovementType;
    staffName: string;
    barcodeUsed?: string;
    imeiNote?: string;
    note?: string;
    /** Aynı kimlikle ikinci kez gelen işlem stoğu değiştirmez (013 migrasyonu). */
    movementId?: string;
  }
): Promise<{ variant: StockVariant; movement: StockMovement }> {
  const client = getSupabaseClient(config);

  const args = {
    p_store_code: config.storeCode,
    p_variant_id: params.variantId,
    p_delta: params.delta,
    p_type: params.type,
    p_staff_name: params.staffName,
    p_barcode_used: params.barcodeUsed ?? null,
    p_imei_note: params.imeiNote ?? null,
    p_note: params.note ?? null,
  };
  const movementId =
    params.movementId && UUID_RE.test(params.movementId) ? params.movementId : undefined;

  let { data, error } = await client.rpc(
    'adjust_variant_stock',
    movementId ? { ...args, p_movement_id: movementId } : args
  );
  if (error && movementId && error.code === 'PGRST202') {
    // 013 uygulanmamış: fonksiyon hiç çalışmadı, eski imzayla güvenle çağrılır.
    ({ data, error } = await client.rpc('adjust_variant_stock', args));
  }

  if (error) {
    throw toSyncError('Stok güncelleme RPC hatası', error);
  }

  const result = data as AdjustRpcResult | null;
  if (!result || !result.variant || !result.movement) {
    throw new SyncServiceError('RPC yanıtı beklenen varyant ve hareket verisini döndürmedi.', {
      retryable: false,
    });
  }

  return {
    variant: rowToVariant(result.variant),
    movement: rowToMovement(result.movement),
  };
}

export async function insertInitMovementCloud(
  config: CloudConfig,
  movement: StockMovement
): Promise<StockMovement> {
  const client = getSupabaseClient(config);
  const row = movementToRow({
    ...movement,
    storeCode: config.storeCode,
    type: 'init',
  });

  const payloadRow = UUID_RE.test(row.id) ? row : (({ id: _omit, ...rest }) => rest)(row);

  const { data, error } = await client
    .from('stock_movements')
    .upsert(payloadRow, { onConflict: 'id', ignoreDuplicates: true })
    .select()
    .maybeSingle();

  if (error) {
    throw toSyncError('Başlangıç stok hareketi kaydedilemedi', error);
  }

  return data
    ? rowToMovement(data as StockMovementRow)
    : { ...movement, storeCode: config.storeCode, type: 'init' };
}

export async function upsertVariantCloud(
  config: CloudConfig,
  variant: StockVariant
): Promise<StockVariant> {
  const client = getSupabaseClient(config);
  const row = variantToRow({ ...variant, storeCode: config.storeCode });

  const { data, error } = await client
    .from('stock_variants')
    .upsert(row, { onConflict: 'id' })
    .select()
    .single();

  if (error) {
    throw toSyncError('Varyant kaydedilemedi', error);
  }

  return rowToVariant(data as StockVariantRow);
}

export async function updateVariantFieldsCloud(
  config: CloudConfig,
  id: string,
  patch: Partial<
    Pick<
      StockVariant,
      | 'series'
      | 'model'
      | 'storage'
      | 'colorName'
      | 'colorHex'
      | 'skuCode'
      | 'minStock'
      | 'barcodes'
      | 'teknosaPrice'
      | 'teknosaUrl'
      | 'priceUpdatedAt'
      | 'updatedAt'
      | 'updatedBy'
    >
  >
): Promise<StockVariant> {
  const client = getSupabaseClient(config);
  const dbPatch: Record<string, unknown> = {
    updated_at: patch.updatedAt ?? new Date().toISOString(),
  };

  if (patch.series !== undefined) dbPatch.series = patch.series;
  if (patch.model !== undefined) dbPatch.model = patch.model;
  if (patch.storage !== undefined) dbPatch.storage = patch.storage;
  if (patch.colorName !== undefined) dbPatch.color_name = patch.colorName;
  if (patch.colorHex !== undefined) dbPatch.color_hex = patch.colorHex;
  if ('skuCode' in patch) dbPatch.sku_code = patch.skuCode ?? null;
  if (patch.minStock !== undefined) dbPatch.min_stock = patch.minStock;
  if (patch.barcodes !== undefined) dbPatch.barcodes = patch.barcodes;
  if ('teknosaPrice' in patch) dbPatch.teknosa_price = patch.teknosaPrice ?? null;
  if ('teknosaUrl' in patch) {
    dbPatch.teknosa_url = sanitizeTeknosaUrl(patch.teknosaUrl) ?? null;
  }
  if ('priceUpdatedAt' in patch) dbPatch.price_updated_at = patch.priceUpdatedAt ?? null;
  if (patch.updatedBy !== undefined) dbPatch.updated_by = patch.updatedBy;

  const { data, error } = await client
    .from('stock_variants')
    .update(dbPatch)
    .eq('id', id)
    .eq('store_code', config.storeCode)
    .select()
    .single();

  if (error) {
    throw toSyncError('Varyant bilgileri güncellenemedi', error);
  }

  return rowToVariant(data as StockVariantRow);
}

export async function deleteVariantCloud(config: CloudConfig, id: string): Promise<void> {
  const client = getSupabaseClient(config);

  const { error } = await client
    .from('stock_variants')
    .delete()
    .eq('id', id)
    .eq('store_code', config.storeCode);

  if (error) {
    throw toSyncError('Varyant silinemedi', error);
  }
}

export async function deleteVariantsByIdsCloud(config: CloudConfig, ids: string[]): Promise<void> {
  if (ids.length === 0) {
    return;
  }
  const client = getSupabaseClient(config);

  const { error } = await client
    .from('stock_variants')
    .delete()
    .eq('store_code', config.storeCode)
    .in('id', ids);

  if (error) {
    throw toSyncError('Varyantlar silinemedi', error);
  }
}

export async function deleteModelCloud(config: CloudConfig, model: string): Promise<void> {
  const client = getSupabaseClient(config);

  const { error } = await client
    .from('stock_variants')
    .delete()
    .eq('store_code', config.storeCode)
    .eq('model', model);

  if (error) {
    throw toSyncError('Model silinemedi', error);
  }
}

function dedupeVariantRowsForCloud(
  variants: StockVariant[],
  storeCode: string
): Array<Omit<StockVariantRow, 'id'>> {
  const seen = new Set<string>();
  const rows: Array<Omit<StockVariantRow, 'id'>> = [];

  for (const variant of variants) {
    const key = `${variant.model.trim().toLocaleLowerCase('tr-TR')}::${variant.storage.trim().toLocaleLowerCase('tr-TR')}::${variant.colorName.trim().toLocaleLowerCase('tr-TR')}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    const { id: _ignoredId, ...rowWithoutId } = variantToRow({
      ...variant,
      storeCode,
    });
    rows.push(rowWithoutId);
  }

  const hasAnyPriceFields = rows.some(
    (r) => 'teknosa_price' in r || 'teknosa_url' in r || 'price_updated_at' in r
  );
  if (!hasAnyPriceFields) {
    return rows;
  }

  // PostgREST toplu upsert'te tüm nesnelerin birebir aynı anahtar kümesine sahip olması gerekir.
  return rows.map((r) => ({
    ...r,
    teknosa_price: r.teknosa_price ?? null,
    teknosa_url: r.teknosa_url ?? null,
    price_updated_at: r.price_updated_at ?? null,
  }));
}

export async function uploadSeedToCloud(
  config: CloudConfig,
  variants: StockVariant[],
  movements: StockMovement[]
): Promise<{ variants: StockVariant[]; movements: StockMovement[] }> {
  const client = getSupabaseClient(config);
  const variantRows = dedupeVariantRowsForCloud(variants, config.storeCode);

  if (variantRows.length === 0) {
    return { variants: [], movements: [] };
  }

  const { data: savedVariants, error: variantsError } = await client
    .from('stock_variants')
    .upsert(variantRows, { onConflict: 'store_code,model,storage,color_name' })
    .select();

  if (variantsError) {
    throw toSyncError('Buluta varyant yükleme hatası', variantsError);
  }

  const reconciledVariants = ((savedVariants ?? []) as StockVariantRow[]).map(rowToVariant);
  const idByKey = new Map<string, string>();
  for (const v of reconciledVariants) {
    idByKey.set(
      `${normalizeTurkish(v.model)}::${normalizeTurkish(v.storage)}::${normalizeTurkish(v.colorName)}`,
      v.id
    );
  }

  let reconciledMovements: StockMovement[] = [];
  if (movements.length > 0) {
    const movementRows = movements.map((m) => {
      const key = `${normalizeTurkish(m.modelSnapshot)}::${normalizeTurkish(m.storageSnapshot)}::${normalizeTurkish(m.colorSnapshot)}`;
      const candidateVariantId = idByKey.get(key) ?? m.variantId;
      const resolvedVariantId =
        candidateVariantId && UUID_RE.test(candidateVariantId) ? candidateVariantId : null;
      const row = movementToRow({
        ...m,
        storeCode: config.storeCode,
        variantId: resolvedVariantId,
      });
      return UUID_RE.test(row.id) ? row : (({ id: _omit, ...rest }) => rest)(row);
    });

    const { data: savedMovements, error: movementsError } = await client
      .from('stock_movements')
      .upsert(movementRows, { onConflict: 'id', ignoreDuplicates: true })
      .select();

    if (movementsError) {
      throw toSyncError('Buluta hareket yükleme hatası', movementsError);
    }

    reconciledMovements = ((savedMovements ?? []) as StockMovementRow[]).map(rowToMovement);
  }

  return {
    variants: reconciledVariants,
    movements: reconciledMovements.length > 0 ? reconciledMovements : movements,
  };
}

export async function replaceStoreInventoryCloud(
  config: CloudConfig,
  variants: StockVariant[],
  movements: StockMovement[]
): Promise<{ variants: StockVariant[]; movements: StockMovement[] }> {
  const client = getSupabaseClient(config);
  const uploaded = await uploadSeedToCloud(config, variants, movements);
  const keepIds = new Set(uploaded.variants.map((v) => v.id));

  const { data: existingRows, error: listError } = await client
    .from('stock_variants')
    .select('id')
    .eq('store_code', config.storeCode);

  if (listError) {
    throw toSyncError('Mevcut bulut varyantları okunamadı', listError);
  }

  const obsoleteIds = ((existingRows ?? []) as Array<{ id: string }>)
    .map((r) => r.id)
    .filter((id) => !keepIds.has(id));

  if (obsoleteIds.length > 0) {
    await deleteVariantsByIdsCloud(config, obsoleteIds);
  }

  return fetchStoreSnapshot(config);
}

export function subscribeToStore(
  config: CloudConfig,
  staffName: string,
  clientId: string,
  callbacks: StoreRealtimeCallbacks
): { unsubscribe: () => void; updatePresenceName: (nextStaffName: string) => void } {
  const client = getSupabaseClient(config);
  const channelName = `store:${config.storeCode}`;
  let currentStaffName = staffName;
  let isSubscribed = false;
  let unsubscribed = false;

  for (const existingChannel of client.getChannels()) {
    if (existingChannel.topic === `realtime:${channelName}`) {
      void client.removeChannel(existingChannel);
    }
  }

  const channel: RealtimeChannel = client.channel(channelName, {
    config: {
      presence: { key: clientId },
    },
  });

  channel.on(
    'postgres_changes',
    {
      event: '*',
      schema: 'public',
      table: 'stock_variants',
      filter: `store_code=eq.${config.storeCode}`,
    },
    (payload) => {
      if (unsubscribed) {
        return;
      }
      if (payload.eventType === 'DELETE') {
        const oldRow = payload.old as Partial<StockVariantRow> | null;
        if (oldRow?.store_code && oldRow.store_code !== config.storeCode) {
          return;
        }
        callbacks.onVariantChange('DELETE', null, oldRow?.id);
        return;
      }

      const newRow = payload.new as StockVariantRow | null;
      if (newRow && newRow.id) {
        if (newRow.store_code && newRow.store_code !== config.storeCode) {
          return;
        }
        callbacks.onVariantChange(
          payload.eventType === 'INSERT' ? 'INSERT' : 'UPDATE',
          rowToVariant(newRow)
        );
      }
    }
  );

  channel.on(
    'postgres_changes',
    {
      event: 'INSERT',
      schema: 'public',
      table: 'stock_movements',
      filter: `store_code=eq.${config.storeCode}`,
    },
    (payload) => {
      if (unsubscribed) {
        return;
      }
      const newRow = payload.new as StockMovementRow | null;
      if (newRow && newRow.id) {
        if (newRow.store_code && newRow.store_code !== config.storeCode) {
          return;
        }
        callbacks.onMovementInsert(rowToMovement(newRow));
      }
    }
  );

  channel.on('presence', { event: 'sync' }, () => {
    if (unsubscribed) {
      return;
    }
    const state = channel.presenceState<Record<string, unknown>>();
    const peers: OnlinePeer[] = [];

    for (const [presenceKey, entries] of Object.entries(state)) {
      const latest = entries[entries.length - 1];
      if (!latest) {
        continue;
      }
      const peerStaff =
        typeof latest.staffName === 'string' && latest.staffName.trim()
          ? latest.staffName.trim()
          : 'Danışman';
      const peerClientId =
        typeof latest.clientId === 'string' && latest.clientId.trim()
          ? latest.clientId
          : presenceKey;
      const lastSeen = typeof latest.lastSeen === 'string' ? latest.lastSeen : undefined;

      peers.push({
        staffName: peerStaff,
        clientId: peerClientId,
        lastSeen,
      });
    }

    callbacks.onPresenceSync(peers);
  });

  channel.subscribe((status, err) => {
    if (unsubscribed) {
      return;
    }
    if (status === 'SUBSCRIBED') {
      isSubscribed = true;
      callbacks.onStatusChange('synced');
      void channel.track({
        staffName: currentStaffName,
        clientId,
        lastSeen: new Date().toISOString(),
      });
      return;
    }

    if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
      isSubscribed = false;
      callbacks.onStatusChange(
        'error',
        err?.message ?? 'Canlı senkronizasyon bağlantısı kesildi.'
      );
      return;
    }

    if (status === 'CLOSED') {
      isSubscribed = false;
      callbacks.onStatusChange('offline');
    }
  });

  return {
    updatePresenceName: (nextStaffName: string) => {
      currentStaffName = nextStaffName;
      if (!isSubscribed || unsubscribed) {
        return;
      }
      try {
        void channel.track({
          staffName: currentStaffName,
          clientId,
          lastSeen: new Date().toISOString(),
        });
      } catch {
        // Kanal hazır değilse sonraki presence sync'te güncellenir.
      }
    },
    unsubscribe: () => {
      unsubscribed = true;
      isSubscribed = false;
      void client.removeChannel(channel);
    },
  };
}

const LOCAL_BROADCAST_CHANNEL = 'samsung_stok_sync_v1';

export function createLocalBroadcastSync(
  clientId: string,
  storeCode: string,
  onRemoteChange: () => void
): { notifyChange: () => void; close: () => void } {
  if (typeof BroadcastChannel === 'undefined') {
    return {
      notifyChange: () => undefined,
      close: () => undefined,
    };
  }

  const channel = new BroadcastChannel(LOCAL_BROADCAST_CHANNEL);
  channel.onmessage = (event: MessageEvent<{ senderId?: string; storeCode?: string }>) => {
    if (
      event.data?.senderId &&
      event.data.senderId !== clientId &&
      event.data.storeCode === storeCode
    ) {
      onRemoteChange();
    }
  };

  return {
    notifyChange: () => {
      try {
        channel.postMessage({ senderId: clientId, storeCode, ts: Date.now() });
      } catch {
        // Kanal kapanmış olabilir.
      }
    },
    close: () => {
      try {
        channel.close();
      } catch {
        // Yoksay.
      }
    },
  };
}

export function normalizeLoginEmail(raw: string): string {
  const normalized = normalizeTurkish(raw).replace(/\s+/g, '');
  if (!normalized) {
    return '';
  }
  if (normalized.includes('@')) {
    return normalized;
  }
  return `${normalized}@teknosa.app`;
}

export function resolveStaffNameFromEmail(email: string, staffList?: string[]): string {
  const localPart = email.trim().split('@')[0] ?? '';
  const normLocal = normalizeTurkish(localPart).replace(/[._-]+/g, ' ').trim();
  if (!normLocal) {
    return 'Danışman';
  }
  if (Array.isArray(staffList)) {
    const matched = staffList.find((name) => normalizeTurkish(name) === normLocal);
    if (matched) {
      return matched;
    }
  }
  return normLocal
    .split(' ')
    .filter(Boolean)
    .map((part) => part.charAt(0).toLocaleUpperCase('tr-TR') + part.slice(1))
    .join(' ');
}

function mapAuthErrorMessage(err: unknown): string {
  const message =
    err instanceof Error
      ? err.message
      : err && typeof err === 'object' && 'message' in err
        ? String((err as { message?: unknown }).message ?? '')
        : '';

  if (/Invalid login credentials/i.test(message)) {
    return 'E-posta veya şifre hatalı.';
  }
  if (/Email not confirmed/i.test(message)) {
    return 'E-posta adresiniz henüz doğrulanmadı. Lütfen gelen kutunuzu (ve spam klasörünü) kontrol edin.';
  }
  if (/User already registered|already exists/i.test(message)) {
    return 'Bu e-posta adresi ile zaten bir hesap kayıtlı. Giriş yapmayı veya şifrenizi sıfırlamayı deneyin.';
  }
  if (/Password is known to be weak|pwned|leaked/i.test(message)) {
    return 'Bu şifre yaygın veya sızdırılmış olduğu için güvenli değil. Lütfen daha güçlü bir şifre seçin.';
  }
  if (/Password should be at least|weak password/i.test(message)) {
    return 'Şifreniz en az 6 karakter olmalıdır.';
  }
  if (/otp_expired|link is invalid or has expired|token has expired/i.test(message)) {
    return 'Bağlantının süresi dolmuş veya geçersiz. Lütfen yeni bir şifre sıfırlama bağlantısı isteyin.';
  }
  if (/user_banned|User is banned/i.test(message)) {
    return 'Bu hesap erişime kapatılmıştır. Lütfen süper admin ile iletişime geçin.';
  }
  if (/email_address_invalid|Unable to validate email address/i.test(message)) {
    return 'Geçersiz e-posta adresi biçimi. Lütfen kontrol edip tekrar deneyin.';
  }
  if (/email_address_not_authorized/i.test(message)) {
    return 'Bu e-posta adresine gönderim izni bulunmuyor. Supabase SMTP ayarlarını kontrol edin.';
  }
  if (/Auth session missing|JWT expired|invalid_grant/i.test(message)) {
    return 'Oturum süreniz doldu. Lütfen tekrar giriş yapın.';
  }
  if (/provider is not enabled|Unsupported provider/i.test(message)) {
    return 'Google ile giriş henüz etkinleştirilmemiş. Lütfen Supabase → Authentication → Providers → Google ayarını açın.';
  }
  if (/Signup is disabled|Signups not allowed/i.test(message)) {
    return 'Yeni üye kayıtları şu anda kapalı görünüyor. Lütfen yöneticiyle iletişime geçin.';
  }
  if (/Email rate limit exceeded|over_email_send_rate_limit/i.test(message)) {
    return 'Çok fazla e-posta gönderim isteği yapıldı. Lütfen birkaç dakika sonra tekrar deneyin.';
  }
  if (/New password should be different/i.test(message)) {
    return 'Yeni şifreniz mevcut şifrenizden farklı olmalıdır.';
  }
  if (/Too many requests|rate limit/i.test(message)) {
    return 'Çok fazla deneme yapıldı. Lütfen biraz bekleyip tekrar deneyin.';
  }
  if (/Failed to fetch|NetworkError|Load failed/i.test(message)) {
    return 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.';
  }
  return message || 'İşlem tamamlanamadı. Bilgilerinizi kontrol edin.';
}

function isMissingMemberSchemaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }
  const e = err as { code?: string; message?: string; status?: number };
  const code = String(e.code ?? '');
  const msg = String(e.message ?? '');
  const mentionsMemberSchema = /store_members|ensure_my_member_profile/i.test(msg);
  return (
    mentionsMemberSchema &&
    (code === '42883' ||
      code === '42P01' ||
      code === 'PGRST202' ||
      code === 'PGRST205' ||
      /Could not find the function|Could not find the table/i.test(msg))
  );
}

function buildFallbackMemberProfile(
  user: CloudAuthUser,
  storeCode: string
): StoreMemberProfile {
  const email = user.email.trim().toLowerCase();
  const nowIso = new Date().toISOString();
  return {
    userId: user.id,
    email,
    ...(user.fullName ? { fullName: user.fullName } : {}),
    storeCode: storeCode || DEFAULT_STORE_CODE,
    role: 'member',
    // Fail-closed: üyelik şeması yanıt vermedikçe istemci tarafında yetki yükseltilmez
    status: 'pending',
    authProvider: 'email',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

function getAuthRedirectUrl(): string | undefined {
  if (typeof window === 'undefined' || !window.location?.origin) {
    return undefined;
  }
  return window.location.origin;
}

function isRetryableAuthError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return true;
  }
  if (!err || typeof err !== 'object') {
    return false;
  }
  const e = err as { name?: string; status?: number; message?: string };
  if (e.name === 'AuthRetryableFetchError') {
    return true;
  }
  if (typeof e.status === 'number' && (e.status === 0 || e.status >= 500)) {
    return true;
  }
  return /Failed to fetch|NetworkError|Load failed|fetch/i.test(String(e.message ?? ''));
}

export async function getCloudSession(
  config: CloudConfig
): Promise<{ user: CloudAuthUser | null; retryableError: boolean }> {
  try {
    const client = getSupabaseClient(config);
    const { data, error } = await client.auth.getSession();
    if (data.session?.user) {
      if (data.session.access_token) {
        void client.realtime.setAuth(data.session.access_token);
      }
      const fullName = extractUserFullName(
        data.session.user.user_metadata as Record<string, unknown> | undefined
      );
      return {
        user: {
          id: data.session.user.id,
          email: data.session.user.email ?? '',
          ...(fullName ? { fullName } : {}),
        },
        retryableError: false,
      };
    }
    if (error && isRetryableAuthError(error)) {
      return { user: null, retryableError: true };
    }
    return { user: null, retryableError: false };
  } catch (err) {
    return { user: null, retryableError: isRetryableAuthError(err) };
  }
}

export async function signInCloudWithPassword(
  config: CloudConfig,
  rawEmail: string,
  password: string
): Promise<{ ok: true; user: CloudAuthUser } | { ok: false; error: string }> {
  const email = normalizeLoginEmail(rawEmail);
  if (!email) {
    return { ok: false, error: 'Lütfen e-posta adresinizi veya kısa adınızı girin.' };
  }
  if (!password) {
    return { ok: false, error: 'Lütfen şifrenizi girin.' };
  }

  try {
    const client = getSupabaseClient(config);
    const { data, error } = await client.auth.signInWithPassword({
      email,
      password,
    });
    if (error || !data.user) {
      return { ok: false, error: mapAuthErrorMessage(error) };
    }
    if (data.session?.access_token) {
      void client.realtime.setAuth(data.session.access_token);
    }
    const fullName = extractUserFullName(
      data.user.user_metadata as Record<string, unknown> | undefined
    );
    return {
      ok: true,
      user: {
        id: data.user.id,
        email: data.user.email ?? email,
        ...(fullName ? { fullName } : {}),
      },
    };
  } catch (err) {
    return { ok: false, error: mapAuthErrorMessage(err) };
  }
}

export async function signUpCloudWithPassword(
  config: CloudConfig,
  fullName: string,
  rawEmail: string,
  password: string
): Promise<
  | { ok: true; user: CloudAuthUser | null; needsEmailConfirmation: boolean }
  | { ok: false; error: string }
> {
  const cleanName = fullName.trim();
  const email = rawEmail.trim().toLowerCase();
  if (!cleanName || cleanName.length < 2) {
    return { ok: false, error: 'Lütfen adınızı ve soyadınızı girin.' };
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'Lütfen geçerli bir e-posta adresi girin.' };
  }
  if (email.endsWith('@teknosa.app')) {
    return {
      ok: false,
      error: 'Yeni üyelik için lütfen gerçek bir e-posta adresi kullanın.',
    };
  }
  if (!password || password.length < 6) {
    return { ok: false, error: 'Şifreniz en az 6 karakter olmalıdır.' };
  }

  try {
    const client = getSupabaseClient(config);
    const redirectTo = getAuthRedirectUrl();
    const { data, error } = await client.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: cleanName },
        ...(redirectTo ? { emailRedirectTo: redirectTo } : {}),
      },
    });
    if (error) {
      return { ok: false, error: mapAuthErrorMessage(error) };
    }
    if (data.session?.access_token) {
      void client.realtime.setAuth(data.session.access_token);
    }
    const createdUser = data.user
      ? {
          id: data.user.id,
          email: data.user.email ?? email,
          fullName: cleanName,
        }
      : null;
    return {
      ok: true,
      user: createdUser,
      needsEmailConfirmation: !data.session,
    };
  } catch (err) {
    return { ok: false, error: mapAuthErrorMessage(err) };
  }
}

export async function signInCloudWithGoogle(
  config: CloudConfig
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const client = getSupabaseClient(config);
    const redirectTo = getAuthRedirectUrl();
    const { error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        ...(redirectTo ? { redirectTo } : {}),
        queryParams: {
          prompt: 'select_account',
        },
      },
    });
    if (error) {
      return { ok: false, error: mapAuthErrorMessage(error) };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: mapAuthErrorMessage(err) };
  }
}

export async function sendCloudPasswordReset(
  config: CloudConfig,
  rawEmail: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const email = rawEmail.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'Lütfen geçerli bir e-posta adresi girin.' };
  }
  if (email.endsWith('@teknosa.app')) {
    return {
      ok: false,
      error:
        'Eski mağaza hesaplarına (@teknosa.app) şifre sıfırlama e-postası gönderilemez. Yönetici ile iletişime geçin.',
    };
  }

  try {
    const client = getSupabaseClient(config);
    const redirectTo = getAuthRedirectUrl();
    const { error } = await client.auth.resetPasswordForEmail(
      email,
      redirectTo ? { redirectTo } : undefined
    );
    if (error) {
      return { ok: false, error: mapAuthErrorMessage(error) };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: mapAuthErrorMessage(err) };
  }
}

export async function updateCloudPassword(
  config: CloudConfig,
  newPassword: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!newPassword || newPassword.length < 6) {
    return { ok: false, error: 'Yeni şifreniz en az 6 karakter olmalıdır.' };
  }

  try {
    const client = getSupabaseClient(config);
    const { error } = await client.auth.updateUser({ password: newPassword });
    if (error) {
      return { ok: false, error: mapAuthErrorMessage(error) };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: mapAuthErrorMessage(err) };
  }
}

export async function fetchOrCreateMyMemberProfile(
  config: CloudConfig,
  user: CloudAuthUser
): Promise<{ profile: StoreMemberProfile; error?: string; missingSchema?: boolean }> {
  const storeCode = config.storeCode || DEFAULT_STORE_CODE;
  try {
    const client = getSupabaseClient(config);
    const { data, error } = await client.rpc('ensure_my_member_profile', {
      p_full_name: user.fullName ?? null,
      p_store_code: storeCode,
    });
    if (error) {
      if (isMissingMemberSchemaError(error)) {
        return {
          profile: buildFallbackMemberProfile(user, storeCode),
          missingSchema: true,
        };
      }
      throw error;
    }
    const row = Array.isArray(data) ? (data[0] as StoreMemberRow | undefined) : (data as StoreMemberRow | null);
    if (row && row.user_id) {
      return { profile: rowToStoreMember(row) };
    }
    return { profile: buildFallbackMemberProfile(user, storeCode) };
  } catch (err) {
    if (isMissingMemberSchemaError(err)) {
      return {
        profile: buildFallbackMemberProfile(user, storeCode),
        missingSchema: true,
      };
    }
    throw err;
  }
}

export async function fetchAllStoreMembersCloud(
  config: CloudConfig
): Promise<StoreMemberProfile[]> {
  const client = getSupabaseClient(config);
  const { data, error } = await client
    .from('store_members')
    .select(
      'user_id, email, full_name, staff_name, store_code, role, status, auth_provider, created_at, updated_at, approved_at, approved_by'
    )
    .order('created_at', { ascending: false });

  if (error) {
    if (isMissingMemberSchemaError(error)) {
      return [];
    }
    throw error;
  }

  return ((data ?? []) as StoreMemberRow[]).map(rowToStoreMember);
}

export async function adminUpdateStoreMemberCloud(
  config: CloudConfig,
  params: {
    targetUserId: string;
    status: MemberStatus;
    staffName?: string | null;
    storeCode?: string | null;
    role?: MemberRole | null;
  }
): Promise<StoreMemberProfile> {
  const client = getSupabaseClient(config);
  const { data, error } = await client.rpc('admin_update_store_member', {
    p_target_user_id: params.targetUserId,
    p_status: params.status,
    p_staff_name: params.staffName === undefined ? null : params.staffName,
    p_store_code: params.storeCode ?? null,
    p_role: params.role ?? null,
  });

  if (error) {
    throw error;
  }
  const row = Array.isArray(data) ? (data[0] as StoreMemberRow | undefined) : (data as StoreMemberRow | null);
  if (!row || !row.user_id) {
    throw new Error('Güncellenen üye kaydı sunucudan alınamadı.');
  }
  return rowToStoreMember(row);
}

export async function signOutCloudSession(config: CloudConfig): Promise<void> {
  const client = getSupabaseClient(config);
  await client.auth.signOut({ scope: 'local' });
}

export function subscribeToAuthChanges(
  config: CloudConfig,
  onChange: (event: string, user: CloudAuthUser | null) => void
): () => void {
  const client = getSupabaseClient(config);
  const { data } = client.auth.onAuthStateChange((event, session) => {
    if (session?.access_token) {
      void client.realtime.setAuth(session.access_token);
    }
    const fullName = session?.user
      ? extractUserFullName(session.user.user_metadata as Record<string, unknown> | undefined)
      : undefined;
    onChange(
      event,
      session?.user
        ? {
            id: session.user.id,
            email: session.user.email ?? '',
            ...(fullName ? { fullName } : {}),
          }
        : null
    );
  });

  return () => {
    data.subscription.unsubscribe();
  };
}
