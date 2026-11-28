import { useCallback, useState } from 'react';
import { AlertTriangle, Loader2, X } from 'lucide-react';
import { useBackNavigation } from './hooks/useBackNavigation';
import { InventoryProvider, useInventory } from './store/InventoryContext';
import type { StockVariant } from './types/inventory';
import { LoginScreen } from './components/auth/LoginScreen';
import { BrandLogo } from './components/common/BrandLogo';
import { Header } from './components/layout/Header';
import { BottomNav } from './components/layout/BottomNav';
import { PwaInstallPrompt } from './components/layout/PwaInstallPrompt';
import { UndoToast } from './components/layout/UndoToast';
import { StockDashboard } from './components/inventory/StockDashboard';
import { VariantDetailSheet } from './components/inventory/VariantDetailSheet';
import { AddVariantSheet } from './components/inventory/AddVariantSheet';
import { PriceUpdateSheet } from './components/inventory/PriceUpdateSheet';
import { MovementsView } from './components/history/MovementsView';
import { TargetsView } from './components/targets/TargetsView';
import { ReportsView } from './components/reports/ReportsView';
import { SettingsView } from './components/settings/SettingsView';

function AppShell() {
  const {
    cloudConfig,
    authUser,
    authLoading,
    syncStatus,
    dismissSyncError,
    signInWithCredentials,
  } = useInventory();
  const [settingsFocusSection, setSettingsFocusSection] = useState<'model-links' | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<StockVariant | null>(null);
  const [addVariantOpen, setAddVariantOpen] = useState(false);
  const [priceSheetOpen, setPriceSheetOpen] = useState(false);

  const isAuthenticatedApp = !cloudConfig.enabled || (!authLoading && Boolean(authUser));

  const closeActiveOverlay = useCallback((): boolean => {
    if (selectedVariant) {
      setSelectedVariant(null);
      return true;
    }
    if (addVariantOpen) {
      setAddVariantOpen(false);
      return true;
    }
    if (priceSheetOpen) {
      setPriceSheetOpen(false);
      return true;
    }
    return false;
  }, [selectedVariant, addVariantOpen, priceSheetOpen]);

  const { activeTab, navigateToTab, exitPromptVisible } = useBackNavigation({
    enabled: isAuthenticatedApp,
    initialTab: 'stock',
    onCloseActiveOverlay: closeActiveOverlay,
  });

  if (cloudConfig.enabled && authLoading) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex flex-col items-center justify-center px-4">
        <BrandLogo className="w-14 h-14 rounded-3xl shadow-md shadow-[#1428A0]/25 mb-3" />
        <div className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200">
          <Loader2 className="w-4 h-4 animate-spin text-[#1428A0] dark:text-blue-400" />
          <span>Oturum kontrol ediliyor...</span>
        </div>
      </div>
    );
  }

  if (cloudConfig.enabled && !authUser) {
    return (
      <>
        <PwaInstallPrompt />
        <LoginScreen
          onSignIn={signInWithCredentials}
          storeCode={cloudConfig.storeCode}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6F9] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 overflow-x-hidden">
      <div className="max-w-md mx-auto min-h-screen flex flex-col relative">
        <PwaInstallPrompt />
        <Header
          onOpenSettingsTab={() => navigateToTab('settings')}
          onSelectVariant={(variant) => setSelectedVariant(variant)}
        />

        {syncStatus.mode === 'cloud' && syncStatus.errorMessage && (
          <div className="px-4 pt-2.5">
            <div
              role="alert"
              className="rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/35 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200 shadow-xs"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="font-bold leading-snug">{syncStatus.errorMessage}</p>
                {activeTab !== 'settings' && (
                  <button
                    type="button"
                    onClick={() => navigateToTab('settings')}
                    className="inline-flex items-center px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-extrabold active:scale-95 transition-transform"
                  >
                    Ayarlara Git
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={dismissSyncError}
                aria-label="Senkronizasyon uyarısını kapat"
                className="w-7 h-7 rounded-lg text-rose-600 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/20 flex items-center justify-center shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 px-4 pt-3 pb-28">
          {activeTab === 'stock' && (
            <StockDashboard
              onSelectVariant={(variant) => setSelectedVariant(variant)}
              onOpenAddVariant={() => setAddVariantOpen(true)}
              onOpenPriceTracker={() => setPriceSheetOpen(true)}
              onOpenModelLinks={() => {
                setSettingsFocusSection('model-links');
                navigateToTab('settings');
              }}
            />
          )}
          {activeTab === 'movements' && <MovementsView />}
          {activeTab === 'targets' && <TargetsView />}
          {activeTab === 'reports' && <ReportsView />}
          {activeTab === 'settings' && (
            <SettingsView
              focusSection={settingsFocusSection}
              onClearFocusSection={() => setSettingsFocusSection(null)}
            />
          )}
        </main>

        <UndoToast />

        {exitPromptVisible && (
          <div
            role="status"
            aria-live="polite"
            className="fixed left-1/2 -translate-x-1/2 bottom-20 z-50 px-4 py-2.5 rounded-full bg-slate-900/95 dark:bg-slate-100/95 text-white dark:text-slate-900 text-xs font-extrabold shadow-xl whitespace-nowrap animate-fade-in"
          >
            Çıkmak için geri tuşuna tekrar dokunun
          </div>
        )}

        <BottomNav activeTab={activeTab} onSelectTab={navigateToTab} />
      </div>

      <VariantDetailSheet
        variant={selectedVariant}
        onClose={() => setSelectedVariant(null)}
      />

      <AddVariantSheet
        isOpen={addVariantOpen}
        onClose={() => setAddVariantOpen(false)}
      />

      <PriceUpdateSheet
        isOpen={priceSheetOpen}
        onClose={() => setPriceSheetOpen(false)}
      />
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
