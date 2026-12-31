"use client";

import { useMemo, useState } from "react";
import { Check as CheckIcon, Scale, TriangleAlert } from "lucide-react";
import { AccountingTabs } from "@/components/admin/AccountingTabs";
import { useAdmin } from "@/components/admin/AdminShell";
import { CsvButton, HintBanner, ReportCard, ReportTableWrap } from "@/components/admin/AdminKit";
import { Card, Field, Input, PageHeader } from "@/components/ui";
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
        title="Neraca saldo"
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
        <div className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium ${result.balanced ? "bg-moss-soft text-moss" : "bg-danger-soft text-danger"}`}>
          {result.balanced ? <CheckIcon className="h-4.5 w-4.5" /> : <TriangleAlert className="h-4.5 w-4.5" />}
          {result.balanced ? "Neraca saldo seimbang" : "Neraca saldo tidak seimbang"}
        </div>
      </Card>

      {!result.balanced ? (
        <HintBanner tone="rose">
          Selisih debit dan kredit {formatIDR(Math.abs(result.totalDebit - result.totalCredit))}. Periksa jurnal manual
          terbaru atau hubungi bantuan sebelum melanjutkan laporan.
        </HintBanner>
      ) : null}

      <ReportCard
        title={`Neraca saldo per ${formatDateID(asOf)}`}
        subtitle={`${sorted.length} akun · saldo debit dan kredit absolut dari mutasi buku besar.`}
      >
        <ReportTableWrap>
          <table className="data-table min-w-[44rem]">
            <thead>
              <tr>
                <th>Kode</th>
                <th>Nama akun</th>
                <th>Tipe</th>
                <th className="text-right">Debit</th>
                <th className="text-right">Kredit</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((row) => (
                <tr key={row.account.id} className={row.debit === 0 && row.credit === 0 ? "text-muted" : ""}>
                  <td className="tabular-nums text-xs font-medium text-ink-2">{row.account.code}</td>
                  <td className="font-medium text-ink">
                    {row.account.name}
                    {!row.account.isActive ? <span className="ml-1.5 text-xs font-normal text-muted">(nonaktif)</span> : null}
                  </td>
                  <td className="text-xs text-muted">{ACCOUNT_TYPE_LABEL[row.account.type]}</td>
                  <td className="text-right tabular-nums text-xs text-ink">
                    {row.debit !== 0 ? formatIDR(row.debit) : "0"}
                  </td>
                  <td className="text-right tabular-nums text-xs text-ink">
                    {row.credit !== 0 ? formatIDR(row.credit) : "0"}
                  </td>
                </tr>
              ))}
              {sorted.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-sm text-muted">
                    Belum ada saldo pada tanggal ini.
                  </td>
                </tr>
              ) : null}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-line bg-ink font-semibold text-white">
                <td className="text-xs" colSpan={3}>
                  <span className="inline-flex items-center gap-1.5">
                    <Scale className="h-3.5 w-3.5" />
                    Total
                  </span>
                </td>
                <td className="text-right tabular-nums text-xs">{formatIDR(result.totalDebit)}</td>
                <td className="text-right tabular-nums text-xs">{formatIDR(result.totalCredit)}</td>
              </tr>
            </tfoot>
          </table>
        </ReportTableWrap>
      </ReportCard>
    </div>
  );
}
