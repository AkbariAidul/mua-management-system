-- RiasFlow: jumlah orang wajib pada booking dan total layanan dikalikan jumlah orang.
-- Aman dijalankan ulang (idempotent) di Supabase SQL Editor.
-- Overload 9 argumen lama tetap dipertahankan untuk kompatibilitas.
-- Memerlukan migrasi 0008 (kolom people_count).

create or replace function public.secure_create_booking(
  p_service_id uuid,
  p_quote_token text,
  p_start_at timestamptz,
  p_hours int,
  p_customer_name text,
  p_customer_phone text,
  p_notes text,
  p_payment_option text,
  p_people_count int,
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

  if p_people_count is null then
    raise exception 'Jumlah orang wajib diisi, bilangan bulat 1 sampai 100.';
  end if;
  if p_people_count < 1 or p_people_count > 100 then
    raise exception 'Jumlah orang harus bilangan bulat 1 sampai 100.';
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
    v_total := v_service.price * v_hours * p_people_count;
  else
    v_hours := null;
    v_duration := v_service.duration_minutes;
    v_total := v_service.price * p_people_count;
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
    customer_name, customer_phone, notes, people_count, hold_expires_at, calendar_sync_status, created_at, updated_at
  ) values (
    gen_random_uuid(), v_code, replace(gen_random_uuid()::text, '-', ''), v_service.id, v_service.name, v_service.mode,
    p_start_at, p_start_at + make_interval(mins => v_duration), v_buffer, v_hours,
    v_total, v_option, v_applied_pct, v_due, 0, 'pending_payment', 'unpaid',
    v_name, v_phone, v_notes, p_people_count, v_now + make_interval(mins => v_settings.hold_minutes), 'not_synced', v_now, v_now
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

revoke all on function public.secure_create_booking(uuid, text, timestamptz, int, text, text, text, text, int, jsonb) from public, anon, authenticated;
grant execute on function public.secure_create_booking(uuid, text, timestamptz, int, text, text, text, text, int, jsonb) to service_role;
