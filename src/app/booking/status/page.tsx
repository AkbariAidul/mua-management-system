"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  BadgeCheck,
  Banknote,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Info,
  Landmark,
  MessageCircle,
  QrCode,
  ReceiptText,
  Search,
  ShieldCheck,
  Upload,
  XCircle,
} from "lucide-react";
import { PublicShell, usePublicData } from "@/components/public/PublicShell";
import { Badge, Button, Card, CopyButton, Field, Input, LoadingBlock, Textarea, useToast } from "@/components/ui";
import { backend } from "@/lib/data";
import {
  BOOKING_STATUS_LABEL,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_LABEL,
} from "@/lib/booking";
import { formatDateID, formatDateRangeLong, formatDateTimeID, formatTimeRange, toTimeKey } from "@/lib/time";
import { compressProof } from "@/lib/image";
import { formatIDR, formatBytes, waLink } from "@/lib/utils";
import type { Booking, BookingWithPayments, Payment, PaymentMethod } from "@/lib/types";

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
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-sky-soft text-sky-deep">
        <Search className="h-5 w-5" />
      </div>
      <h1 className="mt-4 text-center font-display text-2xl font-semibold text-ink">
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
          className="flex-1"
        />
        <Button type="submit" variant="dark">
          Buka Status
          <ArrowRight className="h-4 w-4" />
        </Button>
      </form>
      {lastToken && lastToken !== token ? (
        <button
          type="button"
          onClick={() => router.replace(`/booking/status/?token=${encodeURIComponent(lastToken)}`)}
          className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-sky-deep hover:underline"
        >
          Buka booking terakhir di perangkat ini
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      ) : null}
      {!token ? (
        <p className="mt-5 border-t border-line/70 pt-4 text-center text-xs text-muted">
          Belum pernah booking?{" "}
          <Link href="/booking" className="font-bold text-ink underline decoration-sky decoration-2 underline-offset-2">
            Buat booking baru
          </Link>
        </p>
      ) : null}
    </Card>
  );

  if (!token) return <div className="mx-auto max-w-6xl px-4 pt-8 pb-4 sm:px-6 sm:pt-12">{tokenForm}</div>;

  if (loading && !payload) {
    return <LoadingBlock label="Memuat status booking…" />;
  }

  if (error && !payload) {
    return (
      <div className="mx-auto max-w-6xl px-4 pt-8 pb-4 sm:px-6 sm:pt-12">
        <Card className="mx-auto max-w-xl p-6 text-center">
          <XCircle className="mx-auto h-8 w-8 text-rose-500" />
          <p className="mt-3 font-bold text-ink">Gagal memuat booking</p>
          <p className="mt-1 text-sm text-muted">{error}</p>
          <Button className="mt-4" variant="dark" onClick={() => setReloadKey((k) => k + 1)}>
            Coba lagi
          </Button>
        </Card>
      </div>
    );
  }

  if (!payload) {
    return <div className="mx-auto max-w-6xl px-4 pt-8 pb-4 sm:px-6 sm:pt-12">{tokenForm}</div>;
  }

  const { booking, payments, settings } = payload;
  const waNumber = settings.whatsapp || publicData?.settings.whatsapp || "";
  return (
    <StatusContent
      key={booking.id + booking.updatedAt + payments.length + payments.map((p) => p.status + (p.verifiedAt ?? "")).join(",")}
      token={token}
      booking={booking}
      payments={payments}
      settings={settings}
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
  settings,
  waNumber,
  isNew,
  lastToken,
  onTokenSelect,
  onReload,
}: {
  token: string;
  booking: Booking;
  payments: Payment[];
  settings: BookingWithPayments["settings"];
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
  const remainingBill = Math.max(0, booking.totalAmount - booking.amountPaid);
  const showPayForm = needsPayment && holdActive && !pendingHasProof;
  const displayPayment = pendingPayment ?? rejected;
  const payAmount = pendingPayment?.amount ?? booking.amountDue;
  const isInactive = ["cancelled", "expired", "rejected"].includes(booking.status);

  const deadlineLabel = booking.holdExpiresAt ? toTimeKey(booking.holdExpiresAt) : "";

  const notifMessage = `Halo Aliyya MakeUp! Saya sudah transfer untuk booking ${booking.code} (${booking.serviceName}) sebesar ${formatIDR(pendingPayment?.amount ?? booking.amountDue)}. Bukti bayar sudah saya unggah di link status. Mohon dibantu verifikasi ya. Terima kasih!`;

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
      desc: verifiedPayments[0]?.verifiedAt ? formatDateTimeID(verifiedPayments[0].verifiedAt) : "Owner mengecek bukti bayarmu",
    },
    {
      key: "done",
      label: booking.status === "completed" ? "Layanan selesai" : "Sampai jumpa di hari-H",
      done: booking.status === "completed",
      desc: booking.completedAt ? formatDateTimeID(booking.completedAt) : "Datang sesuai jadwal yang dipilih",
    },
  ];
  const currentTimelineIndex = timeline.findIndex((t) => !t.done);

  return (
    <div className="mx-auto max-w-4xl px-4 pt-8 pb-4 sm:px-6 sm:pt-12">
      {isNew ? (
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-sm text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-bold">Booking berhasil dibuat!</p>
            <p className="mt-0.5 text-[0.82rem] leading-relaxed">
              Slot kamu ditahan sementara. Simpan link halaman ini dan selesaikan pembayaran sebelum batas waktu.
            </p>
          </div>
        </div>
      ) : null}

      {/* Header card */}
      <Card className="overflow-hidden">
        <div className="relative bg-ink px-5 py-6 text-white sm:px-7 sm:py-7">
          <div className="pointer-events-none absolute -top-16 -right-10 h-48 w-48 rounded-full bg-sky/25 blur-3xl" aria-hidden />
          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-[0.68rem] font-bold tracking-[0.2em] text-sky-200/80 uppercase">Status Booking</p>
              <h1 className="mt-2 font-display text-[1.8rem] leading-tight font-semibold sm:text-[2.1rem]">
                {booking.serviceName}
              </h1>
              <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-sky-100/80">
                <span className="rounded-lg bg-white/10 px-2 py-0.5 font-mono text-xs font-semibold tracking-wider text-white">
                  {booking.code}
                </span>
                <span>{booking.customerName}</span>
              </p>
            </div>
            <Badge tone={statusTone(booking.status)} className="px-3 py-1.5 text-xs">
              {BOOKING_STATUS_LABEL[booking.status]}
            </Badge>
          </div>
          <div className="relative mt-6 grid gap-3 rounded-2xl border border-white/10 bg-white/[0.06] p-4 text-sm sm:grid-cols-2">
            <div>
              <p className="text-[0.68rem] font-bold tracking-wider text-sky-200/70 uppercase">Tanggal & jam</p>
              <p className="mt-1 font-semibold">{formatDateRangeLong(booking.startAt, booking.endAt)}</p>
            </div>
            <div>
              <p className="text-[0.68rem] font-bold tracking-wider text-sky-200/70 uppercase">Durasi</p>
              <p className="mt-1 font-semibold">
                {booking.serviceMode === "hourly" ? `${booking.hours ?? 1} jam · tarif per jam` : "Paket sesi"}
              </p>
            </div>
          </div>
        </div>

        {/* Timeline or inactive notice */}
        <div className="border-b border-line/70 p-5 sm:p-7">
          {isInactive ? (
            <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-800">
              <XCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-bold">
                  {booking.status === "expired"
                    ? "Booking kedaluwarsa"
                    : booking.status === "cancelled"
                      ? "Booking dibatalkan"
                      : "Booking ditolak"}
                </p>
                <p className="mt-1 text-[0.82rem] leading-relaxed">
                  {booking.status === "expired"
                    ? "Batas waktu pembayaran sudah lewat sehingga slot dilepas. Silakan buat booking baru untuk mendapatkan jadwal lain."
                    : "Silakan hubungi owner via WhatsApp bila ada pertanyaan atau ingin menjadwalkan ulang."}
                </p>
                {rejected?.rejectionReason ? (
                  <p className="mt-2 rounded-xl bg-white/70 px-3 py-2 text-xs">Catatan owner: {rejected.rejectionReason}</p>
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
                        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold ${
                          isDone
                            ? "bg-sky text-ink"
                            : isCurrent
                              ? "bg-ink text-white ring-4 ring-sky-soft"
                              : "border border-line bg-white text-muted"
                        }`}
                      >
                        {isDone ? <Check className="h-4 w-4" strokeWidth={3} /> : index + 1}
                      </span>
                      {index < timeline.length - 1 ? (
                        <span className={`hidden h-0.5 flex-1 sm:ml-2 sm:block ${isDone ? "bg-sky" : "bg-line"}`} aria-hidden />
                      ) : null}
                    </div>
                    <div className="pb-1">
                      <p className={`text-sm font-bold ${isDone || isCurrent ? "text-ink" : "text-muted"}`}>{item.label}</p>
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
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/70 bg-sun-soft/60 px-5 py-3.5 sm:px-7">
            <p className="flex items-center gap-2 text-sm font-semibold text-[#7c4a03]">
              <Clock className="h-4 w-4" />
              Slot ditahan sementara. Sisa waktu:
            </p>
            <span className="rounded-xl bg-white px-3 py-1.5 font-mono text-base font-bold text-ink tabular-nums">
              {formatCountdown(remainingMs)}
            </span>
          </div>
        ) : null}
        {booking.status === "awaiting_verification" ? (
          <div className="flex flex-wrap items-center gap-2.5 border-b border-line/70 bg-sky-soft/60 px-5 py-3.5 text-sm font-semibold text-[#075985] sm:px-7">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            Bukti pembayaran sudah kami terima. Slot tetap ditahan sambil menunggu verifikasi owner.
          </div>
        ) : null}

        {/* Payment area */}
        <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-12">
          <div className="lg:col-span-7">
            {needsPayment && holdActive ? (
              <>
                <div className="flex items-end justify-between gap-4 rounded-2xl border border-sky/50 bg-sky-soft/40 px-4 py-4">
                  <div>
                    <p className="text-[0.68rem] font-bold tracking-wider text-[#075985] uppercase">
                      {pendingHasProof ? "Nominal yang dikirim" : "Yang perlu dibayar sekarang"}
                    </p>
                    <p className="mt-1 font-display text-[2rem] leading-none font-semibold text-ink">{formatIDR(payAmount)}</p>
                    <p className="mt-2 text-xs text-muted">
                      {booking.paymentOption === "dp"
                        ? `DP ${booking.dpPercent}% dari total ${formatIDR(booking.totalAmount)} · sisa ${formatIDR(Math.max(0, booking.totalAmount - payAmount))}`
                        : "Pembayaran lunas"}
                    </p>
                  </div>
                  <Badge tone="sun">{booking.paymentOption === "dp" ? "DP" : "Lunas"}</Badge>
                </div>

                {rejected && !pendingHasProof && !pendingPayment && booking.paymentStatus === "unpaid" ? (
                  <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      <strong className="font-bold">Bukti sebelumnya ditolak.</strong>{" "}
                      {rejected.rejectionReason || "Silakan unggah bukti pembayaran yang benar."}
                    </span>
                  </div>
                ) : null}

                {pendingHasProof && pendingPayment ? (
                  <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                    <div className="flex items-start gap-3">
                      {pendingPayment.proofUrl ? (
                        <a href={pendingPayment.proofUrl} target="_blank" rel="noopener noreferrer" className="block h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-emerald-200 bg-white">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={pendingPayment.proofUrl} alt="Pratinjau bukti pembayaran" className="h-full w-full object-cover" />
                        </a>
                      ) : (
                        <span className="grid h-16 w-16 shrink-0 place-items-center rounded-xl bg-white text-emerald-700">
                          <ReceiptText className="h-6 w-6" />
                        </span>
                      )}
                      <div className="min-w-0 text-sm">
                        <p className="flex items-center gap-1.5 font-bold text-emerald-900">
                          <CheckCircle2 className="h-4 w-4" />
                          Bukti pembayaran terkirim
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-emerald-800/80">
                          {PAYMENT_METHOD_LABEL[pendingPayment.method]} · {formatIDR(pendingPayment.amount)} · dikirim{" "}
                          {formatDateTimeID(pendingPayment.createdAt)}
                        </p>
                        {pendingPayment.proofNote ? (
                          <p className="mt-1 text-xs text-emerald-800/80">Catatan: {pendingPayment.proofNote}</p>
                        ) : null}
                      </div>
                    </div>
                    <p className="mt-3 border-t border-emerald-200/80 pt-3 text-xs leading-relaxed text-emerald-800/80">
                      Owner akan memverifikasi pembayaranmu. Halaman ini otomatis menampilkan status terbaru saat kamu
                      memuat ulang. Kamu juga bisa mengirim pesan konfirmasi via WhatsApp.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <a href={waLink(waNumber, notifMessage)} target="_blank" rel="noopener noreferrer">
                        <Button size="sm" variant="dark">
                          <MessageCircle className="h-4 w-4" />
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
                      onDone={onReload}
                    />
                  </>
                ) : null}
              </>
            ) : (
              <div className="rounded-2xl border border-line bg-ice/70 p-4">
                <p className="text-sm font-bold text-ink">Ringkasan pembayaran</p>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Total layanan</dt>
                    <dd className="font-semibold text-ink">{formatIDR(booking.totalAmount)}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Sudah dibayar (terverifikasi)</dt>
                    <dd className="font-semibold text-emerald-700">{formatIDR(booking.amountPaid)}</dd>
                  </div>
                  <div className="flex justify-between gap-3 border-t border-dashed border-line pt-2">
                    <dt className="text-muted">Sisa tagihan</dt>
                    <dd className="font-bold text-ink">{formatIDR(remainingBill)}</dd>
                  </div>
                </dl>
                {remainingBill === 0 ? (
                  <p className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-100/70 px-3 py-2 text-xs font-bold text-emerald-800">
                    <BadgeCheck className="h-4 w-4" />
                    Lunas — terima kasih! Tidak ada tagihan tersisa.
                  </p>
                ) : booking.status === "completed" ? (
                  <p className="mt-3 rounded-xl bg-sun-soft/70 px-3 py-2 text-xs leading-relaxed text-[#7c4a03]">
                    Masih ada sisa pembayaran {formatIDR(remainingBill)}. Owner akan menghubungimu via WhatsApp untuk
                    menyelesaikan pelunasan.
                  </p>
                ) : booking.status === "confirmed" ? (
                  <p className="mt-3 rounded-xl bg-sky-soft/70 px-3 py-2 text-xs leading-relaxed text-[#075985]">
                    Slotmu sudah terkonfirmasi. Sisa {formatIDR(remainingBill)} dibayarkan saat pelunasan sesuai
                    kesepakatan dengan owner.
                  </p>
                ) : null}
                {booking.status === "pending_payment" && !holdActive ? (
                  <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs leading-relaxed text-rose-700">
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
                    <div key={payment.id} className="flex items-center justify-between gap-3 rounded-2xl border border-line/80 bg-white px-3.5 py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        {payment.proofUrl ? (
                          <a href={payment.proofUrl} target="_blank" rel="noopener noreferrer" className="block h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-line bg-ice">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={payment.proofUrl} alt="Bukti pembayaran" className="h-full w-full object-cover" />
                          </a>
                        ) : (
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-ice text-muted">
                            <Banknote className="h-4 w-4" />
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-ink">
                            {formatIDR(payment.amount)}{" "}
                            <span className="text-xs font-medium text-muted">
                              · {payment.kind === "dp" ? "DP" : payment.kind === "settlement" ? "Pelunasan" : "Lunas"}
                            </span>
                          </p>
                          <p className="mt-0.5 truncate text-xs text-muted">
                            {PAYMENT_METHOD_LABEL[payment.method]} · {formatDateTimeID(payment.createdAt)}
                          </p>
                          {payment.status === "rejected" && payment.rejectionReason ? (
                            <p className="mt-0.5 text-xs text-rose-600">Ditolak: {payment.rejectionReason}</p>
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

          <aside className="space-y-4 lg:col-span-5">
            <div className="rounded-2xl border border-line/80 bg-white p-4">
              <p className="text-sm font-bold text-ink">Detail booking</p>
              <dl className="mt-3 space-y-2.5 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Nama</dt>
                  <dd className="text-right font-semibold text-ink">{booking.customerName}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">WhatsApp</dt>
                  <dd className="text-right font-semibold text-ink">{booking.customerPhone}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Status bayar</dt>
                  <dd className="text-right font-semibold text-ink">{PAYMENT_STATUS_LABEL[booking.paymentStatus]}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Dibuat</dt>
                  <dd className="text-right text-xs font-medium text-ink">{formatDateTimeID(booking.createdAt)}</dd>
                </div>
                {booking.notes ? (
                  <div className="border-t border-dashed border-line pt-2.5">
                    <dt className="text-xs font-bold text-muted">Catatan</dt>
                    <dd className="mt-1 text-xs leading-relaxed text-ink-2">{booking.notes}</dd>
                  </div>
                ) : null}
              </dl>
            </div>

            <div className="rounded-2xl border border-sky-200 bg-sky-soft/50 p-4">
              <p className="flex items-center gap-1.5 text-sm font-bold text-ink">
                <ShieldCheck className="h-4 w-4 text-sky-deep" />
                Simpan link status ini
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">
                Link ini adalah kunci untuk membuka status booking, mengunggah bukti, dan melihat hasil verifikasi. Jangan
                bagikan ke orang lain.
              </p>
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2">
                <span className="min-w-0 flex-1 truncate font-mono text-[0.7rem] text-muted">{statusUrl || `…/booking/status/?token=${token}`}</span>
                <CopyButton text={statusUrl} label="Salin link" />
              </div>
              {waNumber ? (
                <a href={waLink(waNumber, notifMessage)} target="_blank" rel="noopener noreferrer" className="mt-3 block">
                  <Button variant="outline" className="w-full justify-center">
                    <MessageCircle className="h-4 w-4 text-emerald-600" />
                    Hubungi owner via WhatsApp
                  </Button>
                </a>
              ) : null}
            </div>

            {lastToken && lastToken !== token ? (
              <button
                type="button"
                onClick={() => onTokenSelect(lastToken)}
                className="text-xs font-bold text-sky-deep hover:underline"
              >
                Buka booking terakhir di perangkat ini →
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setShowTokenForm((v) => !v)}
              className="block text-xs font-semibold text-muted underline decoration-dotted underline-offset-2 hover:text-ink"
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
                <Input value={tokenInput} onChange={(e) => setTokenInput(e.target.value)} placeholder="Tempel link booking lain" />
                <Button type="submit" size="sm" variant="dark">
                  Buka
                </Button>
              </form>
            ) : null}
          </aside>
        </div>
      </Card>

      <p className="mt-5 text-center text-xs text-muted">
        Butuh bantuan atau ingin menjadwalkan ulang?{" "}
        <a href={waLink(waNumber, `Halo Aliyya MakeUp! Saya mau tanya soal booking ${booking.code}.`)} target="_blank" rel="noopener noreferrer" className="font-bold text-ink underline decoration-sky decoration-2 underline-offset-2">
          Chat owner via WhatsApp
        </a>
      </p>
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
        <span className="inline-flex items-center gap-1.5 rounded-full bg-ice px-3 py-1.5 font-bold text-ink">
          <Info className="h-3.5 w-3.5 text-sky-deep" />
          Nominal: {formatIDR(amount)}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-ice px-3 py-1.5 font-bold text-ink">
          Berita transfer: {code}
        </span>
      </div>

      {!hasAny ? (
        <div className="mt-4 rounded-2xl border border-dashed border-line bg-ice p-4 text-sm text-muted">
          Info rekening dan QRIS belum diatur owner. Silakan hubungi owner via WhatsApp untuk instruksi pembayaran.
        </div>
      ) : (
        <div className="mt-4 grid gap-4">
          {settings.qrisImageUrl ? (
            <div className="flex flex-col gap-4 rounded-2xl border border-line/80 bg-white p-4 sm:flex-row sm:items-center">
              <div className="mx-auto w-40 shrink-0 overflow-hidden rounded-xl border border-line bg-white p-2 sm:mx-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={settings.qrisImageUrl} alt="Kode QRIS pembayaran Aliyya MakeUp" className="w-full rounded-lg" />
              </div>
              <div className="text-center sm:text-left">
                <p className="flex items-center justify-center gap-1.5 text-sm font-bold text-ink sm:justify-start">
                  <QrCode className="h-4 w-4 text-sky-deep" />
                  Scan QRIS
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-muted">
                  Buka aplikasi e-wallet atau mobile banking yang mendukung QRIS, scan kode di samping, lalu masukkan
                  nominal <strong className="font-bold text-ink">{formatIDR(amount)}</strong>.
                </p>
                <p className="mt-2 text-[0.7rem] text-muted">
                  Setelah bayar, simpan bukti transaksi lalu unggah di formulir bawah.
                </p>
              </div>
            </div>
          ) : null}

          {banks.length > 0 ? (
            <div className="space-y-2.5">
              {banks.map((bank) => (
                <div key={bank.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line/80 bg-white px-4 py-3.5">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-sky-soft text-sky-deep">
                      <Landmark className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-ink">
                        {bank.bankName} · <span className="font-mono tracking-wide">{bank.accountNumber}</span>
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

      <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-sun/70 bg-sun-soft/50 px-4 py-3 text-xs leading-relaxed text-[#7c4a03]">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          Sudah transfer atau scan QRIS? Unggah foto bukti transaksi di formulir di bawah, lalu konfirmasi via WhatsApp
          agar owner bisa segera memverifikasi.
          {waNumber ? (
            <>
              {" "}
              <a
                href={waLink(waNumber, `Halo Aliyya MakeUp! Saya sudah transfer untuk booking ${code} sebesar ${formatIDR(amount)}. Bukti bayar saya unggah di halaman status.`)}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold underline"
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

function ProofUploadForm({
  token,
  paymentId,
  defaultAmount,
  waNumber,
  onDone,
}: {
  token: string;
  paymentId: string | null;
  defaultAmount: number;
  waNumber: string;
  onDone: () => void;
}) {
  const { show } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [method, setMethod] = useState<PaymentMethod>("transfer");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [compressedInfo, setCompressedInfo] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const pickFile = (selected: File | null) => {
    if (preview) URL.revokeObjectURL(preview);
    setPreview(selected ? URL.createObjectURL(selected) : null);
    setFile(selected);
    setCompressedInfo(null);
    if (selected) {
      compressProof(selected)
        .then((blob) => setCompressedInfo(`Siap diunggah · ${formatBytes(blob.size)} (WebP)`))
        .catch((err: unknown) => {
          setFile(null);
          setPreview(null);
          show(err instanceof Error ? err.message : "Gambar tidak valid.", "error");
          if (fileRef.current) fileRef.current.value = "";
        });
    }
  };

  const submit = async () => {
    if (!file && note.trim().length < 3) {
      show("Unggah foto bukti bayar atau tulis keterangan pembayaran.", "error");
      return;
    }
    setBusy(true);
    try {
      let blob: Blob | null = null;
      if (file) blob = await compressProof(file);
      await backend.submitProof(token, paymentId, { method, proofFile: blob, proofNote: note.trim() });
      show("Bukti pembayaran terkirim. Menunggu verifikasi owner.", "success");
      onDone();
    } catch (err) {
      show(err instanceof Error ? err.message : "Gagal mengirim bukti pembayaran.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-6 rounded-2xl border border-line bg-ice/60 p-4 sm:p-5">
      <p className="flex items-center gap-2 text-sm font-bold text-ink">
        <Upload className="h-4 w-4 text-sky-deep" />
        Unggah bukti pembayaran
      </p>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        Nominal yang dibayar: <strong className="font-bold text-ink">{formatIDR(defaultAmount)}</strong>. Pastikan nominal
        sesuai agar verifikasi cepat.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {(["transfer", "qris"] as PaymentMethod[]).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMethod(m)}
            className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-bold transition ${
              method === m ? "border-sky bg-white text-ink ring-1 ring-sky" : "border-line bg-white/60 text-muted hover:border-sky/60"
            }`}
          >
            {m === "transfer" ? <Landmark className="h-4 w-4" /> : <QrCode className="h-4 w-4" />}
            {PAYMENT_METHOD_LABEL[m]}
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <p className="label">Foto bukti bayar</p>
          <input
            ref={fileRef}
            id="proof-file"
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
          />
          <label
            htmlFor="proof-file"
            className="flex min-h-[7.5rem] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-line bg-white px-4 py-4 text-center transition hover:border-sky hover:bg-sky-soft/30"
          >
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="Pratinjau bukti pembayaran" className="max-h-32 rounded-lg object-contain" />
            ) : (
              <>
                <Upload className="h-5 w-5 text-sky-deep" />
                <span className="text-sm font-bold text-ink">Ketuk untuk pilih gambar</span>
                <span className="text-xs text-muted">JPG / PNG / WebP · otomatis dikompres ke WebP</span>
              </>
            )}
          </label>
          {file ? (
            <p className="mt-1.5 text-xs text-muted">
              {file.name} · {compressedInfo ?? "Mengompres…"}
            </p>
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

      {!file ? (
        <p className="mt-2 text-xs text-muted">
          Tidak bisa unggah foto? Tulis keterangan pembayaran lalu kirim bukti ke owner via WhatsApp.
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button loading={busy} onClick={submit} disabled={!file && note.trim().length < 3}>
          Kirim Bukti Pembayaran
          <ArrowRight className="h-4 w-4" />
        </Button>
        {waNumber ? (
          <a
            href={waLink(waNumber, "Halo Aliyya MakeUp! Saya sudah melakukan pembayaran booking dan ingin mengirim bukti bayar via WhatsApp.")}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Button variant="outline" type="button">
              <MessageCircle className="h-4 w-4 text-emerald-600" />
              Kirim via WhatsApp
            </Button>
          </a>
        ) : null}
      </div>
    </div>
  );
}
