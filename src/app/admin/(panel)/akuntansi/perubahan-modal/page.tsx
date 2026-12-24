"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, TriangleAlert } from "lucide-react";
import { AccountingTabs } from "@/components/admin/AccountingTabs";
import { useAdmin } from "@/components/admin/AdminShell";
import { CsvButton, PeriodBar, monthRange, type DateRange } from "@/components/admin/AdminKit";
import { Card, PageHeader } from "@/components/ui";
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

  const rows: Array<{ label: string; note?: string; amount: number; bold?: boolean; negative?: boolean }> = [
    { label: "Modal awal", note: `Per ${formatDateID(range.from, { day: "numeric", month: "long", year: "numeric" })} sebelum periode`, amount: report.beginningEquity },
    { label: "Setoran modal", note: "Tambahan modal pemilik", amount: report.contributions },
    { label: "Prive / penarikan", note: "Pengambilan pribadi pemilik", amount: -report.drawings, negative: true },
    { label: "Laba (rugi) bersih periode", note: "Dari laporan laba rugi periode ini", amount: report.netIncome },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Laporan Perubahan Modal"
        description="Modal awal ditambah setoran, dikurangi prive, ditambah laba bersih periode berjalan."
        actions={<CsvButton filename={`perubahan-modal-${range.from}-${range.to}.csv`} rows={exportRows} />}
      />
      <AccountingTabs />
      <PeriodBar range={range} onChange={setRange} />

      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="overflow-hidden lg:col-span-8">
          <div className="border-b border-line/70 px-5 py-4 sm:px-6">
            <p className="eyebrow">Perubahan Modal</p>
            <h2 className="mt-1.5 font-display text-xl font-semibold text-ink">
              Periode {formatDateID(range.from)} – {formatDateID(range.to)}
            </h2>
          </div>
          <div className="p-5 sm:p-6">
            <dl className="divide-y divide-line/60 text-sm">
              {rows.map((row) => (
                <div key={row.label} className="flex items-start justify-between gap-4 py-3">
                  <div>
                    <dt className="font-semibold text-ink">{row.label}</dt>
                    {row.note ? <dd className="mt-0.5 text-xs text-muted">{row.note}</dd> : null}
                  </div>
                  <dd className={`shrink-0 font-mono text-xs font-semibold tabular-nums ${row.negative ? "text-rose-600" : "text-ink"}`}>
                    {row.negative && row.amount !== 0 ? "(" : ""}
                    {formatIDR(Math.abs(row.amount))}
                    {row.negative && row.amount !== 0 ? ")" : ""}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 flex items-center justify-between gap-4 rounded-2xl bg-ink px-4 py-4 text-white sm:px-5">
              <div>
                <p className="text-[0.68rem] font-bold tracking-wider text-sky-200 uppercase">Modal akhir</p>
                <p className="mt-1 font-display text-2xl leading-none font-semibold sm:text-[1.7rem]">
                  {formatIDR(report.computedEndingEquity)}
                </p>
              </div>
              <span className="text-xs font-semibold text-sky-100">
                Per {formatDateID(range.to)}
              </span>
            </div>
          </div>
        </Card>

        <div className="space-y-4 lg:col-span-4">
          <Card className="p-5">
            <p className="text-sm font-bold text-ink">Cek keseimbangan</p>
            <div className={`mt-3 flex items-start gap-2.5 rounded-2xl px-3.5 py-3 text-xs leading-relaxed ${report.balanced ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"}`}>
              {report.balanced ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span>
                {report.balanced ? (
                  "Modal akhir hasil perhitungan sama dengan total ekuitas di neraca per tanggal akhir periode."
                ) : (
                  <>
                    Modal akhir hasil perhitungan ({formatIDR(report.computedEndingEquity)}) berbeda dengan ekuitas di neraca (
                    {formatIDR(report.endingEquity)}). Selisih {formatIDR(Math.abs(report.computedEndingEquity - report.endingEquity))}.
                    Periksa jurnal manual pada periode ini.
                  </>
                )}
              </span>
            </div>
          </Card>
          <Card className="p-5">
            <p className="text-sm font-bold text-ink">Catatan</p>
            <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-muted">
              <li>• Prive adalah penarikan aset usaha oleh pemilik. Catat lewat jurnal manual: Dr Prive / Cr Kas atau Bank.</li>
              <li>• Tambahkan akun ekuitas bernama Prive di Bagan Akun (tipe Ekuitas, saldo normal Debit) agar tidak tercampur modal.</li>
              <li>• Laba bersih di sini memakai angka akrual, sama dengan laporan laba rugi periode yang dipilih.</li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
