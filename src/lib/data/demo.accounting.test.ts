import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { accountMovement } from "@/lib/accounting";
import type { AdminData, Journal } from "@/lib/types";
import { demoBackend } from "./demo";
import { DEMO_ACCOUNT_IDS } from "./seed";

const storage = new Map<string, string>();
const localStorageMock = {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => {
    storage.set(key, String(value));
  },
  removeItem: (key: string) => {
    storage.delete(key);
  },
  clear: () => storage.clear(),
  key: (index: number) => Array.from(storage.keys())[index] ?? null,
  get length() {
    return storage.size;
  },
};

function linesOf(state: AdminData, journal: Journal) {
  return state.journalLines.filter((line) => line.journalId === journal.id);
}

async function freshAdmin(): Promise<AdminData> {
  storage.clear();
  await demoBackend.login("admin@riasflow.local", "demo1234");
  return demoBackend.adminSnapshot();
}

beforeEach(() => {
  vi.stubGlobal("window", {
    localStorage: localStorageMock,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
});

afterAll(() => {
  vi.unstubAllGlobals();
});

describe("demo booking payment accounting", () => {
  it("records DP, remaining receivable, and later settlement", async () => {
    const before = await freshAdmin();
    const booking = before.bookings.find((b) => b.code === "ALY-DEMO-0004")!;
    const remaining = booking.totalAmount - booking.amountPaid;
    const receivable = before.accounts.find((a) => a.systemKey === "accounts_receivable")!;
    const arBefore = accountMovement(receivable.id, before.journals, before.journalLines).raw;

    await demoBackend.completeBooking(booking.id);
    let after = await demoBackend.adminSnapshot();
    const revenueJournal = after.journals.find((j) => j.source === "revenue" && j.sourceId === booking.id)!;
    const revenueLines = linesOf(after, revenueJournal);
    expect(revenueLines.find((l) => l.accountId === DEMO_ACCOUNT_IDS.customerDeposit)).toMatchObject({
      debit: booking.amountPaid,
      credit: 0,
    });
    expect(revenueLines.find((l) => l.accountId === DEMO_ACCOUNT_IDS.receivable)).toMatchObject({
      debit: remaining,
      credit: 0,
    });
    expect(revenueLines.find((l) => l.accountId === DEMO_ACCOUNT_IDS.serviceRevenue)).toMatchObject({
      debit: 0,
      credit: booking.totalAmount,
    });
    expect(accountMovement(receivable.id, after.journals, after.journalLines).raw - arBefore).toBe(remaining);
    expect(after.bookings.find((b) => b.id === booking.id)?.paymentStatus).toBe("dp_paid");

    const payment = await demoBackend.recordPayment(booking.id, {
      amount: remaining,
      method: "transfer",
      accountingAccountId: DEMO_ACCOUNT_IDS.bank,
      proofNote: "Pelunasan setelah selesai",
    });
    expect(payment.kind).toBe("settlement");
    after = await demoBackend.adminSnapshot();
    const paymentJournal = after.journals.find((j) => j.source === "payment" && j.sourceId === payment.id)!;
    const paymentLines = linesOf(after, paymentJournal);
    expect(paymentLines.find((l) => l.accountId === DEMO_ACCOUNT_IDS.bank)).toMatchObject({
      debit: remaining,
      credit: 0,
    });
    expect(paymentLines.find((l) => l.accountId === DEMO_ACCOUNT_IDS.receivable)).toMatchObject({
      debit: 0,
      credit: remaining,
    });
    expect(accountMovement(receivable.id, after.journals, after.journalLines).raw).toBe(arBefore);
    expect(after.bookings.find((b) => b.id === booking.id)?.paymentStatus).toBe("paid");
  });

  it("records DP plus remaining cash at service delivery in one compound journal", async () => {
    const before = await freshAdmin();
    const booking = before.bookings.find((b) => b.code === "ALY-DEMO-0004")!;
    const remaining = booking.totalAmount - booking.amountPaid;
    const receivable = before.accounts.find((a) => a.systemKey === "accounts_receivable")!;
    const arBefore = accountMovement(receivable.id, before.journals, before.journalLines).raw;
    const journalCountBefore = before.journals.length;

    await demoBackend.completeBooking(booking.id, {
      settlement: { amount: remaining, method: "cash", accountingAccountId: DEMO_ACCOUNT_IDS.cash },
    });
    const after = await demoBackend.adminSnapshot();
    expect(after.journals.length).toBe(journalCountBefore + 1);
    const revenueJournal = after.journals.find((j) => j.source === "revenue" && j.sourceId === booking.id)!;
    const revenueLines = linesOf(after, revenueJournal);
    expect(revenueLines).toHaveLength(3);
    expect(revenueLines.find((l) => l.accountId === DEMO_ACCOUNT_IDS.cash)).toMatchObject({
      debit: remaining,
      credit: 0,
    });
    expect(revenueLines.find((l) => l.accountId === DEMO_ACCOUNT_IDS.customerDeposit)).toMatchObject({
      debit: booking.amountPaid,
      credit: 0,
    });
    expect(revenueLines.find((l) => l.accountId === DEMO_ACCOUNT_IDS.receivable)).toBeUndefined();
    expect(revenueLines.find((l) => l.accountId === DEMO_ACCOUNT_IDS.serviceRevenue)).toMatchObject({
      debit: 0,
      credit: booking.totalAmount,
    });
    const payment = after.payments.find((p) => p.bookingId === booking.id && p.kind === "settlement")!;
    expect(payment).toMatchObject({ amount: remaining, status: "verified", accountingAccountId: DEMO_ACCOUNT_IDS.cash });
    expect(accountMovement(receivable.id, after.journals, after.journalLines).raw).toBe(arBefore);
    const updated = after.bookings.find((b) => b.id === booking.id)!;
    expect(updated.status).toBe("completed");
    expect(updated.paymentStatus).toBe("paid");
    expect(updated.amountPaid).toBe(booking.totalAmount);
  });

  it("records full payment upfront as customer deposit before revenue recognition", async () => {
    const before = await freshAdmin();
    const booking = before.bookings.find((b) => b.code === "ALY-DEMO-0005")!;
    const receivable = before.accounts.find((a) => a.systemKey === "accounts_receivable")!;
    const arBefore = accountMovement(receivable.id, before.journals, before.journalLines).raw;

    const payment = await demoBackend.recordPayment(booking.id, {
      amount: booking.totalAmount,
      method: "cash",
      accountingAccountId: DEMO_ACCOUNT_IDS.cash,
      proofNote: "Lunas di muka",
    });
    expect(payment.kind).toBe("full");
    let after = await demoBackend.adminSnapshot();
    const paymentJournal = after.journals.find((j) => j.source === "payment" && j.sourceId === payment.id)!;
    const paymentLines = linesOf(after, paymentJournal);
    expect(paymentLines.find((l) => l.accountId === DEMO_ACCOUNT_IDS.cash)).toMatchObject({
      debit: booking.totalAmount,
      credit: 0,
    });
    expect(paymentLines.find((l) => l.accountId === DEMO_ACCOUNT_IDS.customerDeposit)).toMatchObject({
      debit: 0,
      credit: booking.totalAmount,
    });

    await demoBackend.completeBooking(booking.id);
    after = await demoBackend.adminSnapshot();
    const revenueJournal = after.journals.find((j) => j.source === "revenue" && j.sourceId === booking.id)!;
    const revenueLines = linesOf(after, revenueJournal);
    expect(revenueLines.find((l) => l.accountId === DEMO_ACCOUNT_IDS.customerDeposit)).toMatchObject({
      debit: booking.totalAmount,
      credit: 0,
    });
    expect(revenueLines.find((l) => l.accountId === DEMO_ACCOUNT_IDS.receivable)).toBeUndefined();
    expect(revenueLines.find((l) => l.accountId === DEMO_ACCOUNT_IDS.serviceRevenue)).toMatchObject({
      debit: 0,
      credit: booking.totalAmount,
    });
    expect(accountMovement(receivable.id, after.journals, after.journalLines).raw).toBe(arBefore);
  });
});
