import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Barcode,
  Check,
  ExternalLink,
  Minus,
  PackagePlus,
  Plus,
  Search,
  ShoppingBag,
  Smartphone,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import type { ScanMode, StockVariant } from '../../types/inventory';
import {
  buildTeknosaSearchUrl,
  formatTryPrice,
  sanitizeTeknosaUrl,
} from '../../utils/priceUtils';
import { sanitizeNonNegativeInt } from '../../utils/validation';

export interface ScanResultSheetProps {
  variant: StockVariant;
  allVariants: StockVariant[];
  scannedBarcode?: string;
  mode: ScanMode;
  initialImeiNote?: string;
  isSubmitting?: boolean;
  onConfirmSale: (imeiNote?: string, note?: string) => void;
  onConfirmTransfer?: (qty: number, note?: string) => void;
  onConfirmRestock: (qty: number, note?: string) => void;
  onSwitchMode: (mode: ScanMode) => void;
  onClose: () => void;
}

const RESTOCK_CHIPS = [1, 2, 5, 10] as const;

function parseStorageToGb(storage: string): number {
  const upper = storage.toUpperCase().replace(/\s+/g, '');
  const match = upper.match(/^(\d+(?:[.,]\d+)?)(TB|GB)$/);
  if (!match) {
    return Number.MAX_SAFE_INTEGER;
  }
  const num = Number(match[1].replace(',', '.'));
  return match[2] === 'TB' ? num * 1024 : num;
}

function getStockBadgeClasses(qty: number, minStock: number): string {
  if (qty <= 0) {
    return 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300';
  }
  if (qty <= minStock) {
    return 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300';
  }
  return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300';
}

export function ScanResultSheet({
  variant,
  allVariants,
  scannedBarcode,
  mode,
  initialImeiNote,
  isSubmitting = false,
  onConfirmSale,
  onConfirmTransfer,
  onConfirmRestock,
  onSwitchMode,
  onClose,
}: ScanResultSheetProps) {
  const [imeiNote, setImeiNote] = useState(initialImeiNote ?? '');
  const [note, setNote] = useState('');
  const [restockQty, setRestockQty] = useState(1);
  const [deductKind, setDeductKind] = useState<'sale' | 'transfer'>('sale');
  const [transferQty, setTransferQty] = useState(1);

  useEffect(() => {
    setImeiNote(initialImeiNote ?? '');
    setNote('');
    setRestockQty(1);
    setDeductKind('sale');
    setTransferQty(1);
  }, [variant.id, initialImeiNote, mode]);

  const siblingVariants = useMemo(() => {
    return allVariants
      .filter((item) => item.model === variant.model && item.id !== variant.id)
      .sort((a, b) => {
        const gbDiff = parseStorageToGb(a.storage) - parseStorageToGb(b.storage);
        if (gbDiff !== 0) {
          return gbDiff;
        }
        if (b.quantity !== a.quantity) {
          return b.quantity - a.quantity;
        }
        return a.colorName.localeCompare(b.colorName, 'tr-TR');
      });
  }, [allVariants, variant.id, variant.model]);

  const safeRestockQty = Math.max(1, Math.min(999, Math.floor(restockQty) || 1));
  const safeTransferQty = Math.max(
    1,
    Math.min(Math.max(1, variant.quantity), Math.floor(transferQty) || 1)
  );
  const projectedQty =
    mode === 'sale'
      ? Math.max(0, variant.quantity - (deductKind === 'transfer' ? safeTransferQty : 1))
      : mode === 'restock'
        ? variant.quantity + safeRestockQty
        : variant.quantity;

  const isOutOfStock = variant.quantity <= 0;
  const cleanImeiDigits = imeiNote.trim().replace(/[\s-]/g, '');
  const showImeiLengthHint =
    cleanImeiDigits.length > 0 && !/^\d{15}$/.test(cleanImeiDigits);

  const handleSaleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isOutOfStock || isSubmitting) {
      return;
    }
    const cleanNote = note.trim() || undefined;
    if (deductKind === 'transfer' && onConfirmTransfer) {
      onConfirmTransfer(safeTransferQty, cleanNote);
      return;
    }
    const cleanImei = cleanImeiDigits || undefined;
    onConfirmSale(cleanImei, cleanNote);
  };

  const handleRestockSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting || safeRestockQty < 1) {
      return;
    }
    const cleanNote = note.trim() || undefined;
    onConfirmRestock(safeRestockQty, cleanNote);
  };

  const modeHeader =
    mode === 'sale'
      ? deductKind === 'transfer'
        ? {
            title: 'Şube Sevki (-)',
            badgeClass: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300',
            icon: <Truck className="h-4 w-4" />,
          }
        : {
            title: 'Satış Onayı (-1)',
            badgeClass: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
            icon: <ShoppingBag className="h-4 w-4" />,
          }
      : mode === 'restock'
        ? {
            title: 'Stok Girişi (+)',
            badgeClass:
              'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
            icon: <PackagePlus className="h-4 w-4" />,
          }
        : {
            title: 'Stok Sorgulama',
            badgeClass: 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300',
            icon: <Search className="h-4 w-4" />,
          };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Barkod eşleşme sonucu"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#131A2A] text-slate-900 dark:text-slate-50 shadow-2xl border border-slate-200 dark:border-slate-800 animate-sheet-up pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 bg-white/95 dark:bg-[#131A2A]/95 backdrop-blur-md px-5 pt-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="mx-auto mb-2.5 h-1.5 w-11 rounded-full bg-slate-300 dark:bg-slate-700 sm:hidden" />
          <div className="flex items-center justify-between gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${modeHeader.badgeClass}`}
            >
              {modeHeader.icon}
              {modeHeader.title}
            </span>

            <button
              type="button"
              onClick={onClose}
              aria-label="Sonuç panelini kapat"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 active:scale-95"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {/* Eşleşen Cihaz Kartı */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-[#1B2438]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-[#1428A0]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#1428A0] dark:bg-blue-500/20 dark:text-blue-300">
                {variant.series}
              </span>
              <span className="rounded-full bg-slate-200/80 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                {variant.storage}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700">
                <span
                  className="h-3 w-3 rounded-full border border-black/15 dark:border-white/25"
                  style={{ backgroundColor: variant.colorHex }}
                />
                {variant.colorName}
              </span>
            </div>

            <h2 className="mt-2.5 text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {variant.model}
            </h2>

            {(variant.teknosaPrice !== undefined || mode === 'lookup') && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {variant.teknosaPrice !== undefined && variant.teknosaPrice > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-extrabold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300 tabular-nums">
                    <Tag className="h-3 w-3" />
                    Teknosa: {formatTryPrice(variant.teknosaPrice)}
                  </span>
                )}
                <a
                  href={
                    sanitizeTeknosaUrl(variant.teknosaUrl) ??
                    buildTeknosaSearchUrl(variant.model, variant.storage)
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-0.5 text-[11px] font-bold text-orange-700 ring-1 ring-orange-200/80 dark:bg-orange-500/15 dark:text-orange-300 dark:ring-orange-500/30"
                >
                  <span>Teknosa&apos;da Bak</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}

            {(variant.skuCode || scannedBarcode) && (
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                {variant.skuCode && (
                  <span className="font-mono font-medium">SKU: {variant.skuCode}</span>
                )}
                {scannedBarcode && (
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Barcode className="h-3.5 w-3.5" />
                    {scannedBarcode}
                  </span>
                )}
              </div>
            )}

            {/* Stok Önizleme */}
            <div className="mt-4 rounded-xl bg-white p-3 ring-1 ring-slate-200/80 dark:bg-[#131A2A] dark:ring-slate-700/80">
              {mode === 'lookup' ? (
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Mevcut Stand Stoğu
                    </p>
                    <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                      {variant.quantity}{' '}
                      <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                        adet
                      </span>
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${getStockBadgeClasses(variant.quantity, variant.minStock)}`}
                  >
                    {variant.quantity <= 0
                      ? 'Stok Tükendi'
                      : variant.quantity <= variant.minStock
                        ? 'Kritik Stok'
                        : 'Stokta Var'}
                  </span>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Mevcut Stok
                    </p>
                    <p className="text-xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                      {variant.quantity} adet
                    </p>
                  </div>

                  <ArrowRight className="h-5 w-5 shrink-0 text-slate-400" />

                  <div className="text-right">
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      İşlem Sonrası
                    </p>
                    <p
                      className={`text-xl font-extrabold tabular-nums ${
                        mode === 'sale'
                          ? isOutOfStock
                            ? 'text-rose-600 dark:text-rose-400'
                            : projectedQty <= variant.minStock
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {projectedQty} adet
                    </p>
                  </div>
                </div>
              )}

              {mode === 'sale' && !isOutOfStock && projectedQty <= variant.minStock && (
                <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  {projectedQty === 0
                    ? 'Bu satışla standdaki son adet tükenecek.'
                    : `İşlem sonrası kritik stok (${variant.minStock} adet ve altı) seviyesine düşecek.`}
                </p>
              )}
            </div>
          </div>

          {/* SATIŞ / SEVK MODU FORMU */}
          {mode === 'sale' && (
            <form onSubmit={handleSaleSubmit} className="space-y-3.5">
              {onConfirmTransfer && (
                <div
                  role="group"
                  aria-label="İşlem türü seçimi"
                  className="grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1 dark:bg-[#1B2438]"
                >
                  <button
                    type="button"
                    aria-pressed={deductKind === 'sale'}
                    onClick={() => setDeductKind('sale')}
                    className={`min-h-[38px] rounded-xl text-xs font-extrabold transition ${
                      deductKind === 'sale'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Satış (-1)
                  </button>
                  <button
                    type="button"
                    aria-pressed={deductKind === 'transfer'}
                    onClick={() => setDeductKind('transfer')}
                    className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition ${
                      deductKind === 'transfer'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Truck className="h-3.5 w-3.5" />
                    <span>Sevk (Transfer)</span>
                  </button>
                </div>
              )}

              {isOutOfStock && (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {deductKind === 'transfer' ? 'Stok 0 — Sevk yapılamaz' : 'Stok 0 — Satış yapılamaz'}
                  </div>
                  <button
                    type="button"
                    onClick={() => onSwitchMode('restock')}
                    className="shrink-0 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-rose-700"
                  >
                    Stok Ekle
                  </button>
                </div>
              )}

              {deductKind === 'sale' ? (
                <>
                  <div>
                    <label
                      htmlFor="scan-sale-imei"
                      className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Smartphone className="h-3.5 w-3.5 text-slate-400" />
                        IMEI Notu (İsteğe Bağlı)
                      </span>
                      {initialImeiNote && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                          Okutulan IMEI eklendi
                        </span>
                      )}
                    </label>
                    <input
                      id="scan-sale-imei"
                      type="text"
                      inputMode="numeric"
                      value={imeiNote}
                      onChange={(e) => setImeiNote(e.target.value)}
                      placeholder="Örn: 354812091234567"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1428A0] focus:outline-none focus:ring-2 focus:ring-[#1428A0]/20 dark:border-slate-700 dark:bg-[#1B2438] dark:text-white dark:placeholder:text-slate-500"
                    />
                    {showImeiLengthHint && (
                      <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                        Bilgi: Standart IMEI numarası 15 hanedir ({cleanImeiDigits.length} hane girildi).
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="scan-sale-note"
                      className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300"
                    >
                      Satış Notu (İsteğe Bağlı)
                    </label>
                    <input
                      id="scan-sale-note"
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Örn: Kasko ile satıldı"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1428A0] focus:outline-none focus:ring-2 focus:ring-[#1428A0]/20 dark:border-slate-700 dark:bg-[#1B2438] dark:text-white dark:placeholder:text-slate-500"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-indigo-200/80 bg-indigo-50/70 px-3.5 py-2.5 dark:border-indigo-500/30 dark:bg-indigo-500/10">
                    <div>
                      <p className="text-xs font-extrabold text-indigo-900 dark:text-indigo-200">
                        Sevk Adedi
                      </p>
                      <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300/80">
                        Satış sayısına ve prime işlenmez
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isOutOfStock}
                        onClick={() => setTransferQty((q) => Math.max(1, q - 1))}
                        aria-label="Sevk adedini azalt"
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-200 bg-white text-slate-700 dark:border-indigo-500/30 dark:bg-[#131A2A] dark:text-slate-200"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={Math.max(1, variant.quantity)}
                        inputMode="numeric"
                        aria-label="Tarayıcı sevk adedi"
                        value={safeTransferQty}
                        onChange={(e) => {
                          const val = sanitizeNonNegativeInt(e.target.value, 1);
                          setTransferQty(
                            Math.max(1, Math.min(Math.max(1, variant.quantity), val || 1))
                          );
                        }}
                        className="h-9 w-14 rounded-xl border border-indigo-200 bg-white text-center text-sm font-extrabold tabular-nums dark:border-indigo-500/30 dark:bg-[#131A2A]"
                      />
                      <button
                        type="button"
                        disabled={isOutOfStock}
                        onClick={() =>
                          setTransferQty((q) => Math.min(Math.max(1, variant.quantity), q + 1))
                        }
                        aria-label="Sevk adedini artır"
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-200 bg-white text-slate-700 dark:border-indigo-500/30 dark:bg-[#131A2A] dark:text-slate-200"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="scan-transfer-note"
                      className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300"
                    >
                      Hedef Mağaza / Sevk Notu (İsteğe Bağlı)
                    </label>
                    <input
                      id="scan-transfer-note"
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Örn: İstinyePark şube sevki"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 dark:border-slate-700 dark:bg-[#1B2438] dark:text-white dark:placeholder:text-slate-500"
                    />
                  </div>
                </>
              )}

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[48px] rounded-2xl border border-slate-200 bg-slate-100 px-4 text-sm font-bold text-slate-700 transition hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 active:scale-[0.98]"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={isOutOfStock || isSubmitting}
                  className={`min-h-[48px] flex-1 inline-flex items-center justify-center gap-2 rounded-2xl px-5 text-sm font-bold text-white shadow-lg transition disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 disabled:shadow-none dark:disabled:bg-slate-800 dark:disabled:text-slate-500 active:scale-[0.98] ${
                    deductKind === 'transfer'
                      ? 'bg-indigo-600 shadow-indigo-600/20 hover:bg-indigo-700'
                      : 'bg-rose-600 shadow-rose-600/20 hover:bg-rose-700'
                  }`}
                >
                  {deductKind === 'transfer' ? (
                    <Truck className="h-4 w-4" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  {isOutOfStock
                    ? deductKind === 'transfer'
                      ? 'Stok 0 — Sevk yapılamaz'
                      : 'Stok 0 — Satış yapılamaz'
                    : isSubmitting
                      ? 'Kaydediliyor...'
                      : deductKind === 'transfer'
                        ? `Sevki Onayla (-${safeTransferQty})`
                        : 'Satışı Onayla (-1)'}
                </button>
              </div>
            </form>
          )}

          {/* STOK GİRİŞİ FORMU */}
          {mode === 'restock' && (
            <form onSubmit={handleRestockSubmit} className="space-y-3.5">
              <div>
                <p className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Eklenecek Adet
                </p>

                <div className="grid grid-cols-4 gap-2">
                  {RESTOCK_CHIPS.map((chipQty) => {
                    const active = safeRestockQty === chipQty;
                    return (
                      <button
                        key={chipQty}
                        type="button"
                        onClick={() => setRestockQty(chipQty)}
                        className={`min-h-[42px] rounded-xl text-sm font-extrabold tabular-nums transition active:scale-95 ${
                          active
                            ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-500/30'
                            : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B2438] dark:text-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        +{chipQty}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRestockQty((prev) => Math.max(1, prev - 1))}
                    aria-label="Adedi azalt"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B2438] dark:text-slate-200 active:scale-95"
                  >
                    <Minus className="h-4 w-4" />
                  </button>

                  <input
                    type="number"
                    min={1}
                    max={999}
                    inputMode="numeric"
                    value={restockQty}
                    onChange={(e) => {
                      const val = sanitizeNonNegativeInt(e.target.value, 1);
                      setRestockQty(Math.max(1, Math.min(999, val)));
                    }}
                    aria-label="Eklenecek stok miktarı"
                    className="h-11 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-center text-base font-extrabold tabular-nums text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-[#1B2438] dark:text-white"
                  />

                  <button
                    type="button"
                    onClick={() => setRestockQty((prev) => Math.min(999, prev + 1))}
                    aria-label="Adedi artır"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B2438] dark:text-slate-200 active:scale-95"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="scan-restock-note"
                  className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  Sevkiyat / Giriş Notu (İsteğe Bağlı)
                </label>
                <input
                  id="scan-restock-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Örn: Sabah sevkiyatı"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-[#1B2438] dark:text-white dark:placeholder:text-slate-500"
                />
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[48px] rounded-2xl border border-slate-200 bg-slate-100 px-4 text-sm font-bold text-slate-700 transition hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 active:scale-[0.98]"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || safeRestockQty < 1}
                  className="min-h-[48px] flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 text-sm font-bold text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60 active:scale-[0.98]"
                >
                  <PackagePlus className="h-4 w-4" />
                  {isSubmitting ? 'Ekleniyor...' : `Stoğa Ekle (+${safeRestockQty})`}
                </button>
              </div>
            </form>
          )}

          {/* SORGULA MODU — DİĞER RENK VE KAPASİTELER */}
          {mode === 'lookup' && (
            <div className="space-y-4">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {variant.model} • Diğer Renk & Kapasiteler
                  </h3>
                  <span className="text-xs font-semibold text-slate-400 tabular-nums">
                    {siblingVariants.length} seçenek
                  </span>
                </div>

                {siblingVariants.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-slate-200 px-3.5 py-3 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                    Bu model için kayıtlı başka renk veya kapasite bulunmuyor.
                  </p>
                ) : (
                  <div className="max-h-48 space-y-1.5 overflow-y-auto pr-0.5">
                    {siblingVariants.map((sib) => (
                      <div
                        key={sib.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2 dark:border-slate-800 dark:bg-[#1B2438]"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15 dark:border-white/25"
                            style={{ backgroundColor: sib.colorHex }}
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">
                              {sib.colorName}
                            </p>
                            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              {sib.storage}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-extrabold tabular-nums ${getStockBadgeClasses(sib.quantity, sib.minStock)}`}
                        >
                          {sib.quantity} adet
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => onSwitchMode('sale')}
                  className="min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-2xl bg-rose-600 px-4 text-sm font-bold text-white shadow-md shadow-rose-600/20 transition hover:bg-rose-700 active:scale-[0.98]"
                >
                  <ShoppingBag className="h-4 w-4" />
                  Satış Yap (-1)
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchMode('restock')}
                  className="min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-4 text-sm font-bold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700 active:scale-[0.98]"
                >
                  <PackagePlus className="h-4 w-4" />
                  Stok Ekle
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
