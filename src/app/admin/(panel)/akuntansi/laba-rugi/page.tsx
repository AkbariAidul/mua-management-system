"use client";

import { useMemo, useState } from "react";
import { TrendingDown, TrendingUp } from "lucide-react";
import { AccountingTabs } from "@/components/admin/AccountingTabs";
import { useAdmin } from "@/components/admin/AdminShell";
import { CsvButton, PeriodBar, monthRange, type DateRange } from "@/components/admin/AdminKit";
import { Card, PageHeader } from "@/components/ui";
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
        title="Laporan Laba Rugi"
        description="Pendapatan diakui saat layanan selesai (akrual), dikurangi beban pada periode yang sama."
        actions={<CsvButton filename={`laba-rugi-${range.from}-${range.to}.csv`} rows={exportRows} />}
      />
      <AccountingTabs />
      <PeriodBar range={range} onChange={setRange} />

      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="overflow-hidden lg:col-span-8">
          <div className="border-b border-line/70 px-5 py-4 sm:px-6">
            <p className="eyebrow">Laba Rugi</p>
            <h2 className="mt-1.5 font-display text-xl font-semibold text-ink">
              Periode {formatDateID(range.from)} – {formatDateID(range.to)}
            </h2>
          </div>

          <div className="p-5 sm:p-6">
            <section>
              <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-emerald-700 uppercase">
                <TrendingUp className="h-4 w-4" />
                Pendapatan
              </div>
              <dl className="mt-3 space-y-2 text-sm">
                {report.revenues.length === 0 ? (
                  <p className="text-muted">Belum ada pendapatan pada periode ini.</p>
                ) : (
                  report.revenues.map((row) => (
                    <div key={row.account.id} className="flex justify-between gap-4">
                      <dt className="text-ink-2">
                        <span className="mr-1.5 font-mono text-[0.7rem] text-muted">{row.account.code}</span>
                        {row.account.name}
                      </dt>
                      <dd className="font-mono text-xs font-semibold text-ink tabular-nums">{formatIDR(row.amount)}</dd>
                    </div>
                  ))
                )}
              </dl>
              <div className="mt-3 flex justify-between gap-4 border-t border-line pt-2.5 text-sm font-bold text-ink">
                <span>Total pendapatan</span>
                <span className="font-mono text-xs tabular-nums">{formatIDR(report.totalRevenue)}</span>
              </div>
            </section>

            <section className="mt-7">
              <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-amber-700 uppercase">
                <TrendingDown className="h-4 w-4" />
                Beban
              </div>
              <dl className="mt-3 space-y-2 text-sm">
                {report.expenses.length === 0 ? (
                  <p className="text-muted">Belum ada beban pada periode ini.</p>
                ) : (
                  report.expenses.map((row) => (
                    <div key={row.account.id} className="flex justify-between gap-4">
                      <dt className="text-ink-2">
                        <span className="mr-1.5 font-mono text-[0.7rem] text-muted">{row.account.code}</span>
                        {row.account.name}
                      </dt>
                      <dd className="font-mono text-xs font-semibold text-ink tabular-nums">{formatIDR(row.amount)}</dd>
                    </div>
                  ))
                )}
              </dl>
              <div className="mt-3 flex justify-between gap-4 border-t border-line pt-2.5 text-sm font-bold text-ink">
                <span>Total beban</span>
                <span className="font-mono text-xs tabular-nums">{formatIDR(report.totalExpense)}</span>
              </div>
            </section>

            <div className="mt-7 flex items-center justify-between gap-4 rounded-2xl bg-ink px-4 py-4 text-white sm:px-5">
              <div>
                <p className="text-[0.68rem] font-bold tracking-wider text-sky-200 uppercase">
                  {report.netIncome >= 0 ? "Laba bersih" : "Rugi bersih"}
                </p>
                <p className="mt-1 font-display text-2xl leading-none font-semibold sm:text-[1.7rem]">
                  {formatIDR(report.netIncome)}
                </p>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${report.netIncome >= 0 ? "bg-emerald-400/20 text-emerald-200" : "bg-rose-400/20 text-rose-200"}`}>
                Margin {margin}%
              </span>
            </div>
          </div>
        </Card>

        <div className="space-y-4 lg:col-span-4">
          <Card className="p-5">
            <p className="text-sm font-bold text-ink">Cara membaca</p>
            <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-muted">
              <li>• Pendapatan diakui saat booking ditandai <strong className="text-ink-2">Selesai</strong>, bukan saat DP diterima.</li>
              <li>• DP dan pelunasan sebelum layanan selesai tercatat sebagai uang muka pelanggan (liabilitas), belum pendapatan.</li>
              <li>• Beban dicatat dari menu Beban Operasional atau jurnal manual.</li>
              <li>• Jurnal balik mengurangi pendapatan/beban pada tanggal jurnal balik dibuat.</li>
            </ul>
          </Card>
          {isPeriodClosed(range.from.slice(0, 7), snapshot.closedPeriods) ? (
            <Card className="border-sun/70 bg-sun-soft/40 p-4 text-xs leading-relaxed text-[#7c4a03]">
              Periode {range.from.slice(0, 7)} sudah ditutup. Angka pada laporan ini bersifat final untuk periode
              tersebut.
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
