-- ============================================================================
-- Samsung Stok Asistanı — Supabase Veritabanı Şeması ve Canlı Senkronizasyon
-- ============================================================================
-- NOT (Güvenlik Modeli):
-- Bu şema, aynı Teknosa mağaza standında çalışan 2 kişilik özel ekip
-- (ör. mağaza kodu 'TEKNOSA-SAMSUNG-01') için Supabase Auth oturumu
-- (`authenticated`) ve RLS ile korunur. Anon/public erişimleri kapalıdır;
-- `stock_movements` append-only (select/insert) tutulur.
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Stok Varyantları Tablosu
create table if not exists public.stock_variants (
  id uuid primary key default gen_random_uuid(),
  store_code text not null,
  series text not null,
  model text not null,
  storage text not null,
  color_name text not null,
  color_hex text not null,
  sku_code text,
  quantity integer not null default 0 check (quantity >= 0),
  min_stock integer not null default 5 check (min_stock >= 0),
  barcodes text[] not null default '{}',
  teknosa_price integer check (teknosa_price is null or teknosa_price >= 0),
  teknosa_url text,
  price_updated_at timestamptz,
  updated_at timestamptz not null default now(),
  updated_by text not null default 'Sistem',
  constraint stock_variants_store_model_storage_color_key
    unique (store_code, model, storage, color_name)
);

create index if not exists idx_stock_variants_store_series_model
  on public.stock_variants (store_code, series, model);

-- 2. Stok Hareketleri (Denetim / Satış Geçmişi) Tablosu
create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  store_code text not null,
  variant_id uuid references public.stock_variants(id) on delete set null,
  model_snapshot text not null,
  storage_snapshot text not null,
  color_snapshot text not null,
  type text not null check (type in ('sale', 'transfer', 'restock', 'adjust', 'return', 'init')),
  delta integer not null,
  prev_qty integer not null check (prev_qty >= 0),
  new_qty integer not null check (new_qty >= 0),
  barcode_used text,
  imei_note text,
  staff_name text not null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_stock_movements_store_created
  on public.stock_movements (store_code, created_at desc);

create index if not exists idx_stock_movements_variant_id
  on public.stock_movements (variant_id);

create index if not exists idx_stock_movements_store_type_created
  on public.stock_movements (store_code, type, created_at desc);

-- Günlük seri & danışman satış özeti (PostgreSQL 15+ security_invoker)
create or replace view public.daily_sales_summary
with (security_invoker = true)
as
select
  store_code,
  (created_at at time zone 'Europe/Istanbul')::date as report_date,
  case
    when upper(model_snapshot) ~ '(FOLD|FLIP)' then 'Z Serisi'
    when upper(model_snapshot) ~ '(^|\s)S[0-9]+' then 'S Serisi'
    when upper(model_snapshot) ~ '(^|\s)A[0-9]+' then 'A Serisi'
    when upper(model_snapshot) ~ '(^|\s)NOTE' then 'Note Serisi'
    when upper(model_snapshot) ~ '(^|\s)M[0-9]+' then 'M Serisi'
    else 'Diğer'
  end as series,
  staff_name,
  sum(case when type = 'sale' then abs(delta) else 0 end)::integer as sale_units,
  sum(case when type = 'return' then abs(delta) else 0 end)::integer as return_units,
  sum(case when type = 'transfer' then abs(delta) else 0 end)::integer as transfer_units,
  (
    sum(case when type = 'sale' then abs(delta) else 0 end)
    - sum(case when type = 'return' then abs(delta) else 0 end)
  )::integer as net_sale_units
from public.stock_movements
where type in ('sale', 'return', 'transfer')
group by 1, 2, 3, 4;

-- 3. Atomik Stok Güncelleme RPC Fonksiyonu
-- İki danışman aynı anda satış yapsa bile satır kilidi (FOR UPDATE) ile
-- stok kaymasını (race condition) engeller.
create or replace function public.adjust_variant_stock(
  p_store_code text,
  p_variant_id uuid,
  p_delta integer,
  p_type text,
  p_staff_name text,
  p_barcode_used text default null,
  p_imei_note text default null,
  p_note text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_variant public.stock_variants%rowtype;
  v_movement public.stock_movements%rowtype;
  v_store_code text;
  v_prev_qty integer;
  v_new_qty integer;
  v_actual_delta integer;
  v_staff text;
  v_barcode text;
  v_imei text;
  v_note text;
begin
  v_store_code := nullif(trim(coalesce(p_store_code, '')), '');
  if v_store_code is null then
    raise exception 'Mağaza kodu boş olamaz';
  end if;

  if p_variant_id is null then
    raise exception 'Varyant kimliği gereklidir';
  end if;

  if p_delta is null or p_delta = 0 or abs(p_delta) > 500 then
    raise exception 'Geçersiz stok değişim miktarı: % (-500 ile 500 arasında sıfır olmayan tam sayı olmalıdır)', p_delta;
  end if;

  if p_type not in ('sale', 'transfer', 'restock', 'adjust', 'return') then
    raise exception 'Geçersiz hareket tipi: %', p_type;
  end if;

  if p_type in ('sale', 'transfer') and p_delta >= 0 then
    raise exception 'Satış veya sevk işlemi için değişim miktarı negatif olmalıdır';
  end if;

  if p_type in ('restock', 'return') and p_delta <= 0 then
    raise exception 'Stok girişi veya iade işlemi için değişim miktarı pozitif olmalıdır';
  end if;

  select *
    into v_variant
    from public.stock_variants
   where id = p_variant_id
     and store_code = v_store_code
   for update;

  if not found then
    raise exception 'Varyant bulunamadı (store_code=%, id=%)', v_store_code, p_variant_id;
  end if;

  v_prev_qty := v_variant.quantity;

  if p_type in ('sale', 'transfer') and (v_prev_qty + p_delta) < 0 then
    raise exception 'Yetersiz stok: mevcut %, istenen çıkış %', v_prev_qty, abs(p_delta);
  end if;

  v_new_qty := greatest(0, v_prev_qty + p_delta);
  v_actual_delta := v_new_qty - v_prev_qty;

  v_staff := left(coalesce(nullif(trim(p_staff_name), ''), 'Sistem'), 80);
  v_barcode := nullif(left(trim(coalesce(p_barcode_used, '')), 64), '');
  v_imei := nullif(left(trim(coalesce(p_imei_note, '')), 64), '');
  v_note := nullif(left(trim(coalesce(p_note, '')), 200), '');

  update public.stock_variants
     set quantity = v_new_qty,
         updated_at = now(),
         updated_by = v_staff
   where id = v_variant.id
   returning * into v_variant;

  insert into public.stock_movements (
    store_code,
    variant_id,
    model_snapshot,
    storage_snapshot,
    color_snapshot,
    type,
    delta,
    prev_qty,
    new_qty,
    barcode_used,
    imei_note,
    staff_name,
    note
  )
  values (
    v_store_code,
    v_variant.id,
    v_variant.model,
    v_variant.storage,
    v_variant.color_name,
    p_type,
    v_actual_delta,
    v_prev_qty,
    v_new_qty,
    v_barcode,
    v_imei,
    v_staff,
    v_note
  )
  returning * into v_movement;

  return jsonb_build_object(
    'variant', to_jsonb(v_variant),
    'movement', to_jsonb(v_movement)
  );
end;
$$;

alter table public.stock_variants replica identity full;

-- 4. Supabase Realtime Yayını
-- Not: Tablo zaten yayındaysa hata vermemesi için güvenli blok kullanılmıştır.
do $$
begin
  if not exists (
    select 1
      from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'stock_variants'
  ) then
    alter publication supabase_realtime add table public.stock_variants;
  end if;

  if not exists (
    select 1
      from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'stock_movements'
  ) then
    alter publication supabase_realtime add table public.stock_movements;
  end if;
end;
$$;

-- 5. Row Level Security (RLS) ve Kimlik Doğrulamalı (Authenticated) Politikalar
-- Bu politikalar yalnızca yönetici tarafından tanımlanan danışman hesaplarının
-- (Supabase Auth authenticated oturumu ile) verilere erişmesini sağlar.
alter table public.stock_variants enable row level security;
alter table public.stock_movements enable row level security;

revoke all on public.stock_variants from public, anon, authenticated;
revoke all on public.stock_movements from public, anon, authenticated;
grant select, insert, update, delete on public.stock_variants to authenticated;
grant select, insert on public.stock_movements to authenticated;
grant all on public.stock_variants to service_role;
grant all on public.stock_movements to service_role;

do $$
declare
  pol record;
begin
  for pol in
    select schemaname, tablename, policyname
      from pg_policies
     where schemaname = 'public'
       and tablename in ('stock_variants', 'stock_movements')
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

-- Append-only: stock_movements üzerinde UPDATE veya DELETE politikası açılmaz.
drop policy if exists "store_movements_update" on public.stock_movements;
drop policy if exists "store_movements_delete" on public.stock_movements;

revoke all on function public.adjust_variant_stock(
  text, uuid, integer, text, text, text, text, text
) from public;
revoke all on function public.adjust_variant_stock(
  text, uuid, integer, text, text, text, text, text
) from anon;
grant execute on function public.adjust_variant_stock(
  text, uuid, integer, text, text, text, text, text
) to authenticated, service_role;

revoke all on public.daily_sales_summary from public, anon, authenticated;
grant select on public.daily_sales_summary to authenticated, service_role;

-- 6. Aylık Prim Hedefleri Tablosu (Flagship & Mass)
create table if not exists public.monthly_targets (
  id uuid primary key default gen_random_uuid(),
  store_code text not null,
  month_key text not null check (month_key ~ '^\d{4}-\d{2}$'),
  flagship_target integer not null default 162 check (flagship_target >= 0),
  mass_target integer not null default 200 check (mass_target >= 0),
  commission_rates jsonb,
  tier_percentages jsonb,
  updated_at timestamptz not null default now(),
  updated_by text not null default 'Sistem',
  constraint monthly_targets_store_month_key unique (store_code, month_key)
);

alter table public.monthly_targets
  add column if not exists commission_rates jsonb;

alter table public.monthly_targets
  add column if not exists tier_percentages jsonb;

alter table public.monthly_targets enable row level security;

revoke all on public.monthly_targets from public, anon, authenticated;
grant select, insert, update on public.monthly_targets to authenticated;
grant all on public.monthly_targets to service_role;

do $$
declare
  pol record;
begin
  for pol in
    select schemaname, tablename, policyname
      from pg_policies
     where schemaname = 'public'
       and tablename = 'monthly_targets'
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

create policy "monthly_targets_select"
  on public.monthly_targets for select
  to authenticated
  using (true);

drop policy if exists "monthly_targets_insert" on public.monthly_targets;
create policy "monthly_targets_insert"
  on public.monthly_targets for insert
  to authenticated
  with check (true);

drop policy if exists "monthly_targets_update" on public.monthly_targets;
create policy "monthly_targets_update"
  on public.monthly_targets for update
  to authenticated
  using (true)
  with check (true);

alter table public.monthly_targets replica identity full;

do $$
begin
  if not exists (
    select 1
      from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'monthly_targets'
  ) then
    alter publication supabase_realtime add table public.monthly_targets;
  end if;
end;
$$;
