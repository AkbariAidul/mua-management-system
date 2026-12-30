import { describe, expect, it } from "vitest";
import { sidebarCounts } from "../../components/admin/nav";
import { createSeedState } from "./seed";

const NOW = new Date("2026-12-25T03:00:00.000Z");

describe("demo seed coverage", () => {
  const state = createSeedState(NOW);

  it("fills every admin data collection with representative states", () => {
    expect(state.services.length).toBeGreaterThan(0);
    expect(state.galleryCategories.length).toBeGreaterThan(0);
    expect(state.galleryItems.length).toBeGreaterThan(0);
    expect(state.bookings.some((b) => b.status === "cancelled")).toBe(true);
    expect(state.bookings.some((b) => b.status === "expired")).toBe(true);
    expect(new Set(state.payments.map((p) => p.status))).toEqual(new Set(["pending", "verified", "rejected"]));
    expect(state.expenses.some((e) => e.status === "posted")).toBe(true);
    expect(state.expenses.some((e) => e.status === "void")).toBe(true);
    expect(state.reviews.some((r) => r.isPublished)).toBe(true);
    expect(state.reviews.some((r) => !r.isPublished)).toBe(true);
    expect(state.timeBlocks.length).toBeGreaterThan(0);
    expect(state.closedPeriods.length).toBeGreaterThan(0);
    expect(state.journals.some((j) => j.source === "reversal")).toBe(true);
  });

  it("maps sidebar badges to total records", () => {
    const counts = sidebarCounts(state, NOW.toISOString());
    expect(counts["/admin/booking"]).toBe(state.bookings.length);
    expect(counts["/admin/pembayaran"]).toBe(state.payments.length);
    expect(counts["/admin/layanan"]).toBe(state.services.length);
    expect(counts["/admin/galeri"]).toBe(state.galleryItems.length);
    expect(counts["/admin/ulasan"]).toBe(state.reviews.length);
    expect(counts["/admin/akuntansi/bagan-akun"]).toBe(state.accounts.length);
    expect(counts["/admin/akuntansi/jurnal"]).toBe(state.journals.length);
    expect(counts["/admin/akuntansi/buku-besar"]).toBe(state.journalLines.length);
    expect(counts["/admin/akuntansi/tutup-buku"]).toBe(state.closedPeriods.length);
    expect(counts["/admin/beban"]).toBe(state.expenses.length);
    expect(counts["/admin/kalender"]).toBeGreaterThan(state.timeBlocks.length);
  });

  it("keeps generated bookings without conflicts or payment mismatches", () => {
    const active = state.bookings.filter((b) => b.status !== "cancelled" && b.status !== "expired");
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const a = active[i];
        const b = active[j];
        expect(a.startAt < b.endAt && b.startAt < a.endAt).toBe(false);
      }
    }
    for (const booking of state.bookings) {
      const verified = state.payments
        .filter((p) => p.bookingId === booking.id && p.status === "verified")
        .reduce((sum, p) => sum + p.amount, 0);
      expect(verified).toBe(booking.amountPaid);
      expect(booking.amountPaid).toBeLessThanOrEqual(booking.totalAmount);
    }
  });
});
