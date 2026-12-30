import { describe, expect, it } from "vitest";
import {
  accountLedger,
  accountMovement,
  balanceSheet,
  cashFlowStatement,
  equityStatement,
  incomeStatement,
  nextJournalNumber,
  trialBalance,
  validateJournalLines,
} from "./accounting";
import { createSeedState, SEED_ACCOUNTS } from "./data/seed";
import { addDays, toDateKey } from "./time";

const NOW = new Date("2026-12-25T03:00:00.000Z");
const TODAY = toDateKey(NOW);
const state = createSeedState(NOW);
const { accounts, journals, journalLines } = state;

describe("demo bookkeeping seed", () => {
  it("has balanced journals and a balanced trial balance", () => {
    const tb = trialBalance(accounts, journals, journalLines);
    expect(tb.balanced).toBe(true);
    expect(tb.totalDebit).toBe(tb.totalCredit);
    expect(tb.totalDebit).toBeGreaterThan(0);

    for (const journal of journals) {
      const lines = journalLines.filter((l) => l.journalId === journal.id);
      const debit = lines.reduce((s, l) => s + l.debit, 0);
      const credit = lines.reduce((s, l) => s + l.credit, 0);
      expect(debit).toBe(credit);
    }
  });

  it("computes income statement for seeded period", () => {
    const report = incomeStatement(accounts, journals, journalLines, addDays(TODAY, -20), TODAY);
    expect(report.totalRevenue).toBe(22200000);
    expect(report.totalExpense).toBe(1780000);
    expect(report.netIncome).toBe(20420000);
  });

  it("computes a balanced balance sheet with unclosed earnings", () => {
    const bs = balanceSheet(accounts, journals, journalLines, TODAY);
    expect(bs.balanced).toBe(true);
    expect(bs.totalAssets).toBe(51910000);
    expect(bs.totalLiabilities).toBe(4625000);
    expect(bs.totalEquityAccounts).toBe(4250000);
    expect(bs.unclosedEarnings).toBe(43035000);
    expect(bs.totalEquity).toBe(47285000);
    expect(bs.totalLiabilitiesAndEquity).toBe(51910000);

    const receivable = accounts.find((a) => a.systemKey === "accounts_receivable")!;
    expect(accountMovement(receivable.id, journals, journalLines, { asOf: TODAY }).raw).toBe(9590000);
    const cash = accounts.find((a) => a.systemKey === "cash")!;
    const bank = accounts.find((a) => a.systemKey === "bank")!;
    const qris = accounts.find((a) => a.systemKey === "qris")!;
    expect(accountMovement(cash.id, journals, journalLines, { asOf: TODAY }).raw).toBe(6575000);
    expect(accountMovement(bank.id, journals, journalLines, { asOf: TODAY }).raw).toBe(18850000);
    expect(accountMovement(qris.id, journals, journalLines, { asOf: TODAY }).raw).toBe(14545000);
  });

  it("reconciles equity statement with balance sheet", () => {
    const eq = equityStatement(accounts, journals, journalLines, addDays(TODAY, -20), TODAY);
    expect(eq.beginningEquity).toBe(22615000);
    expect(eq.contributions).toBe(5000000);
    expect(eq.drawings).toBe(750000);
    expect(eq.netIncome).toBe(20420000);
    expect(eq.endingEquity).toBe(47285000);
    expect(eq.balanced).toBe(true);
  });

  it("reconciles cash flow with cash balances", () => {
    const cf = cashFlowStatement(accounts, journals, journalLines, addDays(TODAY, -20), TODAY);
    expect(cf.beginningCash).toBe(22915000);
    expect(cf.endingCash).toBe(39970000);
    expect(cf.netChange).toBe(17055000);
    expect(cf.balanced).toBe(true);
    expect(cf.categories.financing.total).toBe(4250000);
    expect(cf.categories.investing.total).toBe(-2500000);
    expect(cf.categories.operating.total).toBe(15305000);
  });
});

describe("journal validation and ledger", () => {
  it("rejects unbalanced and one-sided lines", () => {
    expect(() => validateJournalLines([{ accountId: "a", debit: 100, credit: 0 }])).toThrow();
    expect(() =>
      validateJournalLines([
        { accountId: "a", debit: 100, credit: 0 },
        { accountId: "b", debit: 0, credit: 90 },
      ]),
    ).toThrow(/tidak seimbang/);
    expect(() =>
      validateJournalLines([
        { accountId: "a", debit: 100, credit: 100 },
        { accountId: "b", debit: 0, credit: 0 },
      ]),
    ).toThrow();
  });

  it("accepts a balanced manual journal and ignores zero lines", () => {
    const lines = validateJournalLines([
      { accountId: "a", debit: 250000, credit: 0 },
      { accountId: "b", debit: 0, credit: 250000 },
      { accountId: "c", debit: 0, credit: 0 },
    ]);
    expect(lines).toHaveLength(2);
  });

  it("builds a running ledger for cash account", () => {
    const bank = SEED_ACCOUNTS.find((a) => a.systemKey === "bank")!;
    const ledger = accountLedger(bank, journals, journalLines);
    expect(ledger.opening).toBe(0);
    expect(ledger.closing).toBe(18850000);
    expect(ledger.rows.length).toBeGreaterThan(0);
  });

  it("generates sequential journal numbers per month", () => {
    const number = nextJournalNumber("2026-12-28", journals);
    const prefix = "JU-202612-";
    expect(number.startsWith(prefix)).toBe(true);
    const nums = journals.filter((j) => j.number.startsWith(prefix)).map((j) => Number(j.number.slice(prefix.length)));
    expect(Number(number.slice(prefix.length))).toBe(Math.max(0, ...nums) + 1);
  });
});
