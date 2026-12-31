"use client";

import { useMemo, useState } from "react";
import { Plus, ReceiptText, RotateCcw, Trash2 } from "lucide-react";
import { useAdmin } from "@/components/admin/AdminShell";
import { HintBanner, StatCard, TableShell } from "@/components/admin/AdminKit";
import { ImageDropzone } from "@/components/ImageDropzone";
import { Badge, Button, EmptyState, Field, ImagePreview, Input, Modal, PageHeader, Select, Textarea, useAction, useToast } from "@/components/ui";
import { backend } from "@/lib/data";
import { compressImage } from "@/lib/image";
import { formatDateID, formatDateTimeID, todayDateKey } from "@/lib/time";
import { formatBytes, formatIDR } from "@/lib/utils";
import type { Expense } from "@/lib/types";

export default function AdminExpensesPage() {
  const { snapshot, reload } = useAdmin();
  const { busy, run } = useAction();
  const [formOpen, setFormOpen] = useState(false);
  const [voiding, setVoiding] = useState<Expense | null>(null);
  const [previewReceipt, setPreviewReceipt] = useState<string | null>(null);

  const accountMap = useMemo(() => new Map((snapshot?.accounts ?? []).map((a) => [a.id, a])), [snapshot]);
  const journalMap = useMemo(() => new Map((snapshot?.journals ?? []).map((j) => [j.id, j])), [snapshot]);

  const expenses = useMemo(
    () => [...(snapshot?.expenses ?? [])].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [snapshot],
  );

  if (!snapshot) return null;

  const posted = expenses.filter((e) => e.status === "posted");
  const totalPosted = posted.reduce((sum, e) => sum + e.amount, 0);
  const voidedCount = expenses.filter((e) => e.status === "void").length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Beban operasional"
        description="Catat pengeluaran usaha. Setiap beban otomatis membuat jurnal: Dr akun beban / Cr kas atau bank."
        actions={
          <Button size="sm" variant="primary" onClick={() => setFormOpen(true)}>
            <Plus className="h-4 w-4" />
            Catat beban
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Total beban tercatat" value={formatIDR(totalPosted)} hint={`${posted.length} transaksi aktif`} icon={ReceiptText} tone="sun" />
        <StatCard label="Beban dibatalkan" value={voidedCount} hint="Dibatalkan dengan jurnal balik" icon={RotateCcw} tone="ink" />
        <StatCard label="Akun beban aktif" value={snapshot.accounts.filter((a) => a.type === "expense" && a.isActive).length} hint="Kelola di Bagan akun" icon={ReceiptText} tone="sky" />
      </div>

      {snapshot.accounts.filter((a) => a.type === "expense" && a.isActive).length === 0 ? (
        <HintBanner tone="rose">
          Belum ada akun beban aktif di bagan akun. Aktifkan atau tambahkan akun bertipe Beban di menu Akuntansi → Bagan
          Akun sebelum mencatat beban.
        </HintBanner>
      ) : null}

      {expenses.length === 0 ? (
        <EmptyState
          title="Belum ada beban tercatat"
          description="Catat pembelian alat makeup, produk habis pakai, transport, atau biaya operasional lain di sini."
          icon={<ReceiptText className="h-5 w-5" />}
          action={
            <Button size="sm" onClick={() => setFormOpen(true)}>
              <Plus className="h-4 w-4" />
              Catat beban
            </Button>
          }
        />
      ) : (
        <TableShell minWidth="min-w-[64rem]">
          <thead>
            <tr>
              <th>Tanggal</th>
              <th>Deskripsi</th>
              <th>Akun beban</th>
              <th>Sumber kas</th>
              <th>Nominal</th>
              <th>Jurnal</th>
              <th>Status</th>
              <th className="text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {expenses.map((expense) => {
              const journal = journalMap.get(expense.journalId);
              const expenseAccount = accountMap.get(expense.expenseAccountId);
              const paymentAccount = accountMap.get(expense.paymentAccountId);
              const isVoid = expense.status === "void";
              return (
                <tr key={expense.id} className={isVoid ? "opacity-70" : undefined}>
                  <td className="whitespace-nowrap text-xs text-ink-2">
                    <p className="font-medium">{formatDateID(expense.date)}</p>
                    <p className="mt-0.5 text-muted">{formatDateTimeID(expense.createdAt)}</p>
                  </td>
                  <td>
                    <div className="flex items-center gap-2.5">
                      {expense.receiptUrl ? (
                        <button
                          type="button"
                          onClick={() => setPreviewReceipt(expense.receiptUrl)}
                          aria-label="Lihat struk beban"
                          className="block h-10 w-10 shrink-0 cursor-zoom-in overflow-hidden rounded-lg border border-line bg-paper"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={expense.receiptUrl} alt="Struk beban" className="h-full w-full object-cover" />
                        </button>
                      ) : (
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-paper text-muted">
                          <ReceiptText className="h-4 w-4" />
                        </span>
                      )}
                      <p className={`max-w-[15rem] text-sm font-medium ${isVoid ? "text-muted line-through" : "text-ink"}`}>
                        {expense.description}
                      </p>
                    </div>
                  </td>
                  <td className="text-xs text-ink-2">
                    {expenseAccount ? `${expenseAccount.code} ${expenseAccount.name}` : "Tidak ditemukan"}
                  </td>
                  <td className="text-xs text-ink-2">
                    {paymentAccount ? `${paymentAccount.code} ${paymentAccount.name}` : "Tidak ditemukan"}
                  </td>
                  <td className="text-sm font-semibold whitespace-nowrap text-ink tabular-nums">
                    {formatIDR(expense.amount)}
                  </td>
                  <td className="text-xs whitespace-nowrap text-muted tabular-nums">{journal?.number ?? "Belum ada"}</td>
                  <td>{isVoid ? <Badge tone="rose">Dibatalkan</Badge> : <Badge tone="mint">Tercatat</Badge>}</td>
                  <td className="text-right">
                    {expense.status === "posted" ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-danger hover:bg-danger-soft"
                        onClick={() => setVoiding(expense)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Batalkan
                      </Button>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </TableShell>
      )}

      <ImagePreview
        open={Boolean(previewReceipt)}
        onClose={() => setPreviewReceipt(null)}
        src={previewReceipt}
        alt="Struk beban"
        label="Struk beban"
      />

      {formOpen ? (
        <ExpenseFormModal
          onClose={() => setFormOpen(false)}
          onSaved={async () => {
            setFormOpen(false);
            await reload();
          }}
        />
      ) : null}

      <Modal
        open={Boolean(voiding)}
        onClose={() => setVoiding(null)}
        title="Batalkan beban ini?"
        description={voiding?.description}
        footer={
          <>
            <Button variant="ghost" onClick={() => setVoiding(null)}>
              Kembali
            </Button>
            <Button
              variant="danger"
              loading={busy === "void"}
              onClick={async () => {
                if (!voiding) return;
                await run(
                  "void",
                  async () => {
                    await backend.voidExpense(voiding.id);
                    await reload();
                    setVoiding(null);
                  },
                  "Beban dibatalkan dengan jurnal balik.",
                );
              }}
            >
              Batalkan Beban
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-muted">
          Beban tidak dihapus. Sistem membuat jurnal balik bertanggal hari ini untuk membatalkan efeknya, sehingga jejak
          audit tetap utuh. Jika beban sudah tercatat di periode yang ditutup, jurnal balik masuk ke periode berjalan.
        </p>
      </Modal>
    </div>
  );
}

function ExpenseFormModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => Promise<void> }) {
  const { snapshot } = useAdmin();
  const { run } = useAction();
  const { show } = useToast();

  const expenseAccounts = useMemo(
    () => (snapshot?.accounts ?? []).filter((a) => a.type === "expense" && a.isActive).sort((a, b) => a.code.localeCompare(b.code)),
    [snapshot],
  );
  const paymentAccounts = useMemo(
    () => (snapshot?.accounts ?? []).filter((a) => a.isCash && a.isActive).sort((a, b) => a.code.localeCompare(b.code)),
    [snapshot],
  );

  const [date, setDate] = useState(todayDateKey());
  const [description, setDescription] = useState("");
  const [amountText, setAmountText] = useState("");
  const [expenseAccountId, setExpenseAccountId] = useState(expenseAccounts[0]?.id ?? "");
  const [paymentAccountId, setPaymentAccountId] = useState(paymentAccounts[0]?.id ?? "");
  const [file, setFile] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const amount = Math.round(Number(amountText.replace(/[^\d]/g, "")) || 0);

  const pickFile = async (selected: File) => {
    const blob = await compressImage(selected, { maxWidth: 1200, quality: 0.74 });
    setFile(blob);
    setPreviewUrl(URL.createObjectURL(blob));
  };

  const clearFile = () => {
    setFile(null);
    setPreviewUrl(null);
  };

  const submit = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      show("Tanggal beban tidak valid.", "error");
      return;
    }
    if (description.trim().length < 3) {
      show("Deskripsi beban minimal 3 karakter.", "error");
      return;
    }
    if (amount <= 0) {
      show("Nominal beban harus lebih dari Rp 0.", "error");
      return;
    }
    if (!expenseAccountId) {
      show("Pilih akun beban.", "error");
      return;
    }
    if (!paymentAccountId) {
      show("Pilih akun kas/bank pembayaran.", "error");
      return;
    }
    setUploading(true);
    try {
      await run(
        "save",
        async () => {
          await backend.createExpense({
            date,
            description: description.trim(),
            amount,
            expenseAccountId,
            paymentAccountId,
            receiptFile: file,
          });
          await onSaved();
          show("Beban tercatat dan jurnal otomatis dibuat.", "success");
        },
      );
    } finally {
      setUploading(false);
    }
  };

  const expenseAccount = expenseAccounts.find((a) => a.id === expenseAccountId);
  const paymentAccount = paymentAccounts.find((a) => a.id === paymentAccountId);

  return (
    <Modal
      open
      onClose={onClose}
      title="Catat beban operasional"
      description="Jurnal otomatis dibuat saat disimpan: Dr akun beban / Cr kas atau bank."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button variant="primary" onClick={submit} disabled={uploading}>
            <Plus className="h-4 w-4" />
            Simpan Beban
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tanggal beban">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Nominal (Rp)">
            <Input
              value={amountText}
              onChange={(e) => setAmountText(e.target.value.replace(/[^\d]/g, ""))}
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder="150000"
            />
          </Field>
        </div>

        <Field label="Deskripsi">
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Contoh: Beli palette eyeshadow dan setting spray"
            rows={2}
            minLength={3}
            maxLength={200}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Akun beban">
            <Select value={expenseAccountId} onChange={(e) => setExpenseAccountId(e.target.value)}>
              {expenseAccounts.length === 0 ? <option value="">Belum ada akun beban</option> : null}
              {expenseAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.code} · {acc.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Dibayar dari">
            <Select value={paymentAccountId} onChange={(e) => setPaymentAccountId(e.target.value)}>
              {paymentAccounts.length === 0 ? <option value="">Belum ada akun kas</option> : null}
              {paymentAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.code} · {acc.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {expenseAccount && paymentAccount && amount > 0 ? (
          <div className="rounded-xl border border-line bg-brand-soft/40 p-3.5 tabular-nums text-xs leading-relaxed text-ink-2">
            <p className="mb-1.5 font-sans text-xs font-medium text-brand-deep">Pratinjau jurnal</p>
            <p>Dr {expenseAccount.name} · {formatIDR(amount)}</p>
            <p>Cr {paymentAccount.name} · {formatIDR(amount)}</p>
          </div>
        ) : null}

        <div>
          <ImageDropzone
            label="Foto struk / bukti (opsional)"
            value={previewUrl}
            onFile={pickFile}
            onRemove={file ? clearFile : undefined}
            busy={uploading}
            hint="Tarik foto struk ke sini atau klik untuk memilih"
            recommended="Ukuran disarankan maksimal 1200 px lebar. Pastikan struk terbaca jelas. Gambar tidak dipotong."
            previewClassName="max-h-44"
          />
          {file ? <p className="mt-1 text-xs text-muted">{formatBytes(file.size)} siap diunggah saat beban disimpan.</p> : null}
        </div>
      </div>
    </Modal>
  );
}
