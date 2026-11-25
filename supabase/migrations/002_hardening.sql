-- ============================================================================
-- Samsung Stok Asistanı — 002 Güvenlik ve Veri Bütünlüğü Sertleştirmesi
-- ============================================================================
-- Bu migrasyon dosyasını Supabase Dashboard -> SQL Editor üzerinde çalıştırın.
-- Idempotent (tekrar çalıştırılabilir) olarak yazılmıştır.
-- ============================================================================

-- 1. Realtime DELETE olaylarında store_code bilgisinin tam gelmesi için REPLICA IDENTITY FULL
alter table public.stock_variants replica identity full;

-- 2. Append-only stok hareketleri (stock_movements): anon/authenticated UPDATE ve DELETE kapatılır
drop policy if exists "store_movements_update" on public.stock_movements;
drop policy if exists "store_movements_delete" on public.stock_movements;

-- 3. Negatif eşik ve stok hareketi korumaları
update public.stock_variants
   set min_stock = 0
 where min_stock < 0;

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conname = 'stock_variants_min_stock_check'
       and conrelid = 'public.stock_variants'::regclass
  ) then
    alter table public.stock_variants
      add constraint stock_variants_min_stock_check check (min_stock >= 0);
  end if;

  if not exists (
    select 1
      from pg_constraint
     where conname = 'stock_movements_qty_check'
       and conrelid = 'public.stock_movements'::regclass
  ) then
    alter table public.stock_movements
      add constraint stock_movements_qty_check check (prev_qty >= 0 and new_qty >= 0);
  end if;
end;
$$;

-- 4. Atomik stok güncelleme RPC fonksiyonunu sertleştir (aynı 8 parametreli imza korunur)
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

  if p_type not in ('sale', 'restock', 'adjust', 'return') then
    raise exception 'Geçersiz hareket tipi: %', p_type;
  end if;

  if p_type = 'sale' and p_delta >= 0 then
    raise exception 'Satış işlemi için değişim miktarı negatif olmalıdır';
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

  if p_type = 'sale' and (v_prev_qty + p_delta) < 0 then
    raise exception 'Yetersiz stok: mevcut %, istenen satış %', v_prev_qty, abs(p_delta);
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
