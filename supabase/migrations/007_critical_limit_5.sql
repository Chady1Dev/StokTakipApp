-- ============================================================================
-- Samsung Stok Asistanı — 007 Kritik Stok Limiti = 5
-- ============================================================================
-- Bu migrasyonu Supabase Dashboard -> SQL Editor üzerinde çalıştırın.
-- Idempotent (tekrar çalıştırılabilir) olarak yazılmıştır.
-- ============================================================================

alter table public.stock_variants
  alter column min_stock set default 5;

update public.stock_variants
   set min_stock = 5
 where min_stock < 5;
