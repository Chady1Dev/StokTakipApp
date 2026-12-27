-- ============================================================================
-- StokApp — 013 Tekrar Korumalı Stok Güncelleme (Idempotent RPC)
-- ============================================================================
-- Amaç:
--   adjust_variant_stock() isteğe bağlı p_movement_id alır. Aynı satış iki telefondan
--   iade edilirse veya bir istek tekrar gelirse stok ikinci kez değişmez.
-- Veri değiştirmez; stok, hareket, hedef ve üye satırlarına dokunmaz.
-- Eski istemciler 8 parametreyle çağırmaya devam edebilir.
-- Tek transaction olarak çalışır: hata olursa hiçbir değişiklik kalmaz.
-- ============================================================================

begin;
set local lock_timeout = '5s';

drop function if exists public.adjust_variant_stock(
  text, uuid, integer, text, text, text, text, text
);

create or replace function public.adjust_variant_stock(
  p_store_code text,
  p_variant_id uuid,
  p_delta integer,
  p_type text,
  p_staff_name text,
  p_barcode_used text default null,
  p_imei_note text default null,
  p_note text default null,
  p_movement_id uuid default null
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

  -- Satır kilidi alındıktan sonra bakılır; eşzamanlı iki tekrar da burada elenir.
  if p_movement_id is not null then
    select *
      into v_movement
      from public.stock_movements
     where id = p_movement_id
       and store_code = v_store_code;
    if found then
      if v_movement.variant_id is distinct from v_variant.id then
        raise exception 'Geçersiz hareket kimliği: farklı bir varyanta ait';
      end if;
      return jsonb_build_object(
        'variant', to_jsonb(v_variant),
        'movement', to_jsonb(v_movement)
      );
    end if;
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
    id,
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
    coalesce(p_movement_id, gen_random_uuid()),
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

revoke all on function public.adjust_variant_stock(
  text, uuid, integer, text, text, text, text, text, uuid
) from public, anon;
grant execute on function public.adjust_variant_stock(
  text, uuid, integer, text, text, text, text, text, uuid
) to authenticated, service_role;

notify pgrst, 'reload schema';

commit;
