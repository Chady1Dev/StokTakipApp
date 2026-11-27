import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  AlertCircle,
  Barcode,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flashlight,
  Layers,
  Link2,
  RefreshCw,
  ScanBarcode,
  Smartphone,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { DEMO_TEST_BARCODES } from '../../data/seedData';
import { useBarcodeScanner } from '../../hooks/useBarcodeScanner';
import { useInventory } from '../../store/InventoryContext';
import type {
  NewVariantInput,
  ScanMode,
  StockVariant,
} from '../../types/inventory';
import { classifyBarcode } from '../../utils/barcode';
import { playScanBeep, vibrateFeedback } from '../../utils/feedback';
import { BindBarcodeSheet } from './BindBarcodeSheet';
import { ImeiWarningBanner } from './ImeiWarningBanner';
import { ScanResultSheet } from './ScanResultSheet';

export interface ScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: ScanMode;
  bindTargetVariant?: StockVariant | null;
}

interface FloatingStatusBanner {
  id: number;
  tone: 'sale' | 'transfer' | 'restock' | 'success' | 'error' | 'info';
  title: string;
  detail: string;
}

interface ActiveScanResult {
  variant: StockVariant;
  barcode: string;
}

interface ImeiWarningState {
  imei: string;
  message?: string;
}

const DEMO_BUTTONS = [
  DEMO_TEST_BARCODES.knownUltraBlack,
  DEMO_TEST_BARCODES.knownS26Blue,
  DEMO_TEST_BARCODES.unknownNew,
  DEMO_TEST_BARCODES.sampleImei,
] as const;

export function ScannerModal({
  isOpen,
  onClose,
  initialMode = 'sale',
  bindTargetVariant = null,
}: ScannerModalProps) {
  const {
    variants,
    soundEnabled,
    toggleSound,
    adjustStock,
    findVariantByBarcode,
    bindBarcodeToVariant,
    addVariant,
  } = useInventory();

  const [mode, setMode] = useState<ScanMode>(initialMode);
  const [serialMode, setSerialMode] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [showDemoBar, setShowDemoBar] = useState(false);

  const [imeiWarning, setImeiWarning] = useState<ImeiWarningState | null>(null);
  const [pendingImeiNote, setPendingImeiNote] = useState<string | null>(null);
  const [activeResult, setActiveResult] = useState<ActiveScanResult | null>(null);
  const [unknownBarcode, setUnknownBarcode] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<FloatingStatusBanner | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isBindingTargetDone, setIsBindingTargetDone] = useState(false);

  const bannerTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const viewfinderRef = useRef<HTMLDivElement | null>(null);
  const isSerialSubmittingRef = useRef(false);

  const clearTimers = useCallback(() => {
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const showFloatingBanner = useCallback(
    (tone: FloatingStatusBanner['tone'], title: string, detail: string) => {
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
      setStatusBanner({
        id: Date.now(),
        tone,
        title,
        detail,
      });
      bannerTimerRef.current = window.setTimeout(() => {
        setStatusBanner(null);
        bannerTimerRef.current = null;
      }, 2800);
    },
    []
  );

  // Modal açıldığında veya kapanırken geçici durumları sıfırla
  useEffect(() => {
    if (!isOpen) {
      clearTimers();
      setPendingImeiNote(null);
      isSerialSubmittingRef.current = false;
      return;
    }
    setMode(initialMode);
    setSerialMode(false);
    setManualInput('');
    setImeiWarning(null);
    setPendingImeiNote(null);
    setActiveResult(null);
    setUnknownBarcode(null);
    setStatusBanner(null);
    setIsSubmitting(false);
    setIsBindingTargetDone(false);
    isSerialSubmittingRef.current = false;
  }, [isOpen, initialMode, bindTargetVariant?.id, clearTimers]);

  useEffect(() => {
    return () => {
      clearTimers();
    };
  }, [clearTimers]);

  const activeResultRef = useRef(activeResult);
  activeResultRef.current = activeResult;
  const unknownBarcodeRef = useRef(unknownBarcode);
  unknownBarcodeRef.current = unknownBarcode;
  const isBindingTargetDoneRef = useRef(isBindingTargetDone);
  isBindingTargetDoneRef.current = isBindingTargetDone;

  const processBarcode = useCallback(
    async (rawCode: string, source: 'camera' | 'manual' | 'demo') => {
      const trimmed = rawCode.trim();
      if (!trimmed) {
        return;
      }

      if (source === 'camera') {
        if (
          activeResultRef.current ||
          unknownBarcodeRef.current ||
          isBindingTargetDoneRef.current
        ) {
          return;
        }
      }

      const classification = classifyBarcode(trimmed);

      // 1. IMEI (15 hane Luhn) kontrolü
      if (classification.kind === 'imei') {
        if (soundEnabled) {
          playScanBeep('warning');
        }
        vibrateFeedback('error');
        setImeiWarning({
          imei: classification.normalized,
          message: classification.warning,
        });
        return;
      }

      setImeiWarning(null);

      // 2. Doğrudan belirli bir varyanta barkod bağlama modu
      if (bindTargetVariant) {
        if (classification.normalized.length < 4) {
          if (soundEnabled) {
            playScanBeep('warning');
          }
          showFloatingBanner(
            'error',
            'Geçersiz barkod',
            'En az 4 karakterli geçerli bir barkod okutun veya yazın.'
          );
          return;
        }

        setIsBindingTargetDone(true);
        await bindBarcodeToVariant(bindTargetVariant.id, classification.normalized);
        if (soundEnabled) {
          playScanBeep('success');
        }
        vibrateFeedback('double');
        showFloatingBanner(
          'success',
          'Barkod bağlandı!',
          `${classification.normalized} → ${bindTargetVariant.model} ${bindTargetVariant.storage} ${bindTargetVariant.colorName}`
        );

        closeTimerRef.current = window.setTimeout(() => {
          closeTimerRef.current = null;
          onClose();
        }, 900);
        return;
      }

      // 3. Normal tarama modu: mevcut varyantlarda ara
      const matched = findVariantByBarcode(classification.normalized);

      if (matched) {
        // Seri Mod açık ve Satış / Giriş modundayız -> onay sayfası açmadan direkt uygula
        if (serialMode && mode !== 'lookup') {
          if (isSerialSubmittingRef.current) {
            return;
          }
          if (mode === 'sale') {
            if (matched.quantity <= 0) {
              if (soundEnabled) {
                playScanBeep('error');
              }
              vibrateFeedback('error');
              showFloatingBanner(
                'error',
                `${matched.model} • ${matched.colorName}`,
                'Stok 0 — Satış yapılamaz'
              );
              return;
            }

            isSerialSubmittingRef.current = true;
            try {
              const attachedImei = pendingImeiNote ?? undefined;
              await adjustStock(matched.id, -1, 'sale', {
                barcodeUsed: classification.normalized,
                imeiNote: attachedImei,
              });
              if (attachedImei) {
                setPendingImeiNote(null);
              }
              if (soundEnabled) {
                playScanBeep('success');
              }
              vibrateFeedback('short');
              showFloatingBanner(
                'sale',
                `${matched.model} ${matched.storage} • ${matched.colorName}`,
                `Satış (-1) kaydedildi • Kalan stok: ${Math.max(0, matched.quantity - 1)}`
              );
            } finally {
              isSerialSubmittingRef.current = false;
            }
            return;
          }

          isSerialSubmittingRef.current = true;
          try {
            await adjustStock(matched.id, 1, 'restock', {
              barcodeUsed: classification.normalized,
            });
            if (soundEnabled) {
              playScanBeep('success');
            }
            vibrateFeedback('short');
            showFloatingBanner(
              'restock',
              `${matched.model} ${matched.storage} • ${matched.colorName}`,
              `Stok girişi (+1) • Yeni stok: ${matched.quantity + 1}`
            );
          } finally {
            isSerialSubmittingRef.current = false;
          }
          return;
        }

        // Seri Mod kapalı veya Sorgula modu -> detay/onay bottom sheet aç
        if (soundEnabled) {
          playScanBeep('success');
        }
        vibrateFeedback('short');
        setActiveResult({
          variant: matched,
          barcode: classification.normalized,
        });
        return;
      }

      // 4. Tanımsız barkod
      if (classification.normalized.length < 4) {
        if (soundEnabled) {
          playScanBeep('warning');
        }
        showFloatingBanner(
          'error',
          'Geçersiz barkod formatı',
          'Lütfen kutudaki 13 haneli EAN veya ürün barkodunu girin.'
        );
        return;
      }

      if (soundEnabled) {
        playScanBeep('warning');
      }
      vibrateFeedback('double');
      setUnknownBarcode(classification.normalized);
    },
    [
      adjustStock,
      bindBarcodeToVariant,
      bindTargetVariant,
      findVariantByBarcode,
      mode,
      onClose,
      pendingImeiNote,
      serialMode,
      showFloatingBanner,
      soundEnabled,
    ]
  );

  const handleCameraDetect = useCallback(
    (code: string) => {
      void processBarcode(code, 'camera');
    },
    [processBarcode]
  );

  const {
    videoRef,
    isStarting,
    cameraError,
    engine,
    torchSupported,
    torchOn,
    toggleTorch,
    restartCamera,
  } = useBarcodeScanner({
    enabled: isOpen,
    onDetect: handleCameraDetect,
    viewfinderRef,
    paddingRatio: 0.2,
  });

  // Escape tuşu desteği
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') {
        return;
      }
      if (activeResultRef.current) {
        setActiveResult(null);
        return;
      }
      if (unknownBarcodeRef.current) {
        setUnknownBarcode(null);
        return;
      }
      if (imeiWarning) {
        setImeiWarning(null);
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, imeiWarning, onClose]);

  const liveActiveVariant = useMemo(() => {
    if (!activeResult) {
      return null;
    }
    return (
      variants.find((v) => v.id === activeResult.variant.id) ??
      activeResult.variant
    );
  }, [activeResult, variants]);

  if (!isOpen) {
    return null;
  }

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    const value = manualInput.trim();
    if (!value) {
      return;
    }
    setManualInput('');
    void processBarcode(value, 'manual');
  };

  const handleAttachImeiToNextSale = (imei: string) => {
    setPendingImeiNote(imei);
    setImeiWarning(null);
    if (soundEnabled) {
      playScanBeep('success');
    }
    vibrateFeedback('short');
    showFloatingBanner(
      'info',
      'IMEI sonraki satışa eklendi',
      `Şimdi kutudaki 13 haneli EAN (8806...) barkodunu okutun.`
    );
  };

  const handleConfirmSale = async (imeiNote?: string, note?: string) => {
    if (!liveActiveVariant || liveActiveVariant.quantity <= 0 || isSubmitting) {
      return;
    }
    setIsSubmitting(true);
    try {
      await adjustStock(liveActiveVariant.id, -1, 'sale', {
        barcodeUsed: activeResult?.barcode,
        imeiNote,
        note,
      });
      if (pendingImeiNote && imeiNote === pendingImeiNote) {
        setPendingImeiNote(null);
      }
      if (soundEnabled) {
        playScanBeep('success');
      }
      vibrateFeedback('double');
      const remaining = Math.max(0, liveActiveVariant.quantity - 1);
      setActiveResult(null);
      showFloatingBanner(
        'sale',
        `${liveActiveVariant.model} ${liveActiveVariant.colorName}`,
        `Satış (-1) onaylandı • Kalan stok: ${remaining}`
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmTransfer = async (qty: number, note?: string) => {
    if (!liveActiveVariant || liveActiveVariant.quantity <= 0 || qty < 1 || isSubmitting) {
      return;
    }
    const safeQty = Math.min(liveActiveVariant.quantity, Math.floor(qty));
    setIsSubmitting(true);
    try {
      await adjustStock(liveActiveVariant.id, -safeQty, 'transfer', {
        barcodeUsed: activeResult?.barcode,
        note,
      });
      if (soundEnabled) {
        playScanBeep('success');
      }
      vibrateFeedback('double');
      const remaining = Math.max(0, liveActiveVariant.quantity - safeQty);
      setActiveResult(null);
      showFloatingBanner(
        'transfer',
        `${liveActiveVariant.model} ${liveActiveVariant.colorName}`,
        `Sevk (-${safeQty}) kaydedildi • Kalan stok: ${remaining}`
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmRestock = async (qty: number, note?: string) => {
    if (!liveActiveVariant || qty < 1 || isSubmitting) {
      return;
    }
    setIsSubmitting(true);
    try {
      await adjustStock(liveActiveVariant.id, qty, 'restock', {
        barcodeUsed: activeResult?.barcode,
        note,
      });
      if (soundEnabled) {
        playScanBeep('success');
      }
      vibrateFeedback('double');
      const nextQty = liveActiveVariant.quantity + qty;
      setActiveResult(null);
      showFloatingBanner(
        'restock',
        `${liveActiveVariant.model} ${liveActiveVariant.colorName}`,
        `+${qty} adet eklendi • Yeni stok: ${nextQty}`
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBindExisting = async (variant: StockVariant) => {
    if (!unknownBarcode) {
      return;
    }
    const targetBarcode = unknownBarcode;
    await bindBarcodeToVariant(variant.id, targetBarcode);
    if (soundEnabled) {
      playScanBeep('success');
    }
    vibrateFeedback('short');
    setUnknownBarcode(null);
    setActiveResult({
      variant: {
        ...variant,
        barcodes: variant.barcodes.includes(targetBarcode)
          ? variant.barcodes
          : [...variant.barcodes, targetBarcode],
      },
      barcode: targetBarcode,
    });
  };

  const handleCreateNew = async (input: NewVariantInput) => {
    if (!unknownBarcode) {
      return;
    }
    const targetBarcode = unknownBarcode;
    const mergedBarcodes = Array.from(
      new Set([...(input.barcodes ?? []), targetBarcode])
    );
    const result = await addVariant({
      ...input,
      barcodes: mergedBarcodes,
    });

    if (result.status === 'duplicate') {
      await bindBarcodeToVariant(result.existing.id, targetBarcode);
      if (soundEnabled) {
        playScanBeep('success');
      }
      vibrateFeedback('short');
      setUnknownBarcode(null);
      setActiveResult({
        variant: {
          ...result.existing,
          barcodes: result.existing.barcodes.includes(targetBarcode)
            ? result.existing.barcodes
            : [...result.existing.barcodes, targetBarcode],
        },
        barcode: targetBarcode,
      });
      showFloatingBanner(
        'info',
        `${result.existing.model} ${result.existing.storage} ${result.existing.colorName}`,
        'Bu varyant zaten mevcut — barkod mevcut ürüne bağlandı'
      );
      return;
    }

    const created = result.variant;
    if (soundEnabled) {
      playScanBeep('success');
    }
    vibrateFeedback('double');
    setUnknownBarcode(null);
    showFloatingBanner(
      'success',
      `${created.model} ${created.storage} ${created.colorName}`,
      `Yeni ürün oluşturuldu ve barkod bağlandı (${created.quantity} adet)`
    );
  };

  const cornerBorderClass = bindTargetVariant
    ? 'border-indigo-400'
    : mode === 'sale'
      ? 'border-rose-400'
      : mode === 'restock'
        ? 'border-emerald-400'
        : 'border-blue-400';

  const laserGradientClass = bindTargetVariant
    ? 'from-transparent via-indigo-400 to-transparent shadow-[0_0_12px_rgba(129,140,248,0.85)]'
    : mode === 'sale'
      ? 'from-transparent via-rose-400 to-transparent shadow-[0_0_12px_rgba(251,113,133,0.85)]'
      : mode === 'restock'
        ? 'from-transparent via-emerald-400 to-transparent shadow-[0_0_12px_rgba(52,211,153,0.85)]'
        : 'from-transparent via-blue-400 to-transparent shadow-[0_0_12px_rgba(96,165,250,0.85)]';

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950 text-white"
      role="dialog"
      aria-modal="true"
      aria-label="Barkod tarayıcı"
    >
      <style>{`
        @keyframes scanner-laser-sweep {
          0%, 100% { top: 14%; opacity: 0.7; }
          50% { top: 84%; opacity: 1; }
        }
      `}</style>

      {/* Üst Kontrol Alanı */}
      <header className="relative z-20 shrink-0 bg-gradient-to-b from-slate-950 via-slate-950/90 to-slate-950/60 px-3.5 pt-safe pb-3 backdrop-blur-md border-b border-white/10">
        <div className="mx-auto max-w-2xl space-y-2.5 pt-2.5">
          {/* Başlık + Araç Butonları */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1428A0] text-white shadow-sm ring-1 ring-white/15">
                <ScanBarcode className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold tracking-tight text-white">
                  Barkod Okuyucu
                </p>
                <p className="truncate text-[11px] font-medium text-slate-400">
                  {engine === 'native'
                    ? 'Hızlı Motor: BarcodeDetector'
                    : engine === 'zxing'
                      ? 'Uyumlu Motor: ZXing'
                      : isStarting
                        ? 'Kamera hazırlanıyor...'
                        : 'Manuel & Test Desteği'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {!bindTargetVariant && (
                <button
                  type="button"
                  onClick={() => setSerialMode((prev) => !prev)}
                  aria-pressed={serialMode}
                  className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold transition active:scale-95 ${
                    serialMode
                      ? 'bg-amber-400 text-slate-950 shadow-sm shadow-amber-400/25'
                      : 'bg-white/10 text-slate-200 hover:bg-white/15 ring-1 ring-white/10'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>Seri Mod</span>
                </button>
              )}

              {torchSupported && (
                <button
                  type="button"
                  onClick={() => void toggleTorch()}
                  aria-pressed={torchOn}
                  aria-label={torchOn ? 'Flaşı kapat' : 'Flaşı aç'}
                  className={`flex h-9 items-center gap-1 rounded-xl px-2.5 text-xs font-bold transition active:scale-95 ${
                    torchOn
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-white/10 text-slate-200 hover:bg-white/15 ring-1 ring-white/10'
                  }`}
                >
                  <Flashlight className="h-4 w-4" />
                  <span className="hidden sm:inline">Flaş</span>
                </button>
              )}

              <button
                type="button"
                onClick={toggleSound}
                aria-pressed={soundEnabled}
                aria-label={soundEnabled ? 'Tarama sesini kapat' : 'Tarama sesini aç'}
                className={`flex h-9 w-9 items-center justify-center rounded-xl transition active:scale-95 ${
                  soundEnabled
                    ? 'bg-white/10 text-white hover:bg-white/15 ring-1 ring-white/10'
                    : 'bg-white/5 text-slate-400 hover:bg-white/10 ring-1 ring-white/10'
                }`}
              >
                {soundEnabled ? (
                  <Volume2 className="h-4 w-4" />
                ) : (
                  <VolumeX className="h-4 w-4" />
                )}
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Tarayıcıyı kapat"
                className="flex h-9 items-center gap-1 rounded-xl bg-white/10 px-2.5 text-xs font-bold text-white ring-1 ring-white/15 transition hover:bg-white/20 active:scale-95"
              >
                <X className="h-4 w-4" />
                <span className="hidden sm:inline">Kapat</span>
              </button>
            </div>
          </div>

          {/* Bağlama Modu Üst Banner'ı veya 3'lü Mod Seçici */}
          {bindTargetVariant ? (
            <div className="flex items-center gap-2.5 rounded-2xl border border-indigo-400/40 bg-indigo-500/20 px-3.5 py-2.5 text-xs font-bold text-indigo-100">
              <Link2 className="h-4 w-4 shrink-0 text-indigo-300" />
              <span className="leading-snug">
                Barkod Bağlama Modu: {bindTargetVariant.model}{' '}
                {bindTargetVariant.storage} {bindTargetVariant.colorName}
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-white/10 p-1 ring-1 ring-white/10">
              <button
                type="button"
                onClick={() => setMode('sale')}
                className={`min-h-[40px] rounded-xl px-2 text-xs font-extrabold transition active:scale-[0.98] ${
                  mode === 'sale'
                    ? 'bg-rose-500 text-white shadow-md shadow-rose-500/30'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Satış (-1)
              </button>
              <button
                type="button"
                onClick={() => setMode('restock')}
                className={`min-h-[40px] rounded-xl px-2 text-xs font-extrabold transition active:scale-[0.98] ${
                  mode === 'restock'
                    ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/30'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Giriş (+1)
              </button>
              <button
                type="button"
                onClick={() => setMode('lookup')}
                className={`min-h-[40px] rounded-xl px-2 text-xs font-extrabold transition active:scale-[0.98] ${
                  mode === 'lookup'
                    ? 'bg-blue-500 text-white shadow-md shadow-blue-500/30'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Sorgula
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Kamera ve Vizör Alanı */}
      <div className="relative flex-1 overflow-hidden bg-slate-950">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="absolute inset-0 h-full w-full object-cover"
        />

        {/* Karartma Vignette Katmanı */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/55 via-slate-950/20 to-slate-950/70" />

        {/* Merkez Vizör Çerçevesi */}
        {!cameraError && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6">
            <div
              ref={viewfinderRef}
              className="relative h-48 w-full max-w-xs sm:h-56 sm:max-w-sm rounded-2xl shadow-[0_0_0_9999px_rgba(2,6,23,0.55)]"
            >
              {/* Parlayan Köşe Çizgileri */}
              <span
                className={`absolute left-0 top-0 h-9 w-9 rounded-tl-2xl border-l-4 border-t-4 ${cornerBorderClass}`}
              />
              <span
                className={`absolute right-0 top-0 h-9 w-9 rounded-tr-2xl border-r-4 border-t-4 ${cornerBorderClass}`}
              />
              <span
                className={`absolute bottom-0 left-0 h-9 w-9 rounded-bl-2xl border-b-4 border-l-4 ${cornerBorderClass}`}
              />
              <span
                className={`absolute bottom-0 right-0 h-9 w-9 rounded-br-2xl border-b-4 border-r-4 ${cornerBorderClass}`}
              />

              {/* Hareketli Tarama Lazer Çizgisi */}
              <div
                className={`absolute left-3 right-3 h-0.5 rounded-full bg-gradient-to-r ${laserGradientClass}`}
                style={{ animation: 'scanner-laser-sweep 2.2s ease-in-out infinite' }}
              />
            </div>

            <p className="relative z-10 mt-4 rounded-full bg-slate-950/80 px-3.5 py-1.5 text-center text-xs font-semibold text-slate-200 backdrop-blur-md ring-1 ring-white/10">
              {isStarting
                ? 'Arka kamera başlatılıyor...'
                : '13 haneli EAN barkodunu hizalayın'}
            </p>
          </div>
        )}

        {/* Kamera Hatası / HTTPS Uyarı Kartı */}
        {cameraError && (
          <div className="absolute inset-0 flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-3xl border border-white/15 bg-slate-900/90 p-5 text-center shadow-2xl backdrop-blur-md">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/30">
                <Camera className="h-6 w-6" />
              </div>
              <h2 className="mt-3 text-base font-extrabold text-white">
                Kamera Görüntüsü Alınamadı
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                {cameraError}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={restartCamera}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-white/15 px-4 text-xs font-bold text-white ring-1 ring-white/15 transition hover:bg-white/25 active:scale-95"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Kamerayı Tekrar Dene
                </button>
                <button
                  type="button"
                  onClick={() => setShowDemoBar(true)}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#1428A0] px-4 text-xs font-bold text-white transition hover:bg-[#0F1F80] active:scale-95"
                >
                  <Barcode className="h-3.5 w-3.5" />
                  Test Kutusu Okut
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Üst Yüzen Bildirimler: Bekleyen IMEI, Seri Mod Sonucu, IMEI Uyarı Banner'ı */}
        <div className="pointer-events-none absolute inset-x-0 top-3 z-20 mx-auto flex w-full max-w-xl flex-col gap-2 px-3.5">
          {pendingImeiNote && (
            <div className="pointer-events-auto flex items-center justify-between gap-2 rounded-xl border border-amber-400/40 bg-amber-950/90 px-3 py-2 text-xs font-semibold text-amber-100 shadow-lg backdrop-blur-md">
              <span className="inline-flex items-center gap-1.5 truncate font-mono">
                <Smartphone className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                Sonraki satışa IMEI: {pendingImeiNote}
              </span>
              <button
                type="button"
                onClick={() => setPendingImeiNote(null)}
                aria-label="Bekleyen IMEI notunu kaldır"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-amber-200 hover:bg-amber-500/35"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {statusBanner && (
            <div
              role="status"
              className={`pointer-events-auto flex items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 shadow-xl backdrop-blur-md animate-sheet-up ${
                statusBanner.tone === 'error'
                  ? 'border-rose-400/50 bg-rose-950/92 text-rose-100'
                  : statusBanner.tone === 'sale'
                    ? 'border-rose-400/40 bg-slate-900/92 text-white'
                    : statusBanner.tone === 'transfer'
                      ? 'border-indigo-400/45 bg-indigo-950/92 text-indigo-50'
                      : statusBanner.tone === 'restock' || statusBanner.tone === 'success'
                        ? 'border-emerald-400/50 bg-emerald-950/92 text-emerald-50'
                        : 'border-blue-400/50 bg-slate-900/92 text-blue-50'
              }`}
            >
              {statusBanner.tone === 'error' ? (
                <AlertCircle className="h-5 w-5 shrink-0 text-rose-300" />
              ) : (
                <CheckCircle2
                  className={`h-5 w-5 shrink-0 ${
                    statusBanner.tone === 'sale'
                      ? 'text-rose-400'
                      : statusBanner.tone === 'transfer'
                        ? 'text-indigo-300'
                        : statusBanner.tone === 'info'
                          ? 'text-blue-400'
                          : 'text-emerald-400'
                  }`}
                />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-extrabold">
                  {statusBanner.title}
                </p>
                <p className="truncate text-[11px] opacity-90">
                  {statusBanner.detail}
                </p>
              </div>
            </div>
          )}

          {imeiWarning && (
            <div className="pointer-events-auto">
              <ImeiWarningBanner
                imei={imeiWarning.imei}
                message={imeiWarning.message}
                onAttachToNextSale={handleAttachImeiToNextSale}
                onDismiss={() => setImeiWarning(null)}
              />
            </div>
          )}
        </div>
      </div>

      {/* Alt Kontrol Çubuğu: Manuel Giriş ve Demo Hızlı Test */}
      <footer className="relative z-20 shrink-0 border-t border-white/10 bg-slate-950/95 px-3.5 pt-3 pb-safe backdrop-blur-md">
        <div className="mx-auto max-w-2xl space-y-2.5 pb-3">
          <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
            <div className="relative flex-1">
              <Barcode className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="Barkod no yazın (ör. 8806...)"
                aria-label="Manuel barkod numarası"
                className="h-11 w-full rounded-xl border border-white/15 bg-white/10 pl-9 pr-3 font-mono text-sm text-white placeholder:font-sans placeholder:text-slate-400 focus:border-blue-400 focus:bg-white/15 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="h-11 shrink-0 rounded-xl bg-[#1428A0] px-4 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#0F1F80] active:scale-95"
            >
              Ara / Onayla
            </button>
          </form>

          {/* Açılır Kapanır Test Kutusu Çubuğu */}
          <div>
            <button
              type="button"
              onClick={() => setShowDemoBar((prev) => !prev)}
              aria-expanded={showDemoBar}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-bold text-slate-300 transition hover:bg-white/10 hover:text-white"
            >
              <Barcode className="h-3.5 w-3.5 text-blue-400" />
              <span>Test Kutusu Okut</span>
              {showDemoBar ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5" />
              )}
            </button>

            {showDemoBar && (
              <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4 animate-fade-in">
                {DEMO_BUTTONS.map((demo) => (
                  <button
                    key={demo.code}
                    type="button"
                    onClick={() => void processBarcode(demo.code, 'demo')}
                    className="flex min-h-[42px] flex-col items-start justify-center rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5 text-left transition hover:bg-white/20 active:scale-[0.98]"
                  >
                    <span className="line-clamp-1 text-[11px] font-bold text-white">
                      {demo.label}
                    </span>
                    <span className="font-mono text-[10px] text-slate-300 tabular-nums">
                      {demo.code}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </footer>

      {/* Eşleşen Ürün Alt Sayfası */}
      {liveActiveVariant && activeResult && (
        <ScanResultSheet
          variant={liveActiveVariant}
          allVariants={variants}
          scannedBarcode={activeResult.barcode}
          mode={mode}
          initialImeiNote={pendingImeiNote ?? undefined}
          isSubmitting={isSubmitting}
          onConfirmSale={(imei, note) => void handleConfirmSale(imei, note)}
          onConfirmTransfer={(qty, note) => void handleConfirmTransfer(qty, note)}
          onConfirmRestock={(qty, note) => void handleConfirmRestock(qty, note)}
          onSwitchMode={setMode}
          onClose={() => setActiveResult(null)}
        />
      )}

      {/* Tanımsız Barkod Bağlama Alt Sayfası */}
      {unknownBarcode && (
        <BindBarcodeSheet
          barcode={unknownBarcode}
          variants={variants}
          mode={mode}
          onBindExisting={handleBindExisting}
          onCreateNew={handleCreateNew}
          onClose={() => setUnknownBarcode(null)}
        />
      )}
    </div>
  );
}
