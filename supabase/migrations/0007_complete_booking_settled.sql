-- RiasFlow: pelunasan sisa saat jasa selesai dicatat dalam satu jurnal gabungan.
-- Jurnal: Dr kas/bank (sisa), Dr uang muka pelanggan (sudah dibayar), Cr pendapatan jasa (total).
-- Piutang usaha hanya dibuat lewat admin_complete_booking saat sisa belum dibayar.
-- Aman dijalankan ulang (idempotent) di Supabase SQL Editor.

create or replace function public.admin_complete_booking_settled(
  p_booking_id uuid,
  p_amount int,
  p_method text,
  p_accounting_account_id uuid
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
  v_revenue public.accounts;
  v_now timestamptz := now();
  v_date date := public._wita_today();
  v_amount int := round(coalesce(p_amount, 0));
  v_paid_part int;
  v_unpaid_part int;
  v_payment public.payments;
  v_lines jsonb := '[]'::jsonb;
begin
  perform public._require_admin();
  if p_method is null or p_method not in ('transfer', 'qris', 'cash') then
    raise exception 'Metode pembayaran tidak valid.';
  end if;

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

  v_account := public._cash_account(p_accounting_account_id);
  v_deposit := public._account_by_key('customer_deposit');
  v_revenue := public._account_by_key('service_revenue');
  v_paid_part := least(v_booking.amount_paid, v_booking.total_amount);
  v_unpaid_part := v_booking.total_amount - v_paid_part;

  if v_unpaid_part <= 0 then
    raise exception 'Booking ini sudah lunas. Selesaikan tanpa pelunasan.';
  end if;
  if v_amount <> v_unpaid_part then
    raise exception 'Pelunasan harus sebesar sisa tagihan (% rupiah).', v_unpaid_part;
  end if;

  insert into public.payments (
    id, booking_id, kind, amount, method, accounting_account_id, proof_path, proof_note,
    status, rejection_reason, verified_at, created_at
  ) values (
    gen_random_uuid(), v_booking.id, 'settlement', v_amount, p_method, v_account.id, null,
    'Pelunasan saat jasa selesai', 'verified', null, v_now, v_now
  ) returning * into v_payment;

  update public.payments set
    status = 'rejected',
    rejection_reason = 'Digantikan oleh pelunasan langsung oleh owner.'
  where booking_id = v_booking.id and id <> v_payment.id and status = 'pending';

  v_lines := jsonb_build_array(
    jsonb_build_object(
      'accountId', v_account.id,
      'debit', v_amount,
      'credit', 0,
      'memo', 'Kas masuk via ' || v_account.name
    )
  );
  if v_paid_part > 0 then
    v_lines := v_lines || jsonb_build_object(
      'accountId', v_deposit.id,
      'debit', v_paid_part,
      'credit', 0,
      'memo', 'Uang muka diakui sebagai pendapatan'
    );
  end if;
  v_lines := v_lines || jsonb_build_object(
    'accountId', v_revenue.id,
    'debit', 0,
    'credit', v_booking.total_amount,
    'memo', 'Pengakuan pendapatan jasa'
  );

  perform public._post_journal(
    v_date,
    'Pengakuan pendapatan ' || v_booking.service_name || ' - ' || v_booking.customer_name || ' (' || v_booking.code || ')',
    'revenue',
    v_booking.id,
    null,
    public._admin_email(),
    v_lines
  );

  update public.bookings set
    amount_paid = v_booking.total_amount,
    status = 'completed',
    payment_status = 'paid',
    hold_expires_at = null,
    completed_at = v_now,
    updated_at = v_now
  where id = v_booking.id;

  return v_payment;
end;
$$;

revoke all on function public.admin_complete_booking_settled(uuid, int, text, uuid) from public, anon;
grant execute on function public.admin_complete_booking_settled(uuid, int, text, uuid) to authenticated;
