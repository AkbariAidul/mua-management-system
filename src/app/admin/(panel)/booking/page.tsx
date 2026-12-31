"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CalendarClock,
  CalendarSync,
  Check as CheckIcon,
  Copy,
  ExternalLink,
  ReceiptText,
  RefreshCw,
  Search,
  UserRound,
  WalletCards,
  XCircle,
} from "lucide-react";
import { useAdmin } from "@/components/admin/AdminShell";
import { WhatsAppIcon } from "@/components/WhatsAppIcon";
import { BookingStatusBadge, PaymentRecordBadge, PaymentStatusBadge } from "@/components/admin/StatusBadges";
import {
  CancelBookingModal,
  CompleteBookingModal,
  PaymentReviewModal,
  RecordPaymentModal,
} from "@/components/admin/PaymentModals";
import { HintBanner, TableShell } from "@/components/admin/AdminKit";
import { Badge, Button, Card, CopyButton, EmptyState, ImagePreview, Input, LoadingBlock, Modal, PageHeader, Select, useToast } from "@/components/ui";
import { backend } from "@/lib/data";
import { BOOKING_LOCATION_LABEL, PAYMENT_METHOD_LABEL, formatBookingLocationText } from "@/lib/booking";
import { bookingWaConfirmMessage, followUpWaMessage } from "@/lib/operations";
import { formatDateID, formatDateRangeLong, formatDateTimeID, formatTimeRange, toDateKey, todayDateKey } from "@/lib/time";
import { formatIDR, normalizePhone, waLink } from "@/lib/utils";
import type { BookingStatus, Payment } from "@/lib/types";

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
    const digits = needle.replace(/\D/g, "");
    const phoneNeedle = digits.length >= 2 ? normalizePhone(needle) : "";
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
          (phoneNeedle.length > 0 && normalizePhone(b.customerPhone).includes(phoneNeedle)) ||
          b.serviceName.toLowerCase().includes(needle)
        );
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.startAt.localeCompare(a.startAt));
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
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  statusFilter === f.value
                    ? "border-brand bg-brand text-white shadow-[0_6px_16px_rgba(17,120,179,0.22)]"
                    : "border-line bg-white text-ink-2 hover:border-brand hover:text-brand"
                }`}
              >
                {f.label}
                <span
                  className={`rounded-full px-1.5 text-xs ${
                    statusFilter === f.value ? "bg-white/20 text-white" : "bg-paper text-muted"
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
        <TableShell minWidth="min-w-[58rem]">
          <thead>
            <tr>
              <th>Klien</th>
              <th>Layanan</th>
              <th>Jadwal</th>
              <th>Status</th>
              <th>Tagihan</th>
              <th className="text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((booking) => {
              const remaining = Math.max(0, booking.totalAmount - booking.amountPaid);
              const dateKey = toDateKey(booking.startAt);
              return (
                <tr key={booking.id}>
                  <td>
                    <p className="text-sm font-semibold text-ink">{booking.customerName}</p>
                    <p className="mt-0.5 text-xs text-muted tabular-nums">{booking.code}</p>
                  </td>
                  <td>
                    <p className="text-sm text-ink-2">{booking.serviceName}</p>
                    <p className="mt-0.5 text-xs text-muted">{booking.customerPhone}</p>
                  </td>
                  <td>
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-paper">
                        <span className="font-display text-sm leading-none text-ink">
                          {Number(dateKey.slice(8))}
                        </span>
                        <span className="mt-0.5 text-xs font-medium text-muted">
                          {formatDateID(booking.startAt, { day: undefined, month: "short", year: undefined })}
                        </span>
                      </span>
                      <div>
                        <p className="text-xs font-semibold whitespace-nowrap text-ink">
                          {formatDateID(booking.startAt, { weekday: "long", day: undefined, month: undefined, year: undefined })}
                        </p>
                        <p className="mt-0.5 text-xs whitespace-nowrap text-muted">
                          {formatTimeRange(booking.startAt, booking.endAt)}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="flex flex-col items-start gap-1">
                      <BookingStatusBadge status={booking.status} />
                      <PaymentStatusBadge status={booking.paymentStatus} />
                      {booking.calendarSyncStatus === "synced" ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-moss">
                          <CalendarSync className="h-3 w-3" />
                          Kalender
                        </span>
                      ) : booking.calendarSyncStatus === "failed" ? (
                        <span className="text-xs font-medium text-danger">Gagal sinkron</span>
                      ) : null}
                    </div>
                  </td>
                  <td>
                    <p className="text-sm font-semibold text-ink tabular-nums">{formatIDR(booking.totalAmount)}</p>
                    <p className="mt-0.5 text-xs text-muted tabular-nums">Dibayar {formatIDR(booking.amountPaid)}</p>
                    {remaining > 0 ? (
                      <p className="text-xs font-medium text-ochre tabular-nums">Sisa {formatIDR(remaining)}</p>
                    ) : (
                      <p className="text-xs font-medium text-moss">Lunas</p>
                    )}
                  </td>
                  <td className="text-right">
                    <Button size="sm" variant="outline" onClick={() => openDetail(booking.id)}>
                      Detail
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </TableShell>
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
  const origin = window.location.origin;
  const statusUrl = `${origin}/booking/status/?token=${booking.lookupToken}`;
  const invoiceUrl = `/admin/invoice?booking=${encodeURIComponent(booking.id)}`;
  const canSync = booking.status === "confirmed" || booking.status === "completed";
  const hasPending = payments.some((p) => p.status === "pending");
  const waConfirm = waLink(booking.customerPhone, bookingWaConfirmMessage(booking, settings));
  const waFollowUp = (group: "unpaid" | "verification" | "remaining" | "review") =>
    waLink(booking.customerPhone, followUpWaMessage(group, booking, settings, origin));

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
          <span className="rounded-md bg-paper px-1.5 py-0.5 tabular-nums text-xs font-medium text-muted">{booking.code}</span>
        </span>
      }
      description={`${booking.serviceName} · ${formatDateRangeLong(booking.startAt, booking.endAt)}`}
      size="lg"
      footer={
        <>
          {booking.status !== "completed" && booking.status !== "cancelled" && booking.status !== "expired" && booking.status !== "rejected" ? (
            <Button variant="ghost" className="text-danger hover:bg-danger-soft" onClick={() => onCancel(booking.id)}>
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
            <Button variant="primary" onClick={() => onComplete(booking.id)}>
              <CheckIcon className="h-4 w-4" />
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
          <div className="rounded-xl border border-line bg-paper p-4">
            <p className="label flex items-center gap-1.5">
              <UserRound className="h-4 w-4 text-brand" />
              Klien
            </p>
            <p className="text-sm font-medium text-ink">{booking.customerName}</p>
            <p className="mt-0.5 text-sm text-ink-2">{booking.customerPhone}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a href={waLink(booking.customerPhone, `Halo ${booking.customerName}, ini ${settings.brandName}.`)} target="_blank" rel="noopener noreferrer">
                <Button size="sm" variant="outline">
                  <WhatsAppIcon className="h-3.5 w-3.5 text-moss" />
                  Chat klien
                </Button>
              </a>
              {booking.status === "pending_payment" ? (
                <a href={waFollowUp("unpaid")} target="_blank" rel="noopener noreferrer">
                  <Button size="sm" variant="outline">
                    Ingatkan bayar
                  </Button>
                </a>
              ) : null}
              {booking.status === "awaiting_verification" ? (
                <a href={waFollowUp("verification")} target="_blank" rel="noopener noreferrer">
                  <Button size="sm" variant="outline">
                    Konfirmasi bukti diterima
                  </Button>
                </a>
              ) : null}
              {booking.status === "confirmed" ? (
                <a href={waConfirm} target="_blank" rel="noopener noreferrer">
                  <Button size="sm" variant="outline">
                    Kirim konfirmasi WA
                  </Button>
                </a>
              ) : null}
              {remaining > 0 && (booking.status === "confirmed" || booking.status === "completed") ? (
                <a href={waFollowUp("remaining")} target="_blank" rel="noopener noreferrer">
                  <Button size="sm" variant="outline">
                    Tagih sisa
                  </Button>
                </a>
              ) : null}
              {booking.status === "completed" ? (
                <a href={waFollowUp("review")} target="_blank" rel="noopener noreferrer">
                  <Button size="sm" variant="outline">
                    Minta ulasan
                  </Button>
                </a>
              ) : null}
            </div>
          </div>

          <div className="rounded-xl border border-line bg-paper p-4">
            <p className="label">Ringkasan tagihan</p>
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Total layanan</dt>
                <dd className="font-medium text-ink">{formatIDR(booking.totalAmount)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Tagihan awal</dt>
                <dd className="font-medium text-ink">{formatIDR(booking.amountDue)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Sudah dibayar</dt>
                <dd className="font-medium text-moss">{formatIDR(booking.amountPaid)}</dd>
              </div>
              <div className="flex justify-between gap-3 border-t border-dashed border-line pt-1.5">
                <dt className="font-medium text-ink">Sisa</dt>
                <dd className="font-medium text-ink">{formatIDR(remaining)}</dd>
              </div>
            </dl>
          </div>
        </div>

        <div className="grid gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-2xl border border-line bg-white shadow-card p-4">
            <p className="label">Jadwal</p>
            <p className="font-medium text-ink">{formatDateID(booking.startAt, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
            <p className="mt-1 text-ink-2">
              {formatTimeRange(booking.startAt, booking.endAt)} ·{" "}
              {booking.serviceMode === "hourly" ? `${booking.hours ?? 1} jam` : "paket sesi"}
            </p>
            <p className="mt-1 break-words text-xs text-ink-2">
              <span className="text-muted">Lokasi:</span> {BOOKING_LOCATION_LABEL[booking.locationType]} ·{" "}
              {formatBookingLocationText(booking, settings)}
            </p>
            {booking.locationType === "onsite" && booking.eventMapsUrl ? (
              <a
                href={booking.eventMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
              >
                <ExternalLink className="h-3 w-3" />
                Buka Google Maps
              </a>
            ) : null}
            <p className="mt-1 text-xs text-muted">Jeda bersih {booking.bufferMinutes} menit setelah sesi.</p>
          </div>
          <div className="rounded-2xl border border-line bg-white shadow-card p-4">
            <p className="label">Riwayat sistem</p>
            <p className="text-xs text-muted">Dibuat {formatDateTimeID(booking.createdAt)}</p>
            <p className="mt-0.5 text-xs text-muted">
              {booking.holdExpiresAt ? `Batas tahan slot ${formatDateTimeID(booking.holdExpiresAt)}` : "Tanpa batas tahan slot"}
            </p>
            {booking.completedAt ? (
              <p className="mt-0.5 text-xs text-muted">Selesai {formatDateTimeID(booking.completedAt)}</p>
            ) : null}
            {booking.notes ? (
              <p className="mt-2 rounded-xl bg-paper px-3 py-2 text-xs leading-relaxed text-ink-2">
                <span className="font-medium text-ink">Catatan klien:</span> {booking.notes}
              </p>
            ) : null}
          </div>
        </div>

        <div>
          <p className="label flex items-center gap-1.5">
            <ReceiptText className="h-4 w-4 text-brand" />
            Pembayaran ({payments.length})
          </p>
          {payments.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line bg-paper px-4 py-5 text-center text-xs text-muted">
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

        <div className="rounded-2xl border border-line bg-white shadow-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="label mb-0 flex items-center gap-1.5">
              <CalendarSync className="h-4 w-4 text-brand" />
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
            <p className="mt-2 text-xs text-muted">
              Mode demo: sinkronisasi hanya membuat ID event palsu di penyimpanan lokal.
            </p>
          ) : null}
        </div>

        <div className="rounded-xl border border-line bg-brand-soft/40 p-4">
          <p className="label">Link status untuk klien</p>
          <div className="flex items-center gap-2 rounded-2xl border border-line bg-white shadow-card px-3 py-2">
            <span className="min-w-0 flex-1 truncate tabular-nums text-xs text-muted">{statusUrl}</span>
            <CopyButton text={statusUrl} label="Salin link" />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <a href={statusUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-medium text-brand hover:underline">
              <ExternalLink className="h-3.5 w-3.5" />
              Buka halaman status klien
            </a>
            <Link href={invoiceUrl} className="inline-flex items-center gap-1.5 text-xs font-medium text-brand hover:underline">
              <ReceiptText className="h-3.5 w-3.5" />
              Buka invoice atau cetak
            </Link>
          </div>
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
  const [preview, setPreview] = useState<string | null>(null);
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line/80 bg-white px-3.5 py-3">
      <div className="flex min-w-0 items-center gap-3">
        {payment.proofUrl ? (
          <button
            type="button"
            onClick={() => setPreview(payment.proofUrl)}
            aria-label="Lihat bukti pembayaran"
            className="block h-11 w-11 shrink-0 cursor-zoom-in overflow-hidden rounded-xl border border-line bg-paper"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={payment.proofUrl} alt="Bukti pembayaran" className="h-full w-full object-cover" />
          </button>
        ) : (
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-paper text-muted">
            <Copy className="h-4 w-4" />
          </span>
        )}
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink">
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
            <p className="mt-0.5 text-xs text-danger">Ditolak: {payment.rejectionReason}</p>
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
      <ImagePreview
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        src={preview}
        alt="Bukti pembayaran"
        label="Bukti pembayaran"
      />
    </li>
  );
}
