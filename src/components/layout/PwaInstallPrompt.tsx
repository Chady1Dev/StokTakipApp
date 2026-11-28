import { useEffect, useState } from 'react';
import { CheckCircle2, Download, ExternalLink, MoreVertical, Share, Smartphone, X } from 'lucide-react';
import {
  detectPwaBrowserKind,
  getDeferredInstallPrompt,
  initPwaInstallCapture,
  recordInstallDismiss,
  shouldAutoOpenInstallModal,
  subscribePwaInstall,
  triggerNativeInstallPrompt,
  type BeforeInstallPromptEvent,
  type PwaBrowserKind,
} from '../../utils/pwaInstall';
import { BrandLogo } from '../common/BrandLogo';

export function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() =>
    getDeferredInstallPrompt()
  );
  const [browserKind, setBrowserKind] = useState<PwaBrowserKind>(() => detectPwaBrowserKind());
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [installing, setInstalling] = useState<boolean>(false);

  const hasNativePrompt = Boolean(deferredPrompt);

  useEffect(() => {
    initPwaInstallCapture();

    const syncEnvironment = () => {
      const nextPrompt = getDeferredInstallPrompt();
      const nextKind = detectPwaBrowserKind();
      setDeferredPrompt(nextPrompt);
      setBrowserKind(nextKind);

      const eligible = nextKind !== 'standalone' && (nextKind !== 'desktop' || Boolean(nextPrompt));
      if (!eligible) {
        setIsModalOpen(false);
        return;
      }
      if (shouldAutoOpenInstallModal()) {
        setIsModalOpen(true);
      }
    };

    syncEnvironment();
    const unsubscribe = subscribePwaInstall(syncEnvironment);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncEnvironment();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    let mediaQuery: MediaQueryList | null = null;
    if (typeof window.matchMedia === 'function') {
      mediaQuery = window.matchMedia('(display-mode: standalone)');
      if (typeof mediaQuery.addEventListener === 'function') {
        mediaQuery.addEventListener('change', syncEnvironment);
      }
    }

    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', handleVisibility);
      if (mediaQuery && typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', syncEnvironment);
      }
    };
  }, []);

  if (browserKind === 'standalone') {
    return null;
  }
  if (browserKind === 'desktop' && !hasNativePrompt) {
    return null;
  }

  const handleDismissModal = () => {
    recordInstallDismiss();
    setIsModalOpen(false);
  };

  const handleInstallClick = async () => {
    if (installing) {
      return;
    }
    if (!hasNativePrompt) {
      setIsModalOpen(true);
      return;
    }
    setInstalling(true);
    try {
      const outcome = await triggerNativeInstallPrompt();
      if (outcome === 'accepted') {
        setIsModalOpen(false);
      } else if (outcome === 'dismissed') {
        recordInstallDismiss();
        setIsModalOpen(false);
      }
    } finally {
      setInstalling(false);
    }
  };

  return (
    <>
      {!isModalOpen && (
        <div className="bg-gradient-to-r from-[#10248F] to-[#1E46D6] text-white px-3 py-2 shadow-sm">
          <div className="max-w-md mx-auto flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <BrandLogo className="w-7 h-7 rounded-xl shrink-0 shadow-xs" />
              <div className="min-w-0">
                <p className="text-xs font-extrabold leading-tight truncate">
                  Samsung Stok&apos;u uygulama olarak yükle
                </p>
                <p className="text-[10px] font-medium text-blue-100 leading-tight truncate">
                  Tam ekran &amp; tek dokunuşla giriş
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={installing}
              onClick={() => void handleInstallClick()}
              className="min-h-[34px] px-3 rounded-xl bg-[#FF7C1A] hover:bg-[#EE5C08] text-white text-xs font-extrabold inline-flex items-center gap-1 shrink-0 shadow-xs active:scale-95 transition-transform disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{installing ? 'Yükleniyor...' : 'Yükle'}</span>
            </button>
          </div>
        </div>
      )}

      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Uygulamayı telefona yükle"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-xs p-3 sm:p-4 animate-fade-in"
        >
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 shadow-2xl p-5 animate-sheet-up">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <BrandLogo className="w-14 h-14 rounded-2xl shadow-md shadow-[#1428A0]/25 shrink-0" />
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-50 dark:bg-orange-500/15 border border-orange-200 dark:border-orange-500/30 text-[10px] font-extrabold text-orange-700 dark:text-orange-300">
                    Önerilen · Tam Ekran Uygulama
                  </span>
                  <h2 className="mt-1 text-base font-extrabold text-slate-900 dark:text-slate-50 leading-tight">
                    Uygulamayı Telefona Yükle
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={handleDismissModal}
                aria-label="Yükleme uyarısını kapat"
                className="w-9 h-9 rounded-full bg-slate-100 dark:bg-[#1B2438] text-slate-500 dark:text-slate-400 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ul className="mt-4 space-y-2 rounded-2xl bg-slate-50 dark:bg-[#1B2438]/70 border border-slate-200/80 dark:border-slate-700/80 p-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Tarayıcı çubuğu olmadan gerçek uygulama görünümü</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Tek sefer giriş yapın, güncel stok ve hedefler anlık gelsin</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Yeni güncellemeler ve tasarım değişiklikleri otomatik yüklenir</span>
              </li>
            </ul>

            {hasNativePrompt ? (
              <div className="mt-4 space-y-2">
                <button
                  type="button"
                  disabled={installing}
                  onClick={() => void handleInstallClick()}
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-[#1428A0] to-[#2962FF] text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-md shadow-[#1428A0]/25 active:scale-[0.98] transition-transform disabled:opacity-60"
                >
                  <Download className="w-4 h-4" />
                  <span>{installing ? 'Yükleniyor...' : 'Uygulamayı Yükle'}</span>
                </button>
              </div>
            ) : browserKind === 'in_app_browser' ? (
              <div className="mt-4 space-y-3">
                <div className="rounded-2xl bg-orange-50 dark:bg-orange-500/15 border border-orange-200 dark:border-orange-500/35 p-3.5 text-xs font-semibold text-orange-900 dark:text-orange-200 leading-relaxed flex items-start gap-2.5">
                  <ExternalLink className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
                  <span>
                    WhatsApp / uygulama içi tarayıcıda yükleme yapılamaz. Sağ üstteki{' '}
                    <strong className="font-extrabold">⋮</strong> menüsünden{' '}
                    <strong className="font-extrabold">Chrome&apos;da aç</strong> (veya{' '}
                    <strong className="font-extrabold">Tarayıcıda aç</strong>) seçeneğine dokunun, ardından{' '}
                    <strong className="font-extrabold">Uygulamayı Yükle</strong> butonuna basın.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleDismissModal}
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-[#1428A0] dark:bg-[#2962FF] text-white text-sm font-extrabold active:scale-[0.98] transition-transform"
                >
                  Anladım
                </button>
              </div>
            ) : browserKind === 'ios_safari' ? (
              <div className="mt-4 space-y-3">
                <div className="rounded-2xl bg-[#E8ECFA] dark:bg-blue-500/15 border border-[#1428A0]/20 dark:border-blue-500/30 p-3.5 text-xs font-semibold text-slate-800 dark:text-slate-100 leading-relaxed flex items-start gap-2.5">
                  <Share className="w-4 h-4 text-[#1428A0] dark:text-blue-300 shrink-0 mt-0.5" />
                  <span>
                    1. Alt bardaki <strong className="font-extrabold">Paylaş (↑)</strong> simgesine dokunun → 2.{' '}
                    <strong className="font-extrabold">Ana Ekrana Ekle</strong> seçeneğini onaylayın.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleDismissModal}
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-[#1428A0] dark:bg-[#2962FF] text-white text-sm font-extrabold active:scale-[0.98] transition-transform"
                >
                  Anladım
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <div className="rounded-2xl bg-[#E8ECFA] dark:bg-blue-500/15 border border-[#1428A0]/20 dark:border-blue-500/30 p-3.5 text-xs font-semibold text-slate-800 dark:text-slate-100 leading-relaxed flex items-start gap-2.5">
                  <span className="inline-flex items-center gap-0.5 text-[#1428A0] dark:text-blue-300 shrink-0 mt-0.5">
                    <Smartphone className="w-4 h-4" />
                    <MoreVertical className="w-3.5 h-3.5" />
                  </span>
                  <span>
                    1. Tarayıcı menüsünü (<strong className="font-extrabold">⋮</strong> veya{' '}
                    <strong className="font-extrabold">≡</strong>) açın → 2.{' '}
                    <strong className="font-extrabold">Uygulamayı yükle</strong> veya{' '}
                    <strong className="font-extrabold">Ana ekrana ekle</strong> seçeneğine dokunun.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleDismissModal}
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-[#1428A0] dark:bg-[#2962FF] text-white text-sm font-extrabold active:scale-[0.98] transition-transform"
                >
                  Anladım
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleDismissModal}
              className="mt-2 w-full min-h-[42px] px-4 rounded-2xl bg-slate-100 dark:bg-[#1B2438] text-slate-700 dark:text-slate-200 text-xs font-extrabold active:scale-[0.98] transition-transform"
            >
              Şimdi Değil
            </button>
          </div>
        </div>
      )}
    </>
  );
}
