import type {
  CommissionRatesBySegment,
  CommissionTiersByCategory,
} from '../data/commissionConfig';

export type SeriesName =
  | 'S Serisi'
  | 'A Serisi'
  | 'Z Serisi'
  | 'Note Serisi'
  | 'M Serisi'
  | 'Diğer';

export type MovementType = 'sale' | 'transfer' | 'restock' | 'adjust' | 'return' | 'init';

export type ThemeMode = 'light' | 'dark';

export interface StockVariant {
  id: string;
  storeCode: string;
  series: SeriesName;
  model: string;
  storage: string;
  colorName: string;
  colorHex: string;
  skuCode?: string;
  quantity: number;
  minStock: number;
  barcodes: string[];
  teknosaPrice?: number;
  teknosaUrl?: string;
  priceUpdatedAt?: string;
  updatedAt: string;
  updatedBy: string;
}

export interface StockMovement {
  id: string;
  storeCode: string;
  variantId: string | null;
  modelSnapshot: string;
  storageSnapshot: string;
  colorSnapshot: string;
  type: MovementType;
  delta: number;
  prevQty: number;
  newQty: number;
  barcodeUsed?: string;
  imeiNote?: string;
  staffName: string;
  note?: string;
  createdAt: string;
}

export interface CloudConfig {
  url: string;
  anonKey: string;
  storeCode: string;
  enabled: boolean;
}

export interface OnlinePeer {
  staffName: string;
  clientId: string;
  lastSeen?: string;
}

export interface SyncStatus {
  mode: 'local' | 'cloud';
  state: 'synced' | 'syncing' | 'offline' | 'error';
  pendingCount: number;
  onlinePeers: OnlinePeer[];
  lastSyncedAt?: string;
  errorMessage?: string;
}

export interface PendingOperation {
  id: string;
  storeCode?: string;
  kind: 'adjust' | 'upsert' | 'update_fields' | 'delete' | 'delete_ids' | 'delete_model' | 'replace_all';
  createdAt: string;
  payload: Record<string, unknown>;
}

export interface UndoEntry {
  id: string;
  variantId: string;
  delta: number;
  label: string;
  originalMovementId?: string;
  originalMovementType?: MovementType;
  createdAt: number;
}

export interface ParsedNoteItem {
  series: SeriesName;
  model: string;
  storage: string;
  colorName: string;
  colorHex: string;
  quantity: number;
  needsCount?: boolean;
}

export interface NewVariantInput {
  series: SeriesName;
  model: string;
  storage: string;
  colorName: string;
  colorHex: string;
  skuCode?: string;
  quantity: number;
  minStock?: number;
  barcodes?: string[];
  teknosaPrice?: number;
  teknosaUrl?: string;
}

export interface MonthlyTargetConfig {
  monthKey: string;
  flagshipTarget: number;
  massTarget: number;
  commissionRates?: CommissionRatesBySegment;
  tierPercentages?: CommissionTiersByCategory;
  updatedAt: string;
  updatedBy: string;
}

export type MemberRole = 'super_admin' | 'member';

export type MemberStatus = 'pending' | 'approved' | 'rejected' | 'disabled';

export interface StoreMemberProfile {
  userId: string;
  email: string;
  fullName?: string;
  staffName?: string;
  storeCode: string;
  role: MemberRole;
  status: MemberStatus;
  authProvider: string;
  createdAt: string;
  updatedAt: string;
  approvedAt?: string;
  approvedBy?: string;
}
