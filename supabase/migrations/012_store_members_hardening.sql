-- ============================================================================
-- StokApp — 012 Üyelik & RLS Güvenlik Sertleştirme
-- ============================================================================

-- 1. is_super_admin(): doğrulanmamış e-posta yükseltmesini engelle
create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select
    auth.uid() is not null
    and (
      exists (
        select 1
          from auth.users u
         where u.id = auth.uid()
           and lower(coalesce(u.email, '')) = 'admin@example.com'
           and (
             u.email_confirmed_at is not null
             or coalesce(u.raw_app_meta_data ->> 'provider', '') = 'google'
           )
      )
      or exists (
        select 1
          from public.store_members sm
         where sm.user_id = auth.uid()
           and sm.role = 'super_admin'
           and sm.status = 'approved'
      )
    );
$$;

-- 2. is_approved_store_member(): boş store_code varsayılana düşmez, false döner
create or replace function public.is_approved_store_member(p_store_code text)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select
    auth.uid() is not null
    and nullif(trim(p_store_code), '') is not null
    and (
      public.is_super_admin()
      or exists (
        select 1
          from public.store_members sm
         where sm.user_id = auth.uid()
           and sm.status = 'approved'
           and sm.store_code = trim(p_store_code)
      )
    );
$$;

revoke all on function public.is_super_admin() from public, anon;
grant execute on function public.is_super_admin() to authenticated, service_role;

revoke all on function public.is_approved_store_member(text) from public, anon;
grant execute on function public.is_approved_store_member(text) to authenticated, service_role;

-- 3. Yeni kayıt trigger'ı: doğrulanmamış e-posta & yeni @teknosa.app otomatik onayını kapat
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_email text;
  v_provider text;
  v_full_name text;
  v_verified boolean;
  v_role text := 'member';
  v_status text := 'pending';
  v_staff_name text := null;
  v_approved_at timestamptz := null;
begin
  v_email := lower(coalesce(new.email, ''));
  v_provider := coalesce(nullif(trim(new.raw_app_meta_data ->> 'provider'), ''), 'email');
  v_verified := new.email_confirmed_at is not null or v_provider = 'google';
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

  if v_email = 'admin@example.com' and v_verified then
    v_role := 'super_admin';
    v_status := 'approved';
    v_staff_name := coalesce(v_full_name, 'Çağdaş');
    v_approved_at := now();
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
    new.id,
    v_email,
    v_full_name,
    v_staff_name,
    'TEKNOSA-SAMSUNG-01',
    v_role,
    v_status,
    v_provider,
    v_approved_at
  )
  on conflict (user_id) do nothing;

  return new;
end;
$$;

-- 4. ensure_my_member_profile(): verified super admin & ad uzunluğu sınırı
create or replace function public.ensure_my_member_profile(
  p_full_name text default null,
  p_store_code text default 'TEKNOSA-SAMSUNG-01'
)
returns public.store_members
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.store_members;
  v_email text;
  v_provider text;
  v_meta_name text;
  v_verified boolean := false;
  v_effective_name text;
  v_clean_store text := left(coalesce(nullif(trim(p_store_code), ''), 'TEKNOSA-SAMSUNG-01'), 64);
  v_role text := 'member';
  v_status text := 'pending';
  v_staff_name text := null;
  v_approved_at timestamptz := null;
begin
  if v_uid is null then
    raise exception 'Oturum bulunamadı.';
  end if;

  select
    lower(coalesce(u.email, '')),
    coalesce(nullif(trim(u.raw_app_meta_data ->> 'provider'), ''), 'email'),
    (u.email_confirmed_at is not null or coalesce(u.raw_app_meta_data ->> 'provider', '') = 'google'),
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
    into v_email, v_provider, v_verified, v_meta_name
    from auth.users u
   where u.id = v_uid;

  v_effective_name := coalesce(nullif(left(trim(coalesce(p_full_name, '')), 80), ''), v_meta_name);

  select *
    into v_row
    from public.store_members
   where user_id = v_uid;

  if found then
    -- Sadece doğrulanmış admin@example.com pending ise super_admin'e yükseltilir; diğer satırlar asla yükseltilmez.
    if v_email = 'admin@example.com'
       and v_verified
       and v_row.status = 'pending' then
      update public.store_members
         set role = 'super_admin',
             status = 'approved',
             staff_name = coalesce(nullif(trim(v_row.staff_name), ''), v_effective_name, 'Çağdaş'),
             approved_at = coalesce(v_row.approved_at, now()),
             updated_at = now()
       where user_id = v_uid
       returning * into v_row;
      return v_row;
    end if;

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

  if v_email = 'admin@example.com' and v_verified then
    v_role := 'super_admin';
    v_status := 'approved';
    v_staff_name := coalesce(v_effective_name, 'Çağdaş');
    v_approved_at := now();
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
    v_staff_name,
    v_clean_store,
    v_role,
    v_status,
    coalesce(v_provider, 'email'),
    v_approved_at
  )
  on conflict (user_id) do nothing;

  select *
    into v_row
    from public.store_members
   where user_id = v_uid;

  return v_row;
end;
$$;

-- 5. admin_update_store_member(): staff_name ve store_code uzunluk sınırı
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
set search_path = public, auth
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

-- 6. auth.users email güncellemesini store_members'a yansıt
create or replace function public.sync_auth_user_email()
returns trigger
language plpgsql
security definer
set search_path = public, auth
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

drop trigger if exists on_auth_user_email_updated on auth.users;
create trigger on_auth_user_email_updated
  after update of email on auth.users
  for each row execute function public.sync_auth_user_email();

-- 7. adjust_variant_stock SECURITY INVOKER garantisi
alter function public.adjust_variant_stock(
  text, uuid, integer, text, text, text, text, text
) security invoker;

create index if not exists idx_store_members_approved_by
  on public.store_members (approved_by);
