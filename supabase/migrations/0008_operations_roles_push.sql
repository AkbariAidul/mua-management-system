-- RiasFlow: detail operasional booking, catatan pelanggan, Web Push, dan peran staf.
-- Aman dijalankan ulang (idempotent) di Supabase SQL Editor.

-- 1. Peran admin: owner dan staff. Admin lama otomatis menjadi owner.
alter table public.admin_users add column if not exists role text;
update public.admin_users set role = 'owner' where role is null or role not in ('owner', 'staff');
alter table public.admin_users alter column role set default 'staff';
alter table public.admin_users alter column role set not null;
do $$ begin
  alter table public.admin_users add constraint admin_users_role_check check (role in ('owner', 'staff'));
exception when duplicate_object then null;
end $$;

-- 2. Helper peran owner.
create or replace function public.is_owner()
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
      and au.role = 'owner'
  );
$$;

create or replace function public.admin_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select au.role
  from public.admin_users au
  where lower(au.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  limit 1;
$$;

create or replace function public._require_owner()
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
  if not public.is_owner() then
    raise exception 'Akses ditolak. Aksi ini hanya untuk owner.' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.is_owner() from public, anon;
grant execute on function public.is_owner() to authenticated;
revoke all on function public.admin_role() from public, anon;
grant execute on function public.admin_role() to authenticated;
revoke all on function public._require_owner() from public, anon, authenticated;

-- Jam operasional hanya bisa diubah owner.
drop policy if exists "weekly_hours_admin_write" on public.weekly_hours;
create policy "weekly_hours_admin_write" on public.weekly_hours
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- 3. Detail operasional booking.
alter table public.bookings add column if not exists location_type text not null default 'studio';
alter table public.bookings add column if not exists event_address text not null default '';
alter table public.bookings add column if not exists event_maps_url text not null default '';
alter table public.bookings add column if not exists people_count int;
do $$ begin
  alter table public.bookings add constraint bookings_location_type_check check (location_type in ('studio', 'onsite'));
exception when duplicate_object then null;
end $$;
do $$ begin
  alter table public.bookings add constraint bookings_people_count_check check (people_count is null or (people_count >= 1 and people_count <= 100));
exception when duplicate_object then null;
end $$;

-- 4. Catatan pelanggan (preferensi/alergi). Kunci stabil: nomor WhatsApp ternormalisasi.
create table if not exists public.customer_notes (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique,
  notes text not null default '',
  updated_at timestamptz not null default now(),
  updated_by text not null default ''
);
alter table public.customer_notes enable row level security;
drop policy if exists "customer_notes_admin_all" on public.customer_notes;
create policy "customer_notes_admin_all" on public.customer_notes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.customer_notes from public, anon;
grant select, insert, update, delete on public.customer_notes to authenticated, service_role;

-- 5. Langganan Web Push perangkat owner.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_email text not null default '',
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
drop policy if exists "push_subscriptions_owner_all" on public.push_subscriptions;
create policy "push_subscriptions_owner_all" on public.push_subscriptions
  for all to authenticated using (public.is_owner()) with check (public.is_owner());
revoke all on public.push_subscriptions from public, anon;
grant select, insert, update, delete on public.push_subscriptions to authenticated, service_role;

-- 6. Fungsi owner-only.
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
  perform public._require_owner();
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
  perform public._require_owner();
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
  perform public._require_owner();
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
  perform public._require_owner();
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
  perform public._require_owner();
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
  perform public._require_owner();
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
  perform public._require_owner();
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
  perform public._require_owner();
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
revoke all on function public.admin_save_settings(jsonb, jsonb) from public, anon;
grant execute on function public.admin_save_settings(jsonb, jsonb) to authenticated;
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
