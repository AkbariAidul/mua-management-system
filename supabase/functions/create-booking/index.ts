// Public booking creation: Turnstile (optional) + Google busy snapshot + atomic SQL RPC.
// Request: CreateBookingInput -> Response: { booking, payment }

import { handle, json, preflight, HttpError } from "../_shared/http.ts";
import { serviceClient } from "../_shared/supabase.ts";
import { addMinutes } from "../_shared/wita.ts";
import { mapBookingRow, mapPaymentRow } from "../_shared/mappers.ts";
import { googleFreeBusy, loadGoogleConfig } from "../_shared/google.ts";

async function verifyTurnstile(token: string, remoteIp: string | null): Promise<void> {
  const secret = Deno.env.get("TURNSTILE_SECRET_KEY") ?? "";
  // Turnstile is enforced only when the secret is configured (same key pair as NEXT_PUBLIC_TURNSTILE_SITE_KEY).
  if (!secret) return;
  if (!token) {
    throw new HttpError(400, "Verifikasi keamanan belum selesai. Muat ulang halaman lalu coba lagi.");
  }
  const form = new URLSearchParams({ secret, response: token });
  if (remoteIp) form.set("remoteip", remoteIp);
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form,
  });
  const data = (await res.json().catch(() => null)) as { success?: boolean } | null;
  if (!res.ok || !data?.success) {
    throw new HttpError(400, "Verifikasi keamanan gagal. Muat ulang halaman lalu coba lagi.");
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return json({ error: "Metode tidak didukung." }, 405);

  return handle(async () => {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body.serviceId !== "string" || typeof body.startAt !== "string") {
      return json({ error: "Data booking tidak lengkap." }, 400);
    }
    const start = new Date(body.startAt);
    if (!Number.isFinite(start.getTime())) return json({ error: "Jadwal tidak valid." }, 400);

    await verifyTurnstile(
      typeof body.turnstileToken === "string" ? body.turnstileToken : "",
      req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for"),
    );

    const sb = serviceClient();

    // Pass Google busy to the SQL RPC so a slot busy in Google Calendar gets rejected atomically.
    let externalBusy: Array<{ startAt: string; endAt: string }> = [];
    try {
      const cfg = await loadGoogleConfig(sb);
      const startIso = start.toISOString();
      const events = await googleFreeBusy(cfg, addMinutes(startIso, -12 * 60), addMinutes(startIso, 24 * 60));
      externalBusy = events.map((e) => ({ startAt: e.startAt, endAt: e.endAt }));
    } catch (err) {
      console.warn("Google freeBusy dilewati saat create-booking:", err instanceof Error ? err.message : err);
    }

    const hours =
      typeof body.hours === "number" && Number.isFinite(body.hours) ? Math.round(body.hours) : null;

    const { data, error } = await sb.rpc("secure_create_booking", {
      p_service_id: body.serviceId,
      p_quote_token: typeof body.quoteToken === "string" && body.quoteToken ? body.quoteToken : null,
      p_start_at: start.toISOString(),
      p_hours: hours,
      p_customer_name: typeof body.customerName === "string" ? body.customerName : "",
      p_customer_phone: typeof body.customerPhone === "string" ? body.customerPhone : "",
      p_notes: typeof body.notes === "string" ? body.notes : "",
      p_payment_option: body.paymentOption === "dp" ? "dp" : "full",
      p_external_busy: externalBusy,
    });
    if (error) throw error;

    const result = data as { booking?: Record<string, unknown>; payment?: Record<string, unknown> } | null;
    if (!result?.booking || !result?.payment) {
      throw new HttpError(500, "Respons server tidak lengkap. Coba lagi.");
    }
    return json({
      booking: mapBookingRow(result.booking),
      payment: mapPaymentRow(result.payment, null),
    });
  });
});
