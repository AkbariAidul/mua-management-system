"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  CalendarCheck,
  CalendarDays,
  Clock,
  Landmark,
  ReceiptText,
  TrendingUp,
  WalletCards,
} from "lucide-react";
import { useAdmin } from "@/components/admin/AdminShell";
import { HintBanner, SeeAllLink, StatCard, monthRange } from "@/components/admin/AdminKit";
import { BookingStatusBadge } from "@/components/admin/StatusBadges";
import { PaymentReviewModal } from "@/components/admin/PaymentModals";
import { Badge, Button, Card, EmptyState, PageHeader } from "@/components/ui";
import { balanceSheet, cashBalance, incomeStatement } from "@/lib/accounting";
import { useAsync } from "@/lib/hooks";
import { formatDateID, formatDateRangeLong, formatDateTimeID, formatTimeRange, toDateKey, todayDateKey, toTimeKey } from "@/lib/time";
import { formatIDR, waLink } from "@/lib/utils";

export default function AdminDashboardPage() {
  const { snapshot, session } = useAdmin();
  const [reviewPaymentId, setReviewPaymentId] = useState<string | null>(null);
  const [clock] = useState(() => new Date());

  const waBase = snapshot?.settings.whatsapp ?? "";

  const derived = useMemo(() => {
    if (!snapshot) return null;
    const today = todayDateKey(clock);
    const todayBookings = snapshot.bookings
      .filter((b) => toDateKey(b.startAt) === today && b.status !== "cancelled" && b.status !== "expired" && b.status !== "rejected")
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

    return { today, todayBookings, upcoming, pendingProofs, awaitingWithoutProof, income, bs, cash, deposit, receivable };
  }, [snapshot, clock]);

  if (!snapshot || !derived) return null;

  const brand = snapshot.settings.brandName || "Aliyya MakeUp";
  const { today, todayBookings, upcoming, pendingProofs, awaitingWithoutProof, income, bs, cash, deposit, receivable } = derived;
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Makassar", hour: "2-digit", hour12: false }).format(clock));
  const greeting = hour < 11 ? "Selamat pagi" : hour < 15 ? "Selamat siang" : hour < 18 ? "Selamat sore" : "Selamat malam";

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${greeting}, ${session.email.split("@")[0]}`}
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
              <Button variant="dark" size="sm">
                <CalendarDays className="h-4 w-4" />
                Buka kalender
              </Button>
            </Link>
          </>
        }
      />

      {pendingProofs.length > 0 || awaitingWithoutProof.length > 0 ? (
        <Card className="overflow-hidden border-sun/70">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sun/50 bg-sun-soft/40 px-4 py-3 sm:px-5">
            <p className="flex items-center gap-2 text-sm font-bold text-[#7c4a03]">
              <BellRing className="h-4 w-4" />
              Perlu dicek ({pendingProofs.length + awaitingWithoutProof.length})
            </p>
            <Link href="/admin/pembayaran" className="text-xs font-bold text-[#7c4a03] underline underline-offset-2">
              Lihat semua pembayaran
            </Link>
          </div>
          <div className="divide-y divide-line/70">
            {pendingProofs.slice(0, 3).map((payment) => {
              const booking = snapshot.bookings.find((b) => b.id === payment.bookingId);
              return (
                <div key={payment.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-ink">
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
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              );
            })}
            {awaitingWithoutProof.slice(0, 2).map((booking) => (
              <div key={booking.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink">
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
        <Card className="lg:col-span-7">
          <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-3.5 sm:px-5">
            <h2 className="text-sm font-bold text-ink">Jadwal terdekat</h2>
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
                      <p className="text-sm font-bold text-ink">{booking.customerName}</p>
                      <BookingStatusBadge status={booking.status} />
                    </div>
                    <p className="mt-1 truncate text-xs text-muted">
                      {booking.serviceName} · {formatDateID(booking.startAt, { weekday: "short", day: "numeric", month: "short" })},{" "}
                      {formatTimeRange(booking.startAt, booking.endAt)}
                    </p>
                    <p className="mt-0.5 text-[0.7rem] font-medium text-muted">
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
                        className="rounded-xl border border-line px-3 py-2 text-xs font-bold text-ink-2 transition hover:border-sky hover:bg-ice"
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
              <h2 className="text-sm font-bold text-ink">Keuangan bulan ini</h2>
              <SeeAllLink href="/admin/akuntansi">Ringkasan</SeeAllLink>
            </div>
            <dl className="mt-3 space-y-2.5 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Pendapatan jasa</dt>
                <dd className="font-semibold text-ink">{formatIDR(income.totalRevenue)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Beban operasional</dt>
                <dd className="font-semibold text-ink">{formatIDR(income.totalExpense)}</dd>
              </div>
              <div className="flex justify-between gap-3 border-t border-dashed border-line pt-2.5">
                <dt className="font-bold text-ink">Laba bersih</dt>
                <dd className={`font-display text-lg font-semibold ${income.netIncome >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                  {formatIDR(income.netIncome)}
                </dd>
              </div>
            </dl>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl bg-ice px-3 py-2.5">
                <p className="text-[0.65rem] font-bold tracking-wider text-muted uppercase">Uang muka klien</p>
                <p className="mt-1 text-sm font-bold text-ink">{formatIDR(deposit)}</p>
              </div>
              <div className="rounded-2xl bg-ice px-3 py-2.5">
                <p className="text-[0.65rem] font-bold tracking-wider text-muted uppercase">Piutang usaha</p>
                <p className="mt-1 text-sm font-bold text-ink">{formatIDR(receivable)}</p>
              </div>
            </div>
            <p className="mt-3 text-[0.7rem] leading-relaxed text-muted">
              Total aset {formatIDR(bs.totalAssets)} = liabilitas {formatIDR(bs.totalLiabilities)} + ekuitas {formatIDR(bs.totalEquity)}.
              {bs.balanced ? " Neraca seimbang." : " Neraca belum seimbang — cek jurnal."}
            </p>
            {!bs.balanced ? (
              <HintBanner tone="rose" className="mt-3">
                Neraca belum seimbang. Periksa jurnal manual atau hubungi bantuan sebelum menutup buku.
              </HintBanner>
            ) : null}
          </Card>

          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-ink">Akses cepat</h2>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {[
                { href: "/admin/akuntansi/jurnal", label: "Jurnal umum", icon: ReceiptText },
                { href: "/admin/akuntansi/tutup-buku", label: "Tutup buku", icon: Clock },
                { href: "/admin/layanan", label: "Kelola layanan", icon: CalendarCheck },
                { href: "/admin/pengaturan", label: "Pengaturan", icon: Landmark },
              ].map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center gap-2 rounded-2xl border border-line bg-white px-3 py-2.5 text-xs font-bold text-ink-2 transition hover:border-sky hover:bg-sky-soft/40"
                >
                  <item.icon className="h-4 w-4 text-sky-deep" />
                  {item.label}
                </Link>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <p className="text-center text-[0.7rem] text-muted">
        Terakhir dimuat {formatDateTimeID(clock.toISOString())}
      </p>

      <PaymentReviewModal paymentId={reviewPaymentId} onClose={() => setReviewPaymentId(null)} />
    </div>
  );
}
