// Client booking portal (token-based, no login).
// JSON { action: "status", token } -> { data: BookingWithPayments | null }
// multipart action=submit-proof, token, paymentId?, method, proofNote?, proof? -> { ok: true }

import { handle, json, preflight, HttpError } from "../_shared/http.ts";
import { serviceClient } from "../_shared/supabase.ts";
import { mapBankRow, mapBookingRow, mapPaymentRow, mapServiceRow, mapSettingsRow } from "../_shared/mappers.ts";
import { notifyOwners } from "../_shared/push.ts";

const PROOF_BUCKET = "proofs";
const SIGNED_URL_TTL = 3600;
const MAX_PROOF_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = ["image/webp", "image/png", "image/jpeg"];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Row = Record<string, unknown>;

// Mirrors demoBackend sweep: pending_payment past its hold turns expired and its proofs are rejected.
async function sweepIfExpired(
  // deno-lint-ignore no-explicit-any
  sb: any,
  booking: Row,
): Promise<Row> {
  if (booking.status !== "pending_payment" || typeof booking.hold_expires_at !== "string") return booking;
  if (new Date(booking.hold_expires_at).getTime() > Date.now()) return booking;
  const nowIso = new Date().toISOString();
  const { error } = await sb
    .from("bookings")
    .update({ status: "expired", hold_expires_at: null, updated_at: nowIso })
    .eq("id", booking.id)
    .eq("status", "pending_payment");
  if (error) throw error;
  const { error: payError } = await sb
    .from("payments")
    .update({ status: "rejected", rejection_reason: "Kedaluwarsa: batas waktu pembayaran habis." })
    .eq("booking_id", booking.id)
    .eq("status", "pending");
  if (payError) throw payError;
  return { ...booking, status: "expired", hold_expires_at: null, updated_at: nowIso };
}

async function loadStatus(sb: ReturnType<typeof serviceClient>, token: string) {
  if (!token) return { data: null };
  const { data: bookingRow, error } = await sb.from("bookings").select("*").eq("lookup_token", token).maybeSingle();
  if (error) throw error;
  if (!bookingRow) return { data: null };

  const booking = await sweepIfExpired(sb, bookingRow as Row);
  const bookingId = String(booking.id);

  const [paymentsRes, serviceRes, settingsRes, banksRes] = await Promise.all([
    sb.from("payments").select("*").eq("booking_id", bookingId).order("created_at", { ascending: false }),
    sb.from("services").select("*").eq("id", booking.service_id).maybeSingle(),
    sb.from("settings").select("*").eq("id", 1).single(),
    sb.from("bank_accounts").select("*").eq("is_active", true).order("sort_order"),
  ]);
  if (paymentsRes.error) throw paymentsRes.error;
  if (serviceRes.error) throw serviceRes.error;
  if (settingsRes.error) throw settingsRes.error;
  if (banksRes.error) throw banksRes.error;

  const paymentRows = (paymentsRes.data ?? []) as Row[];
  const paths = Array.from(
    new Set(
      paymentRows
        .map((r) => r.proof_path)
        .filter((p): p is string => typeof p === "string" && p.length > 0),
    ),
  );
  const signed = new Map<string, string>();
  if (paths.length > 0) {
    const { data: signedData } = await sb.storage.from(PROOF_BUCKET).createSignedUrls(paths, SIGNED_URL_TTL);
    for (const entry of signedData ?? []) {
      if (entry.path && entry.signedUrl) signed.set(entry.path, entry.signedUrl);
    }
  }

  const payments = paymentRows.map((r) =>
    mapPaymentRow(r, typeof r.proof_path === "string" ? (signed.get(r.proof_path) ?? null) : null),
  );
  const banks = ((banksRes.data ?? []) as Row[]).map(mapBankRow);
  const settings = mapSettingsRow(settingsRes.data as Row, banks);
  // Clients never receive the owner's private Google Calendar ID.
  const site = { ...settings } as Record<string, unknown>;
  delete site.googleCalendarId;

  return {
    data: {
      booking: mapBookingRow(booking),
      payments,
      service: serviceRes.data ? mapServiceRow(serviceRes.data as Row) : null,
      settings: site,
    },
  };
}

async function defaultCashAccountId(sb: ReturnType<typeof serviceClient>): Promise<string> {
  const { data: bank } = await sb
    .from("bank_accounts")
    .select("accounting_account_id")
    .eq("is_active", true)
    .order("sort_order")
    .limit(1)
    .maybeSingle();
  if (bank?.accounting_account_id) return String(bank.accounting_account_id);
  for (const key of ["bank", "cash", "qris"]) {
    const { data: acc } = await sb.from("accounts").select("id").eq("system_key", key).limit(1).maybeSingle();
    if (acc?.id) return String(acc.id);
  }
  throw new HttpError(500, "Belum ada akun kas/bank untuk mencatat pembayaran.");
}

async function submitProof(sb: ReturnType<typeof serviceClient>, form: FormData) {
  const token = String(form.get("token") ?? "");
  const paymentIdRaw = form.get("paymentId");
  const method = String(form.get("method") ?? "");
  const proofNote = String(form.get("proofNote") ?? "").trim().slice(0, 400);
  const proofRaw = form.get("proof");
  const proof = proofRaw instanceof File && proofRaw.size > 0 ? proofRaw : null;
  const paymentId =
    typeof paymentIdRaw === "string" && UUID_RE.test(paymentIdRaw) ? paymentIdRaw : null;

  if (!token) throw new HttpError(404, "Link status booking tidak ditemukan.");
  const { data: bookingRow, error } = await sb.from("bookings").select("*").eq("lookup_token", token).maybeSingle();
  if (error) throw error;
  if (!bookingRow) throw new HttpError(404, "Link status booking tidak ditemukan.");

  const booking = bookingRow as Row;
  if (
    booking.status === "expired" ||
    (booking.status === "pending_payment" &&
      typeof booking.hold_expires_at === "string" &&
      new Date(booking.hold_expires_at).getTime() <= Date.now())
  ) {
    if (booking.status === "pending_payment") await sweepIfExpired(sb, booking);
    throw new HttpError(400, "Waktu penahanan slot sudah habis. Silakan buat booking baru.");
  }
  if (booking.status !== "pending_payment" && booking.status !== "awaiting_verification") {
    throw new HttpError(400, "Booking ini tidak sedang menunggu pembayaran.");
  }
  if (method !== "transfer" && method !== "qris") {
    throw new HttpError(400, "Metode pembayaran tidak valid.");
  }
  if (!proof && !proofNote) {
    throw new HttpError(400, "Unggah foto bukti bayar atau tulis keterangan pembayaran.");
  }
  if (proof) {
    if (proof.size > MAX_PROOF_BYTES) throw new HttpError(400, "Ukuran bukti bayar maksimal 10 MB.");
    if (!ALLOWED_TYPES.includes(proof.type)) {
      throw new HttpError(400, "Format bukti bayar harus WebP, JPG, atau PNG.");
    }
  }

  let payment: Row | null = null;
  if (paymentId) {
    const { data, error: payError } = await sb
      .from("payments")
      .select("*")
      .eq("id", paymentId)
      .eq("booking_id", booking.id)
      .eq("status", "pending")
      .maybeSingle();
    if (payError) throw payError;
    payment = (data as Row | null) ?? null;
  } else {
    const { data, error: payError } = await sb
      .from("payments")
      .select("*")
      .eq("booking_id", booking.id)
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (payError) throw payError;
    payment = (data as Row | null) ?? null;
  }

  if (!payment) {
    // Previous proof was rejected (or none exists): start a fresh pending payment for the amount due.
    const cashAccountId = await defaultCashAccountId(sb);
    const { data: inserted, error: insertError } = await sb
      .from("payments")
      .insert({
        booking_id: booking.id,
        kind: booking.payment_option === "dp" ? "dp" : "full",
        amount: booking.amount_due,
        method,
        accounting_account_id: cashAccountId,
        proof_note: proofNote,
        status: "pending",
      })
      .select("*")
      .single();
    if (insertError) throw insertError;
    payment = inserted as Row;
  }

  let proofPath = typeof payment.proof_path === "string" && payment.proof_path ? payment.proof_path : null;
  if (proof) {
    const extension = proof.type === "image/png" ? "png" : proof.type === "image/jpeg" ? "jpg" : "webp";
    const path = `portal/${booking.id}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await sb.storage
      .from(PROOF_BUCKET)
      .upload(path, proof, { contentType: proof.type || "image/webp", upsert: false });
    if (uploadError) throw new HttpError(500, "Gagal mengunggah bukti pembayaran. Coba lagi.");
    proofPath = path;
  }

  const nowIso = new Date().toISOString();
  const { error: updateError } = await sb
    .from("payments")
    .update({
      method,
      amount: booking.amount_due,
      proof_note: proofNote,
      proof_path: proofPath,
      rejection_reason: null,
    })
    .eq("id", payment.id)
    .eq("status", "pending");
  if (updateError) throw updateError;

  const { error: bookingError } = await sb
    .from("bookings")
    .update({ status: "awaiting_verification", payment_status: "awaiting_verification", updated_at: nowIso })
    .eq("id", booking.id);
  if (bookingError) throw bookingError;

  try {
    const amount = Number(booking.amount_due) || 0;
    await notifyOwners(sb, {
      title: "Bukti bayar masuk",
      body: `${String(booking.customer_name)} mengirim bukti untuk ${String(booking.code)} (${String(booking.service_name)}) sebesar Rp ${amount.toLocaleString("id-ID")}.`,
      url: `/admin/booking?q=${encodeURIComponent(String(booking.code))}`,
      tag: `booking-${String(booking.id)}`,
    });
  } catch (err) {
    console.warn("Push bukti bayar dilewati:", err instanceof Error ? err.message : err);
  }

  return { ok: true };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return json({ error: "Metode tidak didukung." }, 405);

  return handle(async () => {
    const sb = serviceClient();
    const contentType = (req.headers.get("content-type") ?? "").toLowerCase();

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData().catch(() => null);
      if (!form) return json({ error: "Permintaan tidak valid." }, 400);
      return json(await submitProof(sb, form));
    }

    const body = (await req.json().catch(() => null)) as { action?: unknown; token?: unknown } | null;
    if (!body || body.action !== "status") return json({ error: "Aksi tidak dikenal." }, 400);
    const token = typeof body.token === "string" ? body.token.trim() : "";
    return json(await loadStatus(sb, token));
  });
});
