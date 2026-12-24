// Slot generation for availability (mirrors src/lib/booking.ts).

import {
  addDays,
  addMinutes,
  isOverlap,
  localDateTimeToIso,
  minutesFromTime,
  timeFromMinutes,
  weekdayOfDate,
} from "./wita.ts";

export const SLOT_STEP_MINUTES = 30;
export const MAX_HOURLY_HOURS = 8;

export interface WeeklyHour {
  weekday: number;
  isOpen: boolean;
  openTime: string;
  closeTime: string;
}

export interface BusyInterval {
  startAt: string;
  endAt: string;
}

export interface SlotService {
  mode: "hourly" | "session";
  durationMinutes: number;
  minHours: number;
  bufferMinutes: number;
}

export interface DaySlot {
  startAt: string;
  endAt: string;
  label: string;
}

export interface DayAvailability {
  date: string;
  isOpen: boolean;
  slots: DaySlot[];
  reason?: string;
}

export function resolveHours(service: Pick<SlotService, "mode" | "minHours">, hours?: number | null): number | null {
  if (service.mode === "session") return null;
  const value = hours ?? service.minHours;
  if (!Number.isInteger(value) || (value as number) < service.minHours || (value as number) > MAX_HOURLY_HOURS) {
    throw new Error(`Durasi per jam harus ${service.minHours} sampai ${MAX_HOURLY_HOURS} jam.`);
  }
  return value as number;
}

function generateStartTimes(params: {
  openTime: string;
  closeTime: string;
  durationMinutes: number;
  bufferMinutes: number;
}): string[] {
  const step = SLOT_STEP_MINUTES;
  const open = minutesFromTime(params.openTime);
  const close = minutesFromTime(params.closeTime);
  const need = params.durationMinutes + params.bufferMinutes;
  const times: string[] = [];
  for (let minute = Math.ceil(open / step) * step; minute + need <= close; minute += step) {
    times.push(timeFromMinutes(minute));
  }
  return times;
}

function getDayAvailability(params: {
  date: string;
  service: SlotService;
  hours: number | null;
  weeklyHours: WeeklyHour[];
  busy: BusyInterval[];
  now: Date;
}): DayAvailability {
  const weekday = weekdayOfDate(params.date);
  const schedule = params.weeklyHours.find((w) => w.weekday === weekday);
  if (!schedule || !schedule.isOpen) {
    return { date: params.date, isOpen: false, slots: [], reason: "Tutup" };
  }
  const duration = params.service.mode === "hourly" ? (resolveHours(params.service, params.hours) as number) * 60 : params.service.durationMinutes;
  const labels = generateStartTimes({
    openTime: schedule.openTime,
    closeTime: schedule.closeTime,
    durationMinutes: duration,
    bufferMinutes: params.service.bufferMinutes,
  });
  const slots: DaySlot[] = [];
  for (const label of labels) {
    const startAt = localDateTimeToIso(params.date, label);
    const endAt = addMinutes(startAt, duration);
    const occupiedEnd = addMinutes(endAt, params.service.bufferMinutes);
    if (new Date(startAt).getTime() <= params.now.getTime()) continue;
    if (params.busy.some((b) => isOverlap(startAt, occupiedEnd, b.startAt, b.endAt))) continue;
    slots.push({ startAt, endAt, label });
  }
  return { date: params.date, isOpen: true, slots };
}

export function getRangeAvailability(params: {
  fromDate: string;
  days: number;
  service: SlotService;
  hours?: number | null;
  weeklyHours: WeeklyHour[];
  busy: BusyInterval[];
  now?: Date;
}): DayAvailability[] {
  const now = params.now ?? new Date();
  const resolvedHours = resolveHours(params.service, params.hours);
  return Array.from({ length: params.days }, (_, index) =>
    getDayAvailability({
      date: addDays(params.fromDate, index),
      service: params.service,
      hours: resolvedHours,
      weeklyHours: params.weeklyHours,
      busy: params.busy,
      now,
    }),
  );
}
