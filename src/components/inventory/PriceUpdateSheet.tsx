import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, ExternalLink, Search, Tag, X } from 'lucide-react';
import {
  canonicalizeModelName,
  getCatalogModelRank,
  getModelDedupeKey,
} from '../../data/samsungCatalog';
import { useInventory, type PriceBatchUpdateInput } from '../../store/InventoryContext';
import type { StockVariant } from '../../types/inventory';
import { normalizeTurkish } from '../../utils/colors';
import {
  buildTeknosaSearchUrl,
  formatPriceFreshness,
  formatTryPrice,
  parseTryPriceInput,
  sanitizeTeknosaUrl,
} from '../../utils/priceUtils';

export interface PriceUpdateSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ModelColorPriceGroup {
  colorName: string;
  colorHex: string;
  variants: StockVariant[];
}

interface ModelPriceSection {
  dedupeKey: string;
  model: string;
  variantCount: number;
  pricedCount: number;
  colorGroups: ModelColorPriceGroup[];
}

function parseStorageToGb(storage: string): number {
  const match = storage.match(/(\d+)\s*(tb|gb)/i);
  if (!match) {
    return 999999;
  }
  const value = Number.parseInt(match[1], 10);
  return match[2].toUpperCase() === 'TB' ? value * 1024 : value;
}

export function PriceUpdateSheet({ isOpen, onClose }: PriceUpdateSheetProps) {
  const { variants, batchUpdatePrices } = useInventory();
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedModels, setExpandedModels] = useState<Record<string, boolean>>({});
  const [draftInputs, setDraftInputs] = useState<Record<string, string>>({});
  const [dirtyIds, setDirtyIds] = useState<Record<string, boolean>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const initial: Record<string, string> = {};
    for (const v of variants) {
      initial[v.id] =
        v.teknosaPrice !== undefined
          ? new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 }).format(v.teknosaPrice)
          : '';
    }
    setDraftInputs(initial);
    setDirtyIds({});
    setExpandedModels({});
    setSearchQuery('');
    setFeedback(null);
    setIsSaving(false);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSaving, onClose]);

  const filteredSections = useMemo<ModelPriceSection[]>(() => {
    const tokens = normalizeTurkish(searchQuery).split(' ').filter(Boolean);
    const matching = variants.filter((v) => {
      if (tokens.length === 0) {
        return true;
      }
      const haystack = normalizeTurkish(`${v.model} ${v.storage} ${v.colorName}`);
      return tokens.every((t) => haystack.includes(t));
    });

    const byModel = new Map<
      string,
      { dedupeKey: string; model: string; items: StockVariant[] }
    >();
    for (const v of matching) {
      const dedupeKey = getModelDedupeKey(v.model);
      const canonicalModel = canonicalizeModelName(v.model) || v.model;
      const existing = byModel.get(dedupeKey);
      if (existing) {
        existing.items.push(v);
      } else {
        byModel.set(dedupeKey, { dedupeKey, model: canonicalModel, items: [v] });
      }
    }

    return Array.from(byModel.values())
      .map((entry) => {
        const sorted = [...entry.items].sort((a, b) => {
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

        const colorGroups: ModelColorPriceGroup[] = [];
        for (const item of sorted) {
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

        const pricedCount = entry.items.filter(
          (v) => typeof v.teknosaPrice === 'number' && v.teknosaPrice > 0
        ).length;

        return {
          dedupeKey: entry.dedupeKey,
          model: entry.model,
          variantCount: entry.items.length,
          pricedCount,
          colorGroups,
        };
      })
      .sort((a, b) => {
        const rankDiff = getCatalogModelRank(a.model) - getCatalogModelRank(b.model);
        if (rankDiff !== 0) {
          return rankDiff;
        }
        return a.model.localeCompare(b.model, 'tr');
      });
  }, [variants, searchQuery]);

  const pendingListUpdates = useMemo<
    Array<{ variant: StockVariant; nextPrice: number | null; invalid: boolean }>
  >(() => {
    const list: Array<{
      variant: StockVariant;
      nextPrice: number | null;
      invalid: boolean;
    }> = [];

    for (const v of variants) {
      if (!dirtyIds[v.id]) {
        continue;
      }
      const raw = (draftInputs[v.id] ?? '').trim();
      if (!raw) {
        if (v.teknosaPrice !== undefined) {
          list.push({ variant: v, nextPrice: null, invalid: false });
        }
        continue;
      }
      const parsed = parseTryPriceInput(raw);
      if (parsed === null) {
        list.push({ variant: v, nextPrice: null, invalid: true });
        continue;
      }
      if (parsed !== v.teknosaPrice) {
        list.push({ variant: v, nextPrice: parsed, invalid: false });
      }
    }

    return list;
  }, [variants, dirtyIds, draftInputs]);

  const validListUpdates = useMemo(
    () => pendingListUpdates.filter((u) => !u.invalid),
    [pendingListUpdates]
  );
  const invalidListCount = pendingListUpdates.filter((u) => u.invalid).length;

  if (!isOpen) {
    return null;
  }

  const handleSaveList = async () => {
    if (isSaving || validListUpdates.length === 0 || invalidListCount > 0) {
      return;
    }
    setIsSaving(true);
    setFeedback(null);
    try {
      const payload: PriceBatchUpdateInput[] = validListUpdates.map((item) => ({
        variantId: item.variant.id,
        teknosaPrice: item.nextPrice,
      }));
      const res = await batchUpdatePrices(payload);
      setDirtyIds({});
      setFeedback({
        ok: !res.cloudError,
        message: res.cloudError
          ? `${res.updatedCount} varyant yerelde güncellendi, ancak bulut uyarısı: ${res.cloudError}`
          : `${res.updatedCount} varyantın Teknosa fiyatı güncellendi.`,
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Teknosa fiyat takibi"
      onClick={() => {
        if (!isSaving) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 shadow-2xl animate-sheet-up overflow-hidden"
      >
        {/* Üst Başlık */}
        <div className="px-5 pt-3 pb-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3 sm:hidden" />

          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-2xl bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                <Tag className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-50 truncate">
                  Teknosa Fiyat Takibi
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Model, renk ve GB bazlı güncel Teknosa fiyatları
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              aria-label="Kapat"
              className="min-w-[40px] min-h-[40px] rounded-full bg-slate-100 dark:bg-[#1B2438] text-slate-500 dark:text-slate-300 flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* İçerik Alanı (Kapalı Akordeon Fiyat Listesi) */}
        <div className="flex-1 overflow-y-auto px-5 py-3.5 space-y-3">
          {feedback && (
            <div
              role="status"
              className={`rounded-2xl px-3.5 py-2.5 text-xs font-bold flex items-start gap-2 ${
                feedback.ok
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                  : 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-500/30'
              }`}
            >
              {feedback.ok ? (
                <Check className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Model, renk veya GB ara..."
              aria-label="Fiyat listesinde ara"
              className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1428A0]/40"
            />
          </div>

          <div className="space-y-2">
            {filteredSections.map((section) => {
              const isExpanded =
                searchQuery.trim().length > 0 || Boolean(expandedModels[section.dedupeKey]);

              return (
                <div
                  key={section.dedupeKey}
                  className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#1B2438]/55 overflow-hidden"
                >
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() =>
                      setExpandedModels((prev) => ({
                        ...prev,
                        [section.dedupeKey]: !prev[section.dedupeKey],
                      }))
                    }
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left bg-slate-100/70 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
                  >
                    <span className="text-xs font-extrabold text-slate-900 dark:text-slate-50 truncate">
                      {section.model}
                    </span>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                        {section.variantCount} seçenek
                      </span>
                      {section.pricedCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold tabular-nums">
                          {section.pricedCount} fiyatlı
                        </span>
                      )}
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="border-t border-slate-200/70 dark:border-slate-800 divide-y divide-slate-200/70 dark:divide-slate-800">
                      {section.colorGroups.map((colorGroup) => (
                        <div
                          key={`${section.dedupeKey}-${colorGroup.colorName}`}
                          className="p-2.5 space-y-2"
                        >
                          <div className="flex items-center gap-1.5">
                            <span
                              className="w-3.5 h-3.5 rounded-full shrink-0 ring-1 ring-black/15 dark:ring-white/25"
                              style={{ backgroundColor: colorGroup.colorHex }}
                            />
                            <span className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100">
                              {colorGroup.colorName}
                            </span>
                          </div>

                          <div className="space-y-2">
                            {colorGroup.variants.map((v) => {
                              const value = draftInputs[v.id] ?? '';
                              const isDirty = Boolean(dirtyIds[v.id]);
                              const parsed = value.trim() ? parseTryPriceInput(value) : null;
                              const isInvalid =
                                isDirty && value.trim().length > 0 && parsed === null;
                              const targetUrl =
                                sanitizeTeknosaUrl(v.teknosaUrl) ??
                                buildTeknosaSearchUrl(v.model, v.storage, v.colorName);
                              const freshness =
                                v.teknosaPrice !== undefined && v.teknosaPrice > 0
                                  ? formatPriceFreshness(v.priceUpdatedAt)
                                  : null;

                              return (
                                <div
                                  key={v.id}
                                  className="rounded-xl bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-700/80 p-2.5 space-y-1.5"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#1B2438] text-[10px] font-extrabold text-slate-800 dark:text-slate-100 tabular-nums">
                                        {v.storage}
                                      </span>
                                      <span
                                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                                          v.quantity === 0
                                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                                            : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                                        }`}
                                      >
                                        {v.quantity === 0 ? 'Tükendi' : `${v.quantity} adet`}
                                      </span>
                                      {freshness && (
                                        <span
                                          className={`text-[10px] font-semibold ${
                                            freshness.isStale
                                              ? 'text-amber-700 dark:text-amber-300'
                                              : 'text-slate-500 dark:text-slate-400'
                                          }`}
                                        >
                                          • {freshness.label}
                                        </span>
                                      )}
                                    </div>

                                    <a
                                      href={targetUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      aria-label={`${v.model} ${v.storage} ${v.colorName} Teknosa`}
                                      className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-200/80 dark:border-orange-500/30 text-[10px] font-extrabold active:scale-95 transition-transform"
                                    >
                                      <span>Teknosa</span>
                                      <ExternalLink className="w-2.5 h-2.5" />
                                    </a>
                                  </div>

                                  <div className="flex items-center gap-2">
                                    <div className="relative flex-1">
                                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-extrabold text-slate-400">
                                        ₺
                                      </span>
                                      <input
                                        type="text"
                                        inputMode="numeric"
                                        aria-label={`${v.model} ${v.storage} ${v.colorName} Teknosa fiyatı`}
                                        value={value}
                                        onChange={(e) => {
                                          const nextVal = e.target.value;
                                          setDraftInputs((prev) => ({
                                            ...prev,
                                            [v.id]: nextVal,
                                          }));
                                          setDirtyIds((prev) => ({ ...prev, [v.id]: true }));
                                          setFeedback(null);
                                        }}
                                        placeholder="Örn: 89.999"
                                        className={`w-full min-h-[38px] pl-7 pr-3 rounded-xl bg-slate-50 dark:bg-[#1B2438] border text-sm font-extrabold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${
                                          isInvalid
                                            ? 'border-rose-400 focus:ring-rose-500/40'
                                            : 'border-slate-200 dark:border-slate-700 focus:ring-[#1428A0]/40'
                                        }`}
                                      />
                                    </div>
                                    {v.teknosaPrice !== undefined &&
                                      v.teknosaPrice > 0 &&
                                      !isDirty && (
                                        <span className="px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold tabular-nums shrink-0">
                                          {formatTryPrice(v.teknosaPrice)}
                                        </span>
                                      )}
                                  </div>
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
        </div>

        {/* Alt Sabit Buton Çubuğu */}
        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-white/95 dark:bg-[#131A2A]/95 shrink-0 pb-safe">
          <button
            type="button"
            disabled={isSaving || validListUpdates.length === 0 || invalidListCount > 0}
            onClick={() => void handleSaveList()}
            className="w-full min-h-[46px] rounded-2xl bg-[#1428A0] dark:bg-[#2962FF] text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm disabled:opacity-45 active:scale-[0.99] transition-transform"
          >
            <Check className="w-4 h-4" />
            <span>
              {isSaving
                ? 'Kaydediliyor...'
                : invalidListCount > 0
                  ? 'Geçersiz fiyat formatı var'
                  : `Değişiklikleri Kaydet (${validListUpdates.length})`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
