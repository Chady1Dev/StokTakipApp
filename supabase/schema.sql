-- ============================================================================
-- StokApp — Supabase Veritabanı Şeması, Onaylı Üyelik ve Mağaza Bazlı RLS
-- ============================================================================
-- GÜVENLİK MODELİ (Fail-Closed / En Az Ayrıcalık):
--   1. `public` ve `anon` rollerinin tüm tablo, görünüm ve RPC fonksiyonlarına
--      erişimi tamamen kapalıdır.
--   2. Yeni kayıt olan (E-posta veya Google OAuth) her hesap `public.store_members`
--      tablosuna otomatik olarak `role = 'member'`, `status = 'pending'` (onay
--      bekliyor) durumunda eklenir. Onaylanmamış (`pending`, `rejected`, `disabled`)
--      kullanıcılar stok, hareket veya hedef verilerini okuyamaz, ekleyemez,
--      güncelleyemez ve silemez.
--   3. Onaylı üyeler yalnızca atandıkları `store_code` kapsamındaki veriye
--      erişebilir (`public.is_approved_store_member(store_code)`).
--   4. `stock_movements` tablosu append-only (yalnızca SELECT ve INSERT) tutulur;
--      geçmiş hareketler UPDATE veya DELETE ile değiştirilemez.
--   5. `adjust_variant_stock` RPC fonksiyonu `SECURITY INVOKER` olarak çalışır
--      (RLS'yi atlamaz); `daily_sales_summary` görünümü `security_invoker = true`
--      ile satır düzeyi güvenliği korur.
--   6. İlk Süper Admin yetkilendirmesi, proje sahibi tarafından yalnızca
--      Supabase Dashboard -> SQL Editor üzerinden tek seferlik yapılır
--      (dosya sonundaki örnek komuta bakın). Kod içinde sabit e-posta tutulmaz.
--
-- NOT: Bu dosya sıfırdan kurulumlar için idempotent olarak tasarlanmıştır.
--      Hâlihazırda canlı veritabanı kuruluysa üzerinde tekrar çalıştırmayın.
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

alter table public.stock_variants replica identity full;

-- 2. Stok Hareketleri (Append-Only Denetim / Satış Geçmişi) Tablosu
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

-- 3. Aylık Prim Hedefleri Tablosu (Flagship & Mass)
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

alter table public.monthly_targets replica identity full;

-- 4. Mağaza Üyelikleri ve Süper Admin Onay Tablosu
create table if not exists public.store_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  staff_name text,
  store_code text not null default 'TEKNOSA-SAMSUNG-01',
  role text not null default 'member'
    check (role in ('super_admin', 'member')),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'disabled')),
  auth_provider text not null default 'email',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  approved_at timestamptz,
  approved_by uuid references auth.users (id) on delete set null
);

create index if not exists idx_store_members_status_created_at
  on public.store_members (status, created_at desc);

create index if not exists idx_store_members_store_code
  on public.store_members (store_code);

create index if not exists idx_store_members_approved_by
  on public.store_members (approved_by);

alter table public.store_members replica identity full;

-- 5. Günlük Seri & Danışman Satış Özeti Görünümü (PostgreSQL 15+ security_invoker)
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

-- 6. SECURITY DEFINER Yetki Yardımcıları (RLS özyinelemesini önler, sabit e-posta içermez)
create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select auth.uid()) is not null
    and exists (
      select 1
        from public.store_members sm
       where sm.user_id = (select auth.uid())
         and sm.role = 'super_admin'
         and sm.status = 'approved'
    );
$$;

create or replace function public.is_approved_store_member(p_store_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select auth.uid()) is not null
    and nullif(trim(p_store_code), '') is not null
    and (
      public.is_super_admin()
      or exists (
        select 1
          from public.store_members sm
         where sm.user_id = (select auth.uid())
           and sm.status = 'approved'
           and sm.store_code = trim(p_store_code)
      )
    );
$$;

revoke all on function public.is_super_admin() from public, anon;
grant execute on function public.is_super_admin() to authenticated, service_role;

revoke all on function public.is_approved_store_member(text) from public, anon;
grant execute on function public.is_approved_store_member(text) to authenticated, service_role;

-- 7. Auth Kullanıcı Yaşam Döngüsü Trigger'ları (Fail-Closed: yeni kayıtlar daima pending başlar)
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_provider text;
  v_full_name text;
begin
  v_email := lower(coalesce(new.email, ''));
  v_provider := coalesce(nullif(trim(new.raw_app_meta_data ->> 'provider'), ''), 'email');
  v_full_name := nullif(
    left(
      trim(
        coalesce(
          new.raw_user_meta_data ->> 'full_name',
          new.raw_user_meta_data ->> 'name',
          ''
        )
      ),
      80
    ),
    ''
  );

  insert into public.store_members (
    user_id,
    email,
    full_name,
    staff_name,
    store_code,
    role,
    status,
    auth_provider,
    approved_at
  )
  values (
    new.id,
    v_email,
    v_full_name,
    null,
    'TEKNOSA-SAMSUNG-01',
    'member',
    'pending',
    v_provider,
    null
  )
  on conflict (user_id) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_auth_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

create or replace function public.sync_auth_user_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is distinct from old.email then
    update public.store_members
       set email = lower(coalesce(new.email, '')),
           updated_at = now()
     where user_id = new.id;
  end if;
  return new;
end;
$$;

revoke all on function public.sync_auth_user_email() from public, anon, authenticated;

drop trigger if exists on_auth_user_email_updated on auth.users;
create trigger on_auth_user_email_updated
  after update of email on auth.users
  for each row execute function public.sync_auth_user_email();

-- 8. Güvenli Üyelik RPC Fonksiyonları
create or replace function public.ensure_my_member_profile(
  p_full_name text default null,
  p_store_code text default 'TEKNOSA-SAMSUNG-01'
)
returns public.store_members
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.store_members;
  v_email text;
  v_provider text;
  v_meta_name text;
  v_effective_name text;
  v_clean_store text := left(coalesce(nullif(trim(p_store_code), ''), 'TEKNOSA-SAMSUNG-01'), 64);
begin
  if v_uid is null then
    raise exception 'Oturum bulunamadı.';
  end if;

  select
    lower(coalesce(u.email, '')),
    coalesce(nullif(trim(u.raw_app_meta_data ->> 'provider'), ''), 'email'),
    nullif(
      left(
        trim(
          coalesce(
            u.raw_user_meta_data ->> 'full_name',
            u.raw_user_meta_data ->> 'name',
            ''
          )
        ),
        80
      ),
      ''
    )
    into v_email, v_provider, v_meta_name
    from auth.users u
   where u.id = v_uid;

  v_effective_name := coalesce(nullif(left(trim(coalesce(p_full_name, '')), 80), ''), v_meta_name);

  select *
    into v_row
    from public.store_members
   where user_id = v_uid;

  if found then
    -- Mevcut satırın role veya status alanı ASLA istemci çağrısıyla yükseltilmez.
    if (v_row.full_name is null or trim(v_row.full_name) = '')
       and v_effective_name is not null then
      update public.store_members
         set full_name = v_effective_name,
             updated_at = now()
       where user_id = v_uid
       returning * into v_row;
    end if;
    return v_row;
  end if;

  insert into public.store_members (
    user_id,
    email,
    full_name,
    staff_name,
    store_code,
    role,
    status,
    auth_provider,
    approved_at
  )
  values (
    v_uid,
    coalesce(v_email, ''),
    v_effective_name,
    null,
    v_clean_store,
    'member',
    'pending',
    coalesce(v_provider, 'email'),
    null
  )
  on conflict (user_id) do nothing;

  select *
    into v_row
    from public.store_members
   where user_id = v_uid;

  return v_row;
end;
$$;

create or replace function public.admin_update_store_member(
  p_target_user_id uuid,
  p_status text,
  p_staff_name text default null,
  p_store_code text default null,
  p_role text default null
)
returns public.store_members
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_target public.store_members;
  v_next_role text;
  v_next_staff text;
  v_next_store text;
begin
  if not public.is_super_admin() then
    raise exception 'Bu işlem için süper admin yetkisi gerekir.';
  end if;

  if p_status not in ('pending', 'approved', 'rejected', 'disabled') then
    raise exception 'Geçersiz üyelik durumu: %', p_status;
  end if;

  if p_role is not null and p_role not in ('super_admin', 'member') then
    raise exception 'Geçersiz rol: %', p_role;
  end if;

  select *
    into v_target
    from public.store_members
   where user_id = p_target_user_id;

  if not found then
    raise exception 'Üye kaydı bulunamadı.';
  end if;

  v_next_role := coalesce(p_role, v_target.role);

  if p_target_user_id = v_actor then
    if p_status <> 'approved' then
      raise exception 'Kendi hesabınızı pasife alamaz veya reddedemezsiniz.';
    end if;
    if v_next_role <> 'super_admin' then
      raise exception 'Kendi süper admin yetkinizi kaldıramazsınız.';
    end if;
  end if;

  v_next_staff := case
    when p_staff_name is not null then nullif(left(trim(p_staff_name), 80), '')
    else v_target.staff_name
  end;

  v_next_store := case
    when p_store_code is not null and trim(p_store_code) <> '' then left(trim(p_store_code), 64)
    else v_target.store_code
  end;

  update public.store_members
     set status = p_status,
         staff_name = v_next_staff,
         store_code = v_next_store,
         role = v_next_role,
         approved_at = case
           when p_status = 'approved' and v_target.status <> 'approved' then now()
           when p_status = 'approved' then coalesce(v_target.approved_at, now())
           else v_target.approved_at
         end,
         approved_by = case
           when p_status = 'approved' then v_actor
           else v_target.approved_by
         end,
         updated_at = now()
   where user_id = p_target_user_id
   returning * into v_target;

  return v_target;
end;
$$;

revoke all on function public.ensure_my_member_profile(text, text) from public, anon;
grant execute on function public.ensure_my_member_profile(text, text) to authenticated, service_role;

revoke all on function public.admin_update_store_member(uuid, text, text, text, text) from public, anon;
grant execute on function public.admin_update_store_member(uuid, text, text, text, text) to authenticated, service_role;

-- 9. Atomik Stok Güncelleme RPC Fonksiyonu (SECURITY INVOKER -> RLS'yi zorunlu kılar)
-- İki danışman aynı anda satış yapsa bile satır kilidi (FOR UPDATE) ile
-- stok kaymasını (race condition) engeller.
-- p_movement_id: istemcinin ürettiği hareket kimliği. Aynı kimlikle tekrar gelen istek
-- (yanıtı kaybolan satış, ikinci cihazdan aynı iade) stoğu ikinci kez değiştirmez.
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

-- 10. Row Level Security (RLS) ve En Az Ayrıcalık İzinleri
alter table public.stock_variants enable row level security;
alter table public.stock_movements enable row level security;
alter table public.monthly_targets enable row level security;
alter table public.store_members enable row level security;

revoke all on public.stock_variants from public, anon, authenticated;
revoke all on public.stock_movements from public, anon, authenticated;
revoke all on public.monthly_targets from public, anon, authenticated;
revoke all on public.store_members from public, anon, authenticated;
revoke all on public.daily_sales_summary from public, anon, authenticated;

grant select, insert, update, delete on public.stock_variants to authenticated;
grant select, insert on public.stock_movements to authenticated;
grant select, insert, update on public.monthly_targets to authenticated;
grant select on public.store_members to authenticated;
grant select on public.daily_sales_summary to authenticated;

grant all on public.stock_variants to service_role;
grant all on public.stock_movements to service_role;
grant all on public.monthly_targets to service_role;
grant all on public.store_members to service_role;
grant select on public.daily_sales_summary to service_role;

do $$
declare
  pol record;
begin
  for pol in
    select schemaname, tablename, policyname
      from pg_policies
     where schemaname = 'public'
       and tablename in (
         'stock_variants',
         'stock_movements',
         'monthly_targets',
         'store_members'
       )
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

-- store_members: kullanıcı yalnızca kendi kaydını, süper admin tüm üyeleri okuyabilir.
-- Doğrudan INSERT/UPDATE/DELETE kapalıdır; tüm yazmalar güvenli RPC'lerden geçer.
create policy "store_members_select"
  on public.store_members for select
  to authenticated
  using (user_id = (select auth.uid()) or (select public.is_super_admin()));

-- stock_variants: yalnızca ilgili mağazanın onaylı üyeleri erişebilir.
create policy "store_variants_select"
  on public.stock_variants for select
  to authenticated
  using (public.is_approved_store_member(store_code));

create policy "store_variants_insert"
  on public.stock_variants for insert
  to authenticated
  with check (public.is_approved_store_member(store_code));

create policy "store_variants_update"
  on public.stock_variants for update
  to authenticated
  using (public.is_approved_store_member(store_code))
  with check (public.is_approved_store_member(store_code));

create policy "store_variants_delete"
  on public.stock_variants for delete
  to authenticated
  using (public.is_approved_store_member(store_code));

-- stock_movements: onaylı üyelere yalnızca SELECT + INSERT (append-only).
create policy "store_movements_select"
  on public.stock_movements for select
  to authenticated
  using (public.is_approved_store_member(store_code));

create policy "store_movements_insert"
  on public.stock_movements for insert
  to authenticated
  with check (public.is_approved_store_member(store_code));

-- monthly_targets: onaylı üyelere SELECT + INSERT + UPDATE.
create policy "monthly_targets_select"
  on public.monthly_targets for select
  to authenticated
  using (public.is_approved_store_member(store_code));

create policy "monthly_targets_insert"
  on public.monthly_targets for insert
  to authenticated
  with check (public.is_approved_store_member(store_code));

create policy "monthly_targets_update"
  on public.monthly_targets for update
  to authenticated
  using (public.is_approved_store_member(store_code))
  with check (public.is_approved_store_member(store_code));

-- 11. Supabase Realtime Yayını (RLS tarafından korunur)
do $$
declare
  tbl text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach tbl in array array[
      'stock_variants',
      'stock_movements',
      'monthly_targets',
      'store_members'
    ]
    loop
      if not exists (
        select 1
          from pg_publication_tables
         where pubname = 'supabase_realtime'
           and schemaname = 'public'
           and tablename = tbl
      ) then
        execute format('alter publication supabase_realtime add table public.%I', tbl);
      end if;
    end loop;
  end if;
end;
$$;

-- ============================================================================
-- İLK SÜPER ADMİN YETKİLENDİRMESİ (Sıfırdan Kurulum Sonrası 1 Kez Çalıştırın)
-- ============================================================================
-- 1. Uygulamadan kendi hesabınızla (Google veya E-posta) kayıt olun.
-- 2. Hesabınız güvenlik gereği `pending` (onay bekliyor) olarak oluşacaktır.
-- 3. Supabase Dashboard -> SQL Editor üzerinde aşağıdaki komutu kendi e-posta
--    adresinizle tek seferlik çalıştırarak Süper Admin yetkisi verin:
--
--   update public.store_members
--      set role = 'super_admin',
--          status = 'approved',
--          staff_name = 'Yönetici',
--          approved_at = now(),
--          updated_at = now()
--    where lower(email) = lower('admin@example.com');
--
-- Sonrasında diğer ekip üyelerini uygulama içindeki Ayarlar -> Ekip & Başvurular
-- panelinden onaylayabilir, reddedebilir veya pasife alabilirsiniz.
-- ============================================================================
