import { useCallback, useState } from 'react';
import { AlertTriangle, Loader2, X } from 'lucide-react';
import { useBackNavigation } from './hooks/useBackNavigation';
import { InventoryProvider, useInventory } from './store/InventoryContext';
import type { StockVariant } from './types/inventory';
import { LoginScreen } from './components/auth/LoginScreen';
import { PendingApprovalScreen } from './components/auth/PendingApprovalScreen';
import { ResetPasswordScreen } from './components/auth/ResetPasswordScreen';
import { BrandLogo } from './components/common/BrandLogo';
import { OfflineScreen } from './components/common/OfflineScreen';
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
    memberProfile,
    memberLoading,
    memberError,
    isPasswordRecovery,
    theme,
    toggleTheme,
    syncStatus,
    dismissSyncError,
    lostWriteNotice,
    signInWithCredentials,
    signUpWithCredentials,
    signInWithGoogle,
    requestPasswordReset,
    completePasswordReset,
    refreshMemberProfile,
    signOutCloud,
  } = useInventory();
  const [settingsFocusSection, setSettingsFocusSection] = useState<'model-links' | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<StockVariant | null>(null);
  const [addVariantOpen, setAddVariantOpen] = useState(false);
  const [priceSheetOpen, setPriceSheetOpen] = useState(false);

  const isAuthenticatedApp =
    !cloudConfig.enabled ||
    (!authLoading &&
      !memberLoading &&
      Boolean(authUser) &&
      !isPasswordRecovery &&
      memberProfile?.status === 'approved');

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

  if (cloudConfig.enabled && isPasswordRecovery) {
    return (
      <ResetPasswordScreen
        email={authUser?.email}
        onSubmit={completePasswordReset}
        onSignOut={signOutCloud}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  if (cloudConfig.enabled && (authLoading || (authUser && memberLoading))) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex flex-col items-center justify-center px-4">
        <BrandLogo className="w-14 h-14 rounded-3xl shadow-md shadow-[#1428A0]/25 mb-3" />
        <div className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200">
          <Loader2 className="w-4 h-4 animate-spin text-[#1428A0] dark:text-blue-400" />
          <span>{authUser ? 'Üyelik durumu kontrol ediliyor...' : 'Oturum kontrol ediliyor...'}</span>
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
          onSignUp={signUpWithCredentials}
          onGoogleSignIn={signInWithGoogle}
          onForgotPassword={requestPasswordReset}
          storeCode={cloudConfig.storeCode}
          theme={theme}
          onToggleTheme={toggleTheme}
        />
      </>
    );
  }

  if (cloudConfig.enabled && authUser && !memberProfile && memberError) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex flex-col items-center justify-center px-4 py-8 pt-safe pb-safe">
        <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200/90 dark:border-slate-800 shadow-lg p-6 text-center space-y-4">
          <BrandLogo className="w-14 h-14 rounded-3xl shadow-md shadow-[#1428A0]/25 mx-auto" />
          <div className="space-y-1.5">
            <h1 className="text-base font-extrabold text-slate-900 dark:text-slate-50">
              Bağlantı Kurulamadı
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {memberError}
            </p>
          </div>
          <div className="grid grid-cols-1 gap-2.5">
            <button
              type="button"
              onClick={() => void refreshMemberProfile()}
              className="w-full min-h-[46px] rounded-2xl bg-[#1428A0] dark:bg-[#2962FF] text-white text-sm font-extrabold"
            >
              Tekrar Dene
            </button>
            <button
              type="button"
              onClick={() => void signOutCloud()}
              className="w-full min-h-[44px] rounded-2xl bg-slate-100 dark:bg-[#1B2438] text-slate-700 dark:text-slate-200 text-xs font-extrabold"
            >
              Çıkış Yap
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (cloudConfig.enabled && authUser && (!memberProfile || memberProfile.status !== 'approved')) {
    return (
      <>
        <PwaInstallPrompt />
        <PendingApprovalScreen
          status={memberProfile?.status === 'rejected' || memberProfile?.status === 'disabled' ? memberProfile.status : 'pending'}
          email={memberProfile?.email ?? authUser.email}
          fullName={memberProfile?.fullName ?? authUser.fullName}
          storeCode={memberProfile?.storeCode ?? cloudConfig.storeCode}
          errorMessage={memberError}
          onRefresh={refreshMemberProfile}
          onSignOut={signOutCloud}
          theme={theme}
          onToggleTheme={toggleTheme}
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

        {syncStatus.mode === 'cloud' && (lostWriteNotice || syncStatus.errorMessage) && (
          <div className="px-4 pt-2.5">
            <div
              role="alert"
              className="rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/35 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200 shadow-xs"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="font-bold leading-snug">{lostWriteNotice ?? syncStatus.errorMessage}</p>
                {!lostWriteNotice && activeTab !== 'settings' && (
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

/** Bağlantı yokken arkadaki ekran açık kalır ama dokunulamaz; yarım form kaybolmaz. */
function OnlineOnlyApp() {
  const { isOffline, reconnectCloud } = useInventory();
  return (
    <>
      <div inert={isOffline}>
        <AppShell />
      </div>
      {isOffline && <OfflineScreen onRetry={reconnectCloud} />}
    </>
  );
}

export function App() {
  return (
    <InventoryProvider>
      <OnlineOnlyApp />
    </InventoryProvider>
  );
}

export default App;
