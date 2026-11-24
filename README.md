# Samsung Stok Asistanı

Teknosa Samsung telefon standı danışmanları için tasarlanmış, barkod taramalı, çevrimdışı öncelikli (PWA) ve 2 cihaz arası canlı Supabase senkronizasyonlu mobil stok takip uygulaması.

## Özellikler

- **2 Saniyede Stok Arama:** Model, depolama kapasitesi, renk veya SKU kodu ile anında filtreleme; tek dokunuşla `+1` / `-1` stok güncelleme ve geri alma (Undo).
- **EAN-13 Barkod Okuma ve IMEI Koruması:** Kutu üzerindeki Samsung `8806...` EAN-13 barkodlarını okur, doğrulama basamağını denetler. Yanlışlıkla 15 haneli IMEI (Luhn doğrulamalı) okutulursa kullanıcıyı uyarır ve satış notu olarak ekleme imkânı sunar.
- **2 Cihaz Canlı Supabase Senkronizasyonu:** PostgreSQL satır kilidi (`FOR UPDATE`) içeren atomik RPC fonksiyonu ile iki danışmanın aynı anda satış yapması durumunda bile stok kaymasını önler; çevrimdışı kuyruk desteği sunar.
- **Akıllı Not İçe Aktarma:** WhatsApp / Google Keep formatındaki (`S26: 11 açık mavi...`, `S26 Ultra 512:`, `S 26 FE: Su yeşili / Siyah`) stok listelerini otomatik ayrıştırıp içeri aktarır.
- **WhatsApp Gün Sonu Raporu:** Tek dokunuşla mağaza stok özetini veya günlük satış raporunu WhatsApp'a uygun biçimde kopyalar.

## Yerel Çalıştırma

```bash
npm install
npm run dev
```

Tarayıcıda `http://localhost:5173` adresinden açabilirsiniz. Uygulama ilk açılışta örnek Teknosa Samsung standı verileriyle (yerel modda) anında çalışır.

## 3 Adımda Supabase Canlı Senkronizasyon Kurulumu

1. **Veritabanını Oluşturun:** Supabase projenizde **SQL Editor** ekranını açın ve [`supabase/schema.sql`](supabase/schema.sql) dosyasının tamamını yapıştırıp çalıştırın.
2. **Bağlantı Bilgilerini Girin:** Supabase **Project Settings -> API** bölümünden `Project URL` ve `anon public` anahtarını alın. Uygulama içi **Ayarlar > Canlı Senkronizasyon** alanına girin (veya `.env.local` dosyasına `VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` olarak ekleyin).
3. **2. Cihaza Tek Tıkla Aktarın:** İlk cihazda oluşan `#connect=...` bağlantısını WhatsApp üzerinden ikinci danışmanın telefonuna gönderin; linke tıklandığında ikinci cihaz otomatik olarak aynı `store_code` odasına bağlanır.

## Ücretsiz HTTPS Yayınlama (Vercel / Netlify)

Mobil telefon kameralarının tarayıcı üzerinden barkod tarama yapabilmesi (`navigator.mediaDevices.getUserMedia`) için uygulamanın **HTTPS** üzerinden yayınlanması gerekir (`localhost` hariç).

- **Vercel:** Depoyu bağlayın veya `npm run build` sonrası dağıtın. Dahili `vercel.json` tüm SPA rotalarını `index.html` dosyasına yönlendirir.
- **Netlify:** Build komutu olarak `npm run build`, yayın klasörü olarak `dist` seçin.

İsteğe bağlı ortam değişkenleri: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_STORE_CODE`.
