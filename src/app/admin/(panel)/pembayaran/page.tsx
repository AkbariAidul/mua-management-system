"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ReceiptText, Search, WalletCards } from "lucide-react";
import { useAdmin } from "@/components/admin/AdminShell";
import { PaymentRecordBadge, BookingStatusBadge } from "@/components/admin/StatusBadges";
import { PaymentReviewModal } from "@/components/admin/PaymentModals";
import { CsvButton, StatCard, TableShell, monthRange } from "@/components/admin/AdminKit";
import { Button, Card, EmptyState, ImagePreview, Input, PageHeader, Select } from "@/components/ui";
import { currentPeriod } from "@/lib/accounting";
import { PAYMENT_METHOD_LABEL } from "@/lib/booking";
import { paymentsCsvRows } from "@/lib/operations";
import { formatDateTimeID, todayDateKey } from "@/lib/time";
import { formatIDR, normalizePhone } from "@/lib/utils";
import type { PaymentRecordStatus } from "@/lib/types";

export default function AdminPaymentsPage() {
  const { snapshot } = useAdmin();
  const [statusFilter, setStatusFilter] = useState<PaymentRecordStatus | "all">("all");
  const [query, setQuery] = useState("");
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [previewProof, setPreviewProof] = useState<string | null>(null);

  const bookingMap = useMemo(() => new Map((snapshot?.bookings ?? []).map((b) => [b.id, b])), [snapshot]);

  const rows = useMemo(() => {
    if (!snapshot) return [];
    const needle = query.trim().toLowerCase();
    const digits = needle.replace(/\D/g, "");
    const phoneNeedle = digits.length >= 2 ? normalizePhone(needle) : "";
    return [...snapshot.payments]
      .filter((p) => (statusFilter === "all" ? true : p.status === statusFilter))
      .filter((p) => {
        if (!needle) return true;
        const booking = bookingMap.get(p.bookingId);
        return (
          (booking?.code.toLowerCase().includes(needle) ?? false) ||
          (booking?.customerName.toLowerCase().includes(needle) ?? false) ||
          (phoneNeedle.length > 0 && (booking ? normalizePhone(booking.customerPhone).includes(phoneNeedle) : false)) ||
          (booking?.serviceName.toLowerCase().includes(needle) ?? false) ||
          p.proofNote.toLowerCase().includes(needle) ||
          formatIDR(p.amount).toLowerCase().includes(needle) ||
          (digits.length > 0 && String(p.amount).includes(digits))
        );
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [snapshot, statusFilter, query, bookingMap]);

  const summary = useMemo(() => {
    const payments = snapshot?.payments ?? [];
    const range = monthRange(currentPeriod());
    let verifiedThisMonth = 0;
    let pendingCount = 0;
    let pendingAmount = 0;
    for (const p of payments) {
      if (p.status === "pending") {
        pendingCount += 1;
        pendingAmount += p.amount;
      }
      if (p.status === "verified" && p.verifiedAt) {
        const key = formatDateIDKey(p.verifiedAt);
        if (key >= range.from && key <= range.to) verifiedThisMonth += p.amount;
      }
    }
    return { verifiedThisMonth, pendingCount, pendingAmount };
  }, [snapshot]);

  if (!snapshot) return null;

  const counts = {
    all: snapshot.payments.length,
    pending: snapshot.payments.filter((p) => p.status === "pending").length,
    verified: snapshot.payments.filter((p) => p.status === "verified").length,
    rejected: snapshot.payments.filter((p) => p.status === "rejected").length,
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pembayaran"
        description="Antrean bukti bayar dari klien dan riwayat pembayaran terverifikasi. Verifikasi membuat jurnal kas masuk otomatis."
        actions={
          <>
            <CsvButton
              filename={`pembayaran-${todayDateKey()}.csv`}
              rows={() => paymentsCsvRows(rows, snapshot.bookings)}
              disabled={rows.length === 0}
            />
            <Link href="/admin/booking">
              <Button size="sm" variant="outline" className="bg-white">
                <ReceiptText className="h-4 w-4" />
                Kelola dari booking
              </Button>
            </Link>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Menunggu verifikasi" value={summary.pendingCount} hint="Pembayaran berstatus pending" icon={WalletCards} tone="sun" />
        <StatCard label="Nominal menunggu" value={formatIDR(summary.pendingAmount)} hint="Belum diakui sebagai kas masuk" icon={ReceiptText} tone="sky" />
        <StatCard label="Terverifikasi bulan ini" value={formatIDR(summary.verifiedThisMonth)} hint={`Berdasarkan tanggal verifikasi (${currentPeriod()})`} icon={WalletCards} tone="mint" />
      </div>

      <Card className="p-3.5 sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari kode booking, nama, nomor WA, nominal, atau catatan…"
              className="pl-9"
              aria-label="Cari pembayaran"
            />
          </div>
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as PaymentRecordStatus | "all")}
            className="sm:w-52"
            aria-label="Filter status pembayaran"
          >
            <option value="all">Semua status ({counts.all})</option>
            <option value="pending">Menunggu verifikasi ({counts.pending})</option>
            <option value="verified">Terverifikasi ({counts.verified})</option>
            <option value="rejected">Ditolak ({counts.rejected})</option>
          </Select>
        </div>
      </Card>

      {rows.length === 0 ? (
        <EmptyState
          title="Belum ada pembayaran"
          description="Pembayaran muncul setelah klien booking dan mengunggah bukti, atau setelah kamu mencatat pembayaran manual."
          icon={<WalletCards className="h-5 w-5" />}
        />
      ) : (
        <TableShell minWidth="min-w-[64rem]">
          <thead>
            <tr>
              <th>Klien &amp; booking</th>
              <th>Nominal</th>
              <th>Bukti</th>
              <th>Status</th>
              <th>Waktu</th>
              <th className="text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((payment) => {
              const booking = bookingMap.get(payment.bookingId);
              return (
                <tr key={payment.id}>
                  <td>
                    {booking ? (
                      <>
                        <p className="text-sm font-semibold text-ink">{booking.customerName}</p>
                        <Link
                          href={`/admin/booking?q=${encodeURIComponent(booking.code)}`}
                          className="mt-0.5 inline-block text-xs font-medium text-brand hover:underline tabular-nums"
                        >
                          {booking.code}
                        </Link>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <BookingStatusBadge status={booking.status} />
                          <span className="text-xs text-muted">{booking.serviceName}</span>
                        </div>
                      </>
                    ) : (
                      <p className="text-xs text-muted">Booking tidak ditemukan.</p>
                    )}
                  </td>
                  <td>
                    <p className="text-sm font-semibold text-ink tabular-nums">{formatIDR(payment.amount)}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      {payment.kind === "dp" ? "DP" : payment.kind === "settlement" ? "Pelunasan" : "Lunas"} ·{" "}
                      {PAYMENT_METHOD_LABEL[payment.method]}
                    </p>
                    {payment.proofNote ? (
                      <p className="mt-1 max-w-[15rem] text-xs text-ink-2">Catatan: {payment.proofNote}</p>
                    ) : null}
                  </td>
                  <td>
                    {payment.proofUrl ? (
                      <button
                        type="button"
                        onClick={() => setPreviewProof(payment.proofUrl)}
                        aria-label="Lihat bukti pembayaran"
                        className="block h-12 w-12 cursor-zoom-in overflow-hidden rounded-xl border border-line bg-paper"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={payment.proofUrl} alt="Bukti pembayaran" className="h-full w-full object-cover" />
                      </button>
                    ) : (
                      <span className="grid h-12 w-12 place-items-center rounded-xl border border-dashed border-line bg-paper text-muted">
                        <ReceiptText className="h-4 w-4" />
                      </span>
                    )}
                  </td>
                  <td>
                    <PaymentRecordBadge status={payment.status} />
                    {payment.status === "rejected" && payment.rejectionReason ? (
                      <p className="mt-1 max-w-[12rem] text-xs text-danger">Alasan: {payment.rejectionReason}</p>
                    ) : null}
                  </td>
                  <td>
                    <p className="text-xs whitespace-nowrap text-ink-2">Dibuat {formatDateTimeID(payment.createdAt)}</p>
                    {payment.verifiedAt ? (
                      <p className="mt-0.5 text-xs whitespace-nowrap text-muted">
                        Diverifikasi {formatDateTimeID(payment.verifiedAt)}
                      </p>
                    ) : null}
                  </td>
                  <td className="text-right">
                    {payment.status === "pending" ? (
                      <Button size="sm" variant="primary" onClick={() => setReviewId(payment.id)}>
                        Cek bukti
                      </Button>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </TableShell>
      )}

      <PaymentReviewModal paymentId={reviewId} onClose={() => setReviewId(null)} />
      <ImagePreview
        open={Boolean(previewProof)}
        onClose={() => setPreviewProof(null)}
        src={previewProof}
        alt="Bukti pembayaran"
        label="Bukti pembayaran"
      />
    </div>
  );
}

function formatDateIDKey(iso: string): string {
  // Local WITA date key; uses Intl formatting via Date parts.
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Makassar",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
