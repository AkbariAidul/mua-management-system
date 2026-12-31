"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  BellRing,
  BookOpenText,
  CalendarCheck,
  CalendarDays,
  ChevronRight,
  Clock,
  Images,
  Landmark,
  ReceiptText,
  Scissors,
  Star,
  TrendingUp,
  WalletCards,
} from "lucide-react";
import { useAdmin } from "@/components/admin/AdminShell";
import { HintBanner, SeeAllLink, StatCard, monthRange } from "@/components/admin/AdminKit";
import {
  BarChart,
  CHART_COLORS,
  DonutChart,
  DonutLegend,
  HorizontalBars,
  LineAreaChart,
  type ChartDatum,
} from "@/components/admin/Charts";
import { BookingStatusBadge } from "@/components/admin/StatusBadges";
import { PaymentReviewModal } from "@/components/admin/PaymentModals";
import { Button, Card, EmptyState, PageHeader } from "@/components/ui";
import { balanceSheet, cashBalance, incomeStatement } from "@/lib/accounting";
import { formatDateID, formatDateRangeLong, formatDateTimeID, formatTimeRange, periodBounds, previousPeriod, toDateKey, todayDateKey, toTimeKey } from "@/lib/time";
import { formatIDR, formatNumberID, waLink } from "@/lib/utils";

function compactIDR(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} M`;
  }
  if (abs >= 1_000_000) {
    return `${(value / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt`;
  }
  if (abs >= 1_000) {
    return `${(value / 1_000).toLocaleString("id-ID", { maximumFractionDigits: 0 })} rb`;
  }
  return value.toLocaleString("id-ID", { maximumFractionDigits: 1 });
}

function isCountedBooking(status: string): boolean {
  return status !== "cancelled" && status !== "expired" && status !== "rejected";
}

export default function AdminDashboardPage() {
  const { snapshot, session } = useAdmin();
  const [reviewPaymentId, setReviewPaymentId] = useState<string | null>(null);
  const [clock] = useState(() => new Date());

  const waBase = snapshot?.settings.whatsapp ?? "";

  const derived = useMemo(() => {
    if (!snapshot) return null;
    const today = todayDateKey(clock);
    const todayBookings = snapshot.bookings
      .filter((b) => toDateKey(b.startAt) === today && isCountedBooking(b.status))
      .sort((a, b) => a.startAt.localeCompare(b.startAt));

    const upcoming = snapshot.bookings
      .filter(
        (b) =>
          new Date(b.startAt).getTime() >= clock.getTime() &&
          ["pending_payment", "awaiting_verification", "confirmed"].includes(b.status),
      )
      .sort((a, b) => a.startAt.localeCompare(b.startAt))
      .slice(0, 5);

    const pendingProofs = snapshot.payments
      .filter((p) => p.status === "pending" && (p.proofUrl || p.proofNote))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const awaitingWithoutProof = snapshot.bookings.filter((b) => {
      if (b.status !== "awaiting_verification") return false;
      return !pendingProofs.some((p) => p.bookingId === b.id);
    });

    const range = monthRange(toDateKey(clock).slice(0, 7));
    const income = incomeStatement(snapshot.accounts, snapshot.journals, snapshot.journalLines, range.from, range.to);
    const bs = balanceSheet(snapshot.accounts, snapshot.journals, snapshot.journalLines, range.to);
    const cash = cashBalance(snapshot.accounts, snapshot.journals, snapshot.journalLines);
    const deposit = bs.liabilities.find((l) => l.account.systemKey === "customer_deposit")?.amount ?? 0;
    const receivable = bs.assets.find((a) => a.account.systemKey === "accounts_receivable")?.amount ?? 0;

    const months: string[] = [];
    let cursor = toDateKey(clock).slice(0, 7);
    for (let i = 0; i < 6; i += 1) {
      months.unshift(cursor);
      cursor = previousPeriod(cursor);
    }
    const shortMonth = (period: string) => {
      const [year, month] = period.split("-").map(Number);
      return new Intl.DateTimeFormat("id-ID", { month: "short", timeZone: "UTC" }).format(
        new Date(Date.UTC(year, month - 1, 1)),
      );
    };
    const monthlyFinance = months.map((period) => {
      const bounds = periodBounds(period);
      const statement = incomeStatement(
        snapshot.accounts,
        snapshot.journals,
        snapshot.journalLines,
        bounds.from,
        bounds.to,
      );
      return {
        period,
        label: shortMonth(period),
        revenue: statement.totalRevenue,
        expense: statement.totalExpense,
      };
    });
    const monthlyBookings: ChartDatum[] = months.map((period) => ({
      label: shortMonth(period),
      value: snapshot.bookings.filter(
        (b) => toDateKey(b.startAt).slice(0, 7) === period && isCountedBooking(b.status),
      ).length,
      color: CHART_COLORS.brand,
    }));

    const pendingBookings = snapshot.bookings.filter(
      (b) => b.status === "pending_payment" || b.status === "awaiting_verification",
    ).length;
    const statusGroups: ChartDatum[] = [
      {
        label: "Menunggu",
        value: pendingBookings,
        color: CHART_COLORS.ochre,
      },
      {
        label: "Terkonfirmasi",
        value: snapshot.bookings.filter((b) => b.status === "confirmed").length,
        color: CHART_COLORS.brand,
      },
      {
        label: "Selesai",
        value: snapshot.bookings.filter((b) => b.status === "completed").length,
        color: CHART_COLORS.moss,
      },
      {
        label: "Dibatalkan",
        value: snapshot.bookings.filter(
          (b) => b.status === "cancelled" || b.status === "expired" || b.status === "rejected",
        ).length,
        color: CHART_COLORS.muted,
      },
    ];

    const serviceCounts = new Map<string, number>();
    for (const booking of snapshot.bookings) {
      if (!isCountedBooking(booking.status)) continue;
      serviceCounts.set(booking.serviceName, (serviceCounts.get(booking.serviceName) ?? 0) + 1);
    }
    const serviceColors = [
      CHART_COLORS.brand,
      CHART_COLORS.ochre,
      CHART_COLORS.moss,
      CHART_COLORS.rose,
      CHART_COLORS.muted,
    ];
    const topServices: ChartDatum[] = [...serviceCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([label, value], index) => ({ label, value, color: serviceColors[index] }));

    return {
      today,
      todayBookings,
      upcoming,
      pendingProofs,
      awaitingWithoutProof,
      income,
      bs,
      cash,
      deposit,
      receivable,
      monthlyFinance,
      monthlyBookings,
      statusGroups,
      topServices,
    };
  }, [snapshot, clock]);

  if (!snapshot || !derived) return null;

  const brand = snapshot.settings.brandName || "RiasFlow";
  const {
    today,
    todayBookings,
    upcoming,
    pendingProofs,
    awaitingWithoutProof,
    income,
    bs,
    cash,
    deposit,
    receivable,
    monthlyFinance,
    monthlyBookings,
    statusGroups,
    topServices,
  } = derived;
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Makassar", hour: "2-digit", hour12: false }).format(clock),
  );
  const greeting = hour < 11 ? "Selamat pagi" : hour < 15 ? "Selamat siang" : hour < 18 ? "Selamat sore" : "Selamat malam";

  const servicesActive = snapshot.services.filter((service) => service.isActive).length;
  const galleryPublished = snapshot.galleryItems.filter((item) => item.isPublished).length;
  const reviewsPublished = snapshot.reviews.filter((review) => review.isPublished).length;
  const reviewsPending = snapshot.reviews.filter((review) => !review.isPublished).length;
  const expensesPosted = snapshot.expenses.filter((expense) => expense.status === "posted").length;

  const quickLinks = [
    {
      href: "/admin/booking",
      label: "Booking",
      hint: `${snapshot.bookings.length} total`,
      icon: CalendarCheck,
    },
    {
      href: "/admin/layanan",
      label: "Layanan",
      hint: `${servicesActive} aktif dari ${snapshot.services.length}`,
      icon: Scissors,
    },
    {
      href: "/admin/galeri",
      label: "Galeri",
      hint: `${galleryPublished} terbit dari ${snapshot.galleryItems.length}`,
      icon: Images,
    },
    {
      href: "/admin/ulasan",
      label: "Ulasan",
      hint: reviewsPending > 0 ? `${reviewsPublished} terbit · ${reviewsPending} menunggu` : `${reviewsPublished} terbit`,
      icon: Star,
    },
    {
      href: "/admin/beban",
      label: "Beban operasional",
      hint: `${expensesPosted} transaksi`,
      icon: ReceiptText,
    },
    {
      href: "/admin/akuntansi/jurnal",
      label: "Jurnal umum",
      hint: `${snapshot.journals.length} jurnal`,
      icon: BookOpenText,
    },
    {
      href: "/admin/akuntansi/tutup-buku",
      label: "Tutup buku",
      hint: `${snapshot.closedPeriods.length} periode`,
      icon: Clock,
    },
    {
      href: "/admin/pengaturan",
      label: "Pengaturan",
      hint: "Profil dan aplikasi",
      icon: Landmark,
    },
  ];

  const revenueSeries = {
    label: "Pendapatan",
    color: CHART_COLORS.brand,
    values: monthlyFinance.map((item) => item.revenue),
  };
  const expenseSeries = {
    label: "Beban",
    color: CHART_COLORS.ochre,
    values: monthlyFinance.map((item) => item.expense),
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${greeting}, ${session.name?.trim() || session.email.split("@")[0]}`}
        description={`Ringkasan ${brand} untuk ${formatDateID(today, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · WITA`}
        actions={
          <>
            <Link href="/admin/booking">
              <Button variant="outline" size="sm">
                <CalendarCheck className="h-4 w-4" />
                Kelola booking
              </Button>
            </Link>
            <Link href="/admin/kalender">
              <Button variant="primary" size="sm">
                <CalendarDays className="h-4 w-4" />
                Buka kalender
              </Button>
            </Link>
          </>
        }
      />

      {pendingProofs.length > 0 || awaitingWithoutProof.length > 0 ? (
        <Card className="overflow-hidden border-ochre/25">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ochre/25 bg-ochre-soft px-4 py-3 sm:px-5">
            <p className="flex items-center gap-2 text-sm font-medium text-ochre">
              <BellRing className="h-4 w-4" />
              Perlu dicek ({pendingProofs.length + awaitingWithoutProof.length})
            </p>
            <Link href="/admin/pembayaran" className="text-xs font-medium text-ochre underline underline-offset-2">
              Lihat semua pembayaran
            </Link>
          </div>
          <div className="divide-y divide-line/70">
            {pendingProofs.slice(0, 3).map((payment) => {
              const booking = snapshot.bookings.find((b) => b.id === payment.bookingId);
              return (
                <div key={payment.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">
                      {booking?.customerName ?? "Booking"} · {formatIDR(payment.amount)}
                      <span className="ml-2 text-xs font-medium text-muted">
                        {booking?.code} · {payment.kind === "dp" ? "DP" : payment.kind === "settlement" ? "Pelunasan" : "Lunas"}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {booking ? `${booking.serviceName} · ${formatDateRangeLong(booking.startAt, booking.endAt)}` : ""}
                    </p>
                  </div>
                  <Button size="sm" variant="primary" onClick={() => setReviewPaymentId(payment.id)}>
                    Cek bukti
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              );
            })}
            {awaitingWithoutProof.slice(0, 2).map((booking) => (
              <div key={booking.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">
                    {booking.customerName} · menunggu verifikasi
                    <span className="ml-2 text-xs font-medium text-muted">{booking.code}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    Belum ada bukti terunggah di sistem. Konfirmasi lewat WhatsApp atau catat pembayaran manual.
                  </p>
                </div>
                <Link href={`/admin/booking?q=${encodeURIComponent(booking.code)}`}>
                  <Button size="sm" variant="outline">
                    Buka booking
                  </Button>
                </Link>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Booking hari ini"
          value={todayBookings.length}
          hint={
            todayBookings.length > 0
              ? `Mulai ${toTimeKey(todayBookings[0].startAt)} · ${todayBookings[0].customerName}`
              : "Belum ada jadwal hari ini"
          }
          icon={CalendarCheck}
          tone="ink"
          href="/admin/kalender"
        />
        <StatCard
          label="Menunggu verifikasi"
          value={pendingProofs.length + awaitingWithoutProof.length}
          hint={pendingProofs.length > 0 ? "Bukti bayar siap dicek" : "Tidak ada antrean verifikasi"}
          icon={WalletCards}
          tone="sun"
          href="/admin/pembayaran"
        />
        <StatCard
          label="Pendapatan bulan ini"
          value={formatIDR(income.totalRevenue)}
          hint={`Laba bersih ${formatIDR(income.netIncome)}`}
          icon={TrendingUp}
          tone="sky"
          href="/admin/akuntansi/laba-rugi"
        />
        <StatCard
          label="Kas & bank"
          value={formatIDR(cash)}
          hint="Saldo seluruh akun kas/bank"
          icon={Landmark}
          tone="mint"
          href="/admin/akuntansi/neraca"
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="overflow-hidden lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 px-4 py-3.5 sm:px-5">
            <div>
              <h2 className="text-sm font-medium text-ink">Tren pendapatan dan beban</h2>
              <p className="mt-0.5 text-xs text-muted">Enam bulan terakhir</p>
            </div>
            <div className="flex items-center gap-3 text-xs text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: CHART_COLORS.brand }} />
                Pendapatan
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: CHART_COLORS.ochre }} />
                Beban
              </span>
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <LineAreaChart
              labels={monthlyFinance.map((item) => item.label)}
              series={[revenueSeries, expenseSeries]}
              formatAxis={(value) => `Rp ${compactIDR(value)}`}
              formatValue={formatIDR}
            />
          </div>
        </Card>

        <Card className="overflow-hidden lg:col-span-4">
          <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-3.5 sm:px-5">
            <h2 className="text-sm font-medium text-ink">Status booking</h2>
            <SeeAllLink href="/admin/booking">Detail</SeeAllLink>
          </div>
          <div className="flex flex-col items-center gap-5 p-4 sm:flex-row sm:items-center sm:p-5 lg:flex-col xl:flex-row">
            <DonutChart
              data={statusGroups}
              size={176}
              thickness={24}
              centerValue={String(snapshot.bookings.length)}
              centerLabel="Total booking"
            />
            <div className="w-full min-w-0 flex-1">
              <DonutLegend data={statusGroups} formatValue={(value) => `${formatNumberID(value)} booking`} />
            </div>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="overflow-hidden lg:col-span-7">
          <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-3.5 sm:px-5">
            <div>
              <h2 className="text-sm font-medium text-ink">Booking per bulan</h2>
              <p className="mt-0.5 text-xs text-muted">Tidak termasuk booking batal, kedaluwarsa, dan ditolak</p>
            </div>
            <SeeAllLink href="/admin/booking">Semua</SeeAllLink>
          </div>
          <div className="p-4 sm:p-5">
            <BarChart
              data={monthlyBookings}
              integerAxis
              formatAxis={(value) => formatNumberID(value)}
              formatValue={(value) => `${formatNumberID(value)} booking`}
            />
          </div>
        </Card>

        <Card className="overflow-hidden lg:col-span-5">
          <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-3.5 sm:px-5">
            <div>
              <h2 className="text-sm font-medium text-ink">Layanan terpopuler</h2>
              <p className="mt-0.5 text-xs text-muted">Berdasarkan jumlah booking</p>
            </div>
            <SeeAllLink href="/admin/layanan">Layanan</SeeAllLink>
          </div>
          <div className="p-4 sm:p-5">
            <HorizontalBars
              data={topServices}
              formatValue={(value) => `${formatNumberID(value)} booking`}
              emptyLabel="Belum ada booking"
            />
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="overflow-hidden lg:col-span-7">
          <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-3.5 sm:px-5">
            <h2 className="text-sm font-medium text-ink">Jadwal terdekat</h2>
            <SeeAllLink href="/admin/booking">Semua booking</SeeAllLink>
          </div>
          {upcoming.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="Belum ada jadwal mendatang"
                description="Booking baru dari klien akan muncul di sini setelah dibuat lewat halaman booking publik."
                icon={<CalendarDays className="h-5 w-5" />}
                action={
                  <Link href="/booking" target="_blank">
                    <Button size="sm" variant="outline">
                      Buka halaman booking publik
                    </Button>
                  </Link>
                }
              />
            </div>
          ) : (
            <ul className="divide-y divide-line/70">
              {upcoming.map((booking) => (
                <li key={booking.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-ink">{booking.customerName}</p>
                      <BookingStatusBadge status={booking.status} />
                    </div>
                    <p className="mt-1 truncate text-xs text-muted">
                      {booking.serviceName} · {formatDateID(booking.startAt, { weekday: "short", day: "numeric", month: "short" })},{" "}
                      {formatTimeRange(booking.startAt, booking.endAt)}
                    </p>
                    <p className="mt-0.5 text-xs font-medium text-muted">
                      {booking.code} · dibayar {formatIDR(booking.amountPaid)} / {formatIDR(booking.totalAmount)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {waBase ? (
                      <a
                        href={waLink(
                          booking.customerPhone,
                          `Halo ${booking.customerName}, ini ${brand}. Kami mau konfirmasi booking ${booking.code} (${booking.serviceName}) pada ${formatDateRangeLong(booking.startAt, booking.endAt)}.`,
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-xl border border-line px-3 py-2 text-xs font-medium text-ink-2 transition hover:border-brand hover:bg-paper"
                      >
                        WhatsApp
                      </a>
                    ) : null}
                    <Link href={`/admin/booking?q=${encodeURIComponent(booking.code)}`}>
                      <Button size="sm" variant="outline">
                        Detail
                      </Button>
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-5 lg:col-span-5">
          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-medium text-ink">Keuangan bulan ini</h2>
              <SeeAllLink href="/admin/akuntansi">Ringkasan</SeeAllLink>
            </div>
            <dl className="mt-3 space-y-2.5 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Pendapatan jasa</dt>
                <dd className="font-medium text-ink">{formatIDR(income.totalRevenue)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Beban operasional</dt>
                <dd className="font-medium text-ink">{formatIDR(income.totalExpense)}</dd>
              </div>
              <div className="flex justify-between gap-3 border-t border-dashed border-line pt-2.5">
                <dt className="font-medium text-ink">Laba bersih</dt>
                <dd className={`font-display text-lg ${income.netIncome >= 0 ? "text-moss" : "text-danger"}`}>
                  {formatIDR(income.netIncome)}
                </dd>
              </div>
            </dl>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-paper px-3 py-2.5">
                <p className="text-xs font-medium text-muted">Uang muka klien</p>
                <p className="mt-1 text-sm font-medium text-ink">{formatIDR(deposit)}</p>
              </div>
              <div className="rounded-xl bg-paper px-3 py-2.5">
                <p className="text-xs font-medium text-muted">Piutang usaha</p>
                <p className="mt-1 text-sm font-medium text-ink">{formatIDR(receivable)}</p>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              Total aset {formatIDR(bs.totalAssets)} = liabilitas {formatIDR(bs.totalLiabilities)} + ekuitas {formatIDR(bs.totalEquity)}.
              {bs.balanced ? " Neraca seimbang." : " Neraca belum seimbang. Cek jurnal."}
            </p>
            {!bs.balanced ? (
              <HintBanner tone="rose" className="mt-3">
                Neraca belum seimbang. Periksa jurnal manual atau hubungi bantuan sebelum menutup buku.
              </HintBanner>
            ) : null}
          </Card>

          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-medium text-ink">Akses cepat</h2>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {quickLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-start gap-2.5 rounded-2xl border border-line bg-white px-3 py-2.5 shadow-card transition hover:border-brand hover:bg-brand-soft/40"
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-deep">
                    <item.icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-medium text-ink-2">{item.label}</span>
                    <span className="mt-0.5 block text-[0.68rem] leading-snug text-muted">{item.hint}</span>
                  </span>
                </Link>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <p className="text-center text-xs text-muted">
        Terakhir dimuat {formatDateTimeID(clock.toISOString())}
      </p>

      <PaymentReviewModal paymentId={reviewPaymentId} onClose={() => setReviewPaymentId(null)} />
    </div>
  );
}
