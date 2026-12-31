import { formatBookingLocationText } from "./booking";
import { addDays, formatDateRangeLong, todayDateKey } from "./time";
import { formatIDR, normalizePhone } from "./utils";
import type { AdminData, Booking, CustomerNote, SiteSettings } from "./types";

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

export function buildFollowUpBuckets(data: Pick<AdminData, "bookings">, now: Date = new Date()): FollowUpBuckets {
  const tomorrow = addDays(todayDateKey(now), 1);
  const sorted = [...data.bookings].sort((a, b) => a.startAt.localeCompare(b.startAt));
  return {
    unpaid: sorted.filter((b) => b.status === "pending_payment"),
    verification: sorted.filter((b) => b.status === "awaiting_verification"),
    reminder: sorted.filter((b) => b.status === "confirmed" && todayDateKey(new Date(b.startAt)) === tomorrow),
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
    return `${base}\n\nPengingat jadwal besok untuk booking ${booking.code}.\n\n${detail}\n\nStatus booking: ${statusLink(origin, booking)}`;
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
