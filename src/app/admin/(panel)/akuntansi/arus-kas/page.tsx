"use client";

import { Fragment, useMemo, useState } from "react";
import { AccountingTabs } from "@/components/admin/AccountingTabs";
import { useAdmin } from "@/components/admin/AdminShell";
import {
  CsvButton,
  HintBanner,
  PeriodBar,
  ReportCard,
  ReportTableWrap,
  StatCard,
  monthRange,
  type DateRange,
} from "@/components/admin/AdminKit";
import { PageHeader } from "@/components/ui";
import { CASH_FLOW_LABEL, cashFlowStatement, type CashFlowCategory } from "@/lib/accounting";
import { formatDateID } from "@/lib/time";
import { formatIDR } from "@/lib/utils";

const CATEGORY_ORDER: CashFlowCategory[] = ["operating", "investing", "financing"];

const CATEGORY_NOTE: Record<CashFlowCategory, string> = {
  operating: "Penerimaan klien, pelunasan piutang, pembayaran beban, dan setoran modal? Tidak. Setoran modal masuk pendanaan.",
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
        title="Laporan arus kas"
        description="Mutasi kas dan bank dikelompokkan menjadi aktivitas operasi, investasi, dan pendanaan."
        actions={<CsvButton filename={`arus-kas-${range.from}-${range.to}.csv`} rows={exportRows} />}
      />
      <AccountingTabs />
      <PeriodBar range={range} onChange={setRange} />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Kas di awal periode"
          value={formatIDR(report.beginningCash)}
          hint={`Per ${formatDateID(range.from)}`}
          tone="ink"
        />
        <StatCard
          label="Arus kas bersih"
          value={`${report.netChange > 0 ? "+" : ""}${formatIDR(report.netChange)}`}
          hint={`${totalItems} jurnal kas pada periode ini`}
          tone={report.netChange >= 0 ? "mint" : "rose"}
        />
        <StatCard
          label="Kas di akhir periode"
          value={formatIDR(report.computedEndingCash)}
          hint={`Per ${formatDateID(range.to)}`}
          tone="sky"
        />
      </div>

      <HintBanner tone={report.balanced ? "mint" : "rose"}>
        {report.balanced
          ? "Kas awal ditambah arus kas bersih sama dengan saldo kas di neraca. Laporan konsisten."
          : `Selisih ${formatIDR(Math.abs(report.endingCash - report.computedEndingCash))} antara perhitungan arus kas dan saldo buku ${formatIDR(report.endingCash)}. Periksa jurnal manual.`}
      </HintBanner>

      <ReportCard
        title={`Arus kas ${formatDateID(range.from)} sampai ${formatDateID(range.to)}`}
        subtitle="Hanya jurnal yang menyentuh akun bertanda kas atau bank yang masuk laporan ini."
      >
        <ReportTableWrap>
          <table className="data-table min-w-[44rem]">
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Nomor jurnal</th>
                <th>Keterangan</th>
                <th className="text-right">Nominal</th>
              </tr>
            </thead>
            <tbody>
              {CATEGORY_ORDER.map((key) => {
                const category = report.categories[key];
                const signedTotal = `${category.total > 0 ? "+" : ""}${formatIDR(category.total)}`;
                return (
                  <Fragment key={key}>
                    <tr className="bg-paper">
                      <td colSpan={3} className="text-xs font-semibold text-ink">
                        {CASH_FLOW_LABEL[key]}
                      </td>
                      <td
                        className={`text-right tabular-nums text-xs font-semibold ${
                          category.total < 0 ? "text-danger" : "text-ink"
                        }`}
                      >
                        {signedTotal}
                      </td>
                    </tr>
                    {category.items.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="text-xs text-muted">
                          Tidak ada mutasi kas pada kelompok ini. {CATEGORY_NOTE[key]}
                        </td>
                      </tr>
                    ) : (
                      category.items.map((item) => (
                        <tr key={`${item.journalId}-${item.number}`}>
                          <td className="text-xs whitespace-nowrap text-ink-2">{formatDateID(item.date)}</td>
                          <td className="tabular-nums text-xs font-medium text-ink-2">{item.number}</td>
                          <td className="text-xs text-ink-2">{item.memo}</td>
                          <td
                            className={`text-right tabular-nums text-xs font-medium ${
                              item.amount < 0 ? "text-danger" : "text-ink"
                            }`}
                          >
                            {item.amount > 0 ? "+" : ""}
                            {formatIDR(item.amount)}
                          </td>
                        </tr>
                      ))
                    )}
                  </Fragment>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-line bg-paper font-medium text-ink">
                <td colSpan={3} className="text-xs">
                  Kenaikan (penurunan) kas bersih
                </td>
                <td
                  className={`text-right tabular-nums text-xs ${
                    report.netChange < 0 ? "text-danger" : "text-ink"
                  }`}
                >
                  {report.netChange > 0 ? "+" : ""}
                  {formatIDR(report.netChange)}
                </td>
              </tr>
              <tr className="bg-paper text-ink">
                <td colSpan={3} className="text-xs">
                  Kas di awal periode
                </td>
                <td className="text-right tabular-nums text-xs font-medium">{formatIDR(report.beginningCash)}</td>
              </tr>
              <tr className="border-t-2 border-line bg-ink font-semibold text-white">
                <td colSpan={3} className="text-xs">
                  Kas di akhir periode
                </td>
                <td className="text-right tabular-nums text-xs">{formatIDR(report.computedEndingCash)}</td>
              </tr>
            </tfoot>
          </table>
        </ReportTableWrap>
      </ReportCard>

      <HintBanner tone="sky">
        <span className="font-medium">Cara membaca</span>
        <ul className="mt-1.5 list-disc space-y-1 pl-4">
          <li>Pembayaran klien dan beban operasional masuk aktivitas operasi.</li>
          <li>{totalItems} jurnal kas tercatat pada periode ini.</li>
          <li>Jurnal nonkas seperti pengakuan pendapatan akrual tidak mengubah kas.</li>
          <li>{CATEGORY_NOTE.investing} {CATEGORY_NOTE.financing}</li>
        </ul>
      </HintBanner>
    </div>
  );
}
