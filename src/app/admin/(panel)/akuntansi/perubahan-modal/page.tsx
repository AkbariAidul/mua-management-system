"use client";

import { useMemo, useState } from "react";
import { AccountingTabs } from "@/components/admin/AccountingTabs";
import { useAdmin } from "@/components/admin/AdminShell";
import {
  CsvButton,
  HintBanner,
  PeriodBar,
  ReportCard,
  ReportTableWrap,
  monthRange,
  type DateRange,
} from "@/components/admin/AdminKit";
import { PageHeader } from "@/components/ui";
import { equityStatement } from "@/lib/accounting";
import { formatDateID } from "@/lib/time";
import { formatIDR } from "@/lib/utils";

export default function EquityStatementPage() {
  const { snapshot } = useAdmin();
  const [range, setRange] = useState<DateRange>(() => monthRange());

  const report = useMemo(() => {
    if (!snapshot) return null;
    return equityStatement(snapshot.accounts, snapshot.journals, snapshot.journalLines, range.from, range.to);
  }, [snapshot, range]);

  if (!snapshot || !report) return null;

  const exportRows = () => [
    ["Laporan Perubahan Modal", `${range.from} s.d. ${range.to}`],
    [],
    ["Modal awal", report.beginningEquity],
    ["Setoran modal (tambahan)", report.contributions],
    ["Prive / penarikan", -report.drawings],
    ["Laba (rugi) bersih periode", report.netIncome],
    ["Modal akhir", report.computedEndingEquity],
  ];

  const rows: Array<{ label: string; note?: string; amount: number; negative?: boolean }> = [
    {
      label: "Modal awal",
      note: `Per ${formatDateID(range.from, { day: "numeric", month: "long", year: "numeric" })} sebelum periode`,
      amount: report.beginningEquity,
    },
    { label: "Setoran modal", note: "Tambahan modal pemilik", amount: report.contributions },
    { label: "Prive / penarikan", note: "Pengambilan pribadi pemilik", amount: -report.drawings, negative: true },
    { label: "Laba (rugi) bersih periode", note: "Dari laporan laba rugi periode ini", amount: report.netIncome },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Laporan perubahan modal"
        description="Modal awal ditambah setoran, dikurangi prive, ditambah laba bersih periode berjalan."
        actions={<CsvButton filename={`perubahan-modal-${range.from}-${range.to}.csv`} rows={exportRows} />}
      />
      <AccountingTabs />
      <PeriodBar range={range} onChange={setRange} />

      <HintBanner tone={report.balanced ? "mint" : "rose"}>
        {report.balanced ? (
          "Modal akhir hasil perhitungan sama dengan total ekuitas di neraca per tanggal akhir periode."
        ) : (
          <>
            Modal akhir hasil perhitungan ({formatIDR(report.computedEndingEquity)}) berbeda dengan ekuitas di neraca (
            {formatIDR(report.endingEquity)}). Selisih{" "}
            {formatIDR(Math.abs(report.computedEndingEquity - report.endingEquity))}. Periksa jurnal manual pada
            periode ini.
          </>
        )}
      </HintBanner>

      <ReportCard
        title={`Perubahan modal ${formatDateID(range.from)} sampai ${formatDateID(range.to)}`}
        subtitle="Modal awal ditambah setoran, dikurangi prive, ditambah laba atau rugi bersih periode."
      >
        <ReportTableWrap>
          <table className="data-table min-w-[44rem]">
            <thead>
              <tr>
                <th>Komponen</th>
                <th>Catatan</th>
                <th className="text-right">Nominal</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label}>
                  <td className="font-medium text-ink">{row.label}</td>
                  <td className="text-xs text-muted">{row.note}</td>
                  <td
                    className={`text-right tabular-nums text-xs font-medium ${
                      row.negative ? "text-danger" : "text-ink"
                    }`}
                  >
                    {row.negative && row.amount !== 0 ? "(" : ""}
                    {formatIDR(Math.abs(row.amount))}
                    {row.negative && row.amount !== 0 ? ")" : ""}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-line bg-ink font-semibold text-white">
                <td colSpan={2} className="text-xs">
                  Modal akhir per {formatDateID(range.to)}
                </td>
                <td className="text-right tabular-nums text-xs">{formatIDR(report.computedEndingEquity)}</td>
              </tr>
            </tfoot>
          </table>
        </ReportTableWrap>
      </ReportCard>

      <HintBanner tone="sky">
        <span className="font-medium">Catatan</span>
        <ul className="mt-1.5 list-disc space-y-1 pl-4">
          <li>Prive adalah penarikan aset usaha oleh pemilik. Catat lewat jurnal manual: Dr Prive / Cr Kas atau Bank.</li>
          <li>
            Tambahkan akun ekuitas bernama Prive di Bagan akun (tipe Ekuitas, saldo normal Debit) agar tidak tercampur
            modal.
          </li>
          <li>Laba bersih di sini memakai angka akrual, sama dengan laporan laba rugi periode yang dipilih.</li>
        </ul>
      </HintBanner>
    </div>
  );
}
