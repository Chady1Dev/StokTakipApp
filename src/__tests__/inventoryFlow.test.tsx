import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { LoginScreen } from '../components/auth/LoginScreen';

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

  it('prevents duplicate variant creation on +Ekle (even with different casing) and increments existing stock on CTA', async () => {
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

  it('binds scanned barcode to existing variant instead of duplicating in BindBarcodeSheet "Yeni Ürün Oluştur"', async () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /Barkod veya IMEI tara/i }));
    fireEvent.click(screen.getByRole('button', { name: /Test Kutusu Okut/i, expanded: false }));
    fireEvent.click(screen.getByRole('button', { name: /Yeni Kutu \(Tanımsız EAN\)/i }));

    const bindDialog = await screen.findByRole('dialog', { name: 'Barkod bağlama' });
    fireEvent.click(within(bindDialog).getByRole('button', { name: /Yeni Ürün Oluştur/i }));

    // Zaten mevcut Galaxy S26 FE 256 GB Siyah varyantını yaz
    fireEvent.change(within(bindDialog).getByLabelText('Model'), {
      target: { value: 'Galaxy S26 FE' },
    });
    fireEvent.click(within(bindDialog).getByRole('button', { name: '256 GB' }));
    fireEvent.change(within(bindDialog).getByLabelText('Renk'), {
      target: { value: 'Siyah' },
    });

    fireEvent.click(
      within(bindDialog).getByRole('button', { name: /Oluştur ve Barkodu Bağla/i })
    );

    const resultSheet = await screen.findByRole('dialog', { name: 'Barkod eşleşme sonucu' });
    expect(within(resultSheet).getByText('Galaxy S26 FE')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Tarayıcıyı kapat/i }));

    const feHeader = screen.getByRole('button', { name: /Galaxy S26 FE/i });
    fireEvent.click(feHeader);
    const saleButtons = screen.getAllByRole('button', {
      name: /Galaxy S26 FE 256 GB Siyah satış/i,
    });
    expect(saleButtons).toHaveLength(1);
  });

  it('records a return on undoLastAction so "Bugün Satış" decreases back down and shows unfiltered count on "Modeli Kaldır"', async () => {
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

  it('supports Teknosa price tracking via Hızlı Liste and Toplu Yapıştır and displays ₺ prices on ModelCard', async () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Teknosa fiyatlarını güncelle' }));
    const priceDialog = await screen.findByRole('dialog', { name: 'Teknosa fiyat takibi' });

    // 1. Hızlı Liste üzerinden fiyat gir ve kaydet
    const s26UltraPriceInput = within(priceDialog).getByLabelText(
      'Galaxy S26 Ultra 512 GB Teknosa fiyatı'
    );
    fireEvent.change(s26UltraPriceInput, { target: { value: '99999' } });
    fireEvent.click(within(priceDialog).getByRole('button', { name: /Değişiklikleri Kaydet \(1\)/i }));

    expect(
      await within(priceDialog).findByText(/Teknosa fiyatı güncellendi\./i)
    ).toBeInTheDocument();

    // 2. Toplu Yapıştır sekmesiyle başka bir modelin fiyatını güncelle
    fireEvent.click(within(priceDialog).getByRole('button', { name: 'Toplu Yapıştır' }));
    fireEvent.change(within(priceDialog).getByLabelText('Toplu fiyat metni'), {
      target: { value: 'Z Fold7 256 GB: 109.999 TL' },
    });
    expect(within(priceDialog).getByText('₺109.999')).toBeInTheDocument();
    fireEvent.click(
      within(priceDialog).getByRole('button', { name: /Eşleşen Fiyatları Uygula \(1\)/i })
    );

    expect(
      await within(priceDialog).findByText(/Teknosa fiyatı toplu güncellendi\./i)
    ).toBeInTheDocument();

    fireEvent.click(within(priceDialog).getByRole('button', { name: 'Kapat' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Teknosa fiyat takibi' })).not.toBeInTheDocument();
    });

    // Model kartında fiyat görünür olmalı
    const ultraHeader = screen.getByRole('button', { name: /Galaxy S26 Ultra/i });
    expect(ultraHeader.textContent).toContain('₺99.999');
    fireEvent.click(ultraHeader);
    expect(screen.getAllByText('₺99.999').length).toBeGreaterThanOrEqual(1);
  });
});
