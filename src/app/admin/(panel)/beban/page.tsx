"use client";

import { useMemo, useRef, useState } from "react";
import { Camera, Plus, ReceiptText, RotateCcw, Trash2, Upload } from "lucide-react";
import { useAdmin } from "@/components/admin/AdminShell";
import { HintBanner, StatCard, TableShell } from "@/components/admin/AdminKit";
import { Badge, Button, EmptyState, Field, Input, Modal, PageHeader, Select, Textarea, useAction, useToast } from "@/components/ui";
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
                        <a
                          href={expense.receiptUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-line bg-paper"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={expense.receiptUrl} alt="Struk beban" className="h-full w-full object-cover" />
                        </a>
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
                    {expenseAccount ? `${expenseAccount.code} ${expenseAccount.name}` : "—"}
                  </td>
                  <td className="text-xs text-ink-2">
                    {paymentAccount ? `${paymentAccount.code} ${paymentAccount.name}` : "—"}
                  </td>
                  <td className="text-sm font-semibold whitespace-nowrap text-ink tabular-nums">
                    {formatIDR(expense.amount)}
                  </td>
                  <td className="text-xs whitespace-nowrap text-muted tabular-nums">{journal?.number ?? "—"}</td>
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
                    ) : (
                      <span className="text-xs text-muted">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </TableShell>
      )}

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
  const fileRef = useRef<HTMLInputElement>(null);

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
  const [fileName, setFileName] = useState("struk.webp");
  const [fileInfo, setFileInfo] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const amount = Math.round(Number(amountText.replace(/[^\d]/g, "")) || 0);

  const pickFile = (selected: File | null) => {
    setFile(selected);
    if (selected?.name) setFileName(selected.name);
    setFileInfo(null);
    if (!selected) return;
    compressImage(selected, { maxWidth: 1200, quality: 0.74 })
      .then((blob) => {
        setFile(blob);
        setFileInfo(formatBytes(blob.size));
      })
      .catch((err: unknown) => {
        setFile(null);
        show(err instanceof Error ? err.message : "Gambar struk tidak valid.", "error");
        if (fileRef.current) fileRef.current.value = "";
      });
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
            <p>Dr {expenseAccount.name} — {formatIDR(amount)}</p>
            <p>Cr {paymentAccount.name} — {formatIDR(amount)}</p>
          </div>
        ) : null}

        <div>
          <p className="label">Foto struk / bukti (opsional)</p>
          <input
            ref={fileRef}
            id="expense-receipt"
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
          />
          <label
            htmlFor="expense-receipt"
            className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-dashed border-line bg-white px-4 py-3 text-xs font-medium text-ink-2 transition hover:border-brand"
          >
            {expenseFileIcon(file)}
            <span className="min-w-0 flex-1 truncate">
              {file ? `${fileName}${fileInfo ? ` · ${fileInfo} (WebP)` : ""}` : "Pilih foto struk (dikompres ke WebP)"}
            </span>
            {file ? <Camera className="h-4 w-4 shrink-0 text-muted" /> : <Upload className="h-4 w-4 shrink-0 text-muted" />}
          </label>
        </div>
      </div>
    </Modal>
  );
}

function expenseFileIcon(file: Blob | null) {
  return file ? <Camera className="h-4 w-4 shrink-0 text-brand" /> : <Upload className="h-4 w-4 shrink-0 text-brand" />;
}
