import { describe, expect, it } from "vitest";
import {
  billingWaMessage,
  bookingRemaining,
  bookingWaConfirmMessage,
  bookingsCsvRows,
  buildCustomerSummaries,
  buildFollowUpBuckets,
  buildReminderQueue,
  customerCsvRows,
  followUpWaMessage,
  isReceivable,
  listReceivables,
  paymentsCsvRows,
  toCsv,
} from "./operations";
import { addDays, localDateTimeToIso, toDateKey } from "./time";
import type { Booking, SiteSettings } from "./types";

const NOW = new Date("2026-12-25T03:00:00.000Z"); // 11:00 WITA
const TODAY = toDateKey(NOW);

const SETTINGS: SiteSettings = {
  brandName: "RiasFlow",
  tagline: "",
  whatsapp: "628111111111",
  email: "hello@example.com",
  address: "Jl. Studio No. 1",
  mapsUrl: "",
  city: "Makassar",
  instagram: "",
  tiktok: "",
  heroImage: "",
  aboutImage: "",
  aboutText: "",
  qrisImageUrl: "",
  dpEnabled: true,
  dpPercent: 30,
  holdMinutes: 60,
  reminderMinutes: [1440, 120],
  bankAccounts: [
    {
      id: "bank-1",
      bankName: "BCA",
      accountNumber: "1234567890",
      accountHolder: "RiasFlow",
      accountingAccountId: "acc-bank",
      isActive: true,
      sortOrder: 1,
    },
  ],
};

function mkBooking(overrides: Partial<Booking> = {}): Booking {
  const startAt = localDateTimeToIso(TODAY, "10:00");
  const endAt = localDateTimeToIso(TODAY, "12:00");
  return {
    id: "booking-1",
    code: "ALY-0001",
    lookupToken: "token-1",
    serviceId: "svc-1",
    serviceName: "Makeup Wisuda",
    serviceMode: "session",
    startAt,
    endAt,
    bufferMinutes: 30,
    hours: null,
    totalAmount: 300000,
    paymentOption: "dp",
    dpPercent: 30,
    amountDue: 90000,
    amountPaid: 90000,
    status: "confirmed",
    paymentStatus: "dp_paid",
    customerName: "Rina",
    customerPhone: "081234567890",
    notes: "",
    locationType: "studio",
    eventAddress: "",
    eventMapsUrl: "",
    peopleCount: null,
    transportFee: 0,
    addonFee: 0,
    addonNote: "",
    manualDiscount: 0,
    discountAmount: 0,
    voucherCode: "",
    isManual: false,
    holdExpiresAt: null,
    googleEventId: null,
    calendarSyncStatus: "not_synced",
    calendarSyncError: null,
    createdAt: startAt,
    updatedAt: startAt,
    completedAt: null,
    ...overrides,
  };
}

describe("operations receivables and follow-up", () => {
  it("detects remaining balances and sorted receivables", () => {
    expect(bookingRemaining({ totalAmount: 300000, amountPaid: 350000 })).toBe(0);
    const late = mkBooking({ code: "B", startAt: localDateTimeToIso(addDays(TODAY, 2), "10:00") });
    const early = mkBooking({ code: "A", startAt: localDateTimeToIso(addDays(TODAY, 1), "10:00") });
    const paid = mkBooking({ code: "C", amountPaid: 300000, paymentStatus: "paid" });
    const pending = mkBooking({ code: "D", status: "pending_payment", paymentStatus: "unpaid", amountPaid: 0 });
    expect(isReceivable(late)).toBe(true);
    expect(isReceivable(paid)).toBe(false);
    expect(isReceivable(pending)).toBe(false);
    expect(listReceivables([late, paid, early]).map((b) => b.code)).toEqual(["A", "B"]);
  });

  it("builds follow-up buckets for actionable statuses", () => {
    const tomorrow = addDays(TODAY, 1);
    const buckets = buildFollowUpBuckets(
      {
        bookings: [
          mkBooking({ code: "UNPAID", status: "pending_payment", paymentStatus: "unpaid", amountPaid: 0 }),
          mkBooking({ code: "VERIFY", status: "awaiting_verification", paymentStatus: "awaiting_verification" }),
          mkBooking({ code: "REMIND", startAt: localDateTimeToIso(tomorrow, "09:00") }),
          mkBooking({ code: "REMAIN", status: "completed", amountPaid: 100000, paymentStatus: "dp_paid" }),
          mkBooking({ code: "REVIEW", status: "completed", amountPaid: 300000, paymentStatus: "paid" }),
          mkBooking({ code: "CANCELLED", status: "cancelled" }),
        ],
      },
      NOW,
    );
    expect(buckets.unpaid.map((b) => b.code)).toEqual(["UNPAID"]);
    expect(buckets.verification.map((b) => b.code)).toEqual(["VERIFY"]);
    expect(buckets.reminder.map((b) => b.code)).toEqual(["REMIND"]);
    expect(buckets.remaining.map((b) => b.code)).toEqual(["REMAIN", "REMIND"]);
    expect(buckets.review.map((b) => b.code)).toEqual(["REMAIN", "REVIEW"]);
  });

  it("formats WhatsApp templates with links and details", () => {
    const booking = mkBooking({
      status: "confirmed",
      amountPaid: 90000,
      locationType: "onsite",
      eventAddress: "Hotel Melati",
      peopleCount: 4,
    });
    const unpaid = followUpWaMessage(
      "unpaid",
      { ...booking, status: "pending_payment", amountPaid: 0, paymentStatus: "unpaid" },
      SETTINGS,
      "https://riasflow.pages.dev",
    );
    expect(unpaid).toContain("ALY-0001");
    expect(unpaid).toContain("Rp 90.000");
    expect(unpaid).toContain("https://riasflow.pages.dev/booking/status/?token=token-1");
    expect(unpaid).toContain("https://riasflow.pages.dev/booking/invoice/?token=token-1");
    const remaining = followUpWaMessage("remaining", booking, SETTINGS, "https://riasflow.pages.dev");
    expect(remaining).toContain("Rp 210.000");
    const confirm = bookingWaConfirmMessage(booking, SETTINGS);
    expect(confirm).toContain("Hotel Melati (4 orang)");
    const billing = billingWaMessage(booking, SETTINGS, "https://riasflow.pages.dev");
    expect(billing).toContain("BCA 1234567890 a.n. RiasFlow");
    expect(billing).toContain("Rp 210.000");
  });
});

describe("operations customer history", () => {
  it("groups normalized phones, sums billable totals, and keeps notes", () => {
    const first = mkBooking({
      id: "b1",
      code: "B1",
      customerName: "Rina Lama",
      customerPhone: "0812-3456-7890",
      startAt: localDateTimeToIso(addDays(TODAY, -10), "10:00"),
      totalAmount: 300000,
      amountPaid: 300000,
      status: "completed",
      paymentStatus: "paid",
    });
    const second = mkBooking({
      id: "b2",
      code: "B2",
      customerName: "Rina Baru",
      customerPhone: "+62 812 3456 7890",
      startAt: localDateTimeToIso(addDays(TODAY, -2), "10:00"),
      totalAmount: 200000,
      amountPaid: 50000,
      status: "confirmed",
      paymentStatus: "dp_paid",
    });
    const cancelled = mkBooking({
      id: "b3",
      code: "B3",
      customerPhone: "081234567890",
      startAt: localDateTimeToIso(addDays(TODAY, -5), "10:00"),
      totalAmount: 500000,
      amountPaid: 0,
      status: "cancelled",
      paymentStatus: "unpaid",
    });
    const other = mkBooking({
      id: "b4",
      code: "B4",
      customerName: "Sari",
      customerPhone: "081999999999",
      startAt: localDateTimeToIso(addDays(TODAY, -1), "10:00"),
    });
    const summaries = buildCustomerSummaries({
      bookings: [first, second, cancelled, other],
      customerNotes: [
        { id: "n1", phone: "6281234567890", notes: "Alergi lateks", updatedAt: "" },
      ],
    });
    expect(summaries.map((c) => c.name)).toEqual(["Sari", "Rina Baru"]);
    const rina = summaries.find((c) => c.phone === "6281234567890")!;
    expect(rina.bookingCount).toBe(3);
    expect(rina.totalAmount).toBe(500000);
    expect(rina.totalPaid).toBe(350000);
    expect(rina.outstanding).toBe(150000);
    expect(rina.lastServiceName).toBe("Makeup Wisuda");
    expect(rina.notes).toBe("Alergi lateks");
    expect(rina.bookings.map((b) => b.code)).toEqual(["B2", "B3", "B1"]);
    expect(customerCsvRows(summaries)[0]).toEqual([
      "Nama",
      "WhatsApp",
      "Jumlah booking",
      "Total nilai",
      "Total dibayar",
      "Sisa tagihan",
      "Layanan terakhir",
      "Jadwal terakhir",
      "Catatan",
    ]);
    expect(customerCsvRows([rina])[1]).toEqual([
      "Rina Baru",
      "6281234567890",
      3,
      500000,
      350000,
      150000,
      "Makeup Wisuda",
      second.startAt,
      "Alergi lateks",
    ]);
  });
});

describe("operations reminder queue and CSV", () => {
  it("queues confirmed bookings inside the configured reminder window", () => {
    const soon = mkBooking({
      code: "SOON",
      startAt: new Date(NOW.getTime() + 90 * 60_000).toISOString(),
    });
    const later = mkBooking({
      code: "LATER",
      startAt: new Date(NOW.getTime() + 20 * 60 * 60_000).toISOString(),
    });
    const past = mkBooking({
      code: "PAST",
      startAt: new Date(NOW.getTime() - 60_000).toISOString(),
    });
    const pending = mkBooking({
      code: "PENDING",
      status: "pending_payment",
      startAt: new Date(NOW.getTime() + 60 * 60_000).toISOString(),
    });
    const queue = buildReminderQueue([later, soon, past, pending], [120, 1440], NOW);
    expect(queue.map((item) => item.booking.code)).toEqual(["SOON", "LATER"]);
    expect(queue[0].minutesUntil).toBe(90);
    expect(queue[0].windowMinutes).toBe(120);
    expect(queue[1].windowMinutes).toBe(1440);
    expect(buildReminderQueue([soon], [], NOW)).toEqual([
      expect.objectContaining({ minutesUntil: 90, windowMinutes: 1440 }),
    ]);
  });

  it("builds CSV strings with proper escaping", () => {
    expect(toCsv([["Nama", "Catatan"], ["Rina", 'Suka "riasan", rapi\nsekali']])).toBe(
      'Nama,Catatan\r\nRina,"Suka ""riasan"", rapi\nsekali"',
    );
    const booking = mkBooking({
      locationType: "onsite",
      eventAddress: "Hotel Melati",
      eventMapsUrl: "https://maps.app.goo.gl/abc",
      peopleCount: 4,
      transportFee: 50000,
      addonFee: 25000,
      addonNote: "Rias pengantin",
      manualDiscount: 10000,
      discountAmount: 35000,
      voucherCode: "RIAS10",
      isManual: true,
      notes: "Datang pagi",
    });
    const rows = bookingsCsvRows([booking]);
    expect(rows[0]).toContain("Kode voucher");
    expect(rows[1][0]).toBe("ALY-0001");
    expect(rows[1][6]).toBe(4);
    expect(rows[1][18]).toBe("Rias pengantin");
    expect(rows[1][21]).toBe("RIAS10");
    expect(rows[1][22]).toBe("ya");
    const payments = paymentsCsvRows(
      [
        {
          id: "p1",
          bookingId: "booking-1",
          kind: "dp",
          amount: 90000,
          method: "transfer",
          accountingAccountId: "acc-bank",
          proofUrl: null,
          proofPath: null,
          proofNote: "Transfer BCA",
          status: "pending",
          rejectionReason: null,
          verifiedAt: null,
          createdAt: NOW.toISOString(),
        },
      ],
      [booking],
    );
    expect(payments[0]).toEqual([
      "Tanggal",
      "Kode booking",
      "Nama",
      "Jenis",
      "Nominal",
      "Metode",
      "Status",
      "Catatan",
    ]);
    expect(payments[1]).toEqual([
      NOW.toISOString(),
      "ALY-0001",
      "Rina",
      "dp",
      90000,
      "transfer",
      "pending",
      "Transfer BCA",
    ]);
  });
});
