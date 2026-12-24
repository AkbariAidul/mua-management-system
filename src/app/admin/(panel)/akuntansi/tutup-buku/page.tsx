"use client";

import { useMemo, useState } from "react";
import { CalendarX2, ClipboardCheck, Info, Lock, LockKeyhole, RotateCcw } from "lucide-react";
import { AccountingTabs } from "@/components/admin/AccountingTabs";
import { useAdmin } from "@/components/admin/AdminShell";
import { HintBanner } from "@/components/admin/AdminKit";
import { Badge, Button, Card, EmptyState, Modal, PageHeader, Select, useAction } from "@/components/ui";
import { backend } from "@/lib/data";
import { balanceSheet, currentPeriod, incomeStatement, isPeriodClosed } from "@/lib/accounting";
import { formatDateTimeID, monthLabel, previousPeriod } from "@/lib/time";
import { formatIDR } from "@/lib/utils";

export default function ClosingPage() {
  const { snapshot, reload } = useAdmin();
  const { busy, run } = useAction();
  const [candidate, setCandidate] = useState(() => previousPeriod(currentPeriod()));
  const [confirming, setConfirming] = useState(false);

  const current = currentPeriod();
  const closed = snapshot?.closedPeriods ?? [];

  const preview = useMemo(() => {
    if (!snapshot) return null;
    const daysInMonth = new Date(Date.UTC(Number(candidate.slice(0, 4)), Number(candidate.slice(5, 7)), 0)).getUTCDate();
    const from = `${candidate}-01`;
    const to = `${candidate}-${String(daysInMonth).padStart(2, "0")}`;
    const income = incomeStatement(snapshot.accounts, snapshot.journals, snapshot.journalLines, from, to);
    const bs = balanceSheet(snapshot.accounts, snapshot.journals, snapshot.journalLines, to);
    const journalCount = snapshot.journals.filter((j) => j.date >= from && j.date <= to).length;
    return { income, bs, journalCount };
  }, [snapshot, candidate]);

  if (!snapshot || !preview) return null;

  const alreadyClosed = isPeriodClosed(candidate, snapshot.closedPeriods);
  const isFutureOrCurrent = candidate >= current;
  const periodOptions = Array.from({ length: 12 }, (_, i) => {
    let period = current;
    for (let step = 0; step < i; step += 1) period = previousPeriod(period);
    return period;
  });

  const doClose = async () => {
    await run(
      "close",
      async () => {
        await backend.closePeriod(candidate);
        await reload();
        setConfirming(false);
      },
      `Periode ${candidate} ditutup. Tidak ada jurnal baru yang bisa diposting ke periode ini.`,
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tutup Buku"
        description="Kunci periode akuntansi yang sudah selesai agar laporannya final. Hanya bulan sebelum bulan berjalan yang bisa ditutup."
      />
      <AccountingTabs />

      <HintBanner tone="sky">
        <span className="inline-flex items-center gap-1.5 font-bold">
          <Info className="h-4 w-4" /> Singkatnya
        </span>
        <span className="mt-1 block">
          Tutup buku di sini adalah <strong>penguncian periode</strong>: setelah periode ditutup, tidak ada jurnal otomatis
          maupun manual yang bisa dibuat dengan tanggal di dalam periode itu. Laba bersih periode tetap tampil di neraca
          sebagai bagian ekuitas (laba belum ditutup), jadi laporan tetap seimbang tanpa jurnal penutup rumit.
        </span>
      </HintBanner>

      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="overflow-hidden lg:col-span-7">
          <div className="border-b border-line/70 px-5 py-4 sm:px-6">
            <p className="eyebrow">
              <LockKeyhole className="h-3.5 w-3.5" />
              Kunci periode
            </p>
            <h2 className="mt-1.5 font-display text-xl font-semibold text-ink">Tutup satu bulan</h2>
          </div>
          <div className="space-y-4 p-5 sm:p-6">
            <div>
              <p className="label">Pilih periode (bulan)</p>
              <Select value={candidate} onChange={(e) => setCandidate(e.target.value)} className="max-w-xs">
                {periodOptions.map((period) => {
                  const isClosed = isPeriodClosed(period, closed);
                  const isCurrent = period === current;
                  return (
                    <option key={period} value={period}>
                      {monthLabel(period)}
                      {isCurrent ? " (bulan berjalan)" : isClosed ? " — sudah ditutup" : ""}
                    </option>
                  );
                })}
              </Select>
              <p className="mt-1.5 text-xs text-muted">
                Bulan berjalan ({monthLabel(current)}) belum bisa ditutup sampai bulan berikutnya dimulai.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-line bg-ice/60 p-3.5">
                <p className="text-[0.66rem] font-bold tracking-wider text-muted uppercase">Pendapatan</p>
                <p className="mt-1 font-mono text-sm font-bold text-ink">{formatIDR(preview.income.totalRevenue)}</p>
              </div>
              <div className="rounded-2xl border border-line bg-ice/60 p-3.5">
                <p className="text-[0.66rem] font-bold tracking-wider text-muted uppercase">Beban</p>
                <p className="mt-1 font-mono text-sm font-bold text-ink">{formatIDR(preview.income.totalExpense)}</p>
              </div>
              <div className="rounded-2xl border border-line bg-ice/60 p-3.5">
                <p className="text-[0.66rem] font-bold tracking-wider text-muted uppercase">Laba bersih</p>
                <p className={`mt-1 font-mono text-sm font-bold ${preview.income.netIncome < 0 ? "text-rose-600" : "text-ink"}`}>
                  {formatIDR(preview.income.netIncome)}
                </p>
              </div>
            </div>

            <ul className="space-y-2 text-xs leading-relaxed text-ink-2">
              <li className="flex items-start gap-2">
                <ClipboardCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-deep" />
                <span>{preview.journalCount} jurnal tercatat pada periode {monthLabel(candidate)}. Total aset per akhir periode {formatIDR(preview.bs.totalAssets)}.</span>
              </li>
              <li className="flex items-start gap-2">
                <ClipboardCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-deep" />
                <span>Sebelum menutup, pastikan semua pembayaran, pelunasan, beban, dan penyesuaian bulan itu sudah tercatat.</span>
              </li>
            </ul>

            {alreadyClosed ? (
              <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800">
                <Lock className="h-4 w-4" />
                Periode {monthLabel(candidate)} sudah ditutup
              </div>
            ) : isFutureOrCurrent ? (
              <div className="flex items-center gap-2 rounded-2xl border border-line bg-ice px-4 py-3 text-sm font-semibold text-muted">
                <CalendarX2 className="h-4 w-4" />
                Bulan berjalan belum bisa ditutup
              </div>
            ) : (
              <Button variant="dark" onClick={() => setConfirming(true)}>
                <LockKeyhole className="h-4 w-4" />
                Tutup periode {monthLabel(candidate)}
              </Button>
            )}
          </div>
        </Card>

        <div className="space-y-4 lg:col-span-5">
          <Card className="p-5">
            <p className="text-sm font-bold text-ink">Aturan penting</p>
            <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-muted">
              <li>• <strong className="text-ink-2">Tidak bisa dibuka kembali.</strong> Pastikan periode benar-benar siap sebelum ditutup.</li>
              <li>• <strong className="text-ink-2">Salah catat di periode tertutup?</strong> Buat jurnal balik atau jurnal koreksi di periode berjalan. Jurnal balik selalu bertanggal hari ini (WITA).</li>
              <li>• Pembayaran yang diverifikasi hari ini selalu masuk jurnal bertanggal hari ini, bukan tanggal periode tertutup.</li>
              <li>• Laporan periode tertutup akan menampilkan angka final yang tidak berubah lagi.</li>
            </ul>
          </Card>

          <Card className="p-5">
            <p className="inline-flex items-center gap-1.5 text-sm font-bold text-ink">
              <RotateCcw className="h-4 w-4 text-sky-deep" />
              Sudah ditutup
            </p>
            {closed.length === 0 ? (
              <div className="mt-3">
                <EmptyState
                  title="Belum ada periode ditutup"
                  description="Tutup bulan pertama setelah pembukuannya rapi."
                  icon={<Lock className="h-5 w-5" />}
                />
              </div>
            ) : (
              <ul className="mt-3 divide-y divide-line/60">
                {[...closed]
                  .sort((a, b) => b.period.localeCompare(a.period))
                  .map((item) => (
                    <li key={item.period} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                      <span className="font-bold text-ink">{monthLabel(item.period)}</span>
                      <span className="text-right text-[0.7rem] text-muted">
                        {formatDateTimeID(item.closedAt)}
                        {item.closedBy ? (
                          <>
                            <span className="block">oleh {item.closedBy}</span>
                          </>
                        ) : null}
                      </span>
                      <Badge tone="ink">
                        <Lock className="h-3 w-3" />
                        Terkunci
                      </Badge>
                    </li>
                  ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`Tutup periode ${monthLabel(candidate)}?`}
        description="Tindakan ini tidak bisa dibatalkan."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(false)}>
              Batal
            </Button>
            <Button variant="danger" loading={busy === "close"} onClick={doClose}>
              <LockKeyhole className="h-4 w-4" />
              Ya, tutup periode
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm leading-relaxed text-ink-2">
          <p>
            Setelah ditutup, tidak ada jurnal otomatis atau manual yang bisa diposting ke periode{" "}
            <strong className="text-ink">{monthLabel(candidate)}</strong>. Kesalahan pada periode ini hanya bisa dikoreksi
            lewat jurnal balik atau jurnal koreksi di periode berjalan.
          </p>
          <p className="rounded-2xl border border-sun/70 bg-sun-soft/50 px-4 py-3 text-xs text-[#7c4a03]">
            Pastikan semua transaksi {monthLabel(candidate)} sudah tercatat: pembayaran terverifikasi, pelunasan, beban,
            dan penyesuaian.
          </p>
        </div>
      </Modal>
    </div>
  );
}
