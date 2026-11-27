import { useState } from 'react';
import { Loader2, Smartphone } from 'lucide-react';
import { InventoryProvider, useInventory } from './store/InventoryContext';
import type { StockVariant } from './types/inventory';
import { LoginScreen } from './components/auth/LoginScreen';
import { Header } from './components/layout/Header';
import { BottomNav, type NavTab } from './components/layout/BottomNav';
import { UndoToast } from './components/layout/UndoToast';
import { StockDashboard } from './components/inventory/StockDashboard';
import { VariantDetailSheet } from './components/inventory/VariantDetailSheet';
import { AddVariantSheet } from './components/inventory/AddVariantSheet';
import { PriceUpdateSheet } from './components/inventory/PriceUpdateSheet';
import { MovementsView } from './components/history/MovementsView';
import { ReportsView } from './components/reports/ReportsView';
import { SettingsView } from './components/settings/SettingsView';
import { ScannerModal } from './components/scanner/ScannerModal';

function AppShell() {
  const { cloudConfig, authUser, authLoading, signInWithCredentials } = useInventory();
  const [activeTab, setActiveTab] = useState<NavTab>('stock');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [bindTargetVariant, setBindTargetVariant] = useState<StockVariant | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<StockVariant | null>(null);
  const [addVariantOpen, setAddVariantOpen] = useState(false);
  const [priceSheetOpen, setPriceSheetOpen] = useState(false);

  if (cloudConfig.enabled && authLoading) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex flex-col items-center justify-center px-4">
        <div className="w-12 h-12 rounded-3xl bg-gradient-to-br from-[#1428A0] to-[#2962FF] text-white flex items-center justify-center shadow-md shadow-[#1428A0]/25 mb-3">
          <Smartphone className="w-6 h-6" />
        </div>
        <div className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200">
          <Loader2 className="w-4 h-4 animate-spin text-[#1428A0] dark:text-blue-400" />
          <span>Oturum kontrol ediliyor...</span>
        </div>
      </div>
    );
  }

  if (cloudConfig.enabled && !authUser) {
    return (
      <LoginScreen
        onSignIn={signInWithCredentials}
        storeCode={cloudConfig.storeCode}
      />
    );
  }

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
        <Header onOpenSettingsTab={() => setActiveTab('settings')} />

        <main className="flex-1 px-4 pt-3 pb-28">
          {activeTab === 'stock' && (
            <StockDashboard
              onSelectVariant={(variant) => setSelectedVariant(variant)}
              onOpenAddVariant={() => setAddVariantOpen(true)}
              onOpenPriceTracker={() => setPriceSheetOpen(true)}
              onOpenBindScanner={handleOpenBindScanner}
            />
          )}
          {activeTab === 'movements' && <MovementsView />}
          {activeTab === 'reports' && (
            <ReportsView onOpenPriceTracker={() => setPriceSheetOpen(true)} />
          )}
          {activeTab === 'settings' && <SettingsView />}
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
