"use client";

import { useMemo, useState } from "react";
import { CalendarX2, ClipboardCheck, Info, Lock, LockKeyhole, RotateCcw } from "lucide-react";
import { AccountingTabs } from "@/components/admin/AccountingTabs";
import { useAdmin } from "@/components/admin/AdminShell";
import { HintBanner, ReportCard, ReportTableWrap } from "@/components/admin/AdminKit";
import { Badge, Button, Field, Modal, PageHeader, Select, useAction } from "@/components/ui";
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
        title="Tutup buku"
        description="Kunci periode akuntansi yang sudah selesai agar laporannya final. Hanya bulan sebelum bulan berjalan yang bisa ditutup."
      />
      <AccountingTabs />

      <HintBanner tone="sky">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Info className="h-4 w-4" /> Singkatnya
        </span>
        <span className="mt-1 block">
          Tutup buku di sini adalah <strong>penguncian periode</strong>: setelah periode ditutup, tidak ada jurnal
          otomatis maupun manual yang bisa dibuat dengan tanggal di dalam periode itu. Laba bersih periode tetap tampil
          di neraca sebagai bagian ekuitas (laba belum ditutup), jadi laporan tetap seimbang tanpa jurnal penutup
          rumit.
        </span>
      </HintBanner>

      <div className="grid gap-5 lg:grid-cols-12">
        <ReportCard
          className="lg:col-span-7"
          title="Tutup satu bulan"
          subtitle="Pilih periode yang sudah selesai. Bulan berjalan belum bisa ditutup sampai bulan berikutnya dimulai."
        >
          <div className="space-y-4 p-5 sm:p-6">
            <Field label="Pilih periode (bulan)">
              <Select value={candidate} onChange={(e) => setCandidate(e.target.value)} className="max-w-xs">
                {periodOptions.map((period) => {
                  const isClosed = isPeriodClosed(period, closed);
                  const isCurrent = period === current;
                  return (
                    <option key={period} value={period}>
                      {monthLabel(period)}
                      {isCurrent ? " (bulan berjalan)" : isClosed ? " (sudah ditutup)" : ""}
                    </option>
                  );
                })}
              </Select>
            </Field>
            <p className="text-xs text-muted">
              Bulan berjalan ({monthLabel(current)}) belum bisa ditutup sampai bulan berikutnya dimulai.
            </p>
          </div>

          <ReportTableWrap>
            <table className="data-table min-w-[32rem]">
              <thead>
                <tr>
                  <th>Ringkasan periode {monthLabel(candidate)}</th>
                  <th className="text-right">Nominal</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="font-medium text-ink">Pendapatan</td>
                  <td className="text-right tabular-nums text-xs font-medium text-ink">
                    {formatIDR(preview.income.totalRevenue)}
                  </td>
                </tr>
                <tr>
                  <td className="font-medium text-ink">Beban</td>
                  <td className="text-right tabular-nums text-xs font-medium text-ink">
                    {formatIDR(preview.income.totalExpense)}
                  </td>
                </tr>
                <tr className="bg-paper">
                  <td className="text-xs font-semibold text-ink">
                    {preview.income.netIncome >= 0 ? "Laba bersih" : "Rugi bersih"}
                  </td>
                  <td
                    className={`text-right tabular-nums text-xs font-semibold ${
                      preview.income.netIncome < 0 ? "text-danger" : "text-ink"
                    }`}
                  >
                    {formatIDR(preview.income.netIncome)}
                  </td>
                </tr>
              </tbody>
            </table>
          </ReportTableWrap>

          <div className="space-y-4 p-5 sm:p-6">
            <ul className="space-y-2 text-xs leading-relaxed text-ink-2">
              <li className="flex items-start gap-2">
                <ClipboardCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
                <span>
                  {preview.journalCount} jurnal tercatat pada periode {monthLabel(candidate)}. Total aset per akhir
                  periode {formatIDR(preview.bs.totalAssets)}.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <ClipboardCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
                <span>Sebelum menutup, pastikan semua pembayaran, pelunasan, beban, dan penyesuaian bulan itu sudah tercatat.</span>
              </li>
            </ul>

            {alreadyClosed ? (
              <div className="flex items-center gap-2 rounded-xl border border-moss/25 bg-moss-soft px-4 py-3 text-sm font-medium text-moss">
                <Lock className="h-4 w-4" />
                Periode {monthLabel(candidate)} sudah ditutup
              </div>
            ) : isFutureOrCurrent ? (
              <div className="flex items-center gap-2 rounded-xl border border-line bg-paper px-4 py-3 text-sm font-medium text-muted">
                <CalendarX2 className="h-4 w-4" />
                Bulan berjalan belum bisa ditutup
              </div>
            ) : (
              <Button variant="primary" onClick={() => setConfirming(true)}>
                <LockKeyhole className="h-4 w-4" />
                Tutup periode {monthLabel(candidate)}
              </Button>
            )}
          </div>
        </ReportCard>

        <div className="space-y-4 lg:col-span-5">
          <HintBanner tone="sky">
            <span className="font-medium">Aturan penting</span>
            <ul className="mt-1.5 list-disc space-y-1 pl-4">
              <li>
                <strong className="text-ink-2">Tidak bisa dibuka kembali.</strong> Pastikan periode sudah siap sebelum
                ditutup.
              </li>
              <li>
                <strong className="text-ink-2">Salah catat di periode tertutup?</strong> Buat jurnal balik atau jurnal
                koreksi di periode berjalan. Jurnal balik selalu bertanggal hari ini (WITA).
              </li>
              <li>Pembayaran yang diverifikasi hari ini selalu masuk jurnal bertanggal hari ini, bukan tanggal periode tertutup.</li>
              <li>Laporan periode tertutup akan menampilkan angka final yang tidak berubah lagi.</li>
            </ul>
          </HintBanner>

          <ReportCard
            title="Sudah ditutup"
            subtitle={`${closed.length} periode terkunci`}
          >
            <div className="px-5 pt-4">
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-2">
                <RotateCcw className="h-4 w-4 text-brand" />
                Riwayat penutupan periode
              </p>
            </div>
            <ReportTableWrap>
              <table className="data-table min-w-[30rem]">
                <thead>
                  <tr>
                    <th>Periode</th>
                    <th>Ditutup</th>
                    <th>Oleh</th>
                    <th className="text-right">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {closed.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="text-xs text-muted">
                        Belum ada periode ditutup. Tutup bulan pertama setelah pembukuannya rapi.
                      </td>
                    </tr>
                  ) : (
                    [...closed]
                      .sort((a, b) => b.period.localeCompare(a.period))
                      .map((item) => (
                        <tr key={item.period}>
                          <td className="font-medium text-ink">{monthLabel(item.period)}</td>
                          <td className="text-xs text-muted">{formatDateTimeID(item.closedAt)}</td>
                          <td className="text-xs text-muted">{item.closedBy || "Sistem"}</td>
                          <td className="text-right">
                            <Badge tone="ink">
                              <Lock className="h-3 w-3" />
                              Terkunci
                            </Badge>
                          </td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </ReportTableWrap>
          </ReportCard>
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
            <strong className="text-ink">{monthLabel(candidate)}</strong>. Kesalahan pada periode ini hanya bisa
            dikoreksi lewat jurnal balik atau jurnal koreksi di periode berjalan.
          </p>
          <p className="rounded-xl border border-ochre/25 bg-ochre-soft px-4 py-3 text-xs text-ochre">
            Pastikan semua transaksi {monthLabel(candidate)} sudah tercatat: pembayaran terverifikasi, pelunasan, beban,
            dan penyesuaian.
          </p>
        </div>
      </Modal>
    </div>
  );
}
