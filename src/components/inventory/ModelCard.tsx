import { useMemo, useState } from 'react';
import { Barcode, Minus, Plus } from 'lucide-react';
import type { SeriesName, StockVariant } from '../../types/inventory';
import { useInventory } from '../../store/InventoryContext';
import { playScanBeep, vibrateFeedback } from '../../utils/feedback';

export interface ModelCardProps {
  model: string;
  series: SeriesName;
  variants: StockVariant[];
  onSelectVariant: (variant: StockVariant) => void;
  onOpenBindScanner: (variant: StockVariant) => void;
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
  'Z Serisi': 'bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-300',
  'A Serisi': 'bg-teal-100 text-teal-800 dark:bg-teal-500/20 dark:text-teal-300',
  Diğer: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

export function ModelCard({
  model,
  series,
  variants,
  onSelectVariant,
  onOpenBindScanner,
}: ModelCardProps) {
  const { adjustStock, soundEnabled } = useInventory();
  const [selectedStorage, setSelectedStorage] = useState<string>('Tümü');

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

  const visibleVariants = useMemo(() => {
    const filtered =
      effectiveStorage === 'Tümü'
        ? variants
        : variants.filter((v) => v.storage === effectiveStorage);

    return [...filtered].sort((a, b) => {
      const storageDiff = parseStorageToGb(a.storage) - parseStorageToGb(b.storage);
      if (storageDiff !== 0) {
        return storageDiff;
      }
      return a.colorName.localeCompare(b.colorName, 'tr');
    });
  }, [variants, effectiveStorage]);

  const totalUnits = useMemo(
    () => variants.reduce((sum, v) => sum + v.quantity, 0),
    [variants]
  );

  const hasOutOfStock = variants.some((v) => v.quantity === 0);
  const hasLowStock = variants.some((v) => v.quantity > 0 && v.quantity <= v.minStock);

  const handleAdjust = async (variant: StockVariant, delta: number) => {
    if (delta < 0 && variant.quantity === 0) {
      return;
    }
    if (soundEnabled) {
      playScanBeep('success');
    }
    vibrateFeedback('short');
    await adjustStock(variant.id, delta, delta < 0 ? 'sale' : 'restock');
  };

  return (
    <section className="rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)] overflow-hidden">
      {/* Model Başlığı */}
      <div className="px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2">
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
        </div>

        <span className="tabular-nums shrink-0 px-3 py-1 rounded-full bg-slate-100 dark:bg-[#1B2438] text-slate-800 dark:text-slate-200 text-xs font-extrabold border border-slate-200/70 dark:border-slate-700/70">
          {totalUnits} adet
        </span>
      </div>

      {/* Depolama Filtre Sekmeleri */}
      <div className="px-4 pb-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setSelectedStorage('Tümü')}
          className={`min-h-[42px] px-3.5 rounded-full text-xs font-bold shrink-0 transition-colors ${
            effectiveStorage === 'Tümü'
              ? 'bg-[#1428A0] dark:bg-[#2962FF] text-white'
              : 'bg-slate-100 dark:bg-[#1B2438] text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/60'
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
              className={`min-h-[42px] px-3.5 rounded-full text-xs font-bold tabular-nums shrink-0 transition-colors ${
                active
                  ? 'bg-[#1428A0] dark:bg-[#2962FF] text-white'
                  : 'bg-slate-100 dark:bg-[#1B2438] text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/60'
              }`}
            >
              {storage} ({total})
            </button>
          );
        })}
      </div>

      {/* Renk Satırları */}
      <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-slate-100 dark:border-slate-800/80">
        {visibleVariants.map((variant) => {
          const isZero = variant.quantity === 0;
          const isLow = variant.quantity > 0 && variant.quantity <= variant.minStock;

          return (
            <div
              key={variant.id}
              className="px-3.5 py-2.5 flex items-center justify-between gap-2 min-w-0 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
            >
              {/* Renk Swatch + İsim + Meta */}
              <div className="flex items-center gap-2.5 flex-1 min-w-0">
                <button
                  type="button"
                  onClick={() => onSelectVariant(variant)}
                  className="flex items-center gap-2.5 flex-1 min-w-0 min-h-[42px] text-left rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1428A0]"
                >
                  <span
                    className="w-7 h-7 rounded-full shrink-0 ring-1 ring-black/15 dark:ring-white/20 shadow-inner"
                    style={{ backgroundColor: variant.colorHex }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate leading-snug">
                      {variant.colorName}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1">
                      {effectiveStorage === 'Tümü' && (
                        <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-[#1B2438] text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                          {variant.storage}
                        </span>
                      )}
                      {variant.barcodes.length > 0 && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-[#1B2438] text-slate-500 dark:text-slate-400 text-[10px] font-semibold">
                          <Barcode className="w-3 h-3" />
                          <span>EAN</span>
                        </span>
                      )}
                    </div>
                  </div>
                </button>

                {variant.barcodes.length === 0 && (
                  <button
                    type="button"
                    onClick={() => onOpenBindScanner(variant)}
                    className="min-h-[42px] px-2.5 rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] font-bold shrink-0 active:scale-95 transition-transform"
                  >
                    Barkod ekle
                  </button>
                )}
              </div>

              {/* Stok Adedi + Hızlı - / + Butonları */}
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
                  <div className="text-sm font-extrabold leading-none">{variant.quantity}</div>
                  {isZero && (
                    <div className="mt-0.5 text-[9px] font-bold leading-none">Tükendi</div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={isZero}
                  onClick={() => void handleAdjust(variant, -1)}
                  aria-label={`${variant.model} ${variant.storage} ${variant.colorName} satış`}
                  className="min-w-[42px] min-h-[42px] rounded-xl bg-slate-100 dark:bg-[#1B2438] text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center active:scale-95 transition-transform disabled:opacity-35 disabled:pointer-events-none"
                >
                  <Minus className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => void handleAdjust(variant, 1)}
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
    </section>
  );
}
