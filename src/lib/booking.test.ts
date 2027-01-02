import { describe, expect, it } from "vitest";
import {
  BOOKING_LOCATION_LABEL,
  calculateAdjustedTotal,
  calculateDue,
  calculateTotal,
  collectBusyIntervals,
  derivePaymentStatus,
  excludeSyncedGoogleBusy,
  formatBookingLocationText,
  formatStudioAddress,
  generateStartTimes,
  googleMapsSearchUrl,
  getDayAvailability,
  holdsSlot,
  mapsUrlError,
  normalizeBookingLocation,
  normalizeFeeAmount,
  resolveBookingPricing,
  serviceDurationMinutes,
  validateServicePricing,
  voucherDiscountAmount,
} from "./booking";
import { createSeedState, SEED_SERVICES } from "./data/seed";
import { addDays, localDateTimeToIso, toDateKey } from "./time";

const NOW = new Date("2026-12-25T03:00:00.000Z"); // 11:00 WITA

describe("booking pricing", () => {
  const wisuda = SEED_SERVICES[0];
  const harian = SEED_SERVICES[5];

  it("calculates session and hourly totals per person", () => {
    expect(calculateTotal(wisuda, null, 1)).toBe(350000);
    expect(calculateTotal(wisuda, null, 3)).toBe(1050000);
    expect(calculateTotal(harian, 2, 1)).toBe(300000);
    expect(calculateTotal(harian, 2, 3)).toBe(900000);
    expect(serviceDurationMinutes(harian, 2)).toBe(120);
    expect(serviceDurationMinutes(wisuda)).toBe(120);
  });

  it("rejects invalid hourly duration and people count", () => {
    expect(() => calculateTotal(harian, 0, 1)).toThrow();
    expect(() => calculateTotal(harian, 9, 1)).toThrow();
    expect(() => calculateTotal(harian, 1.5, 1)).toThrow();
    expect(() => calculateTotal(wisuda, null, 0)).toThrow(/1 sampai 100/);
    expect(() => calculateTotal(wisuda, null, 101)).toThrow(/1 sampai 100/);
  });

  it("rounds DP to integer rupiah and clamps percent", () => {
    expect(calculateDue(350000, "dp", true, 30)).toEqual({ due: 105000, remaining: 245000, appliedDpPercent: 30 });
    expect(calculateDue(333333, "dp", true, 33)).toEqual({ due: 110000, remaining: 223333, appliedDpPercent: 33 });
    expect(calculateDue(350000, "full", true, 30)).toEqual({ due: 350000, remaining: 0, appliedDpPercent: 0 });
    expect(calculateDue(350000, "dp", false, 30).due).toBe(350000);
    expect(calculateDue(100000, "dp", true, 150).appliedDpPercent).toBe(99);
  });

  it("validates service pricing configuration", () => {
    expect(validateServicePricing(wisuda)).toBeNull();
    expect(validateServicePricing({ ...wisuda, price: 0 })).not.toBeNull();
    expect(validateServicePricing({ ...harian, minHours: 0 })).not.toBeNull();
    expect(validateServicePricing({ ...wisuda, durationMinutes: 45 })).not.toBeNull();
  });

  it("normalizes fees and computes voucher and adjusted totals", () => {
    expect(normalizeFeeAmount("", "Biaya transport")).toBe(0);
    expect(normalizeFeeAmount("50000", "Biaya transport")).toBe(50000);
    expect(() => normalizeFeeAmount(-1, "Biaya transport")).toThrow();
    expect(() => normalizeFeeAmount(1.5, "Biaya transport")).toThrow();
    expect(() => normalizeFeeAmount(1_000_000_001, "Biaya transport")).toThrow();

    const percent = { discountType: "percent" as const, value: 10, minAmount: 100000, isActive: true };
    expect(voucherDiscountAmount(percent, 350000)).toBe(35000);
    expect(voucherDiscountAmount(percent, 50000)).toBe(0);
    expect(voucherDiscountAmount({ ...percent, isActive: false }, 350000)).toBe(0);
    expect(voucherDiscountAmount({ ...percent, value: 150 }, 350000)).toBe(350000);
    expect(
      voucherDiscountAmount({ discountType: "fixed", value: 50000, minAmount: 0, isActive: true }, 30000),
    ).toBe(30000);

    expect(
      calculateAdjustedTotal(350000, {
        transportFee: 50000,
        addonFee: 25000,
        manualDiscount: 10000,
        voucherDiscount: 35000,
      }),
    ).toBe(380000);
    expect(
      calculateAdjustedTotal(100000, { manualDiscount: 150000 }),
    ).toBe(0);
  });

  it("repairs stale single-person persisted pricing", () => {
    const base = {
      serviceMode: "session" as const,
      hours: null,
      peopleCount: 3,
      totalAmount: 350000,
      amountDue: 105000,
      paymentOption: "dp" as const,
      dpPercent: 30,
      transportFee: 0,
      addonFee: 0,
      manualDiscount: 0,
      discountAmount: 0,
    };
    expect(resolveBookingPricing(base, wisuda, { dpEnabled: true, dpPercent: 30 })).toEqual({
      totalAmount: 1050000,
      amountDue: 315000,
      corrected: true,
    });
    expect(resolveBookingPricing({ ...base, peopleCount: 1 }, wisuda)).toEqual({
      totalAmount: 350000,
      amountDue: 105000,
      corrected: false,
    });
    expect(resolveBookingPricing({ ...base, transportFee: 20000 }, wisuda)).toEqual({
      totalAmount: 350000,
      amountDue: 105000,
      corrected: false,
    });
    expect(resolveBookingPricing({ ...base, totalAmount: 1050000, amountDue: 315000 }, wisuda).corrected).toBe(false);
    expect(resolveBookingPricing(base, null).corrected).toBe(false);
    expect(
      resolveBookingPricing(
        { ...base, paymentOption: "full" as const },
        wisuda,
        { dpEnabled: false, dpPercent: 30 },
      ),
    ).toEqual({ totalAmount: 1050000, amountDue: 1050000, corrected: true });
  });
});

describe("slot generation", () => {
  it("fits duration plus buffer inside opening hours", () => {
    const times = generateStartTimes({ openTime: "08:00", closeTime: "18:00", durationMinutes: 120, bufferMinutes: 30 });
    expect(times[0]).toBe("08:00");
    expect(times[times.length - 1]).toBe("15:30");
    expect(times).toHaveLength(16);
  });

  it("ignores expired holds but keeps confirmed bookings", () => {
    const now = NOW.toISOString();
    expect(holdsSlot({ status: "pending_payment", holdExpiresAt: "2026-12-25T03:30:00.000Z" }, now)).toBe(true);
    expect(holdsSlot({ status: "pending_payment", holdExpiresAt: "2026-12-25T02:59:00.000Z" }, now)).toBe(false);
    expect(holdsSlot({ status: "awaiting_verification", holdExpiresAt: null }, now)).toBe(true);
    expect(holdsSlot({ status: "awaiting_verification", holdExpiresAt: "2026-12-25T02:59:00.000Z" }, now)).toBe(true);
    expect(holdsSlot({ status: "confirmed", holdExpiresAt: null }, now)).toBe(true);
    expect(holdsSlot({ status: "completed", holdExpiresAt: null }, now)).toBe(true);
    expect(holdsSlot({ status: "cancelled", holdExpiresAt: null }, now)).toBe(false);
  });

  it("hides synced booking copies from Google busy", () => {
    const busy = [
      { startAt: "2027-01-01T00:00:00.000Z", endAt: "2027-01-01T02:00:00.000Z", title: "Sibuk (Google Calendar)" },
      { startAt: "2027-01-01T03:00:00.000Z", endAt: "2027-01-01T04:00:00.000Z", title: "Sibuk (Google Calendar)" },
      { startAt: "2027-01-01T05:00:00.000Z", endAt: "2027-01-01T06:00:00.000Z", title: "Sibuk (Google Calendar)" },
    ];
    const bookings = [
      {
        startAt: "2027-01-01T08:00:00+08:00",
        endAt: "2027-01-01T10:00:00+08:00",
        status: "confirmed" as const,
        googleEventId: "evt-1",
      },
      {
        startAt: "2027-01-01T11:00:00+08:00",
        endAt: "2027-01-01T12:00:00+08:00",
        status: "cancelled" as const,
        googleEventId: "evt-2",
      },
      {
        startAt: "2027-01-01T13:00:00+08:00",
        endAt: "2027-01-01T14:00:00+08:00",
        status: "confirmed" as const,
        googleEventId: null,
      },
    ];
    expect(excludeSyncedGoogleBusy(busy, bookings)).toEqual([busy[1], busy[2]]);
  });

  it("excludes slots conflicting with bookings, blocks, and Google busy", () => {
    const date = "2026-12-28";
    const base = localDateTimeToIso(date, "08:00");
    const busy = collectBusyIntervals({
      nowIso: NOW.toISOString(),
      bookings: [
        {
          startAt: base,
          endAt: localDateTimeToIso(date, "10:00"),
          bufferMinutes: 30,
          status: "confirmed",
          holdExpiresAt: null,
          serviceName: "Wisuda",
        },
      ],
      timeBlocks: [{ id: "b1", startAt: localDateTimeToIso(date, "12:00"), endAt: localDateTimeToIso(date, "12:30"), reason: "Istirahat" }],
      googleBusy: [{ startAt: localDateTimeToIso(date, "15:00"), endAt: localDateTimeToIso(date, "15:30"), title: "Pribadi" }],
    });
    const day = getDayAvailability({
      date,
      service: SEED_SERVICES[0],
      weeklyHours: Array.from({ length: 7 }, (_, weekday) => ({ weekday, isOpen: true, openTime: "08:00", closeTime: "18:00" })),
      busy,
      now: NOW,
    });
    const labels = day.slots.map((s) => s.label);
    expect(labels).not.toContain("08:00"); // booking
    expect(labels).not.toContain("09:00"); // overlaps booking + buffer
    expect(labels).not.toContain("10:00"); // overlaps buffer until 10:30
    expect(labels).not.toContain("10:30"); // occupied until 13:00, crosses 12:00 block
    expect(labels).not.toContain("11:30");
    expect(labels).not.toContain("12:00"); // block
    expect(labels).toContain("12:30"); // ends exactly when Google busy starts
    expect(labels).not.toContain("13:00"); // ends 15:30, overlaps Google busy
    expect(labels).not.toContain("15:00"); // overlaps Google busy until 15:30
    expect(labels).toContain("15:30"); // ends at closing time
  });

  it("returns closed day when no schedule exists", () => {
    const day = getDayAvailability({
      date: "2026-12-28",
      service: SEED_SERVICES[0],
      weeklyHours: Array.from({ length: 7 }, (_, weekday) => ({ weekday, isOpen: false, openTime: "08:00", closeTime: "18:00" })),
      busy: [],
      now: NOW,
    });
    expect(day.isOpen).toBe(false);
    expect(day.slots).toHaveLength(0);
  });
});

describe("demo seed", () => {
  it("is internally consistent on booking dates and totals", () => {
    const state = createSeedState(NOW);
    const confirmed = state.bookings.find((b) => b.code === "ALY-DEMO-0004")!;
    const wisuda = SEED_SERVICES[0];
    const expectedStart = localDateTimeToIso(addDays(toDateKey(NOW), 2), "08:00");
    expect(confirmed.startAt).toBe(expectedStart);
    expect(confirmed.totalAmount).toBe(wisuda.price);
    expect(confirmed.amountDue).toBe(105000);
    expect(confirmed.amountPaid).toBe(105000);
    expect(confirmed.endAt).toBe(localDateTimeToIso(addDays(toDateKey(NOW), 2), "10:00"));
  });

  it("derives payment status correctly", () => {
    expect(derivePaymentStatus({ totalAmount: 350000 }, 0, false)).toBe("unpaid");
    expect(derivePaymentStatus({ totalAmount: 350000 }, 0, true)).toBe("awaiting_verification");
    expect(derivePaymentStatus({ totalAmount: 350000 }, 105000, false)).toBe("dp_paid");
    expect(derivePaymentStatus({ totalAmount: 350000 }, 350000, false)).toBe("paid");
  });
});

describe("booking operational location", () => {
  it("validates studio and onsite details", () => {
    expect(
      normalizeBookingLocation({
        locationType: "onsite",
        eventAddress: "  Jl. Melati No. 5  ",
        eventMapsUrl: "https://maps.app.goo.gl/abc",
        peopleCount: "3",
      }),
    ).toEqual({
      locationType: "onsite",
      eventAddress: "Jl. Melati No. 5",
      eventMapsUrl: "https://maps.app.goo.gl/abc",
      peopleCount: 3,
    });
    expect(
      normalizeBookingLocation({
        locationType: "studio",
        eventAddress: "Alamat lama",
        eventMapsUrl: "",
        peopleCount: "1",
      }),
    ).toEqual({
      locationType: "studio",
      eventAddress: "",
      eventMapsUrl: "",
      peopleCount: 1,
    });
    expect(() =>
      normalizeBookingLocation({ locationType: "studio", eventAddress: "Alamat lama", eventMapsUrl: "", peopleCount: "" }),
    ).toThrow(/wajib diisi/);
    expect(() => normalizeBookingLocation({ locationType: "studio" })).toThrow(/wajib diisi/);
    expect(() => normalizeBookingLocation({ locationType: "onsite", eventAddress: "ok", peopleCount: 1 })).toThrow(/minimal 5/);
    expect(() =>
      normalizeBookingLocation({
        locationType: "onsite",
        eventAddress: "Jl. Melati",
        eventMapsUrl: "javascript:alert(1)",
        peopleCount: 1,
      }),
    ).toThrow(/URL http atau https/);
    expect(() =>
      normalizeBookingLocation({ locationType: "studio", peopleCount: 0 }),
    ).toThrow(/1 sampai 100/);
    expect(() =>
      normalizeBookingLocation({ locationType: "studio", peopleCount: 1.5 }),
    ).toThrow(/1 sampai 100/);
  });

  it("formats location text for studio and onsite", () => {
    const settings = { address: "Jl. Studio No. 1", city: "Makassar" };
    expect(
      formatBookingLocationText(
        { locationType: "studio", eventAddress: "", eventMapsUrl: "", peopleCount: 2 },
        settings,
      ),
    ).toBe("Jl. Studio No. 1, Makassar (2 orang)");
    expect(
      formatBookingLocationText(
        {
          locationType: "onsite",
          eventAddress: "Hotel Melati",
          eventMapsUrl: "https://maps.app.goo.gl/abc",
          peopleCount: null,
        },
        settings,
      ),
    ).toBe("Hotel Melati (https://maps.app.goo.gl/abc)");
    expect(BOOKING_LOCATION_LABEL.onsite).toBe("Onsite");
  });

  it("builds studio address and Google Maps search link", () => {
    expect(formatStudioAddress({ address: "Jl. Studio No. 1", city: "Makassar" })).toBe("Jl. Studio No. 1, Makassar");
    expect(
      formatStudioAddress({ address: "Banjarmasin, Kalimantan Selatan", city: "Banjarmasin" }),
    ).toBe("Banjarmasin, Kalimantan Selatan");
    expect(formatStudioAddress({ address: "", city: "Makassar" })).toBe("Makassar");
    expect(formatStudioAddress(null)).toBe("");
    expect(googleMapsSearchUrl("Jl. Studio No. 1, Makassar")).toBe(
      "https://www.google.com/maps/search/?api=1&query=Jl.%20Studio%20No.%201%2C%20Makassar",
    );
    expect(googleMapsSearchUrl("   ")).toBe("");
  });

  it("validates studio maps link separately from address", () => {
    expect(mapsUrlError("")).toBeNull();
    expect(mapsUrlError("https://maps.app.goo.gl/abc")).toBeNull();
    expect(mapsUrlError("bukan link")).toContain("http");
    expect(mapsUrlError("ftp://example.com/maps")).toContain("http");
    expect(mapsUrlError(`https://maps.app.goo.gl/${"a".repeat(480)}`)).toContain("500");
  });
});
