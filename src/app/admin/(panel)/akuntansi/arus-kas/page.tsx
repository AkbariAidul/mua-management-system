"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, TriangleAlert } from "lucide-react";
import { AccountingTabs } from "@/components/admin/AccountingTabs";
import { useAdmin } from "@/components/admin/AdminShell";
import { CsvButton, PeriodBar, monthRange, type DateRange } from "@/components/admin/AdminKit";
import { Badge, Card, PageHeader } from "@/components/ui";
import { CASH_FLOW_LABEL, cashFlowStatement, type CashFlowCategory } from "@/lib/accounting";
import { formatDateID } from "@/lib/time";
import { formatIDR } from "@/lib/utils";

const CATEGORY_ORDER: CashFlowCategory[] = ["operating", "investing", "financing"];

const CATEGORY_NOTE: Record<CashFlowCategory, string> = {
  operating: "Penerimaan klien, pelunasan piutang, pembayaran beban, dan setoran modal? Tidak — setoran modal masuk pendanaan.",
  investing: "Pembelian atau penjualan aset tetap seperti peralatan makeup.",
  financing: "Setoran modal, prive, dan pinjaman.",
};

export default function CashFlowPage() {
  const { snapshot } = useAdmin();
  const [range, setRange] = useState<DateRange>(() => monthRange());

  const report = useMemo(() => {
    if (!snapshot) return null;
    return cashFlowStatement(snapshot.accounts, snapshot.journals, snapshot.journalLines, range.from, range.to);
  }, [snapshot, range]);

  if (!snapshot || !report) return null;

  const exportRows = () => {
    const rows: Array<Array<string | number>> = [
      ["Laporan Arus Kas", `${range.from} s.d. ${range.to}`],
      [],
    ];
    for (const key of CATEGORY_ORDER) {
      rows.push([CASH_FLOW_LABEL[key].toUpperCase(), "Nominal"]);
      for (const item of report.categories[key].items) {
        rows.push([`${item.date} · ${item.number} · ${item.memo}`, item.amount]);
      }
      rows.push([`Total ${CASH_FLOW_LABEL[key]}`, report.categories[key].total]);
      rows.push([]);
    }
    rows.push(["Kenaikan (penurunan) kas bersih", report.netChange]);
    rows.push(["Kas di awal periode", report.beginningCash]);
    rows.push(["Kas di akhir periode", report.computedEndingCash]);
    return rows;
  };

  const totalItems = report.items.length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Laporan Arus Kas"
        description="Mutasi kas dan bank dikelompokkan menjadi aktivitas operasi, investasi, dan pendanaan."
        actions={<CsvButton filename={`arus-kas-${range.from}-${range.to}.csv`} rows={exportRows} />}
      />
      <AccountingTabs />
      <PeriodBar range={range} onChange={setRange} />

      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="overflow-hidden lg:col-span-8">
          <div className="border-b border-line/70 px-5 py-4 sm:px-6">
            <p className="eyebrow">Arus Kas</p>
            <h2 className="mt-1.5 font-display text-xl font-semibold text-ink">
              Periode {formatDateID(range.from)} – {formatDateID(range.to)}
            </h2>
          </div>

          <div className="divide-y divide-line/60">
            {CATEGORY_ORDER.map((key) => {
              const category = report.categories[key];
              return (
                <section key={key} className="px-5 py-4 sm:px-6 sm:py-5">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-xs font-bold tracking-wider text-ink-2 uppercase">{CASH_FLOW_LABEL[key]}</h3>
                    <Badge tone={category.total > 0 ? "mint" : category.total < 0 ? "rose" : "neutral"}>
                      {category.total > 0 ? "+" : ""}
                      {formatIDR(category.total)}
                    </Badge>
                  </div>
                  {category.items.length === 0 ? (
                    <p className="mt-2.5 text-xs text-muted">Tidak ada mutasi kas pada kelompok ini.</p>
                  ) : (
                    <ul className="mt-3 space-y-2">
                      {category.items.map((item) => (
                        <li key={`${item.journalId}-${item.number}`} className="flex items-start justify-between gap-4 text-sm">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-ink-2">{item.memo}</p>
                            <p className="mt-0.5 text-[0.68rem] text-muted">
                              {formatDateID(item.date)} · <span className="font-mono">{item.number}</span>
                            </p>
                          </div>
                          <span className={`shrink-0 font-mono text-xs font-semibold tabular-nums ${item.amount < 0 ? "text-rose-600" : "text-ink"}`}>
                            {item.amount > 0 ? "+" : ""}
                            {formatIDR(item.amount)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-2.5 text-[0.68rem] text-muted">{CATEGORY_NOTE[key]}</p>
                </section>
              );
            })}
          </div>

          <div className="border-t border-line/70 bg-ice/60 px-5 py-4 sm:px-6">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-ink-2">Kenaikan (penurunan) kas bersih</dt>
                <dd className={`font-mono text-xs font-semibold tabular-nums ${report.netChange < 0 ? "text-rose-600" : "text-ink"}`}>
                  {report.netChange > 0 ? "+" : ""}
                  {formatIDR(report.netChange)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-2">Kas di awal periode</dt>
                <dd className="font-mono text-xs font-semibold text-ink tabular-nums">{formatIDR(report.beginningCash)}</dd>
              </div>
              <div className="flex justify-between gap-4 border-t-2 border-line pt-2.5 font-bold text-ink">
                <dt>Kas di akhir periode</dt>
                <dd className="font-mono text-xs tabular-nums">{formatIDR(report.computedEndingCash)}</dd>
              </div>
            </dl>
          </div>
        </Card>

        <div className="space-y-4 lg:col-span-4">
          <Card className="p-5">
            <p className="text-[0.68rem] font-bold tracking-wider text-muted uppercase">Kas buku per {formatDateID(range.to)}</p>
            <p className="mt-2 font-display text-[1.8rem] leading-none font-semibold text-ink">{formatIDR(report.endingCash)}</p>
            <div className={`mt-3 flex items-start gap-2.5 rounded-2xl px-3.5 py-3 text-xs leading-relaxed ${report.balanced ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"}`}>
              {report.balanced ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span>
                {report.balanced
                  ? "Kas awal ditambah arus kas bersih sama dengan saldo kas di neraca. Laporan konsisten."
                  : `Selisih ${formatIDR(Math.abs(report.endingCash - report.computedEndingCash))} antara perhitungan arus kas dan saldo buku. Periksa jurnal manual.`}
              </span>
            </div>
          </Card>
          <Card className="p-5">
            <p className="text-sm font-bold text-ink">Cara membaca</p>
            <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-muted">
              <li>• Hanya jurnal yang menyentuh akun bertanda kas/bank yang masuk laporan ini.</li>
              <li>• Pembayaran klien dan beban operasional masuk aktivitas operasi.</li>
              <li>• {totalItems} jurnal kas tercatat pada periode ini.</li>
              <li>• Jurnal non-kas seperti pengakuan pendapatan akrual tidak mengubah kas.</li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
