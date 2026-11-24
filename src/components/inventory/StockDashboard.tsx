import { useMemo, useState } from 'react';
import { PackageX, Plus, Search, X } from 'lucide-react';
import type { SeriesName, StockVariant } from '../../types/inventory';
import { useInventory } from '../../store/InventoryContext';
import { normalizeTurkish } from '../../utils/colors';
import { ModelCard } from './ModelCard';

export interface StockDashboardProps {
  onSelectVariant: (variant: StockVariant) => void;
  onOpenAddVariant: () => void;
  onOpenBindScanner: (variant: StockVariant) => void;
}

type FilterChip =
  | 'Tümü'
  | 'S Serisi'
  | 'Z Serisi'
  | 'A Serisi'
  | 'Kritik'
  | 'Tükendi';

const MODEL_PRIORITY: string[] = [
  'Galaxy S26 Ultra',
  'Galaxy S26+',
  'Galaxy S26',
  'Galaxy S26 FE',
  'Galaxy Z Fold7',
  'Galaxy Z Flip7',
  'Galaxy A56 5G',
  'Galaxy A36 5G',
];

function getModelRank(model: string): number {
  const norm = normalizeTurkish(model);
  const idx = MODEL_PRIORITY.findIndex((m) => normalizeTurkish(m) === norm);
  return idx === -1 ? Number.MAX_SAFE_INTEGER : idx;
}

function isSameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function StockDashboard({
  onSelectVariant,
  onOpenAddVariant,
  onOpenBindScanner,
}: StockDashboardProps) {
  const { variants, movements } = useInventory();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterChip>('Tümü');

  const kpis = useMemo(() => {
    const now = new Date();
    const totalUnits = variants.reduce((sum, v) => sum + v.quantity, 0);
    const criticalCount = variants.filter(
      (v) => v.quantity > 0 && v.quantity <= v.minStock
    ).length;
    const outCount = variants.filter((v) => v.quantity === 0).length;

    const todaySales = movements.reduce((sum, m) => {
      if (m.type !== 'sale') {
        return sum;
      }
      const d = new Date(m.createdAt);
      if (Number.isNaN(d.getTime()) || !isSameCalendarDay(d, now)) {
        return sum;
      }
      return sum + Math.abs(m.delta);
    }, 0);

    return {
      totalUnits,
      todaySales,
      criticalCount,
      outCount,
    };
  }, [variants, movements]);

  const filteredVariants = useMemo(() => {
    const normQuery = normalizeTurkish(searchQuery);
    const barcodeQuery = searchQuery.trim().replace(/[\s-]/g, '').toUpperCase();

    return variants.filter((variant) => {
      if (activeFilter === 'S Serisi' && variant.series !== 'S Serisi') {
        return false;
      }
      if (activeFilter === 'Z Serisi' && variant.series !== 'Z Serisi') {
        return false;
      }
      if (activeFilter === 'A Serisi' && variant.series !== 'A Serisi') {
        return false;
      }
      if (
        activeFilter === 'Kritik' &&
        !(variant.quantity > 0 && variant.quantity <= variant.minStock)
      ) {
        return false;
      }
      if (activeFilter === 'Tükendi' && variant.quantity !== 0) {
        return false;
      }

      if (!normQuery) {
        return true;
      }

      const haystack = normalizeTurkish(
        `${variant.model} ${variant.storage} ${variant.colorName} ${variant.series} ${variant.skuCode ?? ''}`
      );
      if (haystack.includes(normQuery)) {
        return true;
      }

      if (
        barcodeQuery &&
        variant.barcodes.some((b) => b.replace(/[\s-]/g, '').toUpperCase().includes(barcodeQuery))
      ) {
        return true;
      }

      return false;
    });
  }, [variants, searchQuery, activeFilter]);

  const groupedModels = useMemo(() => {
    const map = new Map<string, { model: string; series: SeriesName; items: StockVariant[] }>();

    for (const v of filteredVariants) {
      const existing = map.get(v.model);
      if (existing) {
        existing.items.push(v);
      } else {
        map.set(v.model, { model: v.model, series: v.series, items: [v] });
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      const rankA = getModelRank(a.model);
      const rankB = getModelRank(b.model);
      if (rankA !== rankB) {
        return rankA - rankB;
      }
      return a.model.localeCompare(b.model, 'tr');
    });
  }, [filteredVariants]);

  const filterChips: Array<{ id: FilterChip; label: string; count?: number }> = [
    { id: 'Tümü', label: 'Tümü' },
    { id: 'S Serisi', label: 'S Serisi' },
    { id: 'Z Serisi', label: 'Z Serisi' },
    { id: 'A Serisi', label: 'A Serisi' },
    { id: 'Kritik', label: 'Kritik (≤2)', count: kpis.criticalCount },
    { id: 'Tükendi', label: 'Tükendi', count: kpis.outCount },
  ];

  const resetFilters = () => {
    setSearchQuery('');
    setActiveFilter('Tümü');
  };

  return (
    <div className="space-y-3.5">
      {/* Arama + Hızlı Ekle */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Model, renk, GB veya barkod ara..."
            aria-label="Stok ara"
            className="w-full min-h-[44px] pl-10 pr-10 rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200/90 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1428A0]/40 dark:focus:ring-blue-500/40"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Aramayı temizle"
              className="min-w-[42px] min-h-[42px] absolute right-0.5 top-1/2 -translate-y-1/2 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenAddVariant}
          className="min-h-[44px] px-3.5 rounded-2xl bg-[#1428A0] dark:bg-[#2962FF] text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm shadow-[#1428A0]/20 shrink-0 active:scale-95 transition-transform"
        >
          <Plus className="w-4 h-4" />
          <span>Ekle</span>
        </button>
      </div>

      {/* Seri & Durum Filtreleri */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {filterChips.map((chip) => {
          const active = activeFilter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setActiveFilter(chip.id)}
              className={`min-h-[42px] px-3.5 rounded-full text-xs font-bold shrink-0 inline-flex items-center gap-1.5 transition-colors border ${
                active
                  ? 'bg-[#1428A0] dark:bg-[#2962FF] text-white border-transparent shadow-xs'
                  : 'bg-white dark:bg-[#131A2A] text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-800'
              }`}
            >
              <span>{chip.label}</span>
              {chip.count !== undefined && (
                <span
                  className={`tabular-nums px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                    active
                      ? 'bg-white/20 text-white'
                      : chip.id === 'Tükendi' && chip.count > 0
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                        : chip.id === 'Kritik' && chip.count > 0
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  {chip.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Kompakt 3'lü KPI Satırı */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-800 px-3 py-2.5">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            Toplam Adet
          </p>
          <p className="mt-0.5 text-xl font-extrabold text-slate-900 dark:text-slate-50 tabular-nums">
            {kpis.totalUnits}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-800 px-3 py-2.5">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            Bugün Satış
          </p>
          <p className="mt-0.5 text-xl font-extrabold text-[#1428A0] dark:text-[#60A5FA] tabular-nums">
            {kpis.todaySales}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-800 px-3 py-2.5">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            Kritik Varyant
          </p>
          <div className="mt-0.5 flex items-baseline gap-1.5">
            <span
              className={`text-xl font-extrabold tabular-nums ${
                kpis.criticalCount > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {kpis.criticalCount}
            </span>
            {kpis.outCount > 0 && (
              <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400 tabular-nums truncate">
                +{kpis.outCount} yok
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Model Kartları veya Boş Durum */}
      {groupedModels.length > 0 ? (
        <div className="space-y-3">
          {groupedModels.map((group) => (
            <ModelCard
              key={group.model}
              model={group.model}
              series={group.series}
              variants={group.items}
              onSelectVariant={onSelectVariant}
              onOpenBindScanner={onOpenBindScanner}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-800 p-8 text-center">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 dark:bg-[#1B2438] text-slate-400 flex items-center justify-center">
            <PackageX className="w-6 h-6" />
          </div>
          <h3 className="mt-3 text-base font-extrabold text-slate-900 dark:text-slate-100">
            Sonuç bulunamadı
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Arama teriminize veya seçtiğiniz filtreye uygun Samsung modeli yok.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 min-h-[42px] px-4 rounded-2xl bg-[#1428A0] dark:bg-[#2962FF] text-white text-xs font-bold active:scale-95 transition-transform"
          >
            Filtreleri Temizle
          </button>
        </div>
      )}
    </div>
  );
}
