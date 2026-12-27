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
  MemberRole,
  MemberStatus,
  MonthlyTargetConfig,
  MovementType,
  NewVariantInput,
  ParsedNoteItem,
  PendingOperation,
  StockMovement,
  StockVariant,
  StoreMemberProfile,
  SyncStatus,
  ThemeMode,
  UndoEntry,
} from '../types/inventory';
import {
  CRITICAL_STOCK_THRESHOLD,
  DEFAULT_STORE_CODE,
} from '../data/seedData';
import {
  DEFAULT_FLAGSHIP_TARGET,
  DEFAULT_MASS_TARGET,
  sanitizeCommissionRates,
  sanitizeCommissionTiersByCategory,
  type CommissionRatesBySegment,
  type CommissionTiersByCategory,
} from '../data/commissionConfig';
import {
  buildVariantKey,
  canonicalizeModelName,
  canonicalizeStorage,
  getModelDedupeKey,
} from '../data/samsungCatalog';
import { canonicalizeColorName, normalizeTurkish, resolveColorHex } from '../utils/colors';
import { sanitizeTeknosaUrl } from '../utils/priceUtils';
import {
  sanitizeNonNegativeInt,
  sanitizeStoredMovements,
  sanitizeStoredVariants,
  validateBackupPayload,
} from '../utils/validation';
import {
  type CloudAuthUser,
  MISSING_MIGRATION_004_TR_MESSAGE,
  adminUpdateStoreMemberCloud,
  createLocalBroadcastSync,
  deleteVariantCloud,
  deleteVariantsByIdsCloud,
  fetchAllStoreMembersCloud,
  fetchMonthlyTargetsCloud,
  fetchMovementsByDateRange,
  fetchOrCreateMyMemberProfile,
  fetchStoreSnapshot,
  formatSupabaseError,
  getCloudSession,
  getEnvCloudDefaults,
  insertInitMovementCloud,
  isMissingTableError,
  isRetryableSyncError,
  isSecretSupabaseKey,
  replaceStoreInventoryCloud,
  resolveStaffNameFromEmail,
  rpcAdjustStock,
  sendCloudPasswordReset,
  signInCloudWithGoogle,
  signInCloudWithPassword,
  signOutCloudSession,
  signUpCloudWithPassword,
  subscribeToAuthChanges,
  subscribeToStore,
  updateCloudPassword,
  updateVariantFieldsCloud,
  uploadSeedToCloud,
  upsertMonthlyTargetCloud,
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
  authUser: 'stok_auth_user_v1',
  monthlyTargets: 'stok_monthly_targets_v1',
  cleanEpoch: 'stok_clean_epoch_v2',
  returnedIds: 'stok_returned_ids_v1',
  readCriticalNotifs: 'stok_read_critical_notifications_v1',
  passwordRecovery: 'stok_password_recovery_v1',
} as const;

function readPasswordRecoveryFlag(): boolean {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(STORAGE_KEYS.passwordRecovery) === '1';
  } catch {
    return false;
  }
}

function writePasswordRecoveryFlag(active: boolean): void {
  try {
    if (typeof sessionStorage === 'undefined') {
      return;
    }
    if (active) {
      sessionStorage.setItem(STORAGE_KEYS.passwordRecovery, '1');
    } else {
      sessionStorage.removeItem(STORAGE_KEYS.passwordRecovery);
    }
  } catch {
    // Depolama erişimi kısıtlı olabilir.
  }
}

const CLEAN_EPOCH_VALUE = '2026-11-28-zero-reset';

function clearCachedInventoryClientState(): void {
  try {
    localStorage.removeItem(STORAGE_KEYS.variants);
    localStorage.removeItem(STORAGE_KEYS.movements);
    localStorage.removeItem(STORAGE_KEYS.pendingOps);
    localStorage.removeItem(STORAGE_KEYS.monthlyTargets);
    localStorage.removeItem(STORAGE_KEYS.returnedIds);
    localStorage.removeItem(STORAGE_KEYS.readCriticalNotifs);
  } catch {
    // Depolama erişimi kısıtlı olabilir.
  }
}

function ensureCleanEpochInitialized(): boolean {
  try {
    if (localStorage.getItem(STORAGE_KEYS.cleanEpoch) === CLEAN_EPOCH_VALUE) {
      return false;
    }
    clearCachedInventoryClientState();
    localStorage.setItem(STORAGE_KEYS.cleanEpoch, CLEAN_EPOCH_VALUE);
    return true;
  } catch {
    return false;
  }
}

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

function getNormalizedVariantKey(model: string, storage: string, colorName: string): string {
  return buildVariantKey(
    canonicalizeModelName(model) || model,
    canonicalizeStorage(storage) || storage,
    canonicalizeColorName(colorName) || colorName
  );
}

function resolveCanonicalInventoryModel(
  rawModel: string,
  existingVariants: StockVariant[]
): string {
  const canonical = canonicalizeModelName(rawModel) || rawModel.trim();
  if (!canonical) {
    return '';
  }
  const dedupeKey = getModelDedupeKey(canonical);
  const existingMatch = existingVariants.find((v) => getModelDedupeKey(v.model) === dedupeKey);
  if (existingMatch) {
    return canonicalizeModelName(existingMatch.model) || existingMatch.model;
  }
  return canonical;
}

interface AdjustMeta {
  barcodeUsed?: string;
  imeiNote?: string;
  note?: string;
  skipUndo?: boolean;
}

export type AddVariantResult =
  | { status: 'created'; variant: StockVariant }
  | { status: 'duplicate'; existing: StockVariant };

export type UpdateVariantResult = { ok: true } | { ok: false; error: string };

export interface PriceBatchUpdateInput {
  variantId?: string;
  model?: string;
  storage?: string;
  teknosaPrice?: number | null;
  teknosaUrl?: string | null;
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
  authUser: CloudAuthUser | null;
  authLoading: boolean;
  memberProfile: StoreMemberProfile | null;
  memberLoading: boolean;
  memberError: string | null;
  isPasswordRecovery: boolean;
  storeMembers: StoreMemberProfile[];
  storeMembersLoading: boolean;
  undoEntry: UndoEntry | null;
  dismissUndo: () => void;
  dismissSyncError: () => void;
  signInWithCredentials: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  signUpWithCredentials: (
    fullName: string,
    email: string,
    password: string
  ) => Promise<{ ok: boolean; needsEmailConfirmation?: boolean; error?: string }>;
  signInWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  requestPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string }>;
  completePasswordReset: (newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  refreshMemberProfile: () => Promise<void>;
  refreshStoreMembers: () => Promise<void>;
  updateStoreMember: (params: {
    targetUserId: string;
    status: MemberStatus;
    staffName?: string | null;
    storeCode?: string | null;
    role?: MemberRole | null;
  }) => Promise<{ ok: boolean; member?: StoreMemberProfile; error?: string }>;
  signOutCloud: () => Promise<void>;
  adjustStock: (
    variantId: string,
    delta: number,
    type: MovementType,
    meta?: AdjustMeta
  ) => Promise<StockMovement | null>;
  undoLastAction: () => Promise<void>;
  findVariantByBarcode: (barcode: string) => StockVariant | undefined;
  findVariantByKey: (model: string, storage: string, colorName: string) => StockVariant | undefined;
  bindBarcodeToVariant: (variantId: string, barcode: string) => Promise<void>;
  unbindBarcodeFromVariant: (variantId: string, barcode: string) => Promise<void>;
  addVariant: (input: NewVariantInput) => Promise<AddVariantResult>;
  updateVariant: (
    id: string,
    patch: Partial<Omit<StockVariant, 'id' | 'storeCode'>>
  ) => Promise<UpdateVariantResult>;
  deleteVariant: (id: string) => Promise<void>;
  deleteModel: (model: string) => Promise<void>;
  bulkImportVariants: (
    parsedItems: ParsedNoteItem[],
    mode: 'merge' | 'replace'
  ) => Promise<{ added: number; updated: number }>;
  batchUpdatePrices: (
    updates: PriceBatchUpdateInput[]
  ) => Promise<{ updatedCount: number; cloudError?: string }>;
  setStaffName: (name: string) => void;
  addStaffMember: (name: string) => void;
  toggleTheme: () => void;
  toggleSound: () => void;
  connectCloud: (config: CloudConfig) => Promise<{ ok: boolean; error?: string }>;
  disconnectCloud: () => void;
  reconnectCloud: () => void;
  pushLocalToCloud: () => Promise<{ ok: boolean; error?: string }>;
  flushPendingQueue: () => Promise<void>;
  exportJsonBackup: () => string;
  importJsonBackup: (jsonText: string) => Promise<{ ok: boolean; message: string }>;
  resetAllDataToEmpty: () => Promise<void>;
  fetchMovementsInRange: (
    startDate: Date,
    endDate: Date
  ) => Promise<{ movements: StockMovement[]; source: 'cloud' | 'local'; error?: string }>;
  monthlyTargets: Record<string, MonthlyTargetConfig>;
  getMonthlyTarget: (monthKey: string) => MonthlyTargetConfig;
  saveMonthlyTarget: (
    monthKey: string,
    flagshipTarget: number,
    massTarget: number,
    commissionRates?: CommissionRatesBySegment | null,
    tierPercentages?: CommissionTiersByCategory | null
  ) => Promise<{ ok: boolean; error?: string }>;
}

const InventoryContext = createContext<InventoryContextValue | null>(null);

function generateUuid(): string {
  if (typeof crypto !== 'undefined') {
    if (typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    if (typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
      return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10, 16).join('')}`;
    }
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
  ensureCleanEpochInitialized();

  const rawVariants = readStorageJson<unknown>(STORAGE_KEYS.variants);
  const rawMovements = readStorageJson<unknown>(STORAGE_KEYS.movements);

  if (Array.isArray(rawVariants)) {
    const sanitizedVariants = sanitizeStoredVariants(rawVariants) ?? [];
    let variantsChanged = sanitizedVariants.length !== rawVariants.length;
    const migratedVariants = sanitizedVariants.map((v) => {
      const nextBy = migrateLegacyStaffName(v.updatedBy || 'Sefa') || 'Sefa';
      const nextMinStock = Math.max(CRITICAL_STOCK_THRESHOLD, v.minStock);
      if (nextBy !== v.updatedBy || nextMinStock !== v.minStock) {
        variantsChanged = true;
        return { ...v, updatedBy: nextBy, minStock: nextMinStock };
      }
      return v;
    });

    const sanitizedMovements = sanitizeStoredMovements(rawMovements);
    let movementsChanged =
      Array.isArray(rawMovements) && sanitizedMovements.length !== rawMovements.length;
    const migratedMovements = sanitizedMovements.map((m) => {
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

  return { variants: [], movements: [] };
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

function loadInitialCloudConfig(): CloudConfig {
  const envDefaults = getEnvCloudDefaults();
  if (envDefaults.enabled) {
    return envDefaults;
  }

  const stored = readStorageJson<CloudConfig>(STORAGE_KEYS.cloudConfig);
  if (stored && typeof stored.storeCode === 'string') {
    return {
      ...stored,
      enabled:
        Boolean(stored.enabled && stored.url && stored.anonKey) &&
        !isSecretSupabaseKey(stored.anonKey),
    };
  }

  return envDefaults;
}

function loadCachedAuthUser(): CloudAuthUser | null {
  const stored = readStorageJson<unknown>(STORAGE_KEYS.authUser);
  if (
    stored &&
    typeof stored === 'object' &&
    !Array.isArray(stored) &&
    typeof (stored as Record<string, unknown>).id === 'string' &&
    typeof (stored as Record<string, unknown>).email === 'string'
  ) {
    const rec = stored as Record<string, unknown>;
    const id = (rec.id as string).trim();
    const email = (rec.email as string).trim();
    const fullName =
      typeof rec.fullName === 'string' && rec.fullName.trim() ? rec.fullName.trim() : undefined;
    if (id && email) {
      return { id, email, ...(fullName ? { fullName } : {}) };
    }
  }
  return null;
}

/** Kuyruk JSON olarak saklanır; undefined alanlar kaybolmasın diye null yazılır. */
function toQueuedPatch(patch: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v === undefined ? null : v]));
}

const MONTH_KEY_RE = /^\d{4}-\d{2}$/;

function loadInitialMonthlyTargets(): Record<string, MonthlyTargetConfig> {
  const stored = readStorageJson<unknown>(STORAGE_KEYS.monthlyTargets);
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) {
    return {};
  }
  const clean: Record<string, MonthlyTargetConfig> = {};
  for (const [key, val] of Object.entries(stored as Record<string, unknown>)) {
    if (!MONTH_KEY_RE.test(key) || !val || typeof val !== 'object' || Array.isArray(val)) {
      continue;
    }
    const rec = val as Record<string, unknown>;
    clean[key] = {
      monthKey: key,
      flagshipTarget: sanitizeNonNegativeInt(rec.flagshipTarget, DEFAULT_FLAGSHIP_TARGET),
      massTarget: sanitizeNonNegativeInt(rec.massTarget, DEFAULT_MASS_TARGET),
      ...(rec.commissionRates ? { commissionRates: sanitizeCommissionRates(rec.commissionRates) } : {}),
      ...(rec.tierPercentages
        ? { tierPercentages: sanitizeCommissionTiersByCategory(rec.tierPercentages) }
        : {}),
      updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : '',
      updatedBy: typeof rec.updatedBy === 'string' && rec.updatedBy.trim() ? rec.updatedBy.trim() : 'Sistem',
    };
  }
  return clean;
}

export function InventoryProvider({ children }: { children: ReactNode }) {
  const clientIdRef = useRef<string>(generateUuid());
  const initialDataRef = useRef(loadInitialDataset());
  const initialCloudRef = useRef<CloudConfig>(loadInitialCloudConfig());
  const initialAuthRef = useRef<CloudAuthUser | null>(
    initialCloudRef.current.enabled ? loadCachedAuthUser() : null
  );

  const [variants, setVariants] = useState<StockVariant[]>(initialDataRef.current.variants);
  const [movements, setMovements] = useState<StockMovement[]>(
    initialDataRef.current.movements
  );
  const [staffName, setStaffNameState] = useState<string>(loadInitialStaff);
  const [staffList, setStaffList] = useState<string[]>(loadInitialStaffList);
  const [theme, setTheme] = useState<ThemeMode>(loadInitialTheme);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(loadInitialSound);
  const [cloudConfig, setCloudConfig] = useState<CloudConfig>(initialCloudRef.current);
  const [pendingOps, setPendingOps] = useState<PendingOperation[]>(() => {
    const raw = readStorageJson<PendingOperation[]>(STORAGE_KEYS.pendingOps);
    return Array.isArray(raw) ? raw : [];
  });
  const [undoEntry, setUndoEntry] = useState<UndoEntry | null>(null);
  const [authUser, setAuthUser] = useState<CloudAuthUser | null>(initialAuthRef.current);
  // Cold start: getCloudSession() token'ı doğrulamadan ensure_my_member_profile çalışmasın
  const [authLoading, setAuthLoading] = useState<boolean>(
    () => initialCloudRef.current.enabled
  );
  const [memberProfile, setMemberProfile] = useState<StoreMemberProfile | null>(null);
  const [memberLoading, setMemberLoading] = useState<boolean>(false);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(readPasswordRecoveryFlag);
  const [storeMembers, setStoreMembers] = useState<StoreMemberProfile[]>([]);
  const [storeMembersLoading, setStoreMembersLoading] = useState(false);
  const [reconnectNonce, setReconnectNonce] = useState(0);
  const [monthlyTargets, setMonthlyTargets] = useState<Record<string, MonthlyTargetConfig>>(
    loadInitialMonthlyTargets
  );
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => {
    const raw = readStorageJson<PendingOperation[]>(STORAGE_KEYS.pendingOps);
    const initialPending = Array.isArray(raw) ? raw.length : 0;
    return {
      mode: initialCloudRef.current.enabled ? 'cloud' : 'local',
      state: initialCloudRef.current.enabled ? 'syncing' : 'synced',
      pendingCount: initialPending,
      onlinePeers: [],
    };
  });

  const variantsRef = useRef(variants);
  variantsRef.current = variants;
  const movementsRef = useRef(movements);
  movementsRef.current = movements;
  const staffRef = useRef(staffName);
  staffRef.current = staffName;
  const staffListRef = useRef(staffList);
  staffListRef.current = staffList;
  const cloudConfigRef = useRef(cloudConfig);
  cloudConfigRef.current = cloudConfig;
  const authUserRef = useRef(authUser);
  authUserRef.current = authUser;
  const memberProfileRef = useRef(memberProfile);
  memberProfileRef.current = memberProfile;
  const isPasswordRecoveryRef = useRef(isPasswordRecovery);
  isPasswordRecoveryRef.current = isPasswordRecovery;
  const appliedMemberUserIdRef = useRef<string | null>(null);
  const monthlyTargetsRef = useRef(monthlyTargets);
  monthlyTargetsRef.current = monthlyTargets;
  const pendingOpsRef = useRef(pendingOps);
  pendingOpsRef.current = pendingOps;

  const broadcastRef = useRef<ReturnType<typeof createLocalBroadcastSync> | null>(null);
  const realtimeHandleRef = useRef<ReturnType<typeof subscribeToStore> | null>(null);
  const isFlushingRef = useRef(false);
  const isRealtimeSyncedRef = useRef(false);
  const reconnectAttemptRef = useRef(0);
  const reconnectTimerRef = useRef<number | null>(null);
  const cloudNoticeRef = useRef<string | undefined>(undefined);
  const addStaffMemberRef = useRef<(name: string) => void>(() => {});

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
    const channel = createLocalBroadcastSync(
      clientIdRef.current,
      cloudConfig.storeCode || DEFAULT_STORE_CODE,
      () => {
        if (
          cloudConfigRef.current.enabled &&
          (memberProfileRef.current?.status !== 'approved' || isPasswordRecoveryRef.current)
        ) {
          return;
        }
        const rawVariants = readStorageJson<unknown>(STORAGE_KEYS.variants);
        const rawMovements = readStorageJson<unknown>(STORAGE_KEYS.movements);
        const sanitizedVariants = sanitizeStoredVariants(rawVariants);
        if (sanitizedVariants) {
          setVariants(sanitizedVariants);
        }
        if (rawMovements !== null) {
          setMovements(sanitizeStoredMovements(rawMovements));
        }
      }
    );

    broadcastRef.current = channel;
    return () => {
      channel.close();
      broadcastRef.current = null;
    };
  }, [cloudConfig.storeCode]);

  const notifyLocalTabs = useCallback(() => {
    broadcastRef.current?.notifyChange();
  }, []);

  const enqueueOp = useCallback((op: PendingOperation) => {
    const storeCode = op.storeCode || cloudConfigRef.current.storeCode || DEFAULT_STORE_CODE;
    const withStore: PendingOperation = { ...op, storeCode };
    setPendingOps((prev) => {
      if (prev.some((existing) => existing.id === withStore.id)) {
        return prev;
      }
      const next = [...prev, withStore];
      writeStorageJson(STORAGE_KEYS.pendingOps, next);
      return next;
    });
  }, []);

  const flushPendingQueue = useCallback(async () => {
    if (isFlushingRef.current) {
      return;
    }

    const cfg = cloudConfigRef.current;
    const queue = pendingOpsRef.current;
    if (!cfg.enabled || queue.length === 0) {
      return;
    }
    if (memberProfileRef.current?.status !== 'approved' || isPasswordRecoveryRef.current) {
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncStatus((prev) => ({ ...prev, state: 'offline' }));
      return;
    }

    isFlushingRef.current = true;
    try {
      setSyncStatus((prev) => ({ ...prev, state: 'syncing', errorMessage: undefined }));
      const processedIds = new Set<string>();
      const droppedErrors: string[] = [];

      for (let i = 0; i < queue.length; i += 1) {
        const op = queue[i];
        if (op.storeCode && op.storeCode !== cfg.storeCode) {
          processedIds.add(op.id);
          continue;
        }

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
            setVariants((prev) => {
              const next = prev.map((v) => (v.id === res.variant.id ? res.variant : v));
              writeStorageJson(STORAGE_KEYS.variants, next);
              return next;
            });
            if (payload.localMovementId) {
              setMovements((prev) => {
                const alreadyHasServer = prev.some((m) => m.id === res.movement.id);
                const next = alreadyHasServer
                  ? prev.filter((m) => m.id !== payload.localMovementId)
                  : prev.map((m) => (m.id === payload.localMovementId ? res.movement : m));
                writeStorageJson(STORAGE_KEYS.movements, next);
                return next;
              });
            }
          } else if (op.kind === 'upsert') {
            const variant = op.payload.variant as StockVariant;
            const saved = await upsertVariantCloud(cfg, variant);
            setVariants((prev) => {
              const next = prev.map((v) => (v.id === saved.id ? saved : v));
              writeStorageJson(STORAGE_KEYS.variants, next);
              return next;
            });
            const initMovement = op.payload.initMovement as StockMovement | undefined;
            if (initMovement) {
              await insertInitMovementCloud(cfg, { ...initMovement, variantId: saved.id });
            }
          } else if (op.kind === 'update_fields') {
            // Yalnızca değişen alanlar gider; stok adedi yazılmaz.
            const saved = await updateVariantFieldsCloud(
              cfg,
              op.payload.id as string,
              op.payload.patch as Partial<StockVariant>
            );
            setVariants((prev) => {
              const next = prev.map((v) => (v.id === saved.id ? saved : v));
              writeStorageJson(STORAGE_KEYS.variants, next);
              return next;
            });
          } else if (op.kind === 'delete') {
            const id = op.payload.id as string;
            await deleteVariantCloud(cfg, id);
          } else if (op.kind === 'delete_ids') {
            const ids = (op.payload.ids as string[]) ?? [];
            await deleteVariantsByIdsCloud(cfg, ids);
          } else if (op.kind === 'delete_model') {
            const model = op.payload.model as string;
            const targetNorm = normalizeTurkish(canonicalizeModelName(model) || model);
            const matchingIds = variantsRef.current
              .filter(
                (v) =>
                  normalizeTurkish(canonicalizeModelName(v.model) || v.model) === targetNorm
              )
              .map((v) => v.id);
            if (matchingIds.length > 0) {
              await deleteVariantsByIdsCloud(cfg, matchingIds);
            }
          } else if (op.kind === 'replace_all') {
            const nextVariants = (op.payload.variants as StockVariant[]) ?? [];
            const nextMovements = (op.payload.movements as StockMovement[]) ?? [];
            const synced = await replaceStoreInventoryCloud(cfg, nextVariants, nextMovements);
            writeStorageJson(STORAGE_KEYS.variants, synced.variants);
            writeStorageJson(STORAGE_KEYS.movements, synced.movements);
            setVariants(synced.variants);
            setMovements(synced.movements);
          }
          processedIds.add(op.id);
        } catch (err) {
          if (!isRetryableSyncError(err)) {
            processedIds.add(op.id);
            droppedErrors.push(formatSupabaseError(err, 'İşlem bulutla uzlaştırılamadı.'));
            continue;
          }

          if (processedIds.size > 0) {
            setPendingOps((prev) => prev.filter((p) => !processedIds.has(p.id)));
          }
          setSyncStatus((prev) => ({
            ...prev,
            state: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
            errorMessage: formatSupabaseError(err, 'Kuyruk senkronizasyon hatası'),
          }));
          return;
        }
      }

      if (processedIds.size > 0) {
        setPendingOps((prev) => prev.filter((p) => !processedIds.has(p.id)));
      }
      if (droppedErrors.length > 0) {
        try {
          const fresh = await fetchStoreSnapshot(cfg);
          writeStorageJson(STORAGE_KEYS.variants, fresh.variants);
          writeStorageJson(STORAGE_KEYS.movements, fresh.movements);
          setVariants(fresh.variants);
          setMovements(fresh.movements);
        } catch {
          // Snapshot alınamazsa yereli koru.
        }
      }

      setSyncStatus((prev) => ({
        ...prev,
        state: droppedErrors.length > 0 ? 'error' : 'synced',
        lastSyncedAt: droppedErrors.length > 0 ? prev.lastSyncedAt : new Date().toISOString(),
        errorMessage:
          droppedErrors.length > 0 ? droppedErrors[droppedErrors.length - 1] : undefined,
      }));
    } finally {
      isFlushingRef.current = false;
    }
  }, []);

  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const reconnectCloud = useCallback(() => {
    clearReconnectTimer();
    reconnectAttemptRef.current = 0;
    setReconnectNonce((n) => n + 1);
  }, [clearReconnectTimer]);

  // Aktif danışman değiştiğinde Realtime kanalını koparmadan presence bilgisini güncelle
  useEffect(() => {
    realtimeHandleRef.current?.updatePresenceName(staffName);
  }, [staffName]);

  // Supabase Auth oturumu kontrolü ve canlı oturum dinleyicisi
  useEffect(() => {
    if (
      !cloudConfig.enabled ||
      !cloudConfig.url ||
      !cloudConfig.anonKey ||
      isSecretSupabaseKey(cloudConfig.anonKey)
    ) {
      setAuthUser(null);
      setAuthLoading(false);
      return;
    }

    let cancelled = false;
    const cachedUser = loadCachedAuthUser();
    if (!cachedUser) {
      setAuthLoading(true);
    }

    const clearSessionUser = (clearCache = true) => {
      try {
        localStorage.removeItem(STORAGE_KEYS.authUser);
      } catch {
        // Yoksay.
      }
      writePasswordRecoveryFlag(false);
      appliedMemberUserIdRef.current = null;
      setAuthUser(null);
      setMemberProfile(null);
      setMemberLoading(false);
      setMemberError(null);
      setStoreMembers([]);
      setIsPasswordRecovery(false);
      setSyncStatus((prev) => ({
        ...prev,
        errorMessage: undefined,
        onlinePeers: [],
      }));
      if (clearCache) {
        clearCachedInventoryClientState();
        setVariants([]);
        setMovements([]);
        setMonthlyTargets({});
        setUndoEntry(null);
        setPendingOps([]);
      }
    };

    const persistAndApplyUser = (user: CloudAuthUser) => {
      const prevUserId = authUserRef.current?.id;
      if (prevUserId && prevUserId !== user.id) {
        // Kullanıcı değişiminde önceki hesabın önbelleği ve bekleyen kuyruğu temizlenir
        clearCachedInventoryClientState();
        appliedMemberUserIdRef.current = null;
        setMemberProfile(null);
        setMemberError(null);
        setStoreMembers([]);
        setVariants([]);
        setMovements([]);
        setMonthlyTargets({});
        setUndoEntry(null);
        setPendingOps([]);
      }
      writeStorageJson(STORAGE_KEYS.authUser, user);
      setAuthUser(user);
    };

    const checkSession = async () => {
      try {
        const res = await getCloudSession(cloudConfig);
        if (cancelled) {
          return;
        }
        if (res.user) {
          persistAndApplyUser(res.user);
        } else if (!res.retryableError) {
          clearSessionUser(true);
        }
      } catch {
        if (!cancelled && (typeof navigator === 'undefined' || navigator.onLine)) {
          clearSessionUser(true);
        }
      } finally {
        if (!cancelled) {
          setAuthLoading(false);
        }
      }
    };

    const unsubscribeAuth = subscribeToAuthChanges(cloudConfig, (event, user) => {
      if (cancelled) {
        return;
      }
      if (event === 'PASSWORD_RECOVERY') {
        writePasswordRecoveryFlag(true);
        setIsPasswordRecovery(true);
      }
      if (user) {
        persistAndApplyUser(user);
        setAuthLoading(false);
        return;
      }
      if (event === 'SIGNED_OUT') {
        clearSessionUser(true);
        setAuthLoading(false);
      }
    });

    void checkSession();

    const handleOnlineAuthRefresh = () => {
      void checkSession();
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnlineAuthRefresh);
    }

    return () => {
      cancelled = true;
      unsubscribeAuth();
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnlineAuthRefresh);
      }
    };
  }, [cloudConfig]);

  // Supabase Realtime aboneliği + ilk snapshot + online / visibilitychange yenileme
  useEffect(() => {
    clearReconnectTimer();
    isRealtimeSyncedRef.current = false;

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

    if (authLoading || memberLoading || !authUser || isPasswordRecovery) {
      setSyncStatus((prev) => ({
        ...prev,
        mode: 'cloud',
        state: isPasswordRecovery ? 'synced' : 'syncing',
        onlinePeers: [],
      }));
      return;
    }

    if (memberProfile?.status !== 'approved') {
      setSyncStatus((prev) => ({
        ...prev,
        mode: 'cloud',
        state: 'synced',
        onlinePeers: [],
        errorMessage: undefined,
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
    let realtimeHandle: ReturnType<typeof subscribeToStore> | null = null;

    const scheduleBackoffReconnect = () => {
      if (
        cancelled ||
        typeof window === 'undefined' ||
        (typeof navigator !== 'undefined' && !navigator.onLine) ||
        reconnectTimerRef.current !== null
      ) {
        return;
      }
      const delays = [2000, 4000, 8000, 15000];
      const delay = delays[Math.min(reconnectAttemptRef.current, delays.length - 1)];
      reconnectAttemptRef.current += 1;
      reconnectTimerRef.current = window.setTimeout(() => {
        reconnectTimerRef.current = null;
        if (!cancelled) {
          setReconnectNonce((n) => n + 1);
        }
      }, delay);
    };

    setSyncStatus((prev) => ({
      ...prev,
      mode: 'cloud',
      state: 'syncing',
      errorMessage: undefined,
    }));

    const refreshFromCloud = async () => {
      if (!isRealtimeSyncedRef.current) {
        reconnectCloud();
        return;
      }
      try {
        await flushPendingQueue();
        if (cancelled) {
          return;
        }
        const [snapshot, cloudTargetsResult] = await Promise.all([
          fetchStoreSnapshot(cloudConfig),
          fetchMonthlyTargetsCloud(cloudConfig).then(
            (rows) => ({ ok: true as const, rows }),
            () => ({ ok: false as const, rows: [] as MonthlyTargetConfig[] })
          ),
        ]);
        if (cancelled) {
          return;
        }
        if (cloudTargetsResult.ok) {
          const nextTargets: Record<string, MonthlyTargetConfig> = {};
          for (const t of cloudTargetsResult.rows) {
            nextTargets[t.monthKey] = t;
          }
          writeStorageJson(STORAGE_KEYS.monthlyTargets, nextTargets);
          setMonthlyTargets(nextTargets);
        }
        writeStorageJson(STORAGE_KEYS.variants, snapshot.variants);
        writeStorageJson(STORAGE_KEYS.movements, snapshot.movements);
        setVariants(snapshot.variants);
        setMovements(snapshot.movements);
        if (snapshot.variants.length === 0 && snapshot.movements.length === 0) {
          try {
            localStorage.removeItem(STORAGE_KEYS.returnedIds);
            localStorage.removeItem(STORAGE_KEYS.readCriticalNotifs);
          } catch {
            // Yoksay.
          }
        }
        setSyncStatus((prev) => {
          if (prev.state === 'error' && prev.errorMessage === MISSING_MIGRATION_004_TR_MESSAGE) {
            return prev;
          }
          return {
            ...prev,
            mode: 'cloud',
            state: 'synced',
            lastSyncedAt: new Date().toISOString(),
            errorMessage: undefined,
          };
        });
      } catch {
        // Arka plan yenileme hatası ana kanalı bozmaz.
      }
    };

    void (async () => {
      try {
        await flushPendingQueue();
        if (cancelled) {
          return;
        }
        const [snapshot, cloudTargetsResult] = await Promise.all([
          fetchStoreSnapshot(cloudConfig),
          fetchMonthlyTargetsCloud(cloudConfig).then(
            (rows) => ({ ok: true as const, rows }),
            () => ({ ok: false as const, rows: [] as MonthlyTargetConfig[] })
          ),
        ]);
        if (cancelled) {
          return;
        }
        if (cloudTargetsResult.ok) {
          const nextTargets: Record<string, MonthlyTargetConfig> = {};
          for (const t of cloudTargetsResult.rows) {
            nextTargets[t.monthKey] = t;
          }
          writeStorageJson(STORAGE_KEYS.monthlyTargets, nextTargets);
          setMonthlyTargets(nextTargets);
        }
        cloudNoticeRef.current = undefined;

        writeStorageJson(STORAGE_KEYS.variants, snapshot.variants);
        writeStorageJson(STORAGE_KEYS.movements, snapshot.movements);
        setVariants(snapshot.variants);
        setMovements(snapshot.movements);
        if (snapshot.variants.length === 0 && snapshot.movements.length === 0) {
          try {
            localStorage.removeItem(STORAGE_KEYS.returnedIds);
            localStorage.removeItem(STORAGE_KEYS.readCriticalNotifs);
          } catch {
            // Yoksay.
          }
        }

        setSyncStatus((prev) => {
          if (prev.state === 'error' && prev.errorMessage === MISSING_MIGRATION_004_TR_MESSAGE) {
            return prev;
          }
          return {
            ...prev,
            mode: 'cloud',
            state: 'synced',
            lastSyncedAt: new Date().toISOString(),
            errorMessage: undefined,
          };
        });

        realtimeHandle = subscribeToStore(cloudConfig, staffRef.current, clientIdRef.current, {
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
            if (cancelled) {
              return;
            }
            if (state === 'synced') {
              isRealtimeSyncedRef.current = true;
              reconnectAttemptRef.current = 0;
              clearReconnectTimer();
            } else if (state === 'error' || state === 'offline') {
              isRealtimeSyncedRef.current = false;
              scheduleBackoffReconnect();
            }
            setSyncStatus((prev) => {
              if (
                state === 'synced' &&
                prev.state === 'error' &&
                prev.errorMessage === MISSING_MIGRATION_004_TR_MESSAGE
              ) {
                return prev;
              }
              return {
                ...prev,
                mode: 'cloud',
                state,
                lastSyncedAt: state === 'synced' ? new Date().toISOString() : prev.lastSyncedAt,
                errorMessage,
              };
            });
          },
        });
        realtimeHandleRef.current = realtimeHandle;
      } catch (err) {
        if (cancelled) {
          return;
        }
        isRealtimeSyncedRef.current = false;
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
        scheduleBackoffReconnect();
      }
    })();

    const handleOnline = () => {
      void refreshFromCloud();
    };
    const handleVisibility = () => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible' &&
        (typeof navigator === 'undefined' || navigator.onLine)
      ) {
        void refreshFromCloud();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    return () => {
      cancelled = true;
      isRealtimeSyncedRef.current = false;
      clearReconnectTimer();
      realtimeHandle?.unsubscribe();
      realtimeHandleRef.current = null;
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    };
  }, [
    cloudConfig,
    authLoading,
    memberLoading,
    authUser?.id,
    memberProfile?.status,
    isPasswordRecovery,
    flushPendingQueue,
    reconnectNonce,
    clearReconnectTimer,
    reconnectCloud,
  ]);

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

      const requestedDelta = Math.trunc(delta);
      if (!Number.isFinite(requestedDelta) || requestedDelta === 0) {
        return null;
      }

      const nowIso = new Date().toISOString();
      const prevQty = target.quantity;
      const newQty = Math.max(0, prevQty + requestedDelta);
      const actualDelta = newQty - prevQty;
      if (actualDelta === 0) {
        return null;
      }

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

      const nextVariants = variantsRef.current.map((v) =>
        v.id === variantId ? optimisticVariant : v
      );
      const nextMovements = [optimisticMovement, ...movementsRef.current].slice(0, 300);
      writeStorageJson(STORAGE_KEYS.variants, nextVariants);
      writeStorageJson(STORAGE_KEYS.movements, nextMovements);
      setVariants(nextVariants);
      setMovements(nextMovements);

      if (!meta?.skipUndo && actualDelta !== 0) {
        const sign = actualDelta > 0 ? `+${actualDelta}` : `${actualDelta}`;
        const labelPrefix = type === 'transfer' ? 'Sevk: ' : '';
        setUndoEntry({
          id: generateUuid(),
          variantId: target.id,
          delta: actualDelta,
          label: `${labelPrefix}${target.model} ${target.storage} ${target.colorName} (${sign})`,
          originalMovementId: optimisticMovement.id,
          originalMovementType: type,
          createdAt: Date.now(),
        });
      }

      notifyLocalTabs();

      const cfg = cloudConfigRef.current;
      if (cfg.enabled) {
        const rpcDelta = type === 'sale' || type === 'transfer' ? actualDelta : requestedDelta;
        try {
          const res = await rpcAdjustStock(cfg, {
            variantId,
            delta: rpcDelta,
            type,
            staffName: actor,
            barcodeUsed: meta?.barcodeUsed,
            imeiNote: meta?.imeiNote,
            note: meta?.note,
          });
          setVariants((prev) => {
            const next = prev.map((v) => (v.id === res.variant.id ? res.variant : v));
            writeStorageJson(STORAGE_KEYS.variants, next);
            return next;
          });
          setMovements((prev) => {
            const alreadyHasServer = prev.some((m) => m.id === res.movement.id);
            const next = alreadyHasServer
              ? prev.filter((m) => m.id !== optimisticMovement.id)
              : prev.map((m) => (m.id === optimisticMovement.id ? res.movement : m));
            writeStorageJson(STORAGE_KEYS.movements, next);
            return next;
          });
          if (res.movement.delta === 0) {
            setUndoEntry((prev) =>
              prev?.originalMovementId === optimisticMovement.id ? null : prev
            );
          }
          setSyncStatus((prev) => ({
            ...prev,
            state: 'synced',
            lastSyncedAt: new Date().toISOString(),
            errorMessage: undefined,
          }));
          return res.movement;
        } catch (err) {
          if (!isRetryableSyncError(err)) {
            setUndoEntry((prev) =>
              prev?.originalMovementId === optimisticMovement.id ? null : prev
            );
            try {
              const snapshot = await fetchStoreSnapshot(cfg);
              writeStorageJson(STORAGE_KEYS.variants, snapshot.variants);
              writeStorageJson(STORAGE_KEYS.movements, snapshot.movements);
              setVariants(snapshot.variants);
              setMovements(snapshot.movements);
            } catch {
              setVariants((prev) => {
                const rolled = prev.map((v) => (v.id === variantId ? target : v));
                writeStorageJson(STORAGE_KEYS.variants, rolled);
                return rolled;
              });
              setMovements((prev) => {
                const rolled = prev.filter((m) => m.id !== optimisticMovement.id);
                writeStorageJson(STORAGE_KEYS.movements, rolled);
                return rolled;
              });
            }
            setSyncStatus((prev) => ({
              ...prev,
              state: 'error',
              errorMessage: formatSupabaseError(err, 'Stok güncellenemedi.'),
            }));
            return null;
          }

          enqueueOp({
            id: generateUuid(),
            kind: 'adjust',
            createdAt: nowIso,
            payload: {
              variantId,
              delta: rpcDelta,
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
            errorMessage: formatSupabaseError(err, 'Bulut senkronizasyon hatası'),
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
    const originalMovement = currentUndo.originalMovementId
      ? movementsRef.current.find((m) => m.id === currentUndo.originalMovementId)
      : undefined;
    const origType = currentUndo.originalMovementType ?? originalMovement?.type;
    const reverseDelta = -currentUndo.delta;
    const undoType: MovementType =
      origType === 'sale' && reverseDelta > 0 ? 'return' : 'adjust';
    await adjustStock(currentUndo.variantId, reverseDelta, undoType, {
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

  const findVariantByKey = useCallback(
    (model: string, storage: string, colorName: string): StockVariant | undefined => {
      const targetKey = getNormalizedVariantKey(model, storage, colorName);
      return variantsRef.current.find(
        (v) => getNormalizedVariantKey(v.model, v.storage, v.colorName) === targetKey
      );
    },
    []
  );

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

      const nextVariants = variantsRef.current.map((v) => {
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
      });

      if (touchedVariants.length === 0) {
        return;
      }

      writeStorageJson(STORAGE_KEYS.variants, nextVariants);
      setVariants(nextVariants);
      notifyLocalTabs();

      const cfg = cloudConfigRef.current;
      if (cfg.enabled) {
        for (const updatedVariant of touchedVariants) {
          try {
            await updateVariantFieldsCloud(cfg, updatedVariant.id, {
              barcodes: updatedVariant.barcodes,
              updatedAt: updatedVariant.updatedAt,
              updatedBy: updatedVariant.updatedBy,
            });
          } catch (err) {
            if (isRetryableSyncError(err)) {
              enqueueOp({
                id: generateUuid(),
                kind: 'update_fields',
                createdAt: nowIso,
                payload: {
                  id: updatedVariant.id,
                  patch: toQueuedPatch({
                    barcodes: updatedVariant.barcodes,
                    updatedAt: updatedVariant.updatedAt,
                    updatedBy: updatedVariant.updatedBy,
                  }),
                },
              });
            }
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

      const nextVariants = variantsRef.current.map((v) => {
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
      });

      if (!updatedTarget) {
        return;
      }

      const variantToSync: StockVariant = updatedTarget;
      writeStorageJson(STORAGE_KEYS.variants, nextVariants);
      setVariants(nextVariants);
      notifyLocalTabs();

      const cfg = cloudConfigRef.current;
      if (cfg.enabled) {
        try {
          await updateVariantFieldsCloud(cfg, variantToSync.id, {
            barcodes: variantToSync.barcodes,
            updatedAt: variantToSync.updatedAt,
            updatedBy: variantToSync.updatedBy,
          });
        } catch (err) {
          if (isRetryableSyncError(err)) {
            enqueueOp({
              id: generateUuid(),
              kind: 'update_fields',
              createdAt: nowIso,
              payload: {
                id: variantToSync.id,
                patch: toQueuedPatch({
                  barcodes: variantToSync.barcodes,
                  updatedAt: variantToSync.updatedAt,
                  updatedBy: variantToSync.updatedBy,
                }),
              },
            });
          }
        }
      }
    },
    [enqueueOp, notifyLocalTabs]
  );

  const addVariant = useCallback(
    async (input: NewVariantInput): Promise<AddVariantResult> => {
      const canonicalModel = resolveCanonicalInventoryModel(input.model, variantsRef.current);
      const canonicalStorage = canonicalizeStorage(input.storage) || input.storage.trim();
      const canonicalColor = canonicalizeColorName(input.colorName) || input.colorName.trim();

      const existing = findVariantByKey(canonicalModel, canonicalStorage, canonicalColor);
      if (existing) {
        return { status: 'duplicate', existing };
      }

      const nowIso = new Date().toISOString();
      const actor = staffRef.current || 'Sistem';
      const storeCode = cloudConfigRef.current.storeCode || DEFAULT_STORE_CODE;

      const ownedBarcodes = new Set<string>();
      for (const variant of variantsRef.current) {
        for (const barcode of variant.barcodes) {
          ownedBarcodes.add(normalizeBarcodeKey(barcode));
        }
      }

      const uniqueCleanBarcodes = Array.from(
        new Set(
          (input.barcodes ?? [])
            .map((b) => b.trim().replace(/[\s-]/g, ''))
            .filter((b) => Boolean(b) && !ownedBarcodes.has(normalizeBarcodeKey(b)))
        )
      );

      const cleanPrice =
        typeof input.teknosaPrice === 'number' &&
        Number.isFinite(input.teknosaPrice) &&
        input.teknosaPrice >= 0
          ? Math.round(input.teknosaPrice)
          : undefined;
      const cleanTeknosaUrl = sanitizeTeknosaUrl(input.teknosaUrl);

      const created: StockVariant = {
        id: generateUuid(),
        storeCode,
        series: input.series,
        model: canonicalModel,
        storage: canonicalStorage,
        colorName: canonicalColor,
        colorHex: input.colorHex,
        skuCode: input.skuCode?.trim() || undefined,
        quantity: sanitizeNonNegativeInt(input.quantity, 0),
        minStock: sanitizeNonNegativeInt(input.minStock, CRITICAL_STOCK_THRESHOLD),
        barcodes: uniqueCleanBarcodes,
        ...(cleanPrice !== undefined ? { teknosaPrice: cleanPrice, priceUpdatedAt: nowIso } : {}),
        ...(cleanTeknosaUrl ? { teknosaUrl: cleanTeknosaUrl } : {}),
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

      const nextVariants = [created, ...variantsRef.current];
      const nextMovements = [initMovement, ...movementsRef.current].slice(0, 300);
      writeStorageJson(STORAGE_KEYS.variants, nextVariants);
      writeStorageJson(STORAGE_KEYS.movements, nextMovements);
      setVariants(nextVariants);
      setMovements(nextMovements);
      notifyLocalTabs();

      const cfg = cloudConfigRef.current;
      if (cfg.enabled) {
        try {
          const saved = await upsertVariantCloud(cfg, created);
          setVariants((prev) => {
            const next = prev.map((v) => (v.id === created.id ? saved : v));
            writeStorageJson(STORAGE_KEYS.variants, next);
            return next;
          });
          await insertInitMovementCloud(cfg, { ...initMovement, variantId: saved.id });
          return { status: 'created', variant: saved };
        } catch (err) {
          if (!isRetryableSyncError(err)) {
            try {
              const fresh = await fetchStoreSnapshot(cfg);
              writeStorageJson(STORAGE_KEYS.variants, fresh.variants);
              writeStorageJson(STORAGE_KEYS.movements, fresh.movements);
              setVariants(fresh.variants);
              setMovements(fresh.movements);
              const matched = fresh.variants.find(
                (v) =>
                  getNormalizedVariantKey(v.model, v.storage, v.colorName) ===
                  getNormalizedVariantKey(canonicalModel, canonicalStorage, canonicalColor)
              );
              if (matched) {
                return { status: 'duplicate', existing: matched };
              }
            } catch {
              setVariants((prev) => {
                const rolled = prev.filter((v) => v.id !== created.id);
                writeStorageJson(STORAGE_KEYS.variants, rolled);
                return rolled;
              });
              setMovements((prev) => {
                const rolled = prev.filter((m) => m.id !== initMovement.id);
                writeStorageJson(STORAGE_KEYS.movements, rolled);
                return rolled;
              });
            }
            return { status: 'created', variant: created };
          }

          enqueueOp({
            id: generateUuid(),
            kind: 'upsert',
            createdAt: nowIso,
            payload: { variant: created, initMovement },
          });
        }
      }

      return { status: 'created', variant: created };
    },
    [enqueueOp, findVariantByKey, notifyLocalTabs]
  );

  const updateVariant = useCallback(
    async (
      id: string,
      patch: Partial<Omit<StockVariant, 'id' | 'storeCode'>>
    ): Promise<UpdateVariantResult> => {
      const existing = variantsRef.current.find((v) => v.id === id);
      if (!existing) {
        return { ok: false, error: 'Varyant bulunamadı.' };
      }

      const nextModel =
        patch.model !== undefined
          ? resolveCanonicalInventoryModel(patch.model, variantsRef.current)
          : existing.model;
      const nextStorage =
        patch.storage !== undefined
          ? canonicalizeStorage(patch.storage) || patch.storage.trim()
          : existing.storage;
      const nextColorName =
        patch.colorName !== undefined
          ? canonicalizeColorName(patch.colorName) || patch.colorName.trim()
          : existing.colorName;

      if (!nextModel || !nextStorage || !nextColorName) {
        return { ok: false, error: 'Model, hafıza ve renk alanları boş bırakılamaz.' };
      }

      const nextKey = getNormalizedVariantKey(nextModel, nextStorage, nextColorName);
      const collision = variantsRef.current.find(
        (v) =>
          v.id !== id && getNormalizedVariantKey(v.model, v.storage, v.colorName) === nextKey
      );
      if (collision) {
        return {
          ok: false,
          error: `${collision.model} · ${collision.storage} · ${collision.colorName} varyantı zaten mevcut.`,
        };
      }

      const nowIso = new Date().toISOString();
      const actor = staffRef.current || 'Sistem';
      const nextQty =
        patch.quantity !== undefined
          ? sanitizeNonNegativeInt(patch.quantity, existing.quantity)
          : existing.quantity;
      const qtyDelta = nextQty - existing.quantity;
      if (Math.abs(qtyDelta) > 500) {
        return {
          ok: false,
          error: 'Tek seferde en fazla ±500 adet stok değişikliği yapılabilir.',
        };
      }
      const qtyMovementType: MovementType = qtyDelta > 0 ? 'restock' : 'adjust';
      const qtyMovementNote: string | undefined =
        qtyDelta > 0
          ? qtyDelta > 1
            ? 'Toplu stok girişi'
            : undefined
          : 'Stok sayım düzeltmesi';

      const nextMinStock =
        patch.minStock !== undefined
          ? sanitizeNonNegativeInt(patch.minStock, existing.minStock)
          : existing.minStock;

      const hasPricePatch = 'teknosaPrice' in patch;
      const hasUrlPatch = 'teknosaUrl' in patch;
      const nextTeknosaPrice = hasPricePatch
        ? typeof patch.teknosaPrice === 'number' &&
          Number.isFinite(patch.teknosaPrice) &&
          patch.teknosaPrice >= 0
          ? Math.round(patch.teknosaPrice)
          : undefined
        : existing.teknosaPrice;
      const nextTeknosaUrl = hasUrlPatch
        ? sanitizeTeknosaUrl(patch.teknosaUrl)
        : existing.teknosaUrl;
      const nextPriceUpdatedAt = hasPricePatch
        ? nextTeknosaPrice !== undefined
          ? patch.priceUpdatedAt ?? nowIso
          : undefined
        : existing.priceUpdatedAt;

      const nextColorHex =
        patch.colorHex !== undefined
          ? patch.colorHex
          : patch.colorName !== undefined
            ? resolveColorHex(nextColorName)
            : existing.colorHex;

      const updated: StockVariant = {
        ...existing,
        ...patch,
        model: nextModel,
        storage: nextStorage,
        colorName: nextColorName,
        colorHex: nextColorHex,
        quantity: nextQty,
        minStock: nextMinStock,
        teknosaPrice: nextTeknosaPrice,
        teknosaUrl: nextTeknosaUrl,
        priceUpdatedAt: nextPriceUpdatedAt,
        updatedAt: nowIso,
        updatedBy: actor,
      };

      const nextVariants = variantsRef.current.map((v) => (v.id === id ? updated : v));
      writeStorageJson(STORAGE_KEYS.variants, nextVariants);
      setVariants(nextVariants);

      let optimisticMovement: StockMovement | null = null;
      if (qtyDelta !== 0) {
        optimisticMovement = {
          id: generateUuid(),
          storeCode: existing.storeCode,
          variantId: existing.id,
          modelSnapshot: updated.model,
          storageSnapshot: updated.storage,
          colorSnapshot: updated.colorName,
          type: qtyMovementType,
          delta: qtyDelta,
          prevQty: existing.quantity,
          newQty: nextQty,
          staffName: actor,
          note: qtyMovementNote,
          createdAt: nowIso,
        };
        const nextMovements = [optimisticMovement, ...movementsRef.current].slice(0, 300);
        writeStorageJson(STORAGE_KEYS.movements, nextMovements);
        setMovements(nextMovements);

        if (qtyDelta > 0) {
          setUndoEntry({
            id: generateUuid(),
            variantId: existing.id,
            delta: qtyDelta,
            label: `${updated.model} ${updated.storage} ${updated.colorName} (+${qtyDelta})`,
            originalMovementId: optimisticMovement.id,
            originalMovementType: 'restock',
            createdAt: Date.now(),
          });
        }
      }

      notifyLocalTabs();

      const cfg = cloudConfigRef.current;
      if (cfg.enabled) {
        const fieldPatch = {
          series: updated.series,
          model: updated.model,
          storage: updated.storage,
          colorName: updated.colorName,
          colorHex: updated.colorHex,
          skuCode: updated.skuCode,
          minStock: updated.minStock,
          barcodes: updated.barcodes,
          ...(hasPricePatch
            ? {
                teknosaPrice: updated.teknosaPrice ?? undefined,
                priceUpdatedAt: updated.priceUpdatedAt ?? undefined,
              }
            : {}),
          ...(hasUrlPatch ? { teknosaUrl: updated.teknosaUrl ?? undefined } : {}),
          updatedAt: updated.updatedAt,
          updatedBy: updated.updatedBy,
        };
        try {
          const savedFields = await updateVariantFieldsCloud(cfg, id, fieldPatch);
          setVariants((prev) => {
            const next = prev.map((v) =>
              v.id === savedFields.id
                ? qtyDelta === 0
                  ? savedFields
                  : { ...savedFields, quantity: updated.quantity }
                : v
            );
            writeStorageJson(STORAGE_KEYS.variants, next);
            return next;
          });

          if (qtyDelta !== 0) {
            const res = await rpcAdjustStock(cfg, {
              variantId: id,
              delta: qtyDelta,
              type: qtyMovementType,
              staffName: actor,
              note: qtyMovementNote,
            });
            setVariants((prev) => {
              const next = prev.map((v) => (v.id === res.variant.id ? res.variant : v));
              writeStorageJson(STORAGE_KEYS.variants, next);
              return next;
            });
            if (optimisticMovement) {
              const localMovId = optimisticMovement.id;
              setMovements((prev) => {
                const alreadyHasServer = prev.some((m) => m.id === res.movement.id);
                const next = alreadyHasServer
                  ? prev.filter((m) => m.id !== localMovId)
                  : prev.map((m) => (m.id === localMovId ? res.movement : m));
                writeStorageJson(STORAGE_KEYS.movements, next);
                return next;
              });
            }
          }
        } catch (err) {
          if (!isRetryableSyncError(err)) {
            if (optimisticMovement) {
              const localMovId = optimisticMovement.id;
              setUndoEntry((prev) =>
                prev?.originalMovementId === localMovId ? null : prev
              );
              const rolledMovements = movementsRef.current.filter((m) => m.id !== localMovId);
              writeStorageJson(STORAGE_KEYS.movements, rolledMovements);
              setMovements(rolledMovements);
            }
            const rolledVariants = variantsRef.current.map((v) => (v.id === id ? existing : v));
            writeStorageJson(STORAGE_KEYS.variants, rolledVariants);
            setVariants(rolledVariants);
            return {
              ok: false,
              error: formatSupabaseError(err, 'Varyant güncellenemedi.'),
            };
          }

          enqueueOp({
            id: generateUuid(),
            kind: 'update_fields',
            createdAt: nowIso,
            payload: { id, patch: toQueuedPatch(fieldPatch) },
          });
          if (qtyDelta !== 0) {
            enqueueOp({
              id: generateUuid(),
              kind: 'adjust',
              createdAt: nowIso,
              payload: {
                variantId: id,
                delta: qtyDelta,
                type: qtyMovementType,
                staffName: actor,
                note: qtyMovementNote,
                localMovementId: optimisticMovement?.id,
              },
            });
          }
        }
      }

      return { ok: true };
    },
    [enqueueOp, notifyLocalTabs]
  );

  const deleteVariant = useCallback(
    async (id: string) => {
      const nowIso = new Date().toISOString();
      const nextVariants = variantsRef.current.filter((v) => v.id !== id);
      writeStorageJson(STORAGE_KEYS.variants, nextVariants);
      setVariants(nextVariants);
      notifyLocalTabs();

      const cfg = cloudConfigRef.current;
      if (cfg.enabled) {
        try {
          await deleteVariantCloud(cfg, id);
        } catch (err) {
          if (isRetryableSyncError(err)) {
            enqueueOp({
              id: generateUuid(),
              kind: 'delete',
              createdAt: nowIso,
              payload: { id },
            });
          }
        }
      }
    },
    [enqueueOp, notifyLocalTabs]
  );

  const deleteModel = useCallback(
    async (model: string) => {
      const nowIso = new Date().toISOString();
      const targetKey = getModelDedupeKey(model);
      const matchingIds = variantsRef.current
        .filter((v) => getModelDedupeKey(v.model) === targetKey)
        .map((v) => v.id);

      const idSet = new Set(matchingIds);
      const nextVariants = variantsRef.current.filter((v) => !idSet.has(v.id));
      writeStorageJson(STORAGE_KEYS.variants, nextVariants);
      setVariants(nextVariants);
      notifyLocalTabs();

      const cfg = cloudConfigRef.current;
      if (cfg.enabled && matchingIds.length > 0) {
        try {
          await deleteVariantsByIdsCloud(cfg, matchingIds);
        } catch (err) {
          if (isRetryableSyncError(err)) {
            enqueueOp({
              id: generateUuid(),
              kind: 'delete_ids',
              createdAt: nowIso,
              payload: { ids: matchingIds },
            });
          }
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
      const touchedVariants: StockVariant[] = [];
      let nextVariants: StockVariant[];

      if (mode === 'replace') {
        const seenKeys = new Set<string>();
        nextVariants = [];
        for (const item of parsedItems) {
          const canonicalModel = canonicalizeModelName(item.model) || item.model.trim();
          const canonicalStorage = canonicalizeStorage(item.storage) || item.storage.trim();
          const canonicalColor = canonicalizeColorName(item.colorName) || item.colorName.trim();
          const key = getNormalizedVariantKey(canonicalModel, canonicalStorage, canonicalColor);
          if (seenKeys.has(key)) {
            continue;
          }
          seenKeys.add(key);

          added += 1;
          const v: StockVariant = {
            id: generateUuid(),
            storeCode,
            series: item.series,
            model: canonicalModel,
            storage: canonicalStorage,
            colorName: canonicalColor,
            colorHex: item.colorHex,
            quantity: sanitizeNonNegativeInt(item.quantity, 0),
            minStock: CRITICAL_STOCK_THRESHOLD,
            barcodes: [],
            updatedAt: nowIso,
            updatedBy: actor,
          };
          nextVariants.push(v);
          touchedVariants.push(v);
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
        }
      } else {
        const working = [...variantsRef.current];

        for (const item of parsedItems) {
          const canonicalModel = canonicalizeModelName(item.model) || item.model.trim();
          const canonicalStorage = canonicalizeStorage(item.storage) || item.storage.trim();
          const canonicalColor = canonicalizeColorName(item.colorName) || item.colorName.trim();
          const key = getNormalizedVariantKey(canonicalModel, canonicalStorage, canonicalColor);
          const idx = working.findIndex(
            (v) => getNormalizedVariantKey(v.model, v.storage, v.colorName) === key
          );

          if (idx !== -1) {
            const existing = working[idx];
            const targetQty = item.needsCount
              ? existing.quantity
              : sanitizeNonNegativeInt(item.quantity, existing.quantity);

            if (targetQty !== existing.quantity) {
              const modified: StockVariant = {
                ...existing,
                quantity: targetQty,
                updatedAt: nowIso,
                updatedBy: actor,
              };
              working[idx] = modified;
              touchedVariants.push(modified);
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
              model: canonicalModel,
              storage: canonicalStorage,
              colorName: canonicalColor,
              colorHex: item.colorHex,
              quantity: sanitizeNonNegativeInt(item.quantity, 0),
              minStock: CRITICAL_STOCK_THRESHOLD,
              barcodes: [],
              updatedAt: nowIso,
              updatedBy: actor,
            };
            working.unshift(created);
            touchedVariants.push(created);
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

      const nextMovements =
        newMovements.length > 0
          ? [...newMovements, ...movementsRef.current].slice(0, 300)
          : movementsRef.current;

      writeStorageJson(STORAGE_KEYS.variants, nextVariants);
      if (newMovements.length > 0) {
        writeStorageJson(STORAGE_KEYS.movements, nextMovements);
        setMovements(nextMovements);
      }
      setVariants(nextVariants);
      notifyLocalTabs();

      const cfg = cloudConfigRef.current;
      if (cfg.enabled) {
        try {
          if (mode === 'replace') {
            const synced = await replaceStoreInventoryCloud(cfg, nextVariants, newMovements);
            writeStorageJson(STORAGE_KEYS.variants, synced.variants);
            writeStorageJson(STORAGE_KEYS.movements, synced.movements);
            setVariants(synced.variants);
            setMovements(synced.movements);
          } else if (touchedVariants.length > 0) {
            const synced = await uploadSeedToCloud(cfg, touchedVariants, newMovements);
            const byKey = new Map(
              synced.variants.map((v) => [
                getNormalizedVariantKey(v.model, v.storage, v.colorName),
                v,
              ])
            );
            const reconciled = nextVariants.map(
              (v) => byKey.get(getNormalizedVariantKey(v.model, v.storage, v.colorName)) ?? v
            );
            writeStorageJson(STORAGE_KEYS.variants, reconciled);
            setVariants(reconciled);
          }
        } catch (err) {
          if (isRetryableSyncError(err)) {
            if (mode === 'replace') {
              enqueueOp({
                id: generateUuid(),
                kind: 'replace_all',
                createdAt: nowIso,
                payload: { variants: nextVariants, movements: newMovements },
              });
            } else {
              for (const v of touchedVariants) {
                enqueueOp({
                  id: generateUuid(),
                  kind: 'upsert',
                  createdAt: nowIso,
                  payload: { variant: v },
                });
              }
            }
          }
        }
      }

      return { added, updated };
    },
    [enqueueOp, notifyLocalTabs]
  );

  const batchUpdatePrices = useCallback(
    async (
      updates: PriceBatchUpdateInput[]
    ): Promise<{ updatedCount: number; cloudError?: string }> => {
      if (updates.length === 0) {
        return { updatedCount: 0 };
      }

      const nowIso = new Date().toISOString();
      const actor = staffRef.current || 'Sistem';
      const touchedMap = new Map<
        string,
        { variant: StockVariant; updatePrice: boolean; updateUrl: boolean }
      >();
      const working = variantsRef.current.map((v) => ({ ...v }));

      for (const entry of updates) {
        const hasPrice = 'teknosaPrice' in entry && entry.teknosaPrice !== undefined;
        const cleanPrice = hasPrice
          ? entry.teknosaPrice === null
            ? undefined
            : typeof entry.teknosaPrice === 'number' &&
                Number.isFinite(entry.teknosaPrice) &&
                entry.teknosaPrice >= 0
              ? Math.round(entry.teknosaPrice)
              : undefined
          : undefined;
        const hasUrl = 'teknosaUrl' in entry && entry.teknosaUrl !== undefined;
        const cleanUrl = hasUrl ? sanitizeTeknosaUrl(entry.teknosaUrl) : undefined;

        if (!hasPrice && !hasUrl) {
          continue;
        }

        const targetModelKey = entry.model ? getModelDedupeKey(entry.model) : null;
        const targetNormStorage = entry.storage
          ? normalizeTurkish(canonicalizeStorage(entry.storage) || entry.storage)
          : null;

        for (let i = 0; i < working.length; i += 1) {
          const candidate = working[i];
          const matchesId = entry.variantId ? candidate.id === entry.variantId : false;
          const matchesGroup =
            !entry.variantId &&
            targetModelKey !== null &&
            getModelDedupeKey(candidate.model) === targetModelKey &&
            (targetNormStorage === null ||
              normalizeTurkish(canonicalizeStorage(candidate.storage) || candidate.storage) ===
                targetNormStorage);

          if (!matchesId && !matchesGroup) {
            continue;
          }

          const nextVariant: StockVariant = {
            ...candidate,
            ...(hasPrice
              ? {
                  teknosaPrice: cleanPrice,
                  priceUpdatedAt: cleanPrice !== undefined ? nowIso : undefined,
                }
              : {}),
            ...(hasUrl ? { teknosaUrl: cleanUrl } : {}),
            updatedAt: nowIso,
            updatedBy: actor,
          };
          working[i] = nextVariant;
          const prevTouched = touchedMap.get(nextVariant.id);
          touchedMap.set(nextVariant.id, {
            variant: nextVariant,
            updatePrice: Boolean(prevTouched?.updatePrice || hasPrice),
            updateUrl: Boolean(prevTouched?.updateUrl || hasUrl),
          });
        }
      }

      const touchedList = Array.from(touchedMap.values());
      if (touchedList.length === 0) {
        return { updatedCount: 0 };
      }

      writeStorageJson(STORAGE_KEYS.variants, working);
      setVariants(working);
      notifyLocalTabs();

      let cloudError: string | undefined;
      const cfg = cloudConfigRef.current;
      if (cfg.enabled) {
        for (const { variant, updatePrice, updateUrl } of touchedList) {
          const fieldPatch = {
            ...(updatePrice
              ? {
                  teknosaPrice: variant.teknosaPrice,
                  priceUpdatedAt: variant.priceUpdatedAt,
                }
              : {}),
            ...(updateUrl ? { teknosaUrl: variant.teknosaUrl } : {}),
            updatedAt: variant.updatedAt,
            updatedBy: variant.updatedBy,
          };
          try {
            const saved = await updateVariantFieldsCloud(cfg, variant.id, fieldPatch);
            setVariants((prev) => {
              const next = prev.map((v) => (v.id === saved.id ? saved : v));
              writeStorageJson(STORAGE_KEYS.variants, next);
              return next;
            });
          } catch (err) {
            if (isRetryableSyncError(err)) {
              enqueueOp({
                id: generateUuid(),
                kind: 'update_fields',
                createdAt: nowIso,
                payload: { id: variant.id, patch: toQueuedPatch(fieldPatch) },
              });
            } else {
              cloudError = formatSupabaseError(err, 'Fiyatlar buluta kaydedilemedi.');
            }
          }
        }
      }

      return { updatedCount: touchedList.length, cloudError };
    },
    [enqueueOp, notifyLocalTabs]
  );

  const setStaffName = useCallback((name: string) => {
    const trimmed = name.trim() || 'Sefa';
    const key = trimmed.toLocaleLowerCase('tr-TR');
    const matched =
      staffListRef.current.find((n) => n.toLocaleLowerCase('tr-TR') === key) ?? trimmed;
    setStaffNameState(matched);
    try {
      localStorage.setItem(STORAGE_KEYS.staff, matched);
    } catch {
      // Yoksay.
    }
  }, []);

  const addStaffMember = useCallback(
    (name: string) => {
      const clean = name.trim();
      if (!clean) {
        return;
      }
      const key = clean.toLocaleLowerCase('tr-TR');
      const existing = staffListRef.current.find((n) => n.toLocaleLowerCase('tr-TR') === key);
      if (existing) {
        setStaffName(existing);
        return;
      }
      const next = [...staffListRef.current, clean];
      writeStorageJson(STORAGE_KEYS.staffList, next);
      setStaffList(next);
      setStaffName(clean);
    },
    [setStaffName]
  );
  addStaffMemberRef.current = addStaffMember;

  const applyMemberProfile = useCallback((profile: StoreMemberProfile, userId: string) => {
    if (authUserRef.current?.id !== userId || profile.userId !== userId) {
      return;
    }
    setMemberError(null);
    setMemberProfile(profile);
    if (profile.status === 'rejected' || profile.status === 'disabled') {
      clearCachedInventoryClientState();
      setVariants([]);
      setMovements([]);
      setMonthlyTargets({});
      setUndoEntry(null);
      setPendingOps([]);
      return;
    }
    if (profile.status === 'approved' && appliedMemberUserIdRef.current !== userId) {
      appliedMemberUserIdRef.current = userId;
      const resolvedStaff =
        profile.staffName?.trim() ||
        resolveStaffNameFromEmail(profile.email, staffListRef.current);
      addStaffMemberRef.current(resolvedStaff);
    }
  }, []);

  const refreshMemberProfile = useCallback(async () => {
    const cfg = cloudConfigRef.current;
    const user = authUserRef.current;
    if (!cfg.enabled || !cfg.url || !cfg.anonKey || !user) {
      setMemberProfile(null);
      setMemberError(null);
      setMemberLoading(false);
      return;
    }
    setMemberLoading(true);
    setMemberError(null);
    try {
      const { profile } = await fetchOrCreateMyMemberProfile(cfg, user);
      if (authUserRef.current?.id !== user.id) {
        return;
      }
      applyMemberProfile(profile, user.id);
    } catch (err) {
      if (authUserRef.current?.id === user.id) {
        setMemberError(formatSupabaseError(err, 'Üyelik durumu kontrol edilemedi. Bağlantınızı kontrol edip tekrar deneyin.'));
      }
    } finally {
      if (authUserRef.current?.id === user.id) {
        setMemberLoading(false);
      }
    }
  }, [applyMemberProfile]);

  const refreshStoreMembers = useCallback(async () => {
    const cfg = cloudConfigRef.current;
    const userId = authUserRef.current?.id;
    const currentMember = memberProfileRef.current;
    if (
      !cfg.enabled ||
      !cfg.url ||
      !cfg.anonKey ||
      !userId ||
      currentMember?.status !== 'approved' ||
      currentMember.role !== 'super_admin'
    ) {
      return;
    }
    setStoreMembersLoading(true);
    try {
      const rows = await fetchAllStoreMembersCloud(cfg);
      if (authUserRef.current?.id !== userId) {
        return;
      }
      setStoreMembers(rows);
    } catch (err) {
      if (authUserRef.current?.id === userId) {
        setSyncStatus((prev) => ({
          ...prev,
          errorMessage: formatSupabaseError(err, 'Ekip listesi alınamadı.'),
        }));
      }
    } finally {
      if (authUserRef.current?.id === userId) {
        setStoreMembersLoading(false);
      }
    }
  }, []);

  // Oturum açıldığında üyelik profilini ve (süper admin ise) ekip listesini getir
  useEffect(() => {
    if (
      !cloudConfig.enabled ||
      !cloudConfig.url ||
      !cloudConfig.anonKey ||
      isSecretSupabaseKey(cloudConfig.anonKey)
    ) {
      setMemberProfile(null);
      setMemberError(null);
      setMemberLoading(false);
      setStoreMembers([]);
      appliedMemberUserIdRef.current = null;
      return;
    }

    if (authLoading) {
      return;
    }

    if (!authUser) {
      setMemberProfile(null);
      setMemberError(null);
      setMemberLoading(false);
      setStoreMembers([]);
      appliedMemberUserIdRef.current = null;
      return;
    }

    let cancelled = false;
    setMemberLoading(true);
    setMemberError(null);

    void (async () => {
      try {
        const { profile } = await fetchOrCreateMyMemberProfile(cloudConfig, authUser);
        if (cancelled) {
          return;
        }
        applyMemberProfile(profile, authUser.id);
      } catch (err) {
        if (!cancelled) {
          setMemberError(
            formatSupabaseError(
              err,
              'Üyelik durumu kontrol edilemedi. Bağlantınızı kontrol edip tekrar deneyin.'
            )
          );
        }
      } finally {
        if (!cancelled) {
          setMemberLoading(false);
        }
      }
    })();

    const handleOnlineMemberRetry = () => {
      if (authUserRef.current?.id === authUser.id && !memberProfileRef.current) {
        void refreshMemberProfile();
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnlineMemberRetry);
    }

    return () => {
      cancelled = true;
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnlineMemberRetry);
      }
    };
  }, [cloudConfig, authLoading, authUser?.id, applyMemberProfile, refreshMemberProfile]);

  useEffect(() => {
    if (
      cloudConfig.enabled &&
      !memberLoading &&
      memberProfile?.status === 'approved' &&
      memberProfile.role === 'super_admin'
    ) {
      void refreshStoreMembers();
    } else if (!memberProfile || memberProfile.role !== 'super_admin') {
      setStoreMembers([]);
    }
  }, [
    cloudConfig.enabled,
    memberLoading,
    memberProfile?.status,
    memberProfile?.role,
    refreshStoreMembers,
  ]);

  const signInWithCredentials = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      const cfg = cloudConfigRef.current;
      if (!cfg.enabled || !cfg.url || !cfg.anonKey) {
        return { ok: false, error: 'Bulut bağlantısı yapılandırılmamış.' };
      }

      const res = await signInCloudWithPassword(cfg, email, password);
      if (!res.ok) {
        return res;
      }

      writeStorageJson(STORAGE_KEYS.authUser, res.user);
      setAuthUser(res.user);
      return { ok: true };
    },
    []
  );

  const signUpWithCredentials = useCallback(
    async (
      fullName: string,
      email: string,
      password: string
    ): Promise<{ ok: boolean; needsEmailConfirmation?: boolean; error?: string }> => {
      const cfg = cloudConfigRef.current;
      if (!cfg.enabled || !cfg.url || !cfg.anonKey) {
        return { ok: false, error: 'Bulut bağlantısı yapılandırılmamış.' };
      }

      const res = await signUpCloudWithPassword(cfg, fullName, email, password);
      if (!res.ok) {
        return res;
      }
      if (!res.needsEmailConfirmation && res.user) {
        writeStorageJson(STORAGE_KEYS.authUser, res.user);
        setAuthUser(res.user);
      }
      return { ok: true, needsEmailConfirmation: res.needsEmailConfirmation };
    },
    []
  );

  const signInWithGoogle = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    const cfg = cloudConfigRef.current;
    if (!cfg.enabled || !cfg.url || !cfg.anonKey) {
      return { ok: false, error: 'Bulut bağlantısı yapılandırılmamış.' };
    }
    return signInCloudWithGoogle(cfg);
  }, []);

  const requestPasswordReset = useCallback(
    async (email: string): Promise<{ ok: boolean; error?: string }> => {
      const cfg = cloudConfigRef.current;
      if (!cfg.enabled || !cfg.url || !cfg.anonKey) {
        return { ok: false, error: 'Bulut bağlantısı yapılandırılmamış.' };
      }
      return sendCloudPasswordReset(cfg, email);
    },
    []
  );

  const completePasswordReset = useCallback(
    async (newPassword: string): Promise<{ ok: boolean; error?: string }> => {
      const cfg = cloudConfigRef.current;
      if (!cfg.enabled || !cfg.url || !cfg.anonKey) {
        return { ok: false, error: 'Bulut bağlantısı yapılandırılmamış.' };
      }
      const res = await updateCloudPassword(cfg, newPassword);
      if (!res.ok) {
        return res;
      }
      writePasswordRecoveryFlag(false);
      setIsPasswordRecovery(false);
      return { ok: true };
    },
    []
  );

  const updateStoreMember = useCallback(
    async (params: {
      targetUserId: string;
      status: MemberStatus;
      staffName?: string | null;
      storeCode?: string | null;
      role?: MemberRole | null;
    }): Promise<{ ok: boolean; member?: StoreMemberProfile; error?: string }> => {
      const cfg = cloudConfigRef.current;
      const actorId = authUserRef.current?.id;
      if (!cfg.enabled || !cfg.url || !cfg.anonKey || !actorId) {
        return { ok: false, error: 'Bulut bağlantısı yapılandırılmamış.' };
      }
      try {
        const updated = await adminUpdateStoreMemberCloud(cfg, params);
        if (authUserRef.current?.id !== actorId) {
          return { ok: false, error: 'Oturum değiştiği için işlem iptal edildi.' };
        }
        setStoreMembers((prev) =>
          prev.map((m) => (m.userId === updated.userId ? updated : m))
        );
        if (updated.userId === actorId) {
          setMemberProfile(updated);
          if (updated.staffName?.trim()) {
            addStaffMemberRef.current(updated.staffName.trim());
          }
        }
        return { ok: true, member: updated };
      } catch (err) {
        return {
          ok: false,
          error: formatSupabaseError(err, 'Üyelik durumu güncellenemedi.'),
        };
      }
    },
    []
  );

  const signOutCloud = useCallback(async () => {
    clearReconnectTimer();
    isRealtimeSyncedRef.current = false;
    realtimeHandleRef.current?.unsubscribe();
    realtimeHandleRef.current = null;

    const cfg = cloudConfigRef.current;
    if (cfg.enabled) {
      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          signOutCloudSession(cfg),
          new Promise<never>((_, reject) => {
            timeoutId = setTimeout(() => reject(new Error('signout_timeout')), 3000);
          }),
        ]);
      } catch {
        // Ağ hatası veya zaman aşımında Supabase oturum anahtarlarını yerelden temizle.
        try {
          for (let i = localStorage.length - 1; i >= 0; i -= 1) {
            const key = localStorage.key(i);
            if (key && /^sb-.*-auth-token/i.test(key)) {
              localStorage.removeItem(key);
            }
          }
        } catch {
          // Depolama erişimi kısıtlı olabilir.
        }
      } finally {
        if (timeoutId !== undefined) {
          clearTimeout(timeoutId);
        }
      }
    }

    try {
      if (typeof window !== 'undefined') {
        const hasAuthParams =
          /(?:^|[#&?])(access_token|refresh_token|code)=/i.test(
            `${window.location.search}${window.location.hash}`
          );
        if (hasAuthParams) {
          window.history.replaceState(null, '', window.location.pathname);
        }
      }
    } catch {
      // Yoksay.
    }

    try {
      localStorage.removeItem(STORAGE_KEYS.authUser);
    } catch {
      // Yoksay.
    }
    writePasswordRecoveryFlag(false);
    clearCachedInventoryClientState();

    appliedMemberUserIdRef.current = null;
    setAuthUser(null);
    setMemberProfile(null);
    setMemberError(null);
    setMemberLoading(false);
    setStoreMembers([]);
    setIsPasswordRecovery(false);
    setVariants([]);
    setMovements([]);
    setMonthlyTargets({});
    setUndoEntry(null);
    setPendingOps([]);
    setSyncStatus({
      mode: cfg.enabled ? 'cloud' : 'local',
      state: 'synced',
      pendingCount: 0,
      onlinePeers: [],
      errorMessage: undefined,
    });
  }, [clearReconnectTimer]);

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
        writeStorageJson(STORAGE_KEYS.variants, snapshot.variants);
        writeStorageJson(STORAGE_KEYS.movements, snapshot.movements);
        setVariants(snapshot.variants);
        setMovements(snapshot.movements);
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
    async (jsonText: string): Promise<{ ok: boolean; message: string }> => {
      const validation = validateBackupPayload(jsonText);
      if (!validation.ok) {
        return validation;
      }

      const nowIso = new Date().toISOString();
      const storeCode = cloudConfigRef.current.storeCode || DEFAULT_STORE_CODE;
      const scopedVariants = validation.variants.map((v) => ({ ...v, storeCode }));
      const scopedMovements = validation.movements.map((m) => ({ ...m, storeCode }));

      writeStorageJson(STORAGE_KEYS.variants, scopedVariants);
      writeStorageJson(STORAGE_KEYS.movements, scopedMovements);
      writeStorageJson(STORAGE_KEYS.pendingOps, []);
      setPendingOps([]);
      setUndoEntry(null);
      setVariants(scopedVariants);
      setMovements(scopedMovements);
      notifyLocalTabs();

      const cfg = cloudConfigRef.current;
      if (cfg.enabled) {
        try {
          const synced = await replaceStoreInventoryCloud(cfg, scopedVariants, scopedMovements);
          writeStorageJson(STORAGE_KEYS.variants, synced.variants);
          writeStorageJson(STORAGE_KEYS.movements, synced.movements);
          setVariants(synced.variants);
          setMovements(synced.movements);
        } catch (err) {
          if (isRetryableSyncError(err)) {
            enqueueOp({
              id: generateUuid(),
              kind: 'replace_all',
              createdAt: nowIso,
              payload: { variants: scopedVariants, movements: scopedMovements },
            });
          } else {
            return {
              ok: false,
              message: formatSupabaseError(err, 'Buluta yedek geri yüklenemedi.'),
            };
          }
        }
      }

      return {
        ok: true,
        message: `${scopedVariants.length} varyant başarıyla geri yüklendi.`,
      };
    },
    [enqueueOp, notifyLocalTabs]
  );

  const resetAllDataToEmpty = useCallback(async () => {
    const nowIso = new Date().toISOString();
    clearCachedInventoryClientState();
    writeStorageJson(STORAGE_KEYS.variants, []);
    writeStorageJson(STORAGE_KEYS.movements, []);
    writeStorageJson(STORAGE_KEYS.pendingOps, []);
    writeStorageJson(STORAGE_KEYS.monthlyTargets, {});
    setVariants([]);
    setMovements([]);
    setMonthlyTargets({});
    setUndoEntry(null);
    setPendingOps([]);
    notifyLocalTabs();

    const cfg = cloudConfigRef.current;
    if (cfg.enabled) {
      try {
        const synced = await replaceStoreInventoryCloud(cfg, [], []);
        writeStorageJson(STORAGE_KEYS.variants, synced.variants);
        writeStorageJson(STORAGE_KEYS.movements, synced.movements);
        setVariants(synced.variants);
        setMovements(synced.movements);
      } catch (err) {
        if (isRetryableSyncError(err)) {
          enqueueOp({
            id: generateUuid(),
            kind: 'replace_all',
            createdAt: nowIso,
            payload: { variants: [], movements: [] },
          });
        }
      }
    }
  }, [enqueueOp, notifyLocalTabs]);

  const dismissUndo = useCallback(() => {
    setUndoEntry(null);
  }, []);

  const dismissSyncError = useCallback(() => {
    setSyncStatus((prev) => ({ ...prev, errorMessage: undefined }));
  }, []);

  const fetchMovementsInRange = useCallback(
    async (
      startDate: Date,
      endDate: Date
    ): Promise<{ movements: StockMovement[]; source: 'cloud' | 'local'; error?: string }> => {
      const startDay = new Date(
        startDate.getFullYear(),
        startDate.getMonth(),
        startDate.getDate(),
        0,
        0,
        0,
        0
      );
      const endDay = new Date(
        endDate.getFullYear(),
        endDate.getMonth(),
        endDate.getDate(),
        23,
        59,
        59,
        999
      );

      const startMs = Math.min(startDay.getTime(), endDay.getTime());
      const endMs = Math.max(startDay.getTime(), endDay.getTime());
      const startIso = new Date(startMs).toISOString();
      const endIso = new Date(endMs).toISOString();

      const filterLocalRange = () =>
        movementsRef.current.filter((m) => {
          if (m.type !== 'sale' && m.type !== 'return' && m.type !== 'transfer') {
            return false;
          }
          const ts = new Date(m.createdAt).getTime();
          return !Number.isNaN(ts) && ts >= startMs && ts <= endMs;
        });

      const cfg = cloudConfigRef.current;
      if (
        cfg.enabled &&
        cfg.url &&
        cfg.anonKey &&
        authUserRef.current &&
        memberProfileRef.current?.status === 'approved'
      ) {
        try {
          const remote = await fetchMovementsByDateRange(cfg, startIso, endIso);
          return { movements: remote, source: 'cloud' };
        } catch (err) {
          return {
            movements: filterLocalRange(),
            source: 'local',
            error: formatSupabaseError(
              err,
              'Bulut satış geçmişi alınamadı, yerel veriler gösteriliyor.'
            ),
          };
        }
      }

      return { movements: filterLocalRange(), source: 'local' };
    },
    []
  );

  const getMonthlyTarget = useCallback(
    (monthKey: string): MonthlyTargetConfig => {
      const existing = monthlyTargets[monthKey];
      if (existing) {
        return existing;
      }
      return {
        monthKey,
        flagshipTarget: DEFAULT_FLAGSHIP_TARGET,
        massTarget: DEFAULT_MASS_TARGET,
        updatedAt: '',
        updatedBy: 'Varsayılan',
      };
    },
    [monthlyTargets]
  );

  const saveMonthlyTarget = useCallback(
    async (
      monthKey: string,
      flagshipTarget: number,
      massTarget: number,
      commissionRates?: CommissionRatesBySegment | null,
      tierPercentages?: CommissionTiersByCategory | null
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!MONTH_KEY_RE.test(monthKey)) {
        return { ok: false, error: 'Geçersiz ay formatı (YYYY-AA bekleniyor).' };
      }

      const nowIso = new Date().toISOString();
      const actor = staffRef.current || 'Sistem';
      const existingEntry = monthlyTargetsRef.current[monthKey];
      const nextCommissionRates =
        commissionRates === undefined
          ? existingEntry?.commissionRates
          : commissionRates === null
            ? undefined
            : sanitizeCommissionRates(commissionRates);
      const nextTierPercentages =
        tierPercentages === undefined
          ? existingEntry?.tierPercentages
          : tierPercentages === null
            ? undefined
            : sanitizeCommissionTiersByCategory(tierPercentages);

      const nextTarget: MonthlyTargetConfig = {
        monthKey,
        flagshipTarget: sanitizeNonNegativeInt(flagshipTarget, DEFAULT_FLAGSHIP_TARGET),
        massTarget: sanitizeNonNegativeInt(massTarget, DEFAULT_MASS_TARGET),
        ...(nextCommissionRates ? { commissionRates: nextCommissionRates } : {}),
        ...(nextTierPercentages ? { tierPercentages: nextTierPercentages } : {}),
        updatedAt: nowIso,
        updatedBy: actor,
      };

      const nextMap: Record<string, MonthlyTargetConfig> = {
        ...monthlyTargetsRef.current,
        [monthKey]: nextTarget,
      };
      writeStorageJson(STORAGE_KEYS.monthlyTargets, nextMap);
      setMonthlyTargets(nextMap);

      const cfg = cloudConfigRef.current;
      if (
        cfg.enabled &&
        cfg.url &&
        cfg.anonKey &&
        authUserRef.current &&
        memberProfileRef.current?.status === 'approved'
      ) {
        try {
          const saved = await upsertMonthlyTargetCloud(cfg, nextTarget);
          setMonthlyTargets((prev) => {
            const syncedMap = { ...prev, [saved.monthKey]: saved };
            writeStorageJson(STORAGE_KEYS.monthlyTargets, syncedMap);
            return syncedMap;
          });
        } catch (err) {
          return {
            ok: false,
            error: formatSupabaseError(err, 'Aylık hedef buluta kaydedilemedi.'),
          };
        }
      }

      return { ok: true };
    },
    []
  );

  const value: InventoryContextValue = {
    variants,
    movements,
    staffName,
    staffList,
    theme,
    soundEnabled,
    cloudConfig,
    syncStatus,
    authUser,
    authLoading,
    memberProfile,
    memberLoading,
    memberError,
    isPasswordRecovery,
    storeMembers,
    storeMembersLoading,
    undoEntry,
    dismissUndo,
    dismissSyncError,
    signInWithCredentials,
    signUpWithCredentials,
    signInWithGoogle,
    requestPasswordReset,
    completePasswordReset,
    refreshMemberProfile,
    refreshStoreMembers,
    updateStoreMember,
    signOutCloud,
    adjustStock,
    undoLastAction,
    findVariantByBarcode,
    findVariantByKey,
    bindBarcodeToVariant,
    unbindBarcodeFromVariant,
    addVariant,
    updateVariant,
    deleteVariant,
    deleteModel,
    bulkImportVariants,
    batchUpdatePrices,
    setStaffName,
    addStaffMember,
    toggleTheme,
    toggleSound,
    connectCloud,
    disconnectCloud,
    reconnectCloud,
    pushLocalToCloud,
    flushPendingQueue,
    exportJsonBackup,
    importJsonBackup,
    resetAllDataToEmpty,
    fetchMovementsInRange,
    monthlyTargets,
    getMonthlyTarget,
    saveMonthlyTarget,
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
