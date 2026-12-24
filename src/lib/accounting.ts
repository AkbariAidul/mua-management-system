import { addDays, toDateKey } from "./time";
import type {
  Account,
  AccountType,
  ClosedPeriod,
  Journal,
  JournalLine,
  JournalSource,
  NormalBalance,
} from "./types";

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  asset: "Aset",
  liability: "Liabilitas",
  equity: "Ekuitas",
  revenue: "Pendapatan",
  expense: "Beban",
};

export const JOURNAL_SOURCE_LABEL: Record<JournalSource, string> = {
  payment: "Pembayaran",
  revenue: "Pendapatan",
  expense: "Beban",
  manual: "Manual",
  reversal: "Jurnal balik",
  opening: "Saldo awal",
};

export interface JournalLineDraft {
  accountId: string;
  debit: number;
  credit: number;
  memo?: string;
}

export function validateJournalLines(lines: JournalLineDraft[]): JournalLineDraft[] {
  const cleaned = lines
    .map((line) => ({
      accountId: line.accountId,
      debit: Math.round(Number(line.debit) || 0),
      credit: Math.round(Number(line.credit) || 0),
      memo: line.memo?.trim() ?? "",
    }))
    .filter((line) => line.debit !== 0 || line.credit !== 0);

  if (cleaned.length < 2) throw new Error("Jurnal membutuhkan minimal dua baris.");
  let totalDebit = 0;
  let totalCredit = 0;
  for (const line of cleaned) {
    if (!line.accountId) throw new Error("Setiap baris jurnal harus memilih akun.");
    if (line.debit < 0 || line.credit < 0) throw new Error("Nominal debit dan kredit tidak boleh negatif.");
    if (line.debit > 0 && line.credit > 0) throw new Error("Satu baris hanya boleh berisi debit atau kredit.");
    totalDebit += line.debit;
    totalCredit += line.credit;
  }
  if (totalDebit <= 0) throw new Error("Total debit harus lebih dari 0.");
  if (totalDebit !== totalCredit) {
    throw new Error(`Jurnal tidak seimbang. Total debit ${totalDebit}, total kredit ${totalCredit}.`);
  }
  return cleaned;
}

export function isPeriodClosed(dateOrPeriod: string, closedPeriods: ClosedPeriod[]): boolean {
  const period = dateOrPeriod.length === 7 ? dateOrPeriod : dateOrPeriod.slice(0, 7);
  return closedPeriods.some((p) => p.period === period);
}

export function assertPeriodOpen(date: string, closedPeriods: ClosedPeriod[]): void {
  if (isPeriodClosed(date, closedPeriods)) {
    throw new Error(`Periode ${date.slice(0, 7)} sudah ditutup. Gunakan jurnal balik di periode berjalan.`);
  }
}

export function nextJournalNumber(date: string, journals: Pick<Journal, "number">[]): string {
  const prefix = `JU-${date.slice(0, 7).replace("-", "")}-`;
  let max = 0;
  for (const j of journals) {
    if (!j.number.startsWith(prefix)) continue;
    const n = Number(j.number.slice(prefix.length));
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `${prefix}${String(max + 1).padStart(4, "0")}`;
}

export function findAccountByKey(accounts: Account[], systemKey: string): Account | undefined {
  return accounts.find((a) => a.systemKey === systemKey);
}

export function requireAccountByKey(accounts: Account[], systemKey: string): Account {
  const account = findAccountByKey(accounts, systemKey);
  if (!account) throw new Error(`Akun sistem '${systemKey}' belum tersedia di bagan akun.`);
  return account;
}

function journalMap(journals: Journal[]): Map<string, Journal> {
  return new Map(journals.map((j) => [j.id, j]));
}

function inRange(date: string, from?: string, to?: string): boolean {
  if (from && date < from) return false;
  if (to && date > to) return false;
  return true;
}

export interface AccountMovement {
  debit: number;
  credit: number;
  raw: number; // debit - credit
}

export function accountMovement(
  accountId: string,
  journals: Journal[],
  lines: JournalLine[],
  filter?: { from?: string; to?: string; asOf?: string },
): AccountMovement {
  const map = journalMap(journals);
  let debit = 0;
  let credit = 0;
  for (const line of lines) {
    if (line.accountId !== accountId) continue;
    const journal = map.get(line.journalId);
    if (!journal) continue;
    if (filter?.asOf && journal.date > filter.asOf) continue;
    if (!inRange(journal.date, filter?.from, filter?.to)) continue;
    debit += line.debit;
    credit += line.credit;
  }
  return { debit, credit, raw: debit - credit };
}

export function normalBalanceAmount(account: Pick<Account, "normalBalance">, raw: number): number {
  return account.normalBalance === "debit" ? raw : -raw;
}

export interface TrialBalanceRow {
  account: Account;
  debit: number;
  credit: number;
}

export function trialBalance(accounts: Account[], journals: Journal[], lines: JournalLine[], asOf?: string): {
  rows: TrialBalanceRow[];
  totalDebit: number;
  totalCredit: number;
  balanced: boolean;
} {
  const rows: TrialBalanceRow[] = [];
  let totalDebit = 0;
  let totalCredit = 0;
  for (const account of accounts) {
    const { raw } = accountMovement(account.id, journals, lines, { asOf });
    if (raw === 0 && !account.isActive) continue;
    const debit = raw > 0 ? raw : 0;
    const credit = raw < 0 ? -raw : 0;
    totalDebit += debit;
    totalCredit += credit;
    rows.push({ account, debit, credit });
  }
  return { rows, totalDebit, totalCredit, balanced: totalDebit === totalCredit };
}

function periodBalanceByType(
  accounts: Account[],
  journals: Journal[],
  lines: JournalLine[],
  type: AccountType,
  from?: string,
  to?: string,
): number {
  let total = 0;
  for (const account of accounts) {
    if (account.type !== type) continue;
    const { raw } = accountMovement(account.id, journals, lines, { from, to });
    // Revenue/liability/equity are credit-positive; asset/expense debit-positive.
    total += type === "asset" || type === "expense" ? raw : -raw;
  }
  return total;
}

export interface IncomeStatement {
  revenues: Array<{ account: Account; amount: number }>;
  expenses: Array<{ account: Account; amount: number }>;
  totalRevenue: number;
  totalExpense: number;
  netIncome: number;
}

export function incomeStatement(
  accounts: Account[],
  journals: Journal[],
  lines: JournalLine[],
  from: string,
  to: string,
): IncomeStatement {
  const revenues: IncomeStatement["revenues"] = [];
  const expenses: IncomeStatement["expenses"] = [];
  let totalRevenue = 0;
  let totalExpense = 0;
  for (const account of accounts) {
    const { raw } = accountMovement(account.id, journals, lines, { from, to });
    if (raw === 0 && !account.isActive) continue;
    if (account.type === "revenue") {
      const amount = -raw;
      totalRevenue += amount;
      revenues.push({ account, amount });
    } else if (account.type === "expense") {
      const amount = raw;
      totalExpense += amount;
      expenses.push({ account, amount });
    }
  }
  return {
    revenues,
    expenses,
    totalRevenue,
    totalExpense,
    netIncome: totalRevenue - totalExpense,
  };
}

export interface BalanceSheet {
  assets: Array<{ account: Account; amount: number }>;
  liabilities: Array<{ account: Account; amount: number }>;
  equityAccounts: Array<{ account: Account; amount: number }>;
  totalAssets: number;
  totalLiabilities: number;
  totalEquityAccounts: number;
  unclosedEarnings: number;
  totalEquity: number;
  totalLiabilitiesAndEquity: number;
  balanced: boolean;
}

export function balanceSheet(accounts: Account[], journals: Journal[], lines: JournalLine[], asOf: string): BalanceSheet {
  const assets: BalanceSheet["assets"] = [];
  const liabilities: BalanceSheet["liabilities"] = [];
  const equityAccounts: BalanceSheet["equityAccounts"] = [];
  let totalAssets = 0;
  let totalLiabilities = 0;
  let totalEquityAccounts = 0;

  for (const account of accounts) {
    const { raw } = accountMovement(account.id, journals, lines, { asOf });
    if (raw === 0 && !account.isActive) continue;
    if (account.type === "asset") {
      totalAssets += raw;
      assets.push({ account, amount: raw });
    } else if (account.type === "liability") {
      const amount = -raw;
      totalLiabilities += amount;
      liabilities.push({ account, amount });
    } else if (account.type === "equity") {
      const amount = -raw;
      totalEquityAccounts += amount;
      equityAccounts.push({ account, amount });
    }
  }

  const revenueCum = periodBalanceByType(accounts, journals, lines, "revenue", undefined, asOf);
  const expenseCum = periodBalanceByType(accounts, journals, lines, "expense", undefined, asOf);
  const unclosedEarnings = revenueCum - expenseCum;
  const totalEquity = totalEquityAccounts + unclosedEarnings;
  const totalLiabilitiesAndEquity = totalLiabilities + totalEquity;

  return {
    assets,
    liabilities,
    equityAccounts,
    totalAssets,
    totalLiabilities,
    totalEquityAccounts,
    unclosedEarnings,
    totalEquity,
    totalLiabilitiesAndEquity,
    balanced: totalAssets === totalLiabilitiesAndEquity,
  };
}

export interface EquityStatement {
  from: string;
  to: string;
  beginningEquity: number;
  contributions: number;
  drawings: number;
  netIncome: number;
  endingEquity: number;
  computedEndingEquity: number;
  balanced: boolean;
}

export function equityStatement(
  accounts: Account[],
  journals: Journal[],
  lines: JournalLine[],
  from: string,
  to: string,
): EquityStatement {
  const beginning = balanceSheet(accounts, journals, lines, addDays(from, -1)).totalEquity;
  const map = journalMap(journals);
  const equityIds = new Set(accounts.filter((a) => a.type === "equity").map((a) => a.id));
  let contributions = 0;
  let drawings = 0;
  for (const line of lines) {
    const journal = map.get(line.journalId);
    if (!journal || !inRange(journal.date, from, to)) continue;
    if (!equityIds.has(line.accountId)) continue;
    contributions += line.credit;
    drawings += line.debit;
  }
  const netIncome = incomeStatement(accounts, journals, lines, from, to).netIncome;
  const endingEquity = balanceSheet(accounts, journals, lines, to).totalEquity;
  const computed = beginning + contributions - drawings + netIncome;
  return {
    from,
    to,
    beginningEquity: beginning,
    contributions,
    drawings,
    netIncome,
    endingEquity,
    computedEndingEquity: computed,
    balanced: computed === endingEquity,
  };
}

export type CashFlowCategory = "operating" | "investing" | "financing";

export const CASH_FLOW_LABEL: Record<CashFlowCategory, string> = {
  operating: "Aktivitas operasi",
  investing: "Aktivitas investasi",
  financing: "Aktivitas pendanaan",
};

export interface CashFlowItem {
  journalId: string;
  date: string;
  number: string;
  memo: string;
  amount: number;
  category: CashFlowCategory;
}

export interface CashFlowStatement {
  from: string;
  to: string;
  items: CashFlowItem[];
  categories: Record<CashFlowCategory, { items: CashFlowItem[]; total: number }>;
  netChange: number;
  beginningCash: number;
  endingCash: number;
  computedEndingCash: number;
  balanced: boolean;
}

export function cashBalance(accounts: Account[], journals: Journal[], lines: JournalLine[], asOf?: string): number {
  const cashIds = new Set(accounts.filter((a) => a.isCash).map((a) => a.id));
  const map = journalMap(journals);
  let total = 0;
  for (const line of lines) {
    if (!cashIds.has(line.accountId)) continue;
    const journal = map.get(line.journalId);
    if (!journal) continue;
    if (asOf && journal.date > asOf) continue;
    total += line.debit - line.credit;
  }
  return total;
}

function classifyCashFlow(
  nonCashAccounts: Account[],
): CashFlowCategory {
  const investing = nonCashAccounts.some(
    (a) => a.type === "asset" && a.systemKey !== "accounts_receivable",
  );
  if (investing) return "investing";
  const financing = nonCashAccounts.some(
    (a) =>
      a.type === "equity" ||
      (a.type === "liability" && a.systemKey !== "customer_deposit"),
  );
  if (financing) return "financing";
  return "operating";
}

export function cashFlowStatement(
  accounts: Account[],
  journals: Journal[],
  lines: JournalLine[],
  from: string,
  to: string,
): CashFlowStatement {
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const linesByJournal = new Map<string, JournalLine[]>();
  for (const line of lines) {
    const list = linesByJournal.get(line.journalId) ?? [];
    list.push(line);
    linesByJournal.set(line.journalId, list);
  }
  const items: CashFlowItem[] = [];
  for (const journal of journals) {
    if (!inRange(journal.date, from, to)) continue;
    const jLines = linesByJournal.get(journal.id) ?? [];
    const cashLines = jLines.filter((l) => accountById.get(l.accountId)?.isCash);
    if (cashLines.length === 0) continue;
    const amount = cashLines.reduce((sum, l) => sum + l.debit - l.credit, 0);
    if (amount === 0) continue;
    const nonCash = jLines
      .filter((l) => !accountById.get(l.accountId)?.isCash)
      .map((l) => accountById.get(l.accountId))
      .filter((a): a is Account => !!a);
    const category = classifyCashFlow(nonCash);
    items.push({
      journalId: journal.id,
      date: journal.date,
      number: journal.number,
      memo: journal.memo,
      amount,
      category,
    });
  }
  const categories: CashFlowStatement["categories"] = {
    operating: { items: items.filter((i) => i.category === "operating"), total: 0 },
    investing: { items: items.filter((i) => i.category === "investing"), total: 0 },
    financing: { items: items.filter((i) => i.category === "financing"), total: 0 },
  };
  for (const key of Object.keys(categories) as CashFlowCategory[]) {
    categories[key].total = categories[key].items.reduce((sum, i) => sum + i.amount, 0);
  }
  const netChange = items.reduce((sum, i) => sum + i.amount, 0);
  const beginningCash = cashBalance(accounts, journals, lines, addDays(from, -1));
  const endingCash = cashBalance(accounts, journals, lines, to);
  return {
    from,
    to,
    items,
    categories,
    netChange,
    beginningCash,
    endingCash,
    computedEndingCash: beginningCash + netChange,
    balanced: beginningCash + netChange === endingCash,
  };
}

export function reversedJournalIds(journals: Pick<Journal, "id" | "reversalOf">[]): Set<string> {
  return new Set(journals.map((j) => j.reversalOf).filter((id): id is string => !!id));
}

export function accountLedger(
  account: Account,
  journals: Journal[],
  lines: JournalLine[],
  from?: string,
  to?: string,
): { opening: number; rows: Array<{ journal: Journal; line: JournalLine; balance: number }>; closing: number } {
  const map = journalMap(journals);
  let openingRaw = 0;
  const rows: Array<{ journal: Journal; line: JournalLine; balance: number }> = [];
  let runningRaw = 0;

  const sortedJournals = [...journals].sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number));
  const linesByJournal = new Map<string, JournalLine[]>();
  for (const line of lines) {
    if (line.accountId !== account.id) continue;
    const list = linesByJournal.get(line.journalId) ?? [];
    list.push(line);
    linesByJournal.set(line.journalId, list);
  }
  for (const journal of sortedJournals) {
    const jLines = linesByJournal.get(journal.id) ?? [];
    for (const line of jLines) {
      if (from && journal.date < from) {
        openingRaw += line.debit - line.credit;
        continue;
      }
      if (to && journal.date > to) continue;
      runningRaw += line.debit - line.credit;
      rows.push({
        journal,
        line,
        balance: normalBalanceAmount(account, openingRaw + runningRaw),
      });
    }
  }
  const opening = normalBalanceAmount(account, openingRaw);
  const closing = rows.length ? rows[rows.length - 1].balance : opening;
  return { opening, rows, closing };
}

export function currentPeriod(date: Date = new Date()): string {
  return toDateKey(date).slice(0, 7);
}

export function normalBalanceLabel(normal: NormalBalance): string {
  return normal === "debit" ? "Debit" : "Kredit";
}
