import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import { encodeConnectHash } from '../services/syncService';

describe('Inventory & Barcode Scanner integration flows', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  afterEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('renders seed Samsung models, decrements stock with Undo toast, and restores on "Geri Al"', async () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Galaxy S26 Ultra' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Galaxy S26' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Galaxy Z Fold7' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Galaxy A56 5G' })).toBeInTheDocument();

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

  it('filters inventory using Kritik and Tükendi chips', () => {
    render(<App />);

    const criticalChip = screen.getByRole('button', { name: /Kritik/i });
    fireEvent.click(criticalChip);

    expect(screen.getByRole('heading', { name: 'Galaxy S26 Ultra' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Galaxy Z Fold7' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Galaxy A56 5G' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Galaxy S26' })).not.toBeInTheDocument();

    const outChip = screen.getByRole('button', { name: /Tükendi/i });
    fireEvent.click(outChip);

    expect(screen.getByRole('heading', { name: 'Galaxy S26 Ultra' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Galaxy Z Fold7' })).not.toBeInTheDocument();
    expect(screen.getByText('Açık Mavi')).toBeInTheDocument();
  });

  it('handles scanner demo flows: known EAN sale (-1), IMEI warning banner, and creating a new variant for unknown EAN', async () => {
    render(<App />);

    // BottomNav "Tara" FAB ile tarayıcıyı aç
    const scanButton = screen.getByRole('button', { name: /Barkod veya IMEI tara/i });
    fireEvent.click(scanButton);

    const scannerDialog = screen.getByRole('dialog', { name: 'Barkod tarayıcı' });
    expect(scannerDialog).toBeInTheDocument();

    // Alt kontrol çubuğundaki "Test Kutusu Okut" açılır barını aç
    const demoToggleBtn = screen.getByRole('button', {
      name: /Test Kutusu Okut/i,
      expanded: false,
    });
    fireEvent.click(demoToggleBtn);

    // 1. Bilinen EAN (S26 Ultra 512GB Siyah) -> ScanResultSheet açılır ve -1 satış onaylanır
    fireEvent.click(screen.getByRole('button', { name: /S26 Ultra 512GB Siyah/i }));

    const resultSheet = await screen.findByRole('dialog', { name: 'Barkod eşleşme sonucu' });
    expect(within(resultSheet).getByText('Galaxy S26 Ultra')).toBeInTheDocument();
    expect(within(resultSheet).getByText('12 adet')).toBeInTheDocument();
    expect(within(resultSheet).getByText('11 adet')).toBeInTheDocument();

    fireEvent.click(
      within(resultSheet).getByRole('button', { name: /Satışı Onayla \(-1\)/i })
    );

    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Barkod eşleşme sonucu' })
      ).not.toBeInTheDocument();
    });
    expect(await screen.findByText(/Kalan stok: 11/i)).toBeInTheDocument();

    // 2. Örnek IMEI (15 Hane) -> ImeiWarningBanner görünür
    fireEvent.click(screen.getByRole('button', { name: /Örnek IMEI \(15 Hane\)/i }));

    const imeiAlert = await screen.findByRole('alert');
    expect(
      within(imeiAlert).getByRole('heading', { name: /IMEI barkodu okutuldu/i })
    ).toBeInTheDocument();
    expect(within(imeiAlert).getByText('354812091234567')).toBeInTheDocument();

    // 3. Tanımsız EAN -> BindBarcodeSheet açılır -> Mevcut Ürüne Bağla akordiyon + renk/GB sıralama -> Yeni Ürün Oluştur
    fireEvent.click(screen.getByRole('button', { name: /Yeni Kutu \(Tanımsız EAN\)/i }));

    const bindDialog = await screen.findByRole('dialog', { name: 'Barkod bağlama' });

    // Akordiyonlar varsayılan olarak kapalı olmalı
    const feAccordionBtn = within(bindDialog).getByRole('button', { name: /Galaxy S26 FE/i });
    expect(feAccordionBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(feAccordionBtn);
    expect(feAccordionBtn).toHaveAttribute('aria-expanded', 'true');

    // Galaxy S26 FE içinde aynı renkler bir arada, düşük GB'tan yüksek GB'a sıralı olmalı
    const feBindButtons = within(bindDialog).getAllByRole('button', {
      name: /Galaxy S26 FE .* barkod bağla/i,
    });
    expect(feBindButtons.map((btn) => btn.getAttribute('aria-label'))).toEqual([
      'Galaxy S26 FE Açık Mavi 256 GB barkod bağla',
      'Galaxy S26 FE Siyah 128 GB barkod bağla',
      'Galaxy S26 FE Siyah 256 GB barkod bağla',
      'Galaxy S26 FE Su Yeşili 128 GB barkod bağla',
      'Galaxy S26 FE Su Yeşili 256 GB barkod bağla',
    ]);

    fireEvent.click(within(bindDialog).getByRole('button', { name: /Yeni Ürün Oluştur/i }));

    fireEvent.change(within(bindDialog).getByLabelText('Model'), {
      target: { value: 'Galaxy S26 Edge' },
    });
    fireEvent.click(within(bindDialog).getByRole('button', { name: '256 GB' }));
    fireEvent.change(within(bindDialog).getByLabelText('Renk'), {
      target: { value: 'Siyah' },
    });
    fireEvent.change(within(bindDialog).getByLabelText('Başlangıç stok adedi'), {
      target: { value: '4' },
    });

    fireEvent.click(
      within(bindDialog).getByRole('button', { name: /Oluştur ve Barkodu Bağla/i })
    );

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Barkod bağlama' })).not.toBeInTheDocument();
    });

    // Tarayıcıyı kapat ve hem S26 Ultra 512GB Siyah (11) hem de yeni Galaxy S26 Edge (4) ürününü doğrula
    fireEvent.click(screen.getByRole('button', { name: /Tarayıcıyı kapat/i }));

    expect(await screen.findByRole('heading', { name: 'Galaxy S26 Edge' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Galaxy S26 Edge/i }));
    const edgeMinusBtn = screen.getByRole('button', {
      name: /Galaxy S26 Edge 256 GB Siyah satış/i,
    });
    expect(within(edgeMinusBtn.parentElement!).getByText('4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Galaxy S26 Ultra/i }));
    const ultraMinusBtn = screen.getByRole('button', {
      name: /Galaxy S26 Ultra 512 GB Siyah satış/i,
    });
    expect(within(ultraMinusBtn.parentElement!).getByText('11')).toBeInTheDocument();
  });

  it('opens the 2nd-device deep-link onboarding modal when #connect= hash is present', () => {
    window.location.hash = encodeConnectHash({
      url: 'https://example.supabase.co',
      anonKey: 'sb_publishable_test_123',
      storeCode: 'TEKNOSA-TEST-01',
      enabled: true,
    });

    render(<App />);

    const deepLinkDialog = screen.getByRole('dialog', { name: '2. Cihaz Bağlantısı' });
    expect(deepLinkDialog).toBeInTheDocument();
    expect(within(deepLinkDialog).getByText(/2\. Cihaz Bağlantısı Algılandı/i)).toBeInTheDocument();
    expect(within(deepLinkDialog).getByText(/Adınızı girin ve bağlanın/i)).toBeInTheDocument();
    expect(within(deepLinkDialog).getByText('TEKNOSA-TEST-01')).toBeInTheDocument();

    fireEvent.click(within(deepLinkDialog).getByRole('button', { name: 'İptal' }));
    expect(screen.queryByRole('dialog', { name: '2. Cihaz Bağlantısı' })).not.toBeInTheDocument();
  });

  it('shows "Teknosa" header, restricts cloud settings edit access, and allows adding a new staff member via "Yeni" modal', () => {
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
    expect(screen.queryByRole('button', { name: /Bulut Ayarlarını Aç/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Yeni/i }));

    const addStaffDialog = screen.getByRole('dialog', { name: 'Yeni danışman ekle' });
    fireEvent.change(within(addStaffDialog).getByLabelText('İsim'), {
      target: { value: 'Deniz' },
    });
    fireEvent.click(within(addStaffDialog).getByRole('button', { name: 'Ekle' }));

    expect(screen.queryByRole('dialog', { name: 'Yeni danışman ekle' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Deniz' })).toBeInTheDocument();
  });

  it('collapses Stock model cards as accordions and orders variants by Color > GB ascending', () => {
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

  it('supports 5-series filters, 62-model catalog selection in AddVariantSheet, and deleting an entire model', async () => {
    render(<App />);

    // 5 Seri filtre butonları görünür olmalı
    expect(screen.getByRole('button', { name: 'S Serisi' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'A Serisi' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Z Serisi' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Note Serisi' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'M Serisi' })).toBeInTheDocument();

    // "+ Ekle" ile Note Serisi kataloğundan Galaxy Note 20 Ultra ekle
    fireEvent.click(screen.getByRole('button', { name: /^Ekle$/i }));
    const addDialog = await screen.findByRole('dialog', { name: 'Yeni varyant ekle' });

    fireEvent.click(within(addDialog).getByRole('button', { name: 'Note Serisi' }));
    const noteUltraChip = within(addDialog).getByRole('button', {
      name: 'Galaxy Note 20 Ultra',
    });
    fireEvent.click(noteUltraChip);
    fireEvent.click(
      within(addDialog).getByRole('button', { name: /Varyantı Stoğa Ekle/i })
    );

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Yeni varyant ekle' })).not.toBeInTheDocument();
    });

    // Note Serisi filtresiyle Galaxy Note 20 Ultra görünür olmalı
    fireEvent.click(screen.getByRole('button', { name: 'Note Serisi' }));
    expect(screen.getByRole('heading', { name: 'Galaxy Note 20 Ultra' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Galaxy S26 FE' })).not.toBeInTheDocument();

    // Tümü'ne dön ve Galaxy S26 FE modelini komple kaldır (önce Vazgeç, sonra Onayla)
    fireEvent.click(screen.getByRole('button', { name: 'Tümü' }));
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
  });
});
