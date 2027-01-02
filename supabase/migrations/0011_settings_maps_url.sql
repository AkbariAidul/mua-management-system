-- Link Google Maps studio disimpan terpisah dari alamat studio.
alter table public.settings add column if not exists maps_url text not null default '';

create or replace view public.public_settings as
  select brand_name, tagline, whatsapp, email, address, city, instagram, tiktok,
         hero_image, about_image, about_text, qris_image_url,
         dp_enabled, dp_percent, hold_minutes, reminder_minutes,
         maps_url
  from public.settings
  where id = 1;
revoke all on public.public_settings from public;
grant select on public.public_settings to anon, authenticated;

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
  v_maps text := btrim(coalesce(p_settings ->> 'mapsUrl', ''));
  v_reminders int[];
begin
  perform public._require_owner();
  if length(v_brand) < 1 then
    raise exception 'Nama brand wajib diisi.';
  end if;
  if length(v_maps) > 500 then
    raise exception 'Link Google Maps maksimal 500 karakter.';
  end if;
  if v_maps <> '' and v_maps !~* '^https?://' then
    raise exception 'Link Google Maps harus berupa URL http atau https yang valid.';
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
    maps_url = case when p_settings ? 'mapsUrl' then v_maps else maps_url end,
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
revoke all on function public.admin_save_settings(jsonb, jsonb) from public, anon;
grant execute on function public.admin_save_settings(jsonb, jsonb) to authenticated;
