export const TZ = "Asia/Makassar";
export const TZ_LABEL = "WITA";
const WITA_OFFSET = "+08:00";

const pad = (n: number) => String(n).padStart(2, "0");

export function isDateKey(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Converts an instant to YYYY-MM-DD in WITA. Date-only strings pass through. */
export function toDateKey(value: string | Date): string {
  if (typeof value === "string" && isDateKey(value)) return value;
  const date = typeof value === "string" ? new Date(value) : value;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function toTimeKey(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("hour")}:${get("minute")}`;
}

export function toClockKey(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("hour")}:${get("minute")}:${get("second")}`;
}

/** Combines WITA date and HH:mm into an ISO UTC timestamp. */
export function localDateTimeToIso(dateKey: string, time: string): string {
  const normalized = time.length === 5 ? time : time.slice(0, 5);
  return new Date(`${dateKey}T${normalized}:00${WITA_OFFSET}`).toISOString();
}

export function addMinutes(iso: string, minutes: number): string {
  return new Date(new Date(iso).getTime() + minutes * 60_000).toISOString();
}

/** Calendar-day arithmetic on YYYY-MM-DD. */
export function addDays(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export function todayDateKey(now: Date = new Date()): string {
  return toDateKey(now);
}

export function nowIso(now: Date = new Date()): string {
  return now.toISOString();
}

/** Weekday for a WITA calendar date, 0 = Sunday. */
export function weekdayOfDate(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 4)).getUTCDay();
}

export function minutesFromTime(time: string): number {
  const [h, m] = time.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
}

export function timeFromMinutes(minutes: number): string {
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

export function formatDateID(value: string, opts?: Intl.DateTimeFormatOptions): string {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T12:00:00${WITA_OFFSET}`)
    : new Date(value);
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: TZ,
    day: "numeric",
    month: "long",
    year: "numeric",
    ...opts,
  }).format(date);
}

export function formatDateShort(value: string): string {
  return formatDateID(value, { weekday: "short", day: "numeric", month: "short" });
}

export function formatDateNumeric(value: string): string {
  return formatDateID(value, { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function formatTimeID(iso: string): string {
  return toTimeKey(iso);
}

export function formatDateTimeID(iso: string): string {
  return `${formatDateShort(iso)}, ${toTimeKey(iso)} ${TZ_LABEL}`;
}

export function formatTimeRange(startIso: string, endIso: string): string {
  return `${toTimeKey(startIso)} sampai ${toTimeKey(endIso)} ${TZ_LABEL}`;
}

export function formatDateRangeLong(startIso: string, endIso: string): string {
  return `${formatDateID(startIso, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}, ${formatTimeRange(startIso, endIso)}`;
}

export function monthKey(dateKey: string): string {
  return dateKey.slice(0, 7);
}

export function monthLabel(period: string): string {
  const [y, m] = period.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, 1)),
  );
}

export function nextMonths(count: number, from: Date = new Date()): string[] {
  const start = toDateKey(from);
  const [y, m] = start.split("-").map(Number);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 + i, 1));
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
  });
}

export function previousPeriod(period: string): string {
  const [y, m] = period.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 2, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

export function periodBounds(period: string): { from: string; to: string } {
  const [y, m] = period.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${period}-01`, to: `${period}-${pad(lastDay)}` };
}

export function isOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return new Date(aStart).getTime() < new Date(bEnd).getTime() && new Date(aEnd).getTime() > new Date(bStart).getTime();
}
