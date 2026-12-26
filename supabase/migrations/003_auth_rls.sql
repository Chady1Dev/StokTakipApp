-- ============================================================================
-- Samsung Stok Asistanı — 003 Auth Tabanlı RLS ve RPC Kilitlemesi
-- ============================================================================
-- ÖNEMLİ: Bu migrasyonu Supabase Dashboard -> SQL Editor üzerinde, kullanıcılar
-- (ör. danisman1@example.com ve danisman2@example.com) Supabase Authentication'da
-- oluşturulduktan ve giriş akışı doğrulandıktan sonra çalıştırın.
-- NOT: Onaylı üyelik ve mağaza bazlı RLS kuralları 011_store_members_auth.sql,
-- 012_store_members_hardening.sql ve güncel supabase/schema.sql içinde yer alır.
-- Idempotent (tekrar çalıştırılabilir) olarak yazılmıştır.
-- ============================================================================

-- 1. stock_variants politikalarını sadece giriş yapmış (authenticated) kullanıcılara kısıtla
drop policy if exists "store_variants_select" on public.stock_variants;
create policy "store_variants_select"
  on public.stock_variants for select
  to authenticated
  using (true);

drop policy if exists "store_variants_insert" on public.stock_variants;
create policy "store_variants_insert"
  on public.stock_variants for insert
  to authenticated
  with check (true);

drop policy if exists "store_variants_update" on public.stock_variants;
create policy "store_variants_update"
  on public.stock_variants for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "store_variants_delete" on public.stock_variants;
create policy "store_variants_delete"
  on public.stock_variants for delete
  to authenticated
  using (true);

-- 2. stock_movements politikalarını sadece authenticated + append-only (select/insert) yap
drop policy if exists "store_movements_select" on public.stock_movements;
create policy "store_movements_select"
  on public.stock_movements for select
  to authenticated
  using (true);

drop policy if exists "store_movements_insert" on public.stock_movements;
create policy "store_movements_insert"
  on public.stock_movements for insert
  to authenticated
  with check (true);

drop policy if exists "store_movements_update" on public.stock_movements;
drop policy if exists "store_movements_delete" on public.stock_movements;

-- 3. Atomik stok güncelleme RPC fonksiyonunu anon erişimine kapat, sadece authenticated'a aç
revoke all on function public.adjust_variant_stock(text, uuid, integer, text, text, text, text, text) from public;
revoke all on function public.adjust_variant_stock(text, uuid, integer, text, text, text, text, text) from anon;
grant execute on function public.adjust_variant_stock(text, uuid, integer, text, text, text, text, text) to authenticated;
