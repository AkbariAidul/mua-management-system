"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  CalendarClock,
  CalendarSync,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageCircle,
  ReceiptText,
  RefreshCw,
  Search,
  UserRound,
  WalletCards,
  XCircle,
} from "lucide-react";
import { useAdmin } from "@/components/admin/AdminShell";
import { BookingStatusBadge, PaymentRecordBadge, PaymentStatusBadge } from "@/components/admin/StatusBadges";
import {
  CancelBookingModal,
  CompleteBookingModal,
  PaymentReviewModal,
  RecordPaymentModal,
} from "@/components/admin/PaymentModals";
import { HintBanner } from "@/components/admin/AdminKit";
import { Badge, Button, Card, CopyButton, EmptyState, Input, LoadingBlock, Modal, PageHeader, Select, useToast } from "@/components/ui";
import { backend } from "@/lib/data";
import { BOOKING_STATUS_LABEL, PAYMENT_METHOD_LABEL } from "@/lib/booking";
import { formatDateID, formatDateRangeLong, formatDateTimeID, formatTimeRange, toDateKey, todayDateKey } from "@/lib/time";
import { formatIDR, waLink } from "@/lib/utils";
import type { Booking, BookingStatus, Payment } from "@/lib/types";

export default function AdminBookingPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Memuat booking…" />}>
      <BookingListPage />
    </Suspense>
  );
}

type StatusFilter = "all" | "needs_action" | "confirmed" | "completed" | "inactive";
type DateFilter = "all" | "upcoming" | "today" | "past";

const STATUS_FILTERS: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "Semua" },
  { value: "needs_action", label: "Perlu tindakan" },
  { value: "confirmed", label: "Terkonfirmasi" },
  { value: "completed", label: "Selesai" },
  { value: "inactive", label: "Batal / kedaluwarsa" },
];

function matchesStatus(status: BookingStatus, filter: StatusFilter): boolean {
  if (filter === "all") return true;
  if (filter === "needs_action") return status === "pending_payment" || status === "awaiting_verification";
  if (filter === "confirmed") return status === "confirmed";
  if (filter === "completed") return status === "completed";
  return status === "cancelled" || status === "expired" || status === "rejected";
}

function BookingListPage() {
  const { snapshot } = useAdmin();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [reviewPaymentId, setReviewPaymentId] = useState<string | null>(null);
  const [recordBookingId, setRecordBookingId] = useState<string | null>(null);
  const [completeBookingId, setCompleteBookingId] = useState<string | null>(null);
  const [cancelBookingId, setCancelBookingId] = useState<string | null>(null);
  const [handledQuery, setHandledQuery] = useState(false);

  const today = todayDateKey();

  useEffect(() => {
    if (handledQuery || !snapshot) return;
    const q = searchParams.get("q");
    if (!q) {
      setHandledQuery(true);
      return;
    }
    const match = snapshot.bookings.find((b) => b.code.toLowerCase() === q.toLowerCase() || b.id === q);
    if (match) setDetailId(match.id);
    else setQuery(q);
    setHandledQuery(true);
  }, [handledQuery, searchParams, snapshot]);

  const filtered = useMemo(() => {
    if (!snapshot) return [];
    const needle = query.trim().toLowerCase();
    return [...snapshot.bookings]
      .filter((b) => matchesStatus(b.status, statusFilter))
      .filter((b) => {
        if (dateFilter === "all") return true;
        const key = toDateKey(b.startAt);
        if (dateFilter === "today") return key === today;
        if (dateFilter === "upcoming") return key > today;
        return key < today;
      })
      .filter((b) => {
        if (!needle) return true;
        return (
          b.code.toLowerCase().includes(needle) ||
          b.customerName.toLowerCase().includes(needle) ||
          b.customerPhone.includes(needle.replace(/\D/g, "")) ||
          b.serviceName.toLowerCase().includes(needle)
        );
      })
      .sort((a, b) => b.startAt.localeCompare(a.startAt));
  }, [snapshot, query, statusFilter, dateFilter, today]);

  const counts = useMemo(() => {
    const list = snapshot?.bookings ?? [];
    return {
      all: list.length,
      needs_action: list.filter((b) => matchesStatus(b.status, "needs_action")).length,
      confirmed: list.filter((b) => b.status === "confirmed").length,
      completed: list.filter((b) => b.status === "completed").length,
      inactive: list.filter((b) => matchesStatus(b.status, "inactive")).length,
    } satisfies Record<StatusFilter, number>;
  }, [snapshot]);

  if (!snapshot) return null;

  const openDetail = (id: string) => setDetailId(id);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Booking"
        description="Semua booking dari halaman publik. Verifikasi pembayaran, catat pelunasan, selesaikan layanan, dan sinkron kalender."
      />

      <Card className="p-3.5 sm:p-4">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setStatusFilter(f.value)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  statusFilter === f.value
                    ? "bg-ink text-white"
                    : "border border-line bg-white text-ink-2 hover:border-sky"
                }`}
              >
                {f.label}
                <span
                  className={`rounded-full px-1.5 text-[0.62rem] ${
                    statusFilter === f.value ? "bg-white/15 text-white" : "bg-slate-100 text-muted"
                  }`}
                >
                  {counts[f.value]}
                </span>
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari kode, nama, nomor WA, atau layanan…"
                className="pl-9"
                aria-label="Cari booking"
              />
            </div>
            <Select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value as DateFilter)}
              aria-label="Filter tanggal"
              className="sm:w-48"
            >
              <option value="all">Semua tanggal</option>
              <option value="today">Hari ini</option>
              <option value="upcoming">Mendatang</option>
              <option value="past">Sudah lewat</option>
            </Select>
          </div>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          title="Tidak ada booking yang cocok"
          description="Ubah filter atau kata kunci pencarian. Booking baru dari klien akan muncul di sini."
          icon={<CalendarClock className="h-5 w-5" />}
        />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((booking) => (
            <BookingRow key={booking.id} booking={booking} onOpen={() => openDetail(booking.id)} />
          ))}
        </div>
      )}

      <BookingDetailModal
        bookingId={detailId}
        onClose={() => setDetailId(null)}
        onReviewPayment={(paymentId) => {
          setDetailId(null);
          setReviewPaymentId(paymentId);
        }}
        onRecordPayment={(bookingId) => {
          setDetailId(null);
          setRecordBookingId(bookingId);
        }}
        onComplete={(bookingId) => {
          setDetailId(null);
          setCompleteBookingId(bookingId);
        }}
        onCancel={(bookingId) => {
          setDetailId(null);
          setCancelBookingId(bookingId);
        }}
      />
      <PaymentReviewModal paymentId={reviewPaymentId} onClose={() => setReviewPaymentId(null)} />
      <RecordPaymentModal bookingId={recordBookingId} onClose={() => setRecordBookingId(null)} />
      <CompleteBookingModal bookingId={completeBookingId} onClose={() => setCompleteBookingId(null)} />
      <CancelBookingModal bookingId={cancelBookingId} onClose={() => setCancelBookingId(null)} />
    </div>
  );
}

function BookingRow({ booking, onOpen }: { booking: Booking; onOpen: () => void }) {
  const remaining = Math.max(0, booking.totalAmount - booking.amountPaid);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex w-full flex-col gap-3 rounded-3xl border border-line/80 bg-white p-4 text-left shadow-[var(--shadow-card)] transition hover:border-sky hover:shadow-[var(--shadow-soft)] sm:flex-row sm:items-center sm:gap-4 sm:px-5"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3.5">
        <span className="hidden h-12 w-12 shrink-0 flex-col items-center justify-center rounded-2xl bg-ice text-ink sm:flex">
          <span className="font-display text-lg leading-none font-semibold">{toDateKey(booking.startAt).slice(8)}</span>
          <span className="mt-0.5 text-[0.58rem] font-bold tracking-wider text-muted uppercase">
            {formatDateID(booking.startAt, { month: "short" })}
          </span>
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-ink">{booking.customerName}</span>
            <span className="rounded-md bg-ice px-1.5 py-0.5 font-mono text-[0.65rem] font-semibold text-muted">
              {booking.code}
            </span>
            <BookingStatusBadge status={booking.status} />
          </div>
          <p className="mt-1 truncate text-xs font-medium text-ink-2 sm:text-[0.82rem]">{booking.serviceName}</p>
          <p className="mt-0.5 text-xs text-muted">
            {formatDateID(booking.startAt, { weekday: "short", day: "numeric", month: "short", year: "numeric" })} ·{" "}
            {formatTimeRange(booking.startAt, booking.endAt)}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 sm:flex-col sm:items-end sm:justify-center">
        <div className="text-left sm:text-right">
          <p className="text-sm font-bold text-ink">{formatIDR(booking.totalAmount)}</p>
          <p className="text-[0.7rem] text-muted">
            Dibayar {formatIDR(booking.amountPaid)}
            {remaining > 0 ? ` · sisa ${formatIDR(remaining)}` : " · lunas"}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <PaymentStatusBadge status={booking.paymentStatus} />
          {booking.calendarSyncStatus === "synced" ? (
            <Badge tone="mint" className="hidden sm:inline-flex">
              <CalendarSync className="h-3 w-3" />
              Kalender
            </Badge>
          ) : booking.calendarSyncStatus === "failed" ? (
            <Badge tone="rose" className="hidden sm:inline-flex">
              Gagal sinkron
            </Badge>
          ) : null}
        </div>
      </div>
    </button>
  );
}

function BookingDetailModal({
  bookingId,
  onClose,
  onReviewPayment,
  onRecordPayment,
  onComplete,
  onCancel,
}: {
  bookingId: string | null;
  onClose: () => void;
  onReviewPayment: (paymentId: string) => void;
  onRecordPayment: (bookingId: string) => void;
  onComplete: (bookingId: string) => void;
  onCancel: (bookingId: string) => void;
}) {
  const { snapshot, reload } = useAdmin();
  const { show } = useToast();
  const [syncing, setSyncing] = useState(false);
  const booking = snapshot?.bookings.find((b) => b.id === bookingId) ?? null;
  const payments = useMemo(
    () =>
      (snapshot?.payments ?? [])
        .filter((p) => p.bookingId === bookingId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [snapshot, bookingId],
  );

  useEffect(() => {
    if (!bookingId) setSyncing(false);
  }, [bookingId]);

  if (!snapshot || !booking) return null;

  const settings = snapshot.settings;
  const remaining = Math.max(0, booking.totalAmount - booking.amountPaid);
  const statusUrl = `${window.location.origin}/booking/status/?token=${booking.lookupToken}`;
  const canSync = booking.status === "confirmed" || booking.status === "completed";
  const hasPending = payments.some((p) => p.status === "pending");
  const waConfirm = waLink(
    booking.customerPhone,
    `Halo ${booking.customerName}, ini ${settings.brandName}. Booking ${booking.code} (${booking.serviceName}) pada ${formatDateRangeLong(booking.startAt, booking.endAt)} sudah terkonfirmasi. Sampai jumpa!`,
  );

  const syncCalendar = async () => {
    setSyncing(true);
    try {
      const result = await backend.syncBookingCalendar(booking.id);
      await reload();
      if (result.status === "synced") show("Booking berhasil disinkronkan ke Google Calendar.", "success");
      else show(`Sinkron Google Calendar gagal: ${result.error ?? "tidak diketahui"}`, "error");
    } catch (err) {
      show(err instanceof Error ? err.message : "Gagal sinkron kalender.", "error");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <Modal
      open={Boolean(bookingId)}
      onClose={onClose}
      title={
        <span className="flex flex-wrap items-center gap-2">
          {booking.customerName}
          <span className="rounded-md bg-ice px-1.5 py-0.5 font-mono text-[0.68rem] font-semibold text-muted">{booking.code}</span>
        </span>
      }
      description={`${booking.serviceName} · ${formatDateRangeLong(booking.startAt, booking.endAt)}`}
      size="lg"
      footer={
        <>
          {booking.status !== "completed" && booking.status !== "cancelled" && booking.status !== "expired" && booking.status !== "rejected" ? (
            <Button variant="ghost" className="text-rose-600 hover:bg-rose-50" onClick={() => onCancel(booking.id)}>
              <XCircle className="h-4 w-4" />
              Batalkan
            </Button>
          ) : null}
          {remaining > 0 ? (
            <Button variant="outline" onClick={() => onRecordPayment(booking.id)}>
              <WalletCards className="h-4 w-4" />
              Catat pembayaran
            </Button>
          ) : null}
          {booking.status === "confirmed" ? (
            <Button variant="dark" onClick={() => onComplete(booking.id)}>
              <CheckCircle2 className="h-4 w-4" />
              Tandai selesai
            </Button>
          ) : null}
          <Button variant="secondary" onClick={onClose}>
            Tutup
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <BookingStatusBadge status={booking.status} />
          <PaymentStatusBadge status={booking.paymentStatus} />
          <Badge tone={booking.paymentOption === "dp" ? "sun" : "sky"}>
            {booking.paymentOption === "dp" ? `DP ${booking.dpPercent}%` : "Bayar lunas"}
          </Badge>
          {booking.googleEventId && booking.calendarSyncStatus === "synced" ? (
            <Badge tone="mint">
              <CalendarSync className="h-3 w-3" />
              Google Calendar tersinkron
            </Badge>
          ) : null}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-line bg-ice/60 p-4">
            <p className="label flex items-center gap-1.5">
              <UserRound className="h-4 w-4 text-sky-deep" />
              Klien
            </p>
            <p className="text-sm font-bold text-ink">{booking.customerName}</p>
            <p className="mt-0.5 text-sm text-ink-2">{booking.customerPhone}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a href={waLink(booking.customerPhone, `Halo ${booking.customerName}, ini ${settings.brandName}.`)} target="_blank" rel="noopener noreferrer">
                <Button size="sm" variant="outline">
                  <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                  Chat klien
                </Button>
              </a>
              {booking.status === "confirmed" || booking.status === "awaiting_verification" ? (
                <a href={waConfirm} target="_blank" rel="noopener noreferrer">
                  <Button size="sm" variant="outline">
                    Kirim konfirmasi WA
                  </Button>
                </a>
              ) : null}
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-ice/60 p-4">
            <p className="label">Ringkasan tagihan</p>
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Total layanan</dt>
                <dd className="font-semibold text-ink">{formatIDR(booking.totalAmount)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Tagihan awal</dt>
                <dd className="font-semibold text-ink">{formatIDR(booking.amountDue)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Sudah dibayar</dt>
                <dd className="font-semibold text-emerald-700">{formatIDR(booking.amountPaid)}</dd>
              </div>
              <div className="flex justify-between gap-3 border-t border-dashed border-line pt-1.5">
                <dt className="font-bold text-ink">Sisa</dt>
                <dd className="font-bold text-ink">{formatIDR(remaining)}</dd>
              </div>
            </dl>
          </div>
        </div>

        <div className="grid gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-2xl border border-line bg-white p-4">
            <p className="label">Jadwal</p>
            <p className="font-semibold text-ink">{formatDateID(booking.startAt, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
            <p className="mt-1 text-ink-2">
              {formatTimeRange(booking.startAt, booking.endAt)} ·{" "}
              {booking.serviceMode === "hourly" ? `${booking.hours ?? 1} jam` : "paket sesi"}
            </p>
            <p className="mt-1 text-xs text-muted">Jeda bersih {booking.bufferMinutes} menit setelah sesi.</p>
          </div>
          <div className="rounded-2xl border border-line bg-white p-4">
            <p className="label">Riwayat sistem</p>
            <p className="text-xs text-muted">Dibuat {formatDateTimeID(booking.createdAt)}</p>
            <p className="mt-0.5 text-xs text-muted">
              {booking.holdExpiresAt ? `Batas tahan slot ${formatDateTimeID(booking.holdExpiresAt)}` : "Tanpa batas tahan slot"}
            </p>
            {booking.completedAt ? (
              <p className="mt-0.5 text-xs text-muted">Selesai {formatDateTimeID(booking.completedAt)}</p>
            ) : null}
            {booking.notes ? (
              <p className="mt-2 rounded-xl bg-ice px-3 py-2 text-xs leading-relaxed text-ink-2">
                <span className="font-bold text-ink">Catatan klien:</span> {booking.notes}
              </p>
            ) : null}
          </div>
        </div>

        <div>
          <p className="label flex items-center gap-1.5">
            <ReceiptText className="h-4 w-4 text-sky-deep" />
            Pembayaran ({payments.length})
          </p>
          {payments.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line bg-ice/60 px-4 py-5 text-center text-xs text-muted">
              Belum ada pembayaran tercatat. Klien dapat mengunggah bukti lewat link status booking.
            </p>
          ) : (
            <ul className="space-y-2">
              {payments.map((payment) => (
                <PaymentRow key={payment.id} payment={payment} onReview={() => onReviewPayment(payment.id)} />
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-line bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="label mb-0 flex items-center gap-1.5">
              <CalendarSync className="h-4 w-4 text-sky-deep" />
              Google Calendar
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={syncCalendar}
              loading={syncing}
              disabled={!canSync}
              title={!canSync ? "Hanya booking terkonfirmasi atau selesai yang disinkronkan" : undefined}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {booking.googleEventId ? "Sinkron ulang" : "Sinkronkan"}
            </Button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            {!canSync
              ? "Sinkronisasi hanya untuk booking berstatus Terkonfirmasi atau Selesai."
              : booking.calendarSyncStatus === "synced"
                ? `Tersinkron ke Google Calendar owner (event ${booking.googleEventId ?? "-"}). Pengingat popup 1 hari dan 2 jam sebelum acara.`
                : booking.calendarSyncStatus === "failed"
                  ? `Sinkron gagal: ${booking.calendarSyncError ?? "tidak diketahui"}. Periksa pengaturan Google Calendar.`
                  : "Belum disinkronkan ke Google Calendar owner. Pengingat popup dikirim oleh Google Calendar di HP owner."}
          </p>
          {backend.isDemo ? (
            <p className="mt-2 text-[0.7rem] text-muted">
              Mode demo: sinkronisasi hanya membuat ID event palsu di penyimpanan lokal.
            </p>
          ) : null}
        </div>

        <div className="rounded-2xl border border-sky-200 bg-sky-soft/50 p-4">
          <p className="label">Link status untuk klien</p>
          <div className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2">
            <span className="min-w-0 flex-1 truncate font-mono text-[0.7rem] text-muted">{statusUrl}</span>
            <CopyButton text={statusUrl} label="Salin link" />
          </div>
          <a href={statusUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-sky-deep hover:underline">
            <ExternalLink className="h-3.5 w-3.5" />
            Buka halaman status klien
          </a>
        </div>

        {booking.status === "pending_payment" && !hasPending ? (
          <HintBanner tone="sun">
            Menunggu klien membayar sebelum batas tahan slot. Kalau klien sudah membayar di luar sistem, catat pembayaran
            manual lewat tombol di bawah.
          </HintBanner>
        ) : null}
      </div>
    </Modal>
  );
}

function PaymentRow({ payment, onReview }: { payment: Payment; onReview: () => void }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line/80 bg-white px-3.5 py-3">
      <div className="flex min-w-0 items-center gap-3">
        {payment.proofUrl ? (
          <a href={payment.proofUrl} target="_blank" rel="noopener noreferrer" className="block h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-line bg-ice">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={payment.proofUrl} alt="Bukti pembayaran" className="h-full w-full object-cover" />
          </a>
        ) : (
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-ice text-muted">
            <Copy className="h-4 w-4" />
          </span>
        )}
        <div className="min-w-0">
          <p className="text-sm font-bold text-ink">
            {formatIDR(payment.amount)}
            <span className="ml-1.5 text-xs font-medium text-muted">
              · {payment.kind === "dp" ? "DP" : payment.kind === "settlement" ? "Pelunasan" : "Lunas"}
            </span>
          </p>
          <p className="mt-0.5 truncate text-xs text-muted">
            {PAYMENT_METHOD_LABEL[payment.method]} · {formatDateTimeID(payment.createdAt)}
          </p>
          {payment.proofNote ? <p className="mt-0.5 truncate text-xs text-muted">“{payment.proofNote}”</p> : null}
          {payment.status === "rejected" && payment.rejectionReason ? (
            <p className="mt-0.5 text-xs text-rose-600">Ditolak: {payment.rejectionReason}</p>
          ) : null}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <PaymentRecordBadge status={payment.status} />
        {payment.status === "pending" && (payment.proofUrl || payment.proofNote) ? (
          <Button size="sm" variant="primary" onClick={onReview}>
            Cek bukti
          </Button>
        ) : null}
      </div>
    </li>
  );
}
