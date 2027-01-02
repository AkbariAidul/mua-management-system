import {
  addMinutes,
  addDays,
  isOverlap,
  localDateTimeToIso,
  minutesFromTime,
  timeFromMinutes,
  toDateKey,
  todayDateKey,
  weekdayOfDate,
} from "./time";
import type {
  Booking,
  BookingLocationType,
  BookingStatus,
  DayAvailability,
  GoogleBusyEvent,
  PaymentMethod,
  PaymentOption,
  PaymentStatus,
  Service,
  TimeBlock,
  Voucher,
  WeeklyHour,
} from "./types";

export const SLOT_STEP_MINUTES = 30;
export const MAX_HOURLY_HOURS = 8;
export const DEFAULT_DP_PERCENT = 30;
export const DEFAULT_HOLD_MINUTES = 60;

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  pending_payment: "Menunggu pembayaran",
  awaiting_verification: "Menunggu verifikasi",
  confirmed: "Terkonfirmasi",
  completed: "Selesai",
  cancelled: "Dibatalkan",
  expired: "Kedaluwarsa",
  rejected: "Ditolak",
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  unpaid: "Belum bayar",
  awaiting_verification: "Cek bukti bayar",
  dp_paid: "DP terbayar",
  paid: "Lunas",
};

export const BOOKING_LOCATION_LABEL: Record<BookingLocationType, string> = {
  studio: "Di studio",
  onsite: "Onsite",
};

export interface BookingLocationInput {
  locationType?: string | null;
  eventAddress?: string | null;
  eventMapsUrl?: string | null;
  peopleCount?: number | string | null;
}

export interface NormalizedBookingLocation {
  locationType: BookingLocationType;
  eventAddress: string;
  eventMapsUrl: string;
  peopleCount: number;
}

export function parsePeopleCount(value: number | string | null | undefined): number {
  const raw = typeof value === "string" ? value.trim() : value;
  if (raw === null || raw === undefined || raw === "") {
    throw new Error("Jumlah orang wajib diisi, bilangan bulat 1 sampai 100.");
  }
  const count = Number(raw);
  if (!Number.isInteger(count) || count < 1 || count > 100) {
    throw new Error("Jumlah orang harus bilangan bulat 1 sampai 100.");
  }
  return count;
}

/** Validates operational booking fields. Studio bookings clear the onsite address. */
export function normalizeBookingLocation(input: BookingLocationInput): NormalizedBookingLocation {
  const locationType: BookingLocationType = input.locationType === "onsite" ? "onsite" : "studio";
  const rawAddress = (input.eventAddress ?? "").trim();
  const rawMaps = (input.eventMapsUrl ?? "").trim();
  if (rawAddress.length > 300) throw new Error("Alamat lokasi maksimal 300 karakter.");
  if (locationType === "onsite" && rawAddress.length < 5) {
    throw new Error("Alamat lokasi onsite wajib diisi minimal 5 karakter.");
  }
  const mapsError = mapsUrlError(rawMaps);
  if (mapsError) throw new Error(mapsError);
  const peopleCount = parsePeopleCount(input.peopleCount);
  return {
    locationType,
    eventAddress: locationType === "onsite" ? rawAddress : "",
    eventMapsUrl: rawMaps,
    peopleCount,
  };
}

export function formatStudioAddress(settings?: { address?: string; city?: string } | null): string {
  const address = (settings?.address ?? "").trim();
  const city = (settings?.city ?? "").trim();
  if (!address) return city;
  if (!city || address.toLowerCase().includes(city.toLowerCase())) return address;
  return `${address}, ${city}`;
}

export function googleMapsSearchUrl(query: string): string {
  const value = query.trim();
  return value ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(value)}` : "";
}

export function mapsUrlError(input: string): string | null {
  const value = input.trim();
  if (value.length > 500) return "Link Google Maps maksimal 500 karakter.";
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") return null;
  } catch {
    // Fall through to the shared error message.
  }
  return "Link Google Maps harus berupa URL http atau https yang valid.";
}

export function formatBookingLocationText(
  booking: Pick<Booking, "locationType" | "eventAddress" | "eventMapsUrl" | "peopleCount">,
  settings?: { address?: string; city?: string } | null,
): string {
  const base =
    booking.locationType === "onsite"
      ? booking.eventAddress || "Alamat onsite"
      : formatStudioAddress(settings) || "Studio";
  const extra: string[] = [];
  if (booking.locationType === "onsite" && booking.eventMapsUrl) extra.push(booking.eventMapsUrl);
  if (booking.peopleCount) extra.push(`${booking.peopleCount} orang`);
  return extra.length > 0 ? `${base} (${extra.join(", ")})` : base;
}

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  transfer: "Transfer bank",
  qris: "QRIS",
  cash: "Tunai",
};

export function bookingCode(now: Date = new Date()): string {
  const datePart = toDateKey(now).replace(/-/g, "").slice(2);
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 4; i++) {
    suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `ALY-${datePart}-${suffix}`;
}

export function validateServicePricing(service: Pick<Service, "mode" | "price" | "minHours" | "durationMinutes" | "bufferMinutes">): string | null {
  if (!Number.isInteger(service.price) || service.price <= 0) return "Harga harus bilangan bulat rupiah lebih dari 0.";
  if (!Number.isInteger(service.bufferMinutes) || service.bufferMinutes < 0) return "Buffer harus 0 atau kelipatan 30 menit.";
  if (service.bufferMinutes % SLOT_STEP_MINUTES !== 0) return "Buffer harus kelipatan 30 menit.";
  if (service.mode === "session") {
    if (!Number.isInteger(service.durationMinutes) || service.durationMinutes < 30 || service.durationMinutes % 30 !== 0) {
      return "Durasi sesi harus kelipatan 30 menit, minimal 30 menit.";
    }
  } else {
    if (!Number.isInteger(service.minHours) || service.minHours < 1 || service.minHours > MAX_HOURLY_HOURS) {
      return `Minimal jam harus 1 sampai ${MAX_HOURLY_HOURS}.`;
    }
  }
  return null;
}

export function resolveHours(service: Pick<Service, "mode" | "minHours">, hours?: number | null): number | null {
  if (service.mode === "session") return null;
  const value = hours ?? service.minHours;
  if (!Number.isInteger(value) || value < service.minHours || value > MAX_HOURLY_HOURS) {
    throw new Error(`Durasi per jam harus ${service.minHours} sampai ${MAX_HOURLY_HOURS} jam.`);
  }
  return value;
}

export function calculateTotal(
  service: Pick<Service, "mode" | "price" | "minHours">,
  hours: number | null | undefined,
  peopleCount: number,
): number {
  const resolved = resolveHours(service, hours);
  const count = parsePeopleCount(peopleCount);
  const base = service.mode === "hourly" ? service.price * (resolved as number) : service.price;
  return base * count;
}

export function calculateDue(
  total: number,
  option: PaymentOption,
  dpEnabled: boolean,
  dpPercent: number,
): { due: number; remaining: number; appliedDpPercent: number } {
  if (option === "full" || !dpEnabled) {
    return { due: total, remaining: 0, appliedDpPercent: 0 };
  }
  const pct = Math.min(99, Math.max(1, Math.round(dpPercent)));
  const due = Math.round((total * pct) / 100);
  return { due, remaining: total - due, appliedDpPercent: pct };
}

export function normalizeFeeAmount(value: number | string | null | undefined, label: string): number {
  const raw = typeof value === "string" ? value.trim() : value;
  if (raw === null || raw === undefined || raw === "") return 0;
  const amount = Number(raw);
  if (!Number.isInteger(amount) || amount < 0 || amount > 1_000_000_000) {
    throw new Error(`${label} harus bilangan bulat rupiah 0 atau lebih.`);
  }
  return amount;
}

export function voucherDiscountAmount(
  voucher: Pick<Voucher, "discountType" | "value" | "minAmount" | "isActive"> | null | undefined,
  baseTotal: number,
): number {
  if (!voucher || !voucher.isActive) return 0;
  if (baseTotal < Math.max(0, Math.round(voucher.minAmount))) return 0;
  if (voucher.discountType === "percent") {
    const pct = Math.min(100, Math.max(0, Math.round(voucher.value)));
    return Math.round((baseTotal * pct) / 100);
  }
  return Math.min(baseTotal, Math.max(0, Math.round(voucher.value)));
}

export function calculateAdjustedTotal(
  baseTotal: number,
  adjustments: {
    transportFee?: number;
    addonFee?: number;
    manualDiscount?: number;
    voucherDiscount?: number;
  },
): number {
  const extra = Math.max(0, Math.round(adjustments.transportFee ?? 0)) + Math.max(0, Math.round(adjustments.addonFee ?? 0));
  const discount =
    Math.max(0, Math.round(adjustments.manualDiscount ?? 0)) + Math.max(0, Math.round(adjustments.voucherDiscount ?? 0));
  return Math.max(0, baseTotal + extra - discount);
}

export interface BookingPricingSnapshot {
  totalAmount: number;
  amountDue: number;
  corrected: boolean;
}

/**
 * Repairs bookings created before people-aware pricing where the stored total
 * still equals the single-person price.
 */
export function resolveBookingPricing(
  booking: Pick<
    Booking,
    | "serviceMode"
    | "hours"
    | "peopleCount"
    | "totalAmount"
    | "amountDue"
    | "paymentOption"
    | "dpPercent"
    | "transportFee"
    | "addonFee"
    | "manualDiscount"
    | "discountAmount"
  >,
  service: Pick<Service, "mode" | "price" | "minHours"> | null | undefined,
  settings?: { dpEnabled?: boolean; dpPercent?: number } | null,
): BookingPricingSnapshot {
  const persisted = { totalAmount: booking.totalAmount, amountDue: booking.amountDue, corrected: false };
  const people = booking.peopleCount ?? 1;
  if (!service || !Number.isInteger(people) || people <= 1) return persisted;
  const customized =
    (booking.transportFee ?? 0) !== 0 ||
    (booking.addonFee ?? 0) !== 0 ||
    (booking.manualDiscount ?? 0) !== 0 ||
    (booking.discountAmount ?? 0) !== 0;
  if (customized) return persisted;
  let singleTotal: number;
  try {
    singleTotal =
      service.mode === "hourly"
        ? service.price * (resolveHours(service, booking.hours) as number)
        : service.price;
  } catch {
    return persisted;
  }
  const expectedTotal = singleTotal * people;
  if (booking.totalAmount !== singleTotal || expectedTotal === singleTotal) return persisted;
  const dpEnabled = settings?.dpEnabled ?? true;
  const dpPercent = booking.dpPercent > 0 ? booking.dpPercent : (settings?.dpPercent ?? DEFAULT_DP_PERCENT);
  const due = calculateDue(expectedTotal, booking.paymentOption, dpEnabled, dpPercent).due;
  return { totalAmount: expectedTotal, amountDue: due, corrected: true };
}

export function serviceDurationMinutes(service: Pick<Service, "mode" | "durationMinutes" | "minHours">, hours?: number | null): number {
  if (service.mode === "hourly") {
    const resolved = resolveHours(service, hours);
    return (resolved as number) * 60;
  }
  return service.durationMinutes;
}

export function holdsSlot(booking: Pick<Booking, "status" | "holdExpiresAt">, nowIso: string): boolean {
  // A proof waiting for owner verification keeps the slot held until the owner decides.
  if (booking.status === "confirmed" || booking.status === "completed" || booking.status === "awaiting_verification") {
    return true;
  }
  if (booking.status === "pending_payment") {
    return !!booking.holdExpiresAt && new Date(booking.holdExpiresAt).getTime() > new Date(nowIso).getTime();
  }
  return false;
}

/** Generates WITA start times on a fixed grid that finish within business hours. */
export function generateStartTimes(params: {
  openTime: string;
  closeTime: string;
  durationMinutes: number;
  bufferMinutes: number;
  stepMinutes?: number;
}): string[] {
  const step = params.stepMinutes ?? SLOT_STEP_MINUTES;
  const open = minutesFromTime(params.openTime);
  const close = minutesFromTime(params.closeTime);
  const need = params.durationMinutes + params.bufferMinutes;
  const times: string[] = [];
  for (let minute = Math.ceil(open / step) * step; minute + need <= close; minute += step) {
    times.push(timeFromMinutes(minute));
  }
  return times;
}

export interface BusyInterval {
  startAt: string;
  endAt: string;
  kind: "booking" | "block" | "google";
  label?: string;
}

export function collectBusyIntervals(params: {
  bookings: Array<Pick<Booking, "startAt" | "endAt" | "bufferMinutes" | "status" | "holdExpiresAt" | "serviceName">>;
  timeBlocks?: TimeBlock[];
  googleBusy?: GoogleBusyEvent[];
  nowIso: string;
}): BusyInterval[] {
  const intervals: BusyInterval[] = [];
  for (const b of params.bookings) {
    if (!holdsSlot(b, params.nowIso)) continue;
    intervals.push({
      startAt: b.startAt,
      endAt: addMinutes(b.endAt, b.bufferMinutes),
      kind: "booking",
      label: b.serviceName,
    });
  }
  for (const block of params.timeBlocks ?? []) {
    intervals.push({ startAt: block.startAt, endAt: block.endAt, kind: "block", label: block.reason });
  }
  for (const busy of params.googleBusy ?? []) {
    intervals.push({ startAt: busy.startAt, endAt: busy.endAt, kind: "google", label: busy.title });
  }
  return intervals;
}

/** Hides Google busy blocks that are just synced copies of local bookings. */
export function excludeSyncedGoogleBusy(
  busy: GoogleBusyEvent[],
  bookings: Array<Pick<Booking, "startAt" | "endAt" | "status" | "googleEventId">>,
): GoogleBusyEvent[] {
  const ownEvents = new Set(
    bookings
      .filter((booking) => booking.googleEventId && (booking.status === "confirmed" || booking.status === "completed"))
      .map((booking) => `${new Date(booking.startAt).getTime()}|${new Date(booking.endAt).getTime()}`),
  );
  return busy.filter((event) => !ownEvents.has(`${new Date(event.startAt).getTime()}|${new Date(event.endAt).getTime()}`));
}

export function getDayAvailability(params: {
  date: string;
  service: Pick<Service, "mode" | "durationMinutes" | "minHours" | "bufferMinutes">;
  hours?: number | null;
  weeklyHours: WeeklyHour[];
  busy: BusyInterval[];
  now?: Date;
}): DayAvailability {
  const now = params.now ?? new Date();
  const nowIso = now.toISOString();
  const weekday = weekdayOfDate(params.date);
  const schedule = params.weeklyHours.find((w) => w.weekday === weekday);
  if (!schedule || !schedule.isOpen) {
    return { date: params.date, isOpen: false, slots: [], reason: "Tutup" };
  }
  const duration = serviceDurationMinutes(params.service, params.hours);
  const labels = generateStartTimes({
    openTime: schedule.openTime,
    closeTime: schedule.closeTime,
    durationMinutes: duration,
    bufferMinutes: params.service.bufferMinutes,
  });
  const slots = [];
  for (const label of labels) {
    const startAt = localDateTimeToIso(params.date, label);
    const endAt = addMinutes(startAt, duration);
    const occupiedEnd = addMinutes(endAt, params.service.bufferMinutes);
    if (new Date(startAt).getTime() <= now.getTime()) continue;
    const conflict = params.busy.some((b) => isOverlap(startAt, occupiedEnd, b.startAt, b.endAt));
    if (conflict) continue;
    slots.push({ startAt, endAt, label });
  }
  return { date: params.date, isOpen: true, slots };
}

export function getRangeAvailability(params: {
  fromDate: string;
  days: number;
  service: Pick<Service, "mode" | "durationMinutes" | "minHours" | "bufferMinutes">;
  hours?: number | null;
  weeklyHours: WeeklyHour[];
  busy: BusyInterval[];
  now?: Date;
}): DayAvailability[] {
  return Array.from({ length: params.days }, (_, index) =>
    getDayAvailability({
      date: addDays(params.fromDate, index),
      service: params.service,
      hours: params.hours,
      weeklyHours: params.weeklyHours,
      busy: params.busy,
      now: params.now,
    }),
  );
}

/** Returns the derived payment status after a verified payment total changes. */
export function derivePaymentStatus(booking: Pick<Booking, "totalAmount">, amountPaid: number, hasPendingProof: boolean): PaymentStatus {
  if (amountPaid >= booking.totalAmount) return "paid";
  if (amountPaid > 0) return "dp_paid";
  if (hasPendingProof) return "awaiting_verification";
  return "unpaid";
}

export function bookingEndFromDuration(startAt: string, minutes: number): string {
  return addMinutes(startAt, minutes);
}

export function defaultWeekdayHours(): WeeklyHour[] {
  return Array.from({ length: 7 }, (_, weekday) => ({
    weekday,
    isOpen: true,
    openTime: "08:00",
    closeTime: "18:00",
  }));
}

export function defaultDayKey(now: Date = new Date()): string {
  return todayDateKey(now);
}
