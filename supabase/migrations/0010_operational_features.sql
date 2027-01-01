-- RiasFlow: booking manual, pengajuan klien, briefing, biaya tambahan, dan voucher.
-- Aman dijalankan ulang (idempotent) di Supabase SQL Editor.
-- Memerlukan migrasi 0008 dan 0009.

-- 1. Kolom tambahan booking.
alter table public.bookings add column if not exists transport_fee int not null default 0;
alter table public.bookings add column if not exists addon_fee int not null default 0;
alter table public.bookings add column if not exists addon_note text not null default '';
alter table public.bookings add column if not exists manual_discount int not null default 0;
alter table public.bookings add column if not exists discount_amount int not null default 0;
alter table public.bookings add column if not exists voucher_code text not null default '';
alter table public.bookings add column if not exists is_manual boolean not null default false;
do $$ begin
  alter table public.bookings add constraint bookings_fee_nonnegative_check check (
    transport_fee >= 0 and addon_fee >= 0 and manual_discount >= 0 and discount_amount >= 0
  );
exception when duplicate_object then null;
end $$;

-- 2. Pengajuan ubah jadwal atau batal dari klien.
create table if not exists public.booking_requests (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  type text not null check (type in ('reschedule', 'cancel')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_start_at timestamptz,
  reason text not null default '',
  admin_note text not null default '',
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists booking_requests_booking_id_idx on public.booking_requests (booking_id, created_at desc);
alter table public.booking_requests enable row level security;
drop policy if exists "booking_requests_admin_all" on public.booking_requests;
create policy "booking_requests_admin_all" on public.booking_requests
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.booking_requests from public, anon;
grant select, insert, update, delete on public.booking_requests to authenticated, service_role;

-- 3. Briefing klien dan foto referensi (path tersimpan di bucket proofs).
create table if not exists public.booking_briefings (
  booking_id uuid primary key references public.bookings(id) on delete cascade,
  theme text not null default '',
  skin_condition text not null default '',
  allergies text not null default '',
  outfit text not null default '',
  preferred_look text not null default '',
  notes text not null default '',
  reference_paths text[] not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.booking_briefings enable row level security;
drop policy if exists "booking_briefings_admin_all" on public.booking_briefings;
create policy "booking_briefings_admin_all" on public.booking_briefings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.booking_briefings from public, anon;
grant select, insert, update, delete on public.booking_briefings to authenticated, service_role;

-- 4. Voucher diskon.
create table if not exists public.vouchers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  discount_type text not null check (discount_type in ('percent', 'fixed')),
  value int not null check (value > 0),
  min_amount int not null default 0 check (min_amount >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
do $$ begin
  alter table public.vouchers add constraint vouchers_percent_max_check check (discount_type <> 'percent' or value <= 100);
exception when duplicate_object then null;
end $$;
alter table public.vouchers enable row level security;
drop policy if exists "vouchers_admin_all" on public.vouchers;
create policy "vouchers_admin_all" on public.vouchers
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.vouchers from public, anon;
grant select, insert, update, delete on public.vouchers to authenticated, service_role;

-- 5. Simpan booking manual atau ubah booking yang sudah ada.
create or replace function public.admin_save_booking(
  p_booking_id uuid,
  p_service_id uuid,
  p_start_at timestamptz,
  p_hours int,
  p_customer_name text,
  p_customer_phone text,
  p_notes text,
  p_location_type text,
  p_event_address text,
  p_event_maps_url text,
  p_people_count int,
  p_payment_option text,
  p_transport_fee int,
  p_addon_fee int,
  p_addon_note text,
  p_manual_discount int,
  p_voucher_code text
)
returns public.bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_service public.services;
  v_settings public.settings;
  v_existing public.bookings;
  v_booking public.bookings;
  v_voucher public.vouchers;
  v_name text := btrim(coalesce(p_customer_name, ''));
  v_phone text := btrim(coalesce(p_customer_phone, ''));
  v_notes text := left(btrim(coalesce(p_notes, '')), 500);
  v_location text := case when p_location_type = 'onsite' then 'onsite' else 'studio' end;
  v_address text := btrim(coalesce(p_event_address, ''));
  v_maps text := btrim(coalesce(p_event_maps_url, ''));
  v_people int := coalesce(p_people_count, 0);
  v_hours int;
  v_duration int;
  v_base int;
  v_transport int := round(coalesce(p_transport_fee, 0));
  v_addon int := round(coalesce(p_addon_fee, 0));
  v_manual_discount int := round(coalesce(p_manual_discount, 0));
  v_discount int := 0;
  v_voucher_code text := upper(btrim(coalesce(p_voucher_code, '')));
  v_total int;
  v_option text;
  v_pct int := 0;
  v_due int;
  v_code text;
  v_attempt int := 0;
  v_payment_status text;
begin
  perform public._require_admin();

  if length(v_name) < 2 then
    raise exception 'Nama minimal 2 karakter.';
  end if;
  if regexp_replace(v_phone, '[\s-]', '', 'g') !~ '^(\+?62|0)8[1-9][0-9]{6,11}$' then
    raise exception 'Nomor WhatsApp tidak valid. Contoh: 081234567890.';
  end if;
  if p_start_at is null then
    raise exception 'Jadwal tidak valid.';
  end if;
  if length(v_address) > 300 then
    raise exception 'Alamat lokasi maksimal 300 karakter.';
  end if;
  if v_location = 'onsite' and length(v_address) < 5 then
    raise exception 'Alamat lokasi onsite wajib diisi minimal 5 karakter.';
  end if;
  if length(v_maps) > 500 then
    raise exception 'Link Google Maps maksimal 500 karakter.';
  end if;
  if v_maps <> '' and v_maps !~* '^https?://' then
    raise exception 'Link Google Maps harus berupa URL http atau https yang valid.';
  end if;
  if v_people < 1 or v_people > 100 then
    raise exception 'Jumlah orang harus bilangan bulat 1 sampai 100.';
  end if;
  if v_transport < 0 or v_addon < 0 or v_manual_discount < 0 then
    raise exception 'Biaya dan diskon harus bilangan bulat rupiah 0 atau lebih.';
  end if;
  if v_transport > 1000000000 or v_addon > 1000000000 or v_manual_discount > 1000000000 then
    raise exception 'Nominal biaya atau diskon terlalu besar.';
  end if;

  select * into v_service from public.services s where s.id = p_service_id and s.is_active;
  if not found then
    raise exception 'Layanan tidak ditemukan atau sudah tidak aktif.';
  end if;
  if v_service.mode = 'hourly' then
    v_hours := coalesce(p_hours, v_service.min_hours);
    if v_hours < v_service.min_hours or v_hours > 8 then
      raise exception 'Durasi per jam tidak valid.';
    end if;
    v_duration := v_hours * 60;
    v_base := v_service.price * v_hours * v_people;
  else
    v_hours := null;
    v_duration := v_service.duration_minutes;
    v_base := v_service.price * v_people;
  end if;

  if v_voucher_code <> '' then
    select * into v_voucher from public.vouchers v where upper(v.code) = v_voucher_code and v.is_active;
    if not found then
      raise exception 'Kode voucher tidak valid atau nonaktif.';
    end if;
    if v_base < v_voucher.min_amount then
      raise exception 'Minimal transaksi voucher % adalah % rupiah.', v_voucher_code, v_voucher.min_amount;
    end if;
    if v_voucher.discount_type = 'fixed' then
      v_discount := least(v_base, greatest(0, v_voucher.value));
    else
      v_discount := round(v_base * least(100, greatest(0, v_voucher.value)) / 100.0)::int;
    end if;
    v_voucher_code := v_voucher.code;
  end if;

  v_total := greatest(0, v_base + v_transport + v_addon - v_manual_discount - v_discount);

  select * into v_settings from public.settings where id = 1;
  if not found then
    raise exception 'Pengaturan situs belum tersedia.';
  end if;
  if v_settings.dp_enabled and p_payment_option = 'dp' then
    v_option := 'dp';
    v_pct := least(99, greatest(1, round(v_settings.dp_percent)::int));
    v_due := round(v_total * v_pct / 100.0)::int;
  else
    v_option := 'full';
    v_pct := 0;
    v_due := v_total;
  end if;

  if p_booking_id is null then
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
      customer_name, customer_phone, notes, location_type, event_address, event_maps_url, people_count,
      transport_fee, addon_fee, addon_note, manual_discount, discount_amount, voucher_code, is_manual,
      hold_expires_at, google_event_id, calendar_sync_status, calendar_sync_error, created_at, updated_at
    ) values (
      gen_random_uuid(), v_code, replace(gen_random_uuid()::text, '-', ''), v_service.id, v_service.name, v_service.mode,
      p_start_at, p_start_at + make_interval(mins => v_duration), v_service.buffer_minutes, v_hours,
      v_total, v_option, v_pct, v_due, 0, 'confirmed', 'unpaid',
      v_name, v_phone, v_notes, v_location, case when v_location = 'onsite' then v_address else '' end, v_maps, v_people,
      v_transport, v_addon, left(btrim(coalesce(p_addon_note, '')), 200), v_manual_discount, v_discount, v_voucher_code, true,
      null, null, 'not_synced', null, v_now, v_now
    ) returning * into v_booking;
    return v_booking;
  end if;

  select * into v_existing from public.bookings b where b.id = p_booking_id for update;
  if not found then
    raise exception 'Booking tidak ditemukan.';
  end if;
  if v_existing.status in ('completed', 'cancelled') then
    raise exception 'Booking selesai atau batal tidak bisa diubah.';
  end if;
  if v_existing.amount_paid > v_total then
    raise exception 'Total baru lebih kecil dari pembayaran yang sudah tercatat.';
  end if;

  v_payment_status := case
    when v_existing.amount_paid >= v_total then 'paid'
    when v_existing.amount_paid > 0 then 'dp_paid'
    when exists (select 1 from public.payments p where p.booking_id = p_booking_id and p.status = 'pending') then 'awaiting_verification'
    else 'unpaid'
  end;

  update public.bookings set
    service_id = v_service.id,
    service_name = v_service.name,
    service_mode = v_service.mode,
    start_at = p_start_at,
    end_at = p_start_at + make_interval(mins => v_duration),
    buffer_minutes = v_service.buffer_minutes,
    hours = v_hours,
    total_amount = v_total,
    payment_option = v_option,
    dp_percent = v_pct,
    amount_due = v_due,
    payment_status = v_payment_status,
    customer_name = v_name,
    customer_phone = v_phone,
    notes = v_notes,
    location_type = v_location,
    event_address = case when v_location = 'onsite' then v_address else '' end,
    event_maps_url = v_maps,
    people_count = v_people,
    transport_fee = v_transport,
    addon_fee = v_addon,
    addon_note = left(btrim(coalesce(p_addon_note, '')), 200),
    manual_discount = v_manual_discount,
    discount_amount = v_discount,
    voucher_code = v_voucher_code,
    updated_at = v_now
  where id = p_booking_id
  returning * into v_booking;

  update public.payments set amount = v_due
  where booking_id = p_booking_id and status = 'pending';

  return v_booking;
end;
$$;

-- 6. Setujui atau tolak pengajuan klien.
create or replace function public.admin_resolve_booking_request(
  p_request_id uuid,
  p_action text,
  p_note text
)
returns public.booking_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_request public.booking_requests;
  v_booking public.bookings;
  v_service public.services;
  v_duration int;
begin
  perform public._require_admin();
  select * into v_request from public.booking_requests r where r.id = p_request_id for update;
  if not found then
    raise exception 'Pengajuan tidak ditemukan.';
  end if;
  if v_request.status <> 'pending' then
    raise exception 'Pengajuan ini sudah diproses.';
  end if;
  select * into v_booking from public.bookings b where b.id = v_request.booking_id for update;
  if not found then
    raise exception 'Booking tidak ditemukan.';
  end if;

  if p_action = 'approve' then
    if v_request.type = 'reschedule' then
      if v_request.requested_start_at is null then
        raise exception 'Jadwal pengganti tidak valid.';
      end if;
      if v_request.requested_start_at <= v_now then
        raise exception 'Jadwal pengganti sudah lewat. Tolak pengajuan ini.';
      end if;
      select * into v_service from public.services s where s.id = v_booking.service_id;
      if found then
        if v_service.mode = 'hourly' then
          v_duration := coalesce(v_booking.hours, v_service.min_hours) * 60;
        else
          v_duration := v_service.duration_minutes;
        end if;
      else
        v_duration := greatest(30, round(extract(epoch from (v_booking.end_at - v_booking.start_at)) / 60)::int);
      end if;
      update public.bookings set
        start_at = v_request.requested_start_at,
        end_at = v_request.requested_start_at + make_interval(mins => v_duration),
        updated_at = v_now
      where id = v_booking.id;
    elsif v_request.type = 'cancel' then
      perform public.admin_cancel_booking(v_booking.id, null);
    else
      raise exception 'Jenis pengajuan tidak valid.';
    end if;
    update public.booking_requests set
      status = 'approved',
      admin_note = left(btrim(coalesce(p_note, '')), 500),
      resolved_at = v_now
    where id = v_request.id
    returning * into v_request;
  elsif p_action = 'reject' then
    update public.booking_requests set
      status = 'rejected',
      admin_note = left(btrim(coalesce(p_note, '')), 500),
      resolved_at = v_now
    where id = v_request.id
    returning * into v_request;
  else
    raise exception 'Aksi tidak dikenal.';
  end if;

  return v_request;
end;
$$;

revoke all on function public.admin_save_booking(
  uuid, uuid, timestamptz, int, text, text, text, text, text, text, int, text, int, int, text, int, text
) from public, anon;
grant execute on function public.admin_save_booking(
  uuid, uuid, timestamptz, int, text, text, text, text, text, text, int, text, int, int, text, int, text
) to authenticated;

revoke all on function public.admin_resolve_booking_request(uuid, text, text) from public, anon;
grant execute on function public.admin_resolve_booking_request(uuid, text, text) to authenticated;
