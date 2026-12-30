-- Aliyya Beauty — ulasan pelanggan, sinyal realtime, dan pembaruan brand.
-- Aman dijalankan ulang (idempotent) di Supabase SQL Editor.

-- ============================================================================
-- 1. ULASAN PELANGGAN
-- ============================================================================

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  rating int not null check (rating between 1 and 5),
  comment text not null check (char_length(comment) between 5 and 1000),
  service_name text not null default '',
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists reviews_published_created_idx on public.reviews (is_published, created_at desc);

alter table public.reviews enable row level security;

drop policy if exists "reviews_read_published_or_admin" on public.reviews;
create policy "reviews_read_published_or_admin" on public.reviews for select to anon, authenticated
  using (is_published or public.is_admin());
drop policy if exists "reviews_admin_write" on public.reviews;
create policy "reviews_admin_write" on public.reviews for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant select on public.reviews to anon, authenticated;
grant insert, update, delete on public.reviews to authenticated;

create or replace function public.submit_review(
  p_name text,
  p_rating int,
  p_comment text,
  p_service_name text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_comment text := btrim(coalesce(p_comment, ''));
  v_service text := btrim(coalesce(p_service_name, ''));
begin
  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    raise exception 'Nama minimal 2 karakter dan maksimal 80 karakter.';
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Rating harus 1 sampai 5.';
  end if;
  if char_length(v_comment) < 5 or char_length(v_comment) > 1000 then
    raise exception 'Ulasan minimal 5 karakter dan maksimal 1000 karakter.';
  end if;
  if char_length(v_service) > 80 then
    raise exception 'Nama layanan maksimal 80 karakter.';
  end if;

  insert into public.reviews (name, rating, comment, service_name, is_published)
  values (v_name, p_rating, v_comment, v_service, false);
end;
$$;

create or replace function public.admin_save_review(
  p_id uuid,
  p_name text,
  p_rating int,
  p_comment text,
  p_service_name text,
  p_is_published boolean
)
returns public.reviews
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_comment text := btrim(coalesce(p_comment, ''));
  v_service text := btrim(coalesce(p_service_name, ''));
  v_review public.reviews;
begin
  perform public._require_admin();
  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    raise exception 'Nama minimal 2 karakter dan maksimal 80 karakter.';
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Rating harus 1 sampai 5.';
  end if;
  if char_length(v_comment) < 5 or char_length(v_comment) > 1000 then
    raise exception 'Ulasan minimal 5 karakter dan maksimal 1000 karakter.';
  end if;
  if char_length(v_service) > 80 then
    raise exception 'Nama layanan maksimal 80 karakter.';
  end if;

  if p_id is null then
    insert into public.reviews (name, rating, comment, service_name, is_published)
    values (v_name, p_rating, v_comment, v_service, coalesce(p_is_published, false))
    returning * into v_review;
  else
    update public.reviews set
      name = v_name,
      rating = p_rating,
      comment = v_comment,
      service_name = v_service,
      is_published = coalesce(p_is_published, false),
      updated_at = now()
    where id = p_id
    returning * into v_review;
    if not found then
      raise exception 'Ulasan tidak ditemukan.';
    end if;
  end if;

  return v_review;
end;
$$;

create or replace function public.admin_delete_review(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public._require_admin();
  delete from public.reviews where id = p_id;
  if not found then
    raise exception 'Ulasan tidak ditemukan.';
  end if;
end;
$$;

revoke all on function public.submit_review(text, int, text, text) from public;
grant execute on function public.submit_review(text, int, text, text) to anon, authenticated;

revoke all on function public.admin_save_review(uuid, text, int, text, text, boolean) from public, anon;
grant execute on function public.admin_save_review(uuid, text, int, text, text, boolean) to authenticated;

revoke all on function public.admin_delete_review(uuid) from public, anon;
grant execute on function public.admin_delete_review(uuid) to authenticated;

-- ============================================================================
-- 2. SINYAL REALTIME
-- ============================================================================
-- Satu baris publik yang dinaikkan versinya oleh trigger. Klien Supabase
-- berlangganan UPDATE pada tabel ini, lalu memuat ulang data yang relevan.
-- Pembacaan tetap aman karena hanya berisi nomor versi dan waktu.

create table if not exists public.realtime_signals (
  id int primary key check (id = 1),
  version bigint not null default 0,
  updated_at timestamptz not null default now()
);

insert into public.realtime_signals (id, version) values (1, 0)
on conflict (id) do nothing;

alter table public.realtime_signals enable row level security;

drop policy if exists "realtime_signals_read_all" on public.realtime_signals;
create policy "realtime_signals_read_all" on public.realtime_signals for select to anon, authenticated
  using (true);

revoke all on public.realtime_signals from public, anon, authenticated;
grant select on public.realtime_signals to anon, authenticated;

create or replace function public._bump_realtime_signal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.realtime_signals
    set version = version + 1, updated_at = now()
    where id = 1;
  return null;
end;
$$;

revoke all on function public._bump_realtime_signal() from public, anon, authenticated;

do $$
declare
  t text;
  tables text[] := array[
    'settings', 'bank_accounts', 'services', 'gallery_categories', 'gallery_items',
    'weekly_hours', 'time_blocks', 'bookings', 'payments', 'accounts', 'journals',
    'journal_lines', 'closed_periods', 'expenses', 'reviews', 'admin_users'
  ];
begin
  foreach t in array tables loop
    execute format('drop trigger if exists bump_realtime_signal on public.%I', t);
    execute format(
      'create trigger bump_realtime_signal after insert or update or delete on public.%I for each statement execute function public._bump_realtime_signal()',
      t
    );
  end loop;
end;
$$;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'realtime_signals'
    ) and not exists (
      select 1 from pg_publication where pubname = 'supabase_realtime' and puballtables = true
    ) then
      alter publication supabase_realtime add table public.realtime_signals;
    end if;
  end if;
end;
$$;

-- ============================================================================
-- 3. PEMBARUAN BRAND LAMA
-- ============================================================================

alter table public.settings alter column brand_name set default 'Aliyya Beauty';

update public.settings set
  brand_name = 'Aliyya Beauty',
  email = case when email = 'hello@aliyyamakeup.id' then 'hello@aliyyabeauty.id' else email end,
  instagram = case when instagram = 'aliyyamakeup' then 'aliyyabeauty' else instagram end,
  about_text = replace(about_text, 'Aliyya MakeUp', 'Aliyya Beauty'),
  updated_at = now()
where id = 1 and (
  brand_name = 'Aliyya MakeUp'
  or email = 'hello@aliyyamakeup.id'
  or instagram = 'aliyyamakeup'
  or about_text like '%Aliyya MakeUp%'
);

update public.bank_accounts
set account_holder = 'Aliyya Beauty'
where account_holder = 'Aliyya MakeUp';
