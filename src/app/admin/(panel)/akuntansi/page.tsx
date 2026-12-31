"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  ChevronRight,
  Check as CheckIcon,
  Landmark,
  Lock,
  PieChart,
  TrendingUp,
  Waves,
} from "lucide-react";
import { useAdmin } from "@/components/admin/AdminShell";
import { HintBanner, ReportCard, ReportTableWrap, StatCard, monthRange } from "@/components/admin/AdminKit";
import { Badge, PageHeader } from "@/components/ui";
import { ACCOUNTING_NAV } from "@/components/admin/nav";
import { balanceSheet, cashBalance, currentPeriod, incomeStatement } from "@/lib/accounting";
import { formatIDR } from "@/lib/utils";

const DESCRIPTIONS: Record<string, string> = {
  "/admin/akuntansi/bagan-akun": "Daftar akun dan saldo normal.",
  "/admin/akuntansi/jurnal": "Semua jurnal otomatis dan manual.",
  "/admin/akuntansi/buku-besar": "Rincian mutasi per akun.",
  "/admin/akuntansi/neraca-saldo": "Uji keseimbangan debit dan kredit.",
  "/admin/akuntansi/laba-rugi": "Pendapatan dikurangi beban.",
  "/admin/akuntansi/perubahan-modal": "Modal awal, laba, dan prive.",
  "/admin/akuntansi/neraca": "Aset, liabilitas, dan ekuitas.",
  "/admin/akuntansi/arus-kas": "Kas masuk dan keluar per aktivitas.",
  "/admin/akuntansi/tutup-buku": "Kunci periode yang sudah selesai.",
};

export default function AdminAccountingHubPage() {
  const { snapshot } = useAdmin();

  const data = useMemo(() => {
    if (!snapshot) return null;
    const period = currentPeriod();
    const range = monthRange(period);
    const income = incomeStatement(snapshot.accounts, snapshot.journals, snapshot.journalLines, range.from, range.to);
    const bs = balanceSheet(snapshot.accounts, snapshot.journals, snapshot.journalLines, range.to);
    const cash = cashBalance(snapshot.accounts, snapshot.journals, snapshot.journalLines);
    return { period, income, bs, cash };
  }, [snapshot]);

  if (!snapshot || !data) return null;
  const { period, income, bs, cash } = data;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Akuntansi"
        description={`Pembukuan double entry akrual ${snapshot.settings.brandName || "RiasFlow"}. Semua transaksi booking, pembayaran, dan beban tercatat otomatis ke jurnal.`}
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total aset" value={formatIDR(bs.totalAssets)} hint={`Per ${rangeEndLabel(period)}`} icon={Landmark} tone="ink" href="/admin/akuntansi/neraca" />
        <StatCard label="Pendapatan bulan ini" value={formatIDR(income.totalRevenue)} hint={`Beban ${formatIDR(income.totalExpense)}`} icon={TrendingUp} tone="sky" href="/admin/akuntansi/laba-rugi" />
        <StatCard label="Laba bersih bulan ini" value={formatIDR(income.netIncome)} hint={income.netIncome >= 0 ? "Surplus" : "Defisit"} icon={PieChart} tone={income.netIncome >= 0 ? "mint" : "rose"} href="/admin/akuntansi/laba-rugi" />
        <StatCard label="Kas & bank" value={formatIDR(cash)} hint="Saldo buku saat ini" icon={Waves} tone="sun" href="/admin/akuntansi/arus-kas" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <HintBanner tone={bs.balanced ? "mint" : "rose"}>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <CheckIcon className="h-4 w-4" />
            {bs.balanced ? "Persamaan akuntansi seimbang" : "Persamaan akuntansi belum seimbang"}
          </span>
          <span className="mt-1 block">
            Aset {formatIDR(bs.totalAssets)} = Liabilitas {formatIDR(bs.totalLiabilities)} + Ekuitas {formatIDR(bs.totalEquity)}.
            Ekuitas mencakup laba belum ditutup {formatIDR(bs.unclosedEarnings)}.
          </span>
        </HintBanner>
        <HintBanner tone="sky">
          <span className="font-medium">Alur singkat</span>
          <span className="mt-1 block">
            Pembayaran klien → Dr Kas/Bank, Cr Uang Muka Pelanggan. Booking selesai → jika sisa dilunasi saat jasa
            diberikan, Dr Uang Muka + Dr Kas/Bank, Cr Pendapatan Jasa; jika belum dibayar, Dr Uang Muka + Dr Piutang Usaha,
            Cr Pendapatan Jasa. Pelunasan piutang → Dr Kas/Bank, Cr Piutang Usaha. Beban → Dr Beban, Cr Kas/Bank.
          </span>
        </HintBanner>
      </div>

      <ReportCard
        title="Daftar menu akuntansi"
        subtitle="Pilih laporan atau alat pembukuan yang ingin dibuka."
      >
        <ReportTableWrap>
          <table className="data-table min-w-[48rem]">
            <thead>
              <tr>
                <th>Menu</th>
                <th>Keterangan</th>
                <th>Ringkasan</th>
                <th className="text-right">Buka</th>
              </tr>
            </thead>
            <tbody>
              {ACCOUNTING_NAV.filter((item) => item.href !== "/admin/akuntansi").map((item) => {
                const Icon = item.icon;
                const meta = reportMeta(item.href, snapshot, income, bs);
                return (
                  <tr key={item.href}>
                    <td>
                      <Link
                        href={item.href}
                        className="inline-flex items-center gap-2.5 font-medium text-ink transition-colors hover:text-brand"
                      >
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-paper text-brand">
                          <Icon className="h-4 w-4" />
                        </span>
                        {item.label}
                      </Link>
                    </td>
                    <td className="text-xs text-muted">{DESCRIPTIONS[item.href]}</td>
                    <td>{meta}</td>
                    <td className="text-right">
                      <Link
                        href={item.href}
                        aria-label={`Buka ${item.label}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line text-muted transition-colors hover:border-brand hover:text-brand"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </ReportTableWrap>
      </ReportCard>
    </div>
  );
}

function rangeEndLabel(period: string): string {
  const [y, m] = period.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${lastDay}/${String(m).padStart(2, "0")}/${y}`;
}

function reportMeta(
  href: string,
  snapshot: NonNullable<ReturnType<typeof useAdmin>["snapshot"]>,
  income: ReturnType<typeof incomeStatement>,
  bs: ReturnType<typeof balanceSheet>,
): React.ReactNode {
  switch (href) {
    case "/admin/akuntansi/bagan-akun":
      return (
        <div className="flex flex-wrap gap-1.5">
          <Badge tone="sky">{snapshot.accounts.length} akun</Badge>
          <Badge tone="neutral">{snapshot.accounts.filter((a) => a.isActive).length} aktif</Badge>
        </div>
      );
    case "/admin/akuntansi/jurnal":
      return (
        <div className="flex flex-wrap gap-1.5">
          <Badge tone="sky">{snapshot.journals.length} jurnal</Badge>
          <Badge tone="neutral">{snapshot.journals.filter((j) => j.source === "manual").length} manual</Badge>
        </div>
      );
    case "/admin/akuntansi/buku-besar":
      return <Badge tone="neutral">{snapshot.accounts.filter((a) => a.isActive).length} akun aktif</Badge>;
    case "/admin/akuntansi/neraca-saldo":
      return (
        <Badge tone={bs.balanced ? "mint" : "rose"}>
          {bs.balanced ? "Seimbang" : "Tidak seimbang"}
        </Badge>
      );
    case "/admin/akuntansi/laba-rugi":
      return (
        <p className="text-xs text-muted">
          Laba bersih bulan ini <span className="font-medium text-ink">{formatIDR(income.netIncome)}</span>
        </p>
      );
    case "/admin/akuntansi/perubahan-modal":
      return (
        <p className="text-xs text-muted">
          Ekuitas akhir <span className="font-medium text-ink">{formatIDR(bs.totalEquity)}</span>
        </p>
      );
    case "/admin/akuntansi/neraca":
      return (
        <p className="text-xs text-muted">
          Aset <span className="font-medium text-ink">{formatIDR(bs.totalAssets)}</span>
        </p>
      );
    case "/admin/akuntansi/arus-kas":
      return <Badge tone="neutral">{snapshot.closedPeriods.length} periode ditutup</Badge>;
    case "/admin/akuntansi/tutup-buku":
      return (
        <div className="flex flex-wrap gap-1.5">
          {snapshot.closedPeriods.length > 0 ? (
            <Badge tone="ink">
              <Lock className="h-3 w-3" />
              {snapshot.closedPeriods.length} periode terkunci
            </Badge>
          ) : (
            <Badge tone="neutral">Belum ada periode ditutup</Badge>
          )}
        </div>
      );
    default:
      return null;
  }
}
