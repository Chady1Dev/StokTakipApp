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

## Teknoloji Yığını

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, `vite-plugin-pwa`
- **Backend & Veritabanı:** Supabase (PostgreSQL, Auth, Realtime, Row Level Security)
- **Test & Yayın:** Vitest, Testing Library, Vercel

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

Bulut senkronizasyonu için `.env.local` içine `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (isteğe bağlı `VITE_STORE_CODE`) eklenmesi ve [`supabase/schema.sql`](supabase/schema.sql) şemasının Supabase üzerinde çalıştırılması yeterlidir.
