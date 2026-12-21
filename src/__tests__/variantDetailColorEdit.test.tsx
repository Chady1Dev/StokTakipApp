import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import { createCatalogZeroVariants, DEFAULT_STORE_CODE } from '../data/seedData';
import {
  canonicalizeColorName,
  resolveColorHex,
  SAMSUNG_VARIANT_COLOR_PALETTE,
} from '../utils/colors';

const EXPECTED_SAMSUNG_COLORS_AZ = [
  'Açık Mavi',
  'Açık Yeşil',
  'Adaçayı',
  'Antrasit',
  'Beyaz',
  'Buz Mavisi',
  'Çam Yeşili',
  'Gök Mavisi',
  'Grafit Gri',
  'Gri',
  'Gümüş',
  'Haki',
  'Kobalt Mor',
  'Koyu Mavi',
  'Krem',
  'Lacivert',
  'Lavanta',
  'Lavanta Moru',
  'Lila',
  'Mavi',
  'Mint',
  'Mürdüm',
  'Pembe',
  'Pembe Altın',
  'Siyah',
  'Su Yeşili',
  'Yaban Mersini',
  'Yeşil',
];

function seedS26UltraVariants() {
  const variants = createCatalogZeroVariants(DEFAULT_STORE_CODE, 'Sefa').map((v) => {
    if (v.model === 'Galaxy S26 Ultra' && v.storage === '256 GB' && v.colorName === 'Açık Mavi') {
      return { ...v, quantity: 3 };
    }
    if (v.model === 'Galaxy S26 Ultra' && v.storage === '256 GB' && v.colorName === 'Siyah') {
      return { ...v, quantity: 5 };
    }
    return v;
  });

  localStorage.setItem('stok_clean_epoch_v2', '2026-11-28-zero-reset');
  localStorage.setItem('stok_variants_v1', JSON.stringify(variants));
  localStorage.setItem('stok_movements_v1', JSON.stringify([]));
}

async function openS26UltraLightBlueDetailSheet() {
  render(<App />);
  const ultraHeader = await screen.findByRole('button', { name: /Galaxy S26 Ultra/i });
  if (ultraHeader.getAttribute('aria-expanded') === 'false') {
    fireEvent.click(ultraHeader);
  }
  const ultraCard = ultraHeader.closest('section')!;
  const tab256 = within(ultraCard).getByRole('button', { name: /^256 GB \(/i });
  fireEvent.click(tab256);

  const lightBlueRowBtn = within(ultraCard)
    .getByRole('button', { name: /Galaxy S26 Ultra 256 GB Açık Mavi satış/i })
    .parentElement!.parentElement!.querySelector('button')!;
  fireEvent.click(lightBlueRowBtn);

  return screen.findByRole('dialog', {
    name: /Galaxy S26 Ultra Açık Mavi detayları/i,
  });
}

async function longPressColorTrigger(dialog: HTMLElement) {
  const trigger = within(dialog).getByTestId('variant-color-trigger');
  fireEvent.pointerDown(trigger, { pointerType: 'touch', clientX: 40, clientY: 40 });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 440));
  });
  fireEvent.pointerUp(trigger, { pointerType: 'touch', clientX: 40, clientY: 40 });
  return within(dialog).findByTestId('variant-color-picker');
}

describe('VariantDetailSheet long-press color edit & unsaved close guard', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  afterEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('exposes the exact 28 Samsung colors in strict Turkish A-Z order without alias collisions', () => {
    expect(SAMSUNG_VARIANT_COLOR_PALETTE.map((c) => c.name)).toEqual(EXPECTED_SAMSUNG_COLORS_AZ);

    for (const option of SAMSUNG_VARIANT_COLOR_PALETTE) {
      expect(canonicalizeColorName(option.name)).toBe(option.name);
      expect(resolveColorHex(option.name)).toBe(option.hex);
    }
  });

  it('opens the 28-color list on long press (not short click) and saves the new color on Kaydet without deleting the variant', async () => {
    seedS26UltraVariants();
    const dialog = await openS26UltraLightBlueDetailSheet();
    const trigger = within(dialog).getByTestId('variant-color-trigger');

    // Short press (<400ms) must not open the color picker
    fireEvent.pointerDown(trigger, { pointerType: 'touch', clientX: 20, clientY: 20 });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 120));
    });
    fireEvent.pointerUp(trigger, { pointerType: 'touch', clientX: 20, clientY: 20 });
    expect(within(dialog).queryByTestId('variant-color-picker')).not.toBeInTheDocument();

    // Long press opens all 28 Samsung colors in exact A-Z order
    const picker = await longPressColorTrigger(dialog);
    const colorButtons = within(picker)
      .getAllByRole('button')
      .filter((btn) => btn.getAttribute('aria-label') !== 'Renk listesini kapat');
    expect(colorButtons.map((btn) => btn.textContent?.trim())).toEqual(EXPECTED_SAMSUNG_COLORS_AZ);

    // Selecting Gök Mavisi previews it without mutating stored variant yet
    fireEvent.click(within(picker).getByRole('button', { name: 'Gök Mavisi' }));
    expect(within(dialog).queryByTestId('variant-color-picker')).not.toBeInTheDocument();
    expect(within(dialog).getByText('Yeni renk')).toBeInTheDocument();

    const storedBeforeSave = JSON.parse(localStorage.getItem('stok_variants_v1') || '[]');
    expect(
      storedBeforeSave.some(
        (v: { model: string; storage: string; colorName: string }) =>
          v.model === 'Galaxy S26 Ultra' &&
          v.storage === '256 GB' &&
          v.colorName === 'Açık Mavi'
      )
    ).toBe(true);

    // Pressing Kaydet persists the new color in place without deleting the variant
    fireEvent.click(within(dialog).getByRole('button', { name: /^Kaydet$/i }));
    await waitFor(() => {
      expect(
        screen.getByRole('dialog', { name: /Galaxy S26 Ultra Gök Mavisi detayları/i })
      ).toBeInTheDocument();
    });

    const storedAfterSave = JSON.parse(localStorage.getItem('stok_variants_v1') || '[]');
    expect(
      storedAfterSave.find(
        (v: { model: string; storage: string; colorName: string }) =>
          v.model === 'Galaxy S26 Ultra' &&
          v.storage === '256 GB' &&
          v.colorName === 'Gök Mavisi'
      )
    ).toMatchObject({
      colorName: 'Gök Mavisi',
      colorHex: '#38BDF8',
      quantity: 3,
    });
    expect(
      storedAfterSave.some(
        (v: { model: string; storage: string; colorName: string }) =>
          v.model === 'Galaxy S26 Ultra' &&
          v.storage === '256 GB' &&
          v.colorName === 'Açık Mavi'
      )
    ).toBe(false);
  });

  it('rejects duplicate (model, storage, colorName) changes with an inline error', async () => {
    seedS26UltraVariants();
    const dialog = await openS26UltraLightBlueDetailSheet();

    const picker = await longPressColorTrigger(dialog);
    fireEvent.click(within(picker).getByRole('button', { name: 'Siyah' }));
    fireEvent.click(within(dialog).getByRole('button', { name: /^Kaydet$/i }));

    expect(
      await within(dialog).findByText(/Galaxy S26 Ultra · 256 GB · Siyah varyantı zaten mevcut\./i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole('dialog', { name: /Galaxy S26 Ultra Açık Mavi detayları/i })
    ).toBeInTheDocument();
  });

  it('closes immediately when clean, prompts "Değişiklikler kaydedilsin mi?" when dirty, and supports Vazgeç / Kaydetmeden Çık / Kaydet ve Çık', async () => {
    seedS26UltraVariants();
    const dialog1 = await openS26UltraLightBlueDetailSheet();

    // Clean close: no confirmation dialog shown
    fireEvent.click(within(dialog1).getByRole('button', { name: 'Kapat' }));
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: /Galaxy S26 Ultra Açık Mavi detayları/i })
      ).not.toBeInTheDocument();
    });
    expect(
      screen.queryByRole('alertdialog', { name: 'Değişiklikler kaydedilsin mi?' })
    ).not.toBeInTheDocument();

    // Dirty close (color changed): Vazgeç keeps dialog, Kaydetmeden Çık discards & closes
    const ultraCard = screen.getByRole('heading', { name: 'Galaxy S26 Ultra' }).closest('section')!;
    const lightBlueRowBtn = within(ultraCard)
      .getByRole('button', { name: /Galaxy S26 Ultra 256 GB Açık Mavi satış/i })
      .parentElement!.parentElement!.querySelector('button')!;
    fireEvent.click(lightBlueRowBtn);
    const dialog2 = await screen.findByRole('dialog', {
      name: /Galaxy S26 Ultra Açık Mavi detayları/i,
    });

    const picker2 = await longPressColorTrigger(dialog2);
    fireEvent.click(within(picker2).getByRole('button', { name: 'Kobalt Mor' }));
    fireEvent.click(within(dialog2).getByRole('button', { name: 'Kapat' }));

    const confirm1 = await screen.findByRole('alertdialog', {
      name: 'Değişiklikler kaydedilsin mi?',
    });
    fireEvent.click(within(confirm1).getByRole('button', { name: 'Vazgeç' }));
    expect(
      screen.queryByRole('alertdialog', { name: 'Değişiklikler kaydedilsin mi?' })
    ).not.toBeInTheDocument();
    expect(within(dialog2).getByText('Yeni renk')).toBeInTheDocument();

    fireEvent.click(within(dialog2).getByRole('button', { name: 'Kapat' }));
    const confirm2 = await screen.findByRole('alertdialog', {
      name: 'Değişiklikler kaydedilsin mi?',
    });
    fireEvent.click(within(confirm2).getByRole('button', { name: 'Kaydetmeden Çık' }));
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: /Galaxy S26 Ultra Açık Mavi detayları/i })
      ).not.toBeInTheDocument();
    });

    // Reopen, edit color + quantity + Teknosa price, click Kapat -> Kaydet ve Çık saves all fields
    fireEvent.click(
      within(ultraCard)
        .getByRole('button', { name: /Galaxy S26 Ultra 256 GB Açık Mavi satış/i })
        .parentElement!.parentElement!.querySelector('button')!
    );
    const dialog3 = await screen.findByRole('dialog', {
      name: /Galaxy S26 Ultra Açık Mavi detayları/i,
    });

    const picker3 = await longPressColorTrigger(dialog3);
    fireEvent.click(within(picker3).getByRole('button', { name: 'Yaban Mersini' }));
    fireEvent.click(within(dialog3).getByRole('button', { name: 'Adet artır' }));
    fireEvent.change(within(dialog3).getByLabelText('Teknosa Fiyatı (₺)'), {
      target: { value: '99999' },
    });

    fireEvent.click(within(dialog3).getByRole('button', { name: 'Kapat' }));
    const confirm3 = await screen.findByRole('alertdialog', {
      name: 'Değişiklikler kaydedilsin mi?',
    });
    expect(confirm3.textContent).toContain('Renk');
    expect(confirm3.textContent).toContain('Stok / Kritik Eşik');
    expect(confirm3.textContent).toContain('Teknosa Fiyatı / Linki');

    fireEvent.click(within(confirm3).getByRole('button', { name: 'Kaydet ve Çık' }));
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: /detayları/i })
      ).not.toBeInTheDocument();
    });

    const storedFinal = JSON.parse(localStorage.getItem('stok_variants_v1') || '[]');
    expect(
      storedFinal.find(
        (v: { model: string; storage: string; colorName: string }) =>
          v.model === 'Galaxy S26 Ultra' &&
          v.storage === '256 GB' &&
          v.colorName === 'Yaban Mersini'
      )
    ).toMatchObject({
      colorName: 'Yaban Mersini',
      colorHex: '#4338CA',
      quantity: 4,
      teknosaPrice: 99999,
    });
  });

  it('records bulk stock increases (+10) via VariantDetailSheet as normal restock entries with undo and MovementsView sync', async () => {
    seedS26UltraVariants();
    const dialog = await openS26UltraLightBlueDetailSheet();

    const qtyInput = within(dialog).getByDisplayValue('3');
    fireEvent.change(qtyInput, { target: { value: '13' } });
    expect(
      within(dialog).getByText('+10 adet normal stok girişi olarak kaydedilecek.')
    ).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: /^Kaydet$/i }));

    expect(await within(dialog).findByText(/Stok Girişi \(\+10\) • Sefa/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/Toplu stok girişi/i)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /Geri Al/i })).toBeInTheDocument();

    const storedVariants = JSON.parse(localStorage.getItem('stok_variants_v1') || '[]');
    const updatedVariant = storedVariants.find(
      (v: { model: string; storage: string; colorName: string }) =>
        v.model === 'Galaxy S26 Ultra' &&
        v.storage === '256 GB' &&
        v.colorName === 'Açık Mavi'
    );
    expect(updatedVariant.quantity).toBe(13);

    const storedMovements = JSON.parse(localStorage.getItem('stok_movements_v1') || '[]');
    expect(storedMovements[0]).toMatchObject({
      type: 'restock',
      delta: 10,
      prevQty: 3,
      newQty: 13,
      note: 'Toplu stok girişi',
    });

    // Hareketler sekmesinde "Gelen Sevkiyat" 10 artmalı, "Giriş +10" Girişler altında görünmeli ve "İade/Düzeltme" altında olmamalı
    fireEvent.click(within(dialog).getByRole('button', { name: 'Kapat' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hareketler' }));

    const incomingCard = screen.getByText('Gelen Sevkiyat').parentElement!;
    expect(within(incomingCard).getByText('10')).toBeInTheDocument();
    const soldCard = screen.getByText('Bugün Satılan').parentElement!;
    expect(within(soldCard).getByText('0')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Girişler' }));
    expect(screen.getByText('Giriş +10')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'İade/Düzeltme' }));
    expect(screen.queryByText('Giriş +10')).not.toBeInTheDocument();
    expect(screen.queryByText(/Düzeltme \+10/i)).not.toBeInTheDocument();
  });

  it('records single +1 stock increase via VariantDetailSheet as restock without bulk note', async () => {
    seedS26UltraVariants();
    const dialog = await openS26UltraLightBlueDetailSheet();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Adet artır' }));
    expect(
      within(dialog).getByText('+1 adet normal stok girişi olarak kaydedilecek.')
    ).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: /^Kaydet$/i }));
    expect(await within(dialog).findByText(/Stok Girişi \(\+1\) • Sefa/i)).toBeInTheDocument();

    const storedMovements = JSON.parse(localStorage.getItem('stok_movements_v1') || '[]');
    expect(storedMovements[0]).toMatchObject({
      type: 'restock',
      delta: 1,
      prevQty: 3,
      newQty: 4,
    });
    expect(storedMovements[0].note).toBeUndefined();
  });

  it('records stock decreases via VariantDetailSheet as adjust ("Stok sayım düzeltmesi") without raising sales', async () => {
    seedS26UltraVariants();
    const dialog = await openS26UltraLightBlueDetailSheet();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Adet azalt' }));
    expect(
      within(dialog).getByText(
        '-1 adet stok sayım düzeltmesi olarak kaydedilecek (satış ve prim hesabına dahil edilmez).'
      )
    ).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: /^Kaydet$/i }));
    expect(await within(dialog).findByText(/Düzeltme \(-1\) • Sefa/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/Stok sayım düzeltmesi/i)).toBeInTheDocument();

    const storedMovements = JSON.parse(localStorage.getItem('stok_movements_v1') || '[]');
    expect(storedMovements[0]).toMatchObject({
      type: 'adjust',
      delta: -1,
      prevQty: 3,
      newQty: 2,
      note: 'Stok sayım düzeltmesi',
    });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Kapat' }));
    const salesTile = screen.getByText('Bugün Satış').parentElement!;
    expect(within(salesTile).getByText('0')).toBeInTheDocument();
  });

  it('blocks stock deltas larger than ±500 with an inline validation error', async () => {
    seedS26UltraVariants();
    const dialog = await openS26UltraLightBlueDetailSheet();

    const qtyInput = within(dialog).getByDisplayValue('3');
    fireEvent.change(qtyInput, { target: { value: '504' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^Kaydet$/i }));

    expect(
      await within(dialog).findByText('Tek seferde en fazla ±500 adet stok değişikliği yapılabilir.')
    ).toBeInTheDocument();

    const storedVariants = JSON.parse(localStorage.getItem('stok_variants_v1') || '[]');
    const unchanged = storedVariants.find(
      (v: { model: string; storage: string; colorName: string }) =>
        v.model === 'Galaxy S26 Ultra' &&
        v.storage === '256 GB' &&
        v.colorName === 'Açık Mavi'
    );
    expect(unchanged.quantity).toBe(3);
  });
});
