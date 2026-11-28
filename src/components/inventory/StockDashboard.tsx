import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Minus, PackageX, Plus, Search, Tag, Trash2, Truck, X } from 'lucide-react';
import type { SeriesName, StockVariant } from '../../types/inventory';
import { useInventory } from '../../store/InventoryContext';
import { CRITICAL_STOCK_THRESHOLD } from '../../data/seedData';
import { normalizeTurkish } from '../../utils/colors';
import { playScanBeep, vibrateFeedback } from '../../utils/feedback';
import { sanitizeNonNegativeInt } from '../../utils/validation';
import {
  ACTIVE_13_MODELS,
  canonicalizeModelName,
  getCatalogModelRank,
  getModelDedupeKey,
  isActiveCatalogModel,
} from '../../data/samsungCatalog';
import { HorizontalScrollStrip } from '../common/HorizontalScrollStrip';
import { ModelCard } from './ModelCard';

export interface StockDashboardProps {
  onSelectVariant: (variant: StockVariant) => void;
  onOpenAddVariant: () => void;
  onOpenPriceTracker: () => void;
  onOpenModelLinks?: () => void;
}

type FilterChip =
  | 'Tümü'
  | 'S Serisi'
  | 'A Serisi'
  | 'Z Serisi'
  | 'Kritik'
  | 'Tükendi';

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
  onOpenPriceTracker,
  onOpenModelLinks,
}: StockDashboardProps) {
  const {
    variants,
    movements,
    syncStatus,
    adjustStock,
    deleteModel,
    syncInventoryToActive13Models,
    soundEnabled,
  } = useInventory();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterChip>('Tümü');
  const [isSyncingActive13, setIsSyncingActive13] = useState(false);
  const [active13BannerDismissed, setActive13BannerDismissed] = useState(false);
  const [pendingAdjust, setPendingAdjust] = useState<{
    variant: StockVariant;
    delta: -1 | 1;
  } | null>(null);
  const [deductType, setDeductType] = useState<'sale' | 'transfer'>('sale');
  const [isBulkSale, setIsBulkSale] = useState(false);
  const [saleQty, setSaleQty] = useState(2);
  const [transferQty, setTransferQty] = useState(1);
  const [transferNote, setTransferNote] = useState('');
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [isConfirmingAdjust, setIsConfirmingAdjust] = useState(false);
  const [pendingDeleteModel, setPendingDeleteModel] = useState<{
    model: string;
    variantCount: number;
    totalUnits: number;
  } | null>(null);
  const [isDeletingModel, setIsDeletingModel] = useState(false);

  const livePendingVariant = useMemo(() => {
    if (!pendingAdjust) {
      return null;
    }
    return variants.find((v) => v.id === pendingAdjust.variant.id) ?? null;
  }, [pendingAdjust, variants]);

  useEffect(() => {
    if (pendingAdjust) {
      setDeductType('sale');
      setIsBulkSale(false);
      setSaleQty(2);
      setTransferQty(1);
      setTransferNote('');
      setAdjustError(null);
    }
  }, [pendingAdjust]);

  useEffect(() => {
    setIsBulkSale(false);
    setSaleQty(2);
  }, [deductType]);

  useEffect(() => {
    if (pendingAdjust && !variants.some((v) => v.id === pendingAdjust.variant.id)) {
      setPendingAdjust(null);
    }
  }, [pendingAdjust, variants]);

  useEffect(() => {
    if (!pendingAdjust && !pendingDeleteModel) {
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingDeleteModel && !isDeletingModel) {
          setPendingDeleteModel(null);
        } else if (pendingAdjust && !isConfirmingAdjust) {
          setPendingAdjust(null);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pendingAdjust, isConfirmingAdjust, pendingDeleteModel, isDeletingModel]);

  const handleConfirmDeleteModel = async () => {
    if (!pendingDeleteModel || isDeletingModel) {
      return;
    }
    setIsDeletingModel(true);
    try {
      await deleteModel(pendingDeleteModel.model);
      setPendingDeleteModel(null);
    } finally {
      setIsDeletingModel(false);
    }
  };

  const safeTransferQty = livePendingVariant
    ? Math.max(1, Math.min(livePendingVariant.quantity, transferQty || 1))
    : 1;

  const safeSaleQty = livePendingVariant
    ? Math.max(1, Math.min(livePendingVariant.quantity, saleQty || 1))
    : 1;

  const handleConfirmAdjust = async () => {
    if (!pendingAdjust || !livePendingVariant || isConfirmingAdjust) {
      return;
    }
    if (pendingAdjust.delta < 0 && livePendingVariant.quantity === 0) {
      setPendingAdjust(null);
      return;
    }

    setAdjustError(null);
    setIsConfirmingAdjust(true);
    try {
      const saved =
        pendingAdjust.delta < 0
          ? deductType === 'sale'
            ? await adjustStock(
                livePendingVariant.id,
                isBulkSale ? -safeSaleQty : -1,
                'sale',
                isBulkSale ? { note: 'Toplu satış' } : undefined
              )
            : await adjustStock(
                livePendingVariant.id,
                -safeTransferQty,
                'transfer',
                transferNote.trim() ? { note: transferNote.trim() } : undefined
              )
          : await adjustStock(livePendingVariant.id, pendingAdjust.delta, 'restock');

      if (!saved) {
        if (soundEnabled) {
          playScanBeep('error');
        }
        vibrateFeedback('error');
        setAdjustError(
          'İşlem buluta kaydedilemedi. Bağlantıyı veya Ayarlar ekranındaki senkronizasyon uyarısını kontrol edin.'
        );
        return;
      }

      if (soundEnabled) {
        playScanBeep('success');
      }
      vibrateFeedback('short');
      setPendingAdjust(null);
    } finally {
      setIsConfirmingAdjust(false);
    }
  };

  const kpis = useMemo(() => {
    const now = new Date();
    const totalUnits = variants.reduce((sum, v) => sum + v.quantity, 0);
    const criticalCount = variants.filter(
      (v) => v.quantity > 0 && v.quantity <= Math.max(CRITICAL_STOCK_THRESHOLD, v.minStock)
    ).length;
    const outCount = variants.filter((v) => v.quantity === 0).length;

    let todayGrossSales = 0;
    let todayReturns = 0;
    for (const m of movements) {
      if (m.type !== 'sale' && m.type !== 'return') {
        continue;
      }
      const d = new Date(m.createdAt);
      if (Number.isNaN(d.getTime()) || !isSameCalendarDay(d, now)) {
        continue;
      }
      if (m.type === 'sale') {
        todayGrossSales += Math.abs(m.delta);
      } else {
        todayReturns += Math.abs(m.delta);
      }
    }
    const todaySales = Math.max(0, todayGrossSales - todayReturns);

    return {
      totalUnits,
      todaySales,
      criticalCount,
      outCount,
    };
  }, [variants, movements]);

  const needsActive13Sync = useMemo(() => {
    const hasLegacy = variants.some((v) => !isActiveCatalogModel(v.model));
    const presentKeys = new Set(variants.map((v) => getModelDedupeKey(v.model)));
    const missingActive = ACTIVE_13_MODELS.some((m) => !presentKeys.has(getModelDedupeKey(m)));
    return hasLegacy || missingActive;
  }, [variants]);

  const handleSyncActive13Banner = async () => {
    if (isSyncingActive13) {
      return;
    }
    setIsSyncingActive13(true);
    try {
      await syncInventoryToActive13Models();
      setActive13BannerDismissed(true);
    } finally {
      setIsSyncingActive13(false);
    }
  };

  const filteredVariants = useMemo(() => {
    const normQuery = normalizeTurkish(searchQuery);

    return variants.filter((variant) => {
      if (activeFilter === 'S Serisi' && variant.series !== 'S Serisi') {
        return false;
      }
      if (activeFilter === 'A Serisi' && variant.series !== 'A Serisi') {
        return false;
      }
      if (activeFilter === 'Z Serisi' && variant.series !== 'Z Serisi') {
        return false;
      }
      if (
        activeFilter === 'Kritik' &&
        !(variant.quantity > 0 && variant.quantity <= Math.max(CRITICAL_STOCK_THRESHOLD, variant.minStock))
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
      return haystack.includes(normQuery);
    });
  }, [variants, searchQuery, activeFilter]);

  const groupedModels = useMemo(() => {
    const map = new Map<string, { model: string; series: SeriesName; items: StockVariant[] }>();

    for (const v of filteredVariants) {
      const dedupeKey = getModelDedupeKey(v.model);
      const displayModel = canonicalizeModelName(v.model) || v.model;
      const existing = map.get(dedupeKey);
      if (existing) {
        existing.items.push(v);
      } else {
        map.set(dedupeKey, { model: displayModel, series: v.series, items: [v] });
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      const rankA = getCatalogModelRank(a.model);
      const rankB = getCatalogModelRank(b.model);
      if (rankA !== rankB) {
        return rankA - rankB;
      }
      return a.model.localeCompare(b.model, 'tr');
    });
  }, [filteredVariants]);

  const filterChips: Array<{ id: FilterChip; label: string; count?: number }> = [
    { id: 'Tümü', label: 'Tümü' },
    { id: 'S Serisi', label: 'S Serisi' },
    { id: 'A Serisi', label: 'A Serisi' },
    { id: 'Z Serisi', label: 'Z Serisi' },
    { id: 'Kritik', label: 'Kritik', count: kpis.criticalCount },
    { id: 'Tükendi', label: 'Tükendi', count: kpis.outCount },
  ];

  const resetFilters = () => {
    setSearchQuery('');
    setActiveFilter('Tümü');
  };

  return (
    <div className="space-y-3.5">
      {variants.length > 0 && needsActive13Sync && !active13BannerDismissed && (
        <div className="rounded-2xl bg-[#E8ECFA]/80 dark:bg-blue-500/15 border border-[#1428A0]/20 dark:border-blue-500/30 px-3.5 py-2.5 flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-[#1428A0] dark:text-blue-200">
              13 Aktif Samsung Modeli Kataloğu Hazır
            </p>
            <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Mevcut aktif model stok ve fiyatları korunur.
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={isSyncingActive13}
              onClick={() => void handleSyncActive13Banner()}
              className="min-h-[34px] px-3 rounded-xl bg-[#1428A0] dark:bg-[#2962FF] text-white text-[11px] font-extrabold active:scale-95 transition-transform disabled:opacity-50"
            >
              {isSyncingActive13 ? 'Güncelleniyor...' : '13 Aktif Modele Güncelle'}
            </button>
            <button
              type="button"
              onClick={() => setActive13BannerDismissed(true)}
              aria-label="Katalog güncelleme uyarısını kapat"
              className="w-7 h-7 rounded-lg text-slate-500 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800 flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
      {/* Arama + Hızlı Ekle */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Model, renk veya GB ara..."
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
          onClick={onOpenPriceTracker}
          aria-label="Teknosa fiyatlarını güncelle"
          className="min-h-[44px] px-3 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform"
        >
          <Tag className="w-4 h-4" />
          <span>Fiyat</span>
        </button>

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
      <HorizontalScrollStrip className="flex items-center gap-1.5 pb-0.5">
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
      </HorizontalScrollStrip>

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
        <div className="space-y-2.5">
          {groupedModels.map((group) => (
            <ModelCard
              key={group.model}
              model={group.model}
              series={group.series}
              variants={group.items}
              forceExpanded={
                searchQuery.trim().length > 0 ||
                activeFilter === 'Kritik' ||
                activeFilter === 'Tükendi'
              }
              onSelectVariant={onSelectVariant}
              onOpenModelLinks={onOpenModelLinks}
              onRequestAdjust={(variant, delta) => setPendingAdjust({ variant, delta })}
              onRequestDeleteModel={(modelName) => {
                const targetKey = getModelDedupeKey(modelName);
                const allForModel = variants.filter(
                  (v) => getModelDedupeKey(v.model) === targetKey
                );
                setPendingDeleteModel({
                  model: modelName,
                  variantCount: allForModel.length,
                  totalUnits: allForModel.reduce((sum, v) => sum + v.quantity, 0),
                });
              }}
            />
          ))}
        </div>
      ) : variants.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-800 p-8 text-center">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#E8ECFA] dark:bg-blue-500/15 text-[#1428A0] dark:text-blue-300 flex items-center justify-center">
            <PackageX className="w-6 h-6" />
          </div>
          <h3 className="mt-3 text-base font-extrabold text-slate-900 dark:text-slate-100">
            Henüz ürün kaydı yok
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Sıfırdan başlamaya hazırsınız. Gerçek stoklarınızı tek tek ekleyebilir veya 13 aktif Samsung modelini 0 adetle hazırlayabilirsiniz.
          </p>
          <div className="mt-4 flex flex-col sm:flex-row items-center justify-center gap-2">
            <button
              type="button"
              onClick={onOpenAddVariant}
              className="w-full sm:w-auto min-h-[42px] px-4 rounded-2xl bg-[#1428A0] dark:bg-[#2962FF] text-white text-xs font-extrabold active:scale-95 transition-transform"
            >
              İlk Ürünü Ekle
            </button>
            <button
              type="button"
              disabled={isSyncingActive13}
              onClick={() => void handleSyncActive13Banner()}
              className="w-full sm:w-auto min-h-[42px] px-4 rounded-2xl bg-slate-100 dark:bg-[#1B2438] text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700 text-xs font-extrabold active:scale-95 transition-transform disabled:opacity-50"
            >
              {isSyncingActive13 ? 'Hazırlanıyor...' : '13 Aktif Modeli 0 Adetle Hazırla'}
            </button>
          </div>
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

      {/* Stok +/- Onay Diyaloğu (Yalnızca Stok Ekranı İçin) */}
      {pendingAdjust && livePendingVariant && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={pendingAdjust.delta < 0 ? 'Stok azaltma onayı' : 'Stok arttırma onayı'}
          onClick={() => {
            if (!isConfirmingAdjust) {
              setPendingAdjust(null);
            }
          }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-4 animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 shadow-2xl p-5 animate-sheet-up"
          >
            {/* Üst Uyarı Rozeti */}
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold ${
                  pendingAdjust.delta < 0
                    ? deductType === 'transfer'
                      ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'
                      : 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                    : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                }`}
              >
                {pendingAdjust.delta < 0 ? (
                  deductType === 'transfer' ? (
                    <Truck className="w-3.5 h-3.5" />
                  ) : (
                    <Minus className="w-3.5 h-3.5" />
                  )
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>
                  {pendingAdjust.delta < 0
                    ? deductType === 'transfer'
                      ? 'Mağaza sevki yapılacaktır'
                      : 'Stok azaltılacaktır'
                    : 'Stok arttırılacaktır'}
                </span>
              </span>

              <button
                type="button"
                disabled={isConfirmingAdjust}
                onClick={() => setPendingAdjust(null)}
                aria-label="Kapat"
                className="w-9 h-9 rounded-full bg-slate-100 dark:bg-[#1B2438] text-slate-500 dark:text-slate-400 flex items-center justify-center active:scale-95 transition-transform"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Satış / Sevk Seçici (Yalnızca Stok Düşüşünde) */}
            {pendingAdjust.delta < 0 && (
              <div className="mt-3 space-y-2">
                <div
                  role="group"
                  aria-label="Stok düşüş türü"
                  className="grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 dark:bg-[#1B2438] p-1"
                >
                  <button
                    type="button"
                    aria-pressed={deductType === 'sale'}
                    onClick={() => setDeductType('sale')}
                    className={`min-h-[38px] rounded-xl text-xs font-extrabold transition-colors ${
                      deductType === 'sale'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Satış
                  </button>
                  <button
                    type="button"
                    aria-pressed={deductType === 'transfer'}
                    onClick={() => setDeductType('transfer')}
                    className={`min-h-[38px] rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors ${
                      deductType === 'transfer'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Truck className="w-3.5 h-3.5" />
                    <span>Sevk</span>
                  </button>
                </div>

                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 px-1">
                  {deductType === 'sale'
                    ? 'Müşteri satışı — günlük satış ve danışman performansına işlenir.'
                    : 'Şube/depo transferi — satış sayısına ve prim hesabına dahil edilmez.'}
                </p>
              </div>
            )}

            {/* Model + Renk Kartı (Karıştırmayı Önlemek İçin Belirgin) */}
            <div className="mt-3 rounded-2xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200/80 dark:border-slate-700/80 p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {livePendingVariant.series}
              </p>
              <h3 className="mt-0.5 text-lg font-extrabold text-slate-900 dark:text-slate-50 leading-snug">
                {livePendingVariant.model}
              </h3>

              <div className="mt-2.5 flex items-center gap-2.5">
                <span
                  className="w-8 h-8 rounded-full shrink-0 ring-2 ring-black/15 dark:ring-white/25 shadow-inner"
                  style={{ backgroundColor: livePendingVariant.colorHex }}
                />
                <p className="text-sm font-extrabold text-slate-800 dark:text-slate-100 leading-snug">
                  {livePendingVariant.storage} - {livePendingVariant.colorName}{' '}
                  {pendingAdjust.delta < 0 ? 'Stok Düşülsün mü?' : 'Stok Arttırılsın mı?'}
                </p>
              </div>

              <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between text-xs font-bold">
                <span className="text-slate-500 dark:text-slate-400">Stok Değişimi</span>
                <span className="inline-flex items-center gap-2 tabular-nums">
                  <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#131A2A] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                    {livePendingVariant.quantity} adet
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  <span
                    className={`px-2.5 py-1 rounded-lg font-extrabold ${
                      pendingAdjust.delta < 0
                        ? deductType === 'transfer'
                          ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'
                          : 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                        : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                    }`}
                  >
                    {Math.max(
                      0,
                      livePendingVariant.quantity +
                        (pendingAdjust.delta < 0
                          ? deductType === 'transfer'
                            ? -safeTransferQty
                            : isBulkSale
                              ? -safeSaleQty
                              : -1
                          : pendingAdjust.delta)
                    )}{' '}
                    adet
                  </span>
                </span>
              </div>
            </div>

            {/* Toplu Satış Adet Seçici */}
            {pendingAdjust.delta < 0 && deductType === 'sale' && isBulkSale && (
              <div className="mt-3 space-y-2.5 rounded-2xl bg-rose-50/70 dark:bg-rose-500/10 border border-rose-200/70 dark:border-rose-500/25 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-rose-900 dark:text-rose-200">
                    Toplu Satış Adedi
                  </span>
                  <button
                    type="button"
                    disabled={isConfirmingAdjust}
                    onClick={() => setIsBulkSale(false)}
                    className="text-[11px] font-bold text-rose-600 dark:text-rose-300 hover:underline disabled:opacity-50"
                  >
                    Tekli (-1)
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {[2, 3, 5, 10]
                      .filter((chip) => chip <= livePendingVariant.quantity)
                      .map((chip) => {
                        const active = safeSaleQty === chip;
                        return (
                          <button
                            key={chip}
                            type="button"
                            disabled={isConfirmingAdjust}
                            onClick={() => setSaleQty(chip)}
                            className={`min-w-[34px] h-8 px-2 rounded-lg text-xs font-extrabold tabular-nums transition-colors ${
                              active
                                ? 'bg-rose-600 text-white shadow-xs'
                                : 'bg-white dark:bg-[#131A2A] text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30'
                            }`}
                          >
                            {chip}
                          </button>
                        );
                      })}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isConfirmingAdjust || safeSaleQty <= 1}
                      onClick={() => setSaleQty((q) => Math.max(1, q - 1))}
                      aria-label="Toplu satış adedini azalt"
                      className="w-9 h-9 rounded-xl bg-white dark:bg-[#131A2A] border border-rose-200 dark:border-rose-500/30 flex items-center justify-center disabled:opacity-40"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, livePendingVariant.quantity)}
                      inputMode="numeric"
                      aria-label="Toplu satış adedi"
                      value={safeSaleQty}
                      onChange={(e) => {
                        const val = sanitizeNonNegativeInt(e.target.value, 1);
                        setSaleQty(
                          Math.max(1, Math.min(livePendingVariant.quantity, val || 1))
                        );
                      }}
                      className="w-14 h-9 rounded-xl bg-white dark:bg-[#131A2A] border border-rose-200 dark:border-rose-500/30 text-center text-sm font-extrabold tabular-nums"
                    />
                    <button
                      type="button"
                      disabled={isConfirmingAdjust || safeSaleQty >= livePendingVariant.quantity}
                      onClick={() =>
                        setSaleQty((q) => Math.min(livePendingVariant.quantity, q + 1))
                      }
                      aria-label="Toplu satış adedini artır"
                      className="w-9 h-9 rounded-xl bg-white dark:bg-[#131A2A] border border-rose-200 dark:border-rose-500/30 flex items-center justify-center disabled:opacity-40"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Sevk Adet ve Hedef Mağaza Notu */}
            {pendingAdjust.delta < 0 && deductType === 'transfer' && (
              <div className="mt-3 space-y-2.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200/70 dark:border-indigo-500/25 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-indigo-900 dark:text-indigo-200">
                    Sevk Adedi
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setTransferQty((q) => Math.max(1, q - 1))}
                      aria-label="Sevk adedini azalt"
                      className="w-9 h-9 rounded-xl bg-white dark:bg-[#131A2A] border border-indigo-200 dark:border-indigo-500/30 flex items-center justify-center"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, livePendingVariant.quantity)}
                      inputMode="numeric"
                      aria-label="Sevk adedi"
                      value={safeTransferQty}
                      onChange={(e) => {
                        const val = sanitizeNonNegativeInt(e.target.value, 1);
                        setTransferQty(
                          Math.max(1, Math.min(livePendingVariant.quantity, val || 1))
                        );
                      }}
                      className="w-14 h-9 rounded-xl bg-white dark:bg-[#131A2A] border border-indigo-200 dark:border-indigo-500/30 text-center text-sm font-extrabold tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setTransferQty((q) => Math.min(livePendingVariant.quantity, q + 1))
                      }
                      aria-label="Sevk adedini artır"
                      className="w-9 h-9 rounded-xl bg-white dark:bg-[#131A2A] border border-indigo-200 dark:border-indigo-500/30 flex items-center justify-center"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="dashboard-transfer-note"
                    className="block text-[11px] font-bold text-indigo-900 dark:text-indigo-200 mb-1"
                  >
                    Hedef Mağaza / Sevk Notu (İsteğe Bağlı)
                  </label>
                  <input
                    id="dashboard-transfer-note"
                    type="text"
                    aria-label="Sevk notu"
                    value={transferNote}
                    onChange={(e) => setTransferNote(e.target.value)}
                    placeholder="Örn: İstinyePark şube"
                    className="w-full min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#131A2A] border border-indigo-200 dark:border-indigo-500/30 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400"
                  />
                </div>
              </div>
            )}

            {adjustError && (
              <p
                role="alert"
                className="mt-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 px-3 py-2 text-xs font-bold text-rose-700 dark:text-rose-300"
              >
                {syncStatus.errorMessage || adjustError}
              </p>
            )}

            {/* Onay / Vazgeç Butonları */}
            {pendingAdjust.delta < 0 && deductType === 'sale' && !isBulkSale ? (
              <div className="mt-4 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isConfirmingAdjust}
                    onClick={() => void handleConfirmAdjust()}
                    className="min-h-[46px] px-3 rounded-2xl bg-rose-600 hover:bg-rose-700 dark:bg-rose-500 dark:hover:bg-rose-600 text-white text-sm font-extrabold shadow-sm active:scale-[0.98] transition-transform disabled:opacity-50"
                  >
                    Satış · Stok Düş (-1)
                  </button>

                  <button
                    type="button"
                    disabled={isConfirmingAdjust || livePendingVariant.quantity < 2}
                    onClick={() => {
                      setSaleQty((q) =>
                        Math.min(livePendingVariant.quantity, Math.max(2, q))
                      );
                      setIsBulkSale(true);
                    }}
                    className="min-h-[46px] px-3 rounded-2xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-sm font-extrabold active:scale-[0.98] transition-transform disabled:opacity-40"
                  >
                    Toplu Satış
                  </button>
                </div>

                <button
                  type="button"
                  disabled={isConfirmingAdjust}
                  onClick={() => setPendingAdjust(null)}
                  className="w-full min-h-[44px] px-4 rounded-2xl bg-slate-100 dark:bg-[#1B2438] text-slate-700 dark:text-slate-200 text-sm font-extrabold active:scale-[0.98] transition-transform"
                >
                  Vazgeç
                </button>
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={isConfirmingAdjust}
                  onClick={() => setPendingAdjust(null)}
                  className="min-h-[46px] px-4 rounded-2xl bg-slate-100 dark:bg-[#1B2438] text-slate-700 dark:text-slate-200 text-sm font-extrabold active:scale-[0.98] transition-transform"
                >
                  Vazgeç
                </button>

                <button
                  type="button"
                  disabled={isConfirmingAdjust}
                  onClick={() => void handleConfirmAdjust()}
                  className={`min-h-[46px] px-4 rounded-2xl text-white text-sm font-extrabold shadow-sm active:scale-[0.98] transition-transform disabled:opacity-50 ${
                    pendingAdjust.delta < 0
                      ? deductType === 'transfer'
                        ? 'bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600'
                        : 'bg-rose-600 hover:bg-rose-700 dark:bg-rose-500 dark:hover:bg-rose-600'
                      : 'bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600'
                  }`}
                >
                  {pendingAdjust.delta < 0
                    ? deductType === 'transfer'
                      ? `Sevk · Stok Düş (-${safeTransferQty})`
                      : `Toplu Satışı Onayla (-${safeSaleQty})`
                    : 'Stok Arttır (+1)'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tüm Modeli Kaldırma Onay Diyaloğu */}
      {pendingDeleteModel && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Model kaldırma onayı"
          onClick={() => {
            if (!isDeletingModel) {
              setPendingDeleteModel(null);
            }
          }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-4 animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 shadow-2xl p-5 animate-sheet-up"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                <Trash2 className="w-3.5 h-3.5" />
                <span>Model stoktan kaldırılacaktır</span>
              </span>

              <button
                type="button"
                disabled={isDeletingModel}
                onClick={() => setPendingDeleteModel(null)}
                aria-label="Kapat"
                className="w-9 h-9 rounded-full bg-slate-100 dark:bg-[#1B2438] text-slate-500 dark:text-slate-400 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 rounded-2xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200/80 dark:border-slate-700/80 p-4">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-slate-50">
                {pendingDeleteModel.model}
              </h3>
              <p className="mt-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
                Bu modele ait tüm renk ve GB kayıtları ({pendingDeleteModel.variantCount} seçenek •{' '}
                {pendingDeleteModel.totalUnits} adet) kaldırılsın mı?
              </p>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Geçmiş satış hareketleri raporlarda korunur.
              </p>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isDeletingModel}
                onClick={() => setPendingDeleteModel(null)}
                className="min-h-[46px] px-4 rounded-2xl bg-slate-100 dark:bg-[#1B2438] text-slate-700 dark:text-slate-200 text-sm font-extrabold"
              >
                Vazgeç
              </button>

              <button
                type="button"
                disabled={isDeletingModel}
                onClick={() => void handleConfirmDeleteModel()}
                className="min-h-[46px] px-4 rounded-2xl bg-rose-600 hover:bg-rose-700 dark:bg-rose-500 text-white text-sm font-extrabold shadow-sm disabled:opacity-50"
              >
                {isDeletingModel ? 'Kaldırılıyor...' : 'Evet, Modeli Kaldır'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
