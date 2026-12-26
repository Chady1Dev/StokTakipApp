# StokApp — Samsung Stok & Prim Takip Uygulaması

Teknosa Samsung satış danışmanları için geliştirilmiş, mobil öncelikli (PWA) ve gerçek zamanlı çoklu cihaz senkronizasyonlu stok, fiyat, satış ve aylık prim takip uygulaması.

**Canlı Uygulama:** [stok-takip-app.vercel.app](https://stok-takip-app.vercel.app)

---

## Öne Çıkan Özellikler

- **Hızlı Stok Yönetimi:** Model, depolama kapasitesi ve renk hiyerarşisiyle anlık arama; seri, kritik stok ve tükendi filtreleri; serbest model/varyant ekleme; onaylı tekli & toplu satış, mağazalar arası **Sevk** ayrımı ve tek dokunuşla **Geri Al (Undo)**.
- **Yerinde Varyant & Renk Düzenleme:** Varyantı silmeden başlığa basılı tutarak A–Z sıralı 28 Samsung rengi arasından hızlı renk değişimi, stok/kritik eşik güncelleme ve kapatırken kaydedilmemiş değişiklik koruması.
- **Teknosa Fiyat & Ürün Linki Takibi:** Her renk ve GB varyantı için izole Teknosa fiyat ve ürün linki bağlama, hızlı toplu fiyat güncelleme ekranı.
- **Aylık Hedefler & Dinamik Prim Hesaplama:** Flagship ve Mass kategori havuzları için aylık hedef takibi; her ay için ayrı düzenlenebilir **yüzdelik baraj dilimleri** ve **segment prim oran tablosu** ile anlık prim hesaplama (Sevk hariç, İade düşülerek).
- **Hareket Geçmişi & Raporlar:** Danışman bazlı satış, sevk, giriş ve iade kayıtları; tarih aralığı ve seri kırılımlı analiz; tek dokunuşla WhatsApp stok/satış raporu paylaşımı ve JSON yedekleme.
- **Kritik Stok Bildirim Merkezi:** Eşik altındaki ve tükenen varyantlar için okunmamış bildirim rozeti ve hızlı erişim listesi.
- **Canlı Bulut Senkronizasyonu & Mobil PWA:** Supabase Auth ve RLS korumalı veri erişimi, atomik PostgreSQL RPC stok güncelleme, açık/koyu tema, otomatik PWA güncelleme ve mobil geri tuşu navigasyonu.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, `vite-plugin-pwa`
- **Backend & Database:** Supabase (PostgreSQL, Auth, Realtime, Row Level Security)
- **Test & Deploy:** Vitest, Testing Library, Vercel

---

## Yerel Çalıştırma

```bash
npm install
npm run dev
```

Diğer komutlar:

```bash
npm run test       # Test paketi (Vitest)
npm run typecheck  # TypeScript kontrolü
npm run build      # Production build
```

Bulut senkronizasyonu için:

1. `.env.example` dosyasını `.env.local` olarak kopyalayıp `VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` (isteğe bağlı `VITE_STORE_CODE`) değerlerini girin. (`service_role` / `sb_secret_` anahtarları asla istemci tarafında kullanılmaz ve `.env.local` repoya dahil edilmez.)
2. Yeni bir Supabase projesinde [`supabase/schema.sql`](supabase/schema.sql) dosyasını **Supabase Dashboard → SQL Editor** üzerinden çalıştırın.
3. Uygulamadan kendi hesabınızla (Google veya E-posta) kayıt olun. Yeni kayıtlar güvenlik gereği varsayılan olarak **`pending` (onay bekliyor)** durumunda oluşur ve onaylanana kadar hiçbir veriyi okuyamaz veya değiştiremez.
4. İlk Süper Admin yetkisini tanımlamak için Supabase SQL Editor'da kendi e-postanızla tek seferlik şu komutu çalıştırın:

```sql
update public.store_members
   set role = 'super_admin',
       status = 'approved',
       staff_name = 'Yönetici',
       approved_at = now(),
       updated_at = now()
 where lower(email) = lower('admin@example.com');
```

Sonrasında yeni ekip başvurularını uygulama içindeki **Ayarlar → Ekip & Başvurular** panelinden onaylayabilir, reddedebilir veya pasife alabilirsiniz.

---

## Güvenlik Mimarisi

- **Veritabanı Düzeyinde Erişim Kontrolü (RLS):** `public` ve `anon` rollerinin tüm tablo, görünüm ve RPC fonksiyonlarına erişimi kapalıdır. `stock_variants`, `stock_movements` ve `monthly_targets` tabloları yalnızca `public.store_members` tablosunda `status = 'approved'` olarak onaylanmış ve ilgili `store_code` mağazasına atanmış kullanıcılara açılır.
- **Fail-Closed Üyelik & Yetki Ayrımı:** `store_members` tablosunda doğrudan istemci yazma yetkisi yoktur; tüm güncellemeler `SECURITY DEFINER` RPC'ler (`ensure_my_member_profile`, `admin_update_store_member`) üzerinden sıkı yetki kontrolüyle yapılır.
- **Append-Only Denetim Kaydı:** `stock_movements` tablosu yalnızca `SELECT` ve `INSERT` iznine sahiptir; geçmiş stok hareketleri güncellenemez veya silinemez.
- **Atomik Stok Güncelleme & SSRF Koruması:** `adjust_variant_stock` RPC fonksiyonu `SECURITY INVOKER` olarak çalışarak RLS'yi zorunlu kılar ve `FOR UPDATE` satır kilidiyle yarış durumlarını engeller; `/api/teknosa-price` uç noktası sıkı HTTPS/alan adı doğrulaması uygular.
