import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ClipboardPaste,
  ExternalLink,
  List,
  Search,
  Tag,
  X,
} from 'lucide-react';
import {
  canonicalizeModelName,
  canonicalizeStorage,
  getCatalogModelRank,
} from '../../data/samsungCatalog';
import { useInventory, type PriceBatchUpdateInput } from '../../store/InventoryContext';
import type { StockVariant } from '../../types/inventory';
import { normalizeTurkish } from '../../utils/colors';
import {
  buildTeknosaSearchUrl,
  formatTryPrice,
  parsePriceListText,
  parseTryPriceInput,
  sanitizeTeknosaUrl,
} from '../../utils/priceUtils';

export interface PriceUpdateSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ModelStoragePriceGroup {
  key: string;
  model: string;
  storage: string;
  variants: StockVariant[];
  currentPrice: number | null;
  existingUrl?: string;
  lastUpdatedAt?: string;
}

function parseStorageToGb(storage: string): number {
  const match = storage.match(/(\d+)\s*(tb|gb)/i);
  if (!match) {
    return 999999;
  }
  const value = Number.parseInt(match[1], 10);
  return match[2].toUpperCase() === 'TB' ? value * 1024 : value;
}

function formatPriceDate(iso?: string): string {
  if (!iso) {
    return '';
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return '';
  }
  return d.toLocaleString('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function PriceUpdateSheet({ isOpen, onClose }: PriceUpdateSheetProps) {
  const { variants, batchUpdatePrices } = useInventory();
  const [activeTab, setActiveTab] = useState<'list' | 'paste'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [draftInputs, setDraftInputs] = useState<Record<string, string>>({});
  const [dirtyKeys, setDirtyKeys] = useState<Record<string, boolean>>({});
  const [pasteText, setPasteText] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const groups = useMemo<ModelStoragePriceGroup[]>(() => {
    const map = new Map<string, ModelStoragePriceGroup>();

    for (const v of variants) {
      const model = canonicalizeModelName(v.model) || v.model;
      const storage = canonicalizeStorage(v.storage) || v.storage;
      const key = `${normalizeTurkish(model)}::${normalizeTurkish(storage)}`;

      const existing = map.get(key);
      if (existing) {
        existing.variants.push(v);
        if (existing.currentPrice === null && v.teknosaPrice !== undefined) {
          existing.currentPrice = v.teknosaPrice;
        }
        if (!existing.existingUrl && v.teknosaUrl) {
          existing.existingUrl = sanitizeTeknosaUrl(v.teknosaUrl);
        }
        if (
          v.priceUpdatedAt &&
          (!existing.lastUpdatedAt || v.priceUpdatedAt > existing.lastUpdatedAt)
        ) {
          existing.lastUpdatedAt = v.priceUpdatedAt;
        }
      } else {
        map.set(key, {
          key,
          model,
          storage,
          variants: [v],
          currentPrice: v.teknosaPrice ?? null,
          existingUrl: sanitizeTeknosaUrl(v.teknosaUrl),
          lastUpdatedAt: v.priceUpdatedAt,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      const rankDiff = getCatalogModelRank(a.model) - getCatalogModelRank(b.model);
      if (rankDiff !== 0) {
        return rankDiff;
      }
      const modelDiff = a.model.localeCompare(b.model, 'tr');
      if (modelDiff !== 0) {
        return modelDiff;
      }
      return parseStorageToGb(a.storage) - parseStorageToGb(b.storage);
    });
  }, [variants]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const initial: Record<string, string> = {};
    for (const g of groups) {
      initial[g.key] =
        g.currentPrice !== null
          ? new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 }).format(g.currentPrice)
          : '';
    }
    setDraftInputs(initial);
    setDirtyKeys({});
    setSearchQuery('');
    setPasteText('');
    setFeedback(null);
    setIsSaving(false);
    setActiveTab('list');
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

  const filteredGroups = useMemo(() => {
    const q = normalizeTurkish(searchQuery);
    if (!q) {
      return groups;
    }
    return groups.filter((g) => normalizeTurkish(`${g.model} ${g.storage}`).includes(q));
  }, [groups, searchQuery]);

  const pendingListUpdates = useMemo<
    Array<{ group: ModelStoragePriceGroup; nextPrice: number | null; invalid: boolean }>
  >(() => {
    const list: Array<{
      group: ModelStoragePriceGroup;
      nextPrice: number | null;
      invalid: boolean;
    }> = [];

    for (const group of groups) {
      if (!dirtyKeys[group.key]) {
        continue;
      }
      const raw = (draftInputs[group.key] ?? '').trim();
      if (!raw) {
        if (group.currentPrice !== null) {
          list.push({ group, nextPrice: null, invalid: false });
        }
        continue;
      }
      const parsed = parseTryPriceInput(raw);
      if (parsed === null) {
        list.push({ group, nextPrice: null, invalid: true });
        continue;
      }
      if (parsed !== group.currentPrice) {
        list.push({ group, nextPrice: parsed, invalid: false });
      }
    }

    return list;
  }, [groups, dirtyKeys, draftInputs]);

  const validListUpdates = useMemo(
    () => pendingListUpdates.filter((u) => !u.invalid),
    [pendingListUpdates]
  );
  const invalidListCount = pendingListUpdates.filter((u) => u.invalid).length;

  const pasteAnalysis = useMemo(() => {
    const parsedEntries = parsePriceListText(pasteText);
    const matched: Array<{
      model: string;
      storage?: string;
      oldPrice: number | null;
      newPrice: number;
      variantCount: number;
    }> = [];
    let unmatchedCount = 0;

    for (const entry of parsedEntries) {
      const targetModelNorm = normalizeTurkish(entry.model);
      if (entry.storage) {
        const targetStorageNorm = normalizeTurkish(entry.storage);
        const match = groups.find(
          (g) =>
            normalizeTurkish(g.model) === targetModelNorm &&
            normalizeTurkish(g.storage) === targetStorageNorm
        );
        if (match) {
          matched.push({
            model: match.model,
            storage: match.storage,
            oldPrice: match.currentPrice,
            newPrice: entry.price,
            variantCount: match.variants.length,
          });
        } else {
          unmatchedCount += 1;
        }
      } else {
        const modelGroups = groups.filter((g) => normalizeTurkish(g.model) === targetModelNorm);
        if (modelGroups.length > 0) {
          const allSameOld = modelGroups.every(
            (g) => g.currentPrice === modelGroups[0].currentPrice
          );
          matched.push({
            model: modelGroups[0].model,
            oldPrice: allSameOld ? modelGroups[0].currentPrice : null,
            newPrice: entry.price,
            variantCount: modelGroups.reduce((sum, g) => sum + g.variants.length, 0),
          });
        } else {
          unmatchedCount += 1;
        }
      }
    }

    return { matched, unmatchedCount, totalParsed: parsedEntries.length };
  }, [pasteText, groups]);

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
        model: item.group.model,
        storage: item.group.storage,
        teknosaPrice: item.nextPrice,
      }));
      const res = await batchUpdatePrices(payload);
      setDirtyKeys({});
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

  const handleApplyPaste = async () => {
    if (isSaving || pasteAnalysis.matched.length === 0) {
      return;
    }
    setIsSaving(true);
    setFeedback(null);
    try {
      const payload: PriceBatchUpdateInput[] = pasteAnalysis.matched.map((item) => ({
        model: item.model,
        storage: item.storage,
        teknosaPrice: item.newPrice,
      }));
      const res = await batchUpdatePrices(payload);

      // Liste sekmesindeki inputları da senkronize et
      setDraftInputs((prev) => {
        const next = { ...prev };
        for (const item of pasteAnalysis.matched) {
          const formatted = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 }).format(
            item.newPrice
          );
          for (const g of groups) {
            if (
              normalizeTurkish(g.model) === normalizeTurkish(item.model) &&
              (!item.storage || normalizeTurkish(g.storage) === normalizeTurkish(item.storage))
            ) {
              next[g.key] = formatted;
            }
          }
        }
        return next;
      });
      setDirtyKeys({});
      setFeedback({
        ok: !res.cloudError,
        message: res.cloudError
          ? `${res.updatedCount} varyant yerelde güncellendi, ancak bulut uyarısı: ${res.cloudError}`
          : `${res.updatedCount} varyantın Teknosa fiyatı toplu güncellendi.`,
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
                  Model ve GB bazlı güncel Teknosa satış fiyatları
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

          {/* Sekme Seçici */}
          <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 dark:bg-[#1B2438] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('list')}
              className={`min-h-[38px] rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors ${
                activeTab === 'list'
                  ? 'bg-white dark:bg-[#131A2A] text-[#1428A0] dark:text-blue-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Hızlı Liste</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('paste')}
              className={`min-h-[38px] rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors ${
                activeTab === 'paste'
                  ? 'bg-white dark:bg-[#131A2A] text-[#1428A0] dark:text-blue-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span>Toplu Yapıştır</span>
            </button>
          </div>
        </div>

        {/* İçerik Alanı */}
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

          {activeTab === 'list' ? (
            <>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Model veya GB ara..."
                  aria-label="Fiyat listesinde ara"
                  className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1428A0]/40"
                />
              </div>

              <div className="space-y-2">
                {filteredGroups.map((group) => {
                  const value = draftInputs[group.key] ?? '';
                  const isDirty = Boolean(dirtyKeys[group.key]);
                  const parsed = value.trim() ? parseTryPriceInput(value) : null;
                  const isInvalid = isDirty && value.trim().length > 0 && parsed === null;
                  const targetUrl =
                    group.existingUrl ?? buildTeknosaSearchUrl(group.model, group.storage);
                  const updatedLabel = formatPriceDate(group.lastUpdatedAt);

                  return (
                    <div
                      key={group.key}
                      className="rounded-2xl bg-slate-50/90 dark:bg-[#1B2438]/70 border border-slate-200/80 dark:border-slate-800 p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-xs font-extrabold text-slate-900 dark:text-slate-50 truncate">
                              {group.model}
                            </p>
                            <span className="px-2 py-0.5 rounded-md bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-700 text-[10px] font-extrabold text-slate-700 dark:text-slate-200 tabular-nums">
                              {group.storage}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                            {group.variants.length} renk
                            {updatedLabel ? ` • Güncelleme: ${updatedLabel}` : ''}
                          </p>
                        </div>

                        <a
                          href={targetUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-200/80 dark:border-orange-500/30 text-[11px] font-extrabold active:scale-95 transition-transform"
                        >
                          <span>Teknosa</span>
                          <ExternalLink className="w-3 h-3" />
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
                            aria-label={`${group.model} ${group.storage} Teknosa fiyatı`}
                            value={value}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setDraftInputs((prev) => ({ ...prev, [group.key]: nextVal }));
                              setDirtyKeys((prev) => ({ ...prev, [group.key]: true }));
                              setFeedback(null);
                            }}
                            placeholder="Örn: 89.999"
                            className={`w-full min-h-[40px] pl-7 pr-3 rounded-xl bg-white dark:bg-[#131A2A] border text-sm font-extrabold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${
                              isInvalid
                                ? 'border-rose-400 focus:ring-rose-500/40'
                                : 'border-slate-200 dark:border-slate-700 focus:ring-[#1428A0]/40'
                            }`}
                          />
                        </div>
                        {group.currentPrice !== null && !isDirty && (
                          <span className="px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold tabular-nums shrink-0">
                            {formatTryPrice(group.currentPrice)}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <div className="rounded-2xl bg-blue-50/80 dark:bg-blue-500/10 border border-blue-200/70 dark:border-blue-500/25 px-3.5 py-2.5 text-[11px] text-blue-900 dark:text-blue-200 leading-relaxed">
                Teknosa / Samsung günlük fiyat mesajını veya Excel satırlarını aşağıya yapıştırın. Sistem model ve GB eşleşen tüm renklerin fiyatını tek seferde günceller.
              </div>

              <textarea
                rows={5}
                value={pasteText}
                onChange={(e) => {
                  setPasteText(e.target.value);
                  setFeedback(null);
                }}
                aria-label="Toplu fiyat metni"
                placeholder={`Örn:\nS26 Ultra 512 GB: 99.999 TL\nGalaxy A56 5G 256 GB - 24.999 ₺\nZ Fold7 512\t109.999`}
                className="w-full rounded-2xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 p-3 text-xs font-mono text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1428A0]/40"
              />

              {pasteAnalysis.totalParsed > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
                    <span>Eşleşen Modeller ({pasteAnalysis.matched.length})</span>
                    {pasteAnalysis.unmatchedCount > 0 && (
                      <span className="text-[11px] text-amber-600 dark:text-amber-400">
                        {pasteAnalysis.unmatchedCount} satır stokta bulunamadı
                      </span>
                    )}
                  </div>

                  {pasteAnalysis.matched.length > 0 ? (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                      {pasteAnalysis.matched.map((item) => {
                        const diff =
                          item.oldPrice !== null ? item.newPrice - item.oldPrice : null;
                        return (
                          <div
                            key={`${item.model}-${item.storage ?? 'all'}`}
                            className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200/80 dark:border-slate-700 px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-extrabold text-slate-900 dark:text-slate-50 truncate">
                                {item.model} {item.storage ? `• ${item.storage}` : '(Tüm GB)'}
                              </p>
                              <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                {item.variantCount} varyant güncellenecek
                              </p>
                            </div>

                            <div className="text-right shrink-0 tabular-nums">
                              <div className="flex items-center justify-end gap-1.5">
                                {item.oldPrice !== null && (
                                  <span className="text-[11px] text-slate-400 line-through">
                                    {formatTryPrice(item.oldPrice)}
                                  </span>
                                )}
                                <span className="font-extrabold text-emerald-700 dark:text-emerald-300">
                                  {formatTryPrice(item.newPrice)}
                                </span>
                              </div>
                              {diff !== null && diff !== 0 && (
                                <span
                                  className={`text-[10px] font-bold ${
                                    diff > 0
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-emerald-600 dark:text-emerald-400'
                                  }`}
                                >
                                  {diff > 0
                                    ? `+${formatTryPrice(diff)}`
                                    : `-${formatTryPrice(Math.abs(diff))}`}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="rounded-xl bg-amber-50 dark:bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
                      Ayrıştırılan modeller mevcut mağaza stoğu ile eşleşmedi.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Alt Sabit Buton Çubuğu */}
        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-white/95 dark:bg-[#131A2A]/95 shrink-0 pb-safe">
          {activeTab === 'list' ? (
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
          ) : (
            <button
              type="button"
              disabled={isSaving || pasteAnalysis.matched.length === 0}
              onClick={() => void handleApplyPaste()}
              className="w-full min-h-[46px] rounded-2xl bg-[#1428A0] dark:bg-[#2962FF] text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm disabled:opacity-45 active:scale-[0.99] transition-transform"
            >
              <Check className="w-4 h-4" />
              <span>
                {isSaving
                  ? 'Uygulanıyor...'
                  : `Eşleşen Fiyatları Uygula (${pasteAnalysis.matched.length})`}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
