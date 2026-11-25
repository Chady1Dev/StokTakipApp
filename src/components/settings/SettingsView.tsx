import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  Cloud,
  Download,
  Lock,
  LogOut,
  Moon,
  RefreshCw,
  RotateCcw,
  Sun,
  Upload,
  UserCheck,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useInventory } from '../../store/InventoryContext';
import { MAX_BACKUP_FILE_BYTES } from '../../utils/validation';

export function SettingsView() {
  const {
    staffName,
    staffList,
    setStaffName,
    addStaffMember,
    theme,
    toggleTheme,
    soundEnabled,
    toggleSound,
    cloudConfig,
    syncStatus,
    authUser,
    signOutCloud,
    reconnectCloud,
    flushPendingQueue,
    exportJsonBackup,
    importJsonBackup,
    resetToSeedData,
  } = useInventory();

  const [isAddStaffOpen, setIsAddStaffOpen] = useState(false);
  const [newStaffName, setNewStaffName] = useState('');
  const [backupFeedback, setBackupFeedback] = useState<{ ok: boolean; message: string } | null>(
    null
  );
  const [confirmReset, setConfirmReset] = useState(false);
  const [flushing, setFlushing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const newStaffInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isAddStaffOpen) {
      return;
    }
    const timer = window.setTimeout(() => {
      newStaffInputRef.current?.focus();
    }, 30);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsAddStaffOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isAddStaffOpen]);

  const handleCreateStaff = (e: FormEvent) => {
    e.preventDefault();
    const clean = newStaffName.trim();
    if (!clean) {
      return;
    }
    addStaffMember(clean);
    setNewStaffName('');
    setIsAddStaffOpen(false);
  };

  const handleExportBackup = () => {
    const json = exportJsonBackup();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const today = new Date().toISOString().slice(0, 10);
    const link = document.createElement('a');
    link.href = url;
    link.download = `samsung-stok-yedek-${today}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setBackupFeedback({ ok: true, message: 'JSON yedek dosyası indirildi.' });
  };

  const handleFileImport = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      return;
    }
    if (file.size > MAX_BACKUP_FILE_BYTES) {
      setBackupFeedback({
        ok: false,
        message: 'Yedek dosyası çok büyük (en fazla 2 MB yüklenebilir).',
      });
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      void importJsonBackup(content).then((res) => {
        setBackupFeedback(res);
      });
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleFlushQueue = async () => {
    setFlushing(true);
    try {
      await flushPendingQueue();
    } finally {
      setFlushing(false);
    }
  };

  const handleResetSeed = async () => {
    await resetToSeedData();
    setConfirmReset(false);
    setBackupFeedback({ ok: true, message: 'Başlangıç demo verileri geri yüklendi.' });
  };

  return (
    <div className="space-y-3.5">
      {/* Aktif Danışman */}
      <section className="rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-800 p-4 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)] space-y-3">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-2xl bg-[#E8ECFA] dark:bg-blue-500/20 text-[#1428A0] dark:text-blue-300 flex items-center justify-center shrink-0">
            <UserCheck className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-50">
              Aktif Danışman
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Satış ve hareket kayıtları bu isimle işlenir
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {staffList.map((name) => {
            const active = staffName === name;
            return (
              <button
                key={name}
                type="button"
                onClick={() => setStaffName(name)}
                className={`min-h-[42px] px-4 rounded-2xl text-xs font-extrabold border flex-1 min-w-[90px] transition-colors ${
                  active
                    ? 'bg-[#1428A0] dark:bg-[#2962FF] text-white border-transparent shadow-xs'
                    : 'bg-slate-50 dark:bg-[#1B2438] text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-slate-700'
                }`}
              >
                {name}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setNewStaffName('');
              setIsAddStaffOpen(true);
            }}
            className="min-h-[42px] px-3.5 rounded-2xl text-xs font-extrabold border border-dashed border-[#1428A0]/40 dark:border-blue-400/40 bg-[#E8ECFA]/60 dark:bg-blue-500/10 text-[#1428A0] dark:text-blue-300 inline-flex items-center justify-center gap-1.5 shrink-0 active:scale-95 transition-transform"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Yeni</span>
          </button>
        </div>
      </section>

      {/* 2 Cihaz Canlı Senkronizasyon (Salt Okunur Durum) */}
      <section className="rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-800 p-4 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-2xl bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <Cloud className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-50 truncate">
                2 Cihaz Canlı Senkronizasyon
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {syncStatus.mode === 'cloud'
                  ? `Supabase Canlı • ${cloudConfig.storeCode}`
                  : 'Yerel Mod (Yalnızca bu cihaz)'}
              </p>
            </div>
          </div>

          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0 ${
              syncStatus.mode === 'cloud' && syncStatus.state === 'synced'
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                : syncStatus.mode === 'cloud' && syncStatus.state === 'error'
                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                  : 'bg-slate-100 text-slate-600 dark:bg-[#1B2438] dark:text-slate-300'
            }`}
          >
            {syncStatus.mode === 'cloud' ? 'Supabase Canlı' : 'Yerel Mod'}
          </span>
        </div>

        {syncStatus.mode === 'cloud' && (
          <div className="rounded-2xl bg-slate-50 dark:bg-[#1B2438]/60 border border-slate-200/70 dark:border-slate-700/70 p-3 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                Çevrimiçi Cihazlar
              </span>
              <span className="font-extrabold tabular-nums text-slate-900 dark:text-slate-100">
                {syncStatus.onlinePeers.length} aktif
              </span>
            </div>

            {syncStatus.onlinePeers.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {syncStatus.onlinePeers.map((peer) => (
                  <span
                    key={peer.clientId}
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-700 text-[11px] font-bold"
                  >
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span>{peer.staffName}</span>
                  </span>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                Bekleyen Kuyruk
              </span>
              <span className="font-extrabold tabular-nums text-slate-900 dark:text-slate-100">
                {syncStatus.pendingCount} işlem
              </span>
            </div>
          </div>
        )}

        {syncStatus.mode === 'cloud' && syncStatus.errorMessage && (
          <div
            role="alert"
            className="rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 px-3.5 py-2.5 flex items-start gap-2 text-xs font-semibold text-rose-700 dark:text-rose-300"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{syncStatus.errorMessage}</span>
          </div>
        )}

        {syncStatus.mode === 'cloud' &&
          (syncStatus.state === 'error' || syncStatus.state === 'offline') && (
            <button
              type="button"
              onClick={reconnectCloud}
              className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[#1428A0] dark:bg-[#2962FF] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-xs active:scale-95 transition-transform"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Yeniden Bağlan</span>
            </button>
          )}

        {syncStatus.mode === 'cloud' && syncStatus.pendingCount > 0 && (
          <button
            type="button"
            onClick={() => void handleFlushQueue()}
            disabled={flushing}
            className="w-full min-h-[44px] px-3.5 rounded-2xl bg-slate-100 dark:bg-[#1B2438] text-slate-800 dark:text-slate-100 text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
          >
            <RefreshCw className={`w-4 h-4 ${flushing ? 'animate-spin' : ''}`} />
            <span>Bekleyen İşlemleri Eşitle</span>
          </button>
        )}

        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>Bulut ayarları dış müdahaleye karşı korumalıdır.</span>
        </div>

        {authUser && (
          <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                Aktif Hesap
              </p>
              <p className="text-xs font-extrabold text-slate-800 dark:text-slate-100 truncate">
                {authUser.email}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void signOutCloud()}
              className="min-h-[40px] px-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Çıkış Yap</span>
            </button>
          </div>
        )}
      </section>

      {/* Uygulama Tercihleri */}
      <section className="rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-800 p-4 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)] space-y-2.5">
        <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-50">
          Uygulama Tercihleri
        </h2>

        <button
          type="button"
          onClick={toggleTheme}
          className="w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#1B2438]/70 border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5">
            {theme === 'dark' ? (
              <Moon className="w-4 h-4 text-blue-400" />
            ) : (
              <Sun className="w-4 h-4 text-amber-500" />
            )}
            <div className="text-left">
              <p className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                Görünüm Teması
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {theme === 'dark' ? 'Karanlık Mod Aktif' : 'Aydınlık Mod Aktif'}
              </p>
            </div>
          </div>
          <span
            className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center ${
              theme === 'dark' ? 'bg-[#2962FF] justify-end' : 'bg-slate-300 justify-start'
            }`}
          >
            <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
          </span>
        </button>

        <button
          type="button"
          onClick={toggleSound}
          className="w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#1B2438]/70 border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5">
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-[#1428A0] dark:text-blue-400" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-400" />
            )}
            <div className="text-left">
              <p className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                Barkod Bip Sesi
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {soundEnabled ? 'Okutma ve stok işlemlerinde ses açık' : 'Ses kapalı'}
              </p>
            </div>
          </div>
          <span
            className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center ${
              soundEnabled ? 'bg-[#1428A0] dark:bg-[#2962FF] justify-end' : 'bg-slate-300 dark:bg-slate-700 justify-start'
            }`}
          >
            <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
          </span>
        </button>
      </section>

      {/* Yedekleme & Veri */}
      <section className="rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-800 p-4 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)] space-y-2.5">
        <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-50">
          Yedekleme & Veri
        </h2>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleExportBackup}
            className="min-h-[44px] px-3 rounded-2xl bg-slate-100 dark:bg-[#1B2438] text-slate-800 dark:text-slate-100 text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
          >
            <Download className="w-4 h-4" />
            <span>JSON Yedek İndir</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] px-3 rounded-2xl bg-slate-100 dark:bg-[#1B2438] text-slate-800 dark:text-slate-100 text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
          >
            <Upload className="w-4 h-4" />
            <span>JSON Yedek Yükle</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileImport}
            className="hidden"
          />
        </div>

        {backupFeedback && (
          <p
            className={`text-xs font-bold rounded-xl px-3 py-2 ${
              backupFeedback.ok
                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
            }`}
          >
            {backupFeedback.message}
          </p>
        )}

        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="w-full min-h-[44px] rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-extrabold flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Örnek Verileri Sıfırla</span>
          </button>
        ) : (
          <div className="rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 p-3 space-y-2">
            <p className="text-xs font-bold text-rose-800 dark:text-rose-200 text-center">
              {cloudConfig.enabled
                ? 'Yerel veriler ve bağlı Supabase mağaza stoğu başlangıç demo verilerine sıfırlansın mı?'
                : 'Yerel stok ve hareketler başlangıç demo verilerine sıfırlansın mı?'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[42px] rounded-xl bg-white dark:bg-[#131A2A] text-slate-700 dark:text-slate-200 text-xs font-bold border border-slate-200 dark:border-slate-700"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={() => void handleResetSeed()}
                className="min-h-[42px] rounded-xl bg-rose-600 text-white text-xs font-extrabold"
              >
                Evet, Sıfırla
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Yeni Danışman Ekle Penceresi */}
      {isAddStaffOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Yeni danışman ekle"
          onClick={() => setIsAddStaffOpen(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-4 animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 shadow-2xl p-5 animate-sheet-up"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-2xl bg-[#E8ECFA] dark:bg-blue-500/20 text-[#1428A0] dark:text-blue-300 flex items-center justify-center shrink-0">
                  <UserPlus className="w-4 h-4" />
                </span>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-50">
                  Yeni Danışman Ekle
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setIsAddStaffOpen(false)}
                aria-label="Kapat"
                className="w-9 h-9 rounded-full bg-slate-100 dark:bg-[#1B2438] text-slate-500 dark:text-slate-400 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateStaff} className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="new-staff-name-input"
                  className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  İsim
                </label>
                <input
                  id="new-staff-name-input"
                  ref={newStaffInputRef}
                  type="text"
                  required
                  maxLength={32}
                  value={newStaffName}
                  onChange={(e) => setNewStaffName(e.target.value)}
                  placeholder="Örn: Deniz"
                  className="w-full min-h-[44px] px-3.5 rounded-2xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1428A0]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddStaffOpen(false)}
                  className="min-h-[44px] rounded-2xl bg-slate-100 dark:bg-[#1B2438] text-slate-700 dark:text-slate-200 text-xs font-extrabold"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={!newStaffName.trim()}
                  className="min-h-[44px] rounded-2xl bg-[#1428A0] dark:bg-[#2962FF] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Check className="w-4 h-4" />
                  <span>Ekle</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
