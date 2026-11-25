import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type {
  CloudConfig,
  MovementType,
  OnlinePeer,
  SeriesName,
  StockMovement,
  StockVariant,
  SyncStatus,
} from '../types/inventory';
import { DEFAULT_STORE_CODE } from '../data/seedData';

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
    updatedAt: row.updated_at,
    updatedBy: row.updated_by,
  };
}

export function variantToRow(variant: StockVariant): StockVariantRow {
  return {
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

export function isSecretSupabaseKey(key: string): boolean {
  return key.trim().startsWith('sb_secret_');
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

export function formatSupabaseError(err: unknown, fallback = 'Supabase bağlantısı başarısız.'): string {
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
    auth: {
      persistSession: false,
      autoRefreshToken: false,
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
  }
): Promise<{ variant: StockVariant; movement: StockMovement }> {
  const client = getSupabaseClient(config);

  const { data, error } = await client.rpc('adjust_variant_stock', {
    p_store_code: config.storeCode,
    p_variant_id: params.variantId,
    p_delta: params.delta,
    p_type: params.type,
    p_staff_name: params.staffName,
    p_barcode_used: params.barcodeUsed ?? null,
    p_imei_note: params.imeiNote ?? null,
    p_note: params.note ?? null,
  });

  if (error) {
    throw new Error(`Stok güncelleme RPC hatası: ${error.message}`);
  }

  const result = data as AdjustRpcResult | null;
  if (!result || !result.variant || !result.movement) {
    throw new Error('RPC yanıtı beklenen varyant ve hareket verisini döndürmedi.');
  }

  return {
    variant: rowToVariant(result.variant),
    movement: rowToMovement(result.movement),
  };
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
    throw new Error(`Varyant kaydedilemedi: ${error.message}`);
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
    throw new Error(`Varyant silinemedi: ${error.message}`);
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
    throw new Error(`Model silinemedi: ${error.message}`);
  }
}

export async function uploadSeedToCloud(
  config: CloudConfig,
  variants: StockVariant[],
  movements: StockMovement[]
): Promise<void> {
  const client = getSupabaseClient(config);

  const variantRows = variants.map((v) => {
    const { id: _ignoredId, ...rowWithoutId } = variantToRow({
      ...v,
      storeCode: config.storeCode,
    });
    return rowWithoutId;
  });

  if (variantRows.length > 0) {
    const { data: savedVariants, error: variantsError } = await client
      .from('stock_variants')
      .upsert(variantRows, { onConflict: 'store_code,model,storage,color_name' })
      .select();

    if (variantsError) {
      throw new Error(`Buluta varyant yükleme hatası: ${variantsError.message}`);
    }

    const idByKey = new Map<string, string>();
    for (const row of (savedVariants ?? []) as StockVariantRow[]) {
      idByKey.set(`${row.model}::${row.storage}::${row.color_name}`, row.id);
    }

    if (movements.length > 0) {
      const movementRows = movements.map((m) => {
        const key = `${m.modelSnapshot}::${m.storageSnapshot}::${m.colorSnapshot}`;
        const resolvedVariantId = idByKey.get(key) ?? m.variantId;
        return movementToRow({
          ...m,
          storeCode: config.storeCode,
          variantId: resolvedVariantId,
        });
      });

      const { error: movementsError } = await client
        .from('stock_movements')
        .upsert(movementRows, { onConflict: 'id', ignoreDuplicates: true });

      if (movementsError) {
        throw new Error(`Buluta hareket yükleme hatası: ${movementsError.message}`);
      }
    }
  }
}

export function subscribeToStore(
  config: CloudConfig,
  staffName: string,
  clientId: string,
  callbacks: StoreRealtimeCallbacks
): () => void {
  const client = getSupabaseClient(config);
  const channelName = `store:${config.storeCode}`;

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
      if (payload.eventType === 'DELETE') {
        const oldRow = payload.old as Partial<StockVariantRow> | null;
        callbacks.onVariantChange('DELETE', null, oldRow?.id);
        return;
      }

      const newRow = payload.new as StockVariantRow | null;
      if (newRow && newRow.id) {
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
      const newRow = payload.new as StockMovementRow | null;
      if (newRow && newRow.id) {
        callbacks.onMovementInsert(rowToMovement(newRow));
      }
    }
  );

  channel.on('presence', { event: 'sync' }, () => {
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
    if (status === 'SUBSCRIBED') {
      callbacks.onStatusChange('synced');
      void channel.track({
        staffName,
        clientId,
        lastSeen: new Date().toISOString(),
      });
      return;
    }

    if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
      callbacks.onStatusChange(
        'error',
        err?.message ?? 'Canlı senkronizasyon bağlantısı kesildi.'
      );
      return;
    }

    if (status === 'CLOSED') {
      callbacks.onStatusChange('offline');
    }
  });

  return () => {
    void client.removeChannel(channel);
  };
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(encoded: string): string {
  let base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4 !== 0) {
    base64 += '=';
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * 2. cihazın tek dokunuşla bağlanabilmesi için CloudConfig bilgisini `#connect=` hash'ine kodlar.
 */
export function encodeConnectHash(config: CloudConfig): string {
  const compactPayload = {
    u: config.url.trim().replace(/\/+$/, ''),
    k: config.anonKey.trim(),
    s: config.storeCode.trim() || DEFAULT_STORE_CODE,
  };
  return `#connect=${toBase64Url(JSON.stringify(compactPayload))}`;
}

/**
 * URL hash içindeki `#connect=` verisini CloudConfig nesnesine çözer.
 */
export function parseConnectHash(hash: string): CloudConfig | null {
  try {
    const trimmed = hash.trim();
    const match = trimmed.match(/#?connect=([A-Za-z0-9\-_]+)/);
    if (!match) {
      return null;
    }

    const decoded = fromBase64Url(match[1]);
    const parsed = JSON.parse(decoded) as Record<string, unknown>;
    const url =
      typeof parsed.u === 'string'
        ? parsed.u
        : typeof parsed.url === 'string'
          ? parsed.url
          : '';
    const anonKey =
      typeof parsed.k === 'string'
        ? parsed.k
        : typeof parsed.anonKey === 'string'
          ? parsed.anonKey
          : '';
    const storeCode =
      typeof parsed.s === 'string'
        ? parsed.s
        : typeof parsed.storeCode === 'string'
          ? parsed.storeCode
          : DEFAULT_STORE_CODE;

    if (!url.trim() || !anonKey.trim() || !storeCode.trim()) {
      return null;
    }

    return {
      url: url.trim().replace(/\/+$/, ''),
      anonKey: anonKey.trim(),
      storeCode: storeCode.trim(),
      enabled: true,
    };
  } catch {
    return null;
  }
}

const LOCAL_BROADCAST_CHANNEL = 'samsung_stok_sync_v1';

export function createLocalBroadcastSync(
  clientId: string,
  onRemoteChange: () => void
): { notifyChange: () => void; close: () => void } {
  if (typeof BroadcastChannel === 'undefined') {
    return {
      notifyChange: () => undefined,
      close: () => undefined,
    };
  }

  const channel = new BroadcastChannel(LOCAL_BROADCAST_CHANNEL);
  channel.onmessage = (event: MessageEvent<{ senderId?: string }>) => {
    if (event.data?.senderId && event.data.senderId !== clientId) {
      onRemoteChange();
    }
  };

  return {
    notifyChange: () => {
      try {
        channel.postMessage({ senderId: clientId, ts: Date.now() });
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
