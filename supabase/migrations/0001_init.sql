-- Aliyya MakeUp — skema awal Supabase (Postgres)
-- Jalankan file ini sekali di Supabase SQL Editor pada project baru.
-- Semua waktu bisnis memakai WITA (Asia/Makassar, UTC+8).

-- ============================================================================
-- 1. TABEL
-- ============================================================================

create table if not exists public.admin_users (
  email text primary key,
  created_at timestamptz not null default now()
);

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  type text not null check (type in ('asset', 'liability', 'equity', 'revenue', 'expense')),
  normal_balance text not null check (normal_balance in ('debit', 'credit')),
  is_cash boolean not null default false,
  system_key text unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  brand_name text not null default 'Aliyya MakeUp',
  tagline text not null default '',
  whatsapp text not null default '',
  email text not null default '',
  address text not null default '',
  city text not null default '',
  instagram text not null default '',
  tiktok text not null default '',
  hero_image text not null default '/images/stock/hero-960.webp',
  about_image text not null default '/images/stock/about-960.webp',
  about_text text not null default '',
  qris_image_url text not null default '',
  dp_enabled boolean not null default true,
  dp_percent int not null default 30 check (dp_percent between 1 and 99),
  hold_minutes int not null default 60 check (hold_minutes between 5 and 1440),
  reminder_minutes int[] not null default array[1440, 120],
  google_calendar_id text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.bank_accounts (
  id uuid primary key default gen_random_uuid(),
  bank_name text not null,
  account_number text not null,
  account_holder text not null,
  accounting_account_id uuid not null references public.accounts(id),
  is_active boolean not null default true,
  sort_order int not null default 0
);

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  category text not null,
  description text not null default '',
  features text[] not null default '{}',
  mode text not null check (mode in ('hourly', 'session')),
  price int not null check (price > 0),
  min_hours int not null default 1,
  duration_minutes int not null default 60,
  buffer_minutes int not null default 0,
  cover_url text not null default '',
  is_public boolean not null default true,
  quote_token text unique,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.gallery_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text not null default '',
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.gallery_items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.gallery_categories(id) on delete restrict,
  image_url text not null,
  thumb_url text not null default '',
  alt_text text not null,
  caption text not null default '',
  sort_order int not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.weekly_hours (
  weekday int primary key check (weekday between 0 and 6),
  is_open boolean not null default true,
  open_time text not null default '09:00',
  close_time text not null default '18:00'
);

create table if not exists public.time_blocks (
  id uuid primary key default gen_random_uuid(),
  start_at timestamptz not null,
  end_at timestamptz not null,
  reason text not null default '',
  created_at timestamptz not null default now(),
  check (end_at > start_at)
);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  lookup_token text not null unique,
  service_id uuid not null references public.services(id) on delete restrict,
  service_name text not null,
  service_mode text not null check (service_mode in ('hourly', 'session')),
  start_at timestamptz not null,
  end_at timestamptz not null,
  buffer_minutes int not null default 0,
  hours int,
  total_amount int not null check (total_amount >= 0),
  payment_option text not null check (payment_option in ('full', 'dp')),
  dp_percent int not null default 0,
  amount_due int not null check (amount_due >= 0),
  amount_paid int not null default 0 check (amount_paid >= 0),
  status text not null default 'pending_payment' check (status in (
    'pending_payment', 'awaiting_verification', 'confirmed', 'completed', 'cancelled', 'expired', 'rejected'
  )),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'awaiting_verification', 'dp_paid', 'paid')),
  customer_name text not null,
  customer_phone text not null,
  notes text not null default '',
  hold_expires_at timestamptz,
  google_event_id text,
  calendar_sync_status text not null default 'not_synced' check (calendar_sync_status in ('not_synced', 'synced', 'failed')),
  calendar_sync_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists bookings_start_at_idx on public.bookings (start_at);
create index if not exists bookings_status_idx on public.bookings (status);
create index if not exists bookings_lookup_token_idx on public.bookings (lookup_token);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  kind text not null check (kind in ('full', 'dp', 'settlement')),
  amount int not null check (amount > 0),
  method text not null default 'transfer' check (method in ('transfer', 'qris', 'cash')),
  accounting_account_id uuid not null references public.accounts(id),
  proof_path text,
  proof_note text not null default '',
  status text not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  rejection_reason text,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists payments_booking_id_idx on public.payments (booking_id);
create index if not exists payments_status_idx on public.payments (status);

create table if not exists public.journals (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  date date not null,
  memo text not null,
  source text not null check (source in ('payment', 'revenue', 'expense', 'manual', 'reversal', 'opening')),
  source_id uuid,
  reversal_of uuid references public.journals(id),
  created_at timestamptz not null default now(),
  created_by text not null default 'sistem'
);

create index if not exists journals_date_idx on public.journals (date);

create table if not exists public.journal_lines (
  id uuid primary key default gen_random_uuid(),
  journal_id uuid not null references public.journals(id) on delete cascade,
  account_id uuid not null references public.accounts(id),
  debit bigint not null default 0 check (debit >= 0),
  credit bigint not null default 0 check (credit >= 0),
  memo text not null default '',
  check (debit = 0 or credit = 0)
);

create index if not exists journal_lines_journal_id_idx on public.journal_lines (journal_id);
create index if not exists journal_lines_account_id_idx on public.journal_lines (account_id);

create table if not exists public.closed_periods (
  period text primary key check (period ~ '^\d{4}-\d{2}$'),
  closed_at timestamptz not null default now(),
  closed_by text not null default ''
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  description text not null,
  amount int not null check (amount > 0),
  expense_account_id uuid not null references public.accounts(id),
  payment_account_id uuid not null references public.accounts(id),
  receipt_path text,
  journal_id uuid not null references public.journals(id),
  status text not null default 'posted' check (status in ('posted', 'void')),
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 2. HELPER: ADMIN & OTORISASI
-- ============================================================================

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_users au
    where lower(au.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

create or replace function public._require_admin()
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Akses ditolak. Hanya admin.' using errcode = '42501';
  end if;
end;
$$;

-- ============================================================================
-- 3. ROW LEVEL SECURITY
-- ============================================================================

alter table public.admin_users enable row level security;
alter table public.accounts enable row level security;
alter table public.settings enable row level security;
alter table public.bank_accounts enable row level security;
alter table public.services enable row level security;
alter table public.gallery_categories enable row level security;
alter table public.gallery_items enable row level security;
alter table public.weekly_hours enable row level security;
alter table public.time_blocks enable row level security;
alter table public.bookings enable row level security;
alter table public.payments enable row level security;
alter table public.journals enable row level security;
alter table public.journal_lines enable row level security;
alter table public.closed_periods enable row level security;
alter table public.expenses enable row level security;

-- settings: tabel penuh hanya admin (berisi google_calendar_id). Publik membaca
-- kolom non-sensitif lewat view public_settings di bawah.
drop policy if exists "settings_read_all" on public.settings;
drop policy if exists "settings_admin_read" on public.settings;
create policy "settings_admin_read" on public.settings for select to authenticated using (public.is_admin());

-- View berjalan dengan hak owner (security definer) supaya anon bisa membaca profil
-- publik tanpa akses ke google_calendar_id. Jangan tambahkan kolom sensitif di sini.
create or replace view public.public_settings as
  select brand_name, tagline, whatsapp, email, address, city, instagram, tiktok,
         hero_image, about_image, about_text, qris_image_url,
         dp_enabled, dp_percent, hold_minutes, reminder_minutes
  from public.settings
  where id = 1;
revoke all on public.public_settings from public;
grant select on public.public_settings to anon, authenticated;

drop policy if exists "bank_accounts_read_active" on public.bank_accounts;
create policy "bank_accounts_read_active" on public.bank_accounts for select to anon, authenticated using (is_active or public.is_admin());

-- services
drop policy if exists "services_read_public_or_admin" on public.services;
create policy "services_read_public_or_admin" on public.services for select to anon, authenticated
  using ((is_active and is_public) or public.is_admin());
drop policy if exists "services_admin_insert" on public.services;
create policy "services_admin_insert" on public.services for insert to authenticated with check (public.is_admin());
drop policy if exists "services_admin_update" on public.services;
create policy "services_admin_update" on public.services for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "services_admin_delete" on public.services;
create policy "services_admin_delete" on public.services for delete to authenticated using (public.is_admin());

-- gallery
drop policy if exists "gallery_categories_read_all" on public.gallery_categories;
create policy "gallery_categories_read_all" on public.gallery_categories for select to anon, authenticated using (true);
drop policy if exists "gallery_categories_admin_write" on public.gallery_categories;
create policy "gallery_categories_admin_write" on public.gallery_categories for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "gallery_items_read_published_or_admin" on public.gallery_items;
create policy "gallery_items_read_published_or_admin" on public.gallery_items for select to anon, authenticated
  using (is_published or public.is_admin());
drop policy if exists "gallery_items_admin_write" on public.gallery_items;
create policy "gallery_items_admin_write" on public.gallery_items for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- weekly hours & time blocks
drop policy if exists "weekly_hours_read_all" on public.weekly_hours;
create policy "weekly_hours_read_all" on public.weekly_hours for select to anon, authenticated using (true);
drop policy if exists "weekly_hours_admin_write" on public.weekly_hours;
create policy "weekly_hours_admin_write" on public.weekly_hours for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- time_blocks berisi alasan pribadi owner; publik hanya lewat Edge Function availability.
drop policy if exists "time_blocks_read_all" on public.time_blocks;
drop policy if exists "time_blocks_admin_write" on public.time_blocks;
create policy "time_blocks_admin_write" on public.time_blocks for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- data privat: hanya admin (akses publik lewat Edge Function + service role)
drop policy if exists "accounts_admin_read" on public.accounts;
create policy "accounts_admin_read" on public.accounts for select to authenticated using (public.is_admin());
drop policy if exists "bookings_admin_read" on public.bookings;
create policy "bookings_admin_read" on public.bookings for select to authenticated using (public.is_admin());
drop policy if exists "payments_admin_read" on public.payments;
create policy "payments_admin_read" on public.payments for select to authenticated using (public.is_admin());
drop policy if exists "journals_admin_read" on public.journals;
create policy "journals_admin_read" on public.journals for select to authenticated using (public.is_admin());
drop policy if exists "journal_lines_admin_read" on public.journal_lines;
create policy "journal_lines_admin_read" on public.journal_lines for select to authenticated using (public.is_admin());
drop policy if exists "closed_periods_admin_read" on public.closed_periods;
create policy "closed_periods_admin_read" on public.closed_periods for select to authenticated using (public.is_admin());
drop policy if exists "expenses_admin_read" on public.expenses;
create policy "expenses_admin_read" on public.expenses for select to authenticated using (public.is_admin());
drop policy if exists "admin_users_admin_read" on public.admin_users;
create policy "admin_users_admin_read" on public.admin_users for select to authenticated using (public.is_admin());

-- ============================================================================
-- 4. STORAGE BUCKETS
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('gallery', 'gallery', true, 5242880, array['image/webp', 'image/png', 'image/jpeg']),
  ('proofs', 'proofs', false, 10485760, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do nothing;

drop policy if exists "storage_gallery_admin_insert" on storage.objects;
create policy "storage_gallery_admin_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'gallery' and public.is_admin());
drop policy if exists "storage_gallery_admin_update" on storage.objects;
create policy "storage_gallery_admin_update" on storage.objects for update to authenticated
  using (bucket_id = 'gallery' and public.is_admin());
drop policy if exists "storage_gallery_admin_delete" on storage.objects;
create policy "storage_gallery_admin_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'gallery' and public.is_admin());

drop policy if exists "storage_proofs_admin_insert" on storage.objects;
create policy "storage_proofs_admin_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'proofs' and public.is_admin());
drop policy if exists "storage_proofs_admin_read" on storage.objects;
create policy "storage_proofs_admin_read" on storage.objects for select to authenticated
  using (bucket_id = 'proofs' and public.is_admin());

-- ============================================================================
-- 5. FUNGSI INTERNAL AKUNTANSI
-- ============================================================================

create or replace function public._assert_period_open(p_date date)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.closed_periods cp where cp.period = to_char(p_date, 'YYYY-MM')) then
    raise exception 'Periode % sudah ditutup. Gunakan jurnal balik di periode berjalan.', to_char(p_date, 'YYYY-MM');
  end if;
end;
$$;

-- Memvalidasi baris jurnal lalu menyimpan jurnal + barisnya. Mengembalikan journals row.
create or replace function public._post_journal(
  p_date date,
  p_memo text,
  p_source text,
  p_source_id uuid,
  p_reversal_of uuid,
  p_created_by text,
  p_lines jsonb
)
returns public.journals
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lines jsonb := '[]'::jsonb;
  v_line jsonb;
  v_acc uuid;
  v_d bigint;
  v_c bigint;
  v_debit bigint := 0;
  v_credit bigint := 0;
  v_prefix text;
  v_next int;
  v_journal public.journals;
begin
  if p_date is null then
    raise exception 'Tanggal jurnal tidak valid.';
  end if;
  perform public._assert_period_open(p_date);
  if length(coalesce(btrim(p_memo), '')) < 3 then
    raise exception 'Memo jurnal minimal 3 karakter.';
  end if;

  for v_line in select value from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) loop
    v_acc := nullif(v_line ->> 'accountId', '')::uuid;
    v_d := coalesce((v_line ->> 'debit')::bigint, 0);
    v_c := coalesce((v_line ->> 'credit')::bigint, 0);
    if v_d = 0 and v_c = 0 then
      continue;
    end if;
    if v_acc is null then
      raise exception 'Setiap baris jurnal harus memilih akun.';
    end if;
    if v_d < 0 or v_c < 0 then
      raise exception 'Nominal debit dan kredit tidak boleh negatif.';
    end if;
    if v_d > 0 and v_c > 0 then
      raise exception 'Satu baris hanya boleh berisi debit atau kredit.';
    end if;
    if not exists (select 1 from public.accounts a where a.id = v_acc) then
      raise exception 'Akun jurnal tidak ditemukan.';
    end if;
    v_debit := v_debit + v_d;
    v_credit := v_credit + v_c;
    v_lines := v_lines || jsonb_build_object(
      'accountId', v_acc,
      'debit', v_d,
      'credit', v_c,
      'memo', coalesce(v_line ->> 'memo', '')
    );
  end loop;

  if jsonb_array_length(v_lines) < 2 then
    raise exception 'Jurnal membutuhkan minimal dua baris.';
  end if;
  if v_debit <= 0 then
    raise exception 'Total debit harus lebih dari 0.';
  end if;
  if v_debit <> v_credit then
    raise exception 'Jurnal tidak seimbang. Total debit %, total kredit %.', v_debit, v_credit;
  end if;

  perform pg_advisory_xact_lock(hashtext('journal_number'));
  v_prefix := 'JU-' || to_char(p_date, 'YYYYMM') || '-';
  select coalesce(max((substring(j.number from length(v_prefix) + 1))::int), 0)
    into v_next
    from public.journals j
    where j.number ~ ('^JU-' || to_char(p_date, 'YYYYMM') || '-[0-9]+$');
  v_next := v_next + 1;

  insert into public.journals (id, number, date, memo, source, source_id, reversal_of, created_at, created_by)
  values (
    gen_random_uuid(),
    v_prefix || lpad(v_next::text, 4, '0'),
    p_date,
    btrim(p_memo),
    p_source,
    p_source_id,
    p_reversal_of,
    now(),
    coalesce(nullif(p_created_by, ''), 'sistem')
  )
  returning * into v_journal;

  for v_line in select value from jsonb_array_elements(v_lines) loop
    insert into public.journal_lines (id, journal_id, account_id, debit, credit, memo)
    values (
      gen_random_uuid(),
      v_journal.id,
      (v_line ->> 'accountId')::uuid,
      (v_line ->> 'debit')::bigint,
      (v_line ->> 'credit')::bigint,
      coalesce(nullif(v_line ->> 'memo', ''), v_journal.memo)
    );
  end loop;

  return v_journal;
end;
$$;

create or replace function public._account_by_key(p_key text)
returns public.accounts
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_account public.accounts;
begin
  select * into v_account from public.accounts a where a.system_key = p_key limit 1;
  if not found then
    raise exception 'Akun sistem ''%'' belum tersedia di bagan akun.', p_key;
  end if;
  return v_account;
end;
$$;

create or replace function public._cash_account(p_id uuid)
returns public.accounts
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_account public.accounts;
begin
  select * into v_account from public.accounts a where a.id = p_id;
  if not found then
    raise exception 'Akun kas/bank tidak ditemukan.';
  end if;
  if not v_account.is_cash or not v_account.is_active then
    raise exception 'Pilih akun kas/bank yang aktif.';
  end if;
  return v_account;
end;
$$;

create or replace function public._wita_today()
returns date
language sql
stable
set search_path = public
as $$
  select (now() at time zone 'Asia/Makassar')::date;
$$;

create or replace function public._admin_email()
returns text
language sql
stable
set search_path = public
as $$
  select coalesce(nullif(auth.jwt() ->> 'email', ''), 'admin');
$$;

create or replace function public._derive_payment_status(p_total int, p_paid int, p_has_pending boolean)
returns text
language sql
immutable
as $$
  select case
    when p_paid >= p_total then 'paid'
    when p_paid > 0 then 'dp_paid'
    when p_has_pending then 'awaiting_verification'
    else 'unpaid'
  end;
$$;

-- ============================================================================
-- 6. RPC PUBLIK (quote) & PEMBUATAN BOOKING ATOMIK
-- ============================================================================

create or replace function public.get_quote_service(p_token text)
returns setof public.services
language sql
stable
security definer
set search_path = public
as $$
  select * from public.services s
  where s.is_active and not s.is_public and s.quote_token = p_token;
$$;

-- Dipanggil oleh Edge Function create-booking memakai service role.
-- Mengunci slot, memeriksa bentrok (DB + time_blocks + external_busy), lalu insert booking + payment.
create or replace function public.secure_create_booking(
  p_service_id uuid,
  p_quote_token text,
  p_start_at timestamptz,
  p_hours int,
  p_customer_name text,
  p_customer_phone text,
  p_notes text,
  p_payment_option text,
  p_external_busy jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_service public.services;
  v_settings public.settings;
  v_hours_row public.weekly_hours;
  v_name text := btrim(coalesce(p_customer_name, ''));
  v_phone text := btrim(coalesce(p_customer_phone, ''));
  v_notes text := left(btrim(coalesce(p_notes, '')), 500);
  v_hours int;
  v_duration int;
  v_buffer int;
  v_total int;
  v_option text;
  v_due int;
  v_applied_pct int := 0;
  v_local timestamp;
  v_date date;
  v_time time;
  v_open time;
  v_close time;
  v_occupied_end timestamptz;
  v_conflict boolean := false;
  v_cash_account uuid;
  v_booking public.bookings;
  v_payment public.payments;
  v_code text;
  v_attempt int := 0;
  v_pct int;
begin
  -- Serialize bookings so two clients cannot grab the same slot.
  perform pg_advisory_xact_lock(hashtext('secure_create_booking'));

  if p_start_at is null then
    raise exception 'Jadwal tidak valid.';
  end if;
  if p_start_at <= v_now then
    raise exception 'Jadwal harus di masa depan.';
  end if;

  select * into v_service from public.services s where s.id = p_service_id;
  if not found or not v_service.is_active then
    raise exception 'Layanan tidak ditemukan atau sudah tidak aktif.';
  end if;
  if not v_service.is_public and (p_quote_token is null or v_service.quote_token is distinct from p_quote_token) then
    raise exception 'Layanan tidak ditemukan atau sudah tidak aktif.';
  end if;

  if length(v_name) < 2 then
    raise exception 'Nama minimal 2 karakter.';
  end if;
  if regexp_replace(v_phone, '[\s-]', '', 'g') !~ '^(\+?62|0)8[1-9][0-9]{6,11}$' then
    raise exception 'Nomor WhatsApp tidak valid. Contoh: 081234567890.';
  end if;

  if v_service.mode = 'hourly' then
    v_hours := coalesce(p_hours, v_service.min_hours);
    if v_hours < v_service.min_hours or v_hours > 8 then
      raise exception 'Durasi per jam harus % sampai 8 jam.', v_service.min_hours;
    end if;
    v_duration := v_hours * 60;
    v_total := v_service.price * v_hours;
  else
    v_hours := null;
    v_duration := v_service.duration_minutes;
    v_total := v_service.price;
  end if;
  v_buffer := v_service.buffer_minutes;

  -- WITA wall-clock validation: business hours + 30 minute grid.
  v_local := p_start_at at time zone 'Asia/Makassar';
  v_date := v_local::date;
  v_time := v_local::time;
  select * into v_hours_row from public.weekly_hours w where w.weekday = extract(dow from v_date)::int;
  if not found or not v_hours_row.is_open then
    raise exception 'Tanggal tersebut tutup.';
  end if;
  v_open := v_hours_row.open_time::time;
  v_close := v_hours_row.close_time::time;
  if v_time < v_open then
    raise exception 'Jadwal yang dipilih sudah tidak tersedia. Silakan pilih jam lain.';
  end if;
  if extract(second from v_time) <> 0 or (extract(minute from v_time)::int % 30) <> 0 then
    raise exception 'Jadwal yang dipilih sudah tidak tersedia. Silakan pilih jam lain.';
  end if;
  if v_local + make_interval(mins => v_duration + v_buffer) > (v_date + v_close) then
    raise exception 'Jadwal yang dipilih sudah tidak tersedia. Silakan pilih jam lain.';
  end if;
  v_occupied_end := p_start_at + make_interval(mins => v_duration + v_buffer);

  -- Existing bookings that hold the slot.
  select exists (
    select 1 from public.bookings b
    where (
      b.status in ('confirmed', 'completed', 'awaiting_verification')
      or (b.status = 'pending_payment' and b.hold_expires_at is not null and b.hold_expires_at > v_now)
    )
    and b.start_at < v_occupied_end
    and (b.end_at + make_interval(mins => b.buffer_minutes)) > p_start_at
  ) into v_conflict;
  if v_conflict then
    raise exception 'Jadwal yang dipilih sudah tidak tersedia. Silakan pilih jam lain.';
  end if;

  select exists (
    select 1 from public.time_blocks tb
    where tb.start_at < v_occupied_end and tb.end_at > p_start_at
  ) into v_conflict;
  if v_conflict then
    raise exception 'Jadwal yang dipilih sudah tidak tersedia. Silakan pilih jam lain.';
  end if;

  if p_external_busy is not null and jsonb_typeof(p_external_busy) = 'array' then
    select exists (
      select 1 from jsonb_array_elements(p_external_busy) e
      where coalesce(e ->> 'startAt', '') <> ''
        and coalesce(e ->> 'endAt', '') <> ''
        and (e ->> 'startAt')::timestamptz < v_occupied_end
        and (e ->> 'endAt')::timestamptz > p_start_at
    ) into v_conflict;
    if v_conflict then
      raise exception 'Jadwal yang dipilih sudah tidak tersedia. Silakan pilih jam lain.';
    end if;
  end if;

  select * into v_settings from public.settings where id = 1;
  if not found then
    raise exception 'Pengaturan situs belum tersedia.';
  end if;

  if v_settings.dp_enabled and p_payment_option = 'dp' then
    v_option := 'dp';
    v_pct := least(99, greatest(1, round(v_settings.dp_percent)::int));
    v_applied_pct := v_pct;
    v_due := round(v_total * v_pct / 100.0)::int;
  else
    v_option := 'full';
    v_due := v_total;
    v_applied_pct := 0;
  end if;

  select b.accounting_account_id into v_cash_account
    from public.bank_accounts b where b.is_active order by b.sort_order, b.id limit 1;
  if v_cash_account is null then
    select a.id into v_cash_account from public.accounts a where a.system_key = 'bank' limit 1;
  end if;
  if v_cash_account is null then
    raise exception 'Belum ada akun kas/bank untuk mencatat pembayaran.';
  end if;

  loop
    v_attempt := v_attempt + 1;
    v_code := 'ALY-' || to_char(v_now at time zone 'Asia/Makassar', 'YYMMDD') || '-' ||
      translate(substr(replace(gen_random_uuid()::text, '-', ''), 1, 4), 'abcdef0123456789', 'ABCDEFGHJKLMNPQRST');
    exit when not exists (select 1 from public.bookings b where b.code = v_code);
    if v_attempt > 20 then
      raise exception 'Gagal membuat kode booking. Coba lagi.';
    end if;
  end loop;

  insert into public.bookings (
    id, code, lookup_token, service_id, service_name, service_mode, start_at, end_at, buffer_minutes, hours,
    total_amount, payment_option, dp_percent, amount_due, amount_paid, status, payment_status,
    customer_name, customer_phone, notes, hold_expires_at, calendar_sync_status, created_at, updated_at
  ) values (
    gen_random_uuid(), v_code, replace(gen_random_uuid()::text, '-', ''), v_service.id, v_service.name, v_service.mode,
    p_start_at, p_start_at + make_interval(mins => v_duration), v_buffer, v_hours,
    v_total, v_option, v_applied_pct, v_due, 0, 'pending_payment', 'unpaid',
    v_name, v_phone, v_notes, v_now + make_interval(mins => v_settings.hold_minutes), 'not_synced', v_now, v_now
  ) returning * into v_booking;

  insert into public.payments (
    id, booking_id, kind, amount, method, accounting_account_id, proof_note, status, created_at
  ) values (
    gen_random_uuid(), v_booking.id, case when v_option = 'dp' then 'dp' else 'full' end, v_due, 'transfer',
    v_cash_account, '', 'pending', v_now
  ) returning * into v_payment;

  return jsonb_build_object('booking', to_jsonb(v_booking), 'payment', to_jsonb(v_payment));
end;
$$;

-- ============================================================================
-- 7. RPC ADMIN: PENGATURAN
-- ============================================================================

create or replace function public.admin_save_settings(p_settings jsonb, p_banks jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bank jsonb;
  v_dp int := coalesce((p_settings ->> 'dpPercent')::int, 30);
  v_hold int := coalesce((p_settings ->> 'holdMinutes')::int, 60);
  v_brand text := btrim(coalesce(p_settings ->> 'brandName', ''));
  v_reminders int[];
begin
  perform public._require_admin();
  if length(v_brand) < 1 then
    raise exception 'Nama brand wajib diisi.';
  end if;
  if v_dp < 1 or v_dp > 99 then
    raise exception 'Persentase DP harus 1 sampai 99.';
  end if;
  if v_hold < 5 or v_hold > 1440 then
    raise exception 'Batas waktu pembayaran harus 5 sampai 1440 menit.';
  end if;

  select coalesce(array_agg(x::int), array[1440, 120]) into v_reminders
    from jsonb_array_elements_text(coalesce(p_settings -> 'reminderMinutes', '[1440,120]'::jsonb)) x;

  update public.settings set
    brand_name = v_brand,
    tagline = coalesce(p_settings ->> 'tagline', ''),
    whatsapp = coalesce(p_settings ->> 'whatsapp', ''),
    email = coalesce(p_settings ->> 'email', ''),
    address = coalesce(p_settings ->> 'address', ''),
    city = coalesce(p_settings ->> 'city', ''),
    instagram = coalesce(p_settings ->> 'instagram', ''),
    tiktok = coalesce(p_settings ->> 'tiktok', ''),
    hero_image = coalesce(p_settings ->> 'heroImage', ''),
    about_image = coalesce(p_settings ->> 'aboutImage', ''),
    about_text = coalesce(p_settings ->> 'aboutText', ''),
    qris_image_url = coalesce(p_settings ->> 'qrisImageUrl', ''),
    dp_enabled = coalesce((p_settings ->> 'dpEnabled')::boolean, true),
    dp_percent = v_dp,
    hold_minutes = v_hold,
    reminder_minutes = v_reminders,
    google_calendar_id = btrim(coalesce(p_settings ->> 'googleCalendarId', '')),
    updated_at = now()
  where id = 1;
  if not found then
    raise exception 'Baris pengaturan belum ada. Jalankan seed SQL terlebih dahulu.';
  end if;

  -- Validasi semua rekening dulu sebelum mengganti.
  for v_bank in select value from jsonb_array_elements(coalesce(p_banks, '[]'::jsonb)) loop
    if length(btrim(coalesce(v_bank ->> 'bankName', ''))) < 1
      or length(btrim(coalesce(v_bank ->> 'accountNumber', ''))) < 1
      or length(btrim(coalesce(v_bank ->> 'accountHolder', ''))) < 1 then
      raise exception 'Lengkapi nama bank, nomor rekening, dan nama pemilik rekening.';
    end if;
    perform public._cash_account((v_bank ->> 'accountingAccountId')::uuid);
  end loop;

  delete from public.bank_accounts where id is not null;
  for v_bank in select value from jsonb_array_elements(coalesce(p_banks, '[]'::jsonb)) loop
    insert into public.bank_accounts (id, bank_name, account_number, account_holder, accounting_account_id, is_active, sort_order)
    values (
      coalesce(nullif(v_bank ->> 'id', '')::uuid, gen_random_uuid()),
      btrim(v_bank ->> 'bankName'),
      btrim(v_bank ->> 'accountNumber'),
      btrim(v_bank ->> 'accountHolder'),
      (v_bank ->> 'accountingAccountId')::uuid,
      coalesce((v_bank ->> 'isActive')::boolean, true),
      coalesce((v_bank ->> 'sortOrder')::int, 0)
    );
  end loop;
end;
$$;

-- ============================================================================
-- 8. RPC ADMIN: PEMBAYARAN & BOOKING
-- ============================================================================

create or replace function public.admin_verify_payment(
  p_payment_id uuid,
  p_accounting_account_id uuid,
  p_method text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pay public.payments;
  v_booking public.bookings;
  v_account public.accounts;
  v_deposit public.accounts;
  v_receivable public.accounts;
  v_now timestamptz := now();
  v_date date := public._wita_today();
  v_is_settlement boolean;
  v_outstanding int;
  v_label text;
  v_has_pending boolean;
begin
  perform public._require_admin();
  if p_method is null or p_method not in ('transfer', 'qris', 'cash') then
    raise exception 'Metode pembayaran tidak valid.';
  end if;

  select * into v_pay from public.payments p where p.id = p_payment_id for update;
  if not found then
    raise exception 'Pembayaran tidak ditemukan.';
  end if;
  if v_pay.status <> 'pending' then
    raise exception 'Pembayaran ini sudah diproses.';
  end if;
  select * into v_booking from public.bookings b where b.id = v_pay.booking_id for update;
  if not found then
    raise exception 'Booking tidak ditemukan.';
  end if;
  if v_booking.status in ('cancelled', 'expired', 'rejected') then
    raise exception 'Booking sudah tidak aktif. Pembayaran tidak bisa diverifikasi.';
  end if;

  v_account := public._cash_account(p_accounting_account_id);
  v_deposit := public._account_by_key('customer_deposit');
  v_receivable := public._account_by_key('accounts_receivable');
  v_is_settlement := (v_pay.kind = 'settlement') or (v_booking.status = 'completed');
  v_outstanding := v_booking.total_amount - v_booking.amount_paid;

  if v_is_settlement then
    if v_pay.amount > v_outstanding then
      raise exception 'Nominal pembayaran melebihi sisa tagihan.';
    end if;
  elsif v_booking.amount_paid + v_pay.amount > v_booking.total_amount then
    raise exception 'Nominal pembayaran melebihi total tagihan.';
  end if;

  v_label := case when v_is_settlement then 'Pelunasan' when v_pay.kind = 'dp' then 'DP' else 'Pembayaran' end;

  perform public._post_journal(
    v_date,
    v_label || ' ' || v_booking.service_name || ' - ' || v_booking.customer_name || ' (' || v_booking.code || ')',
    'payment',
    v_pay.id,
    null,
    public._admin_email(),
    jsonb_build_array(
      jsonb_build_object('accountId', v_account.id, 'debit', v_pay.amount, 'credit', 0, 'memo', 'Kas masuk via ' || v_account.name),
      jsonb_build_object(
        'accountId', case when v_is_settlement then v_receivable.id else v_deposit.id end,
        'debit', 0,
        'credit', v_pay.amount,
        'memo', case when v_is_settlement then 'Pelunasan piutang usaha' else 'Uang muka pelanggan' end
      )
    )
  );

  update public.payments set
    status = 'verified',
    method = p_method,
    accounting_account_id = v_account.id,
    verified_at = v_now,
    rejection_reason = null
  where id = v_pay.id;

  v_booking.amount_paid := v_booking.amount_paid + v_pay.amount;

  if v_is_settlement then
    update public.bookings set
      amount_paid = v_booking.amount_paid,
      payment_status = case when v_booking.amount_paid >= v_booking.total_amount then 'paid' else 'dp_paid' end,
      updated_at = v_now
    where id = v_booking.id;
  else
    select exists (
      select 1 from public.payments p where p.booking_id = v_booking.id and p.status = 'pending'
    ) into v_has_pending;
    update public.bookings set
      amount_paid = v_booking.amount_paid,
      status = 'confirmed',
      hold_expires_at = null,
      payment_status = public._derive_payment_status(v_booking.total_amount, v_booking.amount_paid, v_has_pending),
      updated_at = v_now
    where id = v_booking.id;
  end if;
end;
$$;

create or replace function public.admin_reject_payment(p_payment_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pay public.payments;
  v_booking public.bookings;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_now timestamptz := now();
  v_hold int;
begin
  perform public._require_admin();
  if length(v_reason) < 3 then
    raise exception 'Tulis alasan penolakan minimal 3 karakter.';
  end if;

  select * into v_pay from public.payments p where p.id = p_payment_id for update;
  if not found then
    raise exception 'Pembayaran tidak ditemukan.';
  end if;
  if v_pay.status <> 'pending' then
    raise exception 'Pembayaran ini sudah diproses.';
  end if;
  select * into v_booking from public.bookings b where b.id = v_pay.booking_id for update;

  update public.payments set
    status = 'rejected',
    rejection_reason = v_reason,
    verified_at = null
  where id = v_pay.id;

  if v_booking.id is not null and v_booking.status <> 'completed' then
    if v_booking.amount_paid = 0 then
      select hold_minutes into v_hold from public.settings where id = 1;
      update public.bookings set
        status = 'pending_payment',
        payment_status = 'unpaid',
        hold_expires_at = v_now + make_interval(mins => coalesce(v_hold, 60)),
        updated_at = v_now
      where id = v_booking.id;
    else
      update public.bookings set
        payment_status = case when v_booking.amount_paid >= v_booking.total_amount then 'paid' else 'dp_paid' end,
        updated_at = v_now
      where id = v_booking.id;
    end if;
  end if;
end;
$$;

create or replace function public.admin_record_payment(
  p_booking_id uuid,
  p_amount int,
  p_method text,
  p_accounting_account_id uuid,
  p_proof_path text,
  p_proof_note text
)
returns public.payments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking public.bookings;
  v_account public.accounts;
  v_deposit public.accounts;
  v_receivable public.accounts;
  v_now timestamptz := now();
  v_date date := public._wita_today();
  v_amount int := round(coalesce(p_amount, 0));
  v_outstanding int;
  v_completed boolean;
  v_kind text;
  v_payment public.payments;
  v_label text;
begin
  perform public._require_admin();
  if p_method is null or p_method not in ('transfer', 'qris', 'cash') then
    raise exception 'Metode pembayaran tidak valid.';
  end if;

  select * into v_booking from public.bookings b where b.id = p_booking_id for update;
  if not found then
    raise exception 'Booking tidak ditemukan.';
  end if;
  if v_booking.status in ('cancelled', 'expired', 'rejected') then
    raise exception 'Booking sudah tidak aktif.';
  end if;
  if v_amount <= 0 then
    raise exception 'Nominal pembayaran harus lebih dari 0.';
  end if;

  v_account := public._cash_account(p_accounting_account_id);
  v_deposit := public._account_by_key('customer_deposit');
  v_receivable := public._account_by_key('accounts_receivable');
  v_completed := v_booking.status = 'completed';
  v_outstanding := v_booking.total_amount - v_booking.amount_paid;
  if v_amount > v_outstanding then
    raise exception 'Nominal melebihi sisa tagihan (% rupiah).', v_outstanding;
  end if;
  v_kind := case
    when v_completed then 'settlement'
    when v_booking.amount_paid + v_amount >= v_booking.total_amount then 'full'
    else 'dp'
  end;

  insert into public.payments (
    id, booking_id, kind, amount, method, accounting_account_id, proof_path, proof_note,
    status, rejection_reason, verified_at, created_at
  ) values (
    gen_random_uuid(), v_booking.id, v_kind, v_amount, p_method, v_account.id, p_proof_path,
    left(btrim(coalesce(p_proof_note, '')), 400), 'verified', null, v_now, v_now
  ) returning * into v_payment;

  v_label := case when v_completed then 'Pelunasan' when v_kind = 'full' then 'Pembayaran lunas' else 'Pembayaran' end;

  perform public._post_journal(
    v_date,
    v_label || ' ' || v_booking.service_name || ' - ' || v_booking.customer_name || ' (' || v_booking.code || ')',
    'payment',
    v_payment.id,
    null,
    public._admin_email(),
    jsonb_build_array(
      jsonb_build_object('accountId', v_account.id, 'debit', v_amount, 'credit', 0, 'memo', 'Kas masuk via ' || v_account.name),
      jsonb_build_object(
        'accountId', case when v_completed then v_receivable.id else v_deposit.id end,
        'debit', 0,
        'credit', v_amount,
        'memo', case when v_completed then 'Pelunasan piutang usaha' else 'Uang muka pelanggan' end
      )
    )
  );

  if not v_completed then
    update public.payments set
      status = 'rejected',
      rejection_reason = 'Digantikan oleh pembayaran yang dicatat langsung oleh owner.'
    where booking_id = v_booking.id and id <> v_payment.id and status = 'pending';
  end if;

  update public.bookings set
    amount_paid = amount_paid + v_amount,
    status = case when v_completed then status else 'confirmed' end,
    hold_expires_at = case when v_completed then hold_expires_at else null end,
    payment_status = case when amount_paid + v_amount >= total_amount then 'paid' else 'dp_paid' end,
    updated_at = v_now
  where id = v_booking.id;

  return v_payment;
end;
$$;

create or replace function public.admin_complete_booking(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking public.bookings;
  v_deposit public.accounts;
  v_receivable public.accounts;
  v_revenue public.accounts;
  v_now timestamptz := now();
  v_paid_part int;
  v_unpaid_part int;
  v_lines jsonb := '[]'::jsonb;
begin
  perform public._require_admin();
  select * into v_booking from public.bookings b where b.id = p_booking_id for update;
  if not found then
    raise exception 'Booking tidak ditemukan.';
  end if;
  if v_booking.status <> 'confirmed' then
    raise exception 'Hanya booking terkonfirmasi yang bisa diselesaikan.';
  end if;
  if v_booking.amount_paid > v_booking.total_amount then
    raise exception 'Pembayaran melebihi total tagihan. Periksa kembali.';
  end if;

  v_deposit := public._account_by_key('customer_deposit');
  v_receivable := public._account_by_key('accounts_receivable');
  v_revenue := public._account_by_key('service_revenue');
  v_paid_part := least(v_booking.amount_paid, v_booking.total_amount);
  v_unpaid_part := v_booking.total_amount - v_paid_part;

  if v_paid_part > 0 then
    v_lines := v_lines || jsonb_build_object('accountId', v_deposit.id, 'debit', v_paid_part, 'credit', 0, 'memo', 'Uang muka diakui sebagai pendapatan');
  end if;
  if v_unpaid_part > 0 then
    v_lines := v_lines || jsonb_build_object('accountId', v_receivable.id, 'debit', v_unpaid_part, 'credit', 0, 'memo', 'Piutang usaha atas sisa pembayaran');
  end if;
  v_lines := v_lines || jsonb_build_object('accountId', v_revenue.id, 'debit', 0, 'credit', v_booking.total_amount, 'memo', 'Pengakuan pendapatan jasa');

  perform public._post_journal(
    public._wita_today(),
    'Pengakuan pendapatan ' || v_booking.service_name || ' - ' || v_booking.customer_name || ' (' || v_booking.code || ')',
    'revenue',
    v_booking.id,
    null,
    public._admin_email(),
    v_lines
  );

  update public.bookings set
    status = 'completed',
    completed_at = v_now,
    updated_at = v_now,
    payment_status = case when amount_paid >= total_amount then 'paid' when amount_paid > 0 then 'dp_paid' else 'unpaid' end
  where id = v_booking.id;
end;
$$;

create or replace function public.admin_cancel_booking(p_booking_id uuid, p_refund_account_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking public.bookings;
  v_cash public.accounts;
  v_deposit public.accounts;
  v_now timestamptz := now();
begin
  perform public._require_admin();
  select * into v_booking from public.bookings b where b.id = p_booking_id for update;
  if not found then
    raise exception 'Booking tidak ditemukan.';
  end if;
  if v_booking.status = 'completed' then
    raise exception 'Booking selesai tidak bisa dibatalkan. Gunakan jurnal balik untuk koreksi pendapatan.';
  end if;
  if v_booking.status in ('cancelled', 'expired') then
    raise exception 'Booking sudah tidak aktif.';
  end if;

  if v_booking.amount_paid > 0 and p_refund_account_id is not null then
    v_cash := public._cash_account(p_refund_account_id);
    v_deposit := public._account_by_key('customer_deposit');
    perform public._post_journal(
      public._wita_today(),
      'Refund pembatalan ' || v_booking.service_name || ' - ' || v_booking.customer_name || ' (' || v_booking.code || ')',
      'reversal',
      v_booking.id,
      null,
      public._admin_email(),
      jsonb_build_array(
        jsonb_build_object('accountId', v_deposit.id, 'debit', v_booking.amount_paid, 'credit', 0, 'memo', 'Pengembalian uang muka pelanggan'),
        jsonb_build_object('accountId', v_cash.id, 'debit', 0, 'credit', v_booking.amount_paid, 'memo', 'Refund via ' || v_cash.name)
      )
    );
  end if;

  update public.payments set
    status = 'rejected',
    rejection_reason = 'Booking dibatalkan oleh owner.'
  where booking_id = v_booking.id and status = 'pending';

  update public.bookings set
    status = 'cancelled',
    hold_expires_at = null,
    updated_at = v_now
  where id = v_booking.id;
end;
$$;

-- ============================================================================
-- 9. RPC ADMIN: BEBAN, AKUN, JURNAL, TUTUP BUKU
-- ============================================================================

create or replace function public.admin_create_expense(
  p_date date,
  p_description text,
  p_amount int,
  p_expense_account_id uuid,
  p_payment_account_id uuid,
  p_receipt_path text
)
returns public.expenses
language plpgsql
security definer
set search_path = public
as $$
declare
  v_desc text := btrim(coalesce(p_description, ''));
  v_amount int := round(coalesce(p_amount, 0));
  v_expense_acc public.accounts;
  v_cash public.accounts;
  v_expense_id uuid := gen_random_uuid();
  v_journal public.journals;
  v_expense public.expenses;
begin
  perform public._require_admin();
  if length(v_desc) < 1 then
    raise exception 'Deskripsi beban wajib diisi.';
  end if;
  if p_date is null then
    raise exception 'Tanggal beban tidak valid.';
  end if;
  if v_amount <= 0 then
    raise exception 'Nominal beban harus lebih dari 0.';
  end if;
  select * into v_expense_acc from public.accounts a where a.id = p_expense_account_id;
  if not found or v_expense_acc.type <> 'expense' or not v_expense_acc.is_active then
    raise exception 'Pilih akun beban yang aktif.';
  end if;
  v_cash := public._cash_account(p_payment_account_id);

  v_journal := public._post_journal(
    p_date,
    'Beban: ' || v_desc,
    'expense',
    v_expense_id,
    null,
    public._admin_email(),
    jsonb_build_array(
      jsonb_build_object('accountId', v_expense_acc.id, 'debit', v_amount, 'credit', 0, 'memo', v_desc),
      jsonb_build_object('accountId', v_cash.id, 'debit', 0, 'credit', v_amount, 'memo', 'Dibayar via ' || v_cash.name)
    )
  );

  insert into public.expenses (
    id, date, description, amount, expense_account_id, payment_account_id, receipt_path, journal_id, status, created_at
  ) values (
    v_expense_id, p_date, v_desc, v_amount, v_expense_acc.id, v_cash.id, p_receipt_path, v_journal.id, 'posted', now()
  ) returning * into v_expense;

  return v_expense;
end;
$$;

create or replace function public.admin_void_expense(p_expense_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_expense public.expenses;
  v_journal public.journals;
  v_lines jsonb;
begin
  perform public._require_admin();
  select * into v_expense from public.expenses e where e.id = p_expense_id for update;
  if not found then
    raise exception 'Beban tidak ditemukan.';
  end if;
  if v_expense.status = 'void' then
    raise exception 'Beban ini sudah dibatalkan.';
  end if;
  select * into v_journal from public.journals j where j.id = v_expense.journal_id;
  if not found then
    raise exception 'Jurnal beban tidak ditemukan.';
  end if;
  if exists (select 1 from public.journals j where j.reversal_of = v_journal.id) then
    raise exception 'Jurnal beban ini sudah pernah dibalik.';
  end if;

  select jsonb_agg(jsonb_build_object(
    'accountId', jl.account_id,
    'debit', jl.credit,
    'credit', jl.debit,
    'memo', jl.memo
  )) into v_lines
  from public.journal_lines jl where jl.journal_id = v_journal.id;

  perform public._post_journal(
    public._wita_today(),
    'Pembatalan beban: ' || v_expense.description,
    'reversal',
    v_expense.id,
    v_journal.id,
    public._admin_email(),
    coalesce(v_lines, '[]'::jsonb)
  );

  update public.expenses set status = 'void' where id = v_expense.id;
end;
$$;

create or replace function public.admin_save_account(
  p_id uuid,
  p_code text,
  p_name text,
  p_type text,
  p_normal_balance text,
  p_is_cash boolean,
  p_is_active boolean
)
returns public.accounts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := btrim(coalesce(p_code, ''));
  v_name text := btrim(coalesce(p_name, ''));
  v_existing public.accounts;
  v_account public.accounts;
begin
  perform public._require_admin();
  if v_code !~ '^[0-9]{3,6}$' then
    raise exception 'Kode akun harus 3 sampai 6 digit angka.';
  end if;
  if length(v_name) < 1 then
    raise exception 'Nama akun wajib diisi.';
  end if;
  if p_type not in ('asset', 'liability', 'equity', 'revenue', 'expense') then
    raise exception 'Tipe akun tidak valid.';
  end if;
  if p_normal_balance not in ('debit', 'credit') then
    raise exception 'Saldo normal tidak valid.';
  end if;
  if coalesce(p_is_cash, false) and p_type <> 'asset' then
    raise exception 'Hanya akun aset yang bisa ditandai sebagai kas/bank.';
  end if;
  if exists (select 1 from public.accounts a where a.code = v_code and a.id is distinct from p_id) then
    raise exception 'Kode akun sudah dipakai.';
  end if;

  if p_id is not null then
    select * into v_existing from public.accounts a where a.id = p_id for update;
    if not found then
      raise exception 'Akun tidak ditemukan.';
    end if;
    if v_existing.system_key is not null and (v_existing.type <> p_type or v_existing.normal_balance <> p_normal_balance) then
      raise exception 'Tipe dan saldo normal akun sistem tidak bisa diubah.';
    end if;
    if v_existing.is_cash and (not coalesce(p_is_cash, false) or not coalesce(p_is_active, true)) then
      raise exception 'Akun kas/bank sistem tidak bisa dinonaktifkan atau dilepas dari kas.';
    end if;
    update public.accounts set
      code = v_code,
      name = v_name,
      type = p_type,
      normal_balance = p_normal_balance,
      is_cash = coalesce(p_is_cash, false),
      is_active = coalesce(p_is_active, v_existing.is_active)
    where id = p_id
    returning * into v_account;
    return v_account;
  end if;

  insert into public.accounts (id, code, name, type, normal_balance, is_cash, system_key, is_active)
  values (gen_random_uuid(), v_code, v_name, p_type, p_normal_balance, coalesce(p_is_cash, false), null, coalesce(p_is_active, true))
  returning * into v_account;
  return v_account;
end;
$$;

create or replace function public.admin_toggle_account(p_id uuid, p_is_active boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_account public.accounts;
begin
  perform public._require_admin();
  select * into v_account from public.accounts a where a.id = p_id for update;
  if not found then
    raise exception 'Akun tidak ditemukan.';
  end if;
  if v_account.system_key is not null and not coalesce(p_is_active, false) then
    raise exception 'Akun sistem tidak bisa dinonaktifkan.';
  end if;
  if v_account.is_cash and not coalesce(p_is_active, false) then
    raise exception 'Akun kas/bank tidak bisa dinonaktifkan.';
  end if;
  update public.accounts set is_active = coalesce(p_is_active, false) where id = p_id;
end;
$$;

create or replace function public.admin_create_journal(p_date date, p_memo text, p_lines jsonb)
returns public.journals
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public._require_admin();
  return public._post_journal(p_date, p_memo, 'manual', null, null, public._admin_email(), p_lines);
end;
$$;

create or replace function public.admin_reverse_journal(p_journal_id uuid)
returns public.journals
language plpgsql
security definer
set search_path = public
as $$
declare
  v_original public.journals;
  v_lines jsonb;
begin
  perform public._require_admin();
  select * into v_original from public.journals j where j.id = p_journal_id for update;
  if not found then
    raise exception 'Jurnal tidak ditemukan.';
  end if;
  if v_original.source = 'reversal' then
    raise exception 'Jurnal balik tidak bisa dibalik lagi.';
  end if;
  if exists (select 1 from public.journals j where j.reversal_of = v_original.id) then
    raise exception 'Jurnal ini sudah memiliki jurnal balik.';
  end if;

  select jsonb_agg(jsonb_build_object(
    'accountId', jl.account_id,
    'debit', jl.credit,
    'credit', jl.debit,
    'memo', jl.memo
  )) into v_lines
  from public.journal_lines jl where jl.journal_id = v_original.id;
  if v_lines is null or jsonb_array_length(v_lines) = 0 then
    raise exception 'Jurnal asli tidak memiliki baris.';
  end if;

  return public._post_journal(
    public._wita_today(),
    'Pembalikan ' || v_original.number || ': ' || v_original.memo,
    'reversal',
    v_original.source_id,
    v_original.id,
    public._admin_email(),
    v_lines
  );
end;
$$;

create or replace function public.admin_close_period(p_period text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public._require_admin();
  if p_period is null or p_period !~ '^\d{4}-\d{2}$' then
    raise exception 'Format periode harus YYYY-MM.';
  end if;
  if exists (select 1 from public.closed_periods cp where cp.period = p_period) then
    raise exception 'Periode ini sudah ditutup.';
  end if;
  if p_period >= to_char(public._wita_today(), 'YYYY-MM') then
    raise exception 'Hanya bulan yang sudah lewat yang bisa ditutup.';
  end if;
  insert into public.closed_periods (period, closed_at, closed_by)
  values (p_period, now(), public._admin_email());
end;
$$;

-- ============================================================================
-- 10. GRANT EXECUTE
-- ============================================================================

revoke all on function public._post_journal(date, text, text, uuid, uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public._account_by_key(text) from public, anon, authenticated;
revoke all on function public._cash_account(uuid) from public, anon, authenticated;
revoke all on function public._require_admin() from public, anon, authenticated;
revoke all on function public._assert_period_open(date) from public, anon, authenticated;

grant execute on function public.is_admin() to authenticated;
grant execute on function public.get_quote_service(text) to anon, authenticated;

revoke all on function public.secure_create_booking(uuid, text, timestamptz, int, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.secure_create_booking(uuid, text, timestamptz, int, text, text, text, text, jsonb) to service_role;

revoke all on function public.admin_save_settings(jsonb, jsonb) from public, anon;
grant execute on function public.admin_save_settings(jsonb, jsonb) to authenticated;

revoke all on function public.admin_verify_payment(uuid, uuid, text) from public, anon;
grant execute on function public.admin_verify_payment(uuid, uuid, text) to authenticated;

revoke all on function public.admin_reject_payment(uuid, text) from public, anon;
grant execute on function public.admin_reject_payment(uuid, text) to authenticated;

revoke all on function public.admin_record_payment(uuid, int, text, uuid, text, text) from public, anon;
grant execute on function public.admin_record_payment(uuid, int, text, uuid, text, text) to authenticated;

revoke all on function public.admin_complete_booking(uuid) from public, anon;
grant execute on function public.admin_complete_booking(uuid) to authenticated;

revoke all on function public.admin_cancel_booking(uuid, uuid) from public, anon;
grant execute on function public.admin_cancel_booking(uuid, uuid) to authenticated;

revoke all on function public.admin_create_expense(date, text, int, uuid, uuid, text) from public, anon;
grant execute on function public.admin_create_expense(date, text, int, uuid, uuid, text) to authenticated;

revoke all on function public.admin_void_expense(uuid) from public, anon;
grant execute on function public.admin_void_expense(uuid) to authenticated;

revoke all on function public.admin_save_account(uuid, text, text, text, text, boolean, boolean) from public, anon;
grant execute on function public.admin_save_account(uuid, text, text, text, text, boolean, boolean) to authenticated;

revoke all on function public.admin_toggle_account(uuid, boolean) from public, anon;
grant execute on function public.admin_toggle_account(uuid, boolean) to authenticated;

revoke all on function public.admin_create_journal(date, text, jsonb) from public, anon;
grant execute on function public.admin_create_journal(date, text, jsonb) to authenticated;

revoke all on function public.admin_reverse_journal(uuid) from public, anon;
grant execute on function public.admin_reverse_journal(uuid) to authenticated;

revoke all on function public.admin_close_period(text) from public, anon;
grant execute on function public.admin_close_period(text) to authenticated;

-- ============================================================================
-- 11. SEED DATA AWAL (pengaturan, COA, jam buka, layanan, galeri)
-- ============================================================================

insert into public.settings (id, brand_name, tagline, whatsapp, email, address, city, instagram, tiktok,
  hero_image, about_image, about_text, qris_image_url, dp_enabled, dp_percent, hold_minutes,
  reminder_minutes, google_calendar_id)
values (
  1, 'Aliyya MakeUp', 'Riasan yang bikin kamu percaya diri di setiap momen.', '6281234567890',
  'hello@aliyyamakeup.id', 'Banjarmasin, Kalimantan Selatan', 'Banjarmasin', 'aliyyamakeup', '',
  '/images/stock/hero-960.webp', '/images/stock/about-960.webp',
  'Aliyya MakeUp percaya bahwa riasan yang tepat bukan sekadar tampil cantik, tetapi membuat kamu merasa nyaman dan percaya diri. Setiap look dibicarakan dulu lewat WhatsApp, lalu dijadwalkan dengan rapi lewat sistem booking online.',
  '/images/demo/qris-sample.webp', true, 30, 60, array[1440, 120], ''
)
on conflict (id) do nothing;

insert into public.weekly_hours (weekday, is_open, open_time, close_time)
values
  (0, true, '08:00', '18:00'), (1, true, '08:00', '18:00'), (2, true, '08:00', '18:00'),
  (3, true, '08:00', '18:00'), (4, true, '08:00', '18:00'), (5, true, '08:00', '18:00'), (6, true, '08:00', '18:00')
on conflict (weekday) do nothing;

insert into public.accounts (id, code, name, type, normal_balance, is_cash, system_key, is_active) values
  ('20000000-0000-4000-8000-000000000001', '1000', 'Kas', 'asset', 'debit', true, 'cash', true),
  ('20000000-0000-4000-8000-000000000002', '1010', 'Bank', 'asset', 'debit', true, 'bank', true),
  ('20000000-0000-4000-8000-000000000003', '1020', 'QRIS', 'asset', 'debit', true, 'qris', true),
  ('20000000-0000-4000-8000-000000000004', '1100', 'Piutang Usaha', 'asset', 'debit', false, 'accounts_receivable', true),
  ('20000000-0000-4000-8000-000000000005', '1200', 'Perlengkapan Makeup', 'asset', 'debit', false, null, true),
  ('20000000-0000-4000-8000-000000000006', '1300', 'Peralatan', 'asset', 'debit', false, null, true),
  ('20000000-0000-4000-8000-000000000007', '1310', 'Akumulasi Penyusutan Peralatan', 'asset', 'credit', false, null, true),
  ('20000000-0000-4000-8000-000000000008', '2000', 'Uang Muka Pelanggan', 'liability', 'credit', false, 'customer_deposit', true),
  ('20000000-0000-4000-8000-000000000009', '2100', 'Utang Usaha', 'liability', 'credit', false, null, true),
  ('20000000-0000-4000-8000-000000000010', '3000', 'Modal Pemilik', 'equity', 'credit', false, 'owner_equity', true),
  ('20000000-0000-4000-8000-000000000011', '3100', 'Prive Pemilik', 'equity', 'debit', false, 'owner_drawings', true),
  ('20000000-0000-4000-8000-000000000012', '3200', 'Laba Ditahan', 'equity', 'credit', false, 'retained_earnings', true),
  ('20000000-0000-4000-8000-000000000013', '4000', 'Pendapatan Jasa Makeup', 'revenue', 'credit', false, 'service_revenue', true),
  ('20000000-0000-4000-8000-000000000014', '4100', 'Pendapatan Lain-lain', 'revenue', 'credit', false, null, true),
  ('20000000-0000-4000-8000-000000000015', '5000', 'Beban Perlengkapan Makeup', 'expense', 'debit', false, null, true),
  ('20000000-0000-4000-8000-000000000016', '5100', 'Beban Transportasi', 'expense', 'debit', false, null, true),
  ('20000000-0000-4000-8000-000000000017', '5200', 'Beban Asisten', 'expense', 'debit', false, null, true),
  ('20000000-0000-4000-8000-000000000018', '5300', 'Beban Iklan & Promosi', 'expense', 'debit', false, null, true),
  ('20000000-0000-4000-8000-000000000019', '5400', 'Beban Operasional', 'expense', 'debit', false, null, true),
  ('20000000-0000-4000-8000-000000000020', '5500', 'Beban Penyusutan', 'expense', 'debit', false, null, true)
on conflict (id) do nothing;

insert into public.bank_accounts (id, bank_name, account_number, account_holder, accounting_account_id, is_active, sort_order)
values (
  '90000000-0000-4000-8000-000000000101', 'BCA', '1234567890', 'Aliyya MakeUp',
  '20000000-0000-4000-8000-000000000002', true, 1
)
on conflict (id) do nothing;

insert into public.services (id, name, slug, category, description, features, mode, price, min_hours,
  duration_minutes, buffer_minutes, cover_url, is_public, quote_token, is_active, sort_order) values
  ('10000000-0000-4000-8000-000000000001', 'Makeup Wisuda', 'makeup-wisuda', 'Wisuda',
   'Tampil anggun di hari kelulusan dengan riasan yang difoto cantik dan tetap segar seharian.',
   array['Konsultasi look via WhatsApp', 'Riasan tahan lama', 'Bulu mata sesuai request', 'Sesi foto sebelum acara'],
   'session', 350000, 1, 120, 30, '/images/stock/wisuda-1-960.webp', true, null, true, 1),
  ('10000000-0000-4000-8000-000000000002', 'Makeup Pernikahan', 'makeup-pernikahan', 'Pernikahan',
   'Paket riasan pengantin untuk akad dan resepsi. Detail look dibicarakan langsung via WhatsApp.',
   array['Konsultasi look & trial via WhatsApp', 'Riasan pengantin tahan lama', 'Touch-up selama sesi', 'Termasuk jasa asisten (sesuai paket)'],
   'session', 1500000, 1, 240, 60, '/images/stock/pernikahan-1-960.webp', true, null, true, 2),
  ('10000000-0000-4000-8000-000000000003', 'Makeup Engagement', 'makeup-engagement', 'Engagement',
   'Riasan lembut untuk momen lamaran dan pertunangan yang ingin dikenang.',
   array['Look soft glam atau natural', 'Konsultasi outfit & aksesori', 'Riasan tahan lama', 'Sesi foto singkat'],
   'session', 650000, 1, 120, 30, '/images/stock/engagement-1-960.webp', true, null, true, 3),
  ('10000000-0000-4000-8000-000000000004', 'Makeup Pesta & Kondangan', 'makeup-pesta', 'Pesta',
   'Riasan glam untuk undangan, pesta, atau acara keluarga. Bisa request look tertentu.',
   array['Look glam atau natural', 'Riasan mata detail', 'Bulu mata sesuai request', 'Konsultasi via WhatsApp'],
   'session', 400000, 1, 90, 30, '/images/stock/pesta-1-960.webp', true, null, true, 4),
  ('10000000-0000-4000-8000-000000000005', 'Makeup Photoshoot', 'makeup-photoshoot', 'Photoshoot',
   'Riasan untuk sesi foto, prewedding, atau konten yang membutuhkan tampilan lebih tegas di kamera.',
   array['Riasan camera-ready', 'Konsultasi konsep foto', 'Look sesuai referensi', 'Bisa tambah jam sesuai kebutuhan'],
   'session', 750000, 1, 120, 30, '/images/stock/photoshoot-1-960.webp', true, null, true, 5),
  ('10000000-0000-4000-8000-000000000006', 'Makeup Harian per Jam', 'makeup-harian-per-jam', 'Harian',
   'Butuh riasan natural untuk acara kantor, family gathering, atau keperluan cepat? Booking per jam sesuai kebutuhan.',
   array['Harga per jam', 'Minimal 1 jam', 'Look natural dan segar', 'Bisa tambah jam hingga 8 jam'],
   'hourly', 150000, 1, 60, 30, '/images/stock/engagement-2-960.webp', true, null, true, 6),
  ('10000000-0000-4000-8000-000000000007', 'Paket Custom (Contoh Penawaran)', 'paket-custom-demo', 'Custom',
   'Contoh layanan custom hasil negosiasi WhatsApp. Layanan ini tidak tampil di katalog publik dan hanya bisa dibuka lewat link penawaran.',
   array['Harga sesuai kesepakatan WA', 'Tidak tampil di katalog publik', 'Link penawaran khusus klien'],
   'session', 500000, 1, 120, 30, '/images/stock/pernikahan-3-960.webp', false, 'demo-custom', true, 7)
on conflict (id) do nothing;

insert into public.gallery_categories (id, name, slug, description, sort_order) values
  ('30000000-0000-4000-8000-000000000001', 'Wisuda', 'wisuda', 'Riasan wisuda natural hingga bold untuk hari kelulusan.', 1),
  ('30000000-0000-4000-8000-000000000002', 'Pernikahan', 'pernikahan', 'Riasan pengantin akad dan resepsi dengan detail lembut.', 2),
  ('30000000-0000-4000-8000-000000000003', 'Engagement', 'engagement', 'Look manis untuk lamaran dan pertunangan.', 3),
  ('30000000-0000-4000-8000-000000000004', 'Pesta & Kondangan', 'pesta', 'Riasan glam untuk pesta, undangan, dan acara keluarga.', 4),
  ('30000000-0000-4000-8000-000000000005', 'Photoshoot', 'photoshoot', 'Riasan camera-ready untuk sesi foto dan prewedding.', 5),
  ('30000000-0000-4000-8000-000000000006', 'Di Balik Layar', 'di-balik-layar', 'Proses, alat, dan persiapan sebelum klien duduk di kursi makeup.', 6)
on conflict (id) do nothing;

insert into public.gallery_items (id, category_id, image_url, thumb_url, alt_text, caption, sort_order, is_published) values
  ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '/images/stock/wisuda-1-960.webp', '/images/stock/wisuda-1-480.webp', 'Wisudawan dengan riasan soft glam', 'Wisuda · soft glam', 1, true),
  ('40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', '/images/stock/wisuda-2-960.webp', '/images/stock/wisuda-2-480.webp', 'Wisudawan dengan riasan natural', 'Wisuda · natural fresh', 2, true),
  ('40000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', '/images/stock/wisuda-3-960.webp', '/images/stock/wisuda-3-480.webp', 'Wisudawan dengan riasan bold', 'Wisuda · bold & percaya diri', 3, true),
  ('40000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000002', '/images/stock/pernikahan-1-960.webp', '/images/stock/pernikahan-1-480.webp', 'Pengantin wanita dengan riasan klasik', 'Pengantin · klasik elegan', 4, true),
  ('40000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000002', '/images/stock/pernikahan-2-960.webp', '/images/stock/pernikahan-2-480.webp', 'Pengantin wanita dengan riasan glam', 'Pengantin · glam', 5, true),
  ('40000000-0000-4000-8000-000000000006', '30000000-0000-4000-8000-000000000002', '/images/stock/pernikahan-3-960.webp', '/images/stock/pernikahan-3-480.webp', 'Pengantin wanita tersenyum', 'Pengantin · soft look', 6, true),
  ('40000000-0000-4000-8000-000000000007', '30000000-0000-4000-8000-000000000002', '/images/stock/pernikahan-4-960.webp', '/images/stock/pernikahan-4-480.webp', 'Proses merias pengantin', 'Persiapan pengantin', 7, true),
  ('40000000-0000-4000-8000-000000000008', '30000000-0000-4000-8000-000000000002', '/images/stock/pernikahan-5-960.webp', '/images/stock/pernikahan-5-480.webp', 'Makeup artist merias pengantin', 'Di balik layar akad', 8, true),
  ('40000000-0000-4000-8000-000000000009', '30000000-0000-4000-8000-000000000003', '/images/stock/engagement-1-960.webp', '/images/stock/engagement-1-480.webp', 'Wanita dengan cincin pertunangan', 'Engagement · natural', 9, true),
  ('40000000-0000-4000-8000-000000000010', '30000000-0000-4000-8000-000000000003', '/images/stock/engagement-2-960.webp', '/images/stock/engagement-2-480.webp', 'Riasan pink lembut', 'Engagement · soft pink', 10, true),
  ('40000000-0000-4000-8000-000000000011', '30000000-0000-4000-8000-000000000003', '/images/stock/engagement-3-960.webp', '/images/stock/engagement-3-480.webp', 'Detail riasan dan cincin', 'Detail riasan & cincin', 11, true),
  ('40000000-0000-4000-8000-000000000012', '30000000-0000-4000-8000-000000000004', '/images/stock/pesta-1-960.webp', '/images/stock/pesta-1-480.webp', 'Riasan bold untuk pesta', 'Pesta · bold look', 12, true),
  ('40000000-0000-4000-8000-000000000013', '30000000-0000-4000-8000-000000000004', '/images/stock/pesta-2-960.webp', '/images/stock/pesta-2-480.webp', 'Riasan glam bernuansa merah', 'Pesta · glam merah', 13, true),
  ('40000000-0000-4000-8000-000000000014', '30000000-0000-4000-8000-000000000004', '/images/stock/pesta-3-960.webp', '/images/stock/pesta-3-480.webp', 'Riasan sweet glam', 'Pesta · sweet glam', 14, true),
  ('40000000-0000-4000-8000-000000000015', '30000000-0000-4000-8000-000000000004', '/images/stock/pesta-4-960.webp', '/images/stock/pesta-4-480.webp', 'Riasan colorful untuk pesta', 'Pesta · colorful', 15, true),
  ('40000000-0000-4000-8000-000000000016', '30000000-0000-4000-8000-000000000005', '/images/stock/photoshoot-1-960.webp', '/images/stock/photoshoot-1-480.webp', 'Riasan editorial untuk photoshoot', 'Photoshoot · editorial', 16, true),
  ('40000000-0000-4000-8000-000000000017', '30000000-0000-4000-8000-000000000005', '/images/stock/photoshoot-2-960.webp', '/images/stock/photoshoot-2-480.webp', 'Proses riasan photoshoot', 'Persiapan photoshoot', 17, true),
  ('40000000-0000-4000-8000-000000000018', '30000000-0000-4000-8000-000000000005', '/images/stock/photoshoot-3-960.webp', '/images/stock/photoshoot-3-480.webp', 'Close up riasan mata', 'Detail eye makeup', 18, true),
  ('40000000-0000-4000-8000-000000000019', '30000000-0000-4000-8000-000000000005', '/images/stock/photoshoot-4-960.webp', '/images/stock/photoshoot-4-480.webp', 'Sesi makeup di studio', 'Sesi studio', 19, true),
  ('40000000-0000-4000-8000-000000000020', '30000000-0000-4000-8000-000000000006', '/images/stock/about-960.webp', '/images/stock/about-480.webp', 'Makeup artist menyiapkan alat', 'Menyiapkan palet & kuas', 20, true),
  ('40000000-0000-4000-8000-000000000021', '30000000-0000-4000-8000-000000000006', '/images/stock/produk-1-960.webp', '/images/stock/produk-1-480.webp', 'Deretan kuas makeup', 'Kuas makeup profesional', 21, true),
  ('40000000-0000-4000-8000-000000000022', '30000000-0000-4000-8000-000000000006', '/images/stock/produk-2-960.webp', '/images/stock/produk-2-480.webp', 'Palet eyeshadow dan bedak', 'Palet warna favorit', 22, true),
  ('40000000-0000-4000-8000-000000000023', '30000000-0000-4000-8000-000000000006', '/images/stock/produk-3-960.webp', '/images/stock/produk-3-480.webp', 'Kuas makeup dan bedak', 'Persiapan sebelum klien datang', 23, true),
  ('40000000-0000-4000-8000-000000000024', '30000000-0000-4000-8000-000000000006', '/images/stock/produk-4-960.webp', '/images/stock/produk-4-480.webp', 'Flat lay kuas makeup', 'Alat tempur hari ini', 24, true)
on conflict (id) do nothing;

-- ============================================================================
-- 12. LANGKAH MANUAL SETELAH SQL INI
-- ============================================================================
-- 1) Buat user admin di Supabase Authentication > Users (email + password).
-- 2) Daftarkan email yang sama sebagai admin:
--      insert into public.admin_users (email) values ('email-owner@contoh.com');
-- 3) Deploy Edge Functions lalu set secrets (lihat docs/SETUP.md).
