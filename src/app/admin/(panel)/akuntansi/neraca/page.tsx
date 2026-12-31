"use client";

import { useMemo, useState } from "react";
import { Check as CheckIcon, TriangleAlert } from "lucide-react";
import { AccountingTabs } from "@/components/admin/AccountingTabs";
import { useAdmin } from "@/components/admin/AdminShell";
import { CsvButton, HintBanner, ReportCard, ReportTableWrap } from "@/components/admin/AdminKit";
import { Badge, Card, Field, Input, PageHeader } from "@/components/ui";
import { balanceSheet } from "@/lib/accounting";
import { formatDateID, todayDateKey } from "@/lib/time";
import { formatIDR } from "@/lib/utils";

export default function BalanceSheetPage() {
  const { snapshot } = useAdmin();
  const [asOf, setAsOf] = useState(() => todayDateKey());

  const report = useMemo(() => {
    if (!snapshot) return null;
    return balanceSheet(snapshot.accounts, snapshot.journals, snapshot.journalLines, asOf);
  }, [snapshot, asOf]);

  if (!snapshot || !report) return null;

  const assets = [...report.assets].sort((a, b) => a.account.code.localeCompare(b.account.code));
  const liabilities = [...report.liabilities].sort((a, b) => a.account.code.localeCompare(b.account.code));
  const equity = [...report.equityAccounts].sort((a, b) => a.account.code.localeCompare(b.account.code));

  const exportRows = () => [
    ["Neraca (Laporan Posisi Keuangan)", `Per ${asOf}`],
    [],
    ["ASET", "Nominal"],
    ...assets.map((r) => [`${r.account.code} ${r.account.name}`, r.amount]),
    ["Total Aset", report.totalAssets],
    [],
    ["LIABILITAS", "Nominal"],
    ...liabilities.map((r) => [`${r.account.code} ${r.account.name}`, r.amount]),
    ["Total Liabilitas", report.totalLiabilities],
    [],
    ["EKUITAS", "Nominal"],
    ...equity.map((r) => [`${r.account.code} ${r.account.name}`, r.amount]),
    ["Laba (rugi) belum ditutup", report.unclosedEarnings],
    ["Total Ekuitas", report.totalEquity],
    [],
    ["Total Liabilitas dan Ekuitas", report.totalLiabilitiesAndEquity],
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Neraca"
        description="Laporan posisi keuangan: aset sama dengan liabilitas ditambah ekuitas pada tanggal tertentu."
        actions={<CsvButton filename={`neraca-${asOf}.csv`} rows={exportRows} />}
      />
      <AccountingTabs />

      <Card className="flex flex-wrap items-end justify-between gap-4 p-4 sm:p-5">
        <Field label="Per tanggal" className="w-full max-w-xs">
          <Input type="date" value={asOf} onChange={(e) => e.target.value && setAsOf(e.target.value)} />
        </Field>
        <div
          className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium ${
            report.balanced ? "bg-moss-soft text-moss" : "bg-danger-soft text-danger"
          }`}
        >
          {report.balanced ? <CheckIcon className="h-4.5 w-4.5" /> : <TriangleAlert className="h-4.5 w-4.5" />}
          {report.balanced ? "Neraca seimbang" : "Neraca tidak seimbang"}
        </div>
      </Card>

      {!report.balanced ? (
        <HintBanner tone="rose">
          Aset {formatIDR(report.totalAssets)} tidak sama dengan liabilitas ditambah ekuitas{" "}
          {formatIDR(report.totalLiabilitiesAndEquity)}. Selisih{" "}
          {formatIDR(Math.abs(report.totalAssets - report.totalLiabilitiesAndEquity))}. Periksa jurnal manual terbaru.
        </HintBanner>
      ) : null}

      <ReportCard
        title={`Laporan posisi keuangan per ${formatDateID(asOf)}`}
        subtitle="Aset, liabilitas, dan ekuitas beserta saldo masing-masing akun pada tanggal laporan."
      >
        <ReportTableWrap>
          <table className="data-table min-w-[44rem]">
            <thead>
              <tr>
                <th>Kode</th>
                <th>Nama akun</th>
                <th>Kelompok</th>
                <th className="text-right">Nominal</th>
              </tr>
            </thead>
            <tbody>
              {assets.length === 0 ? (
                <tr>
                  <td colSpan={4} className="text-xs text-muted">
                    Belum ada aset.
                  </td>
                </tr>
              ) : (
                assets.map((row) => (
                  <tr key={row.account.id}>
                    <td className="tabular-nums text-xs font-medium text-muted">{row.account.code}</td>
                    <td className="font-medium text-ink">{row.account.name}</td>
                    <td>
                      <Badge tone="sky">Aset</Badge>
                    </td>
                    <td className="text-right tabular-nums text-xs font-medium text-ink">{formatIDR(row.amount)}</td>
                  </tr>
                ))
              )}
              <tr className="bg-paper font-semibold text-ink">
                <td colSpan={3} className="text-xs">
                  Total aset
                </td>
                <td className="text-right tabular-nums text-xs">{formatIDR(report.totalAssets)}</td>
              </tr>

              {liabilities.length === 0 ? (
                <tr>
                  <td colSpan={4} className="text-xs text-muted">
                    Belum ada liabilitas.
                  </td>
                </tr>
              ) : (
                liabilities.map((row) => (
                  <tr key={row.account.id}>
                    <td className="tabular-nums text-xs font-medium text-muted">{row.account.code}</td>
                    <td className="font-medium text-ink">{row.account.name}</td>
                    <td>
                      <Badge tone="sun">Liabilitas</Badge>
                    </td>
                    <td className="text-right tabular-nums text-xs font-medium text-ink">{formatIDR(row.amount)}</td>
                  </tr>
                ))
              )}
              <tr className="bg-paper font-semibold text-ink">
                <td colSpan={3} className="text-xs">
                  Total liabilitas
                </td>
                <td className="text-right tabular-nums text-xs">{formatIDR(report.totalLiabilities)}</td>
              </tr>

              {equity.map((row) => (
                <tr key={row.account.id}>
                  <td className="tabular-nums text-xs font-medium text-muted">{row.account.code}</td>
                  <td className="font-medium text-ink">{row.account.name}</td>
                  <td>
                    <Badge tone="mint">Ekuitas</Badge>
                  </td>
                  <td className="text-right tabular-nums text-xs font-medium text-ink">{formatIDR(row.amount)}</td>
                </tr>
              ))}
              <tr>
                <td />
                <td>
                  <span className="block font-medium text-ink">Laba (rugi) belum ditutup</span>
                  <span className="mt-0.5 block text-xs text-muted">
                    Akumulasi pendapatan dikurangi beban sampai tanggal laporan
                  </span>
                </td>
                <td>
                  <Badge tone="mint">Ekuitas</Badge>
                </td>
                <td className="text-right tabular-nums text-xs font-medium text-ink">
                  {formatIDR(report.unclosedEarnings)}
                </td>
              </tr>
              <tr className="bg-paper font-semibold text-ink">
                <td colSpan={3} className="text-xs">
                  Total ekuitas
                </td>
                <td className="text-right tabular-nums text-xs">{formatIDR(report.totalEquity)}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-line bg-ink font-semibold text-white">
                <td colSpan={3} className="text-xs">
                  Total liabilitas dan ekuitas
                </td>
                <td className="text-right tabular-nums text-xs">{formatIDR(report.totalLiabilitiesAndEquity)}</td>
              </tr>
            </tfoot>
          </table>
        </ReportTableWrap>
      </ReportCard>

      <HintBanner tone={report.balanced ? "mint" : "rose"}>
        {report.balanced
          ? `Neraca seimbang per ${formatDateID(asOf, { day: "numeric", month: "long", year: "numeric" })}. Total aset ${formatIDR(report.totalAssets)}.`
          : `Total aset ${formatIDR(report.totalAssets)} berbeda dengan total liabilitas dan ekuitas ${formatIDR(report.totalLiabilitiesAndEquity)}.`}
      </HintBanner>
    </div>
  );
}
