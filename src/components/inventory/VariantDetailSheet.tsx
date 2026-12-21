import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Check, ExternalLink, Minus, Plus, Tag, Trash2, X } from 'lucide-react';
import type { MovementType, StockVariant } from '../../types/inventory';
import { useInventory } from '../../store/InventoryContext';
import { SAMSUNG_VARIANT_COLOR_PALETTE } from '../../utils/colors';
import {
  buildTeknosaSearchUrl,
  formatPriceFreshness,
  formatTryPrice,
  parseTryPriceInput,
  sanitizeTeknosaUrl,
} from '../../utils/priceUtils';
import { sanitizeNonNegativeInt } from '../../utils/validation';
import { CRITICAL_STOCK_THRESHOLD } from '../../data/seedData';

const LONG_PRESS_MS = 400;
const LONG_PRESS_MOVE_THRESHOLD_PX = 10;

export interface VariantDetailSheetProps {
  variant: StockVariant | null;
  onClose: () => void;
}

const MOVEMENT_LABEL: Record<MovementType, string> = {
  sale: 'Satış',
  transfer: 'Sevk',
  restock: 'Stok Girişi',
  adjust: 'Düzeltme',
  return: 'İade',
  init: 'Başlangıç',
};

export function VariantDetailSheet({ variant, onClose }: VariantDetailSheetProps) {
  const { variants, movements, updateVariant, deleteVariant } = useInventory();

  const liveVariant = useMemo(() => {
    if (!variant) {
      return null;
    }
    return variants.find((v) => v.id === variant.id) ?? null;
  }, [variants, variant]);

  const [qtyDraft, setQtyDraft] = useState<string>('0');
  const [minStockDraft, setMinStockDraft] = useState<string>(String(CRITICAL_STOCK_THRESHOLD));
  const [colorDraft, setColorDraft] = useState<string>('');
  const [colorHexDraft, setColorHexDraft] = useState<string>('#64748B');
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [isPressingColor, setIsPressingColor] = useState(false);
  const [priceDraft, setPriceDraft] = useState<string>('');
  const [urlDraft, setUrlDraft] = useState<string>('');
  const [priceSavedFeedback, setPriceSavedFeedback] = useState(false);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [numberError, setNumberError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);
  const [isSavingOnClose, setIsSavingOnClose] = useState(false);

  const longPressTimerRef = useRef<number | null>(null);
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);

  const clearLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    pressOriginRef.current = null;
    setIsPressingColor(false);
  }, []);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (variant && !variants.some((v) => v.id === variant.id)) {
      onClose();
    }
  }, [variant, variants, onClose]);

  useEffect(() => {
    if (!liveVariant) {
      return;
    }
    setPriceSavedFeedback(false);
    setPriceError(null);
    setSavedFeedback(false);
    setNumberError(null);
    setConfirmDelete(false);
    setColorPickerOpen(false);
    setShowUnsavedConfirm(false);
    setIsSavingOnClose(false);
    clearLongPressTimer();
  }, [liveVariant?.id, clearLongPressTimer]);

  useEffect(() => {
    if (!liveVariant) {
      return;
    }
    setColorDraft(liveVariant.colorName);
    setColorHexDraft(liveVariant.colorHex);
  }, [liveVariant?.id, liveVariant?.colorName, liveVariant?.colorHex]);

  useEffect(() => {
    if (!liveVariant) {
      return;
    }
    setQtyDraft(String(liveVariant.quantity));
    setMinStockDraft(String(liveVariant.minStock));
  }, [liveVariant?.id, liveVariant?.quantity, liveVariant?.minStock]);

  useEffect(() => {
    if (!liveVariant) {
      return;
    }
    setPriceDraft(
      liveVariant.teknosaPrice !== undefined
        ? new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 }).format(
            liveVariant.teknosaPrice
          )
        : ''
    );
    setUrlDraft(liveVariant.teknosaUrl ?? '');
  }, [liveVariant?.id, liveVariant?.teknosaPrice, liveVariant?.teknosaUrl]);

  const isColorDirty = Boolean(liveVariant && colorDraft !== liveVariant.colorName);
  const isNumbersDirty = Boolean(
    liveVariant &&
      (qtyDraft.trim() !== String(liveVariant.quantity) ||
        minStockDraft.trim() !== String(liveVariant.minStock))
  );
  const isPriceValueDirty = (() => {
    if (!liveVariant) {
      return false;
    }
    const trimmedPrice = priceDraft.trim();
    if (!trimmedPrice) {
      return liveVariant.teknosaPrice !== undefined;
    }
    const parsedDraftPrice = parseTryPriceInput(trimmedPrice);
    return parsedDraftPrice === null || parsedDraftPrice !== liveVariant.teknosaPrice;
  })();
  const isUrlValueDirty = Boolean(
    liveVariant && urlDraft.trim() !== (liveVariant.teknosaUrl ?? '').trim()
  );
  const isPriceSectionDirty = isPriceValueDirty || isUrlValueDirty;
  const hasUnsavedChanges = isColorDirty || isNumbersDirty || isPriceSectionDirty;

  const handleRequestClose = useCallback(() => {
    clearLongPressTimer();
    if (!hasUnsavedChanges) {
      onClose();
      return;
    }
    setColorPickerOpen(false);
    setShowUnsavedConfirm(true);
  }, [clearLongPressTimer, hasUnsavedChanges, onClose]);

  useEffect(() => {
    if (!liveVariant) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showUnsavedConfirm) {
          setShowUnsavedConfirm(false);
        } else if (colorPickerOpen) {
          setColorPickerOpen(false);
        } else {
          handleRequestClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [liveVariant, showUnsavedConfirm, colorPickerOpen, handleRequestClose]);

  const recentMovements = useMemo(() => {
    if (!liveVariant) {
      return [];
    }
    return movements.filter((m) => m.variantId === liveVariant.id).slice(0, 5);
  }, [movements, liveVariant]);

  if (!liveVariant) {
    return null;
  }

  const parsedQty = sanitizeNonNegativeInt(qtyDraft.trim(), 0);
  const pendingQtyDiff = /^\d+$/.test(qtyDraft.trim()) ? parsedQty - liveVariant.quantity : 0;

  const handleColorPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) {
      return;
    }
    clearLongPressTimer();
    pressOriginRef.current = { x: e.clientX, y: e.clientY };
    setIsPressingColor(true);
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      pressOriginRef.current = null;
      setIsPressingColor(false);
      setColorPickerOpen((open) => !open);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(15);
        } catch {
          // Vibration API optional on desktop/unsupported browsers
        }
      }
    }, LONG_PRESS_MS);
  };

  const handleColorPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const origin = pressOriginRef.current;
    if (!origin) {
      return;
    }
    if (
      Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > LONG_PRESS_MOVE_THRESHOLD_PX
    ) {
      clearLongPressTimer();
    }
  };

  const handleColorKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      clearLongPressTimer();
      setColorPickerOpen((open) => !open);
    }
  };

  const handleSelectColor = (name: string, hex: string) => {
    setColorDraft(name);
    setColorHexDraft(hex);
    setNumberError(null);
    setSavedFeedback(false);
    setColorPickerOpen(false);
  };

  const validateNumbersDraft = (): { quantity: number; minStock: number } | null => {
    const qtyTrim = qtyDraft.trim();
    const minTrim = minStockDraft.trim();
    if (!/^\d+$/.test(qtyTrim) || !/^\d+$/.test(minTrim)) {
      setNumberError('Stok adedi ve kritik eşik geçerli tam sayı olmalıdır.');
      return null;
    }
    const quantity = sanitizeNonNegativeInt(qtyTrim, 0);
    if (Math.abs(quantity - liveVariant.quantity) > 500) {
      setNumberError('Tek seferde en fazla ±500 adet stok değişikliği yapılabilir.');
      return null;
    }
    return {
      quantity,
      minStock: sanitizeNonNegativeInt(minTrim, 0),
    };
  };

  const validatePriceDraft = ():
    | { ok: true; patch: Partial<Omit<StockVariant, 'id' | 'storeCode'>> }
    | { ok: false } => {
    const trimmedPrice = priceDraft.trim();
    let parsedPrice: number | null = null;
    if (trimmedPrice) {
      const candidate = parseTryPriceInput(trimmedPrice);
      if (candidate === null) {
        setPriceError('Geçerli bir TL fiyatı girin (ör. 89.999) veya temizlemek için boş bırakın.');
        return { ok: false };
      }
      parsedPrice = candidate;
    }

    const trimmedUrl = urlDraft.trim();
    let safeUrl: string | undefined;
    if (trimmedUrl) {
      safeUrl = sanitizeTeknosaUrl(trimmedUrl);
      if (!safeUrl) {
        setPriceError('Teknosa linki yalnızca https://www.teknosa.com/... adreslerinden olmalıdır.');
        return { ok: false };
      }
    }

    const shouldClearExistingUrl = !trimmedUrl && Boolean(liveVariant.teknosaUrl);
    return {
      ok: true,
      patch: {
        teknosaPrice: parsedPrice ?? undefined,
        ...(trimmedUrl
          ? { teknosaUrl: safeUrl }
          : shouldClearExistingUrl
            ? { teknosaUrl: undefined }
            : {}),
      },
    };
  };

  const handleSaveNumbers = async (e: FormEvent) => {
    e.preventDefault();
    const nums = validateNumbersDraft();
    if (!nums) {
      return;
    }

    setNumberError(null);
    const res = await updateVariant(liveVariant.id, {
      quantity: nums.quantity,
      minStock: nums.minStock,
      ...(isColorDirty ? { colorName: colorDraft, colorHex: colorHexDraft } : {}),
    });
    if (!res.ok) {
      setNumberError(res.error);
      return;
    }
    setSavedFeedback(true);
    window.setTimeout(() => setSavedFeedback(false), 1800);
  };

  const handleSavePrice = async (e: FormEvent) => {
    e.preventDefault();
    const validated = validatePriceDraft();
    if (!validated.ok) {
      return;
    }

    setPriceError(null);
    const res = await updateVariant(liveVariant.id, validated.patch);
    if (!res.ok) {
      setPriceError(res.error);
      return;
    }

    setPriceSavedFeedback(true);
    window.setTimeout(() => setPriceSavedFeedback(false), 1800);
  };

  const handleSaveAndClose = async () => {
    const combinedPatch: Partial<Omit<StockVariant, 'id' | 'storeCode'>> = {};

    if (isColorDirty || isNumbersDirty) {
      const nums = validateNumbersDraft();
      if (!nums) {
        setShowUnsavedConfirm(false);
        return;
      }
      combinedPatch.quantity = nums.quantity;
      combinedPatch.minStock = nums.minStock;
      if (isColorDirty) {
        combinedPatch.colorName = colorDraft;
        combinedPatch.colorHex = colorHexDraft;
      }
    }

    if (isPriceSectionDirty) {
      const validated = validatePriceDraft();
      if (!validated.ok) {
        setShowUnsavedConfirm(false);
        return;
      }
      Object.assign(combinedPatch, validated.patch);
    }

    setNumberError(null);
    setPriceError(null);
    setIsSavingOnClose(true);
    const res = await updateVariant(liveVariant.id, combinedPatch);
    setIsSavingOnClose(false);

    if (!res.ok) {
      if (isColorDirty || isNumbersDirty) {
        setNumberError(res.error);
      } else {
        setPriceError(res.error);
      }
      setShowUnsavedConfirm(false);
      return;
    }

    setShowUnsavedConfirm(false);
    onClose();
  };

  const handleDelete = async () => {
    await deleteVariant(liveVariant.id);
    onClose();
  };

  const formattedUpdatedAt = (() => {
    const d = new Date(liveVariant.updatedAt);
    if (Number.isNaN(d.getTime())) {
      return '';
    }
    return d.toLocaleString('tr-TR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  })();

  const dirtySectionLabels = [
    isColorDirty ? 'Renk' : null,
    isNumbersDirty ? 'Stok / Kritik Eşik' : null,
    isPriceSectionDirty ? 'Teknosa Fiyatı / Linki' : null,
  ].filter((label): label is string => label !== null);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${liveVariant.model} ${liveVariant.colorName} detayları`}
      onClick={handleRequestClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl bg-white dark:bg-[#131A2A] border-t border-slate-200 dark:border-slate-800 px-5 pt-3 pb-6 pb-safe shadow-2xl animate-sheet-up"
      >
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3" />

        {/* Başlık */}
        <div className="flex items-start justify-between gap-3">
          <div
            role="button"
            tabIndex={0}
            data-testid="variant-color-trigger"
            aria-label="Rengi değiştirmek için basılı tutun"
            aria-expanded={colorPickerOpen}
            onPointerDown={handleColorPointerDown}
            onPointerMove={handleColorPointerMove}
            onPointerUp={clearLongPressTimer}
            onPointerLeave={clearLongPressTimer}
            onPointerCancel={clearLongPressTimer}
            onKeyDown={handleColorKeyDown}
            onContextMenu={(e) => e.preventDefault()}
            className={`flex items-center gap-3 min-w-0 rounded-2xl p-1 -m-1 cursor-pointer select-none touch-manipulation transition-colors ${
              isPressingColor ? 'bg-slate-100/90 dark:bg-[#1B2438]' : ''
            }`}
          >
            <span
              className={`w-10 h-10 rounded-full shrink-0 ring-2 shadow-inner transition-transform duration-150 ${
                isPressingColor
                  ? 'scale-95 ring-[#1428A0] dark:ring-[#60A5FA]'
                  : 'ring-black/10 dark:ring-white/20'
              }`}
              style={{ backgroundColor: colorHexDraft }}
            />
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#1428A0] dark:text-[#60A5FA]">
                {liveVariant.series} • {liveVariant.storage}
              </p>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-50 truncate">
                {liveVariant.model}
              </h2>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate flex items-center gap-1.5">
                <span className="truncate">
                  {colorDraft}
                  {liveVariant.skuCode ? ` • ${liveVariant.skuCode}` : ''}
                </span>
                {isColorDirty ? (
                  <span className="shrink-0 px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                    Yeni renk
                  </span>
                ) : (
                  <span className="shrink-0 text-[10px] font-medium text-slate-400 dark:text-slate-500">
                    • basılı tut
                  </span>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRequestClose}
            aria-label="Kapat"
            className="min-w-[42px] min-h-[42px] rounded-full bg-slate-100 dark:bg-[#1B2438] text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Basılı Tutunca Açılan Samsung Renk Paneli (A-Z) */}
        {colorPickerOpen && (
          <div
            data-testid="variant-color-picker"
            role="region"
            aria-label="Samsung renk seçenekleri"
            className="mt-3 rounded-2xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 p-3 shadow-sm"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <div>
                <p className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                  Renk Seç (A–Z)
                </p>
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  Seçim sonrası aşağıdaki Kaydet butonuna dokunun
                </p>
              </div>
              <button
                type="button"
                onClick={() => setColorPickerOpen(false)}
                aria-label="Renk listesini kapat"
                className="w-7 h-7 rounded-full bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 flex items-center justify-center shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="max-h-52 overflow-y-auto grid grid-cols-2 gap-1.5 pr-1">
              {SAMSUNG_VARIANT_COLOR_PALETTE.map((option) => {
                const isSelected = colorDraft === option.name;
                return (
                  <button
                    key={option.name}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleSelectColor(option.name, option.hex)}
                    className={`flex items-center gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-bold border transition-colors ${
                      isSelected
                        ? 'bg-[#1428A0]/10 dark:bg-[#2962FF]/20 border-[#1428A0] dark:border-[#60A5FA] text-[#1428A0] dark:text-blue-200'
                        : 'bg-white dark:bg-[#131A2A] border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1E293B]'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full shrink-0 ring-1 ring-black/15 dark:ring-white/25"
                      style={{ backgroundColor: option.hex }}
                    />
                    <span className="truncate flex-1">{option.name}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
          Son güncelleme: <span className="font-semibold">{liveVariant.updatedBy}</span>
          {formattedUpdatedAt ? ` • ${formattedUpdatedAt}` : ''}
        </p>

        {/* Adet ve Kritik Eşik Düzenleyici */}
        <form
          onSubmit={(e) => void handleSaveNumbers(e)}
          className="mt-4 rounded-2xl bg-slate-50 dark:bg-[#1B2438]/70 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                Stok Adedi
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setQtyDraft(String(Math.max(0, parsedQty - 1)))}
                  aria-label="Adet azalt"
                  className="min-w-[42px] min-h-[42px] rounded-xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-700 flex items-center justify-center"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={qtyDraft}
                  onChange={(e) => setQtyDraft(e.target.value)}
                  className="w-full min-h-[42px] px-2 rounded-xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-700 text-center text-sm font-extrabold tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => setQtyDraft(String(parsedQty + 1))}
                  aria-label="Adet artır"
                  className="min-w-[42px] min-h-[42px] rounded-xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-700 flex items-center justify-center"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                Kritik Uyarı Eşiği
              </label>
              <input
                type="number"
                min={0}
                inputMode="numeric"
                value={minStockDraft}
                onChange={(e) => setMinStockDraft(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-700 text-center text-sm font-extrabold tabular-nums"
              />
            </div>
          </div>

          {pendingQtyDiff !== 0 && !numberError && (
            <p
              className={`text-[11px] font-semibold rounded-xl px-3 py-1.5 ${
                pendingQtyDiff > 0
                  ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/10'
                  : 'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10'
              }`}
            >
              {pendingQtyDiff > 0
                ? `+${pendingQtyDiff} adet normal stok girişi olarak kaydedilecek.`
                : `${pendingQtyDiff} adet stok sayım düzeltmesi olarak kaydedilecek (satış ve prim hesabına dahil edilmez).`}
            </p>
          )}

          {numberError && (
            <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 rounded-xl px-3 py-2">
              {numberError}
            </p>
          )}

          <button
            type="submit"
            className="w-full min-h-[44px] rounded-2xl bg-[#1428A0] dark:bg-[#2962FF] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-[0.99] transition-transform"
          >
            {savedFeedback ? (
              <>
                <Check className="w-4 h-4" />
                <span>Kaydedildi</span>
              </>
            ) : (
              <span>Kaydet</span>
            )}
          </button>
        </form>

        {/* Teknosa Fiyat Takibi */}
        <form
          onSubmit={(e) => void handleSavePrice(e)}
          className="mt-4 rounded-2xl bg-slate-50 dark:bg-[#1B2438]/70 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <Tag className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Teknosa Fiyat Takibi</span>
            </h3>

            <a
              href={
                sanitizeTeknosaUrl(liveVariant.teknosaUrl) ??
                buildTeknosaSearchUrl(
                  liveVariant.model,
                  liveVariant.storage,
                  liveVariant.colorName
                )
              }
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-200/80 dark:border-orange-500/30 text-[11px] font-extrabold active:scale-95 transition-transform"
            >
              <span>Teknosa&apos;da Gör</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span>
              Mevcut fiyat:{' '}
              <span className="font-extrabold text-slate-800 dark:text-slate-100 tabular-nums">
                {liveVariant.teknosaPrice !== undefined
                  ? formatTryPrice(liveVariant.teknosaPrice)
                  : 'Henüz girilmedi'}
              </span>
            </span>
            {(() => {
              const freshness = formatPriceFreshness(liveVariant.priceUpdatedAt);
              if (!freshness || liveVariant.teknosaPrice === undefined) {
                return null;
              }
              return (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    freshness.isStale
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                      : 'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                  }`}
                >
                  {freshness.label}
                </span>
              );
            })()}
          </div>

          <div className="grid grid-cols-1 gap-2">
            <div>
              <label
                htmlFor="variant-teknosa-price"
                className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1"
              >
                Teknosa Fiyatı (₺)
              </label>
              <input
                id="variant-teknosa-price"
                type="text"
                inputMode="numeric"
                value={priceDraft}
                onChange={(e) => {
                  setPriceDraft(e.target.value);
                  setPriceError(null);
                }}
                placeholder="Örn: 89.999"
                className="w-full min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-700 text-sm font-extrabold tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="variant-teknosa-url"
                className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1"
              >
                Teknosa Ürün Linki (Opsiyonel)
              </label>
              <input
                id="variant-teknosa-url"
                type="url"
                value={urlDraft}
                onChange={(e) => {
                  setUrlDraft(e.target.value);
                  setPriceError(null);
                }}
                placeholder="https://www.teknosa.com/..."
                className="w-full min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>
          </div>

          {priceError && (
            <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 rounded-xl px-3 py-2">
              {priceError}
            </p>
          )}

          <button
            type="submit"
            className="w-full min-h-[42px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-[0.99] transition-transform"
          >
            {priceSavedFeedback ? (
              <>
                <Check className="w-4 h-4" />
                <span>Fiyat Kaydedildi</span>
              </>
            ) : (
              <span>Fiyatı Kaydet</span>
            )}
          </button>
        </form>

        {/* Son 5 Hareket */}
        <div className="mt-4">
          <h3 className="text-xs font-extrabold text-slate-800 dark:text-slate-100 mb-2">
            Son Hareketler
          </h3>
          {recentMovements.length > 0 ? (
            <div className="space-y-1.5">
              {recentMovements.map((m) => {
                const timeStr = new Date(m.createdAt).toLocaleString('tr-TR', {
                  day: '2-digit',
                  month: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                });
                const sign = m.delta > 0 ? `+${m.delta}` : String(m.delta);
                return (
                  <div
                    key={m.id}
                    className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1B2438]/60 border border-slate-200/60 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-800 dark:text-slate-100 truncate">
                        {MOVEMENT_LABEL[m.type]} ({sign}) • {m.staffName}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {timeStr}
                        {m.note ? ` • ${m.note}` : ''}
                      </p>
                    </div>
                    <span className="tabular-nums font-bold text-slate-600 dark:text-slate-300 shrink-0">
                      {m.prevQty} → {m.newQty}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Bu varyant için henüz hareket kaydı yok.
            </p>
          )}
        </div>

        {/* Varyantı Sil */}
        <div className="mt-5 pt-4 border-t border-slate-200/80 dark:border-slate-800">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="w-full min-h-[44px] rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-extrabold flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-4 h-4" />
              <span>Varyantı Sil</span>
            </button>
          ) : (
            <div className="rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 p-3 space-y-2">
              <p className="text-xs font-bold text-rose-800 dark:text-rose-200 text-center">
                Bu varyant kalıcı olarak silinsin mi?
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-[42px] rounded-xl bg-white dark:bg-[#131A2A] text-slate-700 dark:text-slate-200 text-xs font-bold border border-slate-200 dark:border-slate-700"
                >
                  Vazgeç
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  className="min-h-[42px] rounded-xl bg-rose-600 text-white text-xs font-extrabold"
                >
                  Evet, Sil
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Kaydedilmemiş Değişiklikler Onayı */}
      {showUnsavedConfirm && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="Değişiklikler kaydedilsin mi?"
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 px-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-700 p-5 shadow-2xl space-y-4">
            <div className="space-y-1.5">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-50">
                Değişiklikler kaydedilsin mi?
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Kaydetmediğiniz düzenlemeler var:{' '}
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  {dirtySectionLabels.join(', ')}.
                </span>
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={isSavingOnClose}
                onClick={() => void handleSaveAndClose()}
                className="w-full min-h-[44px] rounded-2xl bg-[#1428A0] dark:bg-[#2962FF] text-white text-xs font-extrabold disabled:opacity-60"
              >
                {isSavingOnClose ? 'Kaydediliyor...' : 'Kaydet ve Çık'}
              </button>
              <button
                type="button"
                disabled={isSavingOnClose}
                onClick={() => {
                  setShowUnsavedConfirm(false);
                  onClose();
                }}
                className="w-full min-h-[42px] rounded-2xl bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 text-xs font-extrabold disabled:opacity-60"
              >
                Kaydetmeden Çık
              </button>
              <button
                type="button"
                disabled={isSavingOnClose}
                onClick={() => setShowUnsavedConfirm(false)}
                className="w-full min-h-[40px] rounded-2xl bg-slate-100 dark:bg-[#1B2438] text-slate-700 dark:text-slate-200 text-xs font-bold disabled:opacity-60"
              >
                Vazgeç
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
