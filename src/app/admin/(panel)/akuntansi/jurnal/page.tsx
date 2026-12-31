"use client";

import { useMemo, useState } from "react";
import { ArrowLeftRight, BookOpenText, Lock, Plus, Search, Trash2 } from "lucide-react";
import { AccountingTabs } from "@/components/admin/AccountingTabs";
import { useAdmin } from "@/components/admin/AdminShell";
import { CsvButton, HintBanner, PeriodBar, ReportTableWrap, yearRange, type DateRange } from "@/components/admin/AdminKit";
import { Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select, useAction } from "@/components/ui";
import { backend } from "@/lib/data";
import {
  ACCOUNT_TYPE_LABEL,
  JOURNAL_SOURCE_LABEL,
  isPeriodClosed,
  reversedJournalIds,
  validateJournalLines,
} from "@/lib/accounting";
import { formatDateID, todayDateKey } from "@/lib/time";
import { formatIDR } from "@/lib/utils";
import type { Journal, JournalLine, JournalSource } from "@/lib/types";

const SOURCE_TONE: Record<JournalSource, "sky" | "sun" | "rose" | "neutral" | "violet" | "mint" | "ink"> = {
  payment: "mint",
  revenue: "sky",
  expense: "sun",
  manual: "violet",
  reversal: "rose",
  opening: "ink",
};

export default function GeneralJournalPage() {
  const { snapshot, reload } = useAdmin();
  const { busy, run } = useAction();
  const [range, setRange] = useState<DateRange>(() => yearRange());
  const [source, setSource] = useState<JournalSource | "all">("all");
  const [query, setQuery] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [reversing, setReversing] = useState<Journal | null>(null);

  const accountMap = useMemo(() => new Map((snapshot?.accounts ?? []).map((a) => [a.id, a])), [snapshot]);
  const reversed = useMemo(() => reversedJournalIds(snapshot?.journals ?? []), [snapshot]);
  const linesByJournal = useMemo(() => {
    const map = new Map<string, JournalLine[]>();
    for (const line of snapshot?.journalLines ?? []) {
      const list = map.get(line.journalId) ?? [];
      list.push(line);
      map.set(line.journalId, list);
    }
    return map;
  }, [snapshot]);

  const journals = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return [...(snapshot?.journals ?? [])]
      .filter((j) => j.date >= range.from && j.date <= range.to)
      .filter((j) => (source === "all" ? true : j.source === source))
      .filter((j) => {
        if (!needle) return true;
        if (
          j.number.toLowerCase().includes(needle) ||
          j.memo.toLowerCase().includes(needle) ||
          (j.createdBy ?? "").toLowerCase().includes(needle) ||
          JOURNAL_SOURCE_LABEL[j.source].toLowerCase().includes(needle)
        ) {
          return true;
        }
        return (linesByJournal.get(j.id) ?? []).some((line) => {
          const account = accountMap.get(line.accountId);
          return (
            line.memo.toLowerCase().includes(needle) ||
            (account?.code ?? "").toLowerCase().includes(needle) ||
            (account?.name ?? "").toLowerCase().includes(needle)
          );
        });
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number));
  }, [snapshot, range, source, query, linesByJournal, accountMap]);

  if (!snapshot) return null;

  const periodClosed = (date: string) => isPeriodClosed(date, snapshot.closedPeriods);
  const totalDebitAll = journals.reduce(
    (sum, j) => sum + (linesByJournal.get(j.id) ?? []).reduce((s, l) => s + l.debit, 0),
    0,
  );

  const exportRows = () => {
    const rows: Array<Array<string | number>> = [["Tanggal", "Nomor", "Sumber", "Keterangan", "Kode Akun", "Nama Akun", "Memo Baris", "Debit", "Kredit"]];
    for (const journal of journals) {
      for (const line of linesByJournal.get(journal.id) ?? []) {
        const account = accountMap.get(line.accountId);
        rows.push([
          journal.date,
          journal.number,
          JOURNAL_SOURCE_LABEL[journal.source],
          journal.memo,
          account?.code ?? "",
          account?.name ?? "",
          line.memo,
          line.debit,
          line.credit,
        ]);
      }
    }
    return rows;
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Jurnal umum"
        description="Semua jurnal otomatis dari pembayaran, pendapatan, beban, ditambah jurnal manual dan jurnal balik."
        actions={
          <>
            <CsvButton filename={`jurnal-umum-${range.from}-${range.to}.csv`} rows={exportRows} />
            <Button size="sm" variant="primary" onClick={() => setFormOpen(true)}>
              <Plus className="h-4 w-4" />
              Jurnal manual
            </Button>
          </>
        }
      />
      <AccountingTabs />

      <PeriodBar range={range} onChange={setRange}>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nomor, keterangan, akun, atau memo…"
            className="h-9 w-48 py-1.5 pl-8 text-xs"
            aria-label="Cari jurnal"
          />
        </div>
        <Select
          value={source}
          onChange={(e) => setSource(e.target.value as JournalSource | "all")}
          className="h-9 w-40 py-1.5 text-xs"
          aria-label="Filter sumber jurnal"
        >
          <option value="all">Semua sumber</option>
          {(Object.keys(JOURNAL_SOURCE_LABEL) as JournalSource[]).map((s) => (
            <option key={s} value={s}>
              {JOURNAL_SOURCE_LABEL[s]}
            </option>
          ))}
        </Select>
      </PeriodBar>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-muted">
        <span>
          {journals.length} jurnal · total debit {formatIDR(totalDebitAll)}
        </span>
        <span>Periode {formatDateID(range.from)} sampai {formatDateID(range.to)}</span>
      </div>

      {journals.length === 0 ? (
        <EmptyState
          title="Tidak ada jurnal pada filter ini"
          description="Ubah periode, sumber, atau kata kunci. Jurnal otomatis dibuat saat pembayaran diverifikasi, booking diselesaikan, atau beban dicatat."
          icon={<BookOpenText className="h-5 w-5" />}
        />
      ) : (
        <div className="space-y-3">
          {journals.map((journal) => {
            const lines = linesByJournal.get(journal.id) ?? [];
            const totalDebit = lines.reduce((s, l) => s + l.debit, 0);
            const totalCredit = lines.reduce((s, l) => s + l.credit, 0);
            const reversedBy = snapshot.journals.find((j) => j.reversalOf === journal.id);
            const isReversed = reversed.has(journal.id);
            const original = journal.reversalOf ? snapshot.journals.find((j) => j.id === journal.reversalOf) : null;
            const closed = periodClosed(journal.date);
            const canReverse = !isReversed && journal.source !== "reversal" && !closed;
            return (
              <Card key={journal.id} className="overflow-hidden">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tabular-nums text-xs font-medium text-ink">{journal.number}</span>
                      <Badge tone={SOURCE_TONE[journal.source]}>{JOURNAL_SOURCE_LABEL[journal.source]}</Badge>
                      {isReversed ? <Badge tone="rose">Sudah dibalik</Badge> : null}
                      {journal.source === "opening" ? <Badge tone="ink">Saldo awal</Badge> : null}
                      {journal.date === todayDateKey() ? <Badge tone="sky">Hari ini</Badge> : null}
                    </div>
                    <p className="mt-1.5 text-sm font-medium text-ink">{journal.memo}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      {formatDateID(journal.date)} · dibuat oleh {journal.createdBy || "sistem"}
                      {original ? ` · membalik ${original.number}` : ""}
                      {reversedBy ? ` · dibalik oleh ${reversedBy.number}` : ""}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!canReverse}
                    title={
                      isReversed
                        ? "Jurnal ini sudah punya jurnal balik"
                        : journal.source === "reversal"
                          ? "Jurnal balik tidak perlu dibalik lagi"
                          : closed
                            ? "Periode sudah ditutup"
                            : "Buat jurnal balik bertanggal hari ini"
                    }
                    onClick={() => setReversing(journal)}
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    Balik
                  </Button>
                </div>
                <ReportTableWrap>
                  <table className="data-table min-w-[40rem]">
                    <thead>
                      <tr>
                        <th>Akun</th>
                        <th>Keterangan baris</th>
                        <th className="text-right">Debit</th>
                        <th className="text-right">Kredit</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lines.map((line) => {
                        const account = accountMap.get(line.accountId);
                        return (
                          <tr key={line.id}>
                            <td>
                              <span className="tabular-nums text-xs font-medium text-muted">{account?.code ?? "?"}</span>{" "}
                              <span className="font-medium text-ink">{account?.name ?? "Akun tidak ditemukan"}</span>
                              {account ? (
                                <span className="ml-1.5 text-xs text-muted">({ACCOUNT_TYPE_LABEL[account.type]})</span>
                              ) : null}
                            </td>
                            <td className="text-xs text-muted">{line.memo || "Tanpa memo"}</td>
                            <td className="text-right tabular-nums text-xs font-medium text-ink">
                              {line.debit > 0 ? formatIDR(line.debit) : "0"}
                            </td>
                            <td className="text-right tabular-nums text-xs font-medium text-ink">
                              {line.credit > 0 ? formatIDR(line.credit) : "0"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-line bg-ink font-semibold text-white">
                        <td className="text-xs" colSpan={2}>
                          Total{totalDebit !== totalCredit ? " (tidak seimbang!)" : ""}
                        </td>
                        <td className="text-right tabular-nums text-xs">{formatIDR(totalDebit)}</td>
                        <td className="text-right tabular-nums text-xs">{formatIDR(totalCredit)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </ReportTableWrap>
              </Card>
            );
          })}
        </div>
      )}

      {formOpen ? (
        <ManualJournalModal
          onClose={() => setFormOpen(false)}
          onSaved={async () => {
            setFormOpen(false);
            await reload();
          }}
        />
      ) : null}

      <Modal
        open={Boolean(reversing)}
        onClose={() => setReversing(null)}
        title="Buat jurnal balik?"
        description={reversing ? `${reversing.number} · ${reversing.memo}` : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setReversing(null)}>
              Batal
            </Button>
            <Button
              variant="primary"
              loading={busy === "reverse"}
              onClick={async () => {
                if (!reversing) return;
                await run(
                  "reverse",
                  async () => {
                    await backend.reverseJournal(reversing.id);
                    await reload();
                    setReversing(null);
                  },
                  "Jurnal balik dibuat dan periode berjalan sudah disesuaikan.",
                );
              }}
            >
              <ArrowLeftRight className="h-4 w-4" />
              Buat Jurnal Balik
            </Button>
          </>
        }
      >
        {reversing ? (
          <div className="space-y-3 text-sm">
            <p className="leading-relaxed text-muted">
              Jurnal asli tidak dihapus. Sistem membuat jurnal baru bertanggal hari ini dengan posisi debit dan kredit
              ditukar, lalu menandai jurnal asli sebagai “sudah dibalik”.
            </p>
            <div className="rounded-xl border border-line bg-ink p-4 tabular-nums text-xs leading-relaxed text-white/65">
              {(linesByJournal.get(reversing.id) ?? []).map((line) => {
                const account = accountMap.get(line.accountId);
                return (
                  <div key={line.id} className="flex justify-between gap-4">
                    <span>
                      {line.credit > 0 ? "Dr" : "Cr"} {account?.name ?? "Akun"} {formatIDR(line.credit > 0 ? line.credit : line.debit)}
                    </span>
                  </div>
                );
              })}
            </div>
            <HintBanner tone="sun">
              Jurnal balik selalu bertanggal hari ini (WITA). Jika jurnal asli berada di periode yang sudah ditutup,
              koreksi masuk ke periode berjalan. Itulah cara yang benar.
            </HintBanner>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

interface DraftLine {
  key: number;
  accountId: string;
  debit: string;
  credit: string;
  memo: string;
}

let draftKey = 0;
function nextDraftLine(): DraftLine {
  draftKey += 1;
  return { key: draftKey, accountId: "", debit: "", credit: "", memo: "" };
}

function ManualJournalModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => Promise<void> }) {
  const { snapshot } = useAdmin();
  const { busy, run, show } = useAction();
  const [date, setDate] = useState(todayDateKey());
  const [memo, setMemo] = useState("");
  const [rows, setRows] = useState<DraftLine[]>(() => [nextDraftLine(), nextDraftLine()]);

  const accounts = useMemo(() => {
    const list = (snapshot?.accounts ?? []).filter((a) => a.isActive).sort((a, b) => a.code.localeCompare(b.code));
    // Keep inactive accounts visible only if referenced.
    return list;
  }, [snapshot]);

  const closed = snapshot ? isPeriodClosed(date, snapshot.closedPeriods) : false;

  const totals = useMemo(() => {
    let debit = 0;
    let credit = 0;
    for (const row of rows) {
      debit += Number(row.debit.replace(/[^\d]/g, "")) || 0;
      credit += Number(row.credit.replace(/[^\d]/g, "")) || 0;
    }
    return { debit, credit, diff: debit - credit };
  }, [rows]);

  const updateRow = (key: number, patch: Partial<DraftLine>) => {
    setRows((list) => list.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const submit = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      show("Tanggal jurnal tidak valid.", "error");
      return;
    }
    if (closed) {
      show(`Periode ${date.slice(0, 7)} sudah ditutup. Pilih tanggal di periode berjalan.`, "error");
      return;
    }
    if (memo.trim().length < 3) {
      show("Keterangan jurnal minimal 3 karakter.", "error");
      return;
    }
    const lines = rows.map((row) => ({
      accountId: row.accountId,
      debit: Number(row.debit.replace(/[^\d]/g, "")) || 0,
      credit: Number(row.credit.replace(/[^\d]/g, "")) || 0,
      memo: row.memo.trim(),
    }));
    let cleaned;
    try {
      cleaned = validateJournalLines(lines);
    } catch (err) {
      show(err instanceof Error ? err.message : "Jurnal tidak valid.", "error");
      return;
    }
    await run(
      "saveJournal",
      async () => {
        await backend.createManualJournal({ date, memo: memo.trim(), lines: cleaned });
        await onSaved();
        show("Jurnal manual disimpan.", "success");
      },
    );
  };

  const groupedAccounts = (["asset", "liability", "equity", "revenue", "expense"] as const).map((type) => ({
    type,
    accounts: accounts.filter((a) => a.type === type),
  }));

  return (
    <Modal
      open
      onClose={onClose}
      title="Jurnal manual"
      description="Untuk penyesuaian, penyusutan, koreksi, atau transaksi yang tidak tercatat otomatis. Total debit harus sama dengan total kredit."
      size="xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button
            variant="primary"
            loading={busy === "saveJournal"}
            onClick={submit}
            disabled={closed || totals.debit === 0 || totals.debit !== totals.credit}
          >
            <Plus className="h-4 w-4" />
            Simpan Jurnal
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Tanggal (WITA)">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Keterangan" className="sm:col-span-2">
            <Input
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="Contoh: Penyesuaian biaya listrik studio"
              minLength={3}
              maxLength={160}
            />
          </Field>
        </div>

        {closed ? (
          <HintBanner tone="rose">
            Periode {date.slice(0, 7)} sudah ditutup. Pilih tanggal di periode yang masih terbuka. Koreksi untuk periode
            tertutup dilakukan dengan jurnal balik di periode berjalan.
          </HintBanner>
        ) : null}

        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="label mb-0">Baris jurnal</p>
            <Button size="sm" variant="outline" onClick={() => setRows((list) => [...list, nextDraftLine()])}>
              <Plus className="h-3.5 w-3.5" />
              Tambah baris
            </Button>
          </div>
          <div className="space-y-2">
            {rows.map((row, index) => (
              <div key={row.key} className="grid gap-2 rounded-xl border border-line bg-paper p-3 sm:grid-cols-12">
                <div className="sm:col-span-4">
                  <Select
                    value={row.accountId}
                    onChange={(e) => updateRow(row.key, { accountId: e.target.value })}
                    aria-label={`Akun baris ${index + 1}`}
                  >
                    <option value="">Pilih akun</option>
                    {groupedAccounts.map((group) =>
                      group.accounts.length > 0 ? (
                        <optgroup key={group.type} label={ACCOUNT_TYPE_LABEL[group.type]}>
                          {group.accounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.code} · {acc.name}
                            </option>
                          ))}
                        </optgroup>
                      ) : null,
                    )}
                  </Select>
                </div>
                <div className="sm:col-span-3">
                  <Input
                    value={row.debit}
                    onChange={(e) => updateRow(row.key, { debit: e.target.value.replace(/[^\d]/g, ""), credit: "" })}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="Debit (Rp)"
                    aria-label={`Debit baris ${index + 1}`}
                    className="tabular-nums text-xs"
                  />
                </div>
                <div className="sm:col-span-3">
                  <Input
                    value={row.credit}
                    onChange={(e) => updateRow(row.key, { credit: e.target.value.replace(/[^\d]/g, ""), debit: "" })}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="Kredit (Rp)"
                    aria-label={`Kredit baris ${index + 1}`}
                    className="tabular-nums text-xs"
                  />
                </div>
                <div className="flex gap-1.5 sm:col-span-2">
                  <Input
                    value={row.memo}
                    onChange={(e) => updateRow(row.key, { memo: e.target.value })}
                    placeholder="Memo"
                    aria-label={`Memo baris ${index + 1}`}
                    maxLength={160}
                    className="text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setRows((list) => (list.length > 2 ? list.filter((r) => r.key !== row.key) : list))}
                    disabled={rows.length <= 2}
                    aria-label="Hapus baris"
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-muted transition hover:bg-danger-soft hover:text-danger disabled:opacity-30"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white shadow-card px-4 py-3 text-sm">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <span>
              <span className="text-xs text-muted">Total debit </span>
              <span className="tabular-nums font-medium text-ink">{formatIDR(totals.debit)}</span>
            </span>
            <span>
              <span className="text-xs text-muted">Total kredit </span>
              <span className="tabular-nums font-medium text-ink">{formatIDR(totals.credit)}</span>
            </span>
          </div>
          {totals.debit === 0 && totals.credit === 0 ? (
            <Badge tone="neutral">Isi nominal</Badge>
          ) : totals.diff === 0 ? (
            <Badge tone="mint">Seimbang</Badge>
          ) : (
            <Badge tone="rose">Selisih {formatIDR(Math.abs(totals.diff))}</Badge>
          )}
        </div>

        {snapshot && snapshot.closedPeriods.length > 0 ? (
          <p className="text-xs leading-relaxed text-muted">
            <Lock className="mr-1 inline h-3 w-3" />
            Periode ditutup: {snapshot.closedPeriods.map((p) => p.period).join(", ")}. Jurnal tidak bisa dibuat pada
            periode tersebut.
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
