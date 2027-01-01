// Client booking portal (token-based, no login).
// JSON { action: "status", token } -> { data: BookingWithPayments | null }
// JSON { action: "request", token, type, requestedStartAt?, reason } -> { data: BookingRequest }
// multipart action=submit-proof, token, paymentId?, method, proofNote?, proof? -> { ok: true }
// multipart action=briefing, token, fields..., references? -> { data: BookingBriefing }

import { handle, json, preflight, HttpError } from "../_shared/http.ts";
import { serviceClient } from "../_shared/supabase.ts";
import { mapBankRow, mapBookingRow, mapPaymentRow, mapServiceRow, mapSettingsRow } from "../_shared/mappers.ts";
import { notifyOwners } from "../_shared/push.ts";

const PROOF_BUCKET = "proofs";
const SIGNED_URL_TTL = 3600;
const MAX_PROOF_BYTES = 10 * 1024 * 1024;
const MAX_REFERENCE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ["image/webp", "image/png", "image/jpeg"];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Row = Record<string, unknown>;

const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);
const num = (v: unknown, fallback = 0): number => (typeof v === "number" ? v : Number(v ?? fallback) || fallback);

function isMissingTable(error: unknown, name: string): boolean {
  const e = error as { code?: string; message?: string } | null;
  if (!e) return false;
  const message = e.message ?? "";
  return e.code === "42P01" || e.code === "PGRST205" || message.includes(name) || /does not exist/i.test(message);
}

function nullableStr(v: unknown): string | null {
  return typeof v === "string" && v.length > 0 ? v : null;
}

function mapRequest(row: Row) {
  return {
    id: str(row.id),
    bookingId: str(row.booking_id),
    type: row.type === "cancel" ? ("cancel" as const) : ("reschedule" as const),
    status: row.status === "approved" ? ("approved" as const) : row.status === "rejected" ? ("rejected" as const) : ("pending" as const),
    requestedStartAt: nullableStr(row.requested_start_at),
    reason: str(row.reason),
    adminNote: str(row.admin_note),
    createdAt: str(row.created_at),
    resolvedAt: nullableStr(row.resolved_at),
  };
}

function mapBriefing(row: Row, referenceUrls: string[]) {
  return {
    bookingId: str(row.booking_id),
    theme: str(row.theme),
    skinCondition: str(row.skin_condition),
    allergies: str(row.allergies),
    outfit: str(row.outfit),
    preferredLook: str(row.preferred_look),
    notes: str(row.notes),
    referenceUrls,
    updatedAt: str(row.updated_at),
  };
}

// Repairs bookings created before people-aware pricing (stored total still equals the single-person price).
function resolvePricing(
  booking: Row,
  service: Row | null | undefined,
  settings: Row | null | undefined,
): { totalAmount: number; amountDue: number; corrected: boolean } {
  const totalAmount = num(booking.total_amount);
  const amountDue = num(booking.amount_due);
  const persisted = { totalAmount, amountDue, corrected: false };
  const people = Number(booking.people_count ?? 1);
  if (!service || !Number.isInteger(people) || people <= 1) return persisted;
  if (
    num(booking.transport_fee) !== 0 ||
    num(booking.addon_fee) !== 0 ||
    num(booking.manual_discount) !== 0 ||
    num(booking.discount_amount) !== 0
  ) {
    return persisted;
  }
  const mode = service.mode === "hourly" ? "hourly" : "session";
  const price = Number(service.price) || 0;
  const minHours = Number(service.min_hours) || 1;
  let singleTotal = price;
  if (mode === "hourly") {
    const hours = Number(booking.hours ?? minHours);
    if (!Number.isInteger(hours) || hours < minHours || hours > 8) return persisted;
    singleTotal = price * hours;
  }
  const expectedTotal = singleTotal * people;
  if (totalAmount !== singleTotal || expectedTotal === singleTotal) return persisted;
  const dpEnabled = settings?.dp_enabled !== false;
  const option = booking.payment_option === "dp" ? "dp" : "full";
  const rawDp = Number(booking.dp_percent) || Number(settings?.dp_percent) || 30;
  const dpPercent = Math.min(99, Math.max(1, Math.round(rawDp)));
  const expectedDue = option === "dp" && dpEnabled ? Math.round((expectedTotal * dpPercent) / 100) : expectedTotal;
  return { totalAmount: expectedTotal, amountDue: expectedDue, corrected: true };
}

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

  let booking = await sweepIfExpired(sb, bookingRow as Row);
  const bookingId = String(booking.id);

  const [paymentsRes, serviceRes, settingsRes, banksRes, requestsRes, briefingRes] = await Promise.all([
    sb.from("payments").select("*").eq("booking_id", bookingId).order("created_at", { ascending: false }),
    sb.from("services").select("*").eq("id", booking.service_id).maybeSingle(),
    sb.from("settings").select("*").eq("id", 1).single(),
    sb.from("bank_accounts").select("*").eq("is_active", true).order("sort_order"),
    sb.from("booking_requests").select("*").eq("booking_id", bookingId).order("created_at", { ascending: false }),
    sb.from("booking_briefings").select("*").eq("booking_id", bookingId).maybeSingle(),
  ]);
  if (paymentsRes.error) throw paymentsRes.error;
  if (serviceRes.error) throw serviceRes.error;
  if (settingsRes.error) throw settingsRes.error;
  if (banksRes.error) throw banksRes.error;

  const pricing = resolvePricing(booking, serviceRes.data as Row | null, settingsRes.data as Row | null);
  if (pricing.corrected) {
    const { error: patchError } = await sb
      .from("bookings")
      .update({ total_amount: pricing.totalAmount, amount_due: pricing.amountDue, updated_at: new Date().toISOString() })
      .eq("id", booking.id);
    if (!patchError) {
      booking = { ...booking, total_amount: pricing.totalAmount, amount_due: pricing.amountDue };
      const { error: payPatchError } = await sb
        .from("payments")
        .update({ amount: pricing.amountDue })
        .eq("booking_id", booking.id)
        .eq("status", "pending");
      if (payPatchError) console.warn("Koreksi nominal pembayaran tertunda dilewati:", payPatchError.message);
    }
  }

  const paymentRows = (paymentsRes.data ?? []) as Row[];
  const requestRows = isMissingTable(requestsRes.error, "booking_requests") ? [] : ((requestsRes.data ?? []) as Row[]);
  if (requestsRes.error && !isMissingTable(requestsRes.error, "booking_requests")) throw requestsRes.error;
  const briefingRow =
    isMissingTable(briefingRes.error, "booking_briefings") ? null : ((briefingRes.data as Row | null) ?? null);
  if (briefingRes.error && !isMissingTable(briefingRes.error, "booking_briefings")) throw briefingRes.error;

  const referencePaths = briefingRow && Array.isArray(briefingRow.reference_paths)
    ? (briefingRow.reference_paths as unknown[]).filter((p): p is string => typeof p === "string" && p.length > 0)
    : [];
  const paths = Array.from(
    new Set([
      ...paymentRows
        .map((r) => r.proof_path)
        .filter((p): p is string => typeof p === "string" && p.length > 0),
      ...referencePaths,
    ]),
  );
  const signed = new Map<string, string>();
  if (paths.length > 0) {
    const { data: signedData } = await sb.storage.from(PROOF_BUCKET).createSignedUrls(paths, SIGNED_URL_TTL);
    for (const entry of signedData ?? []) {
      if (entry.path && entry.signedUrl) signed.set(entry.path, entry.signedUrl);
    }
  }

  const payments = paymentRows.map((r) => {
    const mapped = mapPaymentRow(r, typeof r.proof_path === "string" ? (signed.get(r.proof_path) ?? null) : null);
    if (pricing.corrected && mapped.status === "pending" && mapped.kind !== "settlement") {
      return { ...mapped, amount: pricing.amountDue };
    }
    return mapped;
  });
  const banks = ((banksRes.data ?? []) as Row[]).map(mapBankRow);
  const settings = mapSettingsRow(settingsRes.data as Row, banks);
  // Clients never receive the owner's private Google Calendar ID.
  const site = { ...settings } as Record<string, unknown>;
  delete site.googleCalendarId;

  const briefing = briefingRow
    ? mapBriefing(
      briefingRow,
      referencePaths.map((path) => signed.get(path)).filter((url): url is string => Boolean(url)),
    )
    : null;

  return {
    data: {
      booking: mapBookingRow(booking),
      payments,
      service: serviceRes.data ? mapServiceRow(serviceRes.data as Row) : null,
      settings: site,
      requests: requestRows.map(mapRequest),
      briefing,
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

  let booking = bookingRow as Row;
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

  const [serviceRes, settingsRes] = await Promise.all([
    sb.from("services").select("*").eq("id", booking.service_id).maybeSingle(),
    sb.from("settings").select("*").eq("id", 1).maybeSingle(),
  ]);
  const pricing = resolvePricing(booking, serviceRes.data as Row | null, settingsRes.data as Row | null);
  if (pricing.corrected) {
    await sb
      .from("bookings")
      .update({ total_amount: pricing.totalAmount, amount_due: pricing.amountDue })
      .eq("id", booking.id);
    booking = { ...booking, total_amount: pricing.totalAmount, amount_due: pricing.amountDue };
  }
  const amountDue = pricing.amountDue;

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
        amount: amountDue,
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
      amount: amountDue,
      proof_note: proofNote,
      proof_path: proofPath,
      rejection_reason: null,
    })
    .eq("id", payment.id)
    .eq("status", "pending");
  if (updateError) throw updateError;

  const bookingPatch: Record<string, unknown> = {
    status: "awaiting_verification",
    payment_status: "awaiting_verification",
    updated_at: nowIso,
  };
  if (pricing.corrected) {
    bookingPatch.total_amount = pricing.totalAmount;
    bookingPatch.amount_due = pricing.amountDue;
  }
  const { error: bookingError } = await sb.from("bookings").update(bookingPatch).eq("id", booking.id);
  if (bookingError) throw bookingError;

  try {
    await notifyOwners(sb, {
      title: "Bukti bayar masuk",
      body: `${String(booking.customer_name)} mengirim bukti untuk ${String(booking.code)} (${String(booking.service_name)}) sebesar Rp ${amountDue.toLocaleString("id-ID")}.`,
      url: `/admin/booking?q=${encodeURIComponent(String(booking.code))}`,
      tag: `booking-${String(booking.id)}`,
    });
  } catch (err) {
    console.warn("Push bukti bayar dilewati:", err instanceof Error ? err.message : err);
  }

  return { ok: true };
}

async function submitRequest(sb: ReturnType<typeof serviceClient>, body: Record<string, unknown>) {
  const token = typeof body.token === "string" ? body.token.trim() : "";
  if (!token) throw new HttpError(404, "Link status booking tidak ditemukan.");
  const { data: bookingRow, error } = await sb.from("bookings").select("*").eq("lookup_token", token).maybeSingle();
  if (error) throw error;
  if (!bookingRow) throw new HttpError(404, "Link status booking tidak ditemukan.");
  const booking = bookingRow as Row;
  if (["completed", "cancelled", "expired", "rejected"].includes(String(booking.status))) {
    throw new HttpError(400, "Booking ini sudah tidak aktif sehingga tidak bisa diajukan perubahan.");
  }
  const type = body.type === "cancel" ? "cancel" : body.type === "reschedule" ? "reschedule" : "";
  if (!type) throw new HttpError(400, "Jenis pengajuan tidak valid.");
  const reason = (typeof body.reason === "string" ? body.reason : "").trim().slice(0, 500);
  if (reason.length < 3) throw new HttpError(400, "Tulis alasan minimal 3 karakter.");
  let requestedStartAt: string | null = null;
  if (type === "reschedule") {
    const raw = typeof body.requestedStartAt === "string" ? body.requestedStartAt : "";
    const requested = new Date(raw);
    if (!raw || !Number.isFinite(requested.getTime())) {
      throw new HttpError(400, "Pilih jadwal pengganti yang valid.");
    }
    if (requested.getTime() <= Date.now()) {
      throw new HttpError(400, "Jadwal pengganti harus di masa depan.");
    }
    requestedStartAt = requested.toISOString();
  }
  const { data: existing, error: existingError } = await sb
    .from("booking_requests")
    .select("id")
    .eq("booking_id", booking.id)
    .eq("status", "pending")
    .limit(1)
    .maybeSingle();
  if (existingError) {
    if (isMissingTable(existingError, "booking_requests")) {
      throw new HttpError(500, "Fitur pengajuan belum aktif. Migrasi database 0010 belum diterapkan.");
    }
    throw existingError;
  }
  if (existing) throw new HttpError(400, "Masih ada pengajuan yang menunggu respons admin.");
  const { data, error: insertError } = await sb
    .from("booking_requests")
    .insert({
      booking_id: booking.id,
      type,
      status: "pending",
      requested_start_at: requestedStartAt,
      reason,
    })
    .select("*")
    .single();
  if (insertError) {
    if (isMissingTable(insertError, "booking_requests")) {
      throw new HttpError(500, "Fitur pengajuan belum aktif. Migrasi database 0010 belum diterapkan.");
    }
    throw insertError;
  }
  try {
    await notifyOwners(sb, {
      title: type === "cancel" ? "Pengajuan pembatalan" : "Pengajuan ubah jadwal",
      body: `${String(booking.customer_name)} mengajukan ${type === "cancel" ? "pembatalan" : "ubah jadwal"} untuk ${String(booking.code)}.`,
      url: `/admin/booking?q=${encodeURIComponent(String(booking.code))}`,
      tag: `booking-request-${String(booking.id)}`,
    });
  } catch (err) {
    console.warn("Push pengajuan booking dilewati:", err instanceof Error ? err.message : err);
  }
  return { data: mapRequest(data as Row) };
}

async function saveBriefing(sb: ReturnType<typeof serviceClient>, form: FormData) {
  const token = String(form.get("token") ?? "").trim();
  if (!token) throw new HttpError(404, "Link status booking tidak ditemukan.");
  const { data: bookingRow, error } = await sb.from("bookings").select("id").eq("lookup_token", token).maybeSingle();
  if (error) throw error;
  if (!bookingRow) throw new HttpError(404, "Link status booking tidak ditemukan.");
  const bookingId = String((bookingRow as Row).id);

  const refs = form
    .getAll("references")
    .filter((item): item is File => item instanceof File && item.size > 0);
  if (refs.length > 4) throw new HttpError(400, "Maksimal 4 foto referensi.");
  for (const file of refs) {
    if (!ALLOWED_TYPES.includes(file.type)) throw new HttpError(400, "Format foto referensi harus WebP, JPG, atau PNG.");
    if (file.size > MAX_REFERENCE_BYTES) throw new HttpError(400, "Ukuran tiap foto referensi maksimal 5 MB.");
  }

  const { data: existingRow, error: existingError } = await sb
    .from("booking_briefings")
    .select("*")
    .eq("booking_id", bookingId)
    .maybeSingle();
  if (existingError && !isMissingTable(existingError, "booking_briefings")) throw existingError;
  if (existingError && isMissingTable(existingError, "booking_briefings")) {
    throw new HttpError(500, "Fitur briefing belum aktif. Migrasi database 0010 belum diterapkan.");
  }
  const existingPaths =
    existingRow && Array.isArray((existingRow as Row).reference_paths)
      ? ((existingRow as Row).reference_paths as unknown[]).filter((p): p is string => typeof p === "string")
      : [];
  const uploadedPaths: string[] = [];
  for (const file of refs) {
    const extension = file.type === "image/png" ? "png" : file.type === "image/jpeg" ? "jpg" : "webp";
    const path = `briefing/${bookingId}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await sb.storage
      .from(PROOF_BUCKET)
      .upload(path, file, { contentType: file.type || "image/webp", upsert: false });
    if (uploadError) throw new HttpError(500, "Gagal mengunggah foto referensi. Coba lagi.");
    uploadedPaths.push(path);
  }
  const referencePaths = uploadedPaths.length > 0 ? uploadedPaths : existingPaths;
  const row = {
    booking_id: bookingId,
    theme: String(form.get("theme") ?? "").trim().slice(0, 200),
    skin_condition: String(form.get("skinCondition") ?? "").trim().slice(0, 500),
    allergies: String(form.get("allergies") ?? "").trim().slice(0, 500),
    outfit: String(form.get("outfit") ?? "").trim().slice(0, 300),
    preferred_look: String(form.get("preferredLook") ?? "").trim().slice(0, 500),
    notes: String(form.get("notes") ?? "").trim().slice(0, 1000),
    reference_paths: referencePaths,
    updated_at: new Date().toISOString(),
  };
  const { data, error: saveError } = await sb
    .from("booking_briefings")
    .upsert(row, { onConflict: "booking_id" })
    .select("*")
    .single();
  if (saveError) {
    if (isMissingTable(saveError, "booking_briefings")) {
      throw new HttpError(500, "Fitur briefing belum aktif. Migrasi database 0010 belum diterapkan.");
    }
    throw saveError;
  }
  const signed = new Map<string, string>();
  if (referencePaths.length > 0) {
    const { data: signedData } = await sb.storage.from(PROOF_BUCKET).createSignedUrls(referencePaths, SIGNED_URL_TTL);
    for (const entry of signedData ?? []) {
      if (entry.path && entry.signedUrl) signed.set(entry.path, entry.signedUrl);
    }
  }
  return {
    data: mapBriefing(
      data as Row,
      referencePaths.map((path) => signed.get(path)).filter((url): url is string => Boolean(url)),
    ),
  };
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
      const action = String(form.get("action") ?? "submit-proof");
      if (action === "briefing") return json(await saveBriefing(sb, form));
      return json(await submitProof(sb, form));
    }

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return json({ error: "Permintaan tidak valid." }, 400);
    if (body.action === "status") {
      const token = typeof body.token === "string" ? body.token.trim() : "";
      return json(await loadStatus(sb, token));
    }
    if (body.action === "request") return json(await submitRequest(sb, body));
    return json({ error: "Aksi tidak dikenal." }, 400);
  });
});
