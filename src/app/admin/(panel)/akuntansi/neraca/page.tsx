"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, TriangleAlert } from "lucide-react";
import { AccountingTabs } from "@/components/admin/AccountingTabs";
import { useAdmin } from "@/components/admin/AdminShell";
import { CsvButton } from "@/components/admin/AdminKit";
import { Card, Field, Input, PageHeader } from "@/components/ui";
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
        <div className={`flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-bold ${report.balanced ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"}`}>
          {report.balanced ? <CheckCircle2 className="h-4.5 w-4.5" /> : <TriangleAlert className="h-4.5 w-4.5" />}
          {report.balanced ? "Neraca seimbang" : "Neraca tidak seimbang"}
        </div>
      </Card>

      {!report.balanced ? (
        <div className="rounded-3xl border border-rose-200 bg-rose-50/70 p-4 text-sm text-rose-700">
          Aset {formatIDR(report.totalAssets)} tidak sama dengan liabilitas + ekuitas {formatIDR(report.totalLiabilitiesAndEquity)}.
          Selisih {formatIDR(Math.abs(report.totalAssets - report.totalLiabilitiesAndEquity))}. Periksa jurnal manual terbaru.
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <div className="border-b border-line/70 bg-ice/60 px-5 py-3.5">
            <h2 className="text-sm font-bold tracking-wider text-ink uppercase">Aset</h2>
          </div>
          <div className="p-5">
            <dl className="space-y-2.5 text-sm">
              {assets.length === 0 ? <p className="text-muted">Belum ada aset.</p> : assets.map((row) => (
                <div key={row.account.id} className="flex justify-between gap-4">
                  <dt className="text-ink-2">
                    <span className="mr-1.5 font-mono text-[0.7rem] text-muted">{row.account.code}</span>
                    {row.account.name}
                  </dt>
                  <dd className="font-mono text-xs font-semibold text-ink tabular-nums">{formatIDR(row.amount)}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 flex justify-between gap-4 border-t-2 border-line pt-3 text-sm font-bold text-ink">
              <span>Total Aset</span>
              <span className="font-mono text-xs tabular-nums">{formatIDR(report.totalAssets)}</span>
            </div>
          </div>
        </Card>

        <div className="space-y-5">
          <Card className="overflow-hidden">
            <div className="border-b border-line/70 bg-ice/60 px-5 py-3.5">
              <h2 className="text-sm font-bold tracking-wider text-ink uppercase">Liabilitas</h2>
            </div>
            <div className="p-5">
              <dl className="space-y-2.5 text-sm">
                {liabilities.length === 0 ? <p className="text-muted">Belum ada liabilitas.</p> : liabilities.map((row) => (
                  <div key={row.account.id} className="flex justify-between gap-4">
                    <dt className="text-ink-2">
                      <span className="mr-1.5 font-mono text-[0.7rem] text-muted">{row.account.code}</span>
                      {row.account.name}
                    </dt>
                    <dd className="font-mono text-xs font-semibold text-ink tabular-nums">{formatIDR(row.amount)}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-4 flex justify-between gap-4 border-t-2 border-line pt-3 text-sm font-bold text-ink">
                <span>Total Liabilitas</span>
                <span className="font-mono text-xs tabular-nums">{formatIDR(report.totalLiabilities)}</span>
              </div>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="border-b border-line/70 bg-ice/60 px-5 py-3.5">
              <h2 className="text-sm font-bold tracking-wider text-ink uppercase">Ekuitas</h2>
            </div>
            <div className="p-5">
              <dl className="space-y-2.5 text-sm">
                {equity.map((row) => (
                  <div key={row.account.id} className="flex justify-between gap-4">
                    <dt className="text-ink-2">
                      <span className="mr-1.5 font-mono text-[0.7rem] text-muted">{row.account.code}</span>
                      {row.account.name}
                    </dt>
                    <dd className="font-mono text-xs font-semibold text-ink tabular-nums">{formatIDR(row.amount)}</dd>
                  </div>
                ))}
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-2">
                    Laba (rugi) belum ditutup
                    <span className="block text-[0.68rem] text-muted">Akumulasi pendapatan dikurangi beban sampai tanggal laporan</span>
                  </dt>
                  <dd className="shrink-0 font-mono text-xs font-semibold text-ink tabular-nums">{formatIDR(report.unclosedEarnings)}</dd>
                </div>
              </dl>
              <div className="mt-4 flex justify-between gap-4 border-t-2 border-line pt-3 text-sm font-bold text-ink">
                <span>Total Ekuitas</span>
                <span className="font-mono text-xs tabular-nums">{formatIDR(report.totalEquity)}</span>
              </div>
            </div>
          </Card>
        </div>
      </div>

      <Card className="flex flex-wrap items-center justify-between gap-3 bg-ink px-5 py-4 text-white sm:px-6">
        <div>
          <p className="text-[0.68rem] font-bold tracking-wider text-sky-200 uppercase">Total liabilitas dan ekuitas</p>
          <p className="mt-1 font-display text-xl font-semibold sm:text-2xl">{formatIDR(report.totalLiabilitiesAndEquity)}</p>
        </div>
        <p className="text-xs text-sky-100">Per {formatDateID(asOf, { day: "numeric", month: "long", year: "numeric" })} · Total aset {formatIDR(report.totalAssets)}</p>
      </Card>
    </div>
  );
}
