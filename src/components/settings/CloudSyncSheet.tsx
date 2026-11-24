import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  Copy,
  Link2,
  Send,
  ShieldAlert,
  UploadCloud,
  X,
} from 'lucide-react';
import schemaSql from '../../../supabase/schema.sql?raw';
import { useInventory } from '../../store/InventoryContext';
import {
  MISSING_TABLE_TR_MESSAGE,
  encodeConnectHash,
  isSecretSupabaseKey,
} from '../../services/syncService';

export interface CloudSyncSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

const SECRET_KEY_WARNING =
  'Güvenlik uyarısı: Secret key tarayıcıda kullanılmaz; sadece Publishable / Anon key girin!';

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function CloudSyncSheet({ isOpen, onClose }: CloudSyncSheetProps) {
  const {
    cloudConfig,
    syncStatus,
    connectCloud,
    disconnectCloud,
    pushLocalToCloud,
  } = useInventory();

  const [url, setUrl] = useState(cloudConfig.url);
  const [anonKey, setAnonKey] = useState(cloudConfig.anonKey);
  const [storeCode, setStoreCode] = useState(cloudConfig.storeCode || 'TEKNOSA-SAMSUNG-01');
  const [busyAction, setBusyAction] = useState<'connect' | 'push' | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [copiedItem, setCopiedItem] = useState<'link' | 'sql' | null>(null);
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setUrl(cloudConfig.url);
      setAnonKey(cloudConfig.anonKey);
      setStoreCode(cloudConfig.storeCode || 'TEKNOSA-SAMSUNG-01');
      setFeedback(null);
      setBusyAction(null);
      if (syncStatus.errorMessage === MISSING_TABLE_TR_MESSAGE) {
        setShowGuide(true);
      }
    }
  }, [isOpen, cloudConfig.url, cloudConfig.anonKey, cloudConfig.storeCode, syncStatus.errorMessage]);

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

  const hasSecretKeyWarning = isSecretSupabaseKey(anonKey);

  const shareableLink = useMemo(() => {
    const cleanUrl = url.trim().replace(/\/+$/, '');
    const cleanKey = anonKey.trim();
    const cleanStore = storeCode.trim() || 'TEKNOSA-SAMSUNG-01';
    if (!cleanUrl || !cleanKey || isSecretSupabaseKey(cleanKey) || typeof window === 'undefined') {
      return '';
    }
    const hash = encodeConnectHash({
      url: cleanUrl,
      anonKey: cleanKey,
      storeCode: cleanStore,
      enabled: true,
    });
    return `${window.location.origin}${window.location.pathname}${hash}`;
  }, [url, anonKey, storeCode]);

  if (!isOpen) {
    return null;
  }

  const handleConnect = async (e: FormEvent) => {
    e.preventDefault();
    if (isSecretSupabaseKey(anonKey)) {
      setFeedback({ ok: false, message: SECRET_KEY_WARNING });
      return;
    }

    setBusyAction('connect');
    setFeedback(null);
    try {
      const res = await connectCloud({
        url: url.trim(),
        anonKey: anonKey.trim(),
        storeCode: storeCode.trim() || 'TEKNOSA-SAMSUNG-01',
        enabled: true,
      });
      if (res.ok) {
        setFeedback({
          ok: true,
          message: 'Supabase canlı senkronizasyonu aktif! 2. telefonla anlık eşitleniyor.',
        });
      } else {
        setFeedback({
          ok: false,
          message: res.error ?? 'Supabase bağlantısı kurulamadı.',
        });
        if (res.error === MISSING_TABLE_TR_MESSAGE) {
          setShowGuide(true);
        }
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handlePushLocal = async () => {
    setBusyAction('push');
    setFeedback(null);
    try {
      const res = await pushLocalToCloud();
      if (res.ok) {
        setFeedback({
          ok: true,
          message: 'Yerel stok ve hareketler buluta başarıyla gönderildi.',
        });
      } else {
        setFeedback({
          ok: false,
          message: res.error ?? 'Buluta aktarım başarısız.',
        });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopy = async (kind: 'link' | 'sql', value: string) => {
    const ok = await copyToClipboard(value);
    if (ok) {
      setCopiedItem(kind);
      window.setTimeout(() => {
        setCopiedItem((curr) => (curr === kind ? null : curr));
      }, 2000);
    }
  };

  const activeErrorBanner =
    hasSecretKeyWarning
      ? SECRET_KEY_WARNING
      : feedback && !feedback.ok
        ? feedback.message
        : syncStatus.errorMessage;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Supabase canlı bulut senkronizasyonu"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl bg-white dark:bg-[#131A2A] border-t border-slate-200 dark:border-slate-800 px-5 pt-3 pb-6 pb-safe shadow-2xl animate-sheet-up"
      >
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3" />

        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-[#E8ECFA] dark:bg-blue-500/20 text-[#1428A0] dark:text-blue-300 flex items-center justify-center shrink-0">
              <Cloud className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[15px] font-extrabold text-slate-900 dark:text-slate-50 leading-snug">
                2 Cihaz Canlı Senkronizasyon
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Supabase Realtime ile anlık stok eşitleme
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

        {/* Güvenlik veya Hata Uyarı Bandı */}
        {activeErrorBanner && (
          <div
            role="alert"
            className="mt-3.5 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-300 dark:border-rose-500/40 p-3 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200"
          >
            {hasSecretKeyWarning ? (
              <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            )}
            <p className="font-semibold leading-relaxed">{activeErrorBanner}</p>
          </div>
        )}

        {feedback?.ok && !hasSecretKeyWarning && (
          <div className="mt-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 p-3 flex items-start gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-200">
            <Check className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{feedback.message}</span>
          </div>
        )}

        {/* Bağlantı Formu */}
        <form onSubmit={(e) => void handleConnect(e)} className="mt-4 space-y-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Supabase Project URL
            </label>
            <input
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://proje-id.supabase.co"
              className="w-full min-h-[42px] px-3.5 rounded-2xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 text-xs font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Publishable / Anon Key
            </label>
            <input
              type="text"
              required
              value={anonKey}
              onChange={(e) => setAnonKey(e.target.value)}
              placeholder="sb_publishable_... veya eyJhbGci..."
              className={`w-full min-h-[42px] px-3.5 rounded-2xl bg-slate-50 dark:bg-[#1B2438] border text-xs font-mono ${
                hasSecretKeyWarning
                  ? 'border-rose-500 ring-2 ring-rose-500/30'
                  : 'border-slate-200 dark:border-slate-700'
              }`}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Mağaza Kodu (Store Code)
            </label>
            <input
              type="text"
              required
              value={storeCode}
              onChange={(e) => setStoreCode(e.target.value)}
              placeholder="TEKNOSA-SAMSUNG-01"
              className="w-full min-h-[42px] px-3.5 rounded-2xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold"
            />
          </div>

          <div className="space-y-2 pt-1">
            <button
              type="submit"
              disabled={busyAction !== null || hasSecretKeyWarning}
              className="w-full min-h-[46px] rounded-2xl bg-[#1428A0] dark:bg-[#2962FF] text-white text-xs font-extrabold shadow-sm active:scale-[0.99] transition-transform disabled:opacity-45"
            >
              {busyAction === 'connect' ? 'Bağlanıyor...' : 'Bağlan ve Canlı Eşitle'}
            </button>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void handlePushLocal()}
                disabled={busyAction !== null || !cloudConfig.enabled}
                className="flex-1 min-h-[44px] px-3 rounded-2xl bg-slate-100 dark:bg-[#1B2438] text-slate-800 dark:text-slate-100 text-xs font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-45"
              >
                <UploadCloud className="w-4 h-4" />
                <span>
                  {busyAction === 'push' ? 'Gönderiliyor...' : 'Yerel Veriyi Buluta Gönder'}
                </span>
              </button>

              {cloudConfig.enabled && (
                <button
                  type="button"
                  onClick={() => {
                    disconnectCloud();
                    setFeedback({ ok: true, message: 'Bulut bağlantısı kesildi, yerel moda geçildi.' });
                  }}
                  className="min-h-[44px] px-3.5 rounded-2xl bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 text-xs font-extrabold shrink-0"
                >
                  Bağlantıyı Kes
                </button>
              )}
            </div>
          </div>
        </form>

        {/* 2. Cihazı Tek Tıkla Bağla */}
        {shareableLink && (
          <div className="mt-4 rounded-2xl bg-[#E8ECFA]/60 dark:bg-blue-500/10 border border-[#1428A0]/20 dark:border-blue-500/30 p-3.5 space-y-2.5">
            <div className="flex items-center gap-2">
              <Link2 className="w-4 h-4 text-[#1428A0] dark:text-blue-300 shrink-0" />
              <h3 className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                2. Cihazı Tek Tıkla Bağla
              </h3>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              Diğer danışmanın telefonunda bu linki açtığınızda ayarlar otomatik yüklenir.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleCopy('link', shareableLink)}
                className="min-h-[42px] px-2.5 rounded-xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-700 text-xs font-extrabold text-slate-800 dark:text-slate-100 flex items-center justify-center gap-1.5"
              >
                {copiedItem === 'link' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700 dark:text-emerald-300">Kopyalandı!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Bağlantı Linkini Kopyala</span>
                  </>
                )}
              </button>

              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  `Samsung Stok Asistanı 2. Cihaz Bağlantısı:\n${shareableLink}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] px-2.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>WhatsApp ile 2. Telefona Gönder</span>
              </a>
            </div>
          </div>
        )}

        {/* 3 Adımda Ücretsiz Supabase Kurulumu */}
        <div className="mt-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className="w-full min-h-[46px] px-3.5 py-2.5 bg-slate-50 dark:bg-[#1B2438]/60 flex items-center justify-between gap-2 text-left"
          >
            <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
              3 Adımda Ücretsiz Supabase Kurulumu
            </span>
            {showGuide ? (
              <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
            )}
          </button>

          {showGuide && (
            <div className="p-3.5 space-y-2.5 text-xs text-slate-600 dark:text-slate-300 bg-white dark:bg-[#131A2A]">
              <ol className="list-decimal list-inside space-y-1.5 leading-relaxed">
                <li>
                  <span className="font-bold text-slate-800 dark:text-slate-100">
                    supabase.com
                  </span>{' '}
                  üzerinde ücretsiz bir proje oluşturun.
                </li>
                <li>
                  Sol menüden <span className="font-bold">SQL Editor</span> bölümünü açıp aşağıdaki SQL şemasını yapıştırıp{' '}
                  <span className="font-bold">Run</span> tuşuna basın.
                </li>
                <li>
                  <span className="font-bold">Project Settings → API</span> altındaki Project URL ve{' '}
                  <span className="font-bold">Publishable / anon</span> anahtarını yukarıdaki alanlara girin.
                </li>
              </ol>

              <button
                type="button"
                onClick={() => void handleCopy('sql', schemaSql)}
                className="w-full min-h-[42px] rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
              >
                {copiedItem === 'sql' ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-400" />
                    <span>SQL Şeması Kopyalandı!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>SQL Şemasını Kopyala</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
