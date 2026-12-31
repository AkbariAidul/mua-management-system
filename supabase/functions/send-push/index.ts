// Admin-only Web Push trigger.
// Request { action: "booking-cancelled", bookingId } -> { ok: true, sent, skipped? }

import { handle, json, preflight, HttpError } from "../_shared/http.ts";
import { requireAdmin, serviceClient } from "../_shared/supabase.ts";
import { notifyOwners } from "../_shared/push.ts";

type Row = Record<string, unknown>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return json({ error: "Metode tidak didukung." }, 405);

  return handle(async () => {
    const sb = serviceClient();
    await requireAdmin(req, sb);

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body.action !== "string") return json({ error: "Permintaan tidak valid." }, 400);
    if (body.action !== "booking-cancelled") return json({ error: "Aksi tidak dikenal." }, 400);
    if (typeof body.bookingId !== "string" || !UUID_RE.test(body.bookingId)) {
      return json({ error: "Booking tidak ditemukan." }, 400);
    }

    const { data, error } = await sb
      .from("bookings")
      .select("id, code, customer_name, service_name")
      .eq("id", body.bookingId)
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new HttpError(404, "Booking tidak ditemukan.");

    const booking = data as Row;
    const code = String(booking.code);
    const result = await notifyOwners(sb, {
      title: "Booking dibatalkan",
      body: `${code} · ${String(booking.customer_name)} (${String(booking.service_name)}) dibatalkan.`,
      url: `/admin/booking?q=${encodeURIComponent(code)}`,
      tag: `booking-${String(booking.id)}`,
    });
    return json({ ok: true, ...result });
  });
});
