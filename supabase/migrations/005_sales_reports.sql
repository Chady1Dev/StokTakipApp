-- ============================================================================
-- Samsung Stok Asistanı — 005 Geriye Dönük Satış ve Seri Raporlama İndeksleri
-- ============================================================================
-- Bu migrasyonu Supabase Dashboard -> SQL Editor üzerinde çalıştırın.
-- Idempotent (tekrar çalıştırılabilir) olarak yazılmıştır.
-- ============================================================================

-- 1. Tarih aralığı ve hareket tipi sorguları için bileşik indeks
create index if not exists idx_stock_movements_store_type_created
  on public.stock_movements (store_code, type, created_at desc);

-- 2. Günlük net satış ve mağaza sevki özet görünümü (Istanbul saat dilimi bazlı)
create or replace view public.daily_sales_summary
with (security_invoker = true) as
select
  store_code,
  (created_at at time zone 'Europe/Istanbul')::date as sale_date,
  staff_name,
  model_snapshot,
  coalesce(sum(abs(delta)) filter (where type = 'sale'), 0)::integer as gross_sold,
  coalesce(sum(abs(delta)) filter (where type = 'return'), 0)::integer as returned_count,
  greatest(
    0,
    coalesce(sum(abs(delta)) filter (where type = 'sale'), 0) -
    coalesce(sum(abs(delta)) filter (where type = 'return'), 0)
  )::integer as net_sold,
  coalesce(sum(abs(delta)) filter (where type = 'transfer'), 0)::integer as transferred_count
from public.stock_movements
where type in ('sale', 'return', 'transfer')
group by
  store_code,
  (created_at at time zone 'Europe/Istanbul')::date,
  staff_name,
  model_snapshot;

revoke all on public.daily_sales_summary from public;
revoke all on public.daily_sales_summary from anon;
grant select on public.daily_sales_summary to authenticated;
