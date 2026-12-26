-- ============================================================================
-- Samsung Stok Asistanı — Veritabanı Veri Sıfırlama (Auth Kullanıcılar Korunur)
-- ============================================================================
-- Kullanım: Supabase Dashboard -> SQL Editor üzerinde çalıştırın.
-- Ne yapar?
--   1. `public.stock_movements`, `public.stock_variants` ve `public.monthly_targets`
--      tablolarındaki TÜM kayıtları sıfırlar (0 ürün, 0 hareket, 0 hedef).
--   2. Mevcut tablo yapısını, indeksleri, `daily_sales_summary` görünümünü,
--      `adjust_variant_stock` fonksiyonunu, RLS politikalarını ve Realtime ayarlarını korur.
--   3. `auth.users` ve `public.store_members` (giriş kullanıcı hesapları ve ekip
--      yetkileri) KESİNLİKLE korunur ve değiştirilmez.
-- Not: Henüz çalıştırmadıysanız güvenlik için güncel `supabase/schema.sql` (veya
--      `011_store_members_auth.sql` + `012_store_members_hardening.sql`) RLS
--      yapısının kurulu olduğundan emin olun.
-- ============================================================================

begin;

truncate table
  public.stock_movements,
  public.stock_variants,
  public.monthly_targets
  restart identity cascade;

commit;

-- Doğrulama çıktısı: 3 tablo 0 görünmeli, auth kullanıcı sayısı korunmuş olmalı.
select
  (select count(*) from public.stock_variants) as stock_variants_count,
  (select count(*) from public.stock_movements) as stock_movements_count,
  (select count(*) from public.monthly_targets) as monthly_targets_count,
  (select count(*) from auth.users) as preserved_auth_users_count;
