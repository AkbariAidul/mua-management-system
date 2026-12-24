"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, Scale, TriangleAlert } from "lucide-react";
import { AccountingTabs } from "@/components/admin/AccountingTabs";
import { useAdmin } from "@/components/admin/AdminShell";
import { CsvButton } from "@/components/admin/AdminKit";
import { Badge, Card, Field, Input, PageHeader } from "@/components/ui";
import { ACCOUNT_TYPE_LABEL, trialBalance } from "@/lib/accounting";
import { formatDateID, todayDateKey } from "@/lib/time";
import { formatIDR } from "@/lib/utils";
import type { AccountType } from "@/lib/types";

const TYPE_ORDER: AccountType[] = ["asset", "liability", "equity", "revenue", "expense"];

export default function TrialBalancePage() {
  const { snapshot } = useAdmin();
  const [asOf, setAsOf] = useState(() => todayDateKey());

  const result = useMemo(() => {
    if (!snapshot) return null;
    return trialBalance(snapshot.accounts, snapshot.journals, snapshot.journalLines, asOf);
  }, [snapshot, asOf]);

  if (!snapshot || !result) return null;

  const activeRows = result.rows.filter((r) => r.account.isActive || r.debit !== 0 || r.credit !== 0);
  const sorted = TYPE_ORDER.flatMap((type) =>
    activeRows.filter((r) => r.account.type === type).sort((a, b) => a.account.code.localeCompare(b.account.code)),
  );

  const exportRows = () => [
    ["Kode", "Nama Akun", "Tipe", "Debit", "Kredit"],
    ...sorted.map((r) => [r.account.code, r.account.name, ACCOUNT_TYPE_LABEL[r.account.type], r.debit, r.credit]),
    ["", "TOTAL", "", result.totalDebit, result.totalCredit],
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Neraca Saldo"
        description="Daftar saldo akhir semua akun per tanggal tertentu. Total debit harus sama dengan total kredit."
        actions={
          <CsvButton filename={`neraca-saldo-${asOf}.csv`} rows={exportRows} />
        }
      />
      <AccountingTabs />

      <Card className="flex flex-wrap items-end justify-between gap-4 p-4 sm:p-5">
        <Field label="Per tanggal" className="w-full max-w-xs">
          <Input type="date" value={asOf} onChange={(e) => e.target.value && setAsOf(e.target.value)} />
        </Field>
        <div className={`flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-bold ${result.balanced ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"}`}>
          {result.balanced ? <CheckCircle2 className="h-4.5 w-4.5" /> : <TriangleAlert className="h-4.5 w-4.5" />}
          {result.balanced ? "Neraca saldo seimbang" : "Neraca saldo tidak seimbang"}
        </div>
      </Card>

      {!result.balanced ? (
        <div className="rounded-3xl border border-rose-200 bg-rose-50/70 p-4 text-sm text-rose-700">
          Selisih debit dan kredit {formatIDR(Math.abs(result.totalDebit - result.totalCredit))}. Periksa jurnal manual
          terbaru atau hubungi bantuan sebelum melanjutkan laporan.
        </div>
      ) : null}

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 px-4 py-3.5 sm:px-5">
          <div>
            <h2 className="text-sm font-bold text-ink">Neraca Saldo per {formatDateID(asOf)}</h2>
            <p className="mt-0.5 text-xs text-muted">Saldo debit dan kredit absolut dari mutasi buku besar.</p>
          </div>
          <Badge tone="sky">{sorted.length} akun</Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead>
              <tr className="border-b border-line/70 text-[0.66rem] font-bold tracking-wider text-muted uppercase">
                <th className="px-4 py-2.5 sm:px-5">Kode</th>
                <th className="px-4 py-2.5">Nama akun</th>
                <th className="px-4 py-2.5">Tipe</th>
                <th className="px-4 py-2.5 text-right">Debit</th>
                <th className="px-4 py-2.5 text-right sm:px-5">Kredit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/50">
              {sorted.map((row) => (
                <tr key={row.account.id} className={row.debit === 0 && row.credit === 0 ? "text-muted" : ""}>
                  <td className="px-4 py-2.5 font-mono text-xs font-bold text-ink-2 sm:px-5">{row.account.code}</td>
                  <td className="px-4 py-2.5 font-semibold text-ink">
                    {row.account.name}
                    {!row.account.isActive ? <span className="ml-1.5 text-xs font-normal text-muted">(nonaktif)</span> : null}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-muted">{ACCOUNT_TYPE_LABEL[row.account.type]}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-xs text-ink tabular-nums">
                    {row.debit !== 0 ? formatIDR(row.debit) : "—"}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-xs text-ink tabular-nums sm:px-5">
                    {row.credit !== 0 ? formatIDR(row.credit) : "—"}
                  </td>
                </tr>
              ))}
              {sorted.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-muted">
                    Belum ada saldo pada tanggal ini.
                  </td>
                </tr>
              ) : null}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-line bg-ink font-bold text-white">
                <td className="px-4 py-3 text-xs sm:px-5" colSpan={3}>
                  <span className="inline-flex items-center gap-1.5">
                    <Scale className="h-3.5 w-3.5 text-sky" />
                    Total
                  </span>
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">{formatIDR(result.totalDebit)}</td>
                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums sm:px-5">{formatIDR(result.totalCredit)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>
    </div>
  );
}
