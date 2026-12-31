import {
  BOOKING_LOCATION_LABEL,
  BOOKING_STATUS_LABEL,
  PAYMENT_METHOD_LABEL,
  formatBookingLocationText,
} from "@/lib/booking";
import { bookingRemaining } from "@/lib/operations";
import { formatDateRangeLong, formatDateTimeID } from "@/lib/time";
import { formatIDR } from "@/lib/utils";
import type { Booking, Payment, PaymentKind, PaymentRecordStatus, SiteSettings } from "@/lib/types";

const PAYMENT_KIND_LABEL: Record<PaymentKind, string> = {
  full: "Lunas",
  dp: "DP",
  settlement: "Pelunasan",
};

const PAYMENT_RECORD_LABEL: Record<PaymentRecordStatus, string> = {
  pending: "Menunggu verifikasi",
  verified: "Terverifikasi",
  rejected: "Ditolak",
};

const STATUS_CLASS: Record<Booking["status"], string> = {
  pending_payment: "bg-ochre-soft text-ochre",
  awaiting_verification: "bg-brand-soft text-brand-deep",
  confirmed: "bg-moss-soft text-moss",
  completed: "bg-ink text-white",
  cancelled: "bg-paper text-muted",
  expired: "bg-paper text-muted",
  rejected: "bg-danger-soft text-danger",
};

const STATUS_NOTE: Partial<Record<Booking["status"], string>> = {
  cancelled: "Booking ini dibatalkan. Hubungi studio via WhatsApp bila ingin menjadwalkan ulang.",
  expired: "Booking ini kedaluwarsa karena batas pembayaran sudah lewat. Hubungi studio via WhatsApp untuk jadwal baru.",
  rejected: "Booking ini ditolak. Hubungi studio via WhatsApp untuk informasi lanjutan.",
};

export function InvoiceDocument({
  booking,
  payments,
  settings,
}: {
  booking: Booking;
  payments: Payment[];
  settings: SiteSettings;
}) {
  const brand = settings.brandName || "RiasFlow";
  const remaining = bookingRemaining(booking);
  const locationText = formatBookingLocationText(booking, settings);
  const statusNote = STATUS_NOTE[booking.status];
  const isPaid =
    remaining <= 0 && booking.status !== "cancelled" && booking.status !== "expired" && booking.status !== "rejected";
  const activeBanks = settings.bankAccounts.filter((bank) => bank.isActive);
  const contactLine = [settings.whatsapp, settings.email].filter(Boolean).join(" · ");
  const addressLine = [settings.address, settings.city].filter(Boolean).join(", ");
  const sortedPayments = [...payments].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const durationLabel =
    booking.serviceMode === "hourly" ? `${booking.hours ?? 1} jam` : "Paket sesi";
  const peopleCount = booking.peopleCount && booking.peopleCount > 0 ? booking.peopleCount : null;
  const unitAmount =
    peopleCount && booking.totalAmount % peopleCount === 0 ? booking.totalAmount / peopleCount : null;

  return (
    <article className="mx-auto w-full max-w-3xl overflow-hidden rounded-2xl border border-line bg-white text-ink shadow-card print:max-w-none print:rounded-none print:border-0 print:shadow-none">
      <div className="h-2 bg-brand print:h-0" aria-hidden="true" />
      <div className="space-y-6 p-5 sm:p-8 print:p-0">
        <header className="flex flex-wrap items-start justify-between gap-5 rounded-2xl border border-brand-soft-deep bg-brand-soft/40 p-4 sm:p-5 print:rounded-none print:border-0 print:bg-white print:p-0">
          <div className="flex min-w-0 items-start gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/logo.webp"
              alt={`Logo ${brand}`}
              width={480}
              height={330}
              className="h-12 w-auto shrink-0 object-contain sm:h-14 print:h-10"
            />
            <div className="min-w-0">
              <p className="font-display text-2xl leading-tight text-ink">{brand}</p>
              {settings.tagline ? <p className="mt-1 text-xs leading-relaxed text-muted">{settings.tagline}</p> : null}
              {addressLine ? <p className="mt-2 text-xs leading-relaxed text-muted">{addressLine}</p> : null}
              {contactLine ? <p className="mt-0.5 text-xs leading-relaxed text-muted">{contactLine}</p> : null}
            </div>
          </div>
          <div className="rounded-xl border border-brand-soft-deep bg-white px-4 py-3 text-left sm:text-right print:border-0 print:bg-white print:p-0">
            <p className="text-xs font-semibold tracking-wide text-brand uppercase">{isPaid ? "Kwitansi" : "Invoice"}</p>
            <p className="mt-1 font-display text-xl leading-tight text-ink tabular-nums">{booking.code}</p>
            <span
              className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_CLASS[booking.status]}`}
            >
              {BOOKING_STATUS_LABEL[booking.status]}
            </span>
          </div>
        </header>

        <div className="grid gap-3 sm:grid-cols-2">
          <section className="rounded-xl border border-line bg-paper p-4 print:bg-white">
            <p className="text-xs font-medium text-muted">Ditagihkan kepada</p>
            <p className="mt-1 text-sm font-semibold text-ink">{booking.customerName}</p>
            <p className="mt-0.5 text-sm text-ink-2">{booking.customerPhone}</p>
          </section>
          <section className="rounded-xl border border-line bg-paper p-4 print:bg-white">
            <p className="text-xs font-medium text-muted">Jadwal layanan</p>
            <p className="mt-1 text-sm font-semibold text-ink">{booking.serviceName}</p>
            <p className="mt-0.5 text-sm text-ink-2">{formatDateRangeLong(booking.startAt, booking.endAt)}</p>
            <p className="mt-0.5 text-xs text-muted">{durationLabel}</p>
          </section>
        </div>

        <section className="rounded-xl border border-line p-4">
          <p className="text-xs font-medium text-muted">Detail operasional</p>
          <dl className="mt-2 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted">Lokasi</dt>
              <dd className="font-medium text-ink">
                {BOOKING_LOCATION_LABEL[booking.locationType]} · {locationText}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Jumlah orang</dt>
              <dd className="font-medium text-ink">
                {peopleCount ? `${peopleCount} orang` : "Tidak dicatat"}
              </dd>
            </div>
            {booking.locationType === "onsite" && booking.eventMapsUrl ? (
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted">Link Google Maps</dt>
                <dd className="break-all font-medium text-brand-deep">{booking.eventMapsUrl}</dd>
              </div>
            ) : null}
            {booking.notes ? (
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted">Catatan klien</dt>
                <dd className="leading-relaxed text-ink-2">{booking.notes}</dd>
              </div>
            ) : null}
          </dl>
        </section>

        <section>
          <p className="text-xs font-medium text-muted">Ringkasan tagihan</p>
          <dl className="mt-2 divide-y divide-dashed divide-line rounded-xl border border-line bg-paper px-4 text-sm print:bg-white">
            {peopleCount ? (
              <>
                <div className="flex justify-between gap-3 py-2.5">
                  <dt className="text-muted">Jumlah orang</dt>
                  <dd className="font-medium text-ink">{peopleCount} orang</dd>
                </div>
                {unitAmount !== null ? (
                  <div className="flex justify-between gap-3 py-2.5">
                    <dt className="text-muted">Harga layanan per orang</dt>
                    <dd className="font-medium text-ink tabular-nums">{formatIDR(unitAmount)}</dd>
                  </div>
                ) : null}
              </>
            ) : null}
            <div className="flex justify-between gap-3 py-2.5">
              <dt className="text-muted">Total layanan</dt>
              <dd className="font-medium text-ink tabular-nums">{formatIDR(booking.totalAmount)}</dd>
            </div>
            <div className="flex justify-between gap-3 py-2.5">
              <dt className="text-muted">Opsi pembayaran</dt>
              <dd className="font-medium text-ink">
                {booking.paymentOption === "dp" ? `DP ${booking.dpPercent}%` : "Bayar lunas"}
              </dd>
            </div>
            <div className="flex justify-between gap-3 py-2.5">
              <dt className="text-muted">Tagihan awal</dt>
              <dd className="font-medium text-ink tabular-nums">{formatIDR(booking.amountDue)}</dd>
            </div>
            <div className="flex justify-between gap-3 py-2.5">
              <dt className="text-muted">Sudah dibayar</dt>
              <dd className="font-medium text-moss tabular-nums">{formatIDR(booking.amountPaid)}</dd>
            </div>
            <div className="flex justify-between gap-3 py-2.5">
              <dt className="font-semibold text-ink">Sisa tagihan</dt>
              <dd className={`font-semibold tabular-nums ${remaining > 0 ? "text-ochre" : "text-moss"}`}>
                {formatIDR(remaining)}
              </dd>
            </div>
          </dl>
        </section>

        <section>
          <p className="text-xs font-medium text-muted">Riwayat pembayaran</p>
          {sortedPayments.length === 0 ? (
            <p className="mt-2 rounded-xl border border-dashed border-line bg-paper px-4 py-4 text-xs text-muted">
              Belum ada pembayaran tercatat.
            </p>
          ) : (
            <div className="mt-2 overflow-x-auto rounded-xl border border-line">
              <table className="w-full min-w-[32rem] text-left text-xs">
                <thead className="bg-paper text-muted print:bg-white">
                  <tr>
                    <th className="px-3 py-2 font-medium">Waktu</th>
                    <th className="px-3 py-2 font-medium">Jenis</th>
                    <th className="px-3 py-2 font-medium">Metode</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2 text-right font-medium">Nominal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {sortedPayments.map((payment) => (
                    <tr key={payment.id}>
                      <td className="px-3 py-2 whitespace-nowrap text-ink-2">{formatDateTimeID(payment.createdAt)}</td>
                      <td className="px-3 py-2 text-ink-2">{PAYMENT_KIND_LABEL[payment.kind]}</td>
                      <td className="px-3 py-2 text-ink-2">{PAYMENT_METHOD_LABEL[payment.method]}</td>
                      <td className="px-3 py-2 text-ink-2">{PAYMENT_RECORD_LABEL[payment.status]}</td>
                      <td className="px-3 py-2 text-right font-medium text-ink tabular-nums">
                        {formatIDR(payment.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {statusNote ? (
          <p className="rounded-xl border border-ochre/25 bg-ochre-soft px-4 py-3 text-xs leading-relaxed text-ochre">
            {statusNote}
          </p>
        ) : null}

        {remaining > 0 && !statusNote ? (
          <section className="rounded-xl border border-line bg-brand-soft/40 p-4 print:bg-white">
            <p className="text-xs font-semibold text-ink">Pembayaran sisa tagihan</p>
            {activeBanks.length > 0 ? (
              <ul className="mt-2 space-y-1 text-xs leading-relaxed text-ink-2">
                {activeBanks.map((bank) => (
                  <li key={bank.id}>
                    {bank.bankName} · <span className="tabular-nums">{bank.accountNumber}</span> a.n. {bank.accountHolder}
                  </li>
                ))}
              </ul>
            ) : null}
            {settings.qrisImageUrl ? <p className="mt-2 text-xs text-ink-2">Pembayaran QRIS tersedia di halaman status booking.</p> : null}
            <p className="mt-2 text-xs text-muted">
              Cantumkan kode booking <span className="font-medium text-ink">{booking.code}</span> pada berita transfer.
            </p>
          </section>
        ) : null}

        <footer className="border-t border-line pt-4 text-xs leading-relaxed text-muted">
          <p>
            Terima kasih telah menggunakan layanan {brand}. Dokumen ini dibuat otomatis dari data booking.
          </p>
          <p className="mt-1">Terakhir diperbarui {formatDateTimeID(booking.updatedAt)}</p>
        </footer>
      </div>
    </article>
  );
}
