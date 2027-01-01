// Admin-only Google Calendar bridge.
// Request { action: "busy", fromDate, toDate } -> { events: GoogleBusyEvent[] }
// Request { action: "sync", bookingId } -> { googleEventId, status, error? }

import { handle, json, preflight, HttpError } from "../_shared/http.ts";
import { requireAdmin, serviceClient } from "../_shared/supabase.ts";
import { addDays, isDateKey, localDateTimeToIso } from "../_shared/wita.ts";
import {
  googleDeleteEvent,
  googleFreeBusy,
  googleInsertEvent,
  googleUpdateEvent,
  loadGoogleConfig,
  type CalendarEventInput,
} from "../_shared/google.ts";

type Row = Record<string, unknown>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const STATUS_LABEL: Record<string, string> = {
  pending_payment: "Menunggu pembayaran",
  awaiting_verification: "Menunggu verifikasi",
  confirmed: "Terkonfirmasi",
  completed: "Selesai",
};

function formatIDR(value: number): string {
  return `Rp ${Math.round(value).toLocaleString("id-ID")}`;
}

function formatDateTimeWita(iso: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Makassar",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso)) + " WITA";
}

function reminderMinutes(value: unknown): number[] {
  const list = Array.isArray(value) ? value.map((n) => Number(n)) : [];
  const valid = list.filter((n) => Number.isInteger(n) && n >= 0 && n <= 40320);
  return valid.length > 0 ? valid : [1440, 120];
}

function buildEvent(booking: Row, settings: Row | null): CalendarEventInput {
  const startAt = new Date(String(booking.start_at)).toISOString();
  const endAt = new Date(String(booking.end_at)).toISOString();
  const total = Number(booking.total_amount) || 0;
  const paid = Number(booking.amount_paid) || 0;
  const lines = [
    `Kode booking: ${String(booking.code)}`,
    `Layanan: ${String(booking.service_name)}`,
    `Pelanggan: ${String(booking.customer_name)} (${String(booking.customer_phone)})`,
    `Status: ${STATUS_LABEL[String(booking.status)] ?? String(booking.status)}`,
    `Total: ${formatIDR(total)} · Sudah dibayar: ${formatIDR(paid)} · Sisa: ${formatIDR(Math.max(0, total - paid))}`,
  ];
  if (typeof booking.notes === "string" && booking.notes.trim()) {
    lines.push(`Catatan: ${booking.notes.trim()}`);
  }
  const studioLocation = [settings?.address, settings?.city]
    .filter((part): part is string => typeof part === "string" && part.trim().length > 0)
    .join(", ");
  const locationType = booking.location_type === "onsite" ? "onsite" : "studio";
  const eventAddress = typeof booking.event_address === "string" ? booking.event_address.trim() : "";
  const eventMapsUrl = typeof booking.event_maps_url === "string" ? booking.event_maps_url.trim() : "";
  const peopleCount = Number(booking.people_count);
  const location = locationType === "onsite" ? eventAddress || studioLocation : studioLocation;
  lines.push(`Lokasi: ${locationType === "onsite" ? "Onsite" : "Studio"}${location ? ` · ${location}` : ""}`);
  if (locationType === "onsite" && eventMapsUrl) lines.push(`Google Maps: ${eventMapsUrl}`);
  if (Number.isInteger(peopleCount) && peopleCount > 0) lines.push(`Jumlah orang: ${peopleCount}`);
  const serviceName = String(booking.service_name).trim();
  const titleService = /^makeup\b/i.test(serviceName) ? serviceName : `Makeup ${serviceName}`;
  return {
    summary: `${titleService} - ${String(booking.customer_name)}`,
    description: lines.join("\n"),
    location,
    startAt,
    endAt,
    reminderMinutes: reminderMinutes(settings?.reminder_minutes),
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return json({ error: "Metode tidak didukung." }, 405);

  return handle(async () => {
    const sb = serviceClient();
    await requireAdmin(req, sb);

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body.action !== "string") return json({ error: "Permintaan tidak valid." }, 400);

    if (body.action === "busy") {
      const { fromDate, toDate } = body;
      if (!isDateKey(fromDate) || !isDateKey(toDate) || toDate < fromDate) {
        return json({ error: "Rentang tanggal tidak valid." }, 400);
      }
      if (addDays(fromDate, 120) < toDate) {
        return json({ error: "Rentang tanggal maksimal 120 hari." }, 400);
      }
      const cfg = await loadGoogleConfig(sb);
      try {
        const events = await googleFreeBusy(
          cfg,
          localDateTimeToIso(fromDate, "00:00"),
          localDateTimeToIso(addDays(toDate, 1), "00:00"),
        );
        return json({ events });
      } catch (err) {
        throw new HttpError(502, err instanceof Error ? err.message : "Gagal membaca Google Calendar.");
      }
    }

    if (body.action === "sync") {
      if (typeof body.bookingId !== "string" || !UUID_RE.test(body.bookingId)) {
        return json({ error: "Booking tidak ditemukan." }, 400);
      }
      const { data: bookingRow, error } = await sb.from("bookings").select("*").eq("id", body.bookingId).maybeSingle();
      if (error) throw error;
      if (!bookingRow) return json({ error: "Booking tidak ditemukan." }, 404);
      const booking = bookingRow as Row;
      const previousEventId =
        typeof booking.google_event_id === "string" && booking.google_event_id ? booking.google_event_id : null;

      if (booking.status !== "confirmed" && booking.status !== "completed") {
        if (!previousEventId) {
          return json({ googleEventId: null, status: "not_synced" });
        }
        try {
          const cfg = await loadGoogleConfig(sb);
          await googleDeleteEvent(cfg, previousEventId);
          const { error: clearError } = await sb
            .from("bookings")
            .update({
              google_event_id: null,
              calendar_sync_status: "not_synced",
              calendar_sync_error: null,
              updated_at: new Date().toISOString(),
            })
            .eq("id", booking.id);
          if (clearError) throw clearError;
          return json({ googleEventId: null, status: "not_synced" });
        } catch (deleteError) {
          const message = deleteError instanceof Error ? deleteError.message : "Gagal menghapus acara Google Calendar.";
          await sb
            .from("bookings")
            .update({
              calendar_sync_status: "failed",
              calendar_sync_error: message.slice(0, 500),
              updated_at: new Date().toISOString(),
            })
            .eq("id", booking.id);
          return json({ googleEventId: previousEventId, status: "failed", error: message });
        }
      }

      const cfg = await loadGoogleConfig(sb);
      const { data: settingsRow } = await sb.from("settings").select("*").eq("id", 1).maybeSingle();
      const event = buildEvent(booking, (settingsRow as Row | null) ?? null);

      try {
        let eventId: string | null = previousEventId;
        if (previousEventId) {
          // If the owner deleted the event in Google Calendar, recreate it so the phone reminder returns.
          const updated = await googleUpdateEvent(cfg, previousEventId, event);
          if (updated === "missing") eventId = await googleInsertEvent(cfg, event);
        } else {
          eventId = await googleInsertEvent(cfg, event);
        }
        const { error: updateError } = await sb
          .from("bookings")
          .update({
            google_event_id: eventId,
            calendar_sync_status: "synced",
            calendar_sync_error: null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", booking.id);
        if (updateError) throw updateError;
        return json({ googleEventId: eventId, status: "synced" });
      } catch (syncError) {
        const message = syncError instanceof Error ? syncError.message : "Gagal sinkron ke Google Calendar.";
        await sb
          .from("bookings")
          .update({
            calendar_sync_status: "failed",
            calendar_sync_error: message.slice(0, 500),
            updated_at: new Date().toISOString(),
          })
          .eq("id", booking.id);
        return json({ googleEventId: previousEventId, status: "failed", error: message });
      }
    }

    return json({ error: "Aksi tidak dikenal." }, 400);
  });
});
