"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import listPlugin from "@fullcalendar/list";
import interactionPlugin from "@fullcalendar/interaction";
import type { DateSelectArg, EventClickArg, EventInput } from "@fullcalendar/core";
import { CalendarDays, Clock, RefreshCw, Sparkles } from "lucide-react";
import { useAdmin } from "@/components/admin/AdminShell";
import { BookingStatusBadge } from "@/components/admin/StatusBadges";
import { HintBanner } from "@/components/admin/AdminKit";
import { Badge, Button, Card, PageHeader, useAction } from "@/components/ui";
import { backend } from "@/lib/data";
import { holdsSlot } from "@/lib/booking";
import { addMinutes, formatDateID, formatTimeRange, minutesFromTime, timeFromMinutes, toDateKey, toTimeKey, todayDateKey, weekdayOfDate } from "@/lib/time";
import type { Booking, GoogleBusyEvent, TimeBlock, WeeklyHour } from "@/lib/types";

const STATUS_COLOR: Record<string, string> = {
  pending_payment: "#f59e0b",
  awaiting_verification: "#0ea5e9",
  confirmed: "#10b981",
  completed: "#0b1b3f",
  cancelled: "#94a3b8",
  expired: "#94a3b8",
  rejected: "#fb7185",
};

/** Converts an instant to a floating WITA wall-clock string for FullCalendar. */
function fcWall(iso: string): string {
  return `${toDateKey(iso)}T${toTimeKey(iso)}:00`;
}

function byTimeRange(startAt: string, endAt: string): { start: string; end: string; minutes: number } {
  return { start: fcWall(startAt), end: fcWall(endAt), minutes: minutesFromTime(toTimeKey(endAt)) };
}

const DAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

export default function AdminCalendarPage() {
  const { snapshot, reload } = useAdmin();
  const router = useRouter();
  const calendarRef = useRef<FullCalendar>(null);
  const { busy, run, show } = useAction();
  const [selectedDate, setSelectedDate] = useState(() => todayDateKey());
  const [googleBusy, setGoogleBusy] = useState<GoogleBusyEvent[]>([]);
  const [busyLoading, setBusyLoading] = useState(false);
  const [busyError, setBusyError] = useState<string | null>(null);
  const [nowIso, setNowIso] = useState(() => new Date().toISOString());

  useEffect(() => {
    setNowIso(new Date().toISOString());
    if (snapshot) setGoogleBusy(snapshot.googleBusy);
  }, [snapshot]);

  const fetchBusy = useCallback((fromDate: string, toDate: string) => {
    setBusyLoading(true);
    backend
      .getGoogleBusy(fromDate, toDate)
      .then((events) => {
        setGoogleBusy(events);
        setBusyError(null);
      })
      .catch((err: unknown) => {
        setBusyError(err instanceof Error ? err.message : "Gagal membaca jadwal sibuk Google Calendar.");
      })
      .finally(() => setBusyLoading(false));
  }, []);

  const events: EventInput[] = useMemo(() => {
    if (!snapshot) return [];
    const list: EventInput[] = [];
    for (const booking of snapshot.bookings) {
      if (!holdsSlot(booking, nowIso)) continue;
      const start = byTimeRange(booking.startAt, addMinutes(booking.endAt, booking.bufferMinutes));
      list.push({
        id: `booking-${booking.id}`,
        title: `${booking.customerName} · ${booking.serviceName}`,
        start: start.start,
        end: start.end,
        backgroundColor: STATUS_COLOR[booking.status] ?? "#0ea5e9",
        textColor: booking.status === "pending_payment" ? "#0b1b3f" : "#ffffff",
        extendedProps: { kind: "booking", bookingId: booking.id, code: booking.code },
      });
    }
    for (const block of snapshot.timeBlocks) {
      list.push({
        id: `block-${block.id}`,
        title: `Blokir: ${block.reason || "Jadwal pribadi"}`,
        start: fcWall(block.startAt),
        end: fcWall(block.endAt),
        backgroundColor: "#64748b",
        textColor: "#ffffff",
        extendedProps: { kind: "block" },
      });
    }
    for (const [index, event] of googleBusy.entries()) {
      list.push({
        id: `google-${index}`,
        title: `Google: ${event.title || "Sibuk"}`,
        start: fcWall(event.startAt),
        end: fcWall(event.endAt),
        backgroundColor: "#f1f5f9",
        textColor: "#475569",
        borderColor: "#cbd5e1",
        classNames: ["fc-google-busy"],
        extendedProps: { kind: "google" },
      });
    }
    return list;
  }, [snapshot, googleBusy, nowIso]);

  const businessHours = useMemo(() => {
    const hours: WeeklyHour[] = snapshot?.weeklyHours ?? [];
    const open = hours.filter((h) => h.isOpen);
    if (open.length === 0) return false;
    return open.map((h) => ({
      daysOfWeek: [h.weekday],
      startTime: h.openTime,
      endTime: h.closeTime,
    }));
  }, [snapshot]);

  const syncAll = async () => {
    if (!snapshot) return;
    const candidates = snapshot.bookings.filter(
      (b) => (b.status === "confirmed" || b.status === "completed") && b.calendarSyncStatus !== "synced",
    );
    if (candidates.length === 0) {
      show("Semua booking terkonfirmasi dan selesai sudah tersinkron.", "info");
      return;
    }
    await run(
      "syncAll",
      async () => {
        let ok = 0;
        let failed = 0;
        for (const booking of candidates) {
          try {
            const result = await backend.syncBookingCalendar(booking.id);
            if (result.status === "synced") ok += 1;
            else failed += 1;
          } catch {
            failed += 1;
          }
        }
        await reload();
        show(
          failed === 0
            ? `${ok} booking berhasil disinkronkan ke Google Calendar.`
            : `${ok} berhasil, ${failed} gagal disinkronkan. Cek detail tiap booking.`,
          failed === 0 ? "success" : "info",
        );
      },
    );
  };

  if (!snapshot) return null;

  const pendingSync = snapshot.bookings.filter(
    (b) => (b.status === "confirmed" || b.status === "completed") && b.calendarSyncStatus !== "synced",
  ).length;

  const onEventClick = (arg: EventClickArg) => {
    const kind = arg.event.extendedProps.kind as string;
    const bookingId = arg.event.extendedProps.bookingId as string | undefined;
    if (kind === "booking" && bookingId) {
      router.push(`/admin/booking?q=${encodeURIComponent(bookingId)}`);
      return;
    }
    if (arg.event.start) setSelectedDate(toDateKey(arg.event.start));
  };

  const onSelect = (arg: DateSelectArg) => {
    setSelectedDate(toDateKey(arg.start));
    calendarRef.current?.getApi().unselect();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Kalender"
        description="Jadwal terisi dan kosong dalam satu tampilan, termasuk jadwal pribadi dari Google Calendar owner."
        actions={
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const api = calendarRef.current?.getApi();
                if (api) {
                  const start = toDateKey(api.view.activeStart);
                  const end = toDateKey(api.view.activeEnd);
                  fetchBusy(start, end);
                }
                reload().catch(() => undefined);
              }}
              loading={busyLoading}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Muat ulang
            </Button>
            <Button size="sm" variant="dark" onClick={syncAll} loading={busy === "syncAll"}>
              <RefreshCw className="h-3.5 w-3.5" />
              Sinkron kalender{pendingSync > 0 ? ` (${pendingSync})` : ""}
            </Button>
          </>
        }
      />

      {busyError ? (
        <HintBanner tone="sun">
          Jadwal sibuk Google Calendar tidak bisa dimuat: {busyError}. Booking dan blokir lokal tetap tampil. Periksa
          pengaturan Google Calendar di menu Pengaturan dan deploy Edge Function sync-calendar.
        </HintBanner>
      ) : null}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-semibold text-ink-2">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLOR.pending_payment }} /> Menunggu pembayaran</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLOR.awaiting_verification }} /> Menunggu verifikasi</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLOR.confirmed }} /> Terkonfirmasi</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLOR.completed }} /> Selesai</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-slate-500" /> Blokir manual</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full border border-slate-300 bg-slate-100" /> Sibuk Google Calendar</span>
        <span className="inline-flex items-center gap-1.5 text-muted"><span className="h-2.5 w-2.5 rounded-sm bg-sky-50 ring-1 ring-sky-200" /> Di luar jam operasional</span>
      </div>

      <div className="grid gap-5 xl:grid-cols-12">
        <Card className="overflow-hidden p-2.5 sm:p-4 xl:col-span-8">
          <FullCalendar
            ref={calendarRef}
            plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
            initialView="timeGridWeek"
            initialDate={selectedDate}
            headerToolbar={{
              left: "prev,next today",
              center: "title",
              right: "dayGridMonth,timeGridWeek,timeGridDay,listWeek",
            }}
            buttonText={{ today: "Hari ini", month: "Bulan", week: "Minggu", day: "Hari", list: "Agenda" }}
            locale="id"
            firstDay={1}
            height="auto"
            nowIndicator
            selectable
            selectMirror
            dayMaxEvents={3}
            allDaySlot={false}
            slotMinTime="05:00:00"
            slotMaxTime="23:00:00"
            slotDuration="00:30:00"
            snapDuration="00:15:00"
            scrollTime="07:00:00"
            businessHours={businessHours}
            events={events}
            eventClick={onEventClick}
            select={onSelect}
            dateClick={(arg) => setSelectedDate(arg.dateStr.slice(0, 10))}
            datesSet={(arg) => {
              const from = arg.startStr.slice(0, 10);
              const to = arg.endStr.slice(0, 10);
              fetchBusy(from, to);
            }}
          />
        </Card>

        <DayPanel
          className="xl:col-span-4"
          date={selectedDate}
          snapshot={snapshot}
          googleBusy={googleBusy}
          nowIso={nowIso}
          busyLoading={busyLoading}
          onSelectDate={setSelectedDate}
        />
      </div>
    </div>
  );
}

function DayPanel({
  date,
  snapshot,
  googleBusy,
  nowIso,
  busyLoading,
  onSelectDate,
  className,
}: {
  date: string;
  snapshot: NonNullable<ReturnType<typeof useAdmin>["snapshot"]>;
  googleBusy: GoogleBusyEvent[];
  nowIso: string;
  busyLoading: boolean;
  onSelectDate: (date: string) => void;
  className?: string;
}) {
  const weekday = weekdayOfDate(date);
  const schedule = snapshot.weeklyHours.find((h) => h.weekday === weekday);

  const dayBookings = snapshot.bookings
    .filter((b) => toDateKey(b.startAt) === date && holdsSlot(b, nowIso))
    .sort((a, b) => a.startAt.localeCompare(b.startAt));
  const dayBlocks = snapshot.timeBlocks
    .filter((b) => toDateKey(b.startAt) === date)
    .sort((a, b) => a.startAt.localeCompare(b.startAt));
  const dayGoogle = googleBusy
    .filter((g) => toDateKey(g.startAt) === date)
    .sort((a, b) => a.startAt.localeCompare(b.startAt));

  const freeWindows = useMemo(() => {
    if (!schedule || !schedule.isOpen) return [] as Array<{ start: string; end: string }>;
    const open = minutesFromTime(schedule.openTime);
    const close = minutesFromTime(schedule.closeTime);
    const intervals: Array<{ start: number; end: number }> = [];
    const toMin = (iso: string) => {
      const day = toDateKey(iso);
      const m = minutesFromTime(toTimeKey(iso));
      return day < date ? -Infinity : day > date ? Infinity : m;
    };
    for (const b of dayBookings) {
      intervals.push({ start: toMin(b.startAt), end: toMin(addMinutes(b.endAt, b.bufferMinutes)) });
    }
    for (const b of dayBlocks) intervals.push({ start: toMin(b.startAt), end: toMin(b.endAt) });
    for (const g of dayGoogle) intervals.push({ start: toMin(g.startAt), end: toMin(g.endAt) });
    const clipped = intervals
      .map((i) => ({ start: Math.max(open, i.start), end: Math.min(close, i.end) }))
      .filter((i) => i.end > i.start)
      .sort((a, b) => a.start - b.start);
    const windows: Array<{ start: string; end: string }> = [];
    let cursor = open;
    for (const interval of clipped) {
      if (interval.start > cursor) windows.push({ start: timeFromMinutes(cursor), end: timeFromMinutes(interval.start) });
      cursor = Math.max(cursor, interval.end);
    }
    if (cursor < close) windows.push({ start: timeFromMinutes(cursor), end: timeFromMinutes(close) });
    return windows;
  }, [schedule, dayBookings, dayBlocks, dayGoogle, date]);

  const shiftDate = (delta: number) => {
    const [y, m, d] = date.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + delta));
    onSelectDate(dt.toISOString().slice(0, 10));
  };

  return (
    <div className={`space-y-4 ${className ?? ""}`}>
      <Card className="p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="eyebrow">
              <CalendarDays className="h-3.5 w-3.5" />
              Jadwal tanggal
            </p>
            <p className="mt-1 font-display text-xl leading-tight font-semibold text-ink">
              {formatDateID(date, { weekday: "long", day: "numeric", month: "long" })}
            </p>
          </div>
          <div className="flex gap-1.5">
            <Button size="sm" variant="outline" onClick={() => shiftDate(-1)} aria-label="Hari sebelumnya">
              ‹
            </Button>
            <Button size="sm" variant="outline" onClick={() => onSelectDate(todayDateKey())}>
              Hari ini
            </Button>
            <Button size="sm" variant="outline" onClick={() => shiftDate(1)} aria-label="Hari berikutnya">
              ›
            </Button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          {!schedule || !schedule.isOpen ? (
            <Badge tone="neutral">Tutup</Badge>
          ) : (
            <Badge tone="mint">
              <Clock className="h-3 w-3" />
              Buka {schedule.openTime}–{schedule.closeTime} WITA
            </Badge>
          )}
          {busyLoading ? <span className="text-muted">Memuat jadwal Google…</span> : null}
        </div>

        <div className="mt-4">
          <p className="text-[0.68rem] font-bold tracking-wider text-muted uppercase">Jam kosong</p>
          {!schedule || !schedule.isOpen ? (
            <p className="mt-1.5 text-xs text-muted">Tutup pada hari ini.</p>
          ) : freeWindows.length === 0 ? (
            <p className="mt-1.5 text-xs text-muted">Tidak ada jam kosong pada jam operasional.</p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {freeWindows.map((w) => (
                <span key={`${w.start}-${w.end}`} className="rounded-full bg-emerald-50 px-2.5 py-1 text-[0.72rem] font-bold text-emerald-700">
                  {w.start}–{w.end}
                </span>
              ))}
            </div>
          )}
          <p className="mt-2 text-[0.68rem] leading-relaxed text-muted">
            Jam kosong dihitung dari jam operasional dikurangi booking aktif (termasuk jeda bersih), blokir manual, dan
            jadwal sibuk Google Calendar. Saat klien booking, ketersediaan dihitung per durasi layanan.
          </p>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-line/70 px-4 py-3">
          <p className="text-sm font-bold text-ink">Terisi ({dayBookings.length + dayBlocks.length + dayGoogle.length})</p>
        </div>
        {dayBookings.length + dayBlocks.length + dayGoogle.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-muted">Belum ada jadwal terisi di tanggal ini.</p>
        ) : (
          <ul className="divide-y divide-line/70">
            {dayBookings.map((booking) => (
              <BookingLine key={booking.id} booking={booking} />
            ))}
            {dayBlocks.map((block) => (
              <BlockLine key={block.id} block={block} />
            ))}
            {dayGoogle.map((event, index) => (
              <li key={`g-${index}`} className="flex items-center gap-2.5 px-4 py-2.5 text-xs">
                <span className="h-2 w-2 shrink-0 rounded-full bg-slate-400" />
                <span className="w-[6.6rem] shrink-0 font-mono text-[0.7rem] font-semibold text-muted">
                  {toTimeKey(event.startAt)}–{toTimeKey(event.endAt)}
                </span>
                <span className="min-w-0 flex-1 truncate font-semibold text-ink-2">Google: {event.title || "Sibuk"}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {dayBookings.some((b) => b.status === "confirmed") ? (
        <HintBanner tone="sky">
          <span className="inline-flex items-center gap-1.5 font-bold">
            <Sparkles className="h-3.5 w-3.5" />
            Pengingat
          </span>{" "}
          Booking terkonfirmasi yang sudah disinkronkan akan memunculkan pengingat popup di Google Calendar HP owner: 1
          hari dan 2 jam sebelum acara.
        </HintBanner>
      ) : null}
    </div>
  );
}

function BookingLine({ booking }: { booking: Booking }) {
  const router = useRouter();
  return (
    <li>
      <button
        type="button"
        onClick={() => router.push(`/admin/booking?q=${encodeURIComponent(booking.id)}`)}
        className="flex w-full items-start gap-2.5 px-4 py-3 text-left transition hover:bg-ice"
      >
        <span className="mt-1 h-2 w-2 shrink-0 rounded-full" style={{ background: STATUS_COLOR[booking.status] ?? "#0ea5e9" }} />
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-bold text-ink">
            {toTimeKey(booking.startAt)}–{toTimeKey(booking.endAt)} · {booking.customerName}
          </span>
          <span className="mt-0.5 block truncate text-[0.72rem] text-muted">{booking.serviceName}</span>
          <span className="mt-1 block">
            <BookingStatusBadge status={booking.status} />
          </span>
        </span>
      </button>
    </li>
  );
}

function BlockLine({ block }: { block: TimeBlock }) {
  return (
    <li className="flex items-start gap-2.5 px-4 py-2.5 text-xs">
      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-slate-500" />
      <span className="min-w-0 flex-1">
        <span className="block font-bold text-ink">
          {toTimeKey(block.startAt)}–{toTimeKey(block.endAt)} · Blokir
        </span>
        <span className="mt-0.5 block truncate text-[0.72rem] text-muted">{block.reason || "Jadwal pribadi"}</span>
      </span>
    </li>
  );
}
