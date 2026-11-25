import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  CloudConfig,
  MovementType,
  NewVariantInput,
  ParsedNoteItem,
  PendingOperation,
  StockMovement,
  StockVariant,
  SyncStatus,
  ThemeMode,
  UndoEntry,
} from '../types/inventory';
import { createSeedData, DEFAULT_STORE_CODE } from '../data/seedData';
import { normalizeTurkish } from '../utils/colors';
import {
  createLocalBroadcastSync,
  deleteModelCloud,
  deleteVariantCloud,
  fetchStoreSnapshot,
  formatSupabaseError,
  getEnvCloudDefaults,
  isMissingTableError,
  isSecretSupabaseKey,
  parseConnectHash,
  rpcAdjustStock,
  subscribeToStore,
  uploadSeedToCloud,
  upsertVariantCloud,
} from '../services/syncService';

const STORAGE_KEYS = {
  variants: 'stok_variants_v1',
  movements: 'stok_movements_v1',
  staff: 'stok_staff_v1',
  staffList: 'stok_staff_list_v1',
  theme: 'stok_theme_v1',
  sound: 'stok_sound_v1',
  cloudConfig: 'stok_cloud_config_v1',
  pendingOps: 'stok_pending_ops_v1',
} as const;

const DEFAULT_STAFF_LIST = ['Sefa', 'Gül'];

function migrateLegacyStaffName(name: string): string {
  const lower = name.trim().toLocaleLowerCase('tr-TR');
  if (lower === 'mert') {
    return 'Sefa';
  }
  if (lower === 'selin') {
    return 'Gül';
  }
  return name.trim();
}

interface AdjustMeta {
  barcodeUsed?: string;
  imeiNote?: string;
  note?: string;
  skipUndo?: boolean;
}

export interface InventoryContextValue {
  variants: StockVariant[];
  movements: StockMovement[];
  staffName: string;
  staffList: string[];
  theme: ThemeMode;
  soundEnabled: boolean;
  cloudConfig: CloudConfig;
  syncStatus: SyncStatus;
  undoEntry: UndoEntry | null;
  pendingDeepLink: CloudConfig | null;
  dismissUndo: () => void;
  dismissDeepLink: () => void;
  adjustStock: (
    variantId: string,
    delta: number,
    type: MovementType,
    meta?: AdjustMeta
  ) => Promise<StockMovement | null>;
  undoLastAction: () => Promise<void>;
  findVariantByBarcode: (barcode: string) => StockVariant | undefined;
  bindBarcodeToVariant: (variantId: string, barcode: string) => Promise<void>;
  unbindBarcodeFromVariant: (variantId: string, barcode: string) => Promise<void>;
  addVariant: (input: NewVariantInput) => Promise<StockVariant>;
  updateVariant: (
    id: string,
    patch: Partial<Omit<StockVariant, 'id' | 'storeCode'>>
  ) => Promise<void>;
  deleteVariant: (id: string) => Promise<void>;
  deleteModel: (model: string) => Promise<void>;
  bulkImportVariants: (
    parsedItems: ParsedNoteItem[],
    mode: 'merge' | 'replace'
  ) => Promise<{ added: number; updated: number }>;
  setStaffName: (name: string) => void;
  addStaffMember: (name: string) => void;
  toggleTheme: () => void;
  toggleSound: () => void;
  connectCloud: (config: CloudConfig) => Promise<{ ok: boolean; error?: string }>;
  disconnectCloud: () => void;
  pushLocalToCloud: () => Promise<{ ok: boolean; error?: string }>;
  flushPendingQueue: () => Promise<void>;
  exportJsonBackup: () => string;
  importJsonBackup: (jsonText: string) => { ok: boolean; message: string };
  resetToSeedData: () => void;
}

const InventoryContext = createContext<InventoryContextValue | null>(null);

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function readStorageJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeStorageJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Depolama kotası dolu olabilir.
  }
}

function normalizeBarcodeKey(code: string): string {
  return code.trim().replace(/[\s-]/g, '').toUpperCase();
}

function loadInitialDataset(): { variants: StockVariant[]; movements: StockMovement[] } {
  const storedVariants = readStorageJson<StockVariant[]>(STORAGE_KEYS.variants);
  const storedMovements = readStorageJson<StockMovement[]>(STORAGE_KEYS.movements);

  if (Array.isArray(storedVariants) && storedVariants.length > 0) {
    let variantsChanged = false;
    const migratedVariants = storedVariants.map((v) => {
      const nextBy = migrateLegacyStaffName(v.updatedBy || 'Sefa') || 'Sefa';
      if (nextBy !== v.updatedBy) {
        variantsChanged = true;
        return { ...v, updatedBy: nextBy };
      }
      return v;
    });

    let movementsChanged = false;
    const migratedMovements = (Array.isArray(storedMovements) ? storedMovements : []).map((m) => {
      const nextStaff = migrateLegacyStaffName(m.staffName || 'Sefa') || 'Sefa';
      if (nextStaff !== m.staffName) {
        movementsChanged = true;
        return { ...m, staffName: nextStaff };
      }
      return m;
    });

    if (variantsChanged) {
      writeStorageJson(STORAGE_KEYS.variants, migratedVariants);
    }
    if (movementsChanged) {
      writeStorageJson(STORAGE_KEYS.movements, migratedMovements);
    }

    return {
      variants: migratedVariants,
      movements: migratedMovements,
    };
  }

  const seed = createSeedData(DEFAULT_STORE_CODE);
  writeStorageJson(STORAGE_KEYS.variants, seed.variants);
  writeStorageJson(STORAGE_KEYS.movements, seed.movements);
  return seed;
}

function loadInitialStaff(): string {
  try {
    const stored = localStorage.getItem(STORAGE_KEYS.staff);
    const clean = stored && stored.trim() ? migrateLegacyStaffName(stored) : 'Sefa';
    if (stored && clean !== stored.trim()) {
      localStorage.setItem(STORAGE_KEYS.staff, clean);
    }
    return clean || 'Sefa';
  } catch {
    return 'Sefa';
  }
}

function loadInitialStaffList(): string[] {
  const stored = readStorageJson<string[]>(STORAGE_KEYS.staffList);
  if (Array.isArray(stored) && stored.length > 0) {
    const unique: string[] = [];
    const seen = new Set<string>();
    for (const raw of stored) {
      if (typeof raw !== 'string') {
        continue;
      }
      const migrated = migrateLegacyStaffName(raw);
      if (!migrated) {
        continue;
      }
      const key = migrated.toLocaleLowerCase('tr-TR');
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(migrated);
      }
    }
    if (unique.length > 0) {
      writeStorageJson(STORAGE_KEYS.staffList, unique);
      return unique;
    }
  }
  writeStorageJson(STORAGE_KEYS.staffList, DEFAULT_STAFF_LIST);
  return [...DEFAULT_STAFF_LIST];
}

function loadInitialTheme(): ThemeMode {
  try {
    const stored = localStorage.getItem(STORAGE_KEYS.theme);
    return stored === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function loadInitialSound(): boolean {
  try {
    const stored = localStorage.getItem(STORAGE_KEYS.sound);
    if (stored === null) {
      return true;
    }
    return stored !== 'false';
  } catch {
    return true;
  }
}

function extractInitialDeepLink(): CloudConfig | null {
  if (typeof window !== 'undefined' && window.location.hash.includes('connect=')) {
    const fromHash = parseConnectHash(window.location.hash);
    if (fromHash) {
      try {
        window.history.replaceState(
          null,
          '',
          window.location.pathname + window.location.search
        );
      } catch {
        // Yoksay.
      }
      return fromHash;
    }
  }
  return null;
}

function loadInitialCloudConfig(): CloudConfig {
  const stored = readStorageJson<CloudConfig>(STORAGE_KEYS.cloudConfig);
  if (stored && typeof stored.storeCode === 'string') {
    return stored;
  }

  return getEnvCloudDefaults();
}

export function InventoryProvider({ children }: { children: ReactNode }) {
  const clientIdRef = useRef<string>(generateUuid());
  const initialDataRef = useRef(loadInitialDataset());
  const initialDeepLinkRef = useRef<CloudConfig | null>(extractInitialDeepLink());
  const initialCloudRef = useRef<CloudConfig>(loadInitialCloudConfig());

  const [variants, setVariants] = useState<StockVariant[]>(initialDataRef.current.variants);
  const [movements, setMovements] = useState<StockMovement[]>(
    initialDataRef.current.movements
  );
  const [staffName, setStaffNameState] = useState<string>(loadInitialStaff);
  const [staffList, setStaffList] = useState<string[]>(loadInitialStaffList);
  const [theme, setTheme] = useState<ThemeMode>(loadInitialTheme);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(loadInitialSound);
  const [cloudConfig, setCloudConfig] = useState<CloudConfig>(initialCloudRef.current);
  const [pendingDeepLink, setPendingDeepLink] = useState<CloudConfig | null>(
    initialDeepLinkRef.current
  );
  const [pendingOps, setPendingOps] = useState<PendingOperation[]>(
    () => readStorageJson<PendingOperation[]>(STORAGE_KEYS.pendingOps) ?? []
  );
  const [undoEntry, setUndoEntry] = useState<UndoEntry | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => ({
    mode: initialCloudRef.current.enabled ? 'cloud' : 'local',
    state: initialCloudRef.current.enabled ? 'syncing' : 'synced',
    pendingCount: (readStorageJson<PendingOperation[]>(STORAGE_KEYS.pendingOps) ?? []).length,
    onlinePeers: [],
  }));

  const variantsRef = useRef(variants);
  variantsRef.current = variants;
  const movementsRef = useRef(movements);
  movementsRef.current = movements;
  const staffRef = useRef(staffName);
  staffRef.current = staffName;
  const cloudConfigRef = useRef(cloudConfig);
  cloudConfigRef.current = cloudConfig;
  const pendingOpsRef = useRef(pendingOps);
  pendingOpsRef.current = pendingOps;

  const broadcastRef = useRef<ReturnType<typeof createLocalBroadcastSync> | null>(null);
  const cloudNoticeRef = useRef<string | undefined>(undefined);

  // DOM dark class senkronizasyonu
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', theme === 'dark');
    }
    try {
      localStorage.setItem(STORAGE_KEYS.theme, theme);
    } catch {
      // Yoksay.
    }
  }, [theme]);

  // LocalStorage kalıcılığı
  useEffect(() => {
    writeStorageJson(STORAGE_KEYS.variants, variants);
  }, [variants]);

  useEffect(() => {
    writeStorageJson(STORAGE_KEYS.movements, movements);
  }, [movements]);

  useEffect(() => {
    writeStorageJson(STORAGE_KEYS.pendingOps, pendingOps);
    setSyncStatus((prev) => ({
      ...prev,
      pendingCount: pendingOps.length,
    }));
  }, [pendingOps]);

  // Aynı tarayıcı sekmeleri arası BroadcastChannel senkronizasyonu
  useEffect(() => {
    const channel = createLocalBroadcastSync(clientIdRef.current, () => {
      const nextVariants = readStorageJson<StockVariant[]>(STORAGE_KEYS.variants);
      const nextMovements = readStorageJson<StockMovement[]>(STORAGE_KEYS.movements);
      if (nextVariants) {
        setVariants(nextVariants);
      }
      if (nextMovements) {
        setMovements(nextMovements);
      }
    });

    broadcastRef.current = channel;
    return () => {
      channel.close();
      broadcastRef.current = null;
    };
  }, []);

  const notifyLocalTabs = useCallback(() => {
    broadcastRef.current?.notifyChange();
  }, []);

  const enqueueOp = useCallback((op: PendingOperation) => {
    setPendingOps((prev) => [...prev, op]);
  }, []);

  const flushPendingQueue = useCallback(async () => {
    const cfg = cloudConfigRef.current;
    const queue = pendingOpsRef.current;
    if (!cfg.enabled || queue.length === 0) {
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncStatus((prev) => ({ ...prev, state: 'offline' }));
      return;
    }

    setSyncStatus((prev) => ({ ...prev, state: 'syncing', errorMessage: undefined }));
    const remaining: PendingOperation[] = [];

    for (let i = 0; i < queue.length; i += 1) {
      const op = queue[i];
      try {
        if (op.kind === 'adjust') {
          const payload = op.payload as {
            variantId: string;
            delta: number;
            type: MovementType;
            staffName: string;
            barcodeUsed?: string;
            imeiNote?: string;
            note?: string;
            localMovementId?: string;
          };
          const res = await rpcAdjustStock(cfg, {
            variantId: payload.variantId,
            delta: payload.delta,
            type: payload.type,
            staffName: payload.staffName,
            barcodeUsed: payload.barcodeUsed,
            imeiNote: payload.imeiNote,
            note: payload.note,
          });
          setVariants((prev) =>
            prev.map((v) => (v.id === res.variant.id ? res.variant : v))
          );
          if (payload.localMovementId) {
            setMovements((prev) =>
              prev.map((m) => (m.id === payload.localMovementId ? res.movement : m))
            );
          }
        } else if (op.kind === 'upsert') {
          const variant = op.payload.variant as StockVariant;
          const saved = await upsertVariantCloud(cfg, variant);
          setVariants((prev) => prev.map((v) => (v.id === saved.id ? saved : v)));
        } else if (op.kind === 'delete') {
          const id = op.payload.id as string;
          await deleteVariantCloud(cfg, id);
        } else if (op.kind === 'delete_model') {
          const model = op.payload.model as string;
          await deleteModelCloud(cfg, model);
        }
      } catch (err) {
        remaining.push(...queue.slice(i));
        setPendingOps(remaining);
        setSyncStatus((prev) => ({
          ...prev,
          state: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
          errorMessage: err instanceof Error ? err.message : 'Kuyruk senkronizasyon hatası',
        }));
        return;
      }
    }

    setPendingOps([]);
    setSyncStatus((prev) => ({
      ...prev,
      state: 'synced',
      lastSyncedAt: new Date().toISOString(),
      errorMessage: undefined,
    }));
  }, []);

  // Supabase Realtime aboneliği + ilk snapshot + online dinleyicisi
  useEffect(() => {
    if (!cloudConfig.enabled || !cloudConfig.url || !cloudConfig.anonKey) {
      setSyncStatus((prev) => ({
        ...prev,
        mode: 'local',
        state: 'synced',
        onlinePeers: [],
        errorMessage: cloudNoticeRef.current,
      }));
      return;
    }

    if (isSecretSupabaseKey(cloudConfig.anonKey)) {
      cloudNoticeRef.current =
        'Güvenlik uyarısı: Secret key tarayıcıda kullanılmaz; sadece Publishable / Anon key girin!';
      setCloudConfig((prev) => ({ ...prev, anonKey: '', enabled: false }));
      return;
    }

    let cancelled = false;
    let cleanupRealtime: (() => void) | null = null;

    setSyncStatus((prev) => ({
      ...prev,
      mode: 'cloud',
      state: 'syncing',
      errorMessage: undefined,
    }));

    void (async () => {
      try {
        const snapshot = await fetchStoreSnapshot(cloudConfig);
        if (cancelled) {
          return;
        }
        cloudNoticeRef.current = undefined;
        await flushPendingQueue();
        if (cancelled) {
          return;
        }
        if (snapshot.variants.length > 0 || snapshot.movements.length > 0) {
          setVariants(snapshot.variants);
          setMovements(snapshot.movements);
        } else if (variantsRef.current.length > 0) {
          await uploadSeedToCloud(cloudConfig, variantsRef.current, movementsRef.current);
        }
        setSyncStatus((prev) => ({
          ...prev,
          mode: 'cloud',
          state: 'synced',
          lastSyncedAt: new Date().toISOString(),
          errorMessage: undefined,
        }));

        cleanupRealtime = subscribeToStore(cloudConfig, staffName, clientIdRef.current, {
          onVariantChange: (eventType, variant, oldId) => {
            if (eventType === 'DELETE' && oldId) {
              setVariants((prev) => prev.filter((v) => v.id !== oldId));
              return;
            }
            if (!variant) {
              return;
            }
            setVariants((prev) => {
              const exists = prev.some((v) => v.id === variant.id);
              if (exists) {
                return prev.map((v) => (v.id === variant.id ? variant : v));
              }
              return [variant, ...prev];
            });
          },
          onMovementInsert: (movement) => {
            setMovements((prev) => {
              if (prev.some((m) => m.id === movement.id)) {
                return prev;
              }
              return [movement, ...prev].slice(0, 300);
            });
          },
          onPresenceSync: (peers) => {
            setSyncStatus((prev) => ({ ...prev, onlinePeers: peers }));
          },
          onStatusChange: (state, errorMessage) => {
            setSyncStatus((prev) => ({
              ...prev,
              mode: 'cloud',
              state,
              lastSyncedAt: state === 'synced' ? new Date().toISOString() : prev.lastSyncedAt,
              errorMessage,
            }));
          },
        });
      } catch (err) {
        if (cancelled) {
          return;
        }
        if (isMissingTableError(err)) {
          cloudNoticeRef.current = formatSupabaseError(err);
          setCloudConfig((prev) => ({ ...prev, enabled: false }));
          return;
        }
        setSyncStatus((prev) => ({
          ...prev,
          mode: 'cloud',
          state: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
          errorMessage: formatSupabaseError(err, 'Bulut verisi alınamadı.'),
        }));
      }
    })();

    const handleOnline = () => {
      void flushPendingQueue();
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline);
    }

    return () => {
      cancelled = true;
      cleanupRealtime?.();
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
      }
    };
  }, [cloudConfig, staffName, flushPendingQueue]);

  // URL #connect= hash değişimi dinleyicisi (uygulama açıkken link açılırsa)
  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const handleHashChange = () => {
      const parsed = parseConnectHash(window.location.hash);
      if (parsed) {
        setPendingDeepLink(parsed);
        try {
          window.history.replaceState(
            null,
            '',
            window.location.pathname + window.location.search
          );
        } catch {
          // Yoksay.
        }
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const adjustStock = useCallback(
    async (
      variantId: string,
      delta: number,
      type: MovementType,
      meta?: AdjustMeta
    ): Promise<StockMovement | null> => {
      const target = variantsRef.current.find((v) => v.id === variantId);
      if (!target) {
        return null;
      }

      const nowIso = new Date().toISOString();
      const prevQty = target.quantity;
      const newQty = Math.max(0, prevQty + delta);
      const actualDelta = newQty - prevQty;
      const actor = staffRef.current || 'Sistem';

      const optimisticVariant: StockVariant = {
        ...target,
        quantity: newQty,
        updatedAt: nowIso,
        updatedBy: actor,
      };

      const optimisticMovement: StockMovement = {
        id: generateUuid(),
        storeCode: target.storeCode,
        variantId: target.id,
        modelSnapshot: target.model,
        storageSnapshot: target.storage,
        colorSnapshot: target.colorName,
        type,
        delta: actualDelta,
        prevQty,
        newQty,
        barcodeUsed: meta?.barcodeUsed,
        imeiNote: meta?.imeiNote,
        staffName: actor,
        note: meta?.note,
        createdAt: nowIso,
      };

      setVariants((prev) =>
        prev.map((v) => (v.id === variantId ? optimisticVariant : v))
      );
      setMovements((prev) => [optimisticMovement, ...prev].slice(0, 300));

      if (!meta?.skipUndo && actualDelta !== 0) {
        const sign = actualDelta > 0 ? `+${actualDelta}` : `${actualDelta}`;
        setUndoEntry({
          id: generateUuid(),
          variantId: target.id,
          delta: actualDelta,
          label: `${target.model} ${target.storage} ${target.colorName} (${sign})`,
          originalMovementId: optimisticMovement.id,
          createdAt: Date.now(),
        });
      }

      notifyLocalTabs();

      const cfg = cloudConfigRef.current;
      if (cfg.enabled) {
        try {
          const res = await rpcAdjustStock(cfg, {
            variantId,
            delta,
            type,
            staffName: actor,
            barcodeUsed: meta?.barcodeUsed,
            imeiNote: meta?.imeiNote,
            note: meta?.note,
          });
          setVariants((prev) =>
            prev.map((v) => (v.id === res.variant.id ? res.variant : v))
          );
          setMovements((prev) =>
            prev.map((m) => (m.id === optimisticMovement.id ? res.movement : m))
          );
          setSyncStatus((prev) => ({
            ...prev,
            state: 'synced',
            lastSyncedAt: new Date().toISOString(),
            errorMessage: undefined,
          }));
          return res.movement;
        } catch (err) {
          enqueueOp({
            id: generateUuid(),
            kind: 'adjust',
            createdAt: nowIso,
            payload: {
              variantId,
              delta,
              type,
              staffName: actor,
              barcodeUsed: meta?.barcodeUsed,
              imeiNote: meta?.imeiNote,
              note: meta?.note,
              localMovementId: optimisticMovement.id,
            },
          });
          setSyncStatus((prev) => ({
            ...prev,
            state: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
            errorMessage: err instanceof Error ? err.message : 'Bulut senkronizasyon hatası',
          }));
        }
      }

      return optimisticMovement;
    },
    [enqueueOp, notifyLocalTabs]
  );

  const undoLastAction = useCallback(async () => {
    const currentUndo = undoEntry;
    if (!currentUndo) {
      return;
    }
    setUndoEntry(null);
    await adjustStock(currentUndo.variantId, -currentUndo.delta, 'adjust', {
      note: `Geri alındı: ${currentUndo.label}`,
      skipUndo: true,
    });
  }, [undoEntry, adjustStock]);

  const findVariantByBarcode = useCallback((barcode: string): StockVariant | undefined => {
    const targetKey = normalizeBarcodeKey(barcode);
    if (!targetKey) {
      return undefined;
    }
    return variantsRef.current.find((variant) =>
      variant.barcodes.some((b) => normalizeBarcodeKey(b) === targetKey)
    );
  }, []);

  const bindBarcodeToVariant = useCallback(
    async (variantId: string, barcode: string) => {
      const normalized = barcode.trim().replace(/[\s-]/g, '');
      if (!normalized) {
        return;
      }

      const normKey = normalizeBarcodeKey(normalized);
      const nowIso = new Date().toISOString();
      const actor = staffRef.current || 'Sistem';
      const touchedVariants: StockVariant[] = [];

      setVariants((prev) =>
        prev.map((v) => {
          if (v.id === variantId) {
            const exists = v.barcodes.some((b) => normalizeBarcodeKey(b) === normKey);
            if (exists) {
              return v;
            }
            const updated: StockVariant = {
              ...v,
              barcodes: [...v.barcodes, normalized],
              updatedAt: nowIso,
              updatedBy: actor,
            };
            touchedVariants.push(updated);
            return updated;
          }

          const hadBarcode = v.barcodes.some((b) => normalizeBarcodeKey(b) === normKey);
          if (!hadBarcode) {
            return v;
          }
          const cleaned: StockVariant = {
            ...v,
            barcodes: v.barcodes.filter((b) => normalizeBarcodeKey(b) !== normKey),
            updatedAt: nowIso,
            updatedBy: actor,
          };
          touchedVariants.push(cleaned);
          return cleaned;
        })
      );

      notifyLocalTabs();

      const cfg = cloudConfigRef.current;
      if (cfg.enabled) {
        for (const updatedVariant of touchedVariants) {
          try {
            await upsertVariantCloud(cfg, updatedVariant);
          } catch {
            enqueueOp({
              id: generateUuid(),
              kind: 'upsert',
              createdAt: nowIso,
              payload: { variant: updatedVariant },
            });
          }
        }
      }
    },
    [enqueueOp, notifyLocalTabs]
  );

  const unbindBarcodeFromVariant = useCallback(
    async (variantId: string, barcode: string) => {
      const normKey = normalizeBarcodeKey(barcode);
      const nowIso = new Date().toISOString();
      const actor = staffRef.current || 'Sistem';
      let updatedTarget: StockVariant | null = null;

      setVariants((prev) =>
        prev.map((v) => {
          if (v.id !== variantId) {
            return v;
          }
          updatedTarget = {
            ...v,
            barcodes: v.barcodes.filter((b) => normalizeBarcodeKey(b) !== normKey),
            updatedAt: nowIso,
            updatedBy: actor,
          };
          return updatedTarget;
        })
      );

      notifyLocalTabs();

      const cfg = cloudConfigRef.current;
      if (cfg.enabled && updatedTarget) {
        const variantToSync = updatedTarget;
        try {
          await upsertVariantCloud(cfg, variantToSync);
        } catch {
          enqueueOp({
            id: generateUuid(),
            kind: 'upsert',
            createdAt: nowIso,
            payload: { variant: variantToSync },
          });
        }
      }
    },
    [enqueueOp, notifyLocalTabs]
  );

  const addVariant = useCallback(
    async (input: NewVariantInput): Promise<StockVariant> => {
      const nowIso = new Date().toISOString();
      const actor = staffRef.current || 'Sistem';
      const storeCode = cloudConfigRef.current.storeCode || DEFAULT_STORE_CODE;

      const created: StockVariant = {
        id: generateUuid(),
        storeCode,
        series: input.series,
        model: input.model.trim(),
        storage: input.storage.trim(),
        colorName: input.colorName.trim(),
        colorHex: input.colorHex,
        skuCode: input.skuCode?.trim() || undefined,
        quantity: Math.max(0, input.quantity),
        minStock: input.minStock ?? 2,
        barcodes: input.barcodes ?? [],
        updatedAt: nowIso,
        updatedBy: actor,
      };

      const initMovement: StockMovement = {
        id: generateUuid(),
        storeCode,
        variantId: created.id,
        modelSnapshot: created.model,
        storageSnapshot: created.storage,
        colorSnapshot: created.colorName,
        type: 'init',
        delta: created.quantity,
        prevQty: 0,
        newQty: created.quantity,
        barcodeUsed: created.barcodes[0],
        staffName: actor,
        note: 'Yeni varyant eklendi',
        createdAt: nowIso,
      };

      setVariants((prev) => [created, ...prev]);
      setMovements((prev) => [initMovement, ...prev].slice(0, 300));
      notifyLocalTabs();

      const cfg = cloudConfigRef.current;
      if (cfg.enabled) {
        try {
          const saved = await upsertVariantCloud(cfg, created);
          setVariants((prev) => prev.map((v) => (v.id === created.id ? saved : v)));
          return saved;
        } catch {
          enqueueOp({
            id: generateUuid(),
            kind: 'upsert',
            createdAt: nowIso,
            payload: { variant: created },
          });
        }
      }

      return created;
    },
    [enqueueOp, notifyLocalTabs]
  );

  const updateVariant = useCallback(
    async (id: string, patch: Partial<Omit<StockVariant, 'id' | 'storeCode'>>) => {
      const existing = variantsRef.current.find((v) => v.id === id);
      if (!existing) {
        return;
      }

      const nowIso = new Date().toISOString();
      const actor = staffRef.current || 'Sistem';
      const nextQty =
        patch.quantity !== undefined ? Math.max(0, patch.quantity) : existing.quantity;

      const updated: StockVariant = {
        ...existing,
        ...patch,
        quantity: nextQty,
        updatedAt: nowIso,
        updatedBy: actor,
      };

      setVariants((prev) => prev.map((v) => (v.id === id ? updated : v)));

      if (nextQty !== existing.quantity) {
        const movement: StockMovement = {
          id: generateUuid(),
          storeCode: existing.storeCode,
          variantId: existing.id,
          modelSnapshot: updated.model,
          storageSnapshot: updated.storage,
          colorSnapshot: updated.colorName,
          type: 'adjust',
          delta: nextQty - existing.quantity,
          prevQty: existing.quantity,
          newQty: nextQty,
          staffName: actor,
          note: 'Varyant düzenleme ile güncellendi',
          createdAt: nowIso,
        };
        setMovements((prev) => [movement, ...prev].slice(0, 300));
      }

      notifyLocalTabs();

      const cfg = cloudConfigRef.current;
      if (cfg.enabled) {
        try {
          await upsertVariantCloud(cfg, updated);
        } catch {
          enqueueOp({
            id: generateUuid(),
            kind: 'upsert',
            createdAt: nowIso,
            payload: { variant: updated },
          });
        }
      }
    },
    [enqueueOp, notifyLocalTabs]
  );

  const deleteVariant = useCallback(
    async (id: string) => {
      const nowIso = new Date().toISOString();
      setVariants((prev) => prev.filter((v) => v.id !== id));
      notifyLocalTabs();

      const cfg = cloudConfigRef.current;
      if (cfg.enabled) {
        try {
          await deleteVariantCloud(cfg, id);
        } catch {
          enqueueOp({
            id: generateUuid(),
            kind: 'delete',
            createdAt: nowIso,
            payload: { id },
          });
        }
      }
    },
    [enqueueOp, notifyLocalTabs]
  );

  const deleteModel = useCallback(
    async (model: string) => {
      const nowIso = new Date().toISOString();
      const targetNorm = normalizeTurkish(model);
      setVariants((prev) => prev.filter((v) => normalizeTurkish(v.model) !== targetNorm));
      notifyLocalTabs();

      const cfg = cloudConfigRef.current;
      if (cfg.enabled) {
        try {
          await deleteModelCloud(cfg, model);
        } catch {
          enqueueOp({
            id: generateUuid(),
            kind: 'delete_model',
            createdAt: nowIso,
            payload: { model },
          });
        }
      }
    },
    [enqueueOp, notifyLocalTabs]
  );

  const bulkImportVariants = useCallback(
    async (
      parsedItems: ParsedNoteItem[],
      mode: 'merge' | 'replace'
    ): Promise<{ added: number; updated: number }> => {
      const nowIso = new Date().toISOString();
      const actor = staffRef.current || 'Sistem';
      const storeCode = cloudConfigRef.current.storeCode || DEFAULT_STORE_CODE;

      let added = 0;
      let updated = 0;
      const newMovements: StockMovement[] = [];
      let nextVariants: StockVariant[];

      if (mode === 'replace') {
        nextVariants = parsedItems.map((item) => {
          added += 1;
          const v: StockVariant = {
            id: generateUuid(),
            storeCode,
            series: item.series,
            model: item.model,
            storage: item.storage,
            colorName: item.colorName,
            colorHex: item.colorHex,
            quantity: Math.max(0, item.quantity),
            minStock: 2,
            barcodes: [],
            updatedAt: nowIso,
            updatedBy: actor,
          };
          newMovements.push({
            id: generateUuid(),
            storeCode,
            variantId: v.id,
            modelSnapshot: v.model,
            storageSnapshot: v.storage,
            colorSnapshot: v.colorName,
            type: 'init',
            delta: v.quantity,
            prevQty: 0,
            newQty: v.quantity,
            staffName: actor,
            note: 'Not içe aktarma (liste değiştirildi)',
            createdAt: nowIso,
          });
          return v;
        });
      } else {
        const working = [...variantsRef.current];
        const makeKey = (model: string, storage: string, color: string) =>
          `${normalizeTurkish(model)}::${normalizeTurkish(storage)}::${normalizeTurkish(color)}`;

        for (const item of parsedItems) {
          const key = makeKey(item.model, item.storage, item.colorName);
          const idx = working.findIndex(
            (v) => makeKey(v.model, v.storage, v.colorName) === key
          );

          if (idx !== -1) {
            const existing = working[idx];
            const targetQty = item.needsCount
              ? existing.quantity
              : Math.max(0, item.quantity);

            if (targetQty !== existing.quantity) {
              working[idx] = {
                ...existing,
                quantity: targetQty,
                updatedAt: nowIso,
                updatedBy: actor,
              };
              updated += 1;
              newMovements.push({
                id: generateUuid(),
                storeCode: existing.storeCode,
                variantId: existing.id,
                modelSnapshot: existing.model,
                storageSnapshot: existing.storage,
                colorSnapshot: existing.colorName,
                type: 'adjust',
                delta: targetQty - existing.quantity,
                prevQty: existing.quantity,
                newQty: targetQty,
                staffName: actor,
                note: 'Not içe aktarma ile güncellendi',
                createdAt: nowIso,
              });
            }
          } else {
            const created: StockVariant = {
              id: generateUuid(),
              storeCode,
              series: item.series,
              model: item.model,
              storage: item.storage,
              colorName: item.colorName,
              colorHex: item.colorHex,
              quantity: Math.max(0, item.quantity),
              minStock: 2,
              barcodes: [],
              updatedAt: nowIso,
              updatedBy: actor,
            };
            working.unshift(created);
            added += 1;
            newMovements.push({
              id: generateUuid(),
              storeCode,
              variantId: created.id,
              modelSnapshot: created.model,
              storageSnapshot: created.storage,
              colorSnapshot: created.colorName,
              type: 'init',
              delta: created.quantity,
              prevQty: 0,
              newQty: created.quantity,
              staffName: actor,
              note: 'Not içe aktarma ile eklendi',
              createdAt: nowIso,
            });
          }
        }
        nextVariants = working;
      }

      setVariants(nextVariants);
      if (newMovements.length > 0) {
        setMovements((prev) => [...newMovements, ...prev].slice(0, 300));
      }
      notifyLocalTabs();

      const cfg = cloudConfigRef.current;
      if (cfg.enabled) {
        try {
          await uploadSeedToCloud(cfg, nextVariants, newMovements);
        } catch {
          for (const v of nextVariants) {
            enqueueOp({
              id: generateUuid(),
              kind: 'upsert',
              createdAt: nowIso,
              payload: { variant: v },
            });
          }
        }
      }

      return { added, updated };
    },
    [enqueueOp, notifyLocalTabs]
  );

  const setStaffName = useCallback((name: string) => {
    const clean = migrateLegacyStaffName(name) || 'Sefa';
    setStaffNameState(clean);
    try {
      localStorage.setItem(STORAGE_KEYS.staff, clean);
    } catch {
      // Yoksay.
    }
  }, []);

  const addStaffMember = useCallback(
    (name: string) => {
      const clean = migrateLegacyStaffName(name);
      if (!clean) {
        return;
      }
      setStaffList((prev) => {
        const key = clean.toLocaleLowerCase('tr-TR');
        const existing = prev.find((n) => n.toLocaleLowerCase('tr-TR') === key);
        if (existing) {
          return prev;
        }
        const next = [...prev, clean];
        writeStorageJson(STORAGE_KEYS.staffList, next);
        return next;
      });
      setStaffName(clean);
    },
    [setStaffName]
  );

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEYS.sound, String(next));
      } catch {
        // Yoksay.
      }
      return next;
    });
  }, []);

  const connectCloud = useCallback(
    async (config: CloudConfig): Promise<{ ok: boolean; error?: string }> => {
      const trimmedKey = config.anonKey.trim();
      if (isSecretSupabaseKey(trimmedKey)) {
        return {
          ok: false,
          error:
            'Güvenlik uyarısı: Secret key tarayıcıda kullanılmaz; sadece Publishable / Anon key girin!',
        };
      }

      const normalized: CloudConfig = {
        url: config.url.trim().replace(/\/+$/, ''),
        anonKey: trimmedKey,
        storeCode: config.storeCode.trim() || DEFAULT_STORE_CODE,
        enabled: true,
      };

      try {
        const snapshot = await fetchStoreSnapshot(normalized);
        cloudNoticeRef.current = undefined;
        writeStorageJson(STORAGE_KEYS.cloudConfig, normalized);
        setCloudConfig(normalized);
        if (snapshot.variants.length > 0 || snapshot.movements.length > 0) {
          setVariants(snapshot.variants);
          setMovements(snapshot.movements);
        } else if (variantsRef.current.length > 0) {
          await uploadSeedToCloud(cloudConfig, variantsRef.current, movementsRef.current);
        }
        return { ok: true };
      } catch (err) {
        const msg = formatSupabaseError(err, 'Supabase bağlantısı başarısız.');
        if (isMissingTableError(err)) {
          cloudNoticeRef.current = msg;
        }
        return {
          ok: false,
          error: msg,
        };
      }
    },
    []
  );

  const disconnectCloud = useCallback(() => {
    cloudNoticeRef.current = undefined;
    const nextDisabled: CloudConfig = { ...cloudConfigRef.current, enabled: false };
    writeStorageJson(STORAGE_KEYS.cloudConfig, nextDisabled);
    setCloudConfig(nextDisabled);
    setSyncStatus({
      mode: 'local',
      state: 'synced',
      pendingCount: pendingOpsRef.current.length,
      onlinePeers: [],
      errorMessage: undefined,
    });
  }, []);

  const pushLocalToCloud = useCallback(async (): Promise<{
    ok: boolean;
    error?: string;
  }> => {
    const cfg = cloudConfigRef.current;
    if (!cfg.enabled || !cfg.url || !cfg.anonKey) {
      return { ok: false, error: 'Önce Supabase bağlantısını etkinleştirin.' };
    }

    try {
      setSyncStatus((prev) => ({ ...prev, state: 'syncing', errorMessage: undefined }));
      await uploadSeedToCloud(cfg, variantsRef.current, movementsRef.current);
      const snapshot = await fetchStoreSnapshot(cfg);
      setVariants(snapshot.variants);
      setMovements(snapshot.movements);
      setSyncStatus((prev) => ({
        ...prev,
        state: 'synced',
        lastSyncedAt: new Date().toISOString(),
        errorMessage: undefined,
      }));
      return { ok: true };
    } catch (err) {
      const msg = formatSupabaseError(err, 'Buluta aktarma başarısız.');
      setSyncStatus((prev) => ({ ...prev, state: 'error', errorMessage: msg }));
      return { ok: false, error: msg };
    }
  }, []);

  const exportJsonBackup = useCallback((): string => {
    return JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        storeCode: cloudConfigRef.current.storeCode || DEFAULT_STORE_CODE,
        variants: variantsRef.current,
        movements: movementsRef.current,
      },
      null,
      2
    );
  }, []);

  const importJsonBackup = useCallback(
    (jsonText: string): { ok: boolean; message: string } => {
      try {
        const parsed = JSON.parse(jsonText) as {
          variants?: StockVariant[];
          movements?: StockMovement[];
        };
        if (!Array.isArray(parsed.variants)) {
          return { ok: false, message: 'Geçersiz yedek dosyası: variants dizisi bulunamadı.' };
        }
        setVariants(parsed.variants);
        setMovements(Array.isArray(parsed.movements) ? parsed.movements : []);
        notifyLocalTabs();
        return {
          ok: true,
          message: `${parsed.variants.length} varyant başarıyla geri yüklendi.`,
        };
      } catch {
        return { ok: false, message: 'JSON formatı ayrıştırılamadı.' };
      }
    },
    [notifyLocalTabs]
  );

  const resetToSeedData = useCallback(() => {
    const storeCode = cloudConfigRef.current.storeCode || DEFAULT_STORE_CODE;
    const seed = createSeedData(storeCode);
    setVariants(seed.variants);
    setMovements(seed.movements);
    setUndoEntry(null);
    setPendingOps([]);
    notifyLocalTabs();
    if (cloudConfigRef.current.enabled) {
      void uploadSeedToCloud(cloudConfigRef.current, seed.variants, seed.movements);
    }
  }, [notifyLocalTabs]);

  const dismissUndo = useCallback(() => {
    setUndoEntry(null);
  }, []);

  const dismissDeepLink = useCallback(() => {
    setPendingDeepLink(null);
  }, []);

  const value: InventoryContextValue = {
    variants,
    movements,
    staffName,
    staffList,
    theme,
    soundEnabled,
    cloudConfig,
    syncStatus,
    undoEntry,
    pendingDeepLink,
    dismissUndo,
    dismissDeepLink,
    adjustStock,
    undoLastAction,
    findVariantByBarcode,
    bindBarcodeToVariant,
    unbindBarcodeFromVariant,
    addVariant,
    updateVariant,
    deleteVariant,
    deleteModel,
    bulkImportVariants,
    setStaffName,
    addStaffMember,
    toggleTheme,
    toggleSound,
    connectCloud,
    disconnectCloud,
    pushLocalToCloud,
    flushPendingQueue,
    exportJsonBackup,
    importJsonBackup,
    resetToSeedData,
  };

  return <InventoryContext.Provider value={value}>{children}</InventoryContext.Provider>;
}

export function useInventory(): InventoryContextValue {
  const ctx = useContext(InventoryContext);
  if (!ctx) {
    throw new Error('useInventory sadece InventoryProvider içinde kullanılabilir.');
  }
  return ctx;
}
