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
  const a57 = variants.find((v) => v.model === 'Galaxy A57 5G' && v.storage === '128 GB')!;

  const nowIso = new Date().toISOString();
  // Sold 7 Flagship (target 10 -> 70%) and 5 Mass (target 5 -> 100%)
  const movements: StockMovement[] = [
    {
      id: 'sale-flagship-1',
      storeCode: DEFAULT_STORE_CODE,
      variantId: s26Ultra.id,
      modelSnapshot: s26Ultra.model,
      storageSnapshot: s26Ultra.storage,
      colorSnapshot: s26Ultra.colorName,
      type: 'sale',
      delta: -7,
      prevQty: 10,
      newQty: 3,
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
      flagshipTarget: 10,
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

describe('TargetsView editable dynamic Prim Oran Tablosu (percentages + rates)', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  afterEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('hides pencil icon until accordion opens, keeps default header without "Özel" badge, edits percentage tiers & rates with live calculation, validates ordering, and persists per month', async () => {
    seedCommissionMonthData();
    const { unmount } = render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Hedefler' }));
    expect(await screen.findByText('Kazanılan Toplam Prim')).toBeInTheDocument();

    // Flagship is 7/10 (70% -> below 80%, 0 earned), Mass is 5/5 (100%, 5*60 = 300 TL)
    const heroCard = screen.getByText('Kazanılan Toplam Prim').closest('section')!;
    expect(within(heroCard).getByText('₺300')).toBeInTheDocument();

    // 1. Collapsed accordion: pencil icon MUST NOT be visible; header must have no "Özel" pill
    const rateTableToggle = screen.getByRole('button', {
      name: /Prim Oran Tablosu \(Other Cities\)/i,
    });
    expect(rateTableToggle).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.queryByRole('button', { name: 'Prim oranlarını düzenle' })
    ).not.toBeInTheDocument();
    expect(screen.queryByText('Özel')).not.toBeInTheDocument();

    // 2. Open accordion -> pencil icon appears
    fireEvent.click(rateTableToggle);
    expect(rateTableToggle).toHaveAttribute('aria-expanded', 'true');
    const pencilBtn = await screen.findByRole('button', { name: 'Prim oranlarını düzenle' });

    // Closing accordion hides pencil icon again
    fireEvent.click(rateTableToggle);
    expect(
      screen.queryByRole('button', { name: 'Prim oranlarını düzenle' })
    ).not.toBeInTheDocument();

    // Re-open accordion & click pencil icon -> percentage tiers + 3-tier price boxes open
    fireEvent.click(rateTableToggle);
    fireEvent.click(await screen.findByRole('button', { name: 'Prim oranlarını düzenle' }));

    const flagshipTier1Input = await screen.findByLabelText('FLAGSHIP 1. yüzdelik dilim');
    const flagshipTier2Input = screen.getByLabelText('FLAGSHIP 2. yüzdelik dilim');
    const flagshipTier3Input = screen.getByLabelText('FLAGSHIP 3. yüzdelik dilim');
    expect(screen.getByLabelText('MASS 1. yüzdelik dilim')).toBeInTheDocument();
    expect(screen.getByLabelText('MASS 2. yüzdelik dilim')).toBeInTheDocument();
    expect(screen.getByLabelText('MASS 3. yüzdelik dilim')).toBeInTheDocument();

    const flagshipHigh1Input = screen.getByLabelText('Flagship High 1. dilim primi');
    const massHigh3Input = screen.getByLabelText('Mass High 3. dilim primi');

    // 3. Lower FLAGSHIP 1. dilim from 80 -> 70 AND update rates LIVE (7 * 200 + 5 * 100 = 1.900 TL)
    fireEvent.change(flagshipTier1Input, { target: { value: '70' } });
    fireEvent.change(flagshipHigh1Input, { target: { value: '200' } });
    fireEvent.change(massHigh3Input, { target: { value: '100' } });

    expect(within(heroCard).getByText('₺1.900')).toBeInTheDocument();
    expect(within(heroCard).getByText(/Flagship: ₺1\.400/)).toBeInTheDocument();
    expect(within(heroCard).getByText(/Mass: ₺500/)).toBeInTheDocument();
    expect(screen.getByText('%70 Aktif')).toBeInTheDocument();
    expect(screen.getByText('%70: 7 • %90: 9 • %100: 10')).toBeInTheDocument();
    const flagshipHighCardBtn = screen.getByRole('button', { name: /Flagship High/i });
    expect(within(flagshipHighCardBtn).getByText('%70: ₺200')).toBeInTheDocument();

    // 4. Vazgeç reverts live preview to ₺300
    fireEvent.click(screen.getByRole('button', { name: 'Vazgeç' }));
    expect(within(heroCard).getByText('₺300')).toBeInTheDocument();
    expect(screen.queryByLabelText('FLAGSHIP 1. yüzdelik dilim')).not.toBeInTheDocument();

    // 5. Validation: non-ascending percentages (e.g. 95 / 90 / 100) must show inline error
    fireEvent.click(screen.getByRole('button', { name: 'Prim oranlarını düzenle' }));
    fireEvent.change(screen.getByLabelText('FLAGSHIP 1. yüzdelik dilim'), {
      target: { value: '95' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Oranları Kaydet' }));
    expect(
      await screen.findByText(/FLAGSHIP yüzdelik dilimleri soldan sağa artan sırada olmalıdır/i)
    ).toBeInTheDocument();

    // 6. Enter valid custom percentages (70 / 85 / 100) + rates and save
    fireEvent.change(screen.getByLabelText('FLAGSHIP 1. yüzdelik dilim'), {
      target: { value: '70' },
    });
    fireEvent.change(flagshipTier2Input, { target: { value: '85' } });
    fireEvent.change(flagshipTier3Input, { target: { value: '100' } });
    fireEvent.change(screen.getByLabelText('Flagship High 1. dilim primi'), {
      target: { value: '200' },
    });
    fireEvent.change(screen.getByLabelText('Mass High 3. dilim primi'), {
      target: { value: '100' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Oranları Kaydet' }));

    expect(await screen.findByText(/prim oranları kaydedildi\./i)).toBeInTheDocument();
    expect(within(heroCard).getByText('₺1.900')).toBeInTheDocument();
    // Header remains clean with no "Özel" pill even after saving custom percentages/rates
    expect(screen.queryByText('Özel')).not.toBeInTheDocument();

    // Collapsing accordion hides the pencil button cleanly
    fireEvent.click(rateTableToggle);
    expect(
      screen.queryByRole('button', { name: 'Prim oranlarını düzenle' })
    ).not.toBeInTheDocument();

    // Editing unit targets via Hedefleri Düzenle preserves custom rates + tierPercentages
    fireEvent.click(screen.getByRole('button', { name: /Hedefleri Düzenle/i }));
    fireEvent.change(screen.getByLabelText('Flagship %100 Hedefi'), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(await screen.findByText(/hedefleri kaydedildi\./i)).toBeInTheDocument();

    await waitFor(() => {
      const heroAfterTargetSave = screen.getByText('Kazanılan Toplam Prim').closest('section')!;
      expect(within(heroAfterTargetSave).getByText('₺1.900')).toBeInTheDocument();
    });

    // Unmount and remount to confirm localStorage persistence + clean default header
    unmount();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Hedefler' }));
    const heroRemounted = (await screen.findByText('Kazanılan Toplam Prim')).closest('section')!;
    expect(within(heroRemounted).getByText('₺1.900')).toBeInTheDocument();
    expect(screen.getByText('%70 Aktif')).toBeInTheDocument();
    expect(screen.queryByText('Özel')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Prim oranlarını düzenle' })
    ).not.toBeInTheDocument();

    // Still reachable via pencilBtn check earlier
    expect(pencilBtn).toBeDefined();
  });
});
