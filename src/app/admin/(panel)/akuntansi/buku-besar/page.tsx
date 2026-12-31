"use client";

import { useMemo, useState } from "react";
import { NotebookTabs } from "lucide-react";
import { AccountingTabs } from "@/components/admin/AccountingTabs";
import { useAdmin } from "@/components/admin/AdminShell";
import { CsvButton, PeriodBar, ReportCard, ReportTableWrap, StatCard, yearRange, type DateRange } from "@/components/admin/AdminKit";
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
        title="Buku besar"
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
            <StatCard label="Saldo awal" value={formatIDR(ledger.opening)} hint={`Sebelum ${formatDateID(range.from)}`} tone="ink" />
            <StatCard label="Total debit" value={formatIDR(totalDebit)} hint={`${ledger.rows.length} mutasi`} tone="sky" />
            <StatCard label="Total kredit" value={formatIDR(totalCredit)} hint={`Periode ${formatDateID(range.from)} sampai ${formatDateID(range.to)}`} tone="sun" />
            <StatCard label="Saldo akhir" value={formatIDR(ledger.closing)} hint={`Per ${formatDateID(range.to)}`} tone="mint" />
          </div>

          <ReportCard
            title={`${account.code} · ${account.name}`}
            subtitle={`Saldo berjalan dihitung sesuai saldo normal (${normalBalanceLabel(account.normalBalance).toLowerCase()}).`}
          >
            {ledger.rows.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-muted">
                Tidak ada mutasi pada periode ini. Saldo awal dan akhir sama: {formatIDR(ledger.opening)}.
              </p>
            ) : (
              <ReportTableWrap>
                <table className="data-table min-w-[44rem]">
                  <thead>
                    <tr>
                      <th>Tanggal</th>
                      <th>Jurnal</th>
                      <th>Keterangan</th>
                      <th className="text-right">Debit</th>
                      <th className="text-right">Kredit</th>
                      <th className="text-right">Saldo</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="bg-paper">
                      <td className="text-xs font-medium text-muted" colSpan={5}>
                        Saldo awal per {formatDateID(range.from)}
                      </td>
                      <td className="text-right tabular-nums text-xs font-medium text-ink">
                        {formatIDR(ledger.opening)}
                      </td>
                    </tr>
                    {ledger.rows.map(({ journal, line, balance }) => (
                      <tr key={line.id}>
                        <td className="text-xs whitespace-nowrap text-ink-2">{formatDateID(journal.date)}</td>
                        <td className="tabular-nums text-xs font-medium text-ink-2">{journal.number}</td>
                        <td>
                          <span className="block text-xs font-medium text-ink-2">{line.memo || journal.memo}</span>
                          {line.memo && line.memo !== journal.memo ? (
                            <span className="mt-0.5 block text-xs text-muted">{journal.memo}</span>
                          ) : null}
                        </td>
                        <td className="text-right tabular-nums text-xs text-ink">
                          {line.debit > 0 ? formatIDR(line.debit) : "0"}
                        </td>
                        <td className="text-right tabular-nums text-xs text-ink">
                          {line.credit > 0 ? formatIDR(line.credit) : "0"}
                        </td>
                        <td className="text-right tabular-nums text-xs font-medium text-ink">
                          {formatIDR(balance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-line bg-ink font-semibold text-white">
                      <td className="text-xs" colSpan={3}>
                        Saldo akhir per {formatDateID(range.to)}
                      </td>
                      <td className="text-right tabular-nums text-xs">{formatIDR(totalDebit)}</td>
                      <td className="text-right tabular-nums text-xs">{formatIDR(totalCredit)}</td>
                      <td className="text-right tabular-nums text-xs">{formatIDR(ledger.closing)}</td>
                    </tr>
                  </tfoot>
                </table>
              </ReportTableWrap>
            )}
          </ReportCard>
        </>
      )}
    </div>
  );
}
