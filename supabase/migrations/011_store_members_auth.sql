-- ============================================================================
-- StokApp — 011 Üyelik, Süper Admin Onay Sistemi ve Mağaza Bazlı RLS
-- ============================================================================
-- Amaç:
--   1. Mevcut hareket geçmişini hiç bozmadan `public.store_members` tablosunu kurar.
--   2. Yeni kayıt olan tüm hesaplar güvenlik gereği `role = 'member'` ve
--      `status = 'pending'` durumunda başlar (fail-closed; sabit e-posta içermez).
--   3. RLS özyinelemesini (42P17) önlemek için `SECURITY DEFINER` yardımcı
--      fonksiyonları ve güvenli RPC'leri ekler.
--   4. Mevcut `auth.users` kayıtlarını backfill ETTİKTEN sonra stok/hareket/
--      hedef tablolarındaki RLS politikalarını onaylı üye kontrolüne geçirir.
-- Not: İlk Süper Admin ve mevcut ekip onayları Supabase Dashboard -> SQL Editor
--      üzerinden `public.store_members` güncellenerek verilir (dosya sonuna bakın).
-- Idempotent (güvenle tekrar çalıştırılabilir).
-- ============================================================================

-- 1. Üyelik tablosu ve indeksler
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

-- 2. SECURITY DEFINER yardımcı fonksiyonlar (RLS özyinelemesini önler)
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

-- 3. Yeni auth.users kaydı trigger fonksiyonu (daima pending olarak başlatır)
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

-- 4. Mevcut auth.users kayıtlarını fail-closed (pending) olarak backfill et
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
select
  u.id,
  lower(coalesce(u.email, '')),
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
  ),
  null,
  'TEKNOSA-SAMSUNG-01',
  'member',
  'pending',
  coalesce(nullif(trim(u.raw_app_meta_data ->> 'provider'), ''), 'email'),
  null
from auth.users u
on conflict (user_id) do nothing;

-- 5. Güvenli RPC'ler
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

-- 6. store_members RLS (yalnızca okuma; tüm yazmalar RPC üzerinden)
alter table public.store_members enable row level security;

drop policy if exists "store_members_select" on public.store_members;

revoke all on public.store_members from public, anon, authenticated;
grant select on public.store_members to authenticated;
grant all on public.store_members to service_role;

create policy "store_members_select"
  on public.store_members for select
  to authenticated
  using (user_id = (select auth.uid()) or (select public.is_super_admin()));

-- 7. Veri tablolarında RLS politikalarını onaylı üye kontrolüne geçir
drop policy if exists "store_variants_select" on public.stock_variants;
drop policy if exists "store_variants_insert" on public.stock_variants;
drop policy if exists "store_variants_update" on public.stock_variants;
drop policy if exists "store_variants_delete" on public.stock_variants;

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

drop policy if exists "store_movements_select" on public.stock_movements;
drop policy if exists "store_movements_insert" on public.stock_movements;

create policy "store_movements_select"
  on public.stock_movements for select
  to authenticated
  using (public.is_approved_store_member(store_code));

create policy "store_movements_insert"
  on public.stock_movements for insert
  to authenticated
  with check (public.is_approved_store_member(store_code));

drop policy if exists "monthly_targets_select" on public.monthly_targets;
drop policy if exists "monthly_targets_insert" on public.monthly_targets;
drop policy if exists "monthly_targets_update" on public.monthly_targets;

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

-- 8. Realtime yayınına güvenli şekilde ekle
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.store_members;
  end if;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;

-- İlk Süper Admin yetkilendirmesi (SQL Editor'da proje sahibi tarafından 1 kez çalıştırılır):
-- update public.store_members
--    set role = 'super_admin',
--        status = 'approved',
--        staff_name = 'Yönetici',
--        approved_at = now(),
--        updated_at = now()
--  where lower(email) = lower('admin@example.com');
