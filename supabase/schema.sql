-- ============================================================================
-- Samsung Stok Asistanı — Supabase Veritabanı Şeması ve Canlı Senkronizasyon
-- ============================================================================
-- NOT (Güvenlik Modeli):
-- Bu şema, aynı Teknosa mağaza standında çalışan 2 kişilik özel ekip
-- (ör. mağaza kodu 'TEKNOSA-SAMSUNG-01') için hızlı, giriş ekransız (anon)
-- kullanım üzere tasarlanmıştır. Anon politikaları hem `stock_variants` hem
-- `stock_movements` üzerinde okuma/yazmaya izin verir; store_code bilgisi
-- yalnızca mağaza çalışanlarıyla paylaşılan URL hash (#connect=...) veya
-- .env üzerinden dağıtılmalıdır.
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
  min_stock integer not null default 2,
  barcodes text[] not null default '{}',
  updated_at timestamptz not null default now(),
  updated_by text not null default 'Sistem',
  constraint stock_variants_store_model_storage_color_key
    unique (store_code, model, storage, color_name)
);

create index if not exists idx_stock_variants_barcodes_gin
  on public.stock_variants using gin (barcodes);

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
  type text not null check (type in ('sale', 'restock', 'adjust', 'return', 'init')),
  delta integer not null,
  prev_qty integer not null,
  new_qty integer not null,
  barcode_used text,
  imei_note text,
  staff_name text not null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_stock_movements_store_created
  on public.stock_movements (store_code, created_at desc);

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
security definer
set search_path = public
as $$
declare
  v_variant public.stock_variants%rowtype;
  v_movement public.stock_movements%rowtype;
  v_prev_qty integer;
  v_new_qty integer;
  v_actual_delta integer;
  v_staff text;
begin
  select *
    into v_variant
    from public.stock_variants
   where id = p_variant_id
     and store_code = p_store_code
   for update;

  if not found then
    raise exception 'Varyant bulunamadı (store_code=%, id=%)', p_store_code, p_variant_id;
  end if;

  v_prev_qty := v_variant.quantity;
  v_new_qty := greatest(0, v_prev_qty + p_delta);
  v_actual_delta := v_new_qty - v_prev_qty;
  v_staff := coalesce(nullif(trim(p_staff_name), ''), 'Sistem');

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
    p_store_code,
    v_variant.id,
    v_variant.model,
    v_variant.storage,
    v_variant.color_name,
    p_type,
    v_actual_delta,
    v_prev_qty,
    v_new_qty,
    p_barcode_used,
    p_imei_note,
    v_staff,
    p_note
  )
  returning * into v_movement;

  return jsonb_build_object(
    'variant', to_jsonb(v_variant),
    'movement', to_jsonb(v_movement)
  );
end;
$$;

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

-- 5. Row Level Security (RLS) ve 2 Kişilik Mağaza Anon Politikaları
-- Bu politikalar özel mağaza kodu (store_code) bilen 2 cihazın ek üye girişi
-- olmadan anlık senkronize çalışabilmesi için açılmıştır.
alter table public.stock_variants enable row level security;
alter table public.stock_movements enable row level security;

drop policy if exists "store_variants_select" on public.stock_variants;
create policy "store_variants_select"
  on public.stock_variants for select
  to anon, authenticated
  using (true);

drop policy if exists "store_variants_insert" on public.stock_variants;
create policy "store_variants_insert"
  on public.stock_variants for insert
  to anon, authenticated
  with check (true);

drop policy if exists "store_variants_update" on public.stock_variants;
create policy "store_variants_update"
  on public.stock_variants for update
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "store_variants_delete" on public.stock_variants;
create policy "store_variants_delete"
  on public.stock_variants for delete
  to anon, authenticated
  using (true);

drop policy if exists "store_movements_select" on public.stock_movements;
create policy "store_movements_select"
  on public.stock_movements for select
  to anon, authenticated
  using (true);

drop policy if exists "store_movements_insert" on public.stock_movements;
create policy "store_movements_insert"
  on public.stock_movements for insert
  to anon, authenticated
  with check (true);

drop policy if exists "store_movements_update" on public.stock_movements;
create policy "store_movements_update"
  on public.stock_movements for update
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "store_movements_delete" on public.stock_movements;
create policy "store_movements_delete"
  on public.stock_movements for delete
  to anon, authenticated
  using (true);

grant execute on function public.adjust_variant_stock(
  text, uuid, integer, text, text, text, text, text
) to anon, authenticated;
