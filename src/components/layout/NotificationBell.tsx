import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, CheckCheck, X } from 'lucide-react';
import { useInventory } from '../../store/InventoryContext';
import { CRITICAL_STOCK_THRESHOLD } from '../../data/seedData';
import { getCatalogModelRank } from '../../data/samsungCatalog';
import type { StockVariant } from '../../types/inventory';

const READ_STORAGE_KEY = 'stok_read_critical_notifications_v1';

type ReadMap = Record<string, number>;

function loadReadMap(): ReadMap {
  try {
    const raw = localStorage.getItem(READ_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const clean: ReadMap = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof val === 'number' && Number.isFinite(val)) {
        clean[key] = val;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function saveReadMap(map: ReadMap): void {
  try {
    localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Depolama erişilemezse sessizce devam et
  }
}

export interface NotificationBellProps {
  onSelectVariant?: (variant: StockVariant) => void;
}

export function NotificationBell({ onSelectVariant }: NotificationBellProps) {
  const { variants } = useInventory();
  const [isOpen, setIsOpen] = useState(false);
  const [readMap, setReadMap] = useState<ReadMap>(() => loadReadMap());
  const containerRef = useRef<HTMLDivElement>(null);

  const criticalVariants = useMemo(() => {
    return variants.filter(
      (v) => v.quantity <= Math.max(CRITICAL_STOCK_THRESHOLD, v.minStock)
    );
  }, [variants]);

  // Stoğu kritik eşiğin üzerine çıkan veya silinen ürünlerin okundu kayıtlarını temizle
  useEffect(() => {
    const activeCriticalIds = new Set(criticalVariants.map((v) => v.id));
    setReadMap((prev) => {
      let changed = false;
      const next: ReadMap = {};
      for (const [id, qty] of Object.entries(prev)) {
        if (activeCriticalIds.has(id)) {
          next[id] = qty;
        } else {
          changed = true;
        }
      }
      if (!changed) return prev;
      saveReadMap(next);
      return next;
    });
  }, [criticalVariants]);

  const sortedNotifications = useMemo(() => {
    const isUnread = (v: StockVariant) =>
      readMap[v.id] === undefined || v.quantity < readMap[v.id];

    return [...criticalVariants].sort((a, b) => {
      const aUnread = isUnread(a) ? 1 : 0;
      const bUnread = isUnread(b) ? 1 : 0;
      if (aUnread !== bUnread) return bUnread - aUnread;
      if (a.quantity !== b.quantity) return a.quantity - b.quantity;
      return getCatalogModelRank(a.model) - getCatalogModelRank(b.model);
    });
  }, [criticalVariants, readMap]);

  const unreadCount = useMemo(() => {
    return criticalVariants.filter(
      (v) => readMap[v.id] === undefined || v.quantity < readMap[v.id]
    ).length;
  }, [criticalVariants, readMap]);

  // Dışarı tıklama veya Escape ile kapat
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const markRead = (variant: StockVariant) => {
    setReadMap((prev) => {
      const next: ReadMap = { ...prev, [variant.id]: variant.quantity };
      saveReadMap(next);
      return next;
    });
  };

  const markAllRead = () => {
    setReadMap((prev) => {
      const next: ReadMap = { ...prev };
      for (const v of criticalVariants) {
        next[v.id] = v.quantity;
      }
      saveReadMap(next);
      return next;
    });
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={`Bildirimler (${unreadCount} okunmamış)`}
        aria-expanded={isOpen}
        className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span
            data-testid="notification-unread-badge"
            className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold leading-none flex items-center justify-center shadow-sm tabular-nums ring-2 ring-white dark:ring-slate-900"
          >
            {unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Kritik stok bildirimleri"
          className="absolute right-0 mt-2 w-[min(340px,calc(100vw-24px))] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl z-50 overflow-hidden"
        >
          {/* Üst Başlık */}
          <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-bold text-slate-900 dark:text-white whitespace-nowrap">
                  Bildirimler
                </span>
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-600 dark:text-rose-400 tabular-nums whitespace-nowrap shrink-0">
                    {unreadCount} okunmamış
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Bildirim panelini kapat"
                className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {unreadCount > 0 && (
              <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 flex justify-center">
                <button
                  type="button"
                  onClick={markAllRead}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Tümünü Okundu İşaretle</span>
                </button>
              </div>
            )}
          </div>

          {/* Liste */}
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
            {sortedNotifications.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Kritik stokta ürün bulunmuyor.
              </div>
            ) : (
              sortedNotifications.map((variant) => {
                const unread =
                  readMap[variant.id] === undefined ||
                  variant.quantity < readMap[variant.id];

                return (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => {
                      markRead(variant);
                      setIsOpen(false);
                      onSelectVariant?.(variant);
                    }}
                    className={`w-full text-left px-3.5 py-2.5 flex items-start gap-2.5 transition-colors cursor-pointer ${
                      unread
                        ? 'bg-rose-50/60 hover:bg-rose-50 dark:bg-rose-950/20 dark:hover:bg-rose-950/35'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="pt-1.5 shrink-0 flex items-center gap-1.5">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          unread ? 'bg-rose-500' : 'bg-transparent'
                        }`}
                      />
                      <span
                        className="w-3 h-3 rounded-full border border-black/15 dark:border-white/20 shrink-0"
                        style={{ backgroundColor: variant.colorHex }}
                      />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-400">
                          [Kritik Stok!]
                        </span>
                        <span
                          className={`text-[11px] font-bold tabular-nums shrink-0 ${
                            variant.quantity === 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {variant.quantity === 0 ? 'Tükendi (0 adet)' : `${variant.quantity} adet`}
                        </span>
                      </div>

                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {variant.model}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {variant.storage} • {variant.colorName}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
