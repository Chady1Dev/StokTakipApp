import { useMemo, useState } from 'react';
import { Barcode, ChevronDown, Minus, Plus, Trash2 } from 'lucide-react';
import type { SeriesName, StockVariant } from '../../types/inventory';
import { formatTryPrice } from '../../utils/priceUtils';
import { HorizontalScrollStrip } from '../common/HorizontalScrollStrip';

export interface ModelCardProps {
  model: string;
  series: SeriesName;
  variants: StockVariant[];
  forceExpanded?: boolean;
  onSelectVariant: (variant: StockVariant) => void;
  onOpenBindScanner: (variant: StockVariant) => void;
  onRequestAdjust: (variant: StockVariant, delta: -1 | 1) => void;
  onRequestDeleteModel: (model: string, variantCount: number, totalUnits: number) => void;
}

function parseStorageToGb(storage: string): number {
  const match = storage.match(/(\d+)\s*(tb|gb)/i);
  if (!match) {
    return 999999;
  }
  const value = Number.parseInt(match[1], 10);
  return match[2].toUpperCase() === 'TB' ? value * 1024 : value;
}

const SERIES_BADGE_CLASSES: Record<SeriesName, string> = {
  'S Serisi': 'bg-[#E8ECFA] text-[#1428A0] dark:bg-blue-500/20 dark:text-blue-300',
  'A Serisi': 'bg-teal-100 text-teal-800 dark:bg-teal-500/20 dark:text-teal-300',
  'Z Serisi': 'bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-300',
  'Note Serisi': 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
  'M Serisi': 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300',
  Diğer: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

export function ModelCard({
  model,
  series,
  variants,
  forceExpanded = false,
  onSelectVariant,
  onOpenBindScanner,
  onRequestAdjust,
  onRequestDeleteModel,
}: ModelCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [selectedStorage, setSelectedStorage] = useState<string>('Tümü');

  const effectiveExpanded = forceExpanded || isExpanded;

  const storageTabs = useMemo(() => {
    const counts = new Map<string, number>();
    for (const v of variants) {
      counts.set(v.storage, (counts.get(v.storage) ?? 0) + v.quantity);
    }
    return Array.from(counts.entries())
      .sort(([a], [b]) => parseStorageToGb(a) - parseStorageToGb(b))
      .map(([storage, total]) => ({ storage, total }));
  }, [variants]);

  const effectiveStorage =
    selectedStorage === 'Tümü' || storageTabs.some((t) => t.storage === selectedStorage)
      ? selectedStorage
      : 'Tümü';

  // Öncelik: Aynı renkler bir arada, renk içinde düşük GB -> yüksek GB
  const colorGroups = useMemo(() => {
    const filtered =
      effectiveStorage === 'Tümü'
        ? variants
        : variants.filter((v) => v.storage === effectiveStorage);

    const sorted = [...filtered].sort((a, b) => {
      const colorDiff = a.colorName.localeCompare(b.colorName, 'tr');
      if (colorDiff !== 0) {
        return colorDiff;
      }
      const storageDiff = parseStorageToGb(a.storage) - parseStorageToGb(b.storage);
      if (storageDiff !== 0) {
        return storageDiff;
      }
      return a.id.localeCompare(b.id);
    });

    const groups: Array<{
      colorName: string;
      colorHex: string;
      totalUnits: number;
      variants: StockVariant[];
    }> = [];

    for (const item of sorted) {
      const last = groups[groups.length - 1];
      if (
        last &&
        last.colorName.toLocaleLowerCase('tr-TR') ===
          item.colorName.toLocaleLowerCase('tr-TR')
      ) {
        last.variants.push(item);
        last.totalUnits += item.quantity;
      } else {
        groups.push({
          colorName: item.colorName,
          colorHex: item.colorHex,
          totalUnits: item.quantity,
          variants: [item],
        });
      }
    }

    return groups;
  }, [variants, effectiveStorage]);

  const distinctColorsCount = useMemo(() => {
    const set = new Set<string>();
    for (const v of variants) {
      set.add(v.colorName.toLocaleLowerCase('tr-TR'));
    }
    return set.size;
  }, [variants]);

  const totalUnits = useMemo(
    () => variants.reduce((sum, v) => sum + v.quantity, 0),
    [variants]
  );

  const hasOutOfStock = variants.some((v) => v.quantity === 0);
  const hasLowStock = variants.some((v) => v.quantity > 0 && v.quantity <= v.minStock);

  const priceSummaryLabel = useMemo(() => {
    const prices = variants
      .map((v) => v.teknosaPrice)
      .filter((p): p is number => typeof p === 'number' && Number.isFinite(p) && p > 0);
    if (prices.length === 0) {
      return '';
    }
    const minPrice = Math.min(...prices);
    const maxPrice = Math.max(...prices);
    if (minPrice === maxPrice) {
      return ` • ${formatTryPrice(minPrice)}`;
    }
    return ` • ${formatTryPrice(minPrice)}'dan`;
  }, [variants]);

  const handleAdjustClick = (variant: StockVariant, delta: -1 | 1) => {
    if (delta < 0 && variant.quantity === 0) {
      return;
    }
    onRequestAdjust(variant, delta);
  };

  return (
    <section className="rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)] overflow-hidden">
      {/* Model Akordiyon Başlığı */}
      <button
        type="button"
        aria-expanded={effectiveExpanded}
        onClick={() => setIsExpanded((prev) => !prev)}
        className="w-full px-4 py-3.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50/80 dark:hover:bg-slate-800/35 transition-colors"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide ${SERIES_BADGE_CLASSES[series]}`}
            >
              {series}
            </span>
            {(hasOutOfStock || hasLowStock) && (
              <span
                title={hasOutOfStock ? 'Tükenen varyant var' : 'Kritik stoklu varyant var'}
                className={`w-2 h-2 rounded-full shrink-0 ${
                  hasOutOfStock ? 'bg-rose-500' : 'bg-amber-500'
                }`}
              />
            )}
          </div>
          <h2 className="mt-1 text-base font-extrabold text-slate-900 dark:text-slate-50 truncate">
            {model}
          </h2>
          <p className="mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
            {distinctColorsCount} renk • {variants.length} seçenek{priceSummaryLabel}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="tabular-nums px-3 py-1 rounded-full bg-slate-100 dark:bg-[#1B2438] text-slate-800 dark:text-slate-200 text-xs font-extrabold border border-slate-200/70 dark:border-slate-700/70">
            {totalUnits} adet
          </span>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 dark:text-slate-500 transition-transform duration-200 ${
              effectiveExpanded ? 'rotate-180' : ''
            }`}
          />
        </div>
      </button>

      {/* Açılır İçerik: Depolama Sekmeleri + Renk -> GB Hiyerarşisi */}
      {effectiveExpanded && (
        <div className="border-t border-slate-100 dark:border-slate-800/80">
          {/* Depolama Filtre Sekmeleri */}
          <HorizontalScrollStrip className="px-4 py-2.5 flex items-center gap-1.5 bg-slate-50/60 dark:bg-[#1B2438]/30">
            <button
              type="button"
              onClick={() => setSelectedStorage('Tümü')}
              className={`min-h-[38px] px-3 rounded-full text-xs font-bold shrink-0 transition-colors ${
                effectiveStorage === 'Tümü'
                  ? 'bg-[#1428A0] dark:bg-[#2962FF] text-white'
                  : 'bg-white dark:bg-[#1B2438] text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700/70'
              }`}
            >
              Tümü
            </button>

            {storageTabs.map(({ storage, total }) => {
              const active = effectiveStorage === storage;
              return (
                <button
                  key={storage}
                  type="button"
                  onClick={() => setSelectedStorage(storage)}
                  className={`min-h-[38px] px-3 rounded-full text-xs font-bold tabular-nums shrink-0 transition-colors ${
                    active
                      ? 'bg-[#1428A0] dark:bg-[#2962FF] text-white'
                      : 'bg-white dark:bg-[#1B2438] text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700/70'
                  }`}
                >
                  {storage} ({total})
                </button>
              );
            })}
          </HorizontalScrollStrip>

          {/* Renk Grupları (İçinde Düşük GB -> Yüksek GB) */}
          <div className="p-3 space-y-2.5">
            {colorGroups.map((colorGroup) => (
              <div
                key={`${model}-${colorGroup.colorName}`}
                className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#1B2438]/55 overflow-hidden"
              >
                {/* Renk Grup Başlığı */}
                <div className="px-3.5 py-2 flex items-center justify-between gap-2 bg-slate-100/80 dark:bg-slate-800/60 border-b border-slate-200/70 dark:border-slate-700/70">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-4 h-4 rounded-full shrink-0 ring-1 ring-black/15 dark:ring-white/25"
                      style={{ backgroundColor: colorGroup.colorHex }}
                    />
                    <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100 truncate">
                      {colorGroup.colorName}
                    </span>
                  </div>
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                    {colorGroup.totalUnits} adet
                  </span>
                </div>

                {/* Aynı Renkteki GB Satırları (Düşükten Yükseğe) */}
                <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {colorGroup.variants.map((variant) => {
                    const isZero = variant.quantity === 0;
                    const isLow = variant.quantity > 0 && variant.quantity <= variant.minStock;

                    return (
                      <div
                        key={variant.id}
                        className="px-3 py-2 flex items-center justify-between gap-2 min-w-0 hover:bg-white/70 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <button
                            type="button"
                            onClick={() => onSelectVariant(variant)}
                            className="flex items-center gap-2 flex-1 min-w-0 min-h-[42px] text-left rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1428A0]"
                          >
                            <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#131A2A] text-slate-800 dark:text-slate-100 text-xs font-extrabold border border-slate-200/80 dark:border-slate-700 shrink-0 tabular-nums">
                              {variant.storage}
                            </span>

                            {variant.teknosaPrice !== undefined && variant.teknosaPrice > 0 && (
                              <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold border border-emerald-200/70 dark:border-emerald-500/30 shrink-0 tabular-nums">
                                {formatTryPrice(variant.teknosaPrice)}
                              </span>
                            )}

                            {variant.barcodes.length > 0 && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-white/80 dark:bg-[#131A2A] text-slate-500 dark:text-slate-400 text-[10px] font-semibold border border-slate-200/60 dark:border-slate-700/60 shrink-0">
                                <Barcode className="w-3 h-3" />
                                <span>EAN</span>
                              </span>
                            )}
                          </button>

                          {variant.barcodes.length === 0 && (
                            <button
                              type="button"
                              onClick={() => onOpenBindScanner(variant)}
                              className="min-h-[38px] px-2.5 rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] font-bold shrink-0 active:scale-95 transition-transform"
                            >
                              Barkod ekle
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <div
                            className={`min-w-[44px] px-2 py-1 rounded-xl text-center tabular-nums ${
                              isZero
                                ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                : isLow
                                  ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                                  : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            <div className="text-sm font-extrabold leading-none">
                              {variant.quantity}
                            </div>
                            {isZero && (
                              <div className="mt-0.5 text-[9px] font-bold leading-none">
                                Tükendi
                              </div>
                            )}
                          </div>

                          <button
                            type="button"
                            disabled={isZero}
                            onClick={() => handleAdjustClick(variant, -1)}
                            aria-label={`${variant.model} ${variant.storage} ${variant.colorName} satış`}
                            className="min-w-[42px] min-h-[42px] rounded-xl bg-white dark:bg-[#131A2A] text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center active:scale-95 transition-transform disabled:opacity-35 disabled:pointer-events-none"
                          >
                            <Minus className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleAdjustClick(variant, 1)}
                            aria-label={`${variant.model} ${variant.storage} ${variant.colorName} stok ekle`}
                            className="min-w-[42px] min-h-[42px] rounded-xl bg-[#E8ECFA] dark:bg-blue-500/20 text-[#1428A0] dark:text-blue-300 border border-[#1428A0]/15 dark:border-blue-500/30 flex items-center justify-center active:scale-95 transition-transform"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Modeli Kaldır Alt Çubuğu (Kompakt) */}
          <div className="px-3 pb-2.5 pt-0 flex justify-end">
            <button
              type="button"
              onClick={() => onRequestDeleteModel(model, variants.length, totalUnits)}
              aria-label={`${model} modelini kaldır`}
              className="min-h-[28px] px-2 py-1 rounded-lg text-[10px] font-semibold text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50/70 dark:hover:bg-rose-500/10 inline-flex items-center gap-1 transition-colors"
            >
              <Trash2 className="w-3 h-3" />
              <span>Modeli Kaldır</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
