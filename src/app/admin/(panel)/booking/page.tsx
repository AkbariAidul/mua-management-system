"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CalendarClock,
  CalendarSync,
  Check as CheckIcon,
  ClipboardList,
  Copy,
  ExternalLink,
  FileText,
  Pencil,
  Plus,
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
import { CsvButton, HintBanner, TableShell } from "@/components/admin/AdminKit";
import { Badge, Button, Card, CopyButton, EmptyState, Field, ImagePreview, Input, LoadingBlock, Modal, NumberInput, PageHeader, Select, Textarea, useAction, useToast } from "@/components/ui";
import { backend } from "@/lib/data";
import { BOOKING_LOCATION_LABEL, PAYMENT_METHOD_LABEL, formatBookingLocationText } from "@/lib/booking";
import { bookingWaConfirmMessage, bookingsCsvRows, followUpWaMessage } from "@/lib/operations";
import {
  formatDateID,
  formatDateRangeLong,
  formatDateTimeID,
  formatTimeRange,
  localDateTimeToIso,
  toDateKey,
  toTimeKey,
  todayDateKey,
} from "@/lib/time";
import { formatIDR, isValidPhone, normalizePhone, waLink } from "@/lib/utils";
import type { Booking, BookingLocationType, BookingStatus, Payment, PaymentOption } from "@/lib/types";

export default function AdminBookingPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Memuat booking…" />}>
      <BookingListPage />
    </Suspense>
  );
}

type StatusFilter = "all" | "needs_action" | "confirmed" | "completed" | "inactive";
type DateFilter = "all" | "upcoming" | "today" | "past";

const REQUEST_TYPE_LABEL = {
  reschedule: "Reschedule jadwal",
  cancel: "Pembatalan booking",
} as const;

const REQUEST_STATUS_LABEL = {
  pending: "Menunggu",
  approved: "Disetujui",
  rejected: "Ditolak",
} as const;

const REQUEST_STATUS_TONE = {
  pending: "sun",
  approved: "mint",
  rejected: "rose",
} as const;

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
  const { snapshot, reload } = useAdmin();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [reviewPaymentId, setReviewPaymentId] = useState<string | null>(null);
  const [recordBookingId, setRecordBookingId] = useState<string | null>(null);
  const [completeBookingId, setCompleteBookingId] = useState<string | null>(null);
  const [cancelBookingId, setCancelBookingId] = useState<string | null>(null);
  const [bookingForm, setBookingForm] = useState<Booking | "new" | null>(null);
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
        description="Semua booking dari halaman publik dan booking manual. Verifikasi pembayaran, catat pelunasan, selesaikan layanan, dan sinkron kalender."
        actions={
          <>
            <CsvButton
              filename={`booking-${today}.csv`}
              rows={() => bookingsCsvRows(filtered)}
              disabled={filtered.length === 0}
            />
            <Button variant="primary" size="sm" onClick={() => setBookingForm("new")}>
              <Plus className="h-4 w-4" />
              Booking manual
            </Button>
          </>
        }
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
              const pendingRequests = snapshot.bookingRequests.filter(
                (r) => r.bookingId === booking.id && r.status === "pending",
              ).length;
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
                      {pendingRequests > 0 ? (
                        <span className="rounded-full bg-danger-soft px-2 py-0.5 text-xs font-medium text-danger">
                          {pendingRequests} pengajuan klien
                        </span>
                      ) : null}
                      {booking.isManual ? (
                        <span className="rounded-full bg-paper px-2 py-0.5 text-xs font-medium text-muted">Manual</span>
                      ) : null}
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
        onEdit={(booking) => {
          setDetailId(null);
          setBookingForm(booking);
        }}
      />
      <PaymentReviewModal paymentId={reviewPaymentId} onClose={() => setReviewPaymentId(null)} />
      <RecordPaymentModal bookingId={recordBookingId} onClose={() => setRecordBookingId(null)} />
      <CompleteBookingModal bookingId={completeBookingId} onClose={() => setCompleteBookingId(null)} />
      <CancelBookingModal bookingId={cancelBookingId} onClose={() => setCancelBookingId(null)} />
      {bookingForm ? (
        <BookingFormModal
          key={bookingForm === "new" ? "new" : bookingForm.id}
          booking={bookingForm === "new" ? null : bookingForm}
          onClose={() => setBookingForm(null)}
          onSaved={async () => {
            setBookingForm(null);
            await reload();
          }}
        />
      ) : null}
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
  onEdit,
}: {
  bookingId: string | null;
  onClose: () => void;
  onReviewPayment: (paymentId: string) => void;
  onRecordPayment: (bookingId: string) => void;
  onComplete: (bookingId: string) => void;
  onCancel: (bookingId: string) => void;
  onEdit: (booking: Booking) => void;
}) {
  const { snapshot, reload } = useAdmin();
  const { show } = useToast();
  const [syncing, setSyncing] = useState(false);
  const [requestBusy, setRequestBusy] = useState<string | null>(null);
  const [briefingPreview, setBriefingPreview] = useState<string | null>(null);
  const booking = snapshot?.bookings.find((b) => b.id === bookingId) ?? null;
  const payments = useMemo(
    () =>
      (snapshot?.payments ?? [])
        .filter((p) => p.bookingId === bookingId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [snapshot, bookingId],
  );
  const requests = useMemo(
    () =>
      (snapshot?.bookingRequests ?? [])
        .filter((r) => r.bookingId === bookingId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [snapshot, bookingId],
  );
  const briefing = useMemo(
    () => (snapshot?.briefings ?? []).find((item) => item.bookingId === bookingId) ?? null,
    [snapshot, bookingId],
  );

  useEffect(() => {
    if (!bookingId) setSyncing(false);
  }, [bookingId]);

  if (!snapshot || !booking) return null;

  const settings = snapshot.settings;
  const remaining = Math.max(0, booking.totalAmount - booking.amountPaid);
  const baseTotal = Math.max(
    0,
    booking.totalAmount - booking.transportFee - booking.addonFee + booking.manualDiscount + booking.discountAmount,
  );
  const origin = window.location.origin;
  const statusUrl = `${origin}/booking/status/?token=${booking.lookupToken}`;
  const invoiceUrl = `/admin/invoice?booking=${encodeURIComponent(booking.id)}`;
  const canSync = booking.status === "confirmed" || booking.status === "completed";
  const canUpdate = booking.status !== "completed" && booking.status !== "cancelled";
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

  const resolveRequest = async (id: string, action: "approve" | "reject") => {
    setRequestBusy(`${id}-${action}`);
    try {
      await backend.resolveBookingRequest(id, action);
      await reload();
      show(action === "approve" ? "Pengajuan klien disetujui." : "Pengajuan klien ditolak.", "success");
    } catch (err) {
      show(err instanceof Error ? err.message : "Gagal memproses pengajuan.", "error");
    } finally {
      setRequestBusy(null);
    }
  };

  const briefingFields: Array<[string, string]> = briefing
    ? (
        [
          ["Tema", briefing.theme],
          ["Kondisi kulit", briefing.skinCondition],
          ["Alergi", briefing.allergies],
          ["Outfit", briefing.outfit],
          ["Look yang diinginkan", briefing.preferredLook],
          ["Catatan tambahan", briefing.notes],
        ] as Array<[string, string]>
      ).filter(([, value]) => value.trim().length > 0)
    : [];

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
          {canUpdate ? (
            <Button variant="outline" onClick={() => onEdit(booking)}>
              <Pencil className="h-4 w-4" />
              Edit booking
            </Button>
          ) : null}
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
          {booking.isManual ? <Badge tone="neutral">Booking manual</Badge> : null}
          {booking.peopleCount && booking.peopleCount > 1 ? (
            <Badge tone="neutral">{booking.peopleCount} orang</Badge>
          ) : null}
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
                <dt className="text-muted">
                  Total layanan{booking.peopleCount && booking.peopleCount > 1 ? ` (${booking.peopleCount} orang)` : ""}
                </dt>
                <dd className="font-medium text-ink">{formatIDR(baseTotal)}</dd>
              </div>
              {booking.transportFee > 0 ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Biaya transport</dt>
                  <dd className="font-medium text-ink">{formatIDR(booking.transportFee)}</dd>
                </div>
              ) : null}
              {booking.addonFee > 0 ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">
                    Biaya tambahan{booking.addonNote ? ` (${booking.addonNote})` : ""}
                  </dt>
                  <dd className="font-medium text-ink">{formatIDR(booking.addonFee)}</dd>
                </div>
              ) : null}
              {booking.manualDiscount > 0 ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Diskon manual</dt>
                  <dd className="font-medium text-moss">{formatIDR(booking.manualDiscount)}</dd>
                </div>
              ) : null}
              {booking.discountAmount > 0 ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">
                    Diskon voucher{booking.voucherCode ? ` ${booking.voucherCode}` : ""}
                  </dt>
                  <dd className="font-medium text-moss">{formatIDR(booking.discountAmount)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between gap-3 border-t border-dashed border-line pt-1.5">
                <dt className="font-medium text-ink">Total tagihan</dt>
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
              {booking.serviceMode === "hourly" ? `${booking.hours ?? 1} jam` : "paket sesi"} ·{" "}
              {booking.peopleCount ?? 1} orang
            </p>
            <p className="mt-1 break-words text-xs text-ink-2">
              <span className="text-muted">Lokasi:</span> {BOOKING_LOCATION_LABEL[booking.locationType]} ·{" "}
              {formatBookingLocationText(booking, settings)}
            </p>
            {booking.locationType === "onsite" && booking.eventAddress ? (
              <p className="mt-1 break-words text-xs text-ink-2">
                <span className="text-muted">Alamat acara:</span> {booking.eventAddress}
              </p>
            ) : null}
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
            <ClipboardList className="h-4 w-4 text-brand" />
            Pengajuan klien ({requests.length})
          </p>
          {requests.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line bg-paper px-4 py-5 text-center text-xs text-muted">
              Belum ada pengajuan reschedule atau pembatalan dari klien.
            </p>
          ) : (
            <ul className="space-y-2">
              {requests.map((request) => (
                <li key={request.id} className="rounded-xl border border-line/80 bg-white px-3.5 py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium text-ink">{REQUEST_TYPE_LABEL[request.type]}</p>
                        <Badge tone={REQUEST_STATUS_TONE[request.status]}>
                          {REQUEST_STATUS_LABEL[request.status]}
                        </Badge>
                      </div>
                      {request.type === "reschedule" && request.requestedStartAt ? (
                        <p className="mt-1 text-xs font-medium text-ink-2">
                          Usulan jadwal: {formatDateTimeID(request.requestedStartAt)} WITA
                        </p>
                      ) : null}
                      {request.reason ? (
                        <p className="mt-1 text-xs leading-relaxed text-muted">Alasan: {request.reason}</p>
                      ) : null}
                      {request.adminNote ? (
                        <p className="mt-1 text-xs leading-relaxed text-muted">Catatan admin: {request.adminNote}</p>
                      ) : null}
                      <p className="mt-1 text-xs text-muted">Diajukan {formatDateTimeID(request.createdAt)}</p>
                    </div>
                    {request.status === "pending" ? (
                      <div className="flex gap-1.5">
                        <Button
                          size="sm"
                          variant="primary"
                          loading={requestBusy === `${request.id}-approve`}
                          disabled={requestBusy !== null}
                          onClick={() => resolveRequest(request.id, "approve")}
                        >
                          Setujui
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          loading={requestBusy === `${request.id}-reject`}
                          disabled={requestBusy !== null}
                          onClick={() => resolveRequest(request.id, "reject")}
                        >
                          Tolak
                        </Button>
                      </div>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-line bg-white shadow-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="label mb-0 flex items-center gap-1.5">
              <FileText className="h-4 w-4 text-brand" />
              Briefing klien
            </p>
            {briefing?.updatedAt ? (
              <span className="text-xs text-muted">Diperbarui {formatDateTimeID(briefing.updatedAt)}</span>
            ) : null}
          </div>
          {!briefing || (briefingFields.length === 0 && briefing.referenceUrls.length === 0) ? (
            <p className="mt-2 text-xs text-muted">
              Klien belum mengisi briefing. Klien dapat mengisi lewat link status booking.
            </p>
          ) : (
            <div className="mt-3 space-y-2 text-sm">
              {briefingFields.map(([label, value]) => (
                <div key={label} className="grid gap-0.5 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-2">
                  <span className="text-xs text-muted">{label}</span>
                  <span className="whitespace-pre-line break-words text-ink-2">{value}</span>
                </div>
              ))}
              {briefing.referenceUrls.length > 0 ? (
                <div>
                  <p className="text-xs text-muted">Referensi ({briefing.referenceUrls.length})</p>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {briefing.referenceUrls.map((url, index) => (
                      <button
                        key={`${url}-${index}`}
                        type="button"
                        onClick={() => setBriefingPreview(url)}
                        aria-label={`Lihat referensi ${index + 1}`}
                        className="h-20 w-20 cursor-zoom-in overflow-hidden rounded-xl border border-line bg-paper"
                      >
                        <img src={url} alt={`Referensi briefing ${index + 1}`} className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          )}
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

        <ImagePreview
          open={Boolean(briefingPreview)}
          onClose={() => setBriefingPreview(null)}
          src={briefingPreview}
          alt="Referensi briefing"
          label="Referensi briefing"
        />
      </div>
    </Modal>
  );
}

function BookingFormModal({
  booking,
  onClose,
  onSaved,
}: {
  booking: Booking | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { snapshot } = useAdmin();
  const { run, busy, show } = useAction();

  const services = useMemo(() => {
    const list = snapshot?.services ?? [];
    return list
      .filter((service) => service.isActive || service.id === booking?.serviceId)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [snapshot, booking?.serviceId]);

  const initialService = services.find((service) => service.id === (booking?.serviceId ?? services[0]?.id)) ?? null;
  const [serviceId, setServiceId] = useState(initialService?.id ?? "");
  const [date, setDate] = useState(booking ? toDateKey(booking.startAt) : todayDateKey());
  const [time, setTime] = useState(booking ? toTimeKey(booking.startAt) : "09:00");
  const [hours, setHours] = useState(String(booking?.hours ?? initialService?.minHours ?? 1));
  const [customerName, setCustomerName] = useState(booking?.customerName ?? "");
  const [customerPhone, setCustomerPhone] = useState(booking?.customerPhone ?? "");
  const [peopleCount, setPeopleCount] = useState(String(booking?.peopleCount ?? 1));
  const [locationType, setLocationType] = useState<BookingLocationType>(booking?.locationType ?? "studio");
  const [eventAddress, setEventAddress] = useState(booking?.eventAddress ?? "");
  const [eventMapsUrl, setEventMapsUrl] = useState(booking?.eventMapsUrl ?? "");
  const [paymentOption, setPaymentOption] = useState<PaymentOption>(booking?.paymentOption ?? "dp");
  const [transportFee, setTransportFee] = useState(String(booking?.transportFee ?? 0));
  const [addonFee, setAddonFee] = useState(String(booking?.addonFee ?? 0));
  const [addonNote, setAddonNote] = useState(booking?.addonNote ?? "");
  const [manualDiscount, setManualDiscount] = useState(String(booking?.manualDiscount ?? 0));
  const [voucherCode, setVoucherCode] = useState(booking?.voucherCode ?? "");
  const [notes, setNotes] = useState(booking?.notes ?? "");

  if (!snapshot) return null;

  const selectedService = snapshot.services.find((service) => service.id === serviceId) ?? null;
  const isHourly = selectedService?.mode === "hourly";

  const toInt = (value: string) => {
    const parsed = Number.parseInt(value || "0", 10);
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const changeService = (nextId: string) => {
    setServiceId(nextId);
    const next = snapshot.services.find((service) => service.id === nextId);
    if (next?.mode === "hourly") setHours(String(next.minHours || 1));
  };

  const submit = async () => {
    if (!selectedService) {
      show("Pilih layanan terlebih dahulu.", "error");
      return;
    }
    if (customerName.trim().length < 2) {
      show("Nama klien minimal 2 karakter.", "error");
      return;
    }
    if (!isValidPhone(customerPhone)) {
      show("Nomor WhatsApp tidak valid. Contoh: 081234567890.", "error");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) {
      show("Tanggal dan waktu wajib diisi.", "error");
      return;
    }
    if (locationType === "onsite" && eventAddress.trim().length < 3) {
      show("Alamat acara wajib diisi untuk layanan onsite.", "error");
      return;
    }
    const parsedPeople = toInt(peopleCount);
    if (parsedPeople < 1 || parsedPeople > 100) {
      show("Jumlah orang harus 1 sampai 100.", "error");
      return;
    }
    const parsedHours = isHourly ? Number.parseInt(hours, 10) : null;
    if (isHourly && (!Number.isFinite(parsedHours) || (parsedHours ?? 0) < 1)) {
      show("Durasi jam harus bilangan bulat minimal 1.", "error");
      return;
    }
    const startAt = localDateTimeToIso(date, time);
    const payload = {
      serviceId,
      startAt,
      hours: isHourly ? parsedHours : null,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      notes: notes.trim(),
      locationType,
      eventAddress: locationType === "onsite" ? eventAddress.trim() : "",
      eventMapsUrl: locationType === "onsite" ? eventMapsUrl.trim() : "",
      peopleCount: parsedPeople,
      paymentOption,
      transportFee: toInt(transportFee),
      addonFee: toInt(addonFee),
      addonNote: addonNote.trim(),
      manualDiscount: toInt(manualDiscount),
      voucherCode: voucherCode.trim().toUpperCase() || undefined,
    };
    await run(
      "saveBooking",
      async () => {
        if (booking) await backend.updateBooking({ ...payload, bookingId: booking.id });
        else await backend.createManualBooking(payload);
        await onSaved();
      },
      booking ? "Booking diperbarui." : "Booking manual ditambahkan.",
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={booking ? "Edit booking" : "Booking manual"}
      description="Waktu dalam WITA. Total tagihan dihitung otomatis dari layanan, jumlah orang, biaya tambahan, dan diskon."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button variant="primary" loading={busy === "saveBooking"} onClick={submit}>
            <CheckIcon className="h-4 w-4" />
            {booking ? "Simpan perubahan" : "Buat booking"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Layanan">
            <Select value={serviceId} onChange={(e) => changeService(e.target.value)}>
              {services.map((service) => (
                <option key={service.id} value={service.id}>
                  {service.name}
                  {service.isActive ? "" : " (nonaktif)"}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Jumlah orang">
            <NumberInput value={peopleCount} onChange={(e) => setPeopleCount(e.target.value)} min={1} max={100} />
          </Field>
        </div>

        <div className={`grid gap-4 ${isHourly ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          <Field label="Tanggal">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Mulai (WITA)">
            <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
          {isHourly ? (
            <Field label="Durasi (jam)" hint={selectedService ? `Minimal ${selectedService.minHours || 1} jam` : undefined}>
              <NumberInput value={hours} onChange={(e) => setHours(e.target.value)} min={1} max={24} />
            </Field>
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama klien">
            <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} maxLength={100} placeholder="Nama lengkap" />
          </Field>
          <Field label="Nomor WhatsApp">
            <Input
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              inputMode="tel"
              placeholder="081234567890"
              maxLength={20}
            />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Lokasi layanan">
            <Select
              value={locationType}
              onChange={(e) => setLocationType(e.target.value as BookingLocationType)}
            >
              <option value="studio">Studio</option>
              <option value="onsite">Onsite</option>
            </Select>
          </Field>
          <Field label="Skema pembayaran">
            <Select value={paymentOption} onChange={(e) => setPaymentOption(e.target.value as PaymentOption)}>
              <option value="dp">DP</option>
              <option value="full">Bayar lunas</option>
            </Select>
          </Field>
        </div>

        {locationType === "onsite" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Alamat acara">
              <Textarea
                value={eventAddress}
                onChange={(e) => setEventAddress(e.target.value)}
                rows={2}
                maxLength={300}
                placeholder="Nama gedung, jalan, kota"
              />
            </Field>
            <Field label="Link Google Maps (opsional)">
              <Input
                type="url"
                value={eventMapsUrl}
                onChange={(e) => setEventMapsUrl(e.target.value)}
                placeholder="https://maps.app.goo.gl/..."
              />
            </Field>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Biaya transport (rupiah)">
            <NumberInput value={transportFee} onChange={(e) => setTransportFee(e.target.value)} min={0} max={1000000000} />
          </Field>
          <Field label="Biaya tambahan (rupiah)">
            <NumberInput value={addonFee} onChange={(e) => setAddonFee(e.target.value)} min={0} max={1000000000} />
          </Field>
          <Field label="Keterangan biaya tambahan">
            <Input
              value={addonNote}
              onChange={(e) => setAddonNote(e.target.value)}
              maxLength={150}
              placeholder="Contoh: rias pengantin, retouch"
            />
          </Field>
          <Field label="Diskon manual (rupiah)">
            <NumberInput value={manualDiscount} onChange={(e) => setManualDiscount(e.target.value)} min={0} max={1000000000} />
          </Field>
          <Field label="Kode voucher (opsional)">
            <Input
              value={voucherCode}
              onChange={(e) => setVoucherCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 30))}
              maxLength={30}
              placeholder="RIAS10"
            />
          </Field>
        </div>

        <Field label="Catatan (opsional)">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={500} />
        </Field>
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
