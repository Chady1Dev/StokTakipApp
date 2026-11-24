import { useState, type FormEvent } from 'react';
import { Check, Cloud, UserCheck, X } from 'lucide-react';
import { InventoryProvider, useInventory } from './store/InventoryContext';
import type { StockVariant } from './types/inventory';
import { Header } from './components/layout/Header';
import { BottomNav, type NavTab } from './components/layout/BottomNav';
import { UndoToast } from './components/layout/UndoToast';
import { StockDashboard } from './components/inventory/StockDashboard';
import { VariantDetailSheet } from './components/inventory/VariantDetailSheet';
import { AddVariantSheet } from './components/inventory/AddVariantSheet';
import { MovementsView } from './components/history/MovementsView';
import { ReportsView } from './components/reports/ReportsView';
import { SettingsView } from './components/settings/SettingsView';
import { CloudSyncSheet } from './components/settings/CloudSyncSheet';
import { ScannerModal } from './components/scanner/ScannerModal';

function DeepLinkOnboardingModal() {
  const {
    pendingDeepLink,
    staffName,
    setStaffName,
    connectCloud,
    dismissDeepLink,
  } = useInventory();

  const [nameInput, setNameInput] = useState(() =>
    staffName === 'Mert' ? 'Selin' : staffName
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!pendingDeepLink) {
    return null;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = nameInput.trim() || 'Selin';
    setSubmitting(true);
    setError(null);
    setStaffName(cleanName);
    const res = await connectCloud(pendingDeepLink);
    setSubmitting(false);

    if (res.ok) {
      dismissDeepLink();
    } else {
      setError(res.error ?? 'Bağlantı kurulamadı.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="2. Cihaz Bağlantısı"
    >
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 shadow-2xl p-5 animate-sheet-up">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#1428A0]/10 dark:bg-blue-500/20 text-[#1428A0] dark:text-blue-400 flex items-center justify-center shrink-0">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#1428A0] dark:text-blue-400">
                2. Cihaz Bağlantısı Algılandı
              </span>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white leading-tight">
                Adınızı girin ve bağlanın
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissDeepLink}
            aria-label="Kapat"
            className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
          Mağaza kodu{' '}
          <span className="font-bold text-slate-900 dark:text-white">
            {pendingDeepLink.storeCode}
          </span>{' '}
          olan canlı stok panosuna bağlanmak üzeresiniz. Satışların kime ait olduğunu ayırt etmek için adınızı seçin:
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div className="flex gap-2">
            {['Selin', 'Mert'].map((preset) => {
              const active = nameInput.trim().toLowerCase() === preset.toLowerCase();
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setNameInput(preset)}
                  className={`flex-1 py-2.5 px-3 rounded-2xl text-sm font-bold border transition-all flex items-center justify-center gap-1.5 ${
                    active
                      ? 'bg-[#1428A0] border-[#1428A0] text-white shadow-sm'
                      : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <UserCheck className="w-4 h-4" />
                  {preset}
                </button>
              );
            })}
          </div>

          <div>
            <label
              htmlFor="deeplink-staff-name"
              className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1"
            >
              Danışman Adı
            </label>
            <input
              id="deeplink-staff-name"
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Örn: Selin"
              maxLength={32}
              className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-2.5 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1428A0]"
            />
          </div>

          {error && (
            <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-3 text-xs font-medium text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={dismissDeepLink}
              className="px-4 py-3 rounded-2xl text-sm font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            >
              İptal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 py-3 px-4 rounded-2xl text-sm font-extrabold text-white bg-[#1428A0] hover:bg-[#102085] disabled:opacity-60 transition-colors flex items-center justify-center gap-2 shadow-md shadow-[#1428A0]/20"
            >
              <Check className="w-4 h-4" />
              {submitting ? 'Bağlanıyor...' : 'Bağlan ve Eşitle'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function AppShell() {
  const [activeTab, setActiveTab] = useState<NavTab>('stock');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [bindTargetVariant, setBindTargetVariant] = useState<StockVariant | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<StockVariant | null>(null);
  const [addVariantOpen, setAddVariantOpen] = useState(false);
  const [cloudSyncOpen, setCloudSyncOpen] = useState(false);

  const handleOpenGeneralScanner = () => {
    setBindTargetVariant(null);
    setScannerOpen(true);
  };

  const handleOpenBindScanner = (variant: StockVariant) => {
    setSelectedVariant(null);
    setBindTargetVariant(variant);
    setScannerOpen(true);
  };

  const handleCloseScanner = () => {
    setScannerOpen(false);
    setBindTargetVariant(null);
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 overflow-x-hidden">
      <div className="max-w-md mx-auto min-h-screen flex flex-col relative">
        <Header
          onOpenSyncSheet={() => setCloudSyncOpen(true)}
          onOpenSettingsTab={() => setActiveTab('settings')}
        />

        <main className="flex-1 px-4 pt-3 pb-28">
          {activeTab === 'stock' && (
            <StockDashboard
              onSelectVariant={(variant) => setSelectedVariant(variant)}
              onOpenAddVariant={() => setAddVariantOpen(true)}
              onOpenBindScanner={handleOpenBindScanner}
            />
          )}
          {activeTab === 'movements' && <MovementsView />}
          {activeTab === 'reports' && <ReportsView />}
          {activeTab === 'settings' && (
            <SettingsView onOpenCloudSync={() => setCloudSyncOpen(true)} />
          )}
        </main>

        <UndoToast />

        <BottomNav
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          onOpenScanner={handleOpenGeneralScanner}
        />
      </div>

      <ScannerModal
        isOpen={scannerOpen}
        onClose={handleCloseScanner}
        bindTargetVariant={bindTargetVariant}
      />

      <VariantDetailSheet
        variant={selectedVariant}
        onClose={() => setSelectedVariant(null)}
        onOpenBindScanner={handleOpenBindScanner}
      />

      <AddVariantSheet
        isOpen={addVariantOpen}
        onClose={() => setAddVariantOpen(false)}
      />

      <CloudSyncSheet
        isOpen={cloudSyncOpen}
        onClose={() => setCloudSyncOpen(false)}
      />

      <DeepLinkOnboardingModal />
    </div>
  );
}

export function App() {
  return (
    <InventoryProvider>
      <AppShell />
    </InventoryProvider>
  );
}

export default App;
