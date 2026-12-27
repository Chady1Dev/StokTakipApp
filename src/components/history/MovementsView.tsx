import { useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  History,
  RotateCcw,
  SlidersHorizontal,
  Truck,
} from 'lucide-react';
import type { StockMovement } from '../../types/inventory';
import { useInventory } from '../../store/InventoryContext';
import { getReversalMovementId, isTransferReversal } from '../../utils/movements';
import { HorizontalScrollStrip } from '../common/HorizontalScrollStrip';

const RETURNED_IDS_STORAGE_KEY = 'stok_returned_ids_v1';

function loadReturnedIds(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(RETURNED_IDS_STORAGE_KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const clean: Record<string, boolean> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (v === true) {
          clean[k] = true;
        }
      }
      return clean;
    }
  } catch {
    // Yoksay.
  }
  return {};
}

function saveReturnedIds(map: Record<string, boolean>): void {
  try {
    localStorage.setItem(RETURNED_IDS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Depolama kotası dolu olabilir.
  }
}

type TimeFilter = 'today' | 'all';
type TypeFilter = 'all' | 'sale' | 'transfer' | 'restock' | 'return_adjust';

function isSameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function getMovementBadge(m: StockMovement): {
  label: string;
  classes: string;
  Icon: typeof ArrowDownLeft;
} {
  const abs = Math.abs(m.delta);
  if (m.type === 'sale') {
    return {
      label: `Satış -${abs}`,
      classes: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
      Icon: ArrowUpRight,
    };
  }
  if (m.type === 'transfer') {
    return {
      label: `Sevk -${abs}`,
      classes: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300',
      Icon: Truck,
    };
  }
  if (m.type === 'restock') {
    return {
      label: `Giriş +${abs}`,
      classes: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
      Icon: ArrowDownLeft,
    };
  }
  if (m.type === 'return') {
    return {
      label: `İade +${abs}`,
      classes: 'bg-[#E8ECFA] text-[#1428A0] dark:bg-blue-500/20 dark:text-blue-300',
      Icon: RotateCcw,
    };
  }
  if (m.type === 'init') {
    return {
      label: `Başlangıç +${abs}`,
      classes: 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300',
      Icon: ArrowDownLeft,
    };
  }
  const sign = m.delta >= 0 ? `+${m.delta}` : String(m.delta);
  return {
    label: `Düzeltme ${sign}`,
    classes: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
    Icon: SlidersHorizontal,
  };
}

export function MovementsView() {
  const { movements, variants, staffList, adjustStock } = useInventory();
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('today');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [staffFilter, setStaffFilter] = useState<string>('Tümü');
  const [localReturnedIds, setLocalReturnedIds] =
    useState<Record<string, boolean>>(loadReturnedIds);
  const returningIdsRef = useRef<Set<string>>(new Set());

  // Hangi telefonda geri alındıysa alınsın, geri alma hareketi listedeyse işlem kapanır
  const returnedIds = useMemo(() => {
    const marks = { ...localReturnedIds };
    const allIds = new Set(movements.map((m) => m.id));
    for (const m of movements) {
      const reversalId = getReversalMovementId(m.id);
      if (reversalId && allIds.has(reversalId)) {
        marks[m.id] = true;
      }
    }
    return marks;
  }, [movements, localReturnedIds]);

  const variantExistsSet = useMemo(() => new Set(variants.map((v) => v.id)), [variants]);

  const todayStats = useMemo(() => {
    const now = new Date();
    let grossSoldToday = 0;
    let returnedToday = 0;
    let transferredToday = 0;
    let restockedToday = 0;
    const byStaff = new Map<string, { displayName: string; count: number }>();

    for (const m of movements) {
      const created = new Date(m.createdAt);
      if (Number.isNaN(created.getTime()) || !isSameCalendarDay(created, now)) {
        continue;
      }
      const rawStaff = (m.staffName || 'Sistem').trim() || 'Sistem';
      const staffKey = rawStaff.toLocaleLowerCase('tr-TR');

      if (m.type === 'sale') {
        const qty = Math.abs(m.delta);
        grossSoldToday += qty;
        const curr = byStaff.get(staffKey);
        byStaff.set(staffKey, {
          displayName: curr?.displayName ?? rawStaff,
          count: (curr?.count ?? 0) + qty,
        });
      } else if (m.type === 'transfer') {
        transferredToday += Math.abs(m.delta);
      } else if (isTransferReversal(m)) {
        transferredToday -= m.delta;
      } else if (m.type === 'return') {
        const qty = Math.abs(m.delta);
        returnedToday += qty;
        const curr = byStaff.get(staffKey);
        byStaff.set(staffKey, {
          displayName: curr?.displayName ?? rawStaff,
          count: (curr?.count ?? 0) - qty,
        });
      } else if (m.type === 'restock') {
        restockedToday += Math.abs(m.delta);
      }
    }

    const soldToday = Math.max(0, grossSoldToday - returnedToday);
    const staffBreakdown: Array<[string, number]> = [];
    for (const entry of byStaff.values()) {
      const net = Math.max(0, entry.count);
      if (net > 0) {
        staffBreakdown.push([entry.displayName, net]);
      }
    }

    return {
      soldToday,
      transferredToday: Math.max(0, transferredToday),
      restockedToday,
      staffBreakdown,
    };
  }, [movements]);

  const staffOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of staffList) {
      const key = s.trim().toLocaleLowerCase('tr-TR');
      if (key && !map.has(key)) {
        map.set(key, s.trim());
      }
    }
    for (const m of movements) {
      if (m.staffName) {
        const key = m.staffName.trim().toLocaleLowerCase('tr-TR');
        if (key && !map.has(key)) {
          map.set(key, m.staffName.trim());
        }
      }
    }
    return ['Tümü', ...Array.from(map.values())];
  }, [movements, staffList]);

  const filteredMovements = useMemo(() => {
    const now = new Date();
    const staffFilterKey = staffFilter.toLocaleLowerCase('tr-TR');
    return [...movements]
      .filter((m) => {
        if (timeFilter === 'today') {
          const created = new Date(m.createdAt);
          if (Number.isNaN(created.getTime()) || !isSameCalendarDay(created, now)) {
            return false;
          }
        }
        if (typeFilter === 'sale' && m.type !== 'sale') {
          return false;
        }
        if (typeFilter === 'transfer' && m.type !== 'transfer') {
          return false;
        }
        if (typeFilter === 'restock' && m.type !== 'restock') {
          return false;
        }
        if (
          typeFilter === 'return_adjust' &&
          m.type !== 'return' &&
          m.type !== 'adjust' &&
          m.type !== 'init'
        ) {
          return false;
        }
        if (
          staffFilter !== 'Tümü' &&
          (m.staffName || '').trim().toLocaleLowerCase('tr-TR') !== staffFilterKey
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [movements, timeFilter, typeFilter, staffFilter]);

  const handleReverseMovement = async (m: StockMovement) => {
    if (!m.variantId || returnedIds[m.id] || returningIdsRef.current.has(m.id)) {
      return;
    }
    returningIdsRef.current.add(m.id);
    const movementId = getReversalMovementId(m.id);
    try {
      const saved =
        m.type === 'transfer'
          ? await adjustStock(m.variantId, Math.abs(m.delta), 'adjust', {
              note: 'Sevk geri alındı',
              movementId,
            })
          : await adjustStock(m.variantId, Math.abs(m.delta), 'return', {
              note: 'Müşteri iadesi / geri al',
              movementId,
            });
      if (saved) {
        setLocalReturnedIds((prev) => {
          const next = { ...prev, [m.id]: true };
          saveReturnedIds(next);
          return next;
        });
      }
    } finally {
      returningIdsRef.current.delete(m.id);
    }
  };

  const now = new Date();

  return (
    <div className="space-y-3.5">
      {/* Bugünün KPI Özeti */}
      <section className="rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-800 p-4 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-50">
            Bugünün Özeti
          </h2>
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {now.toLocaleDateString('tr-TR', { day: '2-digit', month: 'long' })}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          <div className="rounded-2xl bg-rose-50/80 dark:bg-rose-500/10 border border-rose-200/60 dark:border-rose-500/20 px-3 py-2.5">
            <p className="text-[11px] font-bold text-rose-700 dark:text-rose-300 truncate">
              Bugün Satılan
            </p>
            <p className="mt-0.5 text-xl font-extrabold text-rose-700 dark:text-rose-200 tabular-nums">
              {todayStats.soldToday}
            </p>
          </div>

          <div className="rounded-2xl bg-indigo-50/80 dark:bg-indigo-500/10 border border-indigo-200/60 dark:border-indigo-500/20 px-3 py-2.5">
            <p className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 truncate">
              Bugün Sevk
            </p>
            <p className="mt-0.5 text-xl font-extrabold text-indigo-700 dark:text-indigo-200 tabular-nums">
              {todayStats.transferredToday}
            </p>
          </div>

          <div className="rounded-2xl bg-emerald-50/80 dark:bg-emerald-500/10 border border-emerald-200/60 dark:border-emerald-500/20 px-3 py-2.5">
            <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 truncate">
              Gelen Sevkiyat
            </p>
            <p className="mt-0.5 text-xl font-extrabold text-emerald-700 dark:text-emerald-200 tabular-nums">
              {todayStats.restockedToday}
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-0.5">
            Danışmanlar:
          </span>
          {todayStats.staffBreakdown.length > 0 ? (
            todayStats.staffBreakdown.map(([name, count]) => (
              <span
                key={name}
                className="px-2.5 py-1 rounded-full bg-[#E8ECFA] dark:bg-blue-500/20 text-[#1428A0] dark:text-blue-300 text-[11px] font-extrabold tabular-nums"
              >
                {name}: {count} satış
              </span>
            ))
          ) : (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Bugün henüz satış kaydı yok
            </span>
          )}
        </div>
      </section>

      {/* Filtreler */}
      <div className="space-y-2">
        <HorizontalScrollStrip className="flex items-center gap-1.5 pb-0.5">
          {(
            [
              { id: 'today', label: 'Bugün' },
              { id: 'all', label: 'Tümü' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTimeFilter(item.id)}
              className={`min-h-[42px] px-3.5 rounded-full text-xs font-bold shrink-0 border ${
                timeFilter === item.id
                  ? 'bg-[#1428A0] dark:bg-[#2962FF] text-white border-transparent'
                  : 'bg-white dark:bg-[#131A2A] text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-800'
              }`}
            >
              {item.label}
            </button>
          ))}

          <span className="w-px h-5 bg-slate-200 dark:bg-slate-800 shrink-0 mx-0.5" />

          {(
            [
              { id: 'all', label: 'Hepsi' },
              { id: 'sale', label: 'Satışlar' },
              { id: 'transfer', label: 'Sevkler' },
              { id: 'restock', label: 'Girişler' },
              { id: 'return_adjust', label: 'İade/Düzeltme' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTypeFilter(item.id)}
              className={`min-h-[42px] px-3.5 rounded-full text-xs font-bold shrink-0 border ${
                typeFilter === item.id
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-transparent'
                  : 'bg-white dark:bg-[#131A2A] text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-800'
              }`}
            >
              {item.label}
            </button>
          ))}
        </HorizontalScrollStrip>

        <HorizontalScrollStrip className="flex items-center gap-1.5 pb-0.5">
          {staffOptions.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => setStaffFilter(name)}
              className={`min-h-[42px] px-3.5 rounded-full text-xs font-bold shrink-0 border ${
                staffFilter === name
                  ? 'bg-[#E8ECFA] dark:bg-blue-500/20 text-[#1428A0] dark:text-blue-300 border-[#1428A0]/25 dark:border-blue-500/40'
                  : 'bg-white dark:bg-[#131A2A] text-slate-600 dark:text-slate-400 border-slate-200/80 dark:border-slate-800'
              }`}
            >
              {name === 'Tümü' ? 'Tüm Danışmanlar' : name}
            </button>
          ))}
        </HorizontalScrollStrip>
      </div>

      {/* Hareket Listesi */}
      {filteredMovements.length > 0 ? (
        <div className="space-y-2.5">
          {filteredMovements.map((m) => {
            const badge = getMovementBadge(m);
            const BadgeIcon = badge.Icon;
            const created = new Date(m.createdAt);
            const isToday = !Number.isNaN(created.getTime()) && isSameCalendarDay(created, now);
            const timeLabel = Number.isNaN(created.getTime())
              ? ''
              : isToday
                ? created.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
                : created.toLocaleString('tr-TR', {
                    day: '2-digit',
                    month: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                  });

            const canReverseMovement: boolean =
              (m.type === 'sale' || m.type === 'transfer') &&
              Boolean(m.variantId) &&
              variantExistsSet.has(m.variantId as string);
            const isReturned = Boolean(returnedIds[m.id]);

            return (
              <article
                key={m.id}
                className="rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-800 p-3.5 shadow-xs space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold tabular-nums ${badge.classes}`}
                  >
                    <BadgeIcon className="w-3.5 h-3.5" />
                    <span>{badge.label}</span>
                  </span>

                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 shrink-0">
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-[#1B2438] text-slate-700 dark:text-slate-200 font-bold">
                      {m.staffName}
                    </span>
                    <span className="tabular-nums font-semibold">{timeLabel}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-slate-900 dark:text-slate-50 truncate">
                      {m.modelSnapshot}
                    </p>
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
                      {m.storageSnapshot} • {m.colorSnapshot}
                    </p>
                  </div>
                  <span className="tabular-nums text-xs font-extrabold px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-[#1B2438] text-slate-700 dark:text-slate-200 shrink-0">
                    {m.prevQty} → {m.newQty}
                  </span>
                </div>

                {m.note && (
                  <div className="pt-0.5">
                    <span className="text-xs text-slate-500 dark:text-slate-400 break-words">
                      {m.note}
                    </span>
                  </div>
                )}

                {canReverseMovement && (
                  <div className="pt-1 flex justify-end">
                    <button
                      type="button"
                      disabled={isReturned}
                      onClick={() => void handleReverseMovement(m)}
                      className={`min-h-[42px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                        isReturned
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-100 dark:bg-[#1B2438] text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 active:scale-95'
                      }`}
                    >
                      {isReturned ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>{m.type === 'transfer' ? 'Sevk Geri Alındı' : 'İade İşlendi'}</span>
                        </>
                      ) : (
                        <>
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{m.type === 'transfer' ? 'Sevki Geri Al' : 'İade / Geri Al'}</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-800 p-8 text-center">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 dark:bg-[#1B2438] text-slate-400 flex items-center justify-center">
            <History className="w-6 h-6" />
          </div>
          <h3 className="mt-3 text-base font-extrabold text-slate-900 dark:text-slate-100">
            Hareket kaydı bulunamadı
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Seçtiğiniz tarih, işlem türü veya danışman filtresine ait kayıt yok.
          </p>
        </div>
      )}
    </div>
  );
}
