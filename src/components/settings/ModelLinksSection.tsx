import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ExternalLink,
  Link2,
  Search,
} from 'lucide-react';
import {
  canonicalizeModelName,
  getCatalogModelRank,
  getModelDedupeKey,
} from '../../data/samsungCatalog';
import { useInventory } from '../../store/InventoryContext';
import type { SeriesName, StockVariant } from '../../types/inventory';
import { normalizeTurkish } from '../../utils/colors';
import {
  buildTeknosaSearchUrl,
  formatPriceFreshness,
  formatTryPrice,
  parseTryPriceInput,
  sanitizeTeknosaUrl,
} from '../../utils/priceUtils';

export interface ModelLinksSectionProps {
  focusRequested?: boolean;
  onClearFocus?: () => void;
}

interface ColorLinkGroup {
  colorName: string;
  colorHex: string;
  totalUnits: number;
  variants: StockVariant[];
}

interface ModelLinkGroup {
  dedupeKey: string;
  model: string;
  series: SeriesName;
  variants: StockVariant[];
  colorGroups: ColorLinkGroup[];
  linkedVariantsCount: number;
}

interface VariantFeedback {
  ok: boolean;
  message: string;
}

function parseStorageToGb(storage: string): number {
  const match = storage.match(/(\d+)\s*(tb|gb)/i);
  if (!match) {
    return 999999;
  }
  const value = Number.parseInt(match[1], 10);
  return match[2].toUpperCase() === 'TB' ? value * 1024 : value;
}

function formatPriceInputValue(price?: number): string {
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
    return '';
  }
  return new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 }).format(price);
}

export function ModelLinksSection({
  focusRequested = false,
  onClearFocus,
}: ModelLinksSectionProps) {
  const { variants, batchUpdatePrices } = useInventory();
  const sectionRef = useRef<HTMLElement | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedModels, setExpandedModels] = useState<Record<string, boolean>>({});
  const [urlDrafts, setUrlDrafts] = useState<Record<string, string>>({});
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedbackById, setFeedbackById] = useState<Record<string, VariantFeedback>>({});
  const [highlighted, setHighlighted] = useState(false);

  const modelGroups = useMemo<ModelLinkGroup[]>(() => {
    const byModel = new Map<
      string,
      { dedupeKey: string; model: string; series: SeriesName; variants: StockVariant[] }
    >();

    for (const v of variants) {
      const dedupeKey = getModelDedupeKey(v.model);
      const canonicalModel = canonicalizeModelName(v.model) || v.model;
      const existing = byModel.get(dedupeKey);
      if (existing) {
        existing.variants.push(v);
      } else {
        byModel.set(dedupeKey, {
          dedupeKey,
          model: canonicalModel,
          series: v.series,
          variants: [v],
        });
      }
    }

    return Array.from(byModel.values())
      .map((entry) => {
        const sorted = [...entry.variants].sort((a, b) => {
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

        const colorGroups: ColorLinkGroup[] = [];
        for (const item of sorted) {
          const last = colorGroups[colorGroups.length - 1];
          if (
            last &&
            last.colorName.toLocaleLowerCase('tr-TR') ===
              item.colorName.toLocaleLowerCase('tr-TR')
          ) {
            last.variants.push(item);
            last.totalUnits += item.quantity;
          } else {
            colorGroups.push({
              colorName: item.colorName,
              colorHex: item.colorHex,
              totalUnits: item.quantity,
              variants: [item],
            });
          }
        }

        const linkedVariantsCount = entry.variants.filter((v) =>
          Boolean(sanitizeTeknosaUrl(v.teknosaUrl))
        ).length;

        return {
          dedupeKey: entry.dedupeKey,
          model: entry.model,
          series: entry.series,
          variants: entry.variants,
          colorGroups,
          linkedVariantsCount,
        };
      })
      .sort((a, b) => {
        const rankDiff = getCatalogModelRank(a.model) - getCatalogModelRank(b.model);
        if (rankDiff !== 0) {
          return rankDiff;
        }
        return a.model.localeCompare(b.model, 'tr');
      });
  }, [variants]);

  useEffect(() => {
    if (!focusRequested) {
      return;
    }
    setIsOpen(true);
    sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setHighlighted(true);
    if (modelGroups.length > 0) {
      setExpandedModels((prev) => ({ ...prev, [modelGroups[0].dedupeKey]: true }));
    }
    onClearFocus?.();
    const timer = window.setTimeout(() => setHighlighted(false), 1800);
    return () => window.clearTimeout(timer);
  }, [focusRequested, modelGroups, onClearFocus]);

  const filteredModels = useMemo(() => {
    const q = normalizeTurkish(searchQuery);
    if (!q) {
      return modelGroups;
    }
    return modelGroups.filter((m) =>
      normalizeTurkish(`${m.model} ${m.series}`).includes(q)
    );
  }, [modelGroups, searchQuery]);

  const setFeedback = (id: string, feedback: VariantFeedback | null) => {
    setFeedbackById((prev) => {
      if (!feedback) {
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return { ...prev, [id]: feedback };
    });
  };

  const handleSaveVariant = async (variant: StockVariant) => {
    const rawUrl = variant.id in urlDrafts ? urlDrafts[variant.id] : (variant.teknosaUrl ?? '');
    const trimmedUrl = rawUrl.trim();
    let nextUrl: string | null = null;
    if (trimmedUrl) {
      const parsedUrl = sanitizeTeknosaUrl(trimmedUrl);
      if (!parsedUrl) {
        setFeedback(variant.id, {
          ok: false,
          message: 'Yalnızca https://www.teknosa.com/... ürün adresleri kaydedilebilir.',
        });
        return;
      }
      nextUrl = parsedUrl;
    }

    const priceEdited = variant.id in priceDrafts;
    const rawPrice = priceEdited
      ? priceDrafts[variant.id]
      : formatPriceInputValue(variant.teknosaPrice);
    const trimmedPrice = rawPrice.trim();

    let nextPricePatch: number | null | undefined;
    if (priceEdited) {
      if (!trimmedPrice) {
        nextPricePatch = variant.teknosaPrice !== undefined ? null : undefined;
      } else {
        const parsedPrice = parseTryPriceInput(trimmedPrice);
        if (parsedPrice === null) {
          setFeedback(variant.id, {
            ok: false,
            message: 'Geçerli bir TL fiyatı girin (ör. 89.999) veya temizlemek için boş bırakın.',
          });
          return;
        }
        if (parsedPrice !== variant.teknosaPrice) {
          nextPricePatch = parsedPrice;
        }
      }
    }

    setSavingId(variant.id);
    setFeedback(variant.id, null);
    try {
      const res = await batchUpdatePrices([
        {
          variantId: variant.id,
          teknosaUrl: nextUrl,
          ...(nextPricePatch !== undefined ? { teknosaPrice: nextPricePatch } : {}),
        },
      ]);
      if (res.cloudError) {
        setFeedback(variant.id, {
          ok: false,
          message: `Yerelde kaydedildi, bulut uyarısı: ${res.cloudError}`,
        });
        return;
      }

      setUrlDrafts((prev) => {
        const next = { ...prev };
        delete next[variant.id];
        return next;
      });
      setPriceDrafts((prev) => {
        const next = { ...prev };
        delete next[variant.id];
        return next;
      });

      const savedMsg =
        nextPricePatch !== undefined && nextPricePatch !== null
          ? `Link ve fiyat (${formatTryPrice(nextPricePatch)}) kaydedildi.`
          : nextUrl
            ? 'Teknosa linki kaydedildi.'
            : 'Teknosa linki temizlendi.';
      setFeedback(variant.id, { ok: true, message: savedMsg });
    } finally {
      setSavingId(null);
    }
  };

  return (
    <section
      ref={sectionRef}
      id="settings-model-links"
      aria-label="Model Linkleri"
      className={`rounded-3xl bg-white dark:bg-[#131A2A] border shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)] overflow-hidden transition-shadow ${
        highlighted
          ? 'border-[#1428A0] dark:border-blue-400 ring-2 ring-[#1428A0]/20'
          : 'border-slate-200/80 dark:border-slate-800'
      }`}
    >
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full p-4 flex items-center justify-between gap-2 text-left hover:bg-slate-50/80 dark:hover:bg-slate-800/35 transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-2xl bg-[#E8ECFA] dark:bg-blue-500/20 text-[#1428A0] dark:text-blue-300 flex items-center justify-center shrink-0">
            <Link2 className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-50 truncate">
              Model Linkleri
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Renk ve GB bazlı Teknosa ürün sayfası &amp; fiyat bağlama
            </p>
          </div>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div className="border-t border-slate-100 dark:border-slate-800 px-4 pb-4 pt-3 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Stoktaki model ara..."
              aria-label="Model linklerinde ara"
              className="w-full min-h-[40px] pl-9 pr-3 rounded-2xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1428A0]/40"
            />
          </div>

      {filteredModels.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-4">
          Eşleşen kayıtlı model bulunamadı.
        </p>
      ) : (
        <div className="space-y-2 max-h-[480px] overflow-y-auto pr-0.5">
          {filteredModels.map((group) => {
            const isExpanded =
              searchQuery.trim().length > 0 || Boolean(expandedModels[group.dedupeKey]);
            const fullyLinked =
              group.variants.length > 0 && group.linkedVariantsCount === group.variants.length;
            const partiallyLinked = group.linkedVariantsCount > 0 && !fullyLinked;

            return (
              <div
                key={group.dedupeKey}
                className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#1B2438]/55 overflow-hidden"
              >
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() =>
                    setExpandedModels((prev) => ({
                      ...prev,
                      [group.dedupeKey]: !prev[group.dedupeKey],
                    }))
                  }
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-100/70 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-slate-50 truncate">
                        {group.model}
                      </span>
                      <span className="px-1.5 py-0.5 rounded-md bg-white dark:bg-[#131A2A] border border-slate-200/70 dark:border-slate-700 text-[10px] font-bold text-slate-500 dark:text-slate-400 shrink-0">
                        {group.series}
                      </span>
                    </div>
                    <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                      {group.colorGroups.length} renk • {group.variants.length} varyant
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                        fullyLinked
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                          : partiallyLinked
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                            : 'bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {fullyLinked
                        ? 'Tam Bağlı'
                        : partiallyLinked
                          ? `${group.linkedVariantsCount}/${group.variants.length}`
                          : 'Link yok'}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 transition-transform ${
                        isExpanded ? 'rotate-180' : ''
                      }`}
                    />
                  </div>
                </button>

                {isExpanded && (
                  <div className="border-t border-slate-200/70 dark:border-slate-800 bg-white dark:bg-[#131A2A] p-3 space-y-2.5">
                    {group.colorGroups.map((colorGroup) => (
                      <div
                        key={`${group.dedupeKey}-${colorGroup.colorName}`}
                        className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/75 dark:bg-[#1B2438]/55 overflow-hidden"
                      >
                        <div className="px-3 py-1.5 flex items-center justify-between gap-2 bg-slate-100/80 dark:bg-slate-800/60 border-b border-slate-200/70 dark:border-slate-700/70">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-3.5 h-3.5 rounded-full shrink-0 ring-1 ring-black/15 dark:ring-white/25"
                              style={{ backgroundColor: colorGroup.colorHex }}
                            />
                            <span className="text-[11px] font-extrabold text-slate-900 dark:text-slate-100 truncate">
                              {colorGroup.colorName}
                            </span>
                          </div>
                          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                            {colorGroup.totalUnits} adet
                          </span>
                        </div>

                        <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
                          {colorGroup.variants.map((variant) => {
                            const rowUrl =
                              variant.id in urlDrafts
                                ? urlDrafts[variant.id]
                                : (variant.teknosaUrl ?? '');
                            const rowPrice =
                              variant.id in priceDrafts
                                ? priceDrafts[variant.id]
                                : formatPriceInputValue(variant.teknosaPrice);
                            const freshness =
                              variant.teknosaPrice !== undefined && variant.teknosaPrice > 0
                                ? formatPriceFreshness(variant.priceUpdatedAt)
                                : null;
                            const isBusy = savingId === variant.id;
                            const feedback = feedbackById[variant.id];
                            const openUrl =
                              sanitizeTeknosaUrl(rowUrl) ??
                              buildTeknosaSearchUrl(
                                variant.model,
                                variant.storage,
                                variant.colorName
                              );

                            return (
                              <div key={variant.id} className="p-2.5 space-y-1.5">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="px-2 py-0.5 rounded-lg bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-700 text-[11px] font-extrabold text-slate-800 dark:text-slate-100 tabular-nums">
                                      {variant.storage}
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold tabular-nums ${
                                        variant.quantity === 0
                                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                                          : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                                      }`}
                                    >
                                      {variant.quantity === 0 ? 'Tükendi' : `${variant.quantity} adet`}
                                    </span>
                                    {freshness && (
                                      <span
                                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                                          freshness.isStale
                                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                                            : 'bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                                        }`}
                                      >
                                        {freshness.label}
                                      </span>
                                    )}
                                  </div>

                                  <a
                                    href={openUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label={`${group.model} ${variant.storage} ${variant.colorName} Teknosa sayfasını aç`}
                                    className="min-h-[28px] px-2 rounded-lg bg-orange-50 dark:bg-orange-500/15 border border-orange-200/80 dark:border-orange-500/30 text-orange-700 dark:text-orange-300 text-[10px] font-extrabold inline-flex items-center gap-1 shrink-0"
                                  >
                                    <span>Teknosa</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                </div>

                                <input
                                  type="url"
                                  value={rowUrl}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setUrlDrafts((prev) => ({ ...prev, [variant.id]: val }));
                                    setFeedback(variant.id, null);
                                  }}
                                  aria-label={`${group.model} ${variant.storage} ${variant.colorName} Teknosa linki`}
                                  placeholder="https://www.teknosa.com/..."
                                  className="w-full min-h-[36px] px-2.5 rounded-xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1428A0]/40"
                                />

                                <div className="flex items-center gap-1.5">
                                  <div className="relative flex-1 min-w-0">
                                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-extrabold text-slate-400">
                                      ₺
                                    </span>
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      value={rowPrice}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setPriceDrafts((prev) => ({ ...prev, [variant.id]: val }));
                                        setFeedback(variant.id, null);
                                      }}
                                      aria-label={`${group.model} ${variant.storage} ${variant.colorName} Teknosa fiyatı`}
                                      placeholder="Fiyat (ör. 89.999)"
                                      className="w-full min-h-[36px] pl-6 pr-2.5 rounded-xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-700 text-xs font-extrabold tabular-nums text-slate-900 dark:text-white placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1428A0]/40"
                                    />
                                  </div>

                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleSaveVariant(variant)}
                                    aria-label={`${group.model} ${variant.storage} ${variant.colorName} kaydet`}
                                    className="min-h-[36px] px-3.5 rounded-xl bg-[#1428A0] dark:bg-[#2962FF] text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1 shrink-0 disabled:opacity-50 active:scale-95 transition-transform"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>{isBusy ? 'Kaydediliyor...' : 'Kaydet'}</span>
                                  </button>
                                </div>

                                {feedback && (
                                  <div
                                    className={`rounded-xl px-2.5 py-1.5 text-[11px] font-semibold flex items-start gap-1.5 ${
                                      feedback.ok
                                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                                        : 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-500/30'
                                    }`}
                                  >
                                    {feedback.ok ? (
                                      <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                    ) : (
                                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                    )}
                                    <span>{feedback.message}</span>
                                  </div>
                                )}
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
      )}
    </section>
  );
}
