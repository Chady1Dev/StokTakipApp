import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, Minus, Plus, Search, X } from 'lucide-react';
import type { SeriesName, StockVariant } from '../../types/inventory';
import { useInventory } from '../../store/InventoryContext';
import { SAMSUNG_COLOR_PRESETS, normalizeTurkish, resolveColorHex } from '../../utils/colors';
import { inferSeriesFromModel } from '../../utils/noteParser';
import { sanitizeNonNegativeInt } from '../../utils/validation';
import { ACTIVE_SERIES, SAMSUNG_MODEL_CATALOG, getModelDedupeKey } from '../../data/samsungCatalog';
import { CRITICAL_STOCK_THRESHOLD } from '../../data/seedData';
import { HorizontalScrollStrip } from '../common/HorizontalScrollStrip';

export interface AddVariantSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

const STORAGE_OPTIONS = ['128 GB', '256 GB', '512 GB', '1 TB'];

export function AddVariantSheet({ isOpen, onClose }: AddVariantSheetProps) {
  const { variants, addVariant, findVariantByKey, adjustStock } = useInventory();

  const [series, setSeries] = useState<SeriesName>('S Serisi');
  const [model, setModel] = useState('');
  const [storage, setStorage] = useState('256 GB');
  const [colorName, setColorName] = useState('Siyah');
  const [skuCode, setSkuCode] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [minStock, setMinStock] = useState(CRITICAL_STOCK_THRESHOLD);
  const [error, setError] = useState('');
  const [submittedDuplicate, setSubmittedDuplicate] = useState<StockVariant | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSeries('S Serisi');
      setModel('');
      setStorage('256 GB');
      setColorName('Siyah');
      setSkuCode('');
      setQuantity(1);
      setMinStock(CRITICAL_STOCK_THRESHOLD);
      setError('');
      setSubmittedDuplicate(null);
      setSubmitting(false);
    }
  }, [isOpen]);

  useEffect(() => {
    setSubmittedDuplicate(null);
  }, [model, storage, colorName]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const catalogModelsForSeries = SAMSUNG_MODEL_CATALOG[series] ?? [];

  const visibleCatalogModels = useMemo(() => {
    const query = normalizeTurkish(model);
    if (!query || catalogModelsForSeries.some((m) => normalizeTurkish(m) === query)) {
      return catalogModelsForSeries;
    }
    const filtered = catalogModelsForSeries.filter((m) => normalizeTurkish(m).includes(query));
    return filtered.length > 0 ? filtered : catalogModelsForSeries;
  }, [catalogModelsForSeries, model]);

  const liveDuplicate = useMemo(() => {
    const cleanModel = model.trim();
    const cleanStorage = storage.trim();
    const cleanColor = colorName.trim();
    if (!cleanModel || !cleanStorage || !cleanColor) {
      return null;
    }
    return findVariantByKey(cleanModel, cleanStorage, cleanColor) ?? null;
  }, [findVariantByKey, model, storage, colorName]);

  const matchedDuplicate = submittedDuplicate ?? liveDuplicate;
  const existingModelName = useMemo(() => {
    const cleanModel = model.trim();
    if (!cleanModel) {
      return null;
    }
    const key = getModelDedupeKey(cleanModel);
    const matched = variants.find((v) => getModelDedupeKey(v.model) === key);
    return matched?.model ?? null;
  }, [model, variants]);
  const parsedQty = sanitizeNonNegativeInt(quantity, 0);
  const addAmountToExisting = Math.max(1, parsedQty);

  if (!isOpen) {
    return null;
  }

  const handleSelectSeries = (nextSeries: SeriesName) => {
    setSeries(nextSeries);
    setModel('');
  };

  const handleModelChange = (val: string) => {
    setModel(val);
    if (val.trim()) {
      setSeries(inferSeriesFromModel(val));
    }
  };

  const handleAddToExisting = async () => {
    if (!matchedDuplicate || submitting) {
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const saved = await adjustStock(matchedDuplicate.id, addAmountToExisting, 'restock', {
        note: 'Hızlı Ekle üzerinden mevcut stoğa eklendi',
      });
      if (!saved) {
        setError('İşlem kaydedilemedi. Tekrar denemeden önce stok adedini kontrol edin.');
        return;
      }
      onClose();
    } catch {
      setError('Mevcut stoğa eklenirken bir sorun oluştu.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanModel = model.trim();
    const cleanStorage = storage.trim();
    const cleanColor = colorName.trim();

    if (!cleanModel || !cleanStorage || !cleanColor) {
      setError('Lütfen model, hafıza ve renk alanlarını doldurun.');
      return;
    }

    const safeQty = sanitizeNonNegativeInt(quantity, 0);
    const safeMinStock = sanitizeNonNegativeInt(minStock, CRITICAL_STOCK_THRESHOLD);

    setError('');
    setSubmitting(true);
    try {
      const result = await addVariant({
        series,
        model: cleanModel,
        storage: cleanStorage,
        colorName: cleanColor,
        colorHex: resolveColorHex(cleanColor),
        skuCode: skuCode.trim() || undefined,
        quantity: safeQty,
        minStock: safeMinStock,
        barcodes: [],
      });
      if (result.status === 'duplicate') {
        setSubmittedDuplicate(result.existing);
        return;
      }
      if (result.status === 'failed') {
        setError(result.error);
        return;
      }
      onClose();
    } catch {
      setError('Varyant eklenirken bir sorun oluştu.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Yeni varyant ekle"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl bg-white dark:bg-[#131A2A] border-t border-slate-200 dark:border-slate-800 px-5 pt-3 pb-6 pb-safe shadow-2xl animate-sheet-up"
      >
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3" />

        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-50">
              Yeni Cihaz Varyantı Ekle
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Model, kapasite, renk ve başlangıç stoğunu belirleyin.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="min-w-[42px] min-h-[42px] rounded-full bg-slate-100 dark:bg-[#1B2438] text-slate-600 dark:text-slate-300 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          {/* Seri Seçimi */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Seri
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ACTIVE_SERIES.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => handleSelectSeries(opt)}
                  className={`min-h-[38px] px-3 rounded-full text-xs font-bold transition-colors ${
                    series === opt
                      ? 'bg-[#1428A0] dark:bg-[#2962FF] text-white'
                      : 'bg-slate-100 dark:bg-[#1B2438] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          {/* Model Seçimi / Özel */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Model ({catalogModelsForSeries.length} hazır model)
              </label>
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
            {visibleCatalogModels.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-2 max-h-36 overflow-y-auto pr-1">
                {visibleCatalogModels.map((pick) => (
                  <button
                    key={pick}
                    type="button"
                    onClick={() => setModel(pick)}
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-bold transition-colors ${
                      model === pick
                        ? 'bg-[#E8ECFA] dark:bg-blue-500/20 text-[#1428A0] dark:text-blue-300 ring-1 ring-[#1428A0]/30 dark:ring-blue-400/40'
                        : 'bg-slate-100 dark:bg-[#1B2438] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {pick}
                  </button>
                ))}
              </div>
            )}
            <div className="p-[2px] rounded-2xl bg-gradient-to-r from-[#2563EB] via-[#8B5CF6] to-[#EC4899] shadow-sm shadow-indigo-500/20">
              <div className="relative flex items-center rounded-[14px] bg-white dark:bg-[#131A2A]">
                <Search className="w-4 h-4 text-[#2563EB] dark:text-blue-400 absolute left-3.5 pointer-events-none" />
                <input
                  type="text"
                  value={model}
                  onChange={(e) => handleModelChange(e.target.value)}
                  placeholder="Model ara veya yeni model adı yazın..."
                  className="w-full min-h-[42px] pl-10 pr-3.5 rounded-[14px] bg-transparent text-sm font-bold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                />
              </div>
            </div>
            {existingModelName && !matchedDuplicate && (
              <p className="mt-1.5 rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-200/80 dark:border-blue-500/30 px-2.5 py-1.5 text-[11px] font-bold text-[#1428A0] dark:text-blue-300">
                Bu model stokta kayıtlı ({existingModelName}) — mevcut modele yeni seçenek olarak eklenecek
              </p>
            )}
          </div>

          {/* Kapasite */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Depolama
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {STORAGE_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setStorage(opt)}
                  className={`min-h-[42px] rounded-xl text-xs font-extrabold transition-colors ${
                    storage === opt
                      ? 'bg-[#1428A0] dark:bg-[#2962FF] text-white'
                      : 'bg-slate-100 dark:bg-[#1B2438] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          {/* Renk Seçimi */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Renk
            </label>
            <HorizontalScrollStrip className="flex items-center gap-1.5 pb-1.5">
              {SAMSUNG_COLOR_PRESETS.map((preset) => {
                const active = colorName.toLocaleLowerCase('tr-TR') === preset.name.toLocaleLowerCase('tr-TR');
                return (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => setColorName(preset.name)}
                    className={`min-h-[42px] px-3 rounded-full text-xs font-bold shrink-0 flex items-center gap-1.5 border ${
                      active
                        ? 'border-[#1428A0] dark:border-blue-400 bg-[#E8ECFA]/60 dark:bg-blue-500/20 text-slate-900 dark:text-white'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2438] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full ring-1 ring-black/15 dark:ring-white/20 shrink-0"
                      style={{ backgroundColor: preset.hex }}
                    />
                    <span>{preset.name}</span>
                  </button>
                );
              })}
            </HorizontalScrollStrip>
            <div className="mt-1.5 flex items-center gap-2">
              <span
                className="w-8 h-8 rounded-full shrink-0 ring-1 ring-black/15 dark:ring-white/20"
                style={{ backgroundColor: resolveColorHex(colorName) }}
              />
              <input
                type="text"
                value={colorName}
                onChange={(e) => setColorName(e.target.value)}
                placeholder="Renk adı (ör. Açık Mavi)"
                className="flex-1 min-w-0 min-h-[42px] px-3.5 rounded-2xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 text-sm font-semibold"
              />
            </div>
          </div>

          {/* Başlangıç Adedi & Kritik Eşik */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Başlangıç Adedi
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(0, q - 1))}
                  aria-label="Adet azalt"
                  className="min-w-[42px] min-h-[42px] rounded-xl bg-slate-100 dark:bg-[#1B2438] flex items-center justify-center"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={quantity}
                  onChange={(e) => setQuantity(sanitizeNonNegativeInt(e.target.value, 0))}
                  className="w-full min-h-[42px] rounded-xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 text-center text-sm font-extrabold tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => setQuantity((q) => q + 1)}
                  aria-label="Adet artır"
                  className="min-w-[42px] min-h-[42px] rounded-xl bg-slate-100 dark:bg-[#1B2438] flex items-center justify-center"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Kritik Eşik
              </label>
              <input
                type="number"
                min={0}
                inputMode="numeric"
                value={minStock}
                onChange={(e) => setMinStock(sanitizeNonNegativeInt(e.target.value, 0))}
                className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 text-center text-sm font-extrabold tabular-nums"
              />
            </div>
          </div>

          {/* SKU Kodu */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              SKU Kodu (Opsiyonel)
            </label>
            <input
              type="text"
              value={skuCode}
              onChange={(e) => setSkuCode(e.target.value)}
              placeholder="SM-S948..."
              className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 text-xs font-mono"
            />
          </div>

          {matchedDuplicate && (
            <div
              role="alert"
              className="rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/40 p-3.5 space-y-2.5"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="min-w-0 text-xs">
                  <p className="font-extrabold text-amber-900 dark:text-amber-200">
                    Bu varyant zaten stokta mevcut!
                  </p>
                  <p className="mt-0.5 text-amber-800 dark:text-amber-300 font-semibold">
                    {matchedDuplicate.model} • {matchedDuplicate.storage} •{' '}
                    {matchedDuplicate.colorName} — Mevcut stok:{' '}
                    <strong className="tabular-nums">{matchedDuplicate.quantity} adet</strong>
                  </p>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleAddToExisting()}
                  className="flex-1 min-h-[42px] px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold active:scale-[0.98] transition-transform disabled:opacity-50"
                >
                  {submitting
                    ? 'Ekleniyor...'
                    : `Mevcut stoğa +${addAmountToExisting} ekle`}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={onClose}
                  className="min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#131A2A] border border-amber-300 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-bold"
                >
                  Vazgeç
                </button>
              </div>
            </div>
          )}

          {error && (
            <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[46px] rounded-2xl bg-[#1428A0] dark:bg-[#2962FF] text-white text-sm font-extrabold shadow-sm active:scale-[0.99] transition-transform disabled:opacity-50"
          >
            {submitting ? 'Ekleniyor...' : 'Varyantı Stoğa Ekle'}
          </button>
        </form>
      </div>
    </div>
  );
}
