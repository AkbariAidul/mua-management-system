"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check as CheckIcon, Landmark, ReceiptText, RotateCcw, XCircle } from "lucide-react";
import { Badge, Button, Field, ImagePreview, Input, Modal, Select, Textarea, useAction } from "@/components/ui";
import { ImageDropzone } from "@/components/ImageDropzone";
import { backend } from "@/lib/data";
import { formatDateRangeLong, formatDateTimeID } from "@/lib/time";
import { compressProof } from "@/lib/image";
import { formatIDR } from "@/lib/utils";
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
  const [previewProof, setPreviewProof] = useState(false);

  useEffect(() => {
    if (!payment) return;
    setAccountId(payment.accountingAccountId || accounts.find((a) => a.isActive)?.id || "");
    setMethod(payment.method);
    setRejectMode(false);
    setReason("");
    setPreviewProof(false);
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
            <Button variant="ghost" className="text-danger hover:bg-danger-soft" onClick={() => setRejectMode(true)} disabled={busy !== null || !payment}>
              Tolak…
            </Button>
            <Button variant="primary" loading={busy === "verify"} onClick={verify} disabled={!payment}>
              <CheckIcon className="h-4 w-4" />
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
          <div className="grid gap-3 rounded-xl border border-line bg-paper p-4 sm:grid-cols-3">
            <div>
              <p className="text-xs font-medium text-muted">Nominal</p>
              <p className="mt-1 font-display text-2xl leading-none text-ink">{formatIDR(payment.amount)}</p>
              <p className="mt-1.5 text-xs text-muted">
                {payment.kind === "dp" ? "DP" : payment.kind === "settlement" ? "Pelunasan" : "Pembayaran lunas"} ·{" "}
                {METHOD_OPTIONS.find((m) => m.value === payment.method)?.label}
              </p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs font-medium text-muted">Booking</p>
              {booking ? (
                <>
                  <p className="mt-1 text-sm font-medium text-ink">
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
                <button
                  type="button"
                  onClick={() => setPreviewProof(true)}
                  aria-label={`Lihat bukti pembayaran ${booking?.code ?? ""}`}
                  className="block w-full cursor-zoom-in overflow-hidden rounded-xl border border-line bg-paper"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={payment.proofUrl} alt={`Bukti pembayaran ${booking?.code ?? ""}`} className="max-h-72 w-full object-contain" />
                </button>
              ) : (
                <div className="flex h-40 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line bg-paper text-center text-xs text-muted">
                  <ReceiptText className="h-5 w-5" />
                  Tidak ada foto bukti
                </div>
              )}
              {payment.proofUrl ? (
                <button
                  type="button"
                  onClick={() => setPreviewProof(true)}
                  className="mt-2 inline-block text-xs font-medium text-brand hover:underline"
                >
                  Lihat ukuran penuh
                </button>
              ) : null}
            </div>
            <div className="space-y-3 sm:col-span-3">
              <div className="rounded-2xl border border-line bg-white shadow-card p-3.5 text-xs leading-relaxed">
                <p className="font-medium text-ink">Keterangan dari klien</p>
                <p className="mt-1 text-muted">{payment.proofNote || "Tidak ada catatan"}</p>
                <p className="mt-2 text-xs text-muted">
                  Dibuat {formatDateTimeID(payment.createdAt)} · status saat ini:{" "}
                  <PaymentRecordBadge status={payment.status} />
                </p>
              </div>

              {!rejectMode ? (
                <>
                  <Field label="Uang masuk ke akun" hint="Pilih akun kas/bank sesuai tempat dana diterima.">
                    <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                      <option value="">Pilih akun</option>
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
                    <div className="rounded-xl border border-line bg-brand-soft/40 p-3.5 text-xs leading-relaxed text-ink-2">
                      <p className="font-medium text-ink">Jurnal otomatis saat diverifikasi</p>
                      <p className="mt-1 font-sans tabular-nums text-xs">
                        Dr {selectedAccount.name} {formatIDR(payment.amount)}
                      </p>
                      <p className="font-sans tabular-nums text-xs">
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
                <div className="rounded-xl border border-danger/25 bg-danger-soft p-4">
                  <p className="flex items-center gap-1.5 text-sm font-medium text-danger">
                    <AlertTriangle className="h-4 w-4" />
                    Tolak bukti pembayaran ini?
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-danger">
                    Klien akan melihat alasan penolakan dan bisa mengunggah ulang bukti. Slot ditahan kembali selama{" "}
                    {snapshot.settings.holdMinutes} menit bila belum ada pembayaran terverifikasi.
                  </p>
                  <Field label="Alasan penolakan" className="mt-3">
                    <Textarea
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Contoh: Nominal transfer kurang Rp 50.000, atau bukti tidak terbaca."
                      rows={3}
                      minLength={3}
                      maxLength={300}
                    />
                  </Field>
                  <p className="mt-2 text-xs text-danger">
                    Jangan verifikasi jika nominal atau bukti tidak sesuai. Tidak ada jurnal yang dibuat untuk penolakan.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      <ImagePreview
        open={previewProof}
        onClose={() => setPreviewProof(false)}
        src={payment?.proofUrl}
        alt={`Bukti pembayaran ${booking?.code ?? ""}`}
        label={`Bukti pembayaran ${booking?.code ?? ""}`.trim()}
      />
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
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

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
    setPreviewUrl(null);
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

  const pickFile = (selected: File) => {
    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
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
        <div className="rounded-xl border border-moss/25 bg-moss-soft p-4 text-sm font-medium text-moss">
          Booking ini sudah lunas. Tidak ada sisa tagihan yang perlu dicatat.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 rounded-xl border border-line bg-paper p-4 text-sm sm:grid-cols-3">
            <div>
              <p className="text-xs font-medium text-muted">Total tagihan</p>
              <p className="mt-1 font-medium text-ink">{formatIDR(booking.totalAmount)}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted">Sudah dibayar</p>
              <p className="mt-1 font-medium text-moss">{formatIDR(booking.amountPaid)}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted">Sisa tagihan</p>
              <p className="mt-1 font-medium text-danger">{formatIDR(outstanding)}</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nominal diterima (Rp)" hint={`Maksimal ${formatIDR(outstanding)}`}>
              <Input
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))}
                inputMode="numeric"
                pattern="[0-9]*"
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
              <option value="">Pilih akun</option>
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

          <ImageDropzone
            label="Lampiran bukti (opsional)"
            value={previewUrl}
            onFile={pickFile}
            onRemove={
              file
                ? () => {
                    setFile(null);
                    setPreviewUrl(null);
                  }
                : undefined
            }
            hint="Tarik foto bukti ke sini atau klik untuk memilih"
            recommended="Ukuran disarankan maksimal 1400 px lebar. Pastikan bukti terbaca jelas. Gambar tidak dipotong."
            previewClassName="max-h-48"
          />

          <div className="flex items-start gap-2.5 rounded-xl border border-line bg-brand-soft/40 px-4 py-3 text-xs leading-relaxed text-ink-2">
            <ReceiptText className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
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
  const accounts = snapshot ? cashAccounts(snapshot) : [];
  const [settlementMode, setSettlementMode] = useState<"receivable" | "settle">("receivable");
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>("transfer");
  const [settleAccountId, setSettleAccountId] = useState("");

  useEffect(() => {
    if (!bookingId) return;
    setSettlementMode("receivable");
    setSettleMethod("transfer");
    const bankAccountId = snapshot?.settings.bankAccounts.find((b) => b.isActive)?.accountingAccountId;
    setSettleAccountId(
      accounts.find((a) => a.id === bankAccountId && a.isActive)?.id ?? accounts.find((a) => a.isActive)?.id ?? "",
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingId]);

  const paidPart = booking ? Math.min(booking.amountPaid, booking.totalAmount) : 0;
  const unpaidPart = booking ? booking.totalAmount - paidPart : 0;
  const selectedCash = accounts.find((a) => a.id === settleAccountId) ?? null;
  const settling = unpaidPart > 0 && settlementMode === "settle";
  const canSubmit =
    Boolean(booking) &&
    booking?.status === "confirmed" &&
    Boolean(deposit && receivable && revenue) &&
    (!settling || Boolean(selectedCash));

  const submit = async () => {
    if (!booking || !canSubmit) return;
    await run(
      "complete",
      async () => {
        if (settling) {
          await backend.recordPayment(booking.id, {
            amount: unpaidPart,
            method: settleMethod,
            accountingAccountId: settleAccountId,
            proofNote: "Pelunasan saat jasa selesai",
          });
          try {
            await backend.completeBooking(booking.id);
          } catch {
            await reload();
            throw new Error("Pelunasan sudah tercatat. Selesaikan booking sekali lagi untuk mengakui pendapatan.");
          }
        } else {
          await backend.completeBooking(booking.id);
        }
        await reload();
        onClose();
      },
      settling
        ? "Booking selesai. Pelunasan sisa dicatat sebagai kas masuk dan pendapatan jasa sudah diakui."
        : "Booking ditandai selesai. Pendapatan jasa sudah diakui di jurnal.",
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
          <Button variant="primary" loading={busy === "complete"} onClick={submit} disabled={!canSubmit}>
            <CheckIcon className="h-4 w-4" />
            {settling ? "Selesai & Catat Pelunasan" : "Tandai Selesai"}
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

          {unpaidPart > 0 ? (
            <Field
              label="Status sisa pembayaran saat jasa selesai"
              hint="Pilih pelunasan langsung atau biarkan sisa menjadi piutang usaha."
            >
              <Select
                value={settlementMode}
                onChange={(e) => setSettlementMode(e.target.value as "receivable" | "settle")}
              >
                <option value="receivable">Belum dibayar, sisa jadi piutang usaha</option>
                <option value="settle">Lunas saat jasa selesai, catat kas masuk</option>
              </Select>
            </Field>
          ) : null}

          {settling ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Metode pelunasan">
                <Select value={settleMethod} onChange={(e) => setSettleMethod(e.target.value as PaymentMethod)}>
                  {METHOD_OPTIONS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Masuk ke akun kas/bank" hint={`Mencatat pelunasan ${formatIDR(unpaidPart)}.`}>
                <Select value={settleAccountId} onChange={(e) => setSettleAccountId(e.target.value)}>
                  <option value="">Pilih akun</option>
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.code} · {acc.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          ) : null}

          <div className="rounded-xl border border-line bg-ink p-4 font-sans tabular-nums text-xs leading-relaxed text-white/65">
            <p className="mb-2 font-sans text-xs font-medium text-white/60">
              {settling ? "Jurnal saat booking selesai" : "Jurnal pengakuan pendapatan"}
            </p>
            {settling && selectedCash ? (
              <>
                <p>Pelunasan sisa:</p>
                <p>
                  Dr {selectedCash.name} <span className="text-white">{formatIDR(unpaidPart)}</span>
                </p>
                <p>
                  Cr {deposit.name} <span className="text-white">{formatIDR(unpaidPart)}</span>
                </p>
                <p className="mt-2">Pengakuan pendapatan:</p>
                <p>
                  Dr {deposit.name} <span className="text-white">{formatIDR(booking.totalAmount)}</span>
                </p>
                <p>
                  Cr {revenue.name} <span className="text-white">{formatIDR(booking.totalAmount)}</span>
                </p>
              </>
            ) : settling ? (
              <p>Pilih akun kas/bank tujuan pelunasan untuk melihat jurnal.</p>
            ) : (
              <>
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
              </>
            )}
          </div>

          {unpaidPart > 0 && settling ? (
            selectedCash ? (
              <div className="rounded-xl border border-moss/25 bg-moss-soft px-4 py-3 text-xs leading-relaxed text-moss">
                Sisa <strong className="font-medium">{formatIDR(unpaidPart)}</strong> dicatat sebagai pelunasan kas masuk ke{" "}
                <strong className="font-medium">{selectedCash.name}</strong>. Setelah itu seluruh uang muka pelanggan{" "}
                {formatIDR(booking.totalAmount)} dipindahkan menjadi pendapatan.
              </div>
            ) : (
              <div className="rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-xs leading-relaxed text-danger">
                Pilih akun kas/bank tujuan pelunasan terlebih dahulu.
              </div>
            )
          ) : unpaidPart > 0 ? (
            <div className="rounded-xl border border-ochre/25 bg-ochre-soft px-4 py-3 text-xs leading-relaxed text-ochre">
              Masih ada sisa pembayaran <strong className="font-medium">{formatIDR(unpaidPart)}</strong>. Sisa ini tercatat
              sebagai piutang usaha. Setelah klien melunasi, catat lewat tombol <strong>Catat Pembayaran</strong>.
            </div>
          ) : (
            <div className="rounded-xl border border-moss/25 bg-moss-soft px-4 py-3 text-xs leading-relaxed text-moss">
              Booking sudah lunas. Seluruh uang muka pelanggan ({formatIDR(paidPart)}) akan dipindahkan menjadi pendapatan.
            </div>
          )}

          {booking.status !== "confirmed" ? (
            <div className="rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-xs text-danger">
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
        <div className="rounded-xl border border-danger/25 bg-danger-soft p-4 text-sm text-danger">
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
            <div className="rounded-xl border border-line bg-paper p-4">
              <p className="font-medium text-ink">Sudah ada pembayaran terverifikasi {formatIDR(paid)}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Pembayaran sebelum layanan selesai tercatat sebagai Uang Muka Pelanggan (liabilitas). Pilih apakah dana
                dikembalikan sekarang atau belum.
              </p>
              <div className="mt-3 space-y-2">
                <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-line bg-white shadow-card p-3">
                  <input type="radio" checked={refund} onChange={() => setRefund(true)} className="mt-0.5 accent-brand" />
                  <span>
                    <span className="block text-sm font-medium text-ink">Kembalikan dana ke klien</span>
                    <span className="mt-0.5 block text-xs text-muted">
                      Jurnal: Dr Uang Muka Pelanggan / Cr akun kas/bank sebesar {formatIDR(paid)}.
                    </span>
                  </span>
                </label>
                <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-line bg-white shadow-card p-3">
                  <input type="radio" checked={!refund} onChange={() => setRefund(false)} className="mt-0.5 accent-brand" />
                  <span>
                    <span className="block text-sm font-medium text-ink">Belum dikembalikan</span>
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
                    <option value="">Pilih akun</option>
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
    <button type="button" onClick={onOpen} className="flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-white shadow-card px-4 py-3 text-left transition hover:border-brand">
      <span className="flex items-center gap-2 text-sm font-medium text-ink">
        <RotateCcw className="h-4 w-4 text-brand" />
        {formatIDR(payment.amount)}
      </span>
      <Badge tone="sun">Perlu dicek</Badge>
    </button>
  );
}
