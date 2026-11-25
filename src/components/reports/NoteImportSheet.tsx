import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardList, Sparkles, X } from 'lucide-react';
import { useInventory } from '../../store/InventoryContext';
import { parseStockNote } from '../../utils/noteParser';

export interface NoteImportSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

const MAX_NOTE_CHARS = 50_000;

const SAMPLE_S26_NOTE = `S 26 FE: Su yeşili / Siyah
S26: 11 açık mavi / 7 beyaz / 11 siyah / 13 mor
S26+ : 6 açık mavi / 2 siyah / 4 beyaz / 3 mor
S26 Ultra 256: 2 açık mavi / 5 siyah / 3 titanyum gri
S26 Ultra 512: 1 mor / 12 siyah / 4 beyaz / 0 açık mavi`;

export function NoteImportSheet({ isOpen, onClose }: NoteImportSheetProps) {
  const { bulkImportVariants } = useInventory();
  const [noteText, setNoteText] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [importing, setImporting] = useState(false);
  const [resultSummary, setResultSummary] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setResultSummary(null);
      setImporting(false);
      setConfirmReplace(false);
    }
  }, [isOpen]);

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

  const parsedItems = useMemo(() => parseStockNote(noteText), [noteText]);
  const needsCountTotal = useMemo(
    () => parsedItems.filter((item) => item.needsCount).length,
    [parsedItems]
  );

  if (!isOpen) {
    return null;
  }

  const handleImport = async () => {
    if (parsedItems.length === 0 || importing) {
      return;
    }
    if (importMode === 'replace' && !confirmReplace) {
      setConfirmReplace(true);
      return;
    }
    setImporting(true);
    try {
      const { added, updated } = await bulkImportVariants(parsedItems, importMode);
      setConfirmReplace(false);
      setResultSummary(
        `Aktarım tamamlandı: ${added} yeni varyant eklendi, ${updated} varyant güncellendi.`
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Notlardan toplu stok içe aktar"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl bg-white dark:bg-[#131A2A] border-t border-slate-200 dark:border-slate-800 px-5 pt-3 pb-6 pb-safe shadow-2xl animate-sheet-up"
      >
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3" />

        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-50">
              Notlardan Toplu İçe Aktar
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Google Keep veya WhatsApp sayım notunu aşağıya yapıştırın.
            </p>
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

        {/* Örnek Not Butonu */}
        <div className="mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setNoteText(SAMPLE_S26_NOTE);
              setResultSummary(null);
            }}
            className="min-h-[42px] px-3 rounded-xl bg-[#E8ECFA] dark:bg-blue-500/20 text-[#1428A0] dark:text-blue-300 text-xs font-extrabold inline-flex items-center gap-1.5 active:scale-95 transition-transform"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Örnek S26 Notunu Yapıştır</span>
          </button>

          {noteText && (
            <button
              type="button"
              onClick={() => {
                setNoteText('');
                setResultSummary(null);
              }}
              className="min-h-[42px] px-3 rounded-xl bg-slate-100 dark:bg-[#1B2438] text-slate-600 dark:text-slate-300 text-xs font-bold"
            >
              Temizle
            </button>
          )}
        </div>

        {/* Metin Alanı */}
        <textarea
          rows={5}
          maxLength={MAX_NOTE_CHARS}
          value={noteText}
          onChange={(e) => {
            setNoteText(e.target.value.slice(0, MAX_NOTE_CHARS));
            setResultSummary(null);
            setConfirmReplace(false);
          }}
          placeholder={`Örn:\nS26: 11 açık mavi / 7 beyaz / 11 siyah\nS26 Ultra 512: 1 mor / 12 siyah`}
          className="mt-2.5 w-full rounded-2xl bg-slate-50 dark:bg-[#0B0F1A] border border-slate-200 dark:border-slate-700 p-3 text-xs font-mono leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1428A0]/40"
        />

        {/* Ayrıştırma Önizlemesi */}
        <div className="mt-3">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h3 className="text-xs font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <ClipboardList className="w-4 h-4 text-[#1428A0] dark:text-[#60A5FA]" />
              <span>Önizleme ({parsedItems.length} varyant)</span>
            </h3>
            {needsCountTotal > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                <AlertTriangle className="w-3 h-3" />
                <span>{needsCountTotal} adetsiz satır</span>
              </span>
            )}
          </div>

          {parsedItems.length > 0 ? (
            <div className="max-h-52 overflow-y-auto rounded-2xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80 bg-slate-50/60 dark:bg-[#0B0F1A]/60">
              {parsedItems.map((item, idx) => (
                <div
                  key={`${item.model}-${item.storage}-${item.colorName}-${idx}`}
                  className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-4 h-4 rounded-full shrink-0 ring-1 ring-black/15 dark:ring-white/20"
                      style={{ backgroundColor: item.colorHex }}
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 dark:text-slate-100 truncate">
                        {item.model} • {item.colorName}
                      </p>
                      <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        {item.series} • {item.storage}
                      </p>
                    </div>
                  </div>

                  {item.needsCount ? (
                    <span className="px-2 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold shrink-0">
                      Adet yok (0)
                    </span>
                  ) : (
                    <span className="tabular-nums px-2.5 py-0.5 rounded-lg bg-white dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 font-extrabold text-slate-800 dark:text-slate-100 shrink-0">
                      {item.quantity} adet
                    </span>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl bg-slate-50 dark:bg-[#1B2438]/50 border border-dashed border-slate-200 dark:border-slate-700 p-4 text-center text-xs text-slate-500 dark:text-slate-400">
              Ayrıştırılacak not yapıştırdığınızda cihazlar burada listelenir.
            </div>
          )}
        </div>

        {/* Aktarım Modu */}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setImportMode('merge');
              setConfirmReplace(false);
            }}
            className={`min-h-[44px] px-3 rounded-2xl text-xs font-extrabold border text-center transition-colors ${
              importMode === 'merge'
                ? 'bg-[#E8ECFA] dark:bg-blue-500/20 border-[#1428A0] dark:border-blue-400 text-[#1428A0] dark:text-blue-200'
                : 'bg-slate-50 dark:bg-[#1B2438] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            Mevcut Stokla Birleştir
          </button>
          <button
            type="button"
            onClick={() => {
              setImportMode('replace');
              setConfirmReplace(false);
            }}
            className={`min-h-[44px] px-3 rounded-2xl text-xs font-extrabold border text-center transition-colors ${
              importMode === 'replace'
                ? 'bg-rose-50 dark:bg-rose-500/20 border-rose-500 text-rose-700 dark:text-rose-200'
                : 'bg-slate-50 dark:bg-[#1B2438] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            Listeyi Değiştir
          </button>
        </div>

        {confirmReplace && importMode === 'replace' && (
          <div className="mt-3 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 p-3 space-y-2">
            <p className="text-xs font-bold text-rose-800 dark:text-rose-200 text-center">
              Dikkat: Mevcut tüm mağaza stoğu bu listedeki {parsedItems.length} varyantla değiştirilecek. Onaylıyor musunuz?
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={importing}
                onClick={() => setConfirmReplace(false)}
                className="min-h-[40px] rounded-xl bg-white dark:bg-[#131A2A] text-slate-700 dark:text-slate-200 text-xs font-bold border border-slate-200 dark:border-slate-700"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={importing}
                onClick={() => void handleImport()}
                className="min-h-[40px] rounded-xl bg-rose-600 text-white text-xs font-extrabold disabled:opacity-50"
              >
                {importing ? 'Değiştiriliyor...' : 'Evet, Listeyi Değiştir'}
              </button>
            </div>
          </div>
        )}

        {resultSummary && (
          <div className="mt-3 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 px-3.5 py-2.5 flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{resultSummary}</span>
          </div>
        )}

        {!(confirmReplace && importMode === 'replace') && (
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => void handleImport()}
              disabled={parsedItems.length === 0 || importing}
              className="flex-1 min-h-[46px] rounded-2xl bg-[#1428A0] dark:bg-[#2962FF] text-white text-sm font-extrabold shadow-sm active:scale-[0.99] transition-transform disabled:opacity-45"
            >
              {importing ? 'Aktarılıyor...' : `Stoğa Aktar (${parsedItems.length})`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
