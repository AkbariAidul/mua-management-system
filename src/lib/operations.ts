import { formatBookingLocationText } from "./booking";
import { formatDateRangeLong } from "./time";
import { formatIDR, normalizePhone } from "./utils";
import type { AdminData, Booking, CustomerNote, Payment, SiteSettings } from "./types";

export type FollowUpGroup = "unpaid" | "verification" | "reminder" | "remaining" | "review";

export interface FollowUpBuckets {
  unpaid: Booking[];
  verification: Booking[];
  reminder: Booking[];
  remaining: Booking[];
  review: Booking[];
}

export interface CustomerSummary {
  phone: string;
  name: string;
  bookingCount: number;
  totalAmount: number;
  totalPaid: number;
  outstanding: number;
  lastBookingAt: string;
  lastServiceName: string;
  notes: string;
  bookings: Booking[];
}

export function bookingRemaining(booking: Pick<Booking, "totalAmount" | "amountPaid">): number {
  return Math.max(0, booking.totalAmount - booking.amountPaid);
}

export function isReceivable(booking: Booking): boolean {
  return (
    (booking.status === "confirmed" || booking.status === "completed") &&
    bookingRemaining(booking) > 0
  );
}

export function listReceivables(bookings: Booking[]): Booking[] {
  return bookings
    .filter(isReceivable)
    .sort((a, b) => a.startAt.localeCompare(b.startAt) || a.code.localeCompare(b.code));
}

export function buildCustomerSummaries(
  data: Pick<AdminData, "bookings"> & { customerNotes?: CustomerNote[] },
): CustomerSummary[] {
  const notesByPhone = new Map(
    (data.customerNotes ?? []).map((note) => [normalizePhone(note.phone), note.notes]),
  );
  const grouped = new Map<string, Booking[]>();
  for (const booking of data.bookings) {
    const phone = normalizePhone(booking.customerPhone);
    const list = grouped.get(phone);
    if (list) list.push(booking);
    else grouped.set(phone, [booking]);
  }
  const summaries: CustomerSummary[] = [];
  for (const [phone, bookings] of grouped) {
    const sorted = [...bookings].sort(
      (a, b) => b.startAt.localeCompare(a.startAt) || b.createdAt.localeCompare(a.createdAt),
    );
    const latest = sorted[0];
    const billable = sorted.filter(
      (b) => b.status !== "cancelled" && b.status !== "expired" && b.status !== "rejected",
    );
    const totalAmount = billable.reduce((sum, b) => sum + b.totalAmount, 0);
    const totalPaid = billable.reduce((sum, b) => sum + b.amountPaid, 0);
    summaries.push({
      phone,
      name: latest.customerName,
      bookingCount: sorted.length,
      totalAmount,
      totalPaid,
      outstanding: Math.max(0, totalAmount - totalPaid),
      lastBookingAt: latest.startAt,
      lastServiceName: latest.serviceName,
      notes: notesByPhone.get(phone) ?? "",
      bookings: sorted,
    });
  }
  return summaries.sort((a, b) => b.lastBookingAt.localeCompare(a.lastBookingAt));
}

export function buildFollowUpBuckets(
  data: Pick<AdminData, "bookings">,
  now: Date = new Date(),
  reminderMinutes: number[] = [1440],
): FollowUpBuckets {
  const sorted = [...data.bookings].sort((a, b) => a.startAt.localeCompare(b.startAt));
  return {
    unpaid: sorted.filter((b) => b.status === "pending_payment"),
    verification: sorted.filter((b) => b.status === "awaiting_verification"),
    reminder: buildReminderQueue(data.bookings, reminderMinutes, now).map((item) => item.booking),
    remaining: listReceivables(sorted),
    review: sorted
      .filter((b) => b.status === "completed")
      .sort((a, b) => b.startAt.localeCompare(a.startAt)),
  };
}

export function customerCsvRows(summaries: CustomerSummary[]): Array<Array<string | number>> {
  return [
    [
      "Nama",
      "WhatsApp",
      "Jumlah booking",
      "Total nilai",
      "Total dibayar",
      "Sisa tagihan",
      "Layanan terakhir",
      "Jadwal terakhir",
      "Catatan",
    ],
    ...summaries.map((c) => [
      c.name,
      c.phone,
      c.bookingCount,
      c.totalAmount,
      c.totalPaid,
      c.outstanding,
      c.lastServiceName,
      c.lastBookingAt,
      c.notes,
    ]),
  ];
}

export interface ReminderQueueItem {
  booking: Booking;
  minutesUntil: number;
  windowMinutes: number;
}

/** Confirmed bookings inside the configured reminder window, soonest first. */
export function buildReminderQueue(
  bookings: Booking[],
  reminderMinutes: number[],
  now: Date = new Date(),
): ReminderQueueItem[] {
  const windows = reminderMinutes
    .filter((value) => Number.isFinite(value) && value > 0)
    .map((value) => Math.round(value))
    .sort((a, b) => a - b);
  const maxLead = windows.length > 0 ? windows[windows.length - 1] : 1440;
  const items: ReminderQueueItem[] = [];
  for (const booking of bookings) {
    if (booking.status !== "confirmed") continue;
    const diff = new Date(booking.startAt).getTime() - now.getTime();
    if (diff <= 0) continue;
    const minutesUntil = Math.round(diff / 60_000);
    if (minutesUntil > maxLead) continue;
    const windowMinutes = windows.find((value) => minutesUntil <= value) ?? maxLead;
    items.push({ booking, minutesUntil, windowMinutes });
  }
  return items.sort((a, b) => a.booking.startAt.localeCompare(b.booking.startAt));
}

export function toCsv(rows: Array<Array<string | number>>): string {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          const text = String(cell ?? "");
          return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
        })
        .join(","),
    )
    .join("\r\n");
}

export function bookingsCsvRows(bookings: Booking[]): Array<Array<string | number>> {
  return [
    [
      "Kode",
      "Nama",
      "WhatsApp",
      "Layanan",
      "Mulai",
      "Selesai",
      "Jumlah orang",
      "Tipe lokasi",
      "Alamat",
      "Link Maps",
      "Status",
      "Status bayar",
      "Total",
      "Tagihan awal",
      "Dibayar",
      "Sisa",
      "Biaya transport",
      "Biaya tambahan",
      "Catatan tambahan",
      "Diskon manual",
      "Diskon voucher",
      "Kode voucher",
      "Manual",
      "Catatan",
    ],
    ...bookings.map((b) => [
      b.code,
      b.customerName,
      b.customerPhone,
      b.serviceName,
      b.startAt,
      b.endAt,
      b.peopleCount ?? 1,
      b.locationType,
      b.eventAddress,
      b.eventMapsUrl,
      b.status,
      b.paymentStatus,
      b.totalAmount,
      b.amountDue,
      b.amountPaid,
      bookingRemaining(b),
      b.transportFee ?? 0,
      b.addonFee ?? 0,
      b.addonNote ?? "",
      b.manualDiscount ?? 0,
      b.discountAmount ?? 0,
      b.voucherCode ?? "",
      b.isManual ? "ya" : "tidak",
      b.notes,
    ]),
  ];
}

export function paymentsCsvRows(
  payments: Payment[],
  bookings: Booking[],
): Array<Array<string | number>> {
  const bookingMap = new Map(bookings.map((b) => [b.id, b]));
  return [
    ["Tanggal", "Kode booking", "Nama", "Jenis", "Nominal", "Metode", "Status", "Catatan"],
    ...payments.map((p) => {
      const booking = bookingMap.get(p.bookingId);
      return [
        p.createdAt,
        booking?.code ?? "",
        booking?.customerName ?? "",
        p.kind,
        p.amount,
        p.method,
        p.status,
        p.proofNote || p.rejectionReason || "",
      ];
    }),
  ];
}

function statusLink(origin: string, booking: Booking): string {
  return `${origin}/booking/status/?token=${booking.lookupToken}`;
}

function invoiceLink(origin: string, booking: Booking): string {
  return `${origin}/booking/invoice/?token=${booking.lookupToken}`;
}

function closingLines(booking: Booking, settings: SiteSettings): string {
  const location = formatBookingLocationText(booking, settings);
  const lines = [
    `Layanan: ${booking.serviceName}`,
    `Jadwal: ${formatDateRangeLong(booking.startAt, booking.endAt)}`,
    `Lokasi: ${location}`,
  ];
  const remaining = bookingRemaining(booking);
  lines.push(`Total: ${formatIDR(booking.totalAmount)}`);
  if (remaining > 0) lines.push(`Sisa tagihan: ${formatIDR(remaining)}`);
  return lines.join("\n");
}

export function followUpWaMessage(
  group: FollowUpGroup,
  booking: Booking,
  settings: SiteSettings,
  origin: string,
): string {
  const brand = settings.brandName || "RiasFlow";
  const base = `Halo ${booking.customerName}, ini ${brand}.`;
  const detail = closingLines(booking, settings);
  if (group === "unpaid") {
    return `${base}\n\nBooking ${booking.code} menunggu pembayaran sebesar ${formatIDR(booking.amountDue)}. Mohon selesaikan pembayaran agar slot tetap tertahan.\n\n${detail}\n\nStatus booking: ${statusLink(origin, booking)}\nInvoice: ${invoiceLink(origin, booking)}`;
  }
  if (group === "verification") {
    return `${base}\n\nTerima kasih, bukti pembayaran booking ${booking.code} sudah kami terima dan sedang dicek.\n\n${detail}`;
  }
  if (group === "reminder") {
    return `${base}\n\nPengingat jadwal untuk booking ${booking.code}.\n\n${detail}\n\nStatus booking: ${statusLink(origin, booking)}`;
  }
  if (group === "remaining") {
    return `${base}\n\nTagihan booking ${booking.code} masih memiliki sisa ${formatIDR(bookingRemaining(booking))}.\n\n${detail}\n\nInvoice: ${invoiceLink(origin, booking)}`;
  }
  return `${base}\n\nTerima kasih sudah menggunakan layanan ${booking.serviceName} (${booking.code}). Boleh bantu beri ulasan di website ${brand}? Ulasan kamu sangat membantu pelanggan lain.\n\nStatus booking: ${statusLink(origin, booking)}`;
}

export function billingWaMessage(booking: Booking, settings: SiteSettings, origin: string): string {
  const brand = settings.brandName || "RiasFlow";
  const remaining = bookingRemaining(booking);
  const banks = settings.bankAccounts
    .filter((bank) => bank.isActive)
    .map((bank) => `${bank.bankName} ${bank.accountNumber} a.n. ${bank.accountHolder}`)
    .join(" atau ");
  const paymentLine = banks ? `\nPembayaran via ${banks}.` : "";
  return `Halo ${booking.customerName}, ini ${brand}.\n\nBerikut ringkasan tagihan booking ${booking.code}:\n${closingLines(booking, settings)}\nSisa tagihan: ${formatIDR(remaining)}.${paymentLine}\n\nInvoice: ${invoiceLink(origin, booking)}`;
}

export function bookingWaConfirmMessage(booking: Booking, settings: SiteSettings): string {
  const brand = settings.brandName || "RiasFlow";
  return `Halo ${booking.customerName}, ini ${brand}. Booking ${booking.code} sudah terkonfirmasi.\n\n${closingLines(booking, settings)}\n\nSampai jumpa di hari acara.`;
}
