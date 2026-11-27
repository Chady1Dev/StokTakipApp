import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Barcode,
  Check,
  ExternalLink,
  Minus,
  Plus,
  ScanBarcode,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type { MovementType, StockVariant } from '../../types/inventory';
import { useInventory } from '../../store/InventoryContext';
import { classifyBarcode } from '../../utils/barcode';
import {
  buildTeknosaSearchUrl,
  formatTryPrice,
  parseTryPriceInput,
  sanitizeTeknosaUrl,
} from '../../utils/priceUtils';
import { sanitizeNonNegativeInt } from '../../utils/validation';

export interface VariantDetailSheetProps {
  variant: StockVariant | null;
  onClose: () => void;
  onOpenBindScanner: (variant: StockVariant) => void;
}

const MOVEMENT_LABEL: Record<MovementType, string> = {
  sale: 'Satış',
  transfer: 'Sevk',
  restock: 'Giriş',
  adjust: 'Düzeltme',
  return: 'İade',
  init: 'Başlangıç',
};

export function VariantDetailSheet({
  variant,
  onClose,
  onOpenBindScanner,
}: VariantDetailSheetProps) {
  const {
    variants,
    movements,
    updateVariant,
    batchUpdatePrices,
    deleteVariant,
    findVariantByBarcode,
    bindBarcodeToVariant,
    unbindBarcodeFromVariant,
  } = useInventory();

  const liveVariant = useMemo(() => {
    if (!variant) {
      return null;
    }
    return variants.find((v) => v.id === variant.id) ?? null;
  }, [variants, variant]);

  const [qtyDraft, setQtyDraft] = useState<string>('0');
  const [minStockDraft, setMinStockDraft] = useState<string>('2');
  const [priceDraft, setPriceDraft] = useState<string>('');
  const [urlDraft, setUrlDraft] = useState<string>('');
  const [applyToAllColors, setApplyToAllColors] = useState(true);
  const [priceSavedFeedback, setPriceSavedFeedback] = useState(false);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [manualBarcode, setManualBarcode] = useState('');
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [numberError, setNumberError] = useState<string | null>(null);
  const [barcodeError, setBarcodeError] = useState<string | null>(null);
  const [confirmTransferBarcode, setConfirmTransferBarcode] = useState<{
    code: string;
    ownerLabel: string;
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (variant && !variants.some((v) => v.id === variant.id)) {
      onClose();
    }
  }, [variant, variants, onClose]);

  useEffect(() => {
    if (liveVariant) {
      setQtyDraft(String(liveVariant.quantity));
      setMinStockDraft(String(liveVariant.minStock));
      setPriceDraft(
        liveVariant.teknosaPrice !== undefined
          ? new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 }).format(
              liveVariant.teknosaPrice
            )
          : ''
      );
      setUrlDraft(liveVariant.teknosaUrl ?? '');
      setApplyToAllColors(true);
      setPriceSavedFeedback(false);
      setPriceError(null);
      setManualBarcode('');
      setSavedFeedback(false);
      setNumberError(null);
      setBarcodeError(null);
      setConfirmTransferBarcode(null);
      setConfirmDelete(false);
    }
  }, [
    liveVariant?.id,
    liveVariant?.quantity,
    liveVariant?.minStock,
    liveVariant?.teknosaPrice,
    liveVariant?.teknosaUrl,
  ]);

  useEffect(() => {
    if (!liveVariant) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [liveVariant, onClose]);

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

  const handleSaveNumbers = async (e: FormEvent) => {
    e.preventDefault();
    const qtyTrim = qtyDraft.trim();
    const minTrim = minStockDraft.trim();
    if (!/^\d+$/.test(qtyTrim) || !/^\d+$/.test(minTrim)) {
      setNumberError('Stok adedi ve kritik eşik geçerli tam sayı olmalıdır.');
      return;
    }

    setNumberError(null);
    const res = await updateVariant(liveVariant.id, {
      quantity: sanitizeNonNegativeInt(qtyTrim, 0),
      minStock: sanitizeNonNegativeInt(minTrim, 0),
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
    const trimmedPrice = priceDraft.trim();
    let parsedPrice: number | null = null;
    if (trimmedPrice) {
      const candidate = parseTryPriceInput(trimmedPrice);
      if (candidate === null) {
        setPriceError('Geçerli bir TL fiyatı girin (ör. 89.999) veya temizlemek için boş bırakın.');
        return;
      }
      parsedPrice = candidate;
    }

    const trimmedUrl = urlDraft.trim();
    let safeUrl: string | undefined;
    if (trimmedUrl) {
      safeUrl = sanitizeTeknosaUrl(trimmedUrl);
      if (!safeUrl) {
        setPriceError('Teknosa linki yalnızca https://www.teknosa.com/... adreslerinden olmalıdır.');
        return;
      }
    }

    setPriceError(null);
    if (applyToAllColors) {
      const res = await batchUpdatePrices([
        {
          model: liveVariant.model,
          storage: liveVariant.storage,
          teknosaPrice: parsedPrice,
          ...(trimmedUrl ? { teknosaUrl: safeUrl } : { teknosaUrl: null }),
        },
      ]);
      if (res.cloudError) {
        setPriceError(res.cloudError);
        return;
      }
    } else {
      const res = await updateVariant(liveVariant.id, {
        teknosaPrice: parsedPrice ?? undefined,
        teknosaUrl: safeUrl,
      });
      if (!res.ok) {
        setPriceError(res.error);
        return;
      }
    }

    setPriceSavedFeedback(true);
    window.setTimeout(() => setPriceSavedFeedback(false), 1800);
  };

  const handleAddManualBarcode = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = manualBarcode.trim();
    if (!cleaned) {
      setBarcodeError('Lütfen bir barkod numarası girin.');
      return;
    }

    const classification = classifyBarcode(cleaned);
    if (classification.kind === 'imei') {
      setBarcodeError(
        classification.warning ?? '15 haneli IMEI numarası ürün barkodu olarak eklenemez.'
      );
      return;
    }
    if (classification.normalized.length < 4) {
      setBarcodeError('Barkod en az 4 karakter olmalıdır.');
      return;
    }

    const normKey = classification.normalized.replace(/[\s-]/g, '').toUpperCase();
    const alreadyOnSelf = liveVariant.barcodes.some(
      (b) => b.trim().replace(/[\s-]/g, '').toUpperCase() === normKey
    );
    if (alreadyOnSelf) {
      setBarcodeError('Bu barkod zaten bu varyanta bağlı.');
      return;
    }

    const owner = findVariantByBarcode(classification.normalized);
    if (owner && owner.id !== liveVariant.id) {
      setBarcodeError(null);
      setConfirmTransferBarcode({
        code: classification.normalized,
        ownerLabel: `${owner.model} • ${owner.storage} • ${owner.colorName}`,
      });
      return;
    }

    setBarcodeError(null);
    setConfirmTransferBarcode(null);
    await bindBarcodeToVariant(liveVariant.id, classification.normalized);
    setManualBarcode('');
  };

  const handleConfirmTransferBarcode = async () => {
    if (!confirmTransferBarcode) {
      return;
    }
    await bindBarcodeToVariant(liveVariant.id, confirmTransferBarcode.code);
    setConfirmTransferBarcode(null);
    setManualBarcode('');
    setBarcodeError(null);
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${liveVariant.model} ${liveVariant.colorName} detayları`}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl bg-white dark:bg-[#131A2A] border-t border-slate-200 dark:border-slate-800 px-5 pt-3 pb-6 pb-safe shadow-2xl animate-sheet-up"
      >
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3" />

        {/* Başlık */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="w-10 h-10 rounded-full shrink-0 ring-2 ring-black/10 dark:ring-white/20 shadow-inner"
              style={{ backgroundColor: liveVariant.colorHex }}
            />
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#1428A0] dark:text-[#60A5FA]">
                {liveVariant.series} • {liveVariant.storage}
              </p>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-50 truncate">
                {liveVariant.model}
              </h2>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
                {liveVariant.colorName}
                {liveVariant.skuCode ? ` • ${liveVariant.skuCode}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="min-w-[42px] min-h-[42px] rounded-full bg-slate-100 dark:bg-[#1B2438] text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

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
                buildTeknosaSearchUrl(liveVariant.model, liveVariant.storage)
              }
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-200/80 dark:border-orange-500/30 text-[11px] font-extrabold active:scale-95 transition-transform"
            >
              <span>Teknosa&apos;da Gör</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Mevcut fiyat:{' '}
            <span className="font-extrabold text-slate-800 dark:text-slate-100 tabular-nums">
              {liveVariant.teknosaPrice !== undefined
                ? formatTryPrice(liveVariant.teknosaPrice)
                : 'Henüz girilmedi'}
            </span>
          </p>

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

          <label className="flex items-center gap-2 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={applyToAllColors}
              onChange={(e) => setApplyToAllColors(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-[#1428A0]"
            />
            <span>
              Bu model &amp; GB&apos;daki tüm renklere uygula ({liveVariant.model} {liveVariant.storage})
            </span>
          </label>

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

        {/* Bağlı Barkodlar */}
        <div className="mt-4 rounded-2xl bg-slate-50 dark:bg-[#1B2438]/70 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <Barcode className="w-4 h-4 text-[#1428A0] dark:text-[#60A5FA]" />
              <span>Kayıtlı Barkodlar ({liveVariant.barcodes.length})</span>
            </h3>
          </div>

          {liveVariant.barcodes.length > 0 ? (
            <div className="space-y-1.5">
              {liveVariant.barcodes.map((code) => (
                <div
                  key={code}
                  className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-700"
                >
                  <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                    {code}
                  </span>
                  <button
                    type="button"
                    onClick={() => void unbindBarcodeFromVariant(liveVariant.id, code)}
                    aria-label={`${code} barkodunu kaldır`}
                    className="min-w-[42px] min-h-[42px] -my-1 -mr-1 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 rounded-xl px-3 py-2">
              Bu varyanta henüz barkod bağlanmamış. Kamerayla veya elle ekleyin.
            </p>
          )}

          <form onSubmit={(e) => void handleAddManualBarcode(e)} className="flex gap-2">
            <input
              type="text"
              value={manualBarcode}
              onChange={(e) => {
                setManualBarcode(e.target.value);
                setBarcodeError(null);
                setConfirmTransferBarcode(null);
              }}
              placeholder="EAN-13 barkod girin..."
              className="flex-1 min-w-0 min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-700 text-xs font-mono"
            />
            <button
              type="submit"
              className="min-h-[42px] px-3.5 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold shrink-0"
            >
              Ekle
            </button>
          </form>

          {barcodeError && (
            <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 rounded-xl px-3 py-2">
              {barcodeError}
            </p>
          )}

          {confirmTransferBarcode && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/40 p-3 space-y-2 text-xs">
              <p className="font-bold text-amber-900 dark:text-amber-200 flex items-start gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Bu barkod zaten <strong>{confirmTransferBarcode.ownerLabel}</strong> ürününe bağlı. Buraya taşınsın mı?
                </span>
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmTransferBarcode(null)}
                  className="min-h-[36px] rounded-lg bg-white dark:bg-[#131A2A] border border-amber-300 dark:border-amber-500/30 font-bold text-slate-700 dark:text-slate-200"
                >
                  Vazgeç
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmTransferBarcode()}
                  className="min-h-[36px] rounded-lg bg-amber-600 text-white font-extrabold"
                >
                  Buraya Taşı
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => onOpenBindScanner(liveVariant)}
            className="w-full min-h-[44px] rounded-2xl bg-[#E8ECFA] dark:bg-blue-500/20 text-[#1428A0] dark:text-blue-300 text-xs font-extrabold flex items-center justify-center gap-2 active:scale-[0.99] transition-transform"
          >
            <ScanBarcode className="w-4 h-4" />
            <span>Kamera ile Barkod Bağla</span>
          </button>
        </div>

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
    </div>
  );
}
