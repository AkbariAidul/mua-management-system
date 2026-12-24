"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpenText,
  CheckCircle2,
  FileBarChart2,
  Landmark,
  Lock,
  NotebookTabs,
  PieChart,
  Scale,
  TrendingUp,
  Waves,
} from "lucide-react";
import { useAdmin } from "@/components/admin/AdminShell";
import { HintBanner, StatCard, monthRange } from "@/components/admin/AdminKit";
import { Badge, Card, PageHeader } from "@/components/ui";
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
        description={`Pembukuan double-entry akrual ${snapshot.settings.brandName || "Aliyya MakeUp"}. Semua transaksi booking, pembayaran, dan beban tercatat otomatis ke jurnal.`}
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total aset" value={formatIDR(bs.totalAssets)} hint={`Per ${rangeEndLabel(period)}`} icon={Landmark} tone="ink" href="/admin/akuntansi/neraca" />
        <StatCard label="Pendapatan bulan ini" value={formatIDR(income.totalRevenue)} hint={`Beban ${formatIDR(income.totalExpense)}`} icon={TrendingUp} tone="sky" href="/admin/akuntansi/laba-rugi" />
        <StatCard label="Laba bersih bulan ini" value={formatIDR(income.netIncome)} hint={income.netIncome >= 0 ? "Surplus" : "Defisit"} icon={PieChart} tone={income.netIncome >= 0 ? "mint" : "rose"} href="/admin/akuntansi/laba-rugi" />
        <StatCard label="Kas & bank" value={formatIDR(cash)} hint="Saldo buku saat ini" icon={Waves} tone="sun" href="/admin/akuntansi/arus-kas" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <HintBanner tone={bs.balanced ? "mint" : "rose"}>
          <span className="inline-flex items-center gap-1.5 font-bold">
            <CheckCircle2 className="h-4 w-4" />
            {bs.balanced ? "Persamaan akuntansi seimbang" : "Persamaan akuntansi belum seimbang"}
          </span>
          <span className="mt-1 block">
            Aset {formatIDR(bs.totalAssets)} = Liabilitas {formatIDR(bs.totalLiabilities)} + Ekuitas {formatIDR(bs.totalEquity)}.
            Ekuitas mencakup laba belum ditutup {formatIDR(bs.unclosedEarnings)}.
          </span>
        </HintBanner>
        <HintBanner tone="sky">
          <span className="font-bold">Alur singkat</span>
          <span className="mt-1 block">
            Pembayaran klien → Dr Kas/Bank, Cr Uang Muka Pelanggan. Booking selesai → Dr Uang Muka + Dr Piutang, Cr
            Pendapatan Jasa. Pelunasan → Dr Kas/Bank, Cr Piutang Usaha. Beban → Dr Beban, Cr Kas/Bank.
          </span>
        </HintBanner>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ACCOUNTING_NAV.filter((item) => item.href !== "/admin/akuntansi").map((item) => {
          const Icon = item.icon;
          const meta = reportMeta(item.href, snapshot, income, bs);
          return (
            <Link
              key={item.href}
              href={item.href}
              className="group flex flex-col rounded-3xl border border-line/80 bg-white p-4.5 shadow-[var(--shadow-card)] transition hover:-translate-y-0.5 hover:border-sky hover:shadow-[var(--shadow-soft)] sm:p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-2xl bg-sky-soft text-sky-deep transition group-hover:bg-ink group-hover:text-sky">
                  <Icon className="h-5 w-5" />
                </span>
                <ArrowRight className="h-4 w-4 text-muted transition group-hover:translate-x-0.5 group-hover:text-sky-deep" />
              </div>
              <h2 className="mt-3.5 text-sm font-bold text-ink sm:text-[0.95rem]">{item.label}</h2>
              <p className="mt-1 flex-1 text-xs leading-relaxed text-muted">{DESCRIPTIONS[item.href]}</p>
              {meta ? <div className="mt-3">{meta}</div> : null}
            </Link>
          );
        })}
      </div>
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
          Laba bersih bulan ini <span className="font-bold text-ink">{formatIDR(income.netIncome)}</span>
        </p>
      );
    case "/admin/akuntansi/perubahan-modal":
      return (
        <p className="text-xs text-muted">
          Ekuitas akhir <span className="font-bold text-ink">{formatIDR(bs.totalEquity)}</span>
        </p>
      );
    case "/admin/akuntansi/neraca":
      return (
        <p className="text-xs text-muted">
          Aset <span className="font-bold text-ink">{formatIDR(bs.totalAssets)}</span>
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
