"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  BadgeCheck,
  Banknote,
  CalendarClock,
  Check as CheckIcon,
  ClipboardList,
  Clock,
  Info,
  Landmark,
  QrCode,
  ReceiptText,
  Search,
  ShieldCheck,
  Upload,
  XCircle,
} from "lucide-react";
import { PublicShell, usePublicData } from "@/components/public/PublicShell";
import { useRealtimeRefresh } from "@/lib/hooks";
import { WhatsAppIcon } from "@/components/WhatsAppIcon";
import { ImageDropzone } from "@/components/ImageDropzone";
import { Badge, Button, Card, CopyButton, Field, ImagePreview, Input, LoadingBlock, Textarea, useToast } from "@/components/ui";
import { backend } from "@/lib/data";
import {
  BOOKING_LOCATION_LABEL,
  BOOKING_STATUS_LABEL,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_LABEL,
  formatBookingLocationText,
  formatStudioAddress,
  googleMapsSearchUrl,
  resolveBookingPricing,
} from "@/lib/booking";
import { formatDateRangeLong, formatDateTimeID, localDateTimeToIso, toDateKey, toTimeKey, todayDateKey } from "@/lib/time";
import { compressProof } from "@/lib/image";
import { formatIDR, formatBytes, waLink } from "@/lib/utils";
import type {
  Booking,
  BookingBriefing,
  BookingRequest,
  BookingRequestType,
  BookingWithPayments,
  Payment,
  PaymentMethod,
  Service,
} from "@/lib/types";

export default function BookingStatusPage() {
  return (
    <PublicShell>
      <Suspense fallback={<LoadingBlock label="Memuat status booking…" />}>
        <StatusView />
      </Suspense>
    </PublicShell>
  );
}

function StatusView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const isNew = searchParams.get("new") === "1";
  const { show } = useToast();
  const [input, setInput] = useState("");
  const [lastToken, setLastToken] = useState<string | null>(null);
  const [payload, setPayload] = useState<BookingWithPayments | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const { data: publicData } = usePublicData();
  useRealtimeRefresh(() => setReloadKey((k) => k + 1), Boolean(token));

  useEffect(() => {
    try {
      setLastToken(window.localStorage.getItem("aliyya.lastBookingToken"));
    } catch {
      setLastToken(null);
    }
  }, []);

  useEffect(() => {
    if (!token) {
      setPayload(null);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    backend
      .getBookingByToken(token)
      .then((result) => {
        if (cancelled) return;
        setPayload(result);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Gagal memuat status booking.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, reloadKey]);

  const openToken = (raw: string) => {
    let value = raw.trim();
    if (!value) {
      show("Tempel link status atau kode token booking.", "error");
      return;
    }
    if (value.includes("token=")) {
      try {
        const parsed = new URL(value, window.location.origin);
        value = parsed.searchParams.get("token") ?? "";
      } catch {
        // keep raw value
      }
    }
    if (!value) {
      show("Link status tidak valid.", "error");
      return;
    }
    router.replace(`/booking/status/?token=${encodeURIComponent(value)}`);
  };

  const tokenForm = (
    <Card className="mx-auto mt-8 max-w-xl p-6 sm:p-8">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-paper text-brand">
        <Search className="h-5 w-5" />
      </div>
      <h1 className="mt-4 text-center font-display text-2xl text-ink">
        {token ? "Booking tidak ditemukan" : "Cek status booking"}
      </h1>
      <p className="mx-auto mt-2 max-w-md text-center text-sm leading-relaxed text-muted">
        {token
          ? "Link status ini tidak cocok dengan booking mana pun. Pastikan link yang kamu tempel lengkap dan benar."
          : "Tempel link status booking yang kamu simpan setelah booking, atau masukkan kode token dari link tersebut."}
      </p>
      <form
        className="mt-5 flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          openToken(input);
        }}
      >
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="https://…/booking/status/?token=…"
          aria-label="Link atau token status booking"
          maxLength={500}
          autoComplete="off"
          className="flex-1"
        />
        <Button type="submit" variant="primary">
          Buka Status
          
        </Button>
      </form>
      {lastToken && lastToken !== token ? (
        <button
          type="button"
          onClick={() => router.replace(`/booking/status/?token=${encodeURIComponent(lastToken)}`)}
          className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-brand hover:underline"
        >
          Buka booking terakhir di perangkat ini
          
        </button>
      ) : null}
      {!token ? (
        <p className="mt-5 border-t border-line/70 pt-4 text-center text-xs text-muted">
          Belum pernah booking?{" "}
          <Link href="/booking" className="font-medium text-brand-deep hover:underline">
            Buat booking baru
          </Link>
        </p>
      ) : null}
    </Card>
  );

  if (!token) return <div className="mx-auto max-w-6xl px-4 pt-6 pb-4 sm:px-6 sm:pt-8">{tokenForm}</div>;

  if (loading && !payload) {
    return <LoadingBlock label="Memuat status booking…" />;
  }

  if (error && !payload) {
    return (
      <div className="mx-auto max-w-6xl px-4 pt-6 pb-4 sm:px-6 sm:pt-8">
        <Card className="mx-auto max-w-xl p-6 text-center">
          <XCircle className="mx-auto h-8 w-8 text-danger" />
          <p className="mt-3 font-medium text-ink">Gagal memuat booking</p>
          <p className="mt-1 text-sm text-muted">{error}</p>
          <Button className="mt-4" variant="primary" onClick={() => setReloadKey((k) => k + 1)}>
            Coba lagi
          </Button>
        </Card>
      </div>
    );
  }

  if (!payload) {
    return <div className="mx-auto max-w-6xl px-4 pt-6 pb-4 sm:px-6 sm:pt-8">{tokenForm}</div>;
  }

  const { booking, payments, settings, service } = payload;
  const requests = payload.requests ?? [];
  const briefing = payload.briefing ?? null;
  const waNumber = settings.whatsapp || publicData?.settings.whatsapp || "";
  return (
    <StatusContent
      key={
        booking.id +
        booking.updatedAt +
        payments.length +
        payments.map((p) => p.status + (p.verifiedAt ?? "")).join(",") +
        requests.map((r) => r.id + r.status).join(",") +
        (briefing?.updatedAt ?? "")
      }
      token={token}
      booking={booking}
      payments={payments}
      service={service}
      settings={settings}
      requests={requests}
      briefing={briefing}
      waNumber={waNumber}
      isNew={isNew}
      lastToken={lastToken}
      onTokenSelect={(value) => router.replace(`/booking/status/?token=${encodeURIComponent(value)}`)}
      onReload={() => setReloadKey((k) => k + 1)}
    />
  );
}

function statusTone(status: Booking["status"]): "sun" | "sky" | "mint" | "ink" | "neutral" | "rose" {
  switch (status) {
    case "pending_payment":
      return "sun";
    case "awaiting_verification":
      return "sky";
    case "confirmed":
      return "mint";
    case "completed":
      return "ink";
    case "rejected":
      return "rose";
    default:
      return "neutral";
  }
}

function StatusContent({
  token,
  booking,
  payments,
  service,
  settings,
  requests,
  briefing,
  waNumber,
  isNew,
  lastToken,
  onTokenSelect,
  onReload,
}: {
  token: string;
  booking: Booking;
  payments: Payment[];
  service: Service | null;
  settings: BookingWithPayments["settings"];
  requests: BookingRequest[];
  briefing: BookingBriefing | null;
  waNumber: string;
  isNew: boolean;
  lastToken: string | null;
  onTokenSelect: (token: string) => void;
  onReload: () => void;
}) {
  const { show } = useToast();
  const [now, setNow] = useState(() => Date.now());
  const [statusUrl, setStatusUrl] = useState("");
  const [showTokenForm, setShowTokenForm] = useState(false);
  const [tokenInput, setTokenInput] = useState("");
  const [previewProof, setPreviewProof] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") setStatusUrl(`${window.location.origin}/booking/status/?token=${token}`);
  }, [token]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const remainingMs = booking.holdExpiresAt ? new Date(booking.holdExpiresAt).getTime() - now : 0;
  const holdActive = booking.status === "pending_payment" && remainingMs > 0;
  const needsPayment = booking.status === "pending_payment" || booking.status === "awaiting_verification";
  const pendingPayment = useMemo(
    () =>
      [...payments]
        .filter((p) => p.status === "pending")
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0] ?? null,
    [payments],
  );
  const pendingHasProof = Boolean(pendingPayment && (pendingPayment.proofUrl || pendingPayment.proofNote) && booking.paymentStatus === "awaiting_verification");
  const rejected = useMemo(
    () =>
      [...payments]
        .filter((p) => p.status === "rejected")
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0] ?? null,
    [payments],
  );
  const verifiedPayments = payments.filter((p) => p.status === "verified");
  const pricing = resolveBookingPricing(booking, service, settings);
  const totalAmount = pricing.totalAmount;
  const amountDue = pricing.amountDue;
  const remainingBill = Math.max(0, totalAmount - booking.amountPaid);
  const showPayForm = needsPayment && holdActive && !pendingHasProof;
  const displayPayment = pendingPayment ?? rejected;
  const payAmount =
    pricing.corrected && pendingPayment && pendingPayment.kind !== "settlement"
      ? amountDue
      : pendingPayment?.amount ?? amountDue;
  const isInactive = ["cancelled", "expired", "rejected"].includes(booking.status);
  const hasPendingRequest = requests.some((r) => r.status === "pending");
  const peopleCount = Math.max(1, booking.peopleCount ?? 1);
  const baseServiceTotal = Math.max(
    0,
    totalAmount - (booking.transportFee ?? 0) - (booking.addonFee ?? 0) + (booking.manualDiscount ?? 0) + (booking.discountAmount ?? 0),
  );
  const totalDiscount = (booking.manualDiscount ?? 0) + (booking.discountAmount ?? 0);

  const deadlineLabel = booking.holdExpiresAt ? toTimeKey(booking.holdExpiresAt) : "";
  const brandName = settings.brandName || "RiasFlow";
  const mapsUrl =
    booking.locationType === "onsite"
      ? booking.eventMapsUrl
      : googleMapsSearchUrl(formatStudioAddress(settings));

  const notifMessage = `Halo ${brandName}! Saya sudah transfer untuk booking ${booking.code} (${booking.serviceName}) sebesar ${formatIDR(payAmount)}. Bukti bayar sudah saya unggah di link status. Mohon dibantu verifikasi ya. Terima kasih!`;

  const timeline = [
    { key: "created", label: "Booking dibuat", done: true, desc: formatDateTimeID(booking.createdAt) },
    {
      key: "proof",
      label: "Bukti bayar diunggah",
      done: booking.status === "awaiting_verification" || booking.status === "confirmed" || booking.status === "completed" || Boolean(pendingHasProof),
      desc: pendingHasProof && displayPayment ? `${formatDateTimeID(displayPayment.createdAt)}` : "Unggah bukti QRIS / transfer",
    },
    {
      key: "verified",
      label: "Pembayaran diverifikasi",
      done: booking.status === "confirmed" || booking.status === "completed",
      desc: verifiedPayments[0]?.verifiedAt ? formatDateTimeID(verifiedPayments[0].verifiedAt) : "Studio mengecek bukti bayarmu",
    },
    {
      key: "done",
      label: booking.status === "completed" ? "Layanan selesai" : "Sampai jumpa di hari H",
      done: booking.status === "completed",
      desc: booking.completedAt ? formatDateTimeID(booking.completedAt) : "Datang sesuai jadwal yang dipilih",
    },
  ];
  const currentTimelineIndex = timeline.findIndex((t) => !t.done);

  return (
    <div className="mx-auto max-w-4xl px-4 pt-6 pb-4 sm:px-6 sm:pt-8">
      {isNew ? (
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-moss/25 bg-moss-soft px-4 py-3.5 text-sm text-moss">
          <CheckIcon className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-medium">Booking berhasil dibuat!</p>
            <p className="mt-0.5 text-[0.82rem] leading-relaxed">
              Slot kamu ditahan sementara. Simpan link halaman ini dan selesaikan pembayaran sebelum batas waktu.
            </p>
          </div>
        </div>
      ) : null}

      {/* Header card */}
      <Card className="overflow-hidden">
        <div className="bg-ink px-5 py-6 text-white sm:px-7 sm:py-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs text-white/55">Status booking</p>
              <h1 className="mt-2 font-display text-[1.9rem] leading-tight sm:text-[2.2rem]">
                {booking.serviceName}
              </h1>
              <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-white/70">
                <span className="text-xs tabular-nums text-white/80">{booking.code}</span>
                <span>{booking.customerName}</span>
              </p>
            </div>
            <Badge tone={statusTone(booking.status)} className="px-3 py-1 text-xs">
              {BOOKING_STATUS_LABEL[booking.status]}
            </Badge>
          </div>
          <dl className="mt-6 grid gap-4 border-t border-white/15 pt-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-white/50">Tanggal dan jam</dt>
              <dd className="mt-1 font-medium">{formatDateRangeLong(booking.startAt, booking.endAt)}</dd>
            </div>
            <div>
              <dt className="text-xs text-white/50">Durasi</dt>
              <dd className="mt-1 font-medium">
                {booking.serviceMode === "hourly" ? `${booking.hours ?? 1} jam, tarif per jam` : "Paket sesi"}
              </dd>
            </div>
          </dl>
        </div>

        {/* Timeline or inactive notice */}
        <div className="border-b border-line/70 p-5 sm:p-7">
          {isInactive ? (
            <div className="flex items-start gap-3 rounded-xl border border-danger/25 bg-danger-soft px-4 py-3.5 text-sm text-danger">
              <XCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-medium">
                  {booking.status === "expired"
                    ? "Booking kedaluwarsa"
                    : booking.status === "cancelled"
                      ? "Booking dibatalkan"
                      : "Booking ditolak"}
                </p>
                <p className="mt-1 text-[0.82rem] leading-relaxed">
                  {booking.status === "expired"
                    ? "Batas waktu pembayaran sudah lewat sehingga slot dilepas. Silakan buat booking baru untuk mendapatkan jadwal lain."
                    : "Silakan hubungi studio via WhatsApp bila ada pertanyaan atau ingin menjadwalkan ulang."}
                </p>
                {rejected?.rejectionReason ? (
                  <p className="mt-2 rounded-lg bg-white px-3 py-2 text-xs">Catatan studio: {rejected.rejectionReason}</p>
                ) : null}
              </div>
            </div>
          ) : (
            <ol className="grid gap-3 sm:grid-cols-4 sm:gap-2">
              {timeline.map((item, index) => {
                const isDone = item.done;
                const isCurrent = index === currentTimelineIndex;
                return (
                  <li key={item.key} className="flex gap-3 sm:flex-col sm:gap-2">
                    <div className="flex flex-col items-center sm:flex-row">
                      <span
                        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-medium ${
                          isDone
                            ? "bg-brand text-white"
                            : isCurrent
                              ? "border-2 border-ink bg-white text-ink"
                              : "border border-line bg-white text-muted"
                        }`}
                      >
                        {isDone ? <CheckIcon className="h-4 w-4" strokeWidth={3} /> : index + 1}
                      </span>
                      {index < timeline.length - 1 ? (
                        <span className={`hidden h-0.5 flex-1 sm:ml-2 sm:block ${isDone ? "bg-brand" : "bg-line"}`} aria-hidden />
                      ) : null}
                    </div>
                    <div className="pb-1">
                      <p className={`text-sm font-medium ${isDone || isCurrent ? "text-ink" : "text-muted"}`}>{item.label}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted">{item.desc}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        {/* Hold countdown */}
        {booking.status === "pending_payment" && holdActive ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/70 bg-ochre-soft px-5 py-3.5 sm:px-7">
            <p className="flex items-center gap-2 text-sm font-medium text-ochre">
              <Clock className="h-4 w-4" />
              Slot ditahan sementara. Sisa waktu:
            </p>
            <span className="rounded-lg bg-white px-3 py-1.5 tabular-nums text-base font-medium text-ink">
              {formatCountdown(remainingMs)}
            </span>
          </div>
        ) : null}
        {booking.status === "awaiting_verification" ? (
          <div className="flex flex-wrap items-center gap-2.5 border-b border-line/70 bg-brand-soft/40 px-5 py-3.5 text-sm font-medium text-brand-deep sm:px-7">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            Bukti pembayaran sudah kami terima. Slot tetap ditahan sambil menunggu verifikasi studio.
          </div>
        ) : null}

        {/* Payment area */}
        <div className="grid grid-cols-1 gap-6 p-5 sm:p-7 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-7">
            {needsPayment && holdActive ? (
              <>
                <div className="flex items-end justify-between gap-4 rounded-xl border border-brand/50 bg-brand-soft/40 px-4 py-4">
                  <div>
                    <p className="text-xs font-medium text-brand-deep">
                      {pendingHasProof ? "Nominal yang dikirim" : "Yang perlu dibayar sekarang"}
                    </p>
                    <p className="mt-1 font-display text-[2rem] leading-none text-ink">{formatIDR(payAmount)}</p>
                    <p className="mt-2 text-xs text-muted">
                      {booking.paymentOption === "dp"
                        ? `DP ${booking.dpPercent}% dari total ${formatIDR(totalAmount)} · sisa ${formatIDR(Math.max(0, totalAmount - payAmount))}`
                        : "Pembayaran lunas"}
                    </p>
                  </div>
                  <Badge tone="sun">{booking.paymentOption === "dp" ? "DP" : "Lunas"}</Badge>
                </div>

                {rejected && !pendingHasProof && !pendingPayment && booking.paymentStatus === "unpaid" ? (
                  <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-danger">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      <strong className="font-medium">Bukti sebelumnya ditolak.</strong>{" "}
                      {rejected.rejectionReason || "Silakan unggah bukti pembayaran yang benar."}
                    </span>
                  </div>
                ) : null}

                {pendingHasProof && pendingPayment ? (
                  <div className="mt-4 rounded-xl border border-moss/25 bg-moss-soft p-4">
                    <div className="flex items-start gap-3">
                      {pendingPayment.proofUrl ? (
                        <button
                          type="button"
                          onClick={() => setPreviewProof(pendingPayment.proofUrl)}
                          aria-label="Lihat pratinjau bukti pembayaran"
                          className="block h-16 w-16 shrink-0 cursor-zoom-in overflow-hidden rounded-xl border border-moss/25 bg-white"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={pendingPayment.proofUrl} alt="Pratinjau bukti pembayaran" className="h-full w-full object-cover" />
                        </button>
                      ) : (
                        <span className="grid h-16 w-16 shrink-0 place-items-center rounded-xl bg-white text-moss">
                          <ReceiptText className="h-6 w-6" />
                        </span>
                      )}
                      <div className="min-w-0 text-sm">
                        <p className="flex items-center gap-1.5 font-medium text-moss">
                          <CheckIcon className="h-4 w-4" />
                          Bukti pembayaran terkirim
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-moss">
                          {PAYMENT_METHOD_LABEL[pendingPayment.method]} · {formatIDR(payAmount)} · dikirim{" "}
                          {formatDateTimeID(pendingPayment.createdAt)}
                        </p>
                        {pendingPayment.proofNote ? (
                          <p className="mt-1 text-xs text-moss">Catatan: {pendingPayment.proofNote}</p>
                        ) : null}
                      </div>
                    </div>
                    <p className="mt-3 border-t border-moss/25 pt-3 text-xs leading-relaxed text-moss">
                      Studio akan memverifikasi pembayaranmu. Halaman ini otomatis menampilkan status terbaru saat kamu
                      memuat ulang. Kamu juga bisa mengirim pesan konfirmasi via WhatsApp.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <a href={waLink(waNumber, notifMessage)} target="_blank" rel="noopener noreferrer">
                        <Button size="sm" variant="primary">
                          <WhatsAppIcon className="h-4 w-4" />
                          Konfirmasi via WhatsApp
                        </Button>
                      </a>
                      <Button size="sm" variant="outline" onClick={onReload}>
                        Muat ulang status
                      </Button>
                    </div>
                  </div>
                ) : null}

                {showPayForm ? (
                  <>
                    <PaymentInstructions settings={settings} amount={payAmount} code={booking.code} waNumber={waNumber} />
                    <ProofUploadForm
                      token={token}
                      paymentId={pendingPayment?.id ?? null}
                      defaultAmount={payAmount}
                      waNumber={waNumber}
                      brandName={brandName}
                      onDone={onReload}
                    />
                  </>
                ) : null}
              </>
            ) : (
              <div className="rounded-xl border border-line bg-paper p-4">
                <p className="text-sm font-medium text-ink">Ringkasan pembayaran</p>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Biaya layanan{peopleCount > 1 ? ` (${peopleCount} orang)` : ""}</dt>
                    <dd className="font-medium text-ink">{formatIDR(baseServiceTotal)}</dd>
                  </div>
                  {(booking.transportFee ?? 0) > 0 ? (
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted">Biaya transport</dt>
                      <dd className="font-medium text-ink">{formatIDR(booking.transportFee ?? 0)}</dd>
                    </div>
                  ) : null}
                  {(booking.addonFee ?? 0) > 0 ? (
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted">
                        Biaya tambahan{booking.addonNote ? ` (${booking.addonNote})` : ""}
                      </dt>
                      <dd className="font-medium text-ink">{formatIDR(booking.addonFee ?? 0)}</dd>
                    </div>
                  ) : null}
                  {totalDiscount > 0 ? (
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted">
                        Diskon{booking.voucherCode ? ` (${booking.voucherCode})` : ""}
                      </dt>
                      <dd className="font-medium text-moss">{formatIDR(totalDiscount)}</dd>
                    </div>
                  ) : null}
                  <div className="flex justify-between gap-3 border-t border-dashed border-line pt-2">
                    <dt className="text-muted">Total layanan</dt>
                    <dd className="font-medium text-ink">{formatIDR(totalAmount)}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Sudah dibayar (terverifikasi)</dt>
                    <dd className="font-medium text-moss">{formatIDR(booking.amountPaid)}</dd>
                  </div>
                  <div className="flex justify-between gap-3 border-t border-dashed border-line pt-2">
                    <dt className="text-muted">Sisa tagihan</dt>
                    <dd className="font-medium text-ink">{formatIDR(remainingBill)}</dd>
                  </div>
                </dl>
                {remainingBill === 0 ? (
                  <p className="mt-3 flex items-center gap-2 rounded-xl bg-moss-soft px-3 py-2 text-xs font-medium text-moss">
                    <BadgeCheck className="h-4 w-4" />
                    Lunas, terima kasih! Tidak ada tagihan tersisa.
                  </p>
                ) : booking.status === "completed" ? (
                  <p className="mt-3 rounded-xl bg-ochre-soft px-3 py-2 text-xs leading-relaxed text-ochre">
                    Masih ada sisa pembayaran {formatIDR(remainingBill)}. Studio akan menghubungimu via WhatsApp untuk
                    menyelesaikan pelunasan.
                  </p>
                ) : booking.status === "confirmed" ? (
                  <p className="mt-3 rounded-xl bg-brand-soft/40 px-3 py-2 text-xs leading-relaxed text-brand-deep">
                    Slotmu sudah terkonfirmasi. Sisa {formatIDR(remainingBill)} dibayarkan saat pelunasan sesuai
                    kesepakatan dengan studio.
                  </p>
                ) : null}
                {booking.status === "pending_payment" && !holdActive ? (
                  <p className="mt-3 rounded-xl bg-danger-soft px-3 py-2 text-xs leading-relaxed text-danger">
                    Batas waktu pembayaran sudah habis. Slot akan dilepas otomatis.
                  </p>
                ) : null}
              </div>
            )}

            {/* Payment history */}
            {payments.length > 0 ? (
              <div className="mt-6">
                <p className="label">Riwayat pembayaran</p>
                <div className="space-y-2">
                  {payments.map((payment) => (
                    <div key={payment.id} className="flex items-center justify-between gap-3 rounded-xl border border-line/80 bg-white px-3.5 py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        {payment.proofUrl ? (
                          <button
                            type="button"
                            onClick={() => setPreviewProof(payment.proofUrl)}
                            aria-label="Lihat bukti pembayaran"
                            className="block h-10 w-10 shrink-0 cursor-zoom-in overflow-hidden rounded-lg border border-line bg-paper"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={payment.proofUrl} alt="Bukti pembayaran" className="h-full w-full object-cover" />
                          </button>
                        ) : (
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-paper text-muted">
                            <Banknote className="h-4 w-4" />
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-ink">
                            {formatIDR(payment.amount)}{" "}
                            <span className="text-xs font-medium text-muted">
                              · {payment.kind === "dp" ? "DP" : payment.kind === "settlement" ? "Pelunasan" : "Lunas"}
                            </span>
                          </p>
                          <p className="mt-0.5 truncate text-xs text-muted">
                            {PAYMENT_METHOD_LABEL[payment.method]} · {formatDateTimeID(payment.createdAt)}
                          </p>
                          {payment.status === "rejected" && payment.rejectionReason ? (
                            <p className="mt-0.5 text-xs text-danger">Ditolak: {payment.rejectionReason}</p>
                          ) : null}
                        </div>
                      </div>
                      <Badge tone={payment.status === "verified" ? "mint" : payment.status === "rejected" ? "rose" : "sun"}>
                        {payment.status === "verified" ? "Terverifikasi" : payment.status === "rejected" ? "Ditolak" : "Menunggu"}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <aside className="min-w-0 space-y-4 lg:col-span-5">
            <div className="rounded-xl border border-line/80 bg-white p-4">
              <p className="text-sm font-medium text-ink">Detail booking</p>
              <dl className="mt-3 space-y-2.5 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Nama</dt>
                  <dd className="text-right font-medium text-ink">{booking.customerName}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">WhatsApp</dt>
                  <dd className="text-right font-medium text-ink">{booking.customerPhone}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Status bayar</dt>
                  <dd className="text-right font-medium text-ink">{PAYMENT_STATUS_LABEL[booking.paymentStatus]}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Jumlah orang</dt>
                  <dd className="text-right font-medium text-ink">{peopleCount} orang</dd>
                </div>
                {(booking.transportFee ?? 0) > 0 ? (
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Biaya transport</dt>
                    <dd className="text-right font-medium text-ink">{formatIDR(booking.transportFee ?? 0)}</dd>
                  </div>
                ) : null}
                {(booking.addonFee ?? 0) > 0 ? (
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Biaya tambahan</dt>
                    <dd className="text-right font-medium text-ink">
                      {formatIDR(booking.addonFee ?? 0)}
                      {booking.addonNote ? <span className="block text-xs text-muted">{booking.addonNote}</span> : null}
                    </dd>
                  </div>
                ) : null}
                {totalDiscount > 0 ? (
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Diskon</dt>
                    <dd className="text-right font-medium text-moss">
                      {formatIDR(totalDiscount)}
                      {booking.voucherCode ? <span className="block text-xs text-muted">Voucher {booking.voucherCode}</span> : null}
                    </dd>
                  </div>
                ) : null}
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Dibuat</dt>
                  <dd className="text-right text-xs font-medium text-ink">{formatDateTimeID(booking.createdAt)}</dd>
                </div>
                <div className="border-t border-dashed border-line pt-2.5">
                  <dt className="text-xs font-medium text-muted">Lokasi</dt>
                  <dd className="mt-1 break-words text-xs leading-relaxed text-ink-2">
                    {BOOKING_LOCATION_LABEL[booking.locationType]} · {formatBookingLocationText(booking, settings)}
                  </dd>
                  {mapsUrl ? (
                    <dd className="mt-1">
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-medium text-brand hover:underline"
                      >
                        Buka Google Maps
                      </a>
                    </dd>
                  ) : null}
                </div>
                {booking.notes ? (
                  <div className="border-t border-dashed border-line pt-2.5">
                    <dt className="text-xs font-medium text-muted">Catatan</dt>
                    <dd className="mt-1 text-xs leading-relaxed text-ink-2">{booking.notes}</dd>
                  </div>
                ) : null}
              </dl>
            </div>

            <div className="rounded-xl border border-line bg-brand-soft/40 p-4">
              <p className="flex items-center gap-1.5 text-sm font-medium text-ink">
                <ShieldCheck className="h-4 w-4 text-brand" />
                Simpan link status ini
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">
                Link ini adalah kunci untuk membuka status booking, mengunggah bukti, dan melihat hasil verifikasi. Jangan
                bagikan ke orang lain.
              </p>
              <div className="mt-3 flex items-center gap-2 rounded-2xl border border-line bg-white shadow-card px-3 py-2">
                <span className="min-w-0 flex-1 truncate tabular-nums text-xs text-muted">{statusUrl || `…/booking/status/?token=${token}`}</span>
                <CopyButton text={statusUrl} label="Salin link" />
              </div>
              <Link href={`/booking/invoice/?token=${encodeURIComponent(token)}`} className="mt-2 block">
                <Button variant="outline" className="w-full justify-center">
                  <ReceiptText className="h-4 w-4 text-brand" />
                  Lihat invoice atau cetak
                </Button>
              </Link>
              {waNumber ? (
                <a href={waLink(waNumber, notifMessage)} target="_blank" rel="noopener noreferrer" className="mt-3 block">
                  <Button variant="outline" className="w-full justify-center">
                    <WhatsAppIcon className="h-4 w-4 text-moss" />
                    Hubungi studio via WhatsApp
                  </Button>
                </a>
              ) : null}
            </div>

            {lastToken && lastToken !== token ? (
              <button
                type="button"
                onClick={() => onTokenSelect(lastToken)}
                className="text-xs font-medium text-brand hover:underline"
              >
                Buka booking terakhir di perangkat ini
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setShowTokenForm((v) => !v)}
              className="block text-xs font-medium text-muted underline decoration-dotted underline-offset-2 hover:text-ink"
            >
              Punya link booking lain?
            </button>
            {showTokenForm ? (
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const value = tokenInput.includes("token=")
                    ? new URL(tokenInput.trim(), window.location.origin).searchParams.get("token") ?? ""
                    : tokenInput.trim();
                  if (!value) {
                    show("Masukkan link atau token yang valid.", "error");
                    return;
                  }
                  onTokenSelect(value);
                }}
              >
                <Input
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="Tempel link booking lain"
                  maxLength={500}
                  autoComplete="off"
                />
                <Button type="submit" size="sm" variant="primary">
                  Buka
                </Button>
              </form>
            ) : null}
          </aside>
        </div>
      </Card>

      {!isInactive ? (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <RequestCard
            token={token}
            booking={booking}
            requests={requests}
            hasPending={hasPendingRequest}
            onDone={onReload}
          />
          <BriefingCard token={token} briefing={briefing} onDone={onReload} />
        </div>
      ) : (
        <div className="mt-5">
          <BriefingCard token={token} briefing={briefing} onDone={onReload} />
        </div>
      )}

      <p className="mt-5 text-center text-xs text-muted">
        Butuh bantuan atau ingin menjadwalkan ulang?{" "}
        <a href={waLink(waNumber, `Halo ${brandName}! Saya mau tanya soal booking ${booking.code}.`)} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-deep hover:underline">
          Chat studio via WhatsApp
        </a>
      </p>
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

function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function PaymentInstructions({
  settings,
  amount,
  code,
  waNumber,
}: {
  settings: BookingWithPayments["settings"];
  amount: number;
  code: string;
  waNumber: string;
}) {
  const banks = settings.bankAccounts.filter((b) => b.isActive);
  const hasAny = (settings.qrisImageUrl && settings.qrisImageUrl.trim()) || banks.length > 0;
  return (
    <div className="mt-5">
      <p className="label">Pilih cara pembayaran</p>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5 rounded-md border border-line bg-paper px-3 py-1.5 font-medium text-ink">
          <Info className="h-3.5 w-3.5 text-brand" />
          Nominal: {formatIDR(amount)}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-md border border-line bg-paper px-3 py-1.5 font-medium text-ink">
          Berita transfer: {code}
        </span>
      </div>

      {!hasAny ? (
        <div className="mt-4 rounded-xl border border-dashed border-line bg-paper p-4 text-sm text-muted">
          Info rekening dan QRIS belum diatur studio. Silakan hubungi studio via WhatsApp untuk instruksi pembayaran.
        </div>
      ) : (
        <div className="mt-4 grid gap-4">
          {settings.qrisImageUrl ? (
            <div className="flex flex-col gap-4 rounded-xl border border-line/80 bg-white p-4 sm:flex-row sm:items-center">
              <div className="mx-auto w-40 shrink-0 overflow-hidden rounded-2xl border border-line bg-white shadow-card p-2 sm:mx-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={settings.qrisImageUrl} alt={`Kode QRIS pembayaran ${settings.brandName || "RiasFlow"}`} className="w-full rounded-lg" />
              </div>
              <div className="text-center sm:text-left">
                <p className="flex items-center justify-center gap-1.5 text-sm font-medium text-ink sm:justify-start">
                  <QrCode className="h-4 w-4 text-brand" />
                  Scan QRIS
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-muted">
                  Buka aplikasi dompet digital atau mobile banking yang mendukung QRIS, scan kode di samping, lalu masukkan
                  nominal <strong className="font-medium text-ink">{formatIDR(amount)}</strong>.
                </p>
                <p className="mt-2 text-xs text-muted">
                  Setelah bayar, simpan bukti transaksi lalu unggah di formulir bawah.
                </p>
              </div>
            </div>
          ) : null}

          {banks.length > 0 ? (
            <div className="space-y-2.5">
              {banks.map((bank) => (
                <div key={bank.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line/80 bg-white px-4 py-3.5">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-paper text-brand">
                      <Landmark className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-sm font-medium text-ink">
                        {bank.bankName} · <span className="tabular-nums">{bank.accountNumber}</span>
                      </p>
                      <p className="text-xs text-muted">a.n. {bank.accountHolder}</p>
                    </div>
                  </div>
                  <CopyButton text={bank.accountNumber} label="Salin nomor" />
                </div>
              ))}
            </div>
          ) : null}
        </div>
      )}

      <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-ochre/25 bg-ochre-soft px-4 py-3 text-xs leading-relaxed text-ochre">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          Sudah transfer atau scan QRIS? Unggah foto bukti transaksi di formulir di bawah, lalu konfirmasi via WhatsApp
          agar studio bisa segera memverifikasi.
          {waNumber ? (
            <>
              {" "}
              <a
                href={waLink(waNumber, `Halo ${settings.brandName || "RiasFlow"}! Saya sudah transfer untuk booking ${code} sebesar ${formatIDR(amount)}. Bukti bayar saya unggah di halaman status.`)}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium underline"
              >
                Kirim pesan
              </a>
            </>
          ) : null}
        </span>
      </div>
    </div>
  );
}

const REQUEST_TYPE_LABEL: Record<BookingRequestType, string> = {
  reschedule: "Ubah jadwal",
  cancel: "Pembatalan",
};

const REQUEST_STATUS_LABEL: Record<BookingRequest["status"], string> = {
  pending: "Menunggu respons studio",
  approved: "Disetujui",
  rejected: "Ditolak",
};

function RequestCard({
  token,
  booking,
  requests,
  hasPending,
  onDone,
}: {
  token: string;
  booking: Booking;
  requests: BookingRequest[];
  hasPending: boolean;
  onDone: () => void;
}) {
  const { show } = useToast();
  const [type, setType] = useState<BookingRequestType | null>(null);
  const [dateKey, setDateKey] = useState(toDateKey(booking.startAt));
  const [timeKey, setTimeKey] = useState(toTimeKey(booking.startAt));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const latest = requests[0] ?? null;

  const submit = async () => {
    if (!type) return;
    if (reason.trim().length < 3) {
      show("Tulis alasan minimal 3 karakter.", "error");
      return;
    }
    let requestedStartAt: string | null = null;
    if (type === "reschedule") {
      if (!dateKey || !timeKey) {
        show("Pilih tanggal dan jam pengganti.", "error");
        return;
      }
      requestedStartAt = localDateTimeToIso(dateKey, timeKey);
    }
    setBusy(true);
    try {
      await backend.submitBookingRequest(token, { type, requestedStartAt, reason: reason.trim() });
      show("Pengajuan terkirim. Studio akan meninjaunya.", "success");
      setType(null);
      setReason("");
      onDone();
    } catch (err) {
      show(err instanceof Error ? err.message : "Gagal mengirim pengajuan.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-line bg-white p-5 shadow-card">
      <p className="flex items-center gap-2 text-sm font-medium text-ink">
        <CalendarClock className="h-4 w-4 text-brand" />
        Ubah jadwal atau batalkan
      </p>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        Ajukan jadwal pengganti atau pembatalan. Perubahan berlaku setelah studio menyetujui pengajuan.
      </p>
      {latest ? (
        <div className="mt-3 rounded-xl bg-paper px-3 py-2.5 text-xs text-ink-2">
          <p className="font-medium text-ink">
            {REQUEST_TYPE_LABEL[latest.type]} · {REQUEST_STATUS_LABEL[latest.status]}
          </p>
          {latest.type === "reschedule" && latest.requestedStartAt ? (
            <p className="mt-0.5">Jadwal pengganti: {formatDateTimeID(latest.requestedStartAt)} WITA</p>
          ) : null}
          {latest.adminNote ? <p className="mt-0.5">Catatan studio: {latest.adminNote}</p> : null}
        </div>
      ) : null}
      {hasPending ? null : type === null ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setType("reschedule")}>
            Ajukan ubah jadwal
          </Button>
          <Button size="sm" variant="outline" onClick={() => setType("cancel")}>
            Ajukan pembatalan
          </Button>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setType("reschedule")}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                type === "reschedule" ? "border-brand bg-brand-soft/40 text-ink" : "border-line bg-white text-muted"
              }`}
            >
              Ubah jadwal
            </button>
            <button
              type="button"
              onClick={() => setType("cancel")}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                type === "cancel" ? "border-brand bg-brand-soft/40 text-ink" : "border-line bg-white text-muted"
              }`}
            >
              Pembatalan
            </button>
          </div>
          {type === "reschedule" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Tanggal pengganti">
                <Input type="date" min={todayDateKey()} value={dateKey} onChange={(e) => setDateKey(e.target.value)} />
              </Field>
              <Field label="Jam pengganti (WITA)">
                <Input type="time" value={timeKey} onChange={(e) => setTimeKey(e.target.value)} />
              </Field>
            </div>
          ) : null}
          <Field label="Alasan">
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              maxLength={500}
              placeholder={type === "cancel" ? "Contoh: ada kegiatan mendadak." : "Contoh: bentrok dengan acara keluarga."}
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" loading={busy} onClick={submit} disabled={reason.trim().length < 3}>
              Kirim pengajuan
            </Button>
            <Button size="sm" variant="outline" onClick={() => setType(null)} disabled={busy}>
              Batal
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function BriefingCard({
  token,
  briefing,
  onDone,
}: {
  token: string;
  briefing: BookingBriefing | null;
  onDone: () => void;
}) {
  const { show } = useToast();
  const [theme, setTheme] = useState(briefing?.theme ?? "");
  const [skinCondition, setSkinCondition] = useState(briefing?.skinCondition ?? "");
  const [allergies, setAllergies] = useState(briefing?.allergies ?? "");
  const [outfit, setOutfit] = useState(briefing?.outfit ?? "");
  const [preferredLook, setPreferredLook] = useState(briefing?.preferredLook ?? "");
  const [notes, setNotes] = useState(briefing?.notes ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const existingUrls = briefing?.referenceUrls ?? [];

  const submit = async () => {
    setBusy(true);
    try {
      await backend.saveBookingBriefing(token, {
        theme: theme.trim(),
        skinCondition: skinCondition.trim(),
        allergies: allergies.trim(),
        outfit: outfit.trim(),
        preferredLook: preferredLook.trim(),
        notes: notes.trim(),
        referenceFiles: files.length > 0 ? files : undefined,
      });
      show("Briefing tersimpan. Terima kasih!", "success");
      setFiles([]);
      onDone();
    } catch (err) {
      show(err instanceof Error ? err.message : "Gagal menyimpan briefing.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-line bg-white p-5 shadow-card">
      <p className="flex items-center gap-2 text-sm font-medium text-ink">
        <ClipboardList className="h-4 w-4 text-brand" />
        Briefing klien
      </p>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        Isi kebutuhan tampilan dan unggah foto referensi (maksimal 4 foto, 5 MB per foto) agar persiapan hari H lebih
        pas.
      </p>
      <div className="mt-3 grid gap-3">
        <Field label="Tema acara">
          <Input value={theme} onChange={(e) => setTheme(e.target.value)} maxLength={200} placeholder="Contoh: Wisuda, adat, dinner" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Kondisi kulit">
            <Input value={skinCondition} onChange={(e) => setSkinCondition(e.target.value)} maxLength={500} placeholder="Contoh: kering, berminyak, berjerawat" />
          </Field>
          <Field label="Alergi atau sensitivitas">
            <Input value={allergies} onChange={(e) => setAllergies(e.target.value)} maxLength={500} placeholder="Contoh: alergi produk tertentu" />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Busana atau outfit">
            <Input value={outfit} onChange={(e) => setOutfit(e.target.value)} maxLength={300} placeholder="Contoh: kebaya, gaun, batik" />
          </Field>
          <Field label="Look yang diinginkan">
            <Input value={preferredLook} onChange={(e) => setPreferredLook(e.target.value)} maxLength={500} placeholder="Contoh: natural, bold, glowing" />
          </Field>
        </div>
        <Field label="Catatan tambahan">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={1000} placeholder="Hal lain yang perlu diketahui MUA" />
        </Field>
        <Field label="Foto referensi (opsional)">
          <input
            type="file"
            accept="image/webp,image/png,image/jpeg"
            multiple
            onChange={(e) => {
              const picked = Array.from(e.target.files ?? []).slice(0, 4);
              const invalid = picked.find((f) => !["image/webp", "image/png", "image/jpeg"].includes(f.type));
              if (invalid) {
                show("Format foto referensi harus WebP, JPG, atau PNG.", "error");
                e.target.value = "";
                return;
              }
              setFiles(picked);
            }}
            className="block w-full text-xs text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-brand-soft file:px-3 file:py-2 file:text-xs file:font-medium file:text-brand-deep"
          />
        </Field>
        {files.length > 0 ? (
          <p className="text-xs text-muted">
            {files.length} foto dipilih: {files.map((f) => f.name).join(", ")}
          </p>
        ) : null}
        {existingUrls.length > 0 ? (
          <div>
            <p className="text-xs font-medium text-muted">Foto referensi tersimpan</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {existingUrls.map((url, index) => (
                <a
                  key={`${url}-${index}`}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block h-16 w-16 overflow-hidden rounded-lg border border-line bg-paper"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt={`Referensi ${index + 1}`} className="h-full w-full object-cover" />
                </a>
              ))}
            </div>
          </div>
        ) : null}
      </div>
      <div className="mt-4">
        <Button size="sm" loading={busy} onClick={submit}>
          Simpan briefing
        </Button>
      </div>
    </div>
  );
}

function ProofUploadForm({
  token,
  paymentId,
  defaultAmount,
  waNumber,
  brandName,
  onDone,
}: {
  token: string;
  paymentId: string | null;
  defaultAmount: number;
  waNumber: string;
  brandName: string;
  onDone: () => void;
}) {
  const { show } = useToast();
  const [method, setMethod] = useState<PaymentMethod>("transfer");
  const [proofBlob, setProofBlob] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const pickFile = async (selected: File) => {
    const blob = await compressProof(selected);
    setProofBlob(blob);
    setPreview(URL.createObjectURL(blob));
  };

  const clearFile = () => {
    setProofBlob(null);
    setPreview(null);
  };

  const submit = async () => {
    if (!proofBlob && note.trim().length < 3) {
      show("Unggah foto bukti bayar atau tulis keterangan pembayaran.", "error");
      return;
    }
    setBusy(true);
    try {
      await backend.submitProof(token, paymentId, { method, proofFile: proofBlob, proofNote: note.trim() });
      show("Bukti pembayaran terkirim. Menunggu verifikasi studio.", "success");
      onDone();
    } catch (err) {
      show(err instanceof Error ? err.message : "Gagal mengirim bukti pembayaran.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-6 rounded-xl border border-line bg-paper p-4 sm:p-5">
      <p className="flex items-center gap-2 text-sm font-medium text-ink">
        <Upload className="h-4 w-4 text-brand" />
        Unggah bukti pembayaran
      </p>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        Nominal yang dibayar: <strong className="font-medium text-ink">{formatIDR(defaultAmount)}</strong>. Pastikan nominal
        sesuai agar verifikasi cepat.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {(["transfer", "qris"] as PaymentMethod[]).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMethod(m)}
            className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
              method === m ? "border-brand bg-brand-soft/40 text-ink" : "border-line bg-white text-muted hover:border-line-strong"
            }`}
          >
            {m === "transfer" ? <Landmark className="h-4 w-4" /> : <QrCode className="h-4 w-4" />}
            {PAYMENT_METHOD_LABEL[m]}
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <ImageDropzone
            label="Foto bukti bayar"
            value={preview}
            onFile={pickFile}
            onRemove={proofBlob ? clearFile : undefined}
            busy={busy}
            hint="Tarik foto ke sini atau klik untuk memilih · maks 15 MB"
            previewClassName="max-h-40 object-contain"
          />
          {proofBlob ? (
            <p className="mt-1.5 text-xs text-muted">Siap diunggah, {formatBytes(proofBlob.size)}.</p>
          ) : null}
        </div>
        <Field label="Keterangan (opsional)" hint="Contoh: Transfer BCA a.n. Salsabila, atau QRIS dari DANA.">
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Tulis nama pengirim / keterangan singkat"
            rows={4}
            maxLength={300}
          />
        </Field>
      </div>

      {!proofBlob ? (
        <p className="mt-2 text-xs text-muted">
          Tidak bisa unggah foto? Tulis keterangan pembayaran lalu kirim bukti ke studio via WhatsApp.
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button loading={busy} onClick={submit} disabled={!proofBlob && note.trim().length < 3}>
          Kirim bukti pembayaran
        </Button>
        {waNumber ? (
          <a
            href={waLink(waNumber, `Halo ${brandName}! Saya sudah melakukan pembayaran booking dan ingin mengirim bukti bayar via WhatsApp.`)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Button variant="outline" type="button">
              <WhatsAppIcon className="h-4 w-4 text-moss" />
              Kirim via WhatsApp
            </Button>
          </a>
        ) : null}
      </div>
    </div>
  );
}
