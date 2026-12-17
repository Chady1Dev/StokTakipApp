import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { LoginScreen } from '../components/auth/LoginScreen';
import { createCatalogZeroVariants, DEFAULT_STORE_CODE } from '../data/seedData';
import type { StockMovement } from '../types/inventory';

function seedTestInventory() {
  const qtyOverrides: Record<string, number> = {
    'Galaxy S26 Ultra::256 GB::Açık Mavi': 2,
    'Galaxy S26 Ultra::256 GB::Siyah': 5,
    'Galaxy S26 Ultra::512 GB::Mor': 1,
    'Galaxy S26 Ultra::512 GB::Siyah': 12,
    'Galaxy S26 Ultra::512 GB::Açık Mavi': 0,
    'Galaxy S26 FE::128 GB::Su Yeşili': 4,
    'Galaxy S26 FE::128 GB::Siyah': 3,
    'Galaxy S26 FE::256 GB::Su Yeşili': 5,
    'Galaxy S26 FE::256 GB::Siyah': 6,
    'Galaxy S26 FE::256 GB::Açık Mavi': 3,
    'Galaxy Z Fold8::256 GB::Siyah': 3,
    'Galaxy A57 5G::128 GB::Grafit': 8,
    'Galaxy A57 5G::128 GB::Beyaz': 4,
  };

  const variants = createCatalogZeroVariants(DEFAULT_STORE_CODE, 'Sefa').map((v) => {
    const key = `${v.model}::${v.storage}::${v.colorName}`;
    return {
      ...v,
      quantity: key in qtyOverrides ? qtyOverrides[key] : 7,
    };
  });

  const nowIso = new Date().toISOString();
  const findVar = (model: string, storage: string, colorName: string) =>
    variants.find((v) => v.model === model && v.storage === storage && v.colorName === colorName)!;

  const s26Plus = findVar('Galaxy S26+', '256 GB', 'Siyah');
  const zFlip8 = findVar('Galaxy Z Flip8', '256 GB', 'Açık Mavi');
  const zFold8 = findVar('Galaxy Z Fold8', '256 GB', 'Siyah');
  const a37 = findVar('Galaxy A37 5G', '128 GB', 'Siyah');
  const a17 = findVar('Galaxy A17', '128 GB', 'Siyah');

  const movements: StockMovement[] = [
    {
      id: 'move-test-1',
      storeCode: DEFAULT_STORE_CODE,
      variantId: s26Plus.id,
      modelSnapshot: s26Plus.model,
      storageSnapshot: s26Plus.storage,
      colorSnapshot: s26Plus.colorName,
      type: 'sale',
      delta: -2,
      prevQty: 9,
      newQty: 7,
      staffName: 'Sefa',
      createdAt: nowIso,
    },
    {
      id: 'move-test-2',
      storeCode: DEFAULT_STORE_CODE,
      variantId: zFlip8.id,
      modelSnapshot: zFlip8.model,
      storageSnapshot: zFlip8.storage,
      colorSnapshot: zFlip8.colorName,
      type: 'sale',
      delta: -1,
      prevQty: 8,
      newQty: 7,
      staffName: 'Gül',
      createdAt: nowIso,
    },
    {
      id: 'move-test-3',
      storeCode: DEFAULT_STORE_CODE,
      variantId: zFold8.id,
      modelSnapshot: zFold8.model,
      storageSnapshot: zFold8.storage,
      colorSnapshot: zFold8.colorName,
      type: 'sale',
      delta: -1,
      prevQty: 4,
      newQty: 3,
      staffName: 'Sefa',
      createdAt: nowIso,
    },
    {
      id: 'move-test-4',
      storeCode: DEFAULT_STORE_CODE,
      variantId: a37.id,
      modelSnapshot: a37.model,
      storageSnapshot: a37.storage,
      colorSnapshot: a37.colorName,
      type: 'sale',
      delta: -2,
      prevQty: 9,
      newQty: 7,
      staffName: 'Sefa',
      createdAt: nowIso,
    },
    {
      id: 'move-test-5',
      storeCode: DEFAULT_STORE_CODE,
      variantId: a17.id,
      modelSnapshot: a17.model,
      storageSnapshot: a17.storage,
      colorSnapshot: a17.colorName,
      type: 'sale',
      delta: -2,
      prevQty: 9,
      newQty: 7,
      staffName: 'Gül',
      createdAt: nowIso,
    },
  ];

  localStorage.setItem('stok_clean_epoch_v2', '2026-11-28-zero-reset');
  localStorage.setItem('stok_variants_v1', JSON.stringify(variants));
  localStorage.setItem('stok_movements_v1', JSON.stringify(movements));
}

describe('Inventory & Sales Reporting integration flows', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('starts completely empty (0 products, 0 movements, 0 notifications) with no 13-model sync buttons and lets users add any model freely', async () => {
    render(<App />);

    expect(screen.getByText('Henüz ürün kaydı yok')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '13 Aktif Modele Güncelle' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '13 Aktif Modeli 0 Adetle Hazırla' })
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId('notification-unread-badge')).not.toBeInTheDocument();

    expect(
      Number(screen.getByText('Toplam Adet').parentElement!.querySelectorAll('p')[1]?.textContent)
    ).toBe(0);
    expect(
      Number(screen.getByText('Bugün Satış').parentElement!.querySelectorAll('p')[1]?.textContent)
    ).toBe(0);

    // Kullanıcı "İlk Ürünü Ekle" ile dilediği yeni modeli kısıtlama olmadan ekleyebilmeli
    fireEvent.click(screen.getByRole('button', { name: 'İlk Ürünü Ekle' }));
    const addDialog = await screen.findByRole('dialog', { name: 'Yeni varyant ekle' });
    fireEvent.change(
      within(addDialog).getByPlaceholderText('Model ara veya yeni model adı yazın...'),
      { target: { value: 'Galaxy S27 Ultra' } }
    );
    fireEvent.change(within(addDialog).getByPlaceholderText('Renk adı (ör. Açık Mavi)'), {
      target: { value: 'Siyah' },
    });
    const spinbuttons = within(addDialog).getAllByRole('spinbutton');
    fireEvent.change(spinbuttons[0], { target: { value: '4' } });
    fireEvent.click(within(addDialog).getByRole('button', { name: /Varyantı Stoğa Ekle/i }));

    expect(await screen.findByRole('heading', { name: 'Galaxy S27 Ultra' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '13 Aktif Modele Güncelle' })).not.toBeInTheDocument();
    expect(
      Number(screen.getByText('Toplam Adet').parentElement!.querySelectorAll('p')[1]?.textContent)
    ).toBe(4);
  });

  it('clears stale legacy cached data on upgrade when clean epoch marker is absent and supports zero reset in Settings', async () => {
    localStorage.setItem(
      'stok_variants_v1',
      JSON.stringify(createCatalogZeroVariants(DEFAULT_STORE_CODE).map((v) => ({ ...v, quantity: 9 })))
    );
    localStorage.setItem(
      'stok_movements_v1',
      JSON.stringify([
        {
          id: 'legacy-m1',
          storeCode: DEFAULT_STORE_CODE,
          variantId: null,
          modelSnapshot: 'Galaxy S26 Ultra',
          storageSnapshot: '512 GB',
          colorSnapshot: 'Siyah',
          type: 'sale',
          delta: -3,
          prevQty: 9,
          newQty: 6,
          staffName: 'Sefa',
          createdAt: new Date().toISOString(),
        },
      ])
    );

    const { unmount } = render(<App />);
    expect(screen.getByText('Henüz ürün kaydı yok')).toBeInTheDocument();
    expect(
      Number(screen.getByText('Toplam Adet').parentElement!.querySelectorAll('p')[1]?.textContent)
    ).toBe(0);
    unmount();

    // Ayarlar -> Stok ve Yerel Önbelleği Sıfırla akışı tüm verileri 0 başlangıca temizlemeli
    seedTestInventory();
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Galaxy S26 Ultra' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Ayarlar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Stok ve Yerel Önbelleği Sıfırla' }));
    fireEvent.click(screen.getByRole('button', { name: 'Evet, Sıfırla' }));

    expect(
      await screen.findByText('Stok ve yerel önbellek sıfırlandı (0 başlangıç).')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Stok' }));
    expect(screen.getByText('Henüz ürün kaydı yok')).toBeInTheDocument();
  });

  it('renders seed Samsung models, decrements stock with Undo toast, and restores on "Geri Al"', async () => {
    seedTestInventory();
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Galaxy S26 Ultra' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Galaxy S26' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Galaxy Z Fold8' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Galaxy A57 5G' })).toBeInTheDocument();

    // S26 Ultra ara ve 512 GB sekmesine geç
    const searchInput = screen.getByLabelText('Stok ara');
    fireEvent.change(searchInput, { target: { value: 'S26 Ultra' } });

    expect(screen.getByRole('heading', { name: 'Galaxy S26 Ultra' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Galaxy S26' })).not.toBeInTheDocument();

    const tab512 = screen.getByRole('button', { name: /^512 GB \(/i });
    fireEvent.click(tab512);

    const minusBtn = screen.getByRole('button', {
      name: /Galaxy S26 Ultra 512 GB Siyah satış/i,
    });
    const plusBtn = screen.getByRole('button', {
      name: /Galaxy S26 Ultra 512 GB Siyah stok ekle/i,
    });
    const rowActions = minusBtn.parentElement!;
    expect(within(rowActions).getByText('12')).toBeInTheDocument();

    // Yanlışlıkla basmaya karşı onay diyaloğu açılır; Vazgeç deyince stok değişmez
    fireEvent.click(minusBtn);
    const cancelDialog = screen.getByRole('dialog', { name: 'Stok azaltma onayı' });
    expect(within(cancelDialog).getByText('Stok azaltılacaktır')).toBeInTheDocument();
    expect(within(cancelDialog).getByText('Galaxy S26 Ultra')).toBeInTheDocument();
    expect(
      within(cancelDialog).getByText('512 GB - Siyah Stok Düşülsün mü?')
    ).toBeInTheDocument();
    fireEvent.click(within(cancelDialog).getByRole('button', { name: 'Vazgeç' }));
    expect(screen.queryByRole('dialog', { name: 'Stok azaltma onayı' })).not.toBeInTheDocument();
    expect(within(rowActions).getByText('12')).toBeInTheDocument();

    // Onay verildiğinde stok düşer ve Geri Al toast'ı görünür
    fireEvent.click(minusBtn);
    const confirmDecDialog = screen.getByRole('dialog', { name: 'Stok azaltma onayı' });
    fireEvent.click(within(confirmDecDialog).getByRole('button', { name: /Stok Düş \(-1\)/i }));

    await waitFor(() => {
      expect(within(rowActions).getByText('11')).toBeInTheDocument();
    });

    const undoButton = await screen.findByRole('button', { name: /Geri Al/i });
    expect(screen.getByText(/Galaxy S26 Ultra 512 GB Siyah \(-1\)/i)).toBeInTheDocument();

    fireEvent.click(undoButton);

    await waitFor(() => {
      expect(within(rowActions).getByText('12')).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /Geri Al/i })).not.toBeInTheDocument();

    // + butonu da onay ister ("Stok arttırılacaktır")
    fireEvent.click(plusBtn);
    const confirmIncDialog = screen.getByRole('dialog', { name: 'Stok arttırma onayı' });
    expect(within(confirmIncDialog).getByText('Stok arttırılacaktır')).toBeInTheDocument();
    expect(
      within(confirmIncDialog).getByText('512 GB - Siyah Stok Arttırılsın mı?')
    ).toBeInTheDocument();
    fireEvent.click(within(confirmIncDialog).getByRole('button', { name: /Stok Arttır \(\+1\)/i }));

    await waitFor(() => {
      expect(within(rowActions).getByText('13')).toBeInTheDocument();
    });
  });

  it('filters inventory using Kritik and Tükendi chips with global critical threshold = 5', async () => {
    seedTestInventory();
    render(<App />);

    // 6 adetlik özel bir model ekle (5'in üstünde olduğu için Kritik'te görünmemeli)
    fireEvent.click(screen.getByRole('button', { name: /^Ekle$/i }));
    const addDialog = await screen.findByRole('dialog', { name: 'Yeni varyant ekle' });
    fireEvent.change(
      within(addDialog).getByPlaceholderText('Model ara veya yeni model adı yazın...'),
      { target: { value: 'Galaxy Note 20 Ultra' } }
    );
    fireEvent.change(within(addDialog).getByPlaceholderText('Renk adı (ör. Açık Mavi)'), {
      target: { value: 'Siyah' },
    });
    const spinbuttons = within(addDialog).getAllByRole('spinbutton');
    fireEvent.change(spinbuttons[0], { target: { value: '6' } });
    fireEvent.click(within(addDialog).getByRole('button', { name: /Varyantı Stoğa Ekle/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Yeni varyant ekle' })).not.toBeInTheDocument();
    });

    const criticalChip = screen.getByRole('button', { name: /Kritik/i });
    fireEvent.click(criticalChip);

    // 1..5 arası stoğa sahip tüm modeller Kritik altında görünmeli; >5 olanlar gizlenmeli
    expect(screen.getByRole('heading', { name: 'Galaxy S26 Ultra' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Galaxy Z Fold8' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Galaxy A57 5G' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Galaxy Note 20 Ultra' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Galaxy S26 Ultra 512 GB Siyah satış/i })
    ).not.toBeInTheDocument();

    const outChip = screen.getByRole('button', { name: /Tükendi/i });
    fireEvent.click(outChip);

    expect(screen.getByRole('heading', { name: 'Galaxy S26 Ultra' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Galaxy Z Fold8' })).not.toBeInTheDocument();
    expect(screen.getByText('Açık Mavi')).toBeInTheDocument();
  });

  it('renders 5-tab BottomNav including Hedefler and removes barcode/scanner/paste/note-import UI', async () => {
    render(<App />);

    const nav = screen.getByRole('navigation', { name: 'Ana menü' });
    const navButtons = within(nav).getAllByRole('button');
    expect(navButtons.map((b) => b.textContent?.trim())).toEqual([
      'Stok',
      'Hareketler',
      'Hedefler',
      'Rapor',
      'Ayarlar',
    ]);
    expect(within(nav).queryByRole('button', { name: /Tara|Barkod/i })).not.toBeInTheDocument();

    // "+ Ekle" formunda EAN Barkod alanı olmamalı
    fireEvent.click(screen.getByRole('button', { name: /^Ekle$/i }));
    const addDialog = await screen.findByRole('dialog', { name: 'Yeni varyant ekle' });
    expect(within(addDialog).queryByText(/EAN Barkod/i)).not.toBeInTheDocument();
    fireEvent.click(within(addDialog).getByRole('button', { name: 'Kapat' }));

    // "Ayarlar" ekranında "İşlem Bip Sesi" yer almalı, "Barkod Bip Sesi" olmamalı
    fireEvent.click(screen.getByRole('button', { name: 'Ayarlar' }));
    expect(screen.getByText('İşlem Bip Sesi')).toBeInTheDocument();
    expect(screen.queryByText('Barkod Bip Sesi')).not.toBeInTheDocument();
  });

  it('shows "Teknosa" header, restricts cloud settings edit access, and allows switching active staff without "Yeni" add-staff modal', () => {
    render(<App />);

    expect(screen.getByText('Teknosa')).toBeInTheDocument();
    expect(screen.queryByText('Teknosa Stand')).not.toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Senkronizasyon durumu' })).toHaveTextContent(
      'Hata'
    );

    fireEvent.click(screen.getByRole('button', { name: 'Ayarlar' }));

    expect(screen.getByRole('button', { name: 'Sefa' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gül' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mert' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Selin' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Yeni/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Bulut Ayarlarını Aç/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Gül' }));
    expect(
      screen.getByRole('button', { name: 'Aktif danışman Gül, ayarlara git' })
    ).toBeInTheDocument();
  });

  it('collapses Stock model cards as accordions and orders variants by Color > GB ascending', () => {
    seedTestInventory();
    render(<App />);

    const feHeader = screen.getByRole('button', { name: /Galaxy S26 FE/i });
    expect(feHeader).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.queryByRole('button', { name: /Galaxy S26 FE 128 GB Siyah satış/i })
    ).not.toBeInTheDocument();

    fireEvent.click(feHeader);
    expect(feHeader).toHaveAttribute('aria-expanded', 'true');

    const feCard = feHeader.closest('section')!;
    const saleButtons = within(feCard).getAllByRole('button', {
      name: /Galaxy S26 FE .* satış/i,
    });
    expect(saleButtons.map((btn) => btn.getAttribute('aria-label'))).toEqual([
      'Galaxy S26 FE 256 GB Açık Mavi satış',
      'Galaxy S26 FE 128 GB Siyah satış',
      'Galaxy S26 FE 256 GB Siyah satış',
      'Galaxy S26 FE 128 GB Su Yeşili satış',
      'Galaxy S26 FE 256 GB Su Yeşili satış',
    ]);
  });

  it('supports 3 active series filters, free model additions and deletion without any 13-model sync warnings or /13 model badge', async () => {
    seedTestInventory();
    render(<App />);

    // Yalnızca 3 aktif seri filtre butonu görünür olmalı
    expect(screen.getByRole('button', { name: 'S Serisi' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'A Serisi' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Z Serisi' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Note Serisi' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'M Serisi' })).not.toBeInTheDocument();

    // "+ Ekle" formunda 3 aktif seri ve Z Serisi kataloğunda Galaxy Z Fold8 Ultra yer almalı
    fireEvent.click(screen.getByRole('button', { name: /^Ekle$/i }));
    const addDialog = await screen.findByRole('dialog', { name: 'Yeni varyant ekle' });

    expect(within(addDialog).queryByRole('button', { name: 'Note Serisi' })).not.toBeInTheDocument();
    fireEvent.click(within(addDialog).getByRole('button', { name: 'Z Serisi' }));
    expect(within(addDialog).getByRole('button', { name: 'Galaxy Z Fold8 Ultra' })).toBeInTheDocument();
    fireEvent.click(within(addDialog).getByRole('button', { name: 'Galaxy Z Fold8 Ultra' }));
    fireEvent.change(within(addDialog).getByPlaceholderText('Renk adı (ör. Açık Mavi)'), {
      target: { value: 'Altın' },
    });
    fireEvent.click(
      within(addDialog).getByRole('button', { name: /Varyantı Stoğa Ekle/i })
    );

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Yeni varyant ekle' })).not.toBeInTheDocument();
    });

    // Z Serisi filtresiyle Galaxy Z Fold8 Ultra görünür, Galaxy S26 FE gizli olmalı
    fireEvent.click(screen.getByRole('button', { name: 'Z Serisi' }));
    expect(screen.getByRole('heading', { name: 'Galaxy Z Fold8 Ultra' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Galaxy S26 FE' })).not.toBeInTheDocument();

    // Tümü'ne dön ve katalog dışı yeni bir model (Galaxy S27 Ultra) ekle
    fireEvent.click(screen.getByRole('button', { name: 'Tümü' }));
    fireEvent.click(screen.getByRole('button', { name: /^Ekle$/i }));
    const customDialog = await screen.findByRole('dialog', { name: 'Yeni varyant ekle' });
    fireEvent.change(
      within(customDialog).getByPlaceholderText('Model ara veya yeni model adı yazın...'),
      { target: { value: 'Galaxy S27 Ultra' } }
    );
    fireEvent.change(within(customDialog).getByPlaceholderText('Renk adı (ör. Açık Mavi)'), {
      target: { value: 'Siyah' },
    });
    fireEvent.click(
      within(customDialog).getByRole('button', { name: /Varyantı Stoğa Ekle/i })
    );
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Yeni varyant ekle' })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'Galaxy S27 Ultra' })).toBeInTheDocument();

    // Galaxy S26 FE modelini komple kaldır (önce Vazgeç, sonra Onayla)
    const feHeader = screen.getByRole('button', { name: /Galaxy S26 FE/i });
    fireEvent.click(feHeader);

    fireEvent.click(screen.getByRole('button', { name: 'Galaxy S26 FE modelini kaldır' }));
    const deleteModal = await screen.findByRole('dialog', { name: 'Model kaldırma onayı' });
    expect(within(deleteModal).getByText('Galaxy S26 FE')).toBeInTheDocument();
    fireEvent.click(within(deleteModal).getByRole('button', { name: 'Vazgeç' }));
    expect(screen.getByRole('heading', { name: 'Galaxy S26 FE' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Galaxy S26 FE modelini kaldır' }));
    const confirmDeleteModal = await screen.findByRole('dialog', { name: 'Model kaldırma onayı' });
    fireEvent.click(
      within(confirmDeleteModal).getByRole('button', { name: /Evet, Modeli Kaldır/i })
    );

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Galaxy S26 FE' })).not.toBeInTheDocument();
    });

    // Katalog dışı model eklense de model silinse de 13-model uyarı banner'ı veya eşitleme butonu çıkmamalı
    expect(
      screen.queryByText('13 Aktif Samsung Modeli Kataloğu Hazır')
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '13 Aktif Modele Güncelle' })
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Ayarlar' }));
    expect(
      screen.queryByRole('button', { name: '13 Aktif Modele Eşitle' })
    ).not.toBeInTheDocument();

    const linksSection = screen.getByRole('region', { name: 'Model Linkleri' });
    expect(within(linksSection).queryByText(/\d+\/\d+\s*model/i)).not.toBeInTheDocument();
    const linksAccordionBtn = within(linksSection).getByRole('button', { name: /Model Linkleri/i });
    expect(linksAccordionBtn).toHaveAttribute('aria-expanded', 'false');
    expect(
      within(linksSection).queryByRole('button', { name: /Galaxy S27 Ultra/i })
    ).not.toBeInTheDocument();
    fireEvent.click(linksAccordionBtn);
    expect(linksAccordionBtn).toHaveAttribute('aria-expanded', 'true');
    expect(within(linksSection).getByRole('button', { name: /Galaxy S27 Ultra/i })).toBeInTheDocument();
  });

  it('prevents duplicate variant creation on +Ekle (even with different casing) and increments existing stock on CTA', async () => {
    seedTestInventory();
    render(<App />);

    // Mevcut S26 Ultra 512 GB Siyah başlangıçta 12 adet
    fireEvent.click(screen.getByRole('button', { name: /^Ekle$/i }));
    const addDialog = await screen.findByRole('dialog', { name: 'Yeni varyant ekle' });

    fireEvent.change(
      within(addDialog).getByPlaceholderText('Model ara veya yeni model adı yazın...'),
      { target: { value: 'galaxy s26 ultra' } }
    );
    fireEvent.click(within(addDialog).getByRole('button', { name: '512 GB' }));
    fireEvent.change(within(addDialog).getByPlaceholderText('Renk adı (ör. Açık Mavi)'), {
      target: { value: 'siyah' },
    });

    const spinbuttons = within(addDialog).getAllByRole('spinbutton');
    fireEvent.change(spinbuttons[0], { target: { value: '2' } });

    // Uyarı afişi görünür ve aynı CTA üzerinden mevcut stoğa +2 eklenir
    expect(within(addDialog).getByRole('alert')).toBeInTheDocument();
    expect(within(addDialog).getByText(/Bu varyant zaten stokta mevcut!/i)).toBeInTheDocument();

    // Form submit edilse bile mükerrer satır açılmaz
    fireEvent.click(within(addDialog).getByRole('button', { name: /Varyantı Stoğa Ekle/i }));
    const addExistingBtn = await within(addDialog).findByRole('button', {
      name: /Mevcut stoğa \+2 ekle/i,
    });
    expect(screen.getByRole('dialog', { name: 'Yeni varyant ekle' })).toBeInTheDocument();

    fireEvent.click(addExistingBtn);

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Yeni varyant ekle' })).not.toBeInTheDocument();
    });

    const ultraHeader = screen.getByRole('button', { name: /Galaxy S26 Ultra/i });
    fireEvent.click(ultraHeader);
    fireEvent.click(screen.getByRole('button', { name: /^512 GB \(/i }));

    const saleButtons = screen.getAllByRole('button', {
      name: /Galaxy S26 Ultra 512 GB Siyah satış/i,
    });
    expect(saleButtons).toHaveLength(1);
    expect(within(saleButtons[0].parentElement!).getByText('14')).toBeInTheDocument();
  });

  it('records a return on undoLastAction so "Bugün Satış" decreases back down and shows unfiltered count on "Modeli Kaldır"', async () => {
    seedTestInventory();
    render(<App />);

    const ultraHeaderBefore = screen.getByRole('button', { name: /Galaxy S26 Ultra/i });
    const fullTextBefore = ultraHeaderBefore.textContent ?? '';
    const fullCountMatch = fullTextBefore.match(/(\d+)\s*renk\s*[•·]\s*(\d+)\s*seçenek\s*(\d+)\s*adet/i);
    expect(fullCountMatch).not.toBeNull();
    const expectedVariants = fullCountMatch![2];
    const expectedTotalUnits = fullCountMatch![3];

    const salesTileBefore = screen.getByText('Bugün Satış').parentElement!;
    const initialSales = Number(salesTileBefore.querySelectorAll('p')[1]?.textContent ?? '0');

    // S26 Ultra satış yap (-1) -> Bugün Satış +1 artmalı -> Geri Al -> tekrar eski sayısına dönmeli
    fireEvent.click(ultraHeaderBefore);
    const minusBtn = screen.getByRole('button', {
      name: /Galaxy S26 Ultra 256 GB Siyah satış/i,
    });
    fireEvent.click(minusBtn);
    const decDialog = screen.getByRole('dialog', { name: 'Stok azaltma onayı' });
    fireEvent.click(within(decDialog).getByRole('button', { name: /Stok Düş \(-1\)/i }));

    await waitFor(() => {
      const salesTile = screen.getByText('Bugün Satış').parentElement!;
      expect(within(salesTile).getByText(String(initialSales + 1))).toBeInTheDocument();
    });

    const undoBtn = await screen.findByRole('button', { name: /Geri Al/i });
    fireEvent.click(undoBtn);

    await waitFor(() => {
      const salesTile = screen.getByText('Bugün Satış').parentElement!;
      expect(within(salesTile).getByText(String(initialSales))).toBeInTheDocument();
    });

    // "Kritik" filtresindeyken Galaxy S26 Ultra "Modeli Kaldır" tam filtresiz sayıyı göstermeli
    fireEvent.click(screen.getByRole('button', { name: /Kritik/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Galaxy S26 Ultra modelini kaldır' }));

    const deleteModal = await screen.findByRole('dialog', { name: 'Model kaldırma onayı' });
    expect(
      within(deleteModal).getByText(
        new RegExp(`${expectedVariants}\\s*seçenek\\s*[•·]\\s*${expectedTotalUnits}\\s*adet`)
      )
    ).toBeInTheDocument();
  });

  it('rejects invalid JSON backup uploads cleanly in Settings', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Ayarlar' }));

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).toBeTruthy();

    const invalidFile = new File(['{not valid json'], 'bad-backup.json', {
      type: 'application/json',
    });
    fireEvent.change(fileInput, { target: { files: [invalidFile] } });

    expect(await screen.findByText('JSON formatı ayrıştırılamadı.')).toBeInTheDocument();
  });

  it('renders LoginScreen with xyz@teknosa.app placeholder, validates inputs, handles submit/errors, and exposes no sign-up UI', async () => {
    const onSignIn = vi
      .fn<(email: string, password: string) => Promise<{ ok: boolean; error?: string }>>()
      .mockResolvedValueOnce({ ok: false, error: 'E-posta veya erişim anahtarı hatalı.' })
      .mockResolvedValueOnce({ ok: true });

    render(<LoginScreen onSignIn={onSignIn} storeCode="TEKNOSA-SAMSUNG-01" />);

    const emailInput = screen.getByPlaceholderText('xyz@teknosa.app');
    const passwordInput = screen.getByPlaceholderText('Erişim anahtarını girin...');
    const submitBtn = screen.getByRole('button', { name: 'Giriş Yap' });

    expect(emailInput).toBeInTheDocument();
    expect(passwordInput).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Kayıt Ol|Hesap Oluştur/i })).not.toBeInTheDocument();

    // Boş formda sunucuya istek gitmeden doğrulama hatası gösterilir
    fireEvent.click(submitBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Lütfen danışman e-postasını veya kısa adını girin.'
    );
    expect(onSignIn).not.toHaveBeenCalled();

    // Hatalı anahtar uyarısı gösterilir
    fireEvent.change(emailInput, { target: { value: 'danisman1@example.com' } });
    fireEvent.change(passwordInput, { target: { value: 'yanlis-sifre' } });
    fireEvent.click(submitBtn);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'E-posta veya erişim anahtarı hatalı.'
    );

    // Doğru kimlik bilgileri iletilir
    fireEvent.change(passwordInput, { target: { value: 'dogru-anahtar' } });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(onSignIn).toHaveBeenNthCalledWith(2, 'danisman1@example.com', 'dogru-anahtar');
    });
  });

  it('separates store transfer ("Sevk") from customer sales in Stock KPI, Movements, and reversal', async () => {
    seedTestInventory();
    render(<App />);

    const salesTile = screen.getByText('Bugün Satış').parentElement!;
    const initialSales = Number(salesTile.querySelectorAll('p')[1]?.textContent ?? '0');

    // S26 Ultra 512 GB Siyah stoğundan 2 adet Sevk yap
    const ultraHeader = screen.getByRole('button', { name: /Galaxy S26 Ultra/i });
    fireEvent.click(ultraHeader);
    fireEvent.click(screen.getByRole('button', { name: /^512 GB \(/i }));

    const minusBtn = screen.getByRole('button', {
      name: /Galaxy S26 Ultra 512 GB Siyah satış/i,
    });
    const rowActions = minusBtn.parentElement!;
    expect(within(rowActions).getByText('12')).toBeInTheDocument();

    fireEvent.click(minusBtn);
    const dialog = screen.getByRole('dialog', { name: 'Stok azaltma onayı' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Sevk' }));
    expect(within(dialog).getByText('Mağaza sevki yapılacaktır')).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText('Sevk adedi'), { target: { value: '2' } });
    fireEvent.change(within(dialog).getByLabelText('Sevk notu'), {
      target: { value: 'İstinyePark şube' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /Sevk · Stok Düş \(-2\)/i }));

    await waitFor(() => {
      expect(within(rowActions).getByText('10')).toBeInTheDocument();
    });

    // Bugün Satış KPI kesinlikle artmamalı
    expect(
      Number(screen.getByText('Bugün Satış').parentElement!.querySelectorAll('p')[1]?.textContent)
    ).toBe(initialSales);

    // Hareketler sekmesinde Sevk -2 rozeti ve Bugün Sevk özeti görünmeli; Sevki Geri Al çalışmalı
    fireEvent.click(screen.getByRole('button', { name: 'Hareketler' }));
    expect(screen.getByText('Bugün Sevk')).toBeInTheDocument();
    expect(screen.getByText('Sevk -2')).toBeInTheDocument();
    expect(screen.getByText('İstinyePark şube')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sevki Geri Al' }));
    expect(await screen.findByText('Sevk Geri Alındı')).toBeInTheDocument();

    // Satış sayısı hala değişmemiş olmalı
    fireEvent.click(screen.getByRole('button', { name: 'Stok' }));
    expect(
      Number(screen.getByText('Bugün Satış').parentElement!.querySelectorAll('p')[1]?.textContent)
    ).toBe(initialSales);
  });

  it('supports per-variant Teknosa price tracking via PriceUpdateSheet without Toplu Yapıştır tab and shows ₺ prices only inside expanded ModelCard', async () => {
    seedTestInventory();
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Teknosa fiyatlarını güncelle' }));
    const priceDialog = await screen.findByRole('dialog', { name: 'Teknosa fiyat takibi' });
    expect(within(priceDialog).queryByRole('button', { name: /Toplu Yapıştır/i })).not.toBeInTheDocument();

    // 1. Hızlı Liste akordeonu varsayılan kapalı olmalı; arama yapınca otomatik açılmalı, temizlenince kapanmalı
    const ultraPriceAccordion = within(priceDialog).getByRole('button', {
      name: /Galaxy S26 Ultra/i,
    });
    expect(ultraPriceAccordion).toHaveAttribute('aria-expanded', 'false');

    const priceSearchInput = within(priceDialog).getByLabelText('Fiyat listesinde ara');
    fireEvent.change(priceSearchInput, { target: { value: 'Z Flip8' } });
    expect(
      within(priceDialog).getByRole('button', { name: /Galaxy Z Flip8/i })
    ).toHaveAttribute('aria-expanded', 'true');
    fireEvent.change(priceSearchInput, { target: { value: '' } });

    const ultraPriceAccordionAfterClear = within(priceDialog).getByRole('button', {
      name: /Galaxy S26 Ultra/i,
    });
    expect(ultraPriceAccordionAfterClear).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(ultraPriceAccordionAfterClear);
    expect(ultraPriceAccordionAfterClear).toHaveAttribute('aria-expanded', 'true');

    const s26UltraBlackPriceInput = within(priceDialog).getByLabelText(
      'Galaxy S26 Ultra 512 GB Siyah Teknosa fiyatı'
    );
    fireEvent.change(s26UltraBlackPriceInput, { target: { value: '99999' } });
    fireEvent.click(within(priceDialog).getByRole('button', { name: /Değişiklikleri Kaydet \(1\)/i }));

    expect(
      await within(priceDialog).findByText(/1 varyantın Teknosa fiyatı güncellendi\./i)
    ).toBeInTheDocument();

    fireEvent.click(within(priceDialog).getByRole('button', { name: 'Kapat' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Teknosa fiyat takibi' })).not.toBeInTheDocument();
    });

    // Akordeon kapalıyken model kartı başlığında fiyat yazmamalı
    const ultraHeader = screen.getByRole('button', { name: /Galaxy S26 Ultra/i });
    expect(ultraHeader.textContent).not.toContain('₺');

    // Akordeon açıldığında yalnızca Siyah 512 GB satırında fiyat rozeti görünmeli (Mor etkilenmemeli)
    fireEvent.click(ultraHeader);
    const ultraCard = ultraHeader.closest('section')!;
    expect(
      within(ultraCard).getByRole('button', {
        name: /512 GB Siyah Teknosa fiyatı ₺99\.999 — linki aç/i,
      })
    ).toBeInTheDocument();
    expect(
      within(ultraCard).queryByRole('button', {
        name: /512 GB Mor Teknosa fiyatı/i,
      })
    ).not.toBeInTheDocument();
  });

  it('enforces per-variant URL/price isolation across Model Linkleri, ModelCard inline dialog, and VariantDetailSheet', async () => {
    seedTestInventory();
    render(<App />);

    // 1. Önce Galaxy S26 Ultra 512 GB Siyah için fiyat kaydet (₺99.999)
    fireEvent.click(screen.getByRole('button', { name: 'Teknosa fiyatlarını güncelle' }));
    const priceDialog = await screen.findByRole('dialog', { name: 'Teknosa fiyat takibi' });
    fireEvent.click(within(priceDialog).getByRole('button', { name: /Galaxy S26 Ultra/i }));
    fireEvent.change(
      within(priceDialog).getByLabelText('Galaxy S26 Ultra 512 GB Siyah Teknosa fiyatı'),
      { target: { value: '99999' } }
    );
    fireEvent.click(within(priceDialog).getByRole('button', { name: /Değişiklikleri Kaydet \(1\)/i }));
    expect(await within(priceDialog).findByText(/Teknosa fiyatı güncellendi\./i)).toBeInTheDocument();
    fireEvent.click(within(priceDialog).getByRole('button', { name: 'Kapat' }));

    // 2. Ayarlar -> Model Linkleri akordeonunu aç ve 512 GB Siyah için Teknosa URL kaydet; mevcut fiyat korunmalı ve Mor etkilenmemeli
    fireEvent.click(screen.getByRole('button', { name: 'Ayarlar' }));
    const linksSection = screen.getByRole('region', { name: 'Model Linkleri' });
    fireEvent.click(within(linksSection).getByRole('button', { name: /Model Linkleri/i }));
    fireEvent.click(within(linksSection).getByRole('button', { name: /Galaxy S26 Ultra/i }));

    const targetUrl = 'https://www.teknosa.com/samsung-galaxy-s26-ultra-512-gb-siyah-p-125079999';
    const blackUrlInput = within(linksSection).getByLabelText(
      'Galaxy S26 Ultra 512 GB Siyah Teknosa linki'
    );
    fireEvent.change(blackUrlInput, { target: { value: targetUrl } });
    fireEvent.click(
      within(linksSection).getByRole('button', { name: 'Galaxy S26 Ultra 512 GB Siyah kaydet' })
    );
    expect(await within(linksSection).findByText('Teknosa linki kaydedildi.')).toBeInTheDocument();
    expect(
      within(linksSection).getByLabelText('Galaxy S26 Ultra 512 GB Siyah Teknosa fiyatı')
    ).toHaveValue('99.999');
    expect(
      within(linksSection).getByLabelText('Galaxy S26 Ultra 512 GB Mor Teknosa linki')
    ).toHaveValue('');

    // 3. Stok ekranında akordeon kapalıyken fiyat yazmaz; açınca 512 GB Siyah fiyat rozetine tıklanır
    fireEvent.click(screen.getByRole('button', { name: 'Stok' }));
    const ultraAccordionBtn = screen.getByRole('button', { name: /Galaxy S26 Ultra/i });
    expect(ultraAccordionBtn.textContent).not.toContain('₺');
    fireEvent.click(ultraAccordionBtn);

    const ultraCard = ultraAccordionBtn.closest('section')!;
    const priceBadgeBtn = within(ultraCard).getByRole('button', {
      name: /512 GB Siyah Teknosa fiyatı ₺99\.999 — linki aç/i,
    });
    fireEvent.click(priceBadgeBtn);

    // 4. "Teknosa linki açılsın mı?" diyaloğunda URL ve "Linki Aç" doğrulanır, ardından inline fiyat güncelleme test edilir
    const linkDialog = await screen.findByRole('dialog', { name: 'Teknosa linki açma onayı' });
    expect(within(linkDialog).getByText('Teknosa linki açılsın mı?')).toBeInTheDocument();
    expect(
      within(linkDialog).getByText('Galaxy S26 Ultra • 512 GB • Siyah')
    ).toBeInTheDocument();
    expect(within(linkDialog).getByRole('link', { name: /Linki Aç/i })).toHaveAttribute(
      'href',
      targetUrl
    );

    const inlinePriceInput = within(linkDialog).getByLabelText(/Bu rengin fiyatını güncelle/i);
    fireEvent.change(inlinePriceInput, { target: { value: '94999' } });
    fireEvent.click(within(linkDialog).getByRole('button', { name: 'Kaydet' }));
    expect(
      await within(linkDialog).findByText(/Siyah 512 GB fiyatı güncellendi: ₺94\.999/i)
    ).toBeInTheDocument();
    fireEvent.click(within(linkDialog).getByRole('button', { name: 'Kapat' }));

    expect(
      within(ultraCard).getByRole('button', {
        name: /512 GB Siyah Teknosa fiyatı ₺94\.999 — linki aç/i,
      })
    ).toBeInTheDocument();
    expect(
      within(ultraCard).queryByRole('button', { name: /512 GB Mor Teknosa fiyatı/i })
    ).not.toBeInTheDocument();

    // 5. VariantDetailSheet'te barkod alanı veya "Aynı GB'daki diğer renklere" kutusu olmamalı
    const blackVariantRowBtn = within(ultraCard)
      .getByRole('button', { name: /512 GB Siyah Teknosa fiyatı ₺94\.999 — linki aç/i })
      .parentElement!.querySelector('button')!;
    fireEvent.click(blackVariantRowBtn);
    const detailDialog = await screen.findByRole('dialog', {
      name: /Galaxy S26 Ultra Siyah detayları/i,
    });
    expect(within(detailDialog).queryByText(/Kayıtlı Barkodlar/i)).not.toBeInTheDocument();
    expect(within(detailDialog).queryByText(/Kamera ile Barkod Bağla/i)).not.toBeInTheDocument();
    expect(
      within(detailDialog).queryByRole('checkbox', {
        name: /Aynı GB'daki diğer renklere/i,
      })
    ).not.toBeInTheDocument();
  });

  it('hides row price badge completely when variant stock drops to 0, omits EAN badges, and prevents duplicate model cards while keeping 4G/5G distinct', async () => {
    seedTestInventory();
    render(<App />);

    // 1. 1 adet stoklu Galaxy Note 20 Ultra ekle ve fiyat tanımla
    fireEvent.click(screen.getByRole('button', { name: /^Ekle$/i }));
    const addDialog = await screen.findByRole('dialog', { name: 'Yeni varyant ekle' });
    fireEvent.change(
      within(addDialog).getByPlaceholderText('Model ara veya yeni model adı yazın...'),
      { target: { value: 'Galaxy Note 20 Ultra' } }
    );
    fireEvent.click(within(addDialog).getByRole('button', { name: '256 GB' }));
    fireEvent.change(within(addDialog).getByPlaceholderText('Renk adı (ör. Açık Mavi)'), {
      target: { value: 'Siyah' },
    });
    const noteSpinbuttons = within(addDialog).getAllByRole('spinbutton');
    fireEvent.change(noteSpinbuttons[0], { target: { value: '1' } });
    fireEvent.click(within(addDialog).getByRole('button', { name: /Varyantı Stoğa Ekle/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Yeni varyant ekle' })).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Teknosa fiyatlarını güncelle' }));
    const priceDialog = await screen.findByRole('dialog', { name: 'Teknosa fiyat takibi' });
    fireEvent.click(within(priceDialog).getByRole('button', { name: /Galaxy Note 20 Ultra/i }));
    fireEvent.change(
      within(priceDialog).getByLabelText('Galaxy Note 20 Ultra 256 GB Siyah Teknosa fiyatı'),
      { target: { value: '49999' } }
    );
    fireEvent.click(within(priceDialog).getByRole('button', { name: /Değişiklikleri Kaydet \(1\)/i }));
    expect(await within(priceDialog).findByText(/Teknosa fiyatı güncellendi\./i)).toBeInTheDocument();
    fireEvent.click(within(priceDialog).getByRole('button', { name: 'Kapat' }));

    // Akordeon kapalıyken fiyat gizli; açıldığında stok > 0 olan varyant satırında fiyat rozeti görünür ve EAN rozeti yoktur
    const noteHeader = screen.getByRole('button', { name: /Galaxy Note 20 Ultra/i });
    expect(noteHeader.textContent).not.toContain('₺49.999');
    const noteCard = noteHeader.closest('section')!;
    fireEvent.click(noteHeader);
    expect(
      within(noteCard).getByRole('button', {
        name: /256 GB Siyah Teknosa fiyatı ₺49\.999 — linki aç/i,
      })
    ).toBeInTheDocument();
    expect(within(noteCard).queryByText('EAN')).not.toBeInTheDocument();
    expect(
      within(noteCard).queryByRole('button', { name: /barkod ekle/i })
    ).not.toBeInTheDocument();

    // Son 1 adedi satarak stoğu 0'a düşür -> varyant satırındaki fiyat rozeti tamamen gizlenmeli
    fireEvent.click(
      within(noteCard).getByRole('button', { name: /Galaxy Note 20 Ultra 256 GB Siyah satış/i })
    );
    const saleDialog = screen.getByRole('dialog', { name: 'Stok azaltma onayı' });
    fireEvent.click(within(saleDialog).getByRole('button', { name: /Satış · Stok Düş \(-1\)/i }));

    await waitFor(() => {
      expect(
        within(noteCard).queryByRole('button', { name: /Teknosa fiyatı .* — linki aç/i })
      ).not.toBeInTheDocument();
    });
    expect(noteCard.textContent).not.toContain('₺49.999');

    // 2. "Samsung Galaxy S26 Ultra" eklendiğinde ikinci model kartı açılmaz, mevcut karta birleşir
    fireEvent.click(screen.getByRole('button', { name: /^Ekle$/i }));
    const dupDialog = await screen.findByRole('dialog', { name: 'Yeni varyant ekle' });
    fireEvent.click(within(dupDialog).getByRole('button', { name: '1 TB' }));
    fireEvent.change(within(dupDialog).getByPlaceholderText('Renk adı (ör. Açık Mavi)'), {
      target: { value: 'Mor' },
    });
    fireEvent.change(
      within(dupDialog).getByPlaceholderText('Model ara veya yeni model adı yazın...'),
      { target: { value: 'Samsung Galaxy S26 Ultra' } }
    );
    expect(
      within(dupDialog).getByText(/Bu model stokta kayıtlı \(Galaxy S26 Ultra\)/i)
    ).toBeInTheDocument();
    fireEvent.click(within(dupDialog).getByRole('button', { name: /Varyantı Stoğa Ekle/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Yeni varyant ekle' })).not.toBeInTheDocument();
    });
    expect(screen.getAllByRole('heading', { name: 'Galaxy S26 Ultra' })).toHaveLength(1);

    // 3. 4G ve 5G modeller ayrı model kartları olarak kalmalı
    for (const modelName of ['Galaxy A17 4G', 'Galaxy A17 5G']) {
      fireEvent.click(screen.getByRole('button', { name: /^Ekle$/i }));
      const aDialog = await screen.findByRole('dialog', { name: 'Yeni varyant ekle' });
      fireEvent.click(within(aDialog).getByRole('button', { name: 'A Serisi' }));
      fireEvent.change(
        within(aDialog).getByPlaceholderText('Model ara veya yeni model adı yazın...'),
        { target: { value: modelName } }
      );
      fireEvent.click(within(aDialog).getByRole('button', { name: /Varyantı Stoğa Ekle/i }));
      await waitFor(() => {
        expect(screen.queryByRole('dialog', { name: 'Yeni varyant ekle' })).not.toBeInTheDocument();
      });
    }

    expect(screen.getByRole('heading', { name: 'Galaxy A17 4G' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Galaxy A17 5G' })).toBeInTheDocument();
  });

  it('shows retroactive date-range & series-based sales report accordion in ReportsView and excludes Sevk from Net Satış', async () => {
    seedTestInventory();
    render(<App />);

    // 1. S Serisi (Galaxy S26 Ultra 512 GB Siyah) için +1 satış yap
    fireEvent.click(screen.getByRole('button', { name: /Galaxy S26 Ultra/i }));
    fireEvent.click(
      screen.getByRole('button', { name: /Galaxy S26 Ultra 512 GB Siyah satış/i })
    );
    const saleDialog = screen.getByRole('dialog', { name: 'Stok azaltma onayı' });
    fireEvent.click(within(saleDialog).getByRole('button', { name: /Satış · Stok Düş \(-1\)/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Stok azaltma onayı' })).not.toBeInTheDocument();
    });

    // 2. A Serisi (Galaxy A57 5G 128 GB Grafit) için 2 adet Sevk yap (Net Satışa dahil olmamalı)
    fireEvent.click(screen.getByRole('button', { name: /Galaxy A57 5G/i }));
    fireEvent.click(
      screen.getByRole('button', { name: /Galaxy A57 5G 128 GB Grafit satış/i })
    );
    const sevkDialog = screen.getByRole('dialog', { name: 'Stok azaltma onayı' });
    fireEvent.click(within(sevkDialog).getByRole('button', { name: 'Sevk' }));
    fireEvent.change(within(sevkDialog).getByLabelText('Sevk adedi'), { target: { value: '2' } });
    fireEvent.click(within(sevkDialog).getByRole('button', { name: /Sevk · Stok Düş \(-2\)/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Stok azaltma onayı' })).not.toBeInTheDocument();
    });

    // 3. Rapor sekmesini aç; Notlardan Toplu İçe Aktar olmamalı ve Geriye Dönük Rapor varsayılan kapalı başlamalı
    fireEvent.click(screen.getByRole('button', { name: 'Rapor' }));
    expect(screen.queryByText(/Notlardan Toplu İçe Aktar/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Google Keep/i)).not.toBeInTheDocument();

    const retroToggleBtn = await screen.findByRole('button', {
      name: /Geriye Dönük Satış & Seri Raporu/i,
    });
    expect(retroToggleBtn).toHaveAttribute('aria-expanded', 'false');
    const reportSection = retroToggleBtn.closest('section')!;
    expect(within(reportSection).queryByRole('button', { name: 'Bugün' })).not.toBeInTheDocument();

    // Akordeonu aç
    fireEvent.click(retroToggleBtn);
    expect(retroToggleBtn).toHaveAttribute('aria-expanded', 'true');

    // "Bugün" önayarını seç ve KPI'ları kontrol et (Seed bugün satışları + 1 S26 Ultra = netSatış, Sevk = 2)
    fireEvent.click(within(reportSection).getByRole('button', { name: 'Bugün' }));

    const netTile = within(reportSection).getByText('Net Satış').closest('div')!;
    const sevkTile = within(reportSection).getByText('Sevk (Hariç)').closest('div')!;
    await waitFor(() => {
      expect(within(sevkTile).getByText('2')).toBeInTheDocument();
    });
    const todayTotalNet = Number(netTile.querySelectorAll('p')[1]?.textContent ?? '0');
    expect(todayTotalNet).toBeGreaterThanOrEqual(1);

    // Seri dağılımında S Serisi açılıp Galaxy S26 Ultra model kırılımı görülebilmeli
    const sSeriesRowBtn = within(reportSection).getByRole('button', { name: /S Serisi/i, expanded: false });
    fireEvent.click(sSeriesRowBtn);
    expect(within(reportSection).getByText('Galaxy S26 Ultra')).toBeInTheDocument();

    // Seri filtresi: A Serisi seçildiğinde S Serisi gizlenmeli; Sevk (Hariç) 2 kalmalı
    const seriesBar = within(reportSection).getByRole('button', { name: 'A Serisi' }).parentElement!;
    fireEvent.click(within(seriesBar).getByRole('button', { name: 'A Serisi' }));
    expect(within(reportSection).queryByText('Galaxy S26 Ultra')).not.toBeInTheDocument();
    expect(within(sevkTile).getByText('2')).toBeInTheDocument();

    // Tümü + Danışman filtresi ("Sefa")
    fireEvent.click(within(seriesBar).getByRole('button', { name: 'Tümü' }));
    fireEvent.click(within(reportSection).getByRole('button', { name: 'Sefa' }));
    expect(Number(netTile.querySelectorAll('p')[1]?.textContent ?? '0')).toBeLessThanOrEqual(
      todayTotalNet
    );
    fireEvent.click(within(reportSection).getByRole('button', { name: 'Tüm Danışmanlar' }));

    // Özel geçmiş tarih aralığı seçildiğinde kayıt bulunamaz (Net Satış = 0)
    fireEvent.change(within(reportSection).getByLabelText('Başlangıç tarihi'), {
      target: { value: '2020-01-01' },
    });
    fireEvent.change(within(reportSection).getByLabelText('Bitiş tarihi'), {
      target: { value: '2020-01-02' },
    });
    await waitFor(() => {
      expect(
        within(reportSection).getByText('Seçili tarih aralığı ve filtreler için satış kaydı bulunamadı.')
      ).toBeInTheDocument();
    });
    expect(within(netTile).getByText('0')).toBeInTheDocument();
  });

  it('opens Hedefler tab, edits monthly targets to unlock Flagship/Mass commission, expands segments, and keeps Prim Oran Tablosu collapsed by default', async () => {
    seedTestInventory();
    render(<App />);

    // 1. Bir satış (S26 Ultra) ve bir Sevk (A57 5G) yap
    fireEvent.click(screen.getByRole('button', { name: /Galaxy S26 Ultra/i }));
    fireEvent.click(
      screen.getByRole('button', { name: /Galaxy S26 Ultra 512 GB Siyah satış/i })
    );
    const saleDialog = screen.getByRole('dialog', { name: 'Stok azaltma onayı' });
    fireEvent.click(within(saleDialog).getByRole('button', { name: /Satış · Stok Düş \(-1\)/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Stok azaltma onayı' })).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Galaxy A57 5G/i }));
    fireEvent.click(
      screen.getByRole('button', { name: /Galaxy A57 5G 128 GB Grafit satış/i })
    );
    const sevkDialog = screen.getByRole('dialog', { name: 'Stok azaltma onayı' });
    fireEvent.click(within(sevkDialog).getByRole('button', { name: 'Sevk' }));
    fireEvent.change(within(sevkDialog).getByLabelText('Sevk adedi'), { target: { value: '2' } });
    fireEvent.click(within(sevkDialog).getByRole('button', { name: /Sevk · Stok Düş \(-2\)/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Stok azaltma onayı' })).not.toBeInTheDocument();
    });

    // 2. Hedefler sekmesini aç
    fireEvent.click(screen.getByRole('button', { name: 'Hedefler' }));
    expect(await screen.findByText('Kazanılan Toplam Prim')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'FLAGSHIP' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'MASS' })).toBeInTheDocument();
    expect(screen.getByText(/2 sevk hariç/i)).toBeInTheDocument();
    const belowBadges = screen.getAllByText('Baraj Altı');
    expect(belowBadges[0].className).toContain('bg-rose-100');

    // Prim Oran Tablosu varsayılan kapalı başlamalı
    const rateTableToggle = screen.getByRole('button', {
      name: /Prim Oran Tablosu \(Other Cities\)/i,
    });
    expect(rateTableToggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(/₺250 \/ ₺350 \/ ₺500/i)).not.toBeInTheDocument();

    // 3. Aylık hedefleri 5 Flagship / 4 Mass olarak güncelle ki seed+satış verisiyle prim açılsın
    fireEvent.click(screen.getByRole('button', { name: /Hedefleri Düzenle/i }));
    fireEvent.change(screen.getByLabelText('Flagship %100 Hedefi'), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('Mass %100 Hedefi'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));

    expect(await screen.findByText(/hedefleri kaydedildi\./i)).toBeInTheDocument();

    // Kazanılan Toplam Prim ₺0 olmamalı ve %100 Tamamlandı rozetleri yeşil tonda görünmeli
    await waitFor(() => {
      const completedBadges = screen.getAllByText('%100 Tamamlandı');
      expect(completedBadges.length).toBeGreaterThanOrEqual(1);
      expect(completedBadges[0].className).toContain('from-emerald-500');
    });
    const heroCard = screen.getByText('Kazanılan Toplam Prim').closest('section')!;
    expect(heroCard.textContent).not.toContain('Kazanılan Toplam Prim₺0');

    // 4. Flagship High segmenti açıldığında Galaxy S26 Ultra model kırılımı görünmeli
    const flagshipHighBtn = screen.getByRole('button', { name: /Flagship High/i });
    expect(flagshipHighBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(flagshipHighBtn);
    expect(flagshipHighBtn).toHaveAttribute('aria-expanded', 'true');
    expect(within(flagshipHighBtn.parentElement!).getByText('Galaxy S26 Ultra')).toBeInTheDocument();

    // 5. Prim Oran Tablosu akordeonunu aç
    fireEvent.click(rateTableToggle);
    expect(rateTableToggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/₺250 \/ ₺350 \/ ₺500/i)).toBeInTheDocument();
  });

  it('shows unread critical stock notifications (<= 5) strictly inside top-right NotificationBell dropdown without screen pop-ups', async () => {
    seedTestInventory();
    render(<App />);

    // 1. Panel kapalıyken ekranda otomatik pop-up / "[Kritik Stok!]" uyarısı olmamalı
    expect(screen.queryByText('[Kritik Stok!]')).not.toBeInTheDocument();

    const bellBtn = screen.getByRole('button', { name: /Bildirimler/i });
    expect(bellBtn).toHaveAttribute('aria-expanded', 'false');
    const initialBadge = screen.getByTestId('notification-unread-badge');
    const initialUnreadCount = Number(initialBadge.textContent);
    expect(initialUnreadCount).toBeGreaterThan(0);

    // 2. Bildirimler dropdown paneli açıldığında tam okunmamış sayısı kadar [Kritik Stok!] satırı görünmeli
    fireEvent.click(bellBtn);
    expect(bellBtn).toHaveAttribute('aria-expanded', 'true');

    const notifDialog = screen.getByRole('dialog', { name: 'Kritik stok bildirimleri' });
    const criticalTags = within(notifDialog).getAllByText('[Kritik Stok!]');
    expect(criticalTags).toHaveLength(initialUnreadCount);
    expect(within(notifDialog).getByText(`${initialUnreadCount} okunmamış`).className).toContain(
      'whitespace-nowrap'
    );
    expect(within(notifDialog).getByText('Tükendi (0 adet)')).toBeInTheDocument();

    // 3. "Tümünü Okundu İşaretle" ayrı satırda whitespace-nowrap ile yer almalı ve tıklanınca rozeti sıfırlamalı
    const markAllBtn = within(notifDialog).getByRole('button', { name: /Tümünü Okundu İşaretle/i });
    expect(markAllBtn.className).toContain('whitespace-nowrap');
    fireEvent.click(markAllBtn);
    expect(screen.queryByTestId('notification-unread-badge')).not.toBeInTheDocument();

    fireEvent.click(within(notifDialog).getByRole('button', { name: 'Bildirim panelini kapat' }));
    expect(screen.queryByRole('dialog', { name: 'Kritik stok bildirimleri' })).not.toBeInTheDocument();

    // 4. Stoğu 6 olan Galaxy S26 FE 256 GB Siyah'tan 1 adet düş (5 adet -> kritik eşik!)
    fireEvent.click(screen.getByRole('button', { name: /Galaxy S26 FE/i }));
    fireEvent.click(
      screen.getByRole('button', { name: /Galaxy S26 FE 256 GB Siyah satış/i })
    );
    const saleDialog = screen.getByRole('dialog', { name: 'Stok azaltma onayı' });
    fireEvent.click(within(saleDialog).getByRole('button', { name: /Satış · Stok Düş \(-1\)/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Stok azaltma onayı' })).not.toBeInTheDocument();
    });

    // Okunmamış rozeti 1 olmalı ve ekranda pop-up çıkmamalı
    expect(screen.getByTestId('notification-unread-badge')).toHaveTextContent('1');
    expect(screen.queryByText('[Kritik Stok!]')).not.toBeInTheDocument();

    // 5. Okunmamış satıra tıklayınca panel kapanır, VariantDetailSheet açılır ve rozet temizlenir
    fireEvent.click(screen.getByRole('button', { name: /Bildirimler/i }));
    const reopenedDialog = screen.getByRole('dialog', { name: 'Kritik stok bildirimleri' });
    const s26FeNotifRow = within(reopenedDialog)
      .getAllByRole('button')
      .find((btn) => btn.textContent?.includes('Galaxy S26 FE') && btn.textContent?.includes('256 GB • Siyah'));
    expect(s26FeNotifRow).toBeDefined();
    expect(within(s26FeNotifRow!).getByText('5 adet')).toBeInTheDocument();
    fireEvent.click(s26FeNotifRow!);

    expect(screen.queryByRole('dialog', { name: 'Kritik stok bildirimleri' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('notification-unread-badge')).not.toBeInTheDocument();
    expect(
      await screen.findByRole('dialog', { name: /Galaxy S26 FE Siyah detayları/i })
    ).toBeInTheDocument();
  });

  it('supports Toplu Satış inside stock deduction confirmation dialog and updates Stock KPI and Movements atomically', async () => {
    seedTestInventory();
    render(<App />);

    const salesTileBefore = screen.getByText('Bugün Satış').parentElement!;
    const initialSales = Number(salesTileBefore.querySelectorAll('p')[1]?.textContent ?? '0');

    // 1. S26 Ultra kartını aç ve 512 GB sekmesine geç
    fireEvent.click(screen.getByRole('button', { name: /Galaxy S26 Ultra/i }));
    fireEvent.click(screen.getByRole('button', { name: /^512 GB \(/i }));

    // 1 adetli varyantta (Mor) "Toplu Satış" pasif olmalı
    fireEvent.click(
      screen.getByRole('button', { name: /Galaxy S26 Ultra 512 GB Mor satış/i })
    );
    const singleDialog = screen.getByRole('dialog', { name: 'Stok azaltma onayı' });
    expect(within(singleDialog).getByRole('button', { name: 'Toplu Satış' })).toBeDisabled();
    fireEvent.click(within(singleDialog).getByRole('button', { name: 'Vazgeç' }));

    // 2. 12 adetli 512 GB Siyah için Toplu Satış aç (5 adet sat -> 7 kalmalı)
    const minusBtn = screen.getByRole('button', {
      name: /Galaxy S26 Ultra 512 GB Siyah satış/i,
    });
    const rowActions = minusBtn.parentElement!;
    expect(within(rowActions).getByText('12')).toBeInTheDocument();

    fireEvent.click(minusBtn);
    const bulkDialog = screen.getByRole('dialog', { name: 'Stok azaltma onayı' });
    const bulkBtn = within(bulkDialog).getByRole('button', { name: 'Toplu Satış' });
    expect(bulkBtn).toBeEnabled();
    fireEvent.click(bulkBtn);

    // Adet seçici açılmalı, hızlı seçim (3), + artır (4) ve direkt input (5) ile dinamik önizleme güncellenmeli
    expect(within(bulkDialog).getByText('Toplu Satış Adedi')).toBeInTheDocument();
    fireEvent.click(within(bulkDialog).getByRole('button', { name: '3' }));
    fireEvent.click(within(bulkDialog).getByRole('button', { name: 'Toplu satış adedini artır' }));
    expect(within(bulkDialog).getByLabelText('Toplu satış adedi')).toHaveValue(4);

    // "Tekli (-1)" ile tekli moda dönüp tekrar Toplu Satış seçilebilmeli
    fireEvent.click(within(bulkDialog).getByRole('button', { name: 'Tekli (-1)' }));
    expect(within(bulkDialog).getByRole('button', { name: /Satış · Stok Düş \(-1\)/i })).toBeInTheDocument();
    fireEvent.click(within(bulkDialog).getByRole('button', { name: 'Toplu Satış' }));

    fireEvent.change(within(bulkDialog).getByLabelText('Toplu satış adedi'), {
      target: { value: '5' },
    });
    expect(within(bulkDialog).getByText('7 adet')).toBeInTheDocument();

    fireEvent.click(
      within(bulkDialog).getByRole('button', { name: /Toplu Satışı Onayla \(-5\)/i })
    );

    await waitFor(() => {
      expect(within(rowActions).getByText('7')).toBeInTheDocument();
    });

    // Bugün Satış KPI +5 artmalı ve Undo toast (-5) görünmeli
    expect(
      Number(screen.getByText('Bugün Satış').parentElement!.querySelectorAll('p')[1]?.textContent)
    ).toBe(initialSales + 5);
    expect(
      await screen.findByText(/Galaxy S26 Ultra 512 GB Siyah \(-5\)/i)
    ).toBeInTheDocument();

    // Hareketler sekmesinde "Toplu satış" notuyla tek atomik kayıt yer almalı
    fireEvent.click(screen.getByRole('button', { name: 'Hareketler' }));
    expect(screen.getByText('Toplu satış')).toBeInTheDocument();
    expect(screen.getByText('Satış -5')).toBeInTheDocument();
  });
});
