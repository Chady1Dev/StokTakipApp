import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Barcode,
  ChevronDown,
  Link2,
  Minus,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  NewVariantInput,
  ScanMode,
  SeriesName,
  StockVariant,
} from '../../types/inventory';
import {
  SAMSUNG_COLOR_PRESETS,
  canonicalizeColorName,
  normalizeTurkish,
  resolveColorHex,
} from '../../utils/colors';
import {
  CATALOG_SERIES,
  SAMSUNG_MODEL_CATALOG,
  getCatalogModelRank,
} from '../../data/samsungCatalog';
import { inferSeriesFromModel } from '../../utils/noteParser';
import { sanitizeNonNegativeInt } from '../../utils/validation';

export interface BindBarcodeSheetProps {
  barcode: string;
  initialTab?: 'existing' | 'new';
  preselectedVariant?: StockVariant | null;
  variants: StockVariant[];
  mode: ScanMode;
  onBindExisting: (variant: StockVariant) => Promise<void>;
  onCreateNew: (input: NewVariantInput) => Promise<void>;
  onClose: () => void;
}

const STORAGE_OPTIONS = ['128 GB', '256 GB', '512 GB', '1 TB'] as const;

function parseStorageToGb(storage: string): number {
  const match = storage.match(/(\d+)\s*(tb|gb)/i);
  if (!match) {
    return 999999;
  }
  const value = Number.parseInt(match[1], 10);
  return match[2].toUpperCase() === 'TB' ? value * 1024 : value;
}

export function BindBarcodeSheet({
  barcode,
  initialTab = 'existing',
  preselectedVariant = null,
  variants,
  mode,
  onBindExisting,
  onCreateNew,
  onClose,
}: BindBarcodeSheetProps) {
  const [activeTab, setActiveTab] = useState<'existing' | 'new'>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedModels, setExpandedModels] = useState<Record<string, boolean>>({});
  const [bindingId, setBindingId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  // Yeni ürün formu durumları
  const [series, setSeries] = useState<SeriesName>('S Serisi');
  const [model, setModel] = useState('');
  const [storage, setStorage] = useState<string>('256 GB');
  const [colorName, setColorName] = useState('Siyah');
  const [customHexOverride, setCustomHexOverride] = useState<string | null>(null);
  const [initialStock, setInitialStock] = useState(1);

  useEffect(() => {
    setActiveTab(initialTab);
    setErrorText(null);
    setBindingId(null);
    setIsCreating(false);
  }, [barcode, initialTab]);

  const filteredVariants = useMemo(() => {
    const tokens = normalizeTurkish(searchQuery).split(' ').filter(Boolean);
    const list = variants.filter((variant) => {
      if (tokens.length === 0) {
        return true;
      }
      const haystack = normalizeTurkish(
        `${variant.series} ${variant.model} ${variant.storage} ${variant.colorName} ${variant.skuCode ?? ''}`
      );
      return tokens.every((token) => haystack.includes(token));
    });

    if (!preselectedVariant) {
      return list;
    }

    const preId = preselectedVariant.id;
    return [...list].sort((a, b) => {
      if (a.id === preId) return -1;
      if (b.id === preId) return 1;
      return 0;
    });
  }, [variants, searchQuery, preselectedVariant]);

  const groupedAccordions = useMemo(() => {
    const map = new Map<
      string,
      {
        model: string;
        series: SeriesName;
        items: StockVariant[];
      }
    >();

    for (const v of filteredVariants) {
      const existing = map.get(v.model);
      if (existing) {
        existing.items.push(v);
      } else {
        map.set(v.model, { model: v.model, series: v.series, items: [v] });
      }
    }

    return Array.from(map.values())
      .map((group) => {
        // Öncelik: Aynı renk bir arada, renk içinde düşük GB -> yüksek GB
        const sortedItems = [...group.items].sort((a, b) => {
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

        // Renk gruplarını oluştur
        const colorGroups: Array<{
          colorName: string;
          colorHex: string;
          variants: StockVariant[];
        }> = [];
        for (const item of sortedItems) {
          const last = colorGroups[colorGroups.length - 1];
          if (
            last &&
            last.colorName.toLocaleLowerCase('tr-TR') ===
              item.colorName.toLocaleLowerCase('tr-TR')
          ) {
            last.variants.push(item);
          } else {
            colorGroups.push({
              colorName: item.colorName,
              colorHex: item.colorHex,
              variants: [item],
            });
          }
        }

        const totalUnits = sortedItems.reduce((sum, item) => sum + item.quantity, 0);
        const containsPreselected = Boolean(
          preselectedVariant && sortedItems.some((item) => item.id === preselectedVariant.id)
        );

        return {
          model: group.model,
          series: group.series,
          totalVariants: sortedItems.length,
          totalUnits,
          colorGroups,
          containsPreselected,
        };
      })
      .sort((a, b) => {
        if (a.containsPreselected && !b.containsPreselected) return -1;
        if (!a.containsPreselected && b.containsPreselected) return 1;
        const rankA = getCatalogModelRank(a.model);
        const rankB = getCatalogModelRank(b.model);
        if (rankA !== rankB) {
          return rankA - rankB;
        }
        return a.model.localeCompare(b.model, 'tr');
      });
  }, [filteredVariants, preselectedVariant]);

  const toggleModelAccordion = (modelName: string) => {
    setExpandedModels((prev) => ({
      ...prev,
      [modelName]: !prev[modelName],
    }));
  };

  const effectiveColorHex = customHexOverride ?? resolveColorHex(colorName);

  const modeHint =
    mode === 'sale'
      ? 'Bağladıktan sonra satış (-1) onayına devam edebilirsiniz.'
      : mode === 'restock'
        ? 'Bağladıktan sonra hızlıca stok girişi yapabilirsiniz.'
        : 'Ürüne bağladıktan sonra stok bilgisini görebilirsiniz.';

  const handleBindClick = async (variant: StockVariant) => {
    if (bindingId || isCreating) {
      return;
    }
    setErrorText(null);
    setBindingId(variant.id);
    try {
      await onBindExisting(variant);
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Barkod mevcut ürüne bağlanamadı.'
      );
    } finally {
      setBindingId(null);
    }
  };

  const handleSelectPresetColor = (presetName: string, presetHex: string) => {
    setColorName(presetName);
    setCustomHexOverride(presetHex);
  };

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isCreating || bindingId) {
      return;
    }

    const trimmedModel = model.trim();
    const trimmedColor = colorName.trim();

    if (!trimmedModel) {
      setErrorText('Lütfen cihaz modelini seçin veya yazın.');
      return;
    }
    if (!trimmedColor) {
      setErrorText('Lütfen renk seçin veya yazın.');
      return;
    }

    setErrorText(null);
    setIsCreating(true);
    try {
      const canonicalColor = canonicalizeColorName(trimmedColor);
      const resolvedHex = customHexOverride ?? resolveColorHex(canonicalColor);
      await onCreateNew({
        series,
        model: trimmedModel,
        storage,
        colorName: canonicalColor,
        colorHex: resolvedHex,
        quantity: sanitizeNonNegativeInt(initialStock, 0),
        barcodes: [barcode],
      });
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Yeni ürün oluşturulurken bir hata oluştu.'
      );
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Barkod bağlama"
      onClick={onClose}
    >
      <div
        className="flex w-full max-w-lg max-h-[92dvh] flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#131A2A] text-slate-900 dark:text-slate-50 shadow-2xl border border-slate-200 dark:border-slate-800 animate-sheet-up pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Başlık ve Barkod Rozeti */}
        <div className="shrink-0 border-b border-slate-100 px-5 pt-3 pb-3.5 dark:border-slate-800">
          <div className="mx-auto mb-2.5 h-1.5 w-11 rounded-full bg-slate-300 dark:bg-slate-700 sm:hidden" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                  Tanımsız Barkod
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-bold text-slate-800 dark:bg-slate-800 dark:text-slate-200 tabular-nums">
                  <Barcode className="h-3.5 w-3.5 text-[#1428A0] dark:text-blue-400" />
                  {barcode}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                {modeHint}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Barkod bağlama penceresini kapat"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 active:scale-95"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Sekme Seçici */}
          <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1 dark:bg-[#1B2438]">
            <button
              type="button"
              onClick={() => {
                setActiveTab('existing');
                setErrorText(null);
              }}
              className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold transition ${
                activeTab === 'existing'
                  ? 'bg-white text-[#1428A0] shadow-sm dark:bg-[#131A2A] dark:text-blue-400'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Link2 className="h-3.5 w-3.5" />
              Mevcut Ürüne Bağla
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('new');
                setErrorText(null);
              }}
              className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold transition ${
                activeTab === 'new'
                  ? 'bg-white text-[#1428A0] shadow-sm dark:bg-[#131A2A] dark:text-blue-400'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Yeni Ürün Oluştur
            </button>
          </div>
        </div>

        {/* İçerik Alanı */}
        <div className="flex-1 overflow-y-auto p-5">
          {errorText && (
            <div className="mb-3.5 flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorText}</span>
            </div>
          )}

          {activeTab === 'existing' ? (
            <div className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Model, GB veya renk ara (ör. S26 Ultra siyah)"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1428A0] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1428A0]/20 dark:border-slate-700 dark:bg-[#1B2438] dark:text-white dark:placeholder:text-slate-500"
                />
              </div>

              {groupedAccordions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center dark:border-slate-700">
                  <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                    Eşleşen mevcut ürün bulunamadı.
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Aramayı temizleyebilir veya yeni ürün oluşturabilirsiniz.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('new')}
                    className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#1428A0] px-4 text-xs font-bold text-white transition hover:bg-[#0F1F80]"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Yeni Ürün Oluştur
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {groupedAccordions.map((group) => {
                    const isSearching = searchQuery.trim().length > 0;
                    const isExpanded =
                      isSearching ||
                      Boolean(expandedModels[group.model]) ||
                      (group.containsPreselected && expandedModels[group.model] !== false);

                    return (
                      <div
                        key={group.model}
                        className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-[#1B2438]"
                      >
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => toggleModelAccordion(group.model)}
                          className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition hover:bg-slate-100/80 dark:hover:bg-slate-800/70"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-sm font-extrabold text-slate-900 dark:text-white">
                                {group.model}
                              </span>
                              <span className="rounded-md bg-[#E8ECFA] px-1.5 py-0.5 text-[10px] font-bold text-[#1428A0] dark:bg-blue-500/20 dark:text-blue-300">
                                {group.series}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                              {group.colorGroups.length} renk • {group.totalVariants} seçenek •{' '}
                              {group.totalUnits} adet
                            </p>
                          </div>

                          <ChevronDown
                            className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 dark:text-slate-400 ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        </button>

                        {isExpanded && (
                          <div className="space-y-2 border-t border-slate-200/80 bg-white/80 p-2.5 dark:border-slate-700/80 dark:bg-[#131A2A]/70">
                            {group.colorGroups.map((colorGroup) => (
                              <div
                                key={`${group.model}-${colorGroup.colorName}`}
                                className="overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50/70 dark:border-slate-800 dark:bg-[#1B2438]/70"
                              >
                                <div className="flex items-center gap-2 border-b border-slate-200/70 bg-slate-100/70 px-3 py-1.5 dark:border-slate-700/70 dark:bg-slate-800/50">
                                  <span
                                    className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15 dark:border-white/25"
                                    style={{ backgroundColor: colorGroup.colorHex }}
                                  />
                                  <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                                    {colorGroup.colorName}
                                  </span>
                                </div>

                                <div className="divide-y divide-slate-200/60 dark:divide-slate-800">
                                  {colorGroup.variants.map((variant) => {
                                    const isPreselected =
                                      preselectedVariant?.id === variant.id;
                                    const isRowBusy = bindingId === variant.id;

                                    return (
                                      <div
                                        key={variant.id}
                                        className={`flex items-center justify-between gap-2 px-3 py-2 ${
                                          isPreselected
                                            ? 'bg-[#1428A0]/5 dark:bg-blue-500/10'
                                            : ''
                                        }`}
                                      >
                                        <div className="flex min-w-0 items-center gap-2">
                                          <span className="rounded-md bg-white px-2 py-0.5 text-xs font-extrabold text-slate-800 shadow-2xs ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700">
                                            {variant.storage}
                                          </span>
                                          <span
                                            className={`text-xs font-bold tabular-nums ${
                                              variant.quantity === 0
                                                ? 'text-rose-600 dark:text-rose-400'
                                                : variant.quantity <= variant.minStock
                                                  ? 'text-amber-700 dark:text-amber-300'
                                                  : 'text-slate-600 dark:text-slate-300'
                                            }`}
                                          >
                                            {variant.quantity} adet
                                          </span>
                                        </div>

                                        <button
                                          type="button"
                                          disabled={bindingId !== null || isCreating}
                                          onClick={() => void handleBindClick(variant)}
                                          aria-label={`${variant.model} ${variant.colorName} ${variant.storage} barkod bağla`}
                                          className="min-h-[36px] shrink-0 rounded-xl bg-[#1428A0] px-3.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#0F1F80] disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 active:scale-95"
                                        >
                                          {isRowBusy ? 'Bağlanıyor...' : 'Bağla'}
                                        </button>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleCreateSubmit} className="space-y-4">
              {/* Seri Seçimi */}
              <div>
                <p className="mb-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                  Seri
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {CATALOG_SERIES.map((item) => {
                    const active = series === item;
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setSeries(item)}
                        className={`min-h-[36px] rounded-full px-3 text-xs font-bold transition active:scale-95 ${
                          active
                            ? 'bg-[#1428A0] text-white shadow-sm dark:bg-blue-600'
                            : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B2438] dark:text-slate-200'
                        }`}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Model Önerileri + Serbest Giriş */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="new-variant-model"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300"
                  >
                    Model
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {(SAMSUNG_MODEL_CATALOG[series] ?? []).length} hazır model
                    </span>
                    {model && (
                      <button
                        type="button"
                        onClick={() => setModel('')}
                        className="text-[11px] font-bold text-[#1428A0] dark:text-blue-400"
                      >
                        Temizle / Ara
                      </button>
                    )}
                  </div>
                </div>
                {(SAMSUNG_MODEL_CATALOG[series] ?? []).length > 0 && (
                  <div className="mb-2 flex max-h-32 flex-wrap gap-1.5 overflow-y-auto pr-1">
                    {(() => {
                      const list = SAMSUNG_MODEL_CATALOG[series] ?? [];
                      const q = normalizeTurkish(model);
                      const filtered =
                        !q || list.some((m) => normalizeTurkish(m) === q)
                          ? list
                          : list.filter((m) => normalizeTurkish(m).includes(q));
                      const display = filtered.length > 0 ? filtered : list;

                      return display.map((suggestion) => {
                        const active =
                          normalizeTurkish(model) === normalizeTurkish(suggestion);
                        return (
                          <button
                            key={suggestion}
                            type="button"
                            onClick={() => setModel(suggestion)}
                            className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition active:scale-95 ${
                              active
                                ? 'bg-[#1428A0] text-white dark:bg-blue-600'
                                : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B2438] dark:text-slate-200'
                            }`}
                          >
                            {suggestion}
                          </button>
                        );
                      });
                    })()}
                  </div>
                )}
                <div className="rounded-xl bg-gradient-to-r from-[#2563EB] via-[#8B5CF6] to-[#EC4899] p-[2px] shadow-sm shadow-indigo-500/20">
                  <div className="relative flex items-center rounded-[10px] bg-white dark:bg-[#131A2A]">
                    <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#2563EB] dark:text-blue-400" />
                    <input
                      id="new-variant-model"
                      type="text"
                      value={model}
                      onChange={(e) => {
                        const val = e.target.value;
                        setModel(val);
                        if (val.trim()) {
                          setSeries(inferSeriesFromModel(val));
                        }
                      }}
                      placeholder="Model ara veya yazın (ör. Galaxy S26 Ultra)"
                      className="w-full rounded-[10px] bg-transparent pl-9 pr-3.5 py-2.5 text-sm font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500"
                    />
                  </div>
                </div>
              </div>

              {/* Depolama Seçimi */}
              <div>
                <p className="mb-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                  Depolama
                </p>
                <div className="grid grid-cols-4 gap-1.5">
                  {STORAGE_OPTIONS.map((opt) => {
                    const active = storage === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setStorage(opt)}
                        className={`min-h-[40px] rounded-xl text-xs font-extrabold transition active:scale-95 ${
                          active
                            ? 'bg-[#1428A0] text-white shadow-sm dark:bg-blue-600'
                            : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B2438] dark:text-slate-200'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Renk Seçimi */}
              <div>
                <label
                  htmlFor="new-variant-color"
                  className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300"
                >
                  Renk
                </label>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {SAMSUNG_COLOR_PRESETS.map((preset) => {
                    const active =
                      normalizeTurkish(colorName) === normalizeTurkish(preset.name);
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => handleSelectPresetColor(preset.name, preset.hex)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition active:scale-95 ${
                          active
                            ? 'bg-slate-900 text-white ring-2 ring-[#1428A0]/30 dark:bg-white dark:text-slate-950'
                            : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B2438] dark:text-slate-200'
                        }`}
                      >
                        <span
                          className="h-3 w-3 rounded-full border border-black/15 dark:border-white/25"
                          style={{ backgroundColor: preset.hex }}
                        />
                        {preset.name}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className="h-10 w-10 shrink-0 rounded-xl border border-slate-300 dark:border-slate-600"
                    style={{ backgroundColor: effectiveColorHex }}
                    aria-hidden="true"
                  />
                  <input
                    id="new-variant-color"
                    type="text"
                    value={colorName}
                    onChange={(e) => {
                      setColorName(e.target.value);
                      setCustomHexOverride(null);
                    }}
                    placeholder="Özel renk adı (ör. Titanyum Mavi)"
                    className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1428A0] focus:outline-none focus:ring-2 focus:ring-[#1428A0]/20 dark:border-slate-700 dark:bg-[#1B2438] dark:text-white dark:placeholder:text-slate-500"
                  />
                </div>
              </div>

              {/* Başlangıç Stoğu */}
              <div>
                <p className="mb-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                  Başlangıç Stoğu
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setInitialStock((prev) => Math.max(0, prev - 1))}
                    aria-label="Başlangıç stoğunu azalt"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B2438] dark:text-slate-200 active:scale-95"
                  >
                    <Minus className="h-4 w-4" />
                  </button>

                  <input
                    type="number"
                    min={0}
                    max={999}
                    inputMode="numeric"
                    value={initialStock}
                    onChange={(e) => {
                      const clean = sanitizeNonNegativeInt(e.target.value, 0);
                      setInitialStock(Math.min(999, clean));
                    }}
                    aria-label="Başlangıç stok adedi"
                    className="h-11 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-center text-base font-extrabold tabular-nums text-slate-900 focus:border-[#1428A0] focus:outline-none focus:ring-2 focus:ring-[#1428A0]/20 dark:border-slate-700 dark:bg-[#1B2438] dark:text-white"
                  />

                  <button
                    type="button"
                    onClick={() => setInitialStock((prev) => Math.min(999, prev + 1))}
                    aria-label="Başlangıç stoğunu artır"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B2438] dark:text-slate-200 active:scale-95"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isCreating}
                className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#1428A0] px-5 text-sm font-bold text-white shadow-lg shadow-[#1428A0]/25 transition hover:bg-[#0F1F80] disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500 active:scale-[0.98]"
              >
                <Sparkles className="h-4 w-4" />
                {isCreating ? 'Oluşturuluyor...' : 'Oluştur ve Barkodu Bağla'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
