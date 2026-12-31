import {
  BOOKING_LOCATION_LABEL,
  BOOKING_STATUS_LABEL,
  PAYMENT_METHOD_LABEL,
  formatBookingLocationText,
} from "@/lib/booking";
import { bookingRemaining } from "@/lib/operations";
import { formatDateRangeLong, formatDateTimeID } from "@/lib/time";
import { formatIDR, formatTerbilang } from "@/lib/utils";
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
  const highlightAmount = isPaid ? booking.amountPaid : remaining > 0 ? remaining : booking.totalAmount;
  const title = isPaid ? "Kwitansi" : "Invoice";

  return (
    <article className="receipt-sheet mx-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-line bg-white text-ink shadow-card print:max-w-none print:rounded-none print:shadow-none">
      <div className="h-2 bg-brand print:h-0" aria-hidden="true" />
      <div className="p-5 sm:p-7 print:p-0">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-brand-soft-deep pb-4 print:border-ink/20">
          <div className="flex min-w-0 items-start gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/logo.webp"
              alt={`Logo ${brand}`}
              width={480}
              height={330}
              className="h-11 w-auto shrink-0 object-contain sm:h-12 print:h-9"
            />
            <div className="min-w-0">
              <p className="font-display text-xl leading-tight text-ink">{brand}</p>
              {settings.tagline ? <p className="mt-0.5 text-[0.7rem] leading-snug text-muted">{settings.tagline}</p> : null}
              {addressLine ? <p className="mt-1 text-[0.7rem] leading-snug text-muted">{addressLine}</p> : null}
              {contactLine ? <p className="text-[0.7rem] leading-snug text-muted">{contactLine}</p> : null}
            </div>
          </div>
          <div className="text-left sm:text-right">
            <p className="font-display text-2xl leading-none tracking-wide text-brand-deep uppercase">{title}</p>
            <p className="mt-1.5 text-xs text-muted">
              No. <span className="font-semibold text-ink tabular-nums">{booking.code}</span>
            </p>
            <p className="mt-0.5 text-xs text-muted">Tanggal: {formatDateTimeID(booking.createdAt)}</p>
            <span
              className={`mt-1.5 inline-flex rounded-full px-2.5 py-0.5 text-[0.68rem] font-semibold ${STATUS_CLASS[booking.status]}`}
            >
              {BOOKING_STATUS_LABEL[booking.status]}
            </span>
          </div>
        </header>

        <dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
          <div>
            <dt className="text-[0.68rem] font-medium tracking-wide text-muted uppercase">
              {isPaid ? "Telah terima dari" : "Ditagihkan kepada"}
            </dt>
            <dd className="mt-0.5 text-sm font-semibold text-ink">{booking.customerName}</dd>
            <dd className="text-xs text-ink-2">{booking.customerPhone}</dd>
          </div>
          <div>
            <dt className="text-[0.68rem] font-medium tracking-wide text-muted uppercase">Untuk pembayaran</dt>
            <dd className="mt-0.5 text-sm font-semibold text-ink">{booking.serviceName}</dd>
            <dd className="text-xs leading-relaxed text-ink-2">
              {formatDateRangeLong(booking.startAt, booking.endAt)}
            </dd>
          </div>
        </dl>

        <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-lg border border-brand-soft-deep bg-brand-soft/40 px-3.5 py-2.5 print:bg-white">
          <div className="min-w-0">
            <p className="text-[0.68rem] font-medium tracking-wide text-muted uppercase">
              {isPaid ? "Uang sejumlah" : "Jumlah tagihan"}
            </p>
            <p className="mt-0.5 text-sm font-semibold text-ink">{formatTerbilang(highlightAmount)}</p>
          </div>
          <p className="text-sm font-semibold text-brand-deep tabular-nums">{formatIDR(highlightAmount)}</p>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(13rem,15rem)]">
          <section>
            <p className="text-[0.68rem] font-medium tracking-wide text-muted uppercase">Detail layanan</p>
            <dl className="mt-1.5 space-y-1.5 text-xs">
              <div className="grid grid-cols-[5rem_1fr] gap-2">
                <dt className="text-muted">Jadwal</dt>
                <dd className="font-medium text-ink">{formatDateRangeLong(booking.startAt, booking.endAt)}</dd>
              </div>
              <div className="grid grid-cols-[5rem_1fr] gap-2">
                <dt className="text-muted">Durasi</dt>
                <dd className="font-medium text-ink">
                  {durationLabel}
                  {peopleCount ? ` · ${peopleCount} orang` : ""}
                </dd>
              </div>
              <div className="grid grid-cols-[5rem_1fr] gap-2">
                <dt className="text-muted">Lokasi</dt>
                <dd className="font-medium text-ink">
                  {BOOKING_LOCATION_LABEL[booking.locationType]} · {locationText}
                </dd>
              </div>
              {booking.locationType === "onsite" && booking.eventMapsUrl ? (
                <div className="grid grid-cols-[5rem_1fr] gap-2">
                  <dt className="text-muted">Google Maps</dt>
                  <dd className="break-all font-medium text-brand-deep">{booking.eventMapsUrl}</dd>
                </div>
              ) : null}
              {booking.notes ? (
                <div className="grid grid-cols-[5rem_1fr] gap-2">
                  <dt className="text-muted">Catatan</dt>
                  <dd className="leading-relaxed text-ink-2">{booking.notes}</dd>
                </div>
              ) : null}
            </dl>
          </section>

          <section>
            <p className="text-[0.68rem] font-medium tracking-wide text-muted uppercase">Rincian biaya</p>
            <dl className="mt-1.5 divide-y divide-dashed divide-line rounded-lg border border-line bg-paper px-3 text-xs print:bg-white">
              {peopleCount ? (
                <div className="flex justify-between gap-3 py-1.5">
                  <dt className="text-muted">Jumlah orang</dt>
                  <dd className="font-medium text-ink tabular-nums">{peopleCount} orang</dd>
                </div>
              ) : null}
              {unitAmount !== null ? (
                <div className="flex justify-between gap-3 py-1.5">
                  <dt className="text-muted">Harga per orang</dt>
                  <dd className="font-medium text-ink tabular-nums">{formatIDR(unitAmount)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between gap-3 py-1.5">
                <dt className="text-muted">Total layanan</dt>
                <dd className="font-medium text-ink tabular-nums">{formatIDR(booking.totalAmount)}</dd>
              </div>
              <div className="flex justify-between gap-3 py-1.5">
                <dt className="text-muted">Opsi pembayaran</dt>
                <dd className="font-medium text-ink">
                  {booking.paymentOption === "dp" ? `DP ${booking.dpPercent}%` : "Bayar lunas"}
                </dd>
              </div>
              <div className="flex justify-between gap-3 py-1.5">
                <dt className="text-muted">Tagihan awal</dt>
                <dd className="font-medium text-ink tabular-nums">{formatIDR(booking.amountDue)}</dd>
              </div>
              <div className="flex justify-between gap-3 py-1.5">
                <dt className="text-muted">Sudah dibayar</dt>
                <dd className="font-medium text-moss tabular-nums">{formatIDR(booking.amountPaid)}</dd>
              </div>
              <div className="flex justify-between gap-3 py-2">
                <dt className="font-semibold text-ink">Sisa tagihan</dt>
                <dd className={`font-semibold tabular-nums ${remaining > 0 ? "text-ochre" : "text-moss"}`}>
                  {formatIDR(remaining)}
                </dd>
              </div>
            </dl>
          </section>
        </div>

        <section className="mt-4">
          <p className="text-[0.68rem] font-medium tracking-wide text-muted uppercase">Riwayat pembayaran</p>
          {sortedPayments.length === 0 ? (
            <p className="mt-1.5 rounded-lg border border-dashed border-line bg-paper px-3 py-2 text-xs text-muted print:bg-white">
              Belum ada pembayaran tercatat.
            </p>
          ) : (
            <div className="mt-1.5 overflow-x-auto rounded-lg border border-line">
              <table className="w-full min-w-[28rem] text-left text-[0.7rem]">
                <thead className="bg-paper text-muted print:bg-white">
                  <tr>
                    <th className="px-2.5 py-1.5 font-medium">Waktu</th>
                    <th className="px-2.5 py-1.5 font-medium">Jenis</th>
                    <th className="px-2.5 py-1.5 font-medium">Metode</th>
                    <th className="px-2.5 py-1.5 font-medium">Status</th>
                    <th className="px-2.5 py-1.5 text-right font-medium">Nominal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {sortedPayments.map((payment) => (
                    <tr key={payment.id}>
                      <td className="px-2.5 py-1.5 whitespace-nowrap text-ink-2">{formatDateTimeID(payment.createdAt)}</td>
                      <td className="px-2.5 py-1.5 text-ink-2">{PAYMENT_KIND_LABEL[payment.kind]}</td>
                      <td className="px-2.5 py-1.5 text-ink-2">{PAYMENT_METHOD_LABEL[payment.method]}</td>
                      <td className="px-2.5 py-1.5 text-ink-2">{PAYMENT_RECORD_LABEL[payment.status]}</td>
                      <td className="px-2.5 py-1.5 text-right font-medium text-ink tabular-nums">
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
          <p className="mt-3 rounded-lg border border-ochre/25 bg-ochre-soft px-3.5 py-2.5 text-xs leading-relaxed text-ochre">
            {statusNote}
          </p>
        ) : null}

        {remaining > 0 && !statusNote ? (
          <section className="mt-3 rounded-lg border border-line bg-brand-soft/40 px-3.5 py-2.5 print:bg-white">
            <p className="text-xs font-semibold text-ink">Pembayaran sisa tagihan</p>
            {activeBanks.length > 0 ? (
              <ul className="mt-1.5 space-y-0.5 text-xs leading-relaxed text-ink-2">
                {activeBanks.map((bank) => (
                  <li key={bank.id}>
                    {bank.bankName} · <span className="tabular-nums">{bank.accountNumber}</span> a.n. {bank.accountHolder}
                  </li>
                ))}
              </ul>
            ) : null}
            {settings.qrisImageUrl ? (
              <p className="mt-1.5 text-xs text-ink-2">Pembayaran QRIS tersedia di halaman status booking.</p>
            ) : null}
            <p className="mt-1.5 text-xs text-muted">
              Cantumkan kode booking <span className="font-medium text-ink">{booking.code}</span> pada berita transfer.
            </p>
          </section>
        ) : null}

        <footer className="mt-5 flex flex-wrap items-end justify-between gap-4 border-t border-line pt-3 text-[0.7rem] leading-relaxed text-muted">
          <div className="min-w-0 flex-1">
            <p>
              Terima kasih telah menggunakan layanan {brand}. Dokumen ini dibuat otomatis dari data booking.
            </p>
            <p className="mt-0.5">Terakhir diperbarui {formatDateTimeID(booking.updatedAt)}</p>
          </div>
          <div className="w-36 shrink-0 text-center">
            <p>Hormat kami,</p>
            <div className="h-8 print:h-6" aria-hidden="true" />
            <p className="border-t border-line pt-1 text-xs font-semibold text-ink">{brand}</p>
          </div>
        </footer>
      </div>
    </article>
  );
}
