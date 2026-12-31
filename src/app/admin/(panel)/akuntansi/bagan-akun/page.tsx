"use client";

import { useMemo, useState } from "react";
import { Landmark, Lock, Pencil, Plus } from "lucide-react";
import { AccountingTabs } from "@/components/admin/AccountingTabs";
import { useAdmin } from "@/components/admin/AdminShell";
import { HintBanner } from "@/components/admin/AdminKit";
import { Badge, Button, Card, Field, Input, Modal, PageHeader, Select, useAction, useToast } from "@/components/ui";
import { backend } from "@/lib/data";
import { ACCOUNT_TYPE_LABEL, normalBalanceLabel } from "@/lib/accounting";
import type { Account, AccountInput, AccountType, NormalBalance } from "@/lib/types";

const TYPE_ORDER: AccountType[] = ["asset", "liability", "equity", "revenue", "expense"];
const NORMAL_DEFAULT: Record<AccountType, NormalBalance> = {
  asset: "debit",
  liability: "credit",
  equity: "credit",
  revenue: "credit",
  expense: "debit",
};

export default function ChartOfAccountsPage() {
  const { snapshot } = useAdmin();
  const [editing, setEditing] = useState<Account | "new" | null>(null);

  const grouped = useMemo(() => {
    const accounts = [...(snapshot?.accounts ?? [])].sort((a, b) => a.code.localeCompare(b.code));
    return TYPE_ORDER.map((type) => ({ type, accounts: accounts.filter((a) => a.type === type) }));
  }, [snapshot]);

  if (!snapshot) return null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Bagan akun"
        description="Daftar akun buku besar beserta tipe dan saldo normalnya. Akun sistem dipakai otomatis oleh transaksi booking dan pembayaran."
        actions={
          <Button size="sm" variant="primary" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" />
            Tambah akun
          </Button>
        }
      />
      <AccountingTabs />

      <HintBanner tone="sky">
        Akun bertanda <strong>Sistem</strong> (Kas, Bank, QRIS, Piutang Usaha, Uang Muka Pelanggan, Pendapatan Jasa,
        Modal) tidak bisa dinonaktifkan karena dipakai otomatis. Kamu tetap bisa mengganti nama atau kodenya. Akun kas
        ditandai ikon Kas dan dipakai sebagai sumber pilihan akun pembayaran.
      </HintBanner>

      <div className="space-y-4">
        {grouped.map((group) => (
          <Card key={group.type} className="overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-line/70 bg-paper px-4 py-3 sm:px-5">
              <h2 className="text-sm font-medium text-ink">
                {ACCOUNT_TYPE_LABEL[group.type]}
                <span className="ml-2 text-xs font-medium text-muted">
                  saldo normal {normalBalanceLabel(NORMAL_DEFAULT[group.type]).toLowerCase()}
                </span>
              </h2>
              <span className="text-xs font-medium text-muted">{group.accounts.length} akun</span>
            </div>
            {group.accounts.length === 0 ? (
              <p className="px-4 py-5 text-center text-xs text-muted">Belum ada akun pada kelompok ini.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[42rem] text-left text-sm">
                  <thead>
                    <tr className="border-b border-line/70 text-xs font-medium text-muted">
                      <th className="px-4 py-2.5 sm:px-5">Kode</th>
                      <th className="px-4 py-2.5">Nama akun</th>
                      <th className="px-4 py-2.5">Saldo normal</th>
                      <th className="px-4 py-2.5">Kas</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right sm:px-5">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/60">
                    {group.accounts.map((account) => (
                      <AccountRow key={account.id} account={account} onEdit={() => setEditing(account)} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        ))}
      </div>

      {editing ? (
        <AccountModal
          key={editing === "new" ? "new" : editing.id}
          account={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}

function AccountRow({ account, onEdit }: { account: Account; onEdit: () => void }) {
  const { reload } = useAdmin();
  const { busy, run } = useAction();
  const isSystem = Boolean(account.systemKey);

  return (
    <tr className={account.isActive ? "" : "text-muted"}>
      <td className="px-4 py-3 tabular-nums text-xs font-medium text-ink-2 sm:px-5">{account.code}</td>
      <td className="px-4 py-3">
        <span className="font-medium text-ink">{account.name}</span>
        {isSystem ? (
          <Badge tone="neutral" className="ml-2">
            <Lock className="h-3 w-3" />
            Sistem
          </Badge>
        ) : null}
      </td>
      <td className="px-4 py-3 text-xs">{normalBalanceLabel(account.normalBalance)}</td>
      <td className="px-4 py-3 text-xs">
        {account.isCash ? (
          <span className="inline-flex items-center gap-1 font-medium text-brand">
            <Landmark className="h-3.5 w-3.5" />
            Kas
          </span>
        ) : (
          <span className="text-muted">Bukan kas</span>
        )}
      </td>
      <td className="px-4 py-3">
        {isSystem ? (
          <Badge tone="mint">Aktif</Badge>
        ) : (
          <button
            type="button"
            disabled={busy === `toggle-${account.id}`}
            onClick={() =>
              run(
                `toggle-${account.id}`,
                async () => {
                  await backend.toggleAccount(account.id, !account.isActive);
                  await reload();
                },
                account.isActive ? "Akun dinonaktifkan." : "Akun diaktifkan kembali.",
              )
            }
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-60 ${
              account.isActive ? "bg-moss-soft text-moss hover:bg-moss-soft" : "bg-paper text-muted hover:bg-line"
            }`}
            title="Klik untuk mengubah status"
          >
            {account.isActive ? "Aktif" : "Nonaktif"}
          </button>
        )}
      </td>
      <td className="px-4 py-3 text-right sm:px-5">
        <Button size="sm" variant="outline" className="h-8 px-2.5 text-xs" onClick={onEdit}>
          <Pencil className="h-3 w-3" />
          Edit
        </Button>
      </td>
    </tr>
  );
}

function AccountModal({ account, onClose }: { account: Account | null; onClose: () => void }) {
  const { reload } = useAdmin();
  const { run } = useAction();
  const { show } = useToast();
  const isSystem = Boolean(account?.systemKey);
  const [code, setCode] = useState(account?.code ?? "");
  const [name, setName] = useState(account?.name ?? "");
  const [type, setType] = useState<AccountType>(account?.type ?? "expense");
  const [normal, setNormal] = useState<NormalBalance>(account?.normalBalance ?? "debit");
  const [normalTouched, setNormalTouched] = useState(Boolean(account));
  const [isCash, setIsCash] = useState(account?.isCash ?? false);

  const submit = async () => {
    const trimmedCode = code.trim();
    if (!/^\d{3,6}$/.test(trimmedCode)) {
      show("Kode akun harus 3 sampai 6 digit angka.", "error");
      return;
    }
    if (name.trim().length < 2) {
      show("Nama akun minimal 2 karakter.", "error");
      return;
    }
    if (isSystem && type !== account?.type) {
      show("Tipe akun sistem tidak bisa diubah.", "error");
      return;
    }
    const payload: AccountInput = {
      id: account?.id,
      code: trimmedCode,
      name: name.trim(),
      type,
      normalBalance: normal,
      isCash,
      isActive: account?.isActive ?? true,
    };
    await run(
      "saveAccount",
      async () => {
        await backend.saveAccount(payload);
        await reload();
        onClose();
        show(account ? "Akun diperbarui." : "Akun baru ditambahkan.", "success");
      },
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={account ? "Edit akun" : "Tambah akun"}
      description={isSystem ? "Akun sistem: tipe dan status aktif dikunci, nama dan kode tetap bisa dirapikan." : "Akun baru langsung tampil di bagan akun dan pilihan jurnal."}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button variant="primary" onClick={submit}>
            Simpan akun
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Kode akun" hint="3 sampai 6 digit angka, contoh: 6104 atau 6105">
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, ""))}
              placeholder="6104"
              inputMode="numeric"
              pattern="[0-9]{3,6}"
              minLength={3}
              maxLength={6}
            />
          </Field>
          <Field label="Nama akun">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Beban Transportasi"
              maxLength={80}
              minLength={2}
              required
            />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tipe akun">
            <Select
              value={type}
              disabled={isSystem}
              onChange={(e) => {
                const next = e.target.value as AccountType;
                setType(next);
                if (!normalTouched) setNormal(NORMAL_DEFAULT[next]);
              }}
            >
              {TYPE_ORDER.map((t) => (
                <option key={t} value={t}>
                  {ACCOUNT_TYPE_LABEL[t]} (saldo normal {normalBalanceLabel(NORMAL_DEFAULT[t]).toLowerCase()})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Saldo normal">
            <Select
              value={normal}
              disabled={isSystem}
              onChange={(e) => {
                setNormalTouched(true);
                setNormal(e.target.value as NormalBalance);
              }}
            >
              <option value="debit">Debit</option>
              <option value="credit">Kredit</option>
            </Select>
          </Field>
        </div>
        <label className={`flex items-start gap-2.5 rounded-2xl border border-line bg-white shadow-card p-3.5 ${isSystem ? "opacity-70" : "cursor-pointer"}`}>
          <input
            type="checkbox"
            checked={isCash}
            disabled={isSystem}
            onChange={(e) => setIsCash(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-brand"
          />
          <span>
            <span className="block text-sm font-medium text-ink">Akun kas / bank</span>
            <span className="mt-0.5 block text-xs leading-relaxed text-muted">
              Centang jika akun ini menampung uang tunai, bank, atau QRIS. Akun kas muncul sebagai pilihan “dibayar
              dari” dan “uang masuk ke akun” saat mencatat pembayaran atau beban.
            </span>
          </span>
        </label>
        {isSystem ? (
          <HintBanner tone="neutral">
            Akun sistem tidak bisa dinonaktifkan. Jika ingin berhenti memakai rekening tertentu, nonaktifkan rekening di
            menu Pengaturan → Rekening pembayaran; akun akuntansinya tetap tersedia untuk laporan.
          </HintBanner>
        ) : null}
      </div>
    </Modal>
  );
}
