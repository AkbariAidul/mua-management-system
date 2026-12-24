// Public availability endpoint: DB busy + time blocks + Google free/busy, then slot generation.
// Request: { serviceId, quoteToken?, fromDate, days, hours? } -> Response: { days: DayAvailability[] }

import { handle, json, preflight } from "../_shared/http.ts";
import { serviceClient } from "../_shared/supabase.ts";
import { addDays, addMinutes, isDateKey, localDateTimeToIso } from "../_shared/wita.ts";
import { getRangeAvailability, type BusyInterval, type SlotService, type WeeklyHour } from "../_shared/slots.ts";
import { googleFreeBusy, loadGoogleConfig } from "../_shared/google.ts";

interface AvailabilityBody {
  serviceId?: unknown;
  quoteToken?: unknown;
  fromDate?: unknown;
  days?: unknown;
  hours?: unknown;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return json({ error: "Metode tidak didukung." }, 405);

  return handle(async () => {
    const body = (await req.json().catch(() => null)) as AvailabilityBody | null;
    if (!body || typeof body.serviceId !== "string" || !isDateKey(body.fromDate)) {
      return json({ error: "Permintaan jadwal tidak valid." }, 400);
    }
    const sb = serviceClient();

    const { data: service, error: serviceError } = await sb
      .from("services")
      .select("*")
      .eq("id", body.serviceId)
      .maybeSingle();
    if (serviceError) throw serviceError;
    const quoteToken = typeof body.quoteToken === "string" && body.quoteToken ? body.quoteToken : null;
    if (!service || !service.is_active || (!service.is_public && service.quote_token !== quoteToken)) {
      return json({ error: "Layanan tidak ditemukan atau sudah tidak aktif." }, 400);
    }

    const days = Math.min(31, Math.max(1, Math.round(Number(body.days) || 1)));
    const fromDate = body.fromDate;
    const rangeStart = localDateTimeToIso(fromDate, "00:00");
    const rangeEnd = localDateTimeToIso(addDays(fromDate, days), "00:00");
    // Buffers can push a booking that ended before rangeStart into the range.
    const queryStart = addMinutes(rangeStart, -24 * 60);

    const [hoursRes, bookingsRes, blocksRes] = await Promise.all([
      sb.from("weekly_hours").select("*").order("weekday"),
      sb
        .from("bookings")
        .select("start_at,end_at,buffer_minutes,status,hold_expires_at")
        .in("status", ["pending_payment", "awaiting_verification", "confirmed", "completed"])
        .lt("start_at", rangeEnd)
        .gt("end_at", queryStart),
      sb.from("time_blocks").select("start_at,end_at").lt("start_at", rangeEnd).gt("end_at", queryStart),
    ]);
    if (hoursRes.error) throw hoursRes.error;
    if (bookingsRes.error) throw bookingsRes.error;
    if (blocksRes.error) throw blocksRes.error;

    const now = new Date();
    const nowMs = now.getTime();
    const busy: BusyInterval[] = [];

    for (const b of bookingsRes.data ?? []) {
      const status = String(b.status);
      const holds =
        status === "confirmed" ||
        status === "completed" ||
        status === "awaiting_verification" ||
        (status === "pending_payment" &&
          typeof b.hold_expires_at === "string" &&
          new Date(b.hold_expires_at).getTime() > nowMs);
      if (!holds) continue;
      busy.push({
        startAt: new Date(String(b.start_at)).toISOString(),
        endAt: addMinutes(new Date(String(b.end_at)).toISOString(), Number(b.buffer_minutes) || 0),
      });
    }
    for (const block of blocksRes.data ?? []) {
      busy.push({
        startAt: new Date(String(block.start_at)).toISOString(),
        endAt: new Date(String(block.end_at)).toISOString(),
      });
    }

    // Google Calendar is best-effort here: the in-app schedule stays usable if Google is unreachable.
    try {
      const cfg = await loadGoogleConfig(sb);
      const googleBusy = await googleFreeBusy(cfg, rangeStart, rangeEnd);
      for (const item of googleBusy) busy.push({ startAt: item.startAt, endAt: item.endAt });
    } catch (err) {
      console.warn("Google freeBusy dilewati:", err instanceof Error ? err.message : err);
    }

    const weeklyHours: WeeklyHour[] = (hoursRes.data ?? []).map((h) => ({
      weekday: Number(h.weekday),
      isOpen: h.is_open === true,
      openTime: String(h.open_time).slice(0, 5),
      closeTime: String(h.close_time).slice(0, 5),
    }));

    const slotService: SlotService = {
      mode: service.mode === "hourly" ? "hourly" : "session",
      durationMinutes: Number(service.duration_minutes) || 60,
      minHours: Number(service.min_hours) || 1,
      bufferMinutes: Number(service.buffer_minutes) || 0,
    };
    const hours = typeof body.hours === "number" && Number.isFinite(body.hours) ? Math.round(body.hours) : null;

    try {
      const result = getRangeAvailability({
        fromDate,
        days,
        service: slotService,
        hours,
        weeklyHours,
        busy,
        now,
      });
      return json({ days: result });
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : "Durasi tidak valid." }, 400);
    }
  });
});
