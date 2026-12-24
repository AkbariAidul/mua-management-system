"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Landmark, ReceiptText, RotateCcw, Upload, XCircle } from "lucide-react";
import { Badge, Button, Field, Input, Modal, Select, Textarea, useAction, useToast } from "@/components/ui";
import { backend } from "@/lib/data";
import { formatDateRangeLong, formatDateTimeID } from "@/lib/time";
import { compressProof } from "@/lib/image";
import { formatIDR, formatBytes } from "@/lib/utils";
import type { PaymentMethod } from "@/lib/types";
import { useAdmin } from "./AdminShell";
import { PaymentRecordBadge } from "./StatusBadges";

const METHOD_OPTIONS: Array<{ value: PaymentMethod; label: string }> = [
  { value: "transfer", label: "Transfer bank" },
  { value: "qris", label: "QRIS" },
  { value: "cash", label: "Tunai" },
];

function cashAccounts(snapshot: NonNullable<ReturnType<typeof useAdmin>["snapshot"]>) {
  return snapshot.accounts.filter((a) => a.isCash && a.isActive);
}

/* --------------------------- Payment review modal --------------------------- */

export function PaymentReviewModal({ paymentId, onClose }: { paymentId: string | null; onClose: () => void }) {
  const { snapshot, reload } = useAdmin();
  const { busy, run, show } = useAction();
  const payment = snapshot?.payments.find((p) => p.id === paymentId) ?? null;
  const booking = payment ? snapshot?.bookings.find((b) => b.id === payment.bookingId) ?? null : null;
  const accounts = snapshot ? cashAccounts(snapshot) : [];

  const [accountId, setAccountId] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("transfer");
  const [rejectMode, setRejectMode] = useState(false);
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!payment) return;
    setAccountId(payment.accountingAccountId || accounts.find((a) => a.isActive)?.id || "");
    setMethod(payment.method);
    setRejectMode(false);
    setReason("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paymentId]);

  if (!snapshot) return null;
  const isSettlement = payment ? payment.kind === "settlement" || booking?.status === "completed" : false;
  const depositAccount = snapshot.accounts.find((a) => a.systemKey === "customer_deposit");
  const arAccount = snapshot.accounts.find((a) => a.systemKey === "accounts_receivable");
  const selectedAccount = accounts.find((a) => a.id === accountId);
  const creditAccount = isSettlement ? arAccount : depositAccount;

  const verify = async () => {
    if (!payment) return;
    if (!selectedAccount) {
      show("Pilih akun kas/bank tujuan terlebih dahulu.", "error");
      return;
    }
    await run(
      "verify",
      async () => {
        await backend.verifyPayment(payment.id, { accountingAccountId: selectedAccount.id, method });
        if (booking && booking.status !== "completed") {
          try {
            const result = await backend.syncBookingCalendar(booking.id);
            if (result.status === "failed") {
              show(`Pembayaran terverifikasi, tetapi sinkron Google Calendar gagal: ${result.error ?? "tidak diketahui"}`, "info");
            }
          } catch {
            show("Pembayaran terverifikasi, tetapi sinkron Google Calendar gagal. Sinkronkan manual dari halaman Kalender.", "info");
          }
        }
        await reload();
        onClose();
      },
      "Pembayaran terverifikasi. Jurnal kas masuk sudah dibuat.",
    );
  };

  const reject = async () => {
    if (!payment) return;
    if (reason.trim().length < 3) {
      show("Tulis alasan penolakan minimal 3 karakter.", "error");
      return;
    }
    await run(
      "reject",
      async () => {
        await backend.rejectPayment(payment.id, reason);
        await reload();
        onClose();
      },
      "Pembayaran ditolak. Klien bisa mengunggah ulang bukti.",
    );
  };

  return (
    <Modal
      open={Boolean(paymentId)}
      onClose={onClose}
      title={rejectMode ? "Tolak pembayaran" : "Verifikasi pembayaran"}
      description={
        payment && booking
          ? `${booking.code} · ${booking.customerName} · ${payment.kind === "dp" ? "DP" : payment.kind === "settlement" ? "Pelunasan" : "Lunas"}`
          : undefined
      }
      size="lg"
      footer={
        rejectMode ? (
          <>
            <Button variant="ghost" onClick={() => setRejectMode(false)} disabled={busy !== null}>
              Kembali
            </Button>
            <Button variant="danger" loading={busy === "reject"} onClick={reject}>
              <XCircle className="h-4 w-4" />
              Tolak Pembayaran
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" className="text-rose-600 hover:bg-rose-50" onClick={() => setRejectMode(true)} disabled={busy !== null || !payment}>
              Tolak…
            </Button>
            <Button variant="primary" loading={busy === "verify"} onClick={verify} disabled={!payment}>
              <CheckCircle2 className="h-4 w-4" />
              Verifikasi Pembayaran
            </Button>
          </>
        )
      }
    >
      {!payment ? (
        <p className="text-sm text-muted">Pembayaran tidak ditemukan.</p>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 rounded-2xl border border-line bg-ice/70 p-4 sm:grid-cols-3">
            <div>
              <p className="text-[0.65rem] font-bold tracking-wider text-muted uppercase">Nominal</p>
              <p className="mt-1 font-display text-2xl leading-none font-semibold text-ink">{formatIDR(payment.amount)}</p>
              <p className="mt-1.5 text-xs text-muted">
                {payment.kind === "dp" ? "DP" : payment.kind === "settlement" ? "Pelunasan" : "Pembayaran lunas"} ·{" "}
                {METHOD_OPTIONS.find((m) => m.value === payment.method)?.label}
              </p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-[0.65rem] font-bold tracking-wider text-muted uppercase">Booking</p>
              {booking ? (
                <>
                  <p className="mt-1 text-sm font-bold text-ink">
                    {booking.serviceName} · {booking.customerName}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">{formatDateRangeLong(booking.startAt, booking.endAt)}</p>
                  <p className="mt-1 text-xs text-muted">
                    Total {formatIDR(booking.totalAmount)} · sudah dibayar {formatIDR(booking.amountPaid)} · status{" "}
                    {booking.status}
                  </p>
                </>
              ) : (
                <p className="mt-1 text-sm text-muted">Booking tidak ditemukan.</p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-5">
            <div className="sm:col-span-2">
              <p className="label">Bukti pembayaran</p>
              {payment.proofUrl ? (
                <a href={payment.proofUrl} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-2xl border border-line bg-ice">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={payment.proofUrl} alt={`Bukti pembayaran ${booking?.code ?? ""}`} className="max-h-72 w-full object-contain" />
                </a>
              ) : (
                <div className="flex h-40 flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-line bg-ice text-center text-xs text-muted">
                  <ReceiptText className="h-5 w-5" />
                  Tidak ada foto bukti
                </div>
              )}
              {payment.proofUrl ? (
                <a href={payment.proofUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs font-bold text-sky-deep hover:underline">
                  Buka ukuran penuh
                </a>
              ) : null}
            </div>
            <div className="space-y-3 sm:col-span-3">
              <div className="rounded-2xl border border-line bg-white p-3.5 text-xs leading-relaxed">
                <p className="font-bold text-ink">Keterangan dari klien</p>
                <p className="mt-1 text-muted">{payment.proofNote || "—"}</p>
                <p className="mt-2 text-[0.68rem] text-muted">
                  Dibuat {formatDateTimeID(payment.createdAt)} · status saat ini:{" "}
                  <PaymentRecordBadge status={payment.status} />
                </p>
              </div>

              {!rejectMode ? (
                <>
                  <Field label="Uang masuk ke akun" hint="Pilih akun kas/bank sesuai tempat dana diterima.">
                    <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                      <option value="">— Pilih akun —</option>
                      {accounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.code} · {acc.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Metode pembayaran">
                    <Select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
                      {METHOD_OPTIONS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  {selectedAccount && creditAccount ? (
                    <div className="rounded-2xl border border-sky-200 bg-sky-soft/50 p-3.5 text-xs leading-relaxed text-ink-2">
                      <p className="font-bold text-ink">Jurnal otomatis saat diverifikasi</p>
                      <p className="mt-1 font-mono text-[0.72rem]">
                        Dr {selectedAccount.name} {formatIDR(payment.amount)}
                      </p>
                      <p className="font-mono text-[0.72rem]">
                        Cr {creditAccount.name} {formatIDR(payment.amount)}
                      </p>
                      <p className="mt-2 text-muted">
                        {isSettlement
                          ? "Pelunasan mengurangi piutang usaha."
                          : "Pembayaran sebelum layanan selesai dicatat sebagai uang muka pelanggan (liabilitas). Pendapatan diakui saat booking diselesaikan."}
                      </p>
                    </div>
                  ) : null}
                </>
              ) : (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
                  <p className="flex items-center gap-1.5 text-sm font-bold text-rose-800">
                    <AlertTriangle className="h-4 w-4" />
                    Tolak bukti pembayaran ini?
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-rose-700">
                    Klien akan melihat alasan penolakan dan bisa mengunggah ulang bukti. Slot ditahan kembali selama{" "}
                    {snapshot.settings.holdMinutes} menit bila belum ada pembayaran terverifikasi.
                  </p>
                  <Field label="Alasan penolakan" className="mt-3">
                    <Textarea
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Contoh: Nominal transfer kurang Rp 50.000, atau bukti tidak terbaca."
                      rows={3}
                      maxLength={300}
                    />
                  </Field>
                  <p className="mt-2 text-[0.68rem] text-rose-700">
                    Jangan verifikasi jika nominal atau bukti tidak sesuai. Tidak ada jurnal yang dibuat untuk penolakan.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

/* ---------------------------- Record payment modal --------------------------- */

export function RecordPaymentModal({ bookingId, onClose }: { bookingId: string | null; onClose: () => void }) {
  const { snapshot, reload } = useAdmin();
  const { busy, run } = useAction();
  const booking = snapshot?.bookings.find((b) => b.id === bookingId) ?? null;
  const accounts = snapshot ? cashAccounts(snapshot) : [];
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("transfer");
  const [accountId, setAccountId] = useState("");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileInfo, setFileInfo] = useState<string | null>(null);

  useEffect(() => {
    if (!booking || !snapshot) return;
    const outstanding = Math.max(0, booking.totalAmount - booking.amountPaid);
    setAmount(String(outstanding));
    setMethod("transfer");
    const bankAccountId = snapshot.settings.bankAccounts.find((b) => b.isActive)?.accountingAccountId;
    const preferred = accounts.find((a) => a.id === bankAccountId && a.isActive)?.id ?? accounts.find((a) => a.isActive)?.id ?? "";
    setAccountId(preferred);
    setNote("");
    setFile(null);
    setFileInfo(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingId]);

  const accounted = booking?.status === "completed";
  const outstanding = booking ? Math.max(0, booking.totalAmount - booking.amountPaid) : 0;
  const parsedAmount = Number(amount.replace(/[^\d]/g, ""));
  const valid =
    !!booking &&
    outstanding > 0 &&
    Number.isInteger(parsedAmount) &&
    parsedAmount > 0 &&
    parsedAmount <= outstanding &&
    accounts.some((a) => a.id === accountId);

  const pickFile = (selected: File | null) => {
    setFile(selected);
    setFileInfo(null);
    if (selected) {
      compressProof(selected)
        .then((blob) => setFileInfo(formatBytes(blob.size)))
        .catch(() => {
          setFile(null);
          setFileInfo(null);
        });
    }
  };

  const submit = async () => {
    if (!booking || !valid) return;
    await run(
      "record",
      async () => {
        const proofFile = file ? await compressProof(file) : null;
        await backend.recordPayment(booking.id, {
          amount: parsedAmount,
          method,
          accountingAccountId: accountId,
          proofFile,
          proofNote: note,
        });
        await reload();
        onClose();
      },
      accounted
        ? "Pelunasan dicatat. Jurnal kas masuk dan pengurangan piutang sudah dibuat."
        : "Pembayaran dicatat. Jurnal kas masuk dan uang muka pelanggan sudah dibuat.",
    );
  };

  return (
    <Modal
      open={Boolean(bookingId)}
      onClose={onClose}
      title={accounted ? "Catat pelunasan" : "Catat pembayaran manual"}
      description={
        booking
          ? `${booking.code} · ${booking.customerName} · ${accounted ? "booking selesai" : "belum selesai"}`
          : undefined
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy !== null}>
            Batal
          </Button>
          <Button loading={busy === "record"} onClick={submit} disabled={!valid}>
            <Landmark className="h-4 w-4" />
            Catat Pembayaran
          </Button>
        </>
      }
    >
      {!booking ? (
        <p className="text-sm text-muted">Booking tidak ditemukan.</p>
      ) : outstanding === 0 ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">
          Booking ini sudah lunas. Tidak ada sisa tagihan yang perlu dicatat.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 rounded-2xl border border-line bg-ice/70 p-4 text-sm sm:grid-cols-3">
            <div>
              <p className="text-[0.65rem] font-bold tracking-wider text-muted uppercase">Total tagihan</p>
              <p className="mt-1 font-bold text-ink">{formatIDR(booking.totalAmount)}</p>
            </div>
            <div>
              <p className="text-[0.65rem] font-bold tracking-wider text-muted uppercase">Sudah dibayar</p>
              <p className="mt-1 font-bold text-emerald-700">{formatIDR(booking.amountPaid)}</p>
            </div>
            <div>
              <p className="text-[0.65rem] font-bold tracking-wider text-muted uppercase">Sisa tagihan</p>
              <p className="mt-1 font-bold text-rose-600">{formatIDR(outstanding)}</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nominal diterima (Rp)" hint={`Maksimal ${formatIDR(outstanding)}`}>
              <Input
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))}
                inputMode="numeric"
                placeholder="0"
              />
            </Field>
            <Field label="Metode pembayaran">
              <Select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
                {METHOD_OPTIONS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Masuk ke akun kas/bank" hint="Jurnal: Dr akun ini / Cr Uang Muka Pelanggan (atau Piutang Usaha bila booking sudah selesai).">
            <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              <option value="">— Pilih akun —</option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.code} · {acc.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Catatan (opsional)">
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Contoh: Tunai saat datang, transfer BCA" maxLength={300} />
          </Field>

          <div>
            <p className="label">Lampiran bukti (opsional)</p>
            <input id="record-proof" type="file" accept="image/*" className="sr-only" onChange={(e) => pickFile(e.target.files?.[0] ?? null)} />
            <label htmlFor="record-proof" className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-dashed border-line bg-white px-4 py-3 text-xs font-semibold text-ink-2 transition hover:border-sky">
              <Upload className="h-4 w-4 text-sky-deep" />
              {file ? `${file.name}${fileInfo ? ` · ${fileInfo}` : ""}` : "Pilih foto bukti (dikompres ke WebP)"}
            </label>
          </div>

          <div className="flex items-start gap-2.5 rounded-2xl border border-sky-200 bg-sky-soft/50 px-4 py-3 text-xs leading-relaxed text-ink-2">
            <ReceiptText className="mt-0.5 h-4 w-4 shrink-0 text-sky-deep" />
            <span>
              {accounted
                ? "Booking sudah selesai: pembayaran ini melunasi piutang usaha. Jurnal dibuat Dr kas/bank, Cr Piutang Usaha."
                : "Booking belum selesai: pembayaran dicatat sebagai uang muka pelanggan (liabilitas). Booking otomatis menjadi terkonfirmasi dan pendapatan diakui saat kamu menandai booking selesai."}
            </span>
          </div>
        </div>
      )}
    </Modal>
  );
}

/* --------------------------- Complete booking modal -------------------------- */

export function CompleteBookingModal({ bookingId, onClose }: { bookingId: string | null; onClose: () => void }) {
  const { snapshot, reload } = useAdmin();
  const { busy, run } = useAction();
  const booking = snapshot?.bookings.find((b) => b.id === bookingId) ?? null;
  const deposit = snapshot?.accounts.find((a) => a.systemKey === "customer_deposit");
  const receivable = snapshot?.accounts.find((a) => a.systemKey === "accounts_receivable");
  const revenue = snapshot?.accounts.find((a) => a.systemKey === "service_revenue");

  const paidPart = booking ? Math.min(booking.amountPaid, booking.totalAmount) : 0;
  const unpaidPart = booking ? booking.totalAmount - paidPart : 0;

  const submit = async () => {
    if (!booking) return;
    await run(
      "complete",
      async () => {
        await backend.completeBooking(booking.id);
        await reload();
        onClose();
      },
      "Booking ditandai selesai. Pendapatan jasa sudah diakui di jurnal.",
    );
  };

  return (
    <Modal
      open={Boolean(bookingId)}
      onClose={onClose}
      title="Selesaikan booking & akui pendapatan"
      description={booking ? `${booking.code} · ${booking.customerName} · ${booking.serviceName}` : undefined}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy !== null}>
            Batal
          </Button>
          <Button variant="dark" loading={busy === "complete"} onClick={submit} disabled={!booking || booking.status !== "confirmed"}>
            <CheckCircle2 className="h-4 w-4" />
            Tandai Selesai
          </Button>
        </>
      }
    >
      {!booking || !deposit || !receivable || !revenue ? (
        <p className="text-sm text-muted">Data booking atau akun sistem belum lengkap.</p>
      ) : (
        <div className="space-y-4 text-sm">
          <p className="leading-relaxed text-muted">
            Layanan sudah selesai dilakukan? Pendapatan sebesar total layanan akan diakui pada tanggal hari ini (WITA),
            bukan saat pembayaran diterima. Setelah selesai, booking tidak bisa dibatalkan; koreksi memakai jurnal balik.
          </p>
          <div className="rounded-2xl border border-line bg-ink p-4 font-mono text-xs leading-relaxed text-sky-100">
            <p className="mb-2 font-sans text-[0.68rem] font-bold tracking-wider text-sky-300 uppercase">Jurnal pengakuan pendapatan</p>
            {paidPart > 0 ? (
              <p>
                Dr {deposit.name} <span className="text-white">{formatIDR(paidPart)}</span>
              </p>
            ) : null}
            {unpaidPart > 0 ? (
              <p>
                Dr {receivable.name} <span className="text-white">{formatIDR(unpaidPart)}</span>
              </p>
            ) : null}
            <p>
              Cr {revenue.name} <span className="text-white">{formatIDR(booking.totalAmount)}</span>
            </p>
          </div>
          {unpaidPart > 0 ? (
            <div className="rounded-2xl border border-sun/70 bg-sun-soft/60 px-4 py-3 text-xs leading-relaxed text-[#7c4a03]">
              Masih ada sisa pembayaran <strong className="font-bold">{formatIDR(unpaidPart)}</strong>. Sisa ini tercatat
              sebagai piutang usaha. Setelah klien melunasi, catat lewat tombol <strong>Catat Pelunasan</strong>.
            </div>
          ) : (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs leading-relaxed text-emerald-800">
              Booking sudah lunas. Seluruh uang muka pelanggan ({formatIDR(paidPart)}) akan dipindahkan menjadi pendapatan.
            </div>
          )}
          {booking.status !== "confirmed" ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
              Hanya booking berstatus Terkonfirmasi yang bisa diselesaikan.
            </div>
          ) : null}
        </div>
      )}
    </Modal>
  );
}

/* ------------------------------ Cancel modal -------------------------------- */

export function CancelBookingModal({ bookingId, onClose }: { bookingId: string | null; onClose: () => void }) {
  const { snapshot, reload } = useAdmin();
  const { busy, run, show } = useAction();
  const booking = snapshot?.bookings.find((b) => b.id === bookingId) ?? null;
  const accounts = snapshot ? cashAccounts(snapshot) : [];
  const [refund, setRefund] = useState(false);
  const [accountId, setAccountId] = useState("");

  useEffect(() => {
    if (!booking || !snapshot) return;
    setRefund(false);
    const bankAccountId = snapshot.settings.bankAccounts.find((b) => b.isActive)?.accountingAccountId;
    setAccountId(accounts.find((a) => a.id === bankAccountId && a.isActive)?.id ?? accounts.find((a) => a.isActive)?.id ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingId]);

  const paid = booking?.amountPaid ?? 0;

  const submit = async () => {
    if (!booking) return;
    if (paid > 0 && refund && !accountId) {
      show("Pilih akun kas/bank untuk pengembalian dana.", "error");
      return;
    }
    await run(
      "cancel",
      async () => {
        await backend.cancelBooking(booking.id, { refundAccountId: paid > 0 && refund ? accountId : null });
        await reload();
        onClose();
      },
      "Booking dibatalkan.",
    );
  };

  return (
    <Modal
      open={Boolean(bookingId)}
      onClose={onClose}
      title="Batalkan booking"
      description={booking ? `${booking.code} · ${booking.customerName} · ${booking.serviceName}` : undefined}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy !== null}>
            Kembali
          </Button>
          <Button variant="danger" loading={busy === "cancel"} onClick={submit} disabled={!booking || booking.status === "completed"}>
            Batalkan Booking
          </Button>
        </>
      }
    >
      {!booking ? (
        <p className="text-sm text-muted">Booking tidak ditemukan.</p>
      ) : booking.status === "completed" ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          Booking yang sudah selesai tidak bisa dibatalkan karena pendapatan sudah diakui. Gunakan jurnal balik di menu
          Akuntansi bila perlu koreksi.
        </div>
      ) : (
        <div className="space-y-4 text-sm">
          <p className="leading-relaxed text-muted">
            Membatalkan booking akan melepas slot jadwal dan menolak bukti pembayaran yang masih menunggu verifikasi.
            Tindakan ini tidak bisa diurungkan.
          </p>
          {paid > 0 ? (
            <div className="rounded-2xl border border-line bg-ice/70 p-4">
              <p className="font-bold text-ink">Sudah ada pembayaran terverifikasi {formatIDR(paid)}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Pembayaran sebelum layanan selesai tercatat sebagai Uang Muka Pelanggan (liabilitas). Pilih apakah dana
                dikembalikan sekarang atau belum.
              </p>
              <div className="mt-3 space-y-2">
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-white p-3">
                  <input type="radio" checked={refund} onChange={() => setRefund(true)} className="mt-0.5 accent-sky-deep" />
                  <span>
                    <span className="block text-sm font-bold text-ink">Kembalikan dana ke klien</span>
                    <span className="mt-0.5 block text-xs text-muted">
                      Jurnal: Dr Uang Muka Pelanggan / Cr akun kas/bank sebesar {formatIDR(paid)}.
                    </span>
                  </span>
                </label>
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-white p-3">
                  <input type="radio" checked={!refund} onChange={() => setRefund(false)} className="mt-0.5 accent-sky-deep" />
                  <span>
                    <span className="block text-sm font-bold text-ink">Belum dikembalikan</span>
                    <span className="mt-0.5 block text-xs text-muted">
                      Dana tetap tercatat sebagai liabilitas Uang Muka Pelanggan sampai kamu refund atau membuat jurnal
                      manual.
                    </span>
                  </span>
                </label>
              </div>
              {refund ? (
                <Field label="Refund dari akun" className="mt-3">
                  <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                    <option value="">— Pilih akun —</option>
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.code} · {acc.name}
                      </option>
                    ))}
                  </Select>
                </Field>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
    </Modal>
  );
}

/* ---------------------------- Small shared pieces --------------------------- */

export function useBookingLookup() {
  const { snapshot } = useAdmin();
  return useMemo(() => new Map((snapshot?.bookings ?? []).map((b) => [b.id, b])), [snapshot]);
}

export function PaymentSummaryRow({ paymentId, onOpen }: { paymentId: string; onOpen: () => void }) {
  const { snapshot } = useAdmin();
  const payment = snapshot?.payments.find((p) => p.id === paymentId);
  if (!payment) return null;
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3 text-left transition hover:border-sky">
      <span className="flex items-center gap-2 text-sm font-bold text-ink">
        <RotateCcw className="h-4 w-4 text-sky-deep" />
        {formatIDR(payment.amount)}
      </span>
      <Badge tone="sun">Perlu dicek</Badge>
    </button>
  );
}
