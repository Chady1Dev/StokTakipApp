-- ============================================================================
-- Samsung Stok Asistanı — 008 RLS, İzin ve İndeks Sertleştirme
-- ============================================================================
-- Amaç:
--   1. `stock_variants`, `stock_movements` ve `monthly_targets` tablolarındaki
--      eski/anonim RLS politikalarını adından bağımsız olarak temizler, RLS'yi
--      aktif eder, `public`/`anon` tablo yetkilerini kaldırır ve yalnızca giriş
--      yapmış (`authenticated`) danışman oturumlarına en az ayrıcalık ilkesiyle
--      erişim verir.
--   2. `adjust_variant_stock` fonksiyonunu `SECURITY INVOKER` yapar (RLS'yi
--      atlamadan atomik çalışır) ve `daily_sales_summary` görünümünü sadece
--      `authenticated` için salt-okunur (`SELECT`) yapar.
--   3. Kullanılmayan eski barkod indeksini kaldırır ve `stock_movements.variant_id`
--      foreign key kapsayıcı indeksini ekler.
-- Not: Mağaza bazlı onaylı üyelik (`store_members`) RLS politikaları
--      011_store_members_auth.sql ve 012_store_members_hardening.sql ile uygulanır.
-- Idempotent (güvenle tekrar çalıştırılabilir).
-- ============================================================================

-- 1. RLS'yi tüm tablolarda aktif et
alter table public.stock_variants enable row level security;
alter table public.stock_movements enable row level security;
alter table public.monthly_targets enable row level security;

-- 2. Tüm eski/adından bağımsız RLS politikalarını temizle
do $$
declare
  pol record;
begin
  for pol in
    select schemaname, tablename, policyname
      from pg_policies
     where schemaname = 'public'
       and tablename in ('stock_variants', 'stock_movements', 'monthly_targets')
  loop
    execute format(
      'drop policy if exists %I on %I.%I',
      pol.policyname,
      pol.schemaname,
      pol.tablename
    );
  end loop;
end;
$$;

-- 3. `public` ve `anon` rollerinden doğrudan tablo izinlerini kaldır
revoke all on public.stock_variants from public, anon, authenticated;
revoke all on public.stock_movements from public, anon, authenticated;
revoke all on public.monthly_targets from public, anon, authenticated;

-- `authenticated` için en az ayrıcalık ilkesi
grant select, insert, update, delete on public.stock_variants to authenticated;
grant select, insert on public.stock_movements to authenticated;
grant select, insert, update on public.monthly_targets to authenticated;

-- Yönetim / sunucu tarafı rolü için erişimi koru
grant all on public.stock_variants to service_role;
grant all on public.stock_movements to service_role;
grant all on public.monthly_targets to service_role;

-- 4. Sadece `authenticated` politikalarını yeniden oluştur
create policy "store_variants_select"
  on public.stock_variants for select
  to authenticated
  using (true);

create policy "store_variants_insert"
  on public.stock_variants for insert
  to authenticated
  with check (true);

create policy "store_variants_update"
  on public.stock_variants for update
  to authenticated
  using (true)
  with check (true);

create policy "store_variants_delete"
  on public.stock_variants for delete
  to authenticated
  using (true);

-- Append-only: stock_movements üzerinde UPDATE veya DELETE izni verilmez
create policy "store_movements_select"
  on public.stock_movements for select
  to authenticated
  using (true);

create policy "store_movements_insert"
  on public.stock_movements for insert
  to authenticated
  with check (true);

create policy "monthly_targets_select"
  on public.monthly_targets for select
  to authenticated
  using (true);

create policy "monthly_targets_insert"
  on public.monthly_targets for insert
  to authenticated
  with check (true);

create policy "monthly_targets_update"
  on public.monthly_targets for update
  to authenticated
  using (true)
  with check (true);

-- 5. RPC fonksiyonu ve rapor görünümü izinlerini sertleştir
alter function public.adjust_variant_stock(
  text, uuid, integer, text, text, text, text, text
) security invoker;

revoke all on function public.adjust_variant_stock(
  text, uuid, integer, text, text, text, text, text
) from public, anon;
grant execute on function public.adjust_variant_stock(
  text, uuid, integer, text, text, text, text, text
) to authenticated, service_role;

do $$
begin
  if to_regclass('public.daily_sales_summary') is not null then
    execute 'revoke all on public.daily_sales_summary from public, anon, authenticated';
    execute 'grant select on public.daily_sales_summary to authenticated, service_role';
  end if;
end;
$$;

-- 6. İndeks iyileştirmeleri (barkod indeksi temizliği + FK kapsayıcı indeks)
drop index if exists public.idx_stock_variants_barcodes_gin;

create index if not exists idx_stock_movements_variant_id
  on public.stock_movements (variant_id);
