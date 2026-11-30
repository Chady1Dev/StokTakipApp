import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import { createCatalogZeroVariants, DEFAULT_STORE_CODE } from '../data/seedData';
import type { MonthlyTargetConfig, StockMovement } from '../types/inventory';

function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function seedCommissionMonthData() {
  const variants = createCatalogZeroVariants(DEFAULT_STORE_CODE, 'Sefa');
  const s26Ultra = variants.find(
    (v) => v.model === 'Galaxy S26 Ultra' && v.storage === '512 GB' && v.colorName === 'Siyah'
  )!;
  const a57 = variants.find(
    (v) => v.model === 'Galaxy A57 5G' && v.storage === '128 GB'
  )!;

  const nowIso = new Date().toISOString();
  const movements: StockMovement[] = [
    {
      id: 'sale-flagship-1',
      storeCode: DEFAULT_STORE_CODE,
      variantId: s26Ultra.id,
      modelSnapshot: s26Ultra.model,
      storageSnapshot: s26Ultra.storage,
      colorSnapshot: s26Ultra.colorName,
      type: 'sale',
      delta: -4,
      prevQty: 10,
      newQty: 6,
      staffName: 'Sefa',
      createdAt: nowIso,
    },
    {
      id: 'sale-mass-1',
      storeCode: DEFAULT_STORE_CODE,
      variantId: a57.id,
      modelSnapshot: a57.model,
      storageSnapshot: a57.storage,
      colorSnapshot: a57.colorName,
      type: 'sale',
      delta: -5,
      prevQty: 10,
      newQty: 5,
      staffName: 'Gül',
      createdAt: nowIso,
    },
  ];

  const monthKey = getCurrentMonthKey();
  const targets: Record<string, MonthlyTargetConfig> = {
    [monthKey]: {
      monthKey,
      flagshipTarget: 4,
      massTarget: 5,
      updatedAt: nowIso,
      updatedBy: 'Sefa',
    },
  };

  localStorage.setItem('stok_clean_epoch_v2', '2026-11-28-zero-reset');
  localStorage.setItem('stok_variants_v1', JSON.stringify(variants));
  localStorage.setItem('stok_movements_v1', JSON.stringify(movements));
  localStorage.setItem('stok_monthly_targets_v1', JSON.stringify(targets));
}

describe('TargetsView editable dynamic Prim Oran Tablosu', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  afterEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('shows a pencil edit trigger, recalculates top commission cards live on input, supports Vazgeç, saves per month, and preserves custom rates when editing unit targets', async () => {
    seedCommissionMonthData();
    const { unmount } = render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Hedefler' }));
    expect(await screen.findByText('Kazanılan Toplam Prim')).toBeInTheDocument();

    // Baseline defaults: 4 * 350 (Flagship High %100) + 5 * 60 (Mass High %100) = 1.700 TL
    const heroCard = screen.getByText('Kazanılan Toplam Prim').closest('section')!;
    expect(within(heroCard).getByText('₺1.700')).toBeInTheDocument();

    // Pencil icon trigger must be visible next to Prim Oran Tablosu (Other Cities)
    const pencilBtn = screen.getByRole('button', { name: 'Prim oranlarını düzenle' });
    fireEvent.click(pencilBtn);

    // Edit inputs for all 3 tiers should now be visible
    const flagship100Input = await screen.findByLabelText('Flagship High %100 primi');
    const mass100Input = screen.getByLabelText('Mass High %100 primi');
    expect(screen.getByLabelText('Foldable %80 primi')).toBeInTheDocument();
    expect(screen.getByLabelText('Foldable %90 primi')).toBeInTheDocument();
    expect(screen.getByLabelText('Foldable %100 primi')).toBeInTheDocument();

    // Changing Flagship High %100 (350 -> 500) and Mass High %100 (60 -> 100) updates top totals LIVE
    // 4 * 500 + 5 * 100 = 2.500 TL
    fireEvent.change(flagship100Input, { target: { value: '500' } });
    fireEvent.change(mass100Input, { target: { value: '100' } });
    expect(within(heroCard).getByText('₺2.500')).toBeInTheDocument();
    expect(within(heroCard).getByText(/Flagship: ₺2\.000/)).toBeInTheDocument();
    expect(within(heroCard).getByText(/Mass: ₺500/)).toBeInTheDocument();
    const flagshipHighBtn = screen.getByRole('button', { name: /Flagship High/i });
    expect(within(flagshipHighBtn).getByText('%100: ₺500')).toBeInTheDocument();

    // Clicking Vazgeç discards live draft and reverts to ₺1.700
    fireEvent.click(screen.getByRole('button', { name: 'Vazgeç' }));
    expect(within(heroCard).getByText('₺1.700')).toBeInTheDocument();
    expect(screen.queryByLabelText('Flagship High %100 primi')).not.toBeInTheDocument();

    // Re-open with pencil button, update rates, and click Oranları Kaydet
    fireEvent.click(screen.getByRole('button', { name: 'Prim oranlarını düzenle' }));
    fireEvent.change(screen.getByLabelText('Flagship High %100 primi'), {
      target: { value: '500' },
    });
    fireEvent.change(screen.getByLabelText('Mass High %100 primi'), {
      target: { value: '100' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Oranları Kaydet' }));

    expect(await screen.findByText(/prim oranları kaydedildi\./i)).toBeInTheDocument();
    expect(screen.getByText('Özel')).toBeInTheDocument();
    expect(within(heroCard).getByText('₺2.500')).toBeInTheDocument();

    // Editing unit targets via Hedefleri Düzenle must NOT wipe saved custom commissionRates
    fireEvent.click(screen.getByRole('button', { name: /Hedefleri Düzenle/i }));
    fireEvent.change(screen.getByLabelText('Flagship %100 Hedefi'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(await screen.findByText(/hedefleri kaydedildi\./i)).toBeInTheDocument();

    await waitFor(() => {
      const heroAfterTargetSave = screen.getByText('Kazanılan Toplam Prim').closest('section')!;
      expect(within(heroAfterTargetSave).getByText('₺2.500')).toBeInTheDocument();
    });

    // Unmount and remount to verify persistence from localStorage
    unmount();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Hedefler' }));
    const heroRemounted = (await screen.findByText('Kazanılan Toplam Prim')).closest('section')!;
    expect(within(heroRemounted).getByText('₺2.500')).toBeInTheDocument();
    expect(screen.getByText('Özel')).toBeInTheDocument();
  });
});
