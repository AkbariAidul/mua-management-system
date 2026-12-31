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
import { Badge, PageHeader } from "@/components/ui";
import { incomeStatement, isPeriodClosed } from "@/lib/accounting";
import { formatDateID } from "@/lib/time";
import { formatIDR } from "@/lib/utils";

export default function IncomeStatementPage() {
  const { snapshot } = useAdmin();
  const [range, setRange] = useState<DateRange>(() => monthRange());

  const report = useMemo(() => {
    if (!snapshot) return null;
    return incomeStatement(snapshot.accounts, snapshot.journals, snapshot.journalLines, range.from, range.to);
  }, [snapshot, range]);

  if (!snapshot || !report) return null;

  const exportRows = () => [
    ["Laporan Laba Rugi", `${range.from} s.d. ${range.to}`],
    [],
    ["PENDAPATAN", "Nominal"],
    ...report.revenues.map((r) => [`${r.account.code} ${r.account.name}`, r.amount]),
    ["Total Pendapatan", report.totalRevenue],
    [],
    ["BEBAN", "Nominal"],
    ...report.expenses.map((r) => [`${r.account.code} ${r.account.name}`, r.amount]),
    ["Total Beban", report.totalExpense],
    [],
    ["LABA (RUGI) BERSIH", report.netIncome],
  ];

  const margin = report.totalRevenue > 0 ? Math.round((report.netIncome / report.totalRevenue) * 100) : 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Laporan laba rugi"
        description="Pendapatan diakui saat layanan selesai (akrual), dikurangi beban pada periode yang sama."
        actions={<CsvButton filename={`laba-rugi-${range.from}-${range.to}.csv`} rows={exportRows} />}
      />
      <AccountingTabs />
      <PeriodBar range={range} onChange={setRange} />

      <ReportCard
        title={`Laporan laba rugi ${formatDateID(range.from)} sampai ${formatDateID(range.to)}`}
        subtitle="Pendapatan diakui saat layanan selesai (akrual), dikurangi beban pada periode yang sama."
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
              {report.revenues.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-4 text-center text-xs text-muted">
                    Belum ada pendapatan pada periode ini.
                  </td>
                </tr>
              ) : (
                report.revenues.map((row) => (
                  <tr key={row.account.id}>
                    <td className="tabular-nums text-xs font-medium text-muted">{row.account.code}</td>
                    <td className="font-medium text-ink">{row.account.name}</td>
                    <td>
                      <Badge tone="mint">Pendapatan</Badge>
                    </td>
                    <td className="text-right tabular-nums text-xs font-medium text-ink">{formatIDR(row.amount)}</td>
                  </tr>
                ))
              )}
              <tr className="bg-paper font-semibold text-ink">
                <td colSpan={3} className="text-xs">
                  Total pendapatan
                </td>
                <td className="text-right tabular-nums text-xs">{formatIDR(report.totalRevenue)}</td>
              </tr>
              {report.expenses.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-4 text-center text-xs text-muted">
                    Belum ada beban pada periode ini.
                  </td>
                </tr>
              ) : (
                report.expenses.map((row) => (
                  <tr key={row.account.id}>
                    <td className="tabular-nums text-xs font-medium text-muted">{row.account.code}</td>
                    <td className="font-medium text-ink">{row.account.name}</td>
                    <td>
                      <Badge tone="sun">Beban</Badge>
                    </td>
                    <td className="text-right tabular-nums text-xs font-medium text-ink">{formatIDR(row.amount)}</td>
                  </tr>
                ))
              )}
              <tr className="bg-paper font-semibold text-ink">
                <td colSpan={3} className="text-xs">
                  Total beban
                </td>
                <td className="text-right tabular-nums text-xs">{formatIDR(report.totalExpense)}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-line bg-ink font-semibold text-white">
                <td colSpan={3} className="text-xs">
                  {report.netIncome >= 0 ? "Laba bersih" : "Rugi bersih"} · margin {margin}%
                </td>
                <td className="text-right tabular-nums text-xs">{formatIDR(report.netIncome)}</td>
              </tr>
            </tfoot>
          </table>
        </ReportTableWrap>
      </ReportCard>

      <div className="grid gap-3">
        {isPeriodClosed(range.from.slice(0, 7), snapshot.closedPeriods) ? (
          <HintBanner tone="sun">
            Periode {range.from.slice(0, 7)} sudah ditutup. Angka pada laporan ini bersifat final untuk periode tersebut.
          </HintBanner>
        ) : null}
        <HintBanner tone="sky">
          <span className="font-medium">Cara membaca</span>
          <span className="mt-1 block">
            Pendapatan diakui saat booking ditandai Selesai, bukan saat DP diterima. DP dan pelunasan sebelum layanan
            selesai tercatat sebagai uang muka pelanggan (liabilitas). Saat menyelesaikan booking, pilih apakah sisa
            dilunasi saat jasa diberikan (kas/bank) atau menjadi piutang usaha. Beban dicatat dari menu Beban operasional
            atau jurnal manual. Jurnal balik mengurangi pendapatan atau beban pada tanggal jurnal balik dibuat.
          </span>
        </HintBanner>
      </div>
    </div>
  );
}
