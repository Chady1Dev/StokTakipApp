import { useState } from 'react';
import { InventoryProvider } from './store/InventoryContext';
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
import { ScannerModal } from './components/scanner/ScannerModal';

function AppShell() {
  const [activeTab, setActiveTab] = useState<NavTab>('stock');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [bindTargetVariant, setBindTargetVariant] = useState<StockVariant | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<StockVariant | null>(null);
  const [addVariantOpen, setAddVariantOpen] = useState(false);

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
              onOpenBindScanner={handleOpenBindScanner}
            />
          )}
          {activeTab === 'movements' && <MovementsView />}
          {activeTab === 'reports' && <ReportsView />}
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
