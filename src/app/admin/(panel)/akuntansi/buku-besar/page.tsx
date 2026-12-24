"use client";

import { useMemo, useState } from "react";
import { NotebookTabs } from "lucide-react";
import { AccountingTabs } from "@/components/admin/AccountingTabs";
import { useAdmin } from "@/components/admin/AdminShell";
import { CsvButton, PeriodBar, yearRange, type DateRange } from "@/components/admin/AdminKit";
import { Badge, Card, EmptyState, PageHeader, Select } from "@/components/ui";
import { ACCOUNT_TYPE_LABEL, accountLedger, normalBalanceLabel } from "@/lib/accounting";
import { formatDateID } from "@/lib/time";
import { formatIDR } from "@/lib/utils";
import type { AccountType } from "@/lib/types";

const TYPE_ORDER: AccountType[] = ["asset", "liability", "equity", "revenue", "expense"];

export default function GeneralLedgerPage() {
  const { snapshot } = useAdmin();
  const [range, setRange] = useState<DateRange>(() => yearRange());
  const accounts = useMemo(
    () => [...(snapshot?.accounts ?? [])].sort((a, b) => a.code.localeCompare(b.code)),
    [snapshot],
  );
  const [accountId, setAccountId] = useState<string>("");

  const effectiveAccountId = accountId || accounts.find((a) => a.isCash && a.isActive)?.id || accounts[0]?.id || "";
  const account = accounts.find((a) => a.id === effectiveAccountId) ?? null;
  const journalMap = useMemo(() => new Map((snapshot?.journals ?? []).map((j) => [j.id, j])), [snapshot]);

  const ledger = useMemo(() => {
    if (!snapshot || !account) return null;
    return accountLedger(account, snapshot.journals, snapshot.journalLines, range.from, range.to);
  }, [snapshot, account, range]);

  if (!snapshot) return null;

  const totalDebit = ledger ? ledger.rows.reduce((s, r) => s + r.line.debit, 0) : 0;
  const totalCredit = ledger ? ledger.rows.reduce((s, r) => s + r.line.credit, 0) : 0;

  const exportRows = () => {
    if (!account || !ledger) return [];
    const rows: Array<Array<string | number>> = [
      [account.code, account.name, "Saldo awal", "", "", "", ledger.opening],
    ];
    for (const row of ledger.rows) {
      rows.push([
        row.journal.date,
        row.journal.number,
        row.journal.memo,
        row.line.memo,
        row.line.debit,
        row.line.credit,
        row.balance,
      ]);
    }
    rows.push(["", "", "Saldo akhir", "", totalDebit, totalCredit, ledger.closing]);
    return rows;
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Buku Besar"
        description="Mutasi debit, kredit, dan saldo berjalan untuk setiap akun dalam periode yang dipilih."
        actions={
          account ? (
            <CsvButton filename={`buku-besar-${account.code}-${range.from}-${range.to}.csv`} rows={exportRows} />
          ) : null
        }
      />
      <AccountingTabs />

      <div className="grid gap-3 lg:grid-cols-12">
        <Card className="p-3.5 sm:p-4 lg:col-span-5">
          <p className="label">Pilih akun</p>
          <Select value={effectiveAccountId} onChange={(e) => setAccountId(e.target.value)} aria-label="Pilih akun buku besar">
            {TYPE_ORDER.map((type) => {
              const group = accounts.filter((a) => a.type === type);
              if (group.length === 0) return null;
              return (
                <optgroup key={type} label={ACCOUNT_TYPE_LABEL[type]}>
                  {group.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.code} · {acc.name}
                      {!acc.isActive ? " (nonaktif)" : ""}
                    </option>
                  ))}
                </optgroup>
              );
            })}
          </Select>
          {account ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <Badge tone="sky">{ACCOUNT_TYPE_LABEL[account.type]}</Badge>
              <Badge tone="neutral">Saldo normal {normalBalanceLabel(account.normalBalance).toLowerCase()}</Badge>
              {account.isCash ? <Badge tone="mint">Akun kas</Badge> : null}
              {account.systemKey ? <Badge tone="ink">Akun sistem</Badge> : null}
            </div>
          ) : null}
        </Card>
        <div className="lg:col-span-7">
          <PeriodBar range={range} onChange={setRange} />
        </div>
      </div>

      {!account || !ledger ? (
        <EmptyState title="Pilih akun" description="Tidak ada akun yang bisa ditampilkan." icon={<NotebookTabs className="h-5 w-5" />} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="p-4">
              <p className="text-[0.68rem] font-bold tracking-wider text-muted uppercase">Saldo awal</p>
              <p className="mt-1.5 font-display text-xl font-semibold text-ink">{formatIDR(ledger.opening)}</p>
              <p className="mt-1 text-[0.7rem] text-muted">Sebelum {formatDateID(range.from)}</p>
            </Card>
            <Card className="p-4">
              <p className="text-[0.68rem] font-bold tracking-wider text-muted uppercase">Total debit</p>
              <p className="mt-1.5 font-display text-xl font-semibold text-ink">{formatIDR(totalDebit)}</p>
              <p className="mt-1 text-[0.7rem] text-muted">{ledger.rows.length} mutasi</p>
            </Card>
            <Card className="p-4">
              <p className="text-[0.68rem] font-bold tracking-wider text-muted uppercase">Total kredit</p>
              <p className="mt-1.5 font-display text-xl font-semibold text-ink">{formatIDR(totalCredit)}</p>
              <p className="mt-1 text-[0.7rem] text-muted">Periode {formatDateID(range.from)} – {formatDateID(range.to)}</p>
            </Card>
            <Card className="border-sky/60 bg-sky-soft/40 p-4">
              <p className="text-[0.68rem] font-bold tracking-wider text-[#075985] uppercase">Saldo akhir</p>
              <p className="mt-1.5 font-display text-xl font-semibold text-ink">{formatIDR(ledger.closing)}</p>
              <p className="mt-1 text-[0.7rem] text-muted">Per {formatDateID(range.to)}</p>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="border-b border-line/70 px-4 py-3.5 sm:px-5">
              <h2 className="text-sm font-bold text-ink">
                {account.code} · {account.name}
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Saldo berjalan dihitung sesuai saldo normal ({normalBalanceLabel(account.normalBalance).toLowerCase()}).
              </p>
            </div>
            {ledger.rows.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">
                Tidak ada mutasi pada periode ini. Saldo awal dan akhir sama: {formatIDR(ledger.opening)}.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[44rem] text-left text-sm">
                  <thead>
                    <tr className="border-b border-line/70 text-[0.66rem] font-bold tracking-wider text-muted uppercase">
                      <th className="px-4 py-2.5 sm:px-5">Tanggal</th>
                      <th className="px-4 py-2.5">Jurnal</th>
                      <th className="px-4 py-2.5">Keterangan</th>
                      <th className="px-4 py-2.5 text-right">Debit</th>
                      <th className="px-4 py-2.5 text-right">Kredit</th>
                      <th className="px-4 py-2.5 text-right sm:px-5">Saldo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/50">
                    <tr className="bg-ice/60 text-xs">
                      <td className="px-4 py-2.5 font-semibold text-muted sm:px-5" colSpan={5}>
                        Saldo awal per {formatDateID(range.from)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold text-ink tabular-nums sm:px-5">
                        {formatIDR(ledger.opening)}
                      </td>
                    </tr>
                    {ledger.rows.map(({ journal, line, balance }) => (
                      <tr key={line.id}>
                        <td className="px-4 py-2.5 text-xs whitespace-nowrap text-ink-2 sm:px-5">{formatDateID(journal.date)}</td>
                        <td className="px-4 py-2.5 font-mono text-xs font-bold text-ink-2">{journal.number}</td>
                        <td className="px-4 py-2.5">
                          <span className="block text-xs font-medium text-ink-2">{line.memo || journal.memo}</span>
                          {line.memo && line.memo !== journal.memo ? (
                            <span className="mt-0.5 block text-[0.68rem] text-muted">{journal.memo}</span>
                          ) : null}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs text-ink tabular-nums">
                          {line.debit > 0 ? formatIDR(line.debit) : "—"}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs text-ink tabular-nums">
                          {line.credit > 0 ? formatIDR(line.credit) : "—"}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold text-ink tabular-nums sm:px-5">
                          {formatIDR(balance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-line bg-ice/70 font-bold text-ink">
                      <td className="px-4 py-2.5 text-xs sm:px-5" colSpan={3}>
                        Saldo akhir per {formatDateID(range.to)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">{formatIDR(totalDebit)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">{formatIDR(totalCredit)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums sm:px-5">{formatIDR(ledger.closing)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
      <span className="hidden">{journalMap ? null : null}</span>
    </div>
  );
}
