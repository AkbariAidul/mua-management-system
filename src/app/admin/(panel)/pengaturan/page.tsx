"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Banknote,
  CalendarCog,
  Clock,
  CreditCard,
  ImagePlus,
  Plus,
  RotateCcw,
  Save,
  Settings,
  Trash2,
  Upload,
  UserRound,
} from "lucide-react";
import { useAdmin } from "@/components/admin/AdminShell";
import { HintBanner } from "@/components/admin/AdminKit";
import { Button, Card, Field, Input, Modal, PageHeader, Select, Textarea, useAction, useToast } from "@/components/ui";
import { backend } from "@/lib/data";
import { resetDemoData } from "@/lib/data/demo";
import { compressImage } from "@/lib/image";
import { formatBytes, formatIDR } from "@/lib/utils";
import {
  formatDateID,
  formatTimeRange,
  localDateTimeToIso,
  minutesFromTime,
  timeFromMinutes,
  toDateKey,
  toTimeKey,
  todayDateKey,
} from "@/lib/time";
import type { AdminSettings, BankAccount, TimeBlock, WeeklyHour } from "@/lib/types";

const DAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function AdminSettingsPage() {
  const { snapshot, reload } = useAdmin();
  const { busy, run } = useAction();
  const { show } = useToast();

  const [form, setForm] = useState<AdminSettings | null>(null);
  const [hours, setHours] = useState<WeeklyHour[] | null>(null);
  const [qrisUploading, setQrisUploading] = useState(false);
  const qrisRef = useRef<HTMLInputElement>(null);
  const [blockModal, setBlockModal] = useState<TimeBlock | "new" | null>(null);
  const [deletingBlock, setDeletingBlock] = useState<TimeBlock | null>(null);
  const [resetOpen, setResetOpen] = useState(false);

  useEffect(() => {
    if (!snapshot) return;
    setForm({ ...snapshot.settings, bankAccounts: snapshot.settings.bankAccounts.map((b) => ({ ...b })) });
    const sorted = [...snapshot.weeklyHours].sort((a, b) => a.weekday - b.weekday);
    setHours(sorted.length === 7 ? sorted.map((h) => ({ ...h })) : defaultHours());
  }, [snapshot]);

  const cashAccounts = useMemo(
    () =>
      (snapshot?.accounts ?? [])
        .filter((a) => a.isCash && a.type === "asset" && a.isActive)
        .sort((a, b) => a.code.localeCompare(b.code)),
    [snapshot],
  );

  if (!snapshot || !form || !hours) return null;

  const set = <K extends keyof AdminSettings>(key: K, value: AdminSettings[K]) =>
    setForm((f) => (f ? { ...f, [key]: value } : f));

  const updateBank = (id: string, patch: Partial<BankAccount>) =>
    set(
      "bankAccounts",
      form.bankAccounts.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    );

  const addBank = () =>
    set("bankAccounts", [
      ...form.bankAccounts,
      {
        id: newId(),
        bankName: "",
        accountNumber: "",
        accountHolder: "",
        accountingAccountId: cashAccounts[0]?.id ?? "",
        isActive: true,
        sortOrder: form.bankAccounts.length + 1,
      },
    ]);

  const removeBank = (id: string) =>
    set(
      "bankAccounts",
      form.bankAccounts.filter((b) => b.id !== id),
    );

  const uploadQris = async (file: File | null) => {
    if (!file) return;
    setQrisUploading(true);
    try {
      const blob = await compressImage(file, { maxWidth: 1000, quality: 0.82 });
      const url = await backend.uploadAsset("qris", blob);
      set("qrisImageUrl", url);
      show(`Gambar QRIS diunggah (${formatBytes(blob.size)}, WebP). Jangan lupa simpan pengaturan.`, "success");
    } catch (err) {
      show(err instanceof Error ? err.message : "Gagal mengunggah gambar QRIS.", "error");
    } finally {
      setQrisUploading(false);
      if (qrisRef.current) qrisRef.current.value = "";
    }
  };

  const saveAll = async () => {
    const dpPercent = Number(form.dpPercent);
    const holdMinutes = Number(form.holdMinutes);
    if (!form.brandName.trim()) {
      show("Nama brand wajib diisi.", "error");
      return;
    }
    if (!Number.isFinite(dpPercent) || dpPercent < 1 || dpPercent > 99) {
      show("Persentase DP harus 1 sampai 99.", "error");
      return;
    }
    if (!Number.isInteger(holdMinutes) || holdMinutes < 5 || holdMinutes > 1440) {
      show("Batas waktu pembayaran harus 5 sampai 1440 menit.", "error");
      return;
    }
    for (const bank of form.bankAccounts) {
      if (!bank.bankName.trim() || !bank.accountNumber.trim() || !bank.accountHolder.trim()) {
        show("Lengkapi nama bank, nomor rekening, dan nama pemilik rekening.", "error");
        return;
      }
      if (!bank.accountingAccountId) {
        show(`Pilih akun akuntansi untuk rekening ${bank.bankName || "bank"}.`, "error");
        return;
      }
    }
    for (const day of hours) {
      if (day.isOpen && minutesFromTime(day.openTime) >= minutesFromTime(day.closeTime)) {
        show(`Jam buka ${DAY_NAMES[day.weekday]} harus lebih awal dari jam tutup.`, "error");
        return;
      }
    }
    await run(
      "saveAll",
      async () => {
        await backend.saveSettings({
          ...form,
          brandName: form.brandName.trim(),
          dpEnabled: Boolean(form.dpEnabled),
          dpPercent: Math.round(dpPercent),
          holdMinutes: Math.round(holdMinutes),
          reminderMinutes: form.reminderMinutes,
          bankAccounts: form.bankAccounts.map((b, index) => ({
            ...b,
            bankName: b.bankName.trim(),
            accountNumber: b.accountNumber.trim(),
            accountHolder: b.accountHolder.trim(),
            sortOrder: Number(b.sortOrder) || index + 1,
          })),
        });
        await backend.saveWeeklyHours(
          hours.map((h) => ({ ...h, weekday: Number(h.weekday), isOpen: Boolean(h.isOpen) })),
        );
        await reload();
      },
      "Pengaturan dan jam operasional disimpan.",
    );
  };

  const updateHour = (weekday: number, patch: Partial<WeeklyHour>) =>
    setHours((list) => (list ? list.map((h) => (h.weekday === weekday ? { ...h, ...patch } : h)) : list));

  const blocks = [...snapshot.timeBlocks].sort((a, b) => a.startAt.localeCompare(b.startAt));

  return (
    <div className="space-y-5 pb-4">
      <PageHeader
        title="Pengaturan"
        description="Profil usaha, jam operasional, pembayaran, Google Calendar, dan blokir jadwal."
        actions={
          <Button size="sm" variant="dark" onClick={saveAll} loading={busy === "saveAll"}>
            <Save className="h-4 w-4" />
            Simpan semua
          </Button>
        }
      />

      <div className="rounded-3xl border border-line/80 bg-white p-1.5 shadow-[var(--shadow-card)]">
        <nav className="no-scrollbar flex gap-1 overflow-x-auto">
          {[
            { href: "#profil", label: "Profil & kontak" },
            { href: "#jam", label: "Jam operasional" },
            { href: "#pembayaran", label: "Pembayaran" },
            { href: "#blokir", label: "Blokir jadwal" },
            { href: "#google", label: "Google Calendar" },
            { href: "#lain", label: "Lain-lain" },
          ].map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="shrink-0 rounded-full px-3.5 py-2 text-xs font-bold text-ink-2 transition hover:bg-sky-soft hover:text-ink"
            >
              {item.label}
            </a>
          ))}
        </nav>
      </div>

      {/* Profil & kontak */}
      <Card id="profil" className="scroll-mt-24 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-sky-soft text-sky-deep">
            <UserRound className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-bold text-ink">Profil & kontak</h2>
            <p className="mt-0.5 text-xs text-muted">Tampil di halaman publik, footer, WhatsApp, dan invoice.</p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label="Nama brand">
            <Input value={form.brandName} onChange={(e) => set("brandName", e.target.value)} placeholder="Aliyya MakeUp" maxLength={60} />
          </Field>
          <Field label="Tagline">
            <Input value={form.tagline} onChange={(e) => set("tagline", e.target.value)} placeholder="Riasan yang membuatmu merasa jadi diri sendiri" maxLength={120} />
          </Field>
          <Field label="Nomor WhatsApp" hint="Format internasional tanpa tanda +, contoh 6281234567890">
            <Input value={form.whatsapp} onChange={(e) => set("whatsapp", e.target.value.replace(/[^\d]/g, ""))} placeholder="6281234567890" inputMode="tel" />
          </Field>
          <Field label="Email">
            <Input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} placeholder="halo@aliyyamakeup.id" />
          </Field>
          <Field label="Alamat studio (opsional)">
            <Input value={form.address} onChange={(e) => set("address", e.target.value)} placeholder="Jl. Contoh No. 1, Ruko 2" maxLength={160} />
          </Field>
          <Field label="Kota / area layanan">
            <Input value={form.city} onChange={(e) => set("city", e.target.value)} placeholder="Makassar" maxLength={60} />
          </Field>
          <Field label="Instagram" hint="Username tanpa @">
            <Input value={form.instagram} onChange={(e) => set("instagram", e.target.value.replace(/^@/, ""))} placeholder="aliyyamakeup" />
          </Field>
          <Field label="TikTok" hint="Username tanpa @">
            <Input value={form.tiktok} onChange={(e) => set("tiktok", e.target.value.replace(/^@/, ""))} placeholder="aliyyamakeup" />
          </Field>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="URL foto hero (beranda)">
            <Input value={form.heroImage} onChange={(e) => set("heroImage", e.target.value)} placeholder="/images/stock/hero-960.webp" />
          </Field>
          <Field label="URL foto tentang (about)">
            <Input value={form.aboutImage} onChange={(e) => set("aboutImage", e.target.value)} placeholder="/images/stock/about-960.webp" />
          </Field>
        </div>

        <Field label="Teks tentang Aliyya MakeUp" className="mt-4">
          <Textarea value={form.aboutText} onChange={(e) => set("aboutText", e.target.value)} rows={4} maxLength={800} />
        </Field>
      </Card>

      {/* Jam operasional */}
      <Card id="jam" className="scroll-mt-24 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-sun-soft text-[#b45309]">
            <Clock className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-bold text-ink">Jam operasional</h2>
            <p className="mt-0.5 text-xs text-muted">Waktu Indonesia Tengah (WITA, UTC+8). Slot booking hanya dibuat di dalam jam buka.</p>
          </div>
        </div>

        <div className="mt-5 space-y-2">
          {[1, 2, 3, 4, 5, 6, 0].map((weekday) => {
            const day = hours.find((h) => h.weekday === weekday) ?? { weekday, isOpen: false, openTime: "09:00", closeTime: "18:00" };
            return (
              <div key={weekday} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-ice/40 px-3.5 py-3">
                <label className="flex w-28 cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={day.isOpen}
                    onChange={(e) => updateHour(weekday, { isOpen: e.target.checked })}
                    className="h-4 w-4 accent-sky-deep"
                  />
                  <span className="text-sm font-bold text-ink">{DAY_NAMES[weekday]}</span>
                </label>
                {day.isOpen ? (
                  <div className="flex items-center gap-2">
                    <Input
                      type="time"
                      value={day.openTime}
                      onChange={(e) => e.target.value && updateHour(weekday, { openTime: e.target.value.slice(0, 5) })}
                      className="h-9 w-[7.2rem] py-1.5 text-xs"
                      aria-label={`Jam buka ${DAY_NAMES[weekday]}`}
                    />
                    <span className="text-xs text-muted">s.d.</span>
                    <Input
                      type="time"
                      value={day.closeTime}
                      onChange={(e) => e.target.value && updateHour(weekday, { closeTime: e.target.value.slice(0, 5) })}
                      className="h-9 w-[7.2rem] py-1.5 text-xs"
                      aria-label={`Jam tutup ${DAY_NAMES[weekday]}`}
                    />
                    <span className="text-[0.7rem] text-muted">WITA</span>
                  </div>
                ) : (
                  <span className="text-xs font-semibold text-muted">Tutup</span>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      {/* Pembayaran */}
      <Card id="pembayaran" className="scroll-mt-24 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-emerald-50 text-emerald-700">
            <CreditCard className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-bold text-ink">Pembayaran manual</h2>
            <p className="mt-0.5 text-xs text-muted">
              Tanpa payment gateway. Klien membayar penuh atau DP lalu mengunggah bukti bayar untuk diverifikasi.
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-line bg-white p-3.5">
            <input
              type="checkbox"
              checked={form.dpEnabled}
              onChange={(e) => set("dpEnabled", e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-sky-deep"
            />
            <span>
              <span className="block text-sm font-bold text-ink">Izinkan DP</span>
              <span className="mt-0.5 block text-xs text-muted">Klien bisa memilih bayar sebagian di awal.</span>
            </span>
          </label>
          <Field label="Persentase DP (%)" hint="1–99">
            <Input
              type="number"
              min={1}
              max={99}
              value={form.dpPercent}
              onChange={(e) => set("dpPercent", Number(e.target.value) || 0)}
              className="h-11"
            />
          </Field>
          <Field label="Batas waktu bayar (menit)" hint="5–1440. Slot ditahan selama klien belum upload bukti.">
            <Input
              type="number"
              min={5}
              max={1440}
              value={form.holdMinutes}
              onChange={(e) => set("holdMinutes", Number(e.target.value) || 0)}
              className="h-11"
            />
          </Field>
        </div>

        <div className="mt-5">
          <p className="label">Gambar QRIS statis</p>
          <div className="flex flex-col gap-4 rounded-2xl border border-line bg-ice/50 p-4 sm:flex-row">
            {form.qrisImageUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={form.qrisImageUrl}
                alt="Pratinjau QRIS"
                className="h-36 w-36 shrink-0 self-start rounded-2xl border border-line bg-white object-contain p-1.5"
              />
            ) : (
              <div className="grid h-36 w-36 shrink-0 place-items-center self-start rounded-2xl border border-dashed border-line bg-white text-xs text-muted">
                Belum ada QRIS
              </div>
            )}
            <div className="min-w-0 flex-1 space-y-2.5">
              <Input
                value={form.qrisImageUrl}
                onChange={(e) => set("qrisImageUrl", e.target.value)}
                placeholder="/images/demo/qris-sample.webp atau https://…"
                aria-label="URL gambar QRIS"
              />
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={qrisRef}
                  id="qris-file"
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => uploadQris(e.target.files?.[0] ?? null)}
                />
                <label
                  htmlFor="qris-file"
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-xs font-bold text-ink transition hover:border-sky"
                >
                  {qrisUploading ? <Upload className="h-3.5 w-3.5 animate-pulse" /> : <ImagePlus className="h-3.5 w-3.5 text-sky-deep" />}
                  {qrisUploading ? "Mengunggah…" : "Unggah gambar QRIS (WebP)"}
                </label>
                <span className="text-[0.7rem] text-muted">Ganti gambar contoh dengan QRIS asli sebelum menerima pembayaran.</span>
              </div>
              <p className="text-[0.7rem] leading-relaxed text-muted">
                Gambar ini tampil di halaman status booking klien. Simpan pengaturan setelah mengunggah.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-6">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="label mb-0">Rekening bank tujuan transfer</p>
              <p className="mt-0.5 text-[0.7rem] text-muted">
                Setiap rekening terhubung ke akun kas/bank di akuntansi agar jurnal pembayaran masuk ke akun yang benar.
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={addBank}>
              <Plus className="h-3.5 w-3.5" />
              Tambah rekening
            </Button>
          </div>
          {form.bankAccounts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-ice/40 px-4 py-6 text-center text-xs text-muted">
              Belum ada rekening bank. Klien tetap bisa membayar lewat QRIS atau tunai.
            </div>
          ) : (
            <div className="space-y-2.5">
              {form.bankAccounts.map((bank, index) => (
                <div key={bank.id} className="rounded-2xl border border-line bg-ice/40 p-3.5">
                  <div className="grid gap-3 sm:grid-cols-12">
                    <div className="sm:col-span-3">
                      <Field label="Nama bank">
                        <Input
                          value={bank.bankName}
                          onChange={(e) => updateBank(bank.id, { bankName: e.target.value })}
                          placeholder="BCA"
                          maxLength={40}
                          className="h-10 text-sm"
                        />
                      </Field>
                    </div>
                    <div className="sm:col-span-3">
                      <Field label="Nomor rekening">
                        <Input
                          value={bank.accountNumber}
                          onChange={(e) => updateBank(bank.id, { accountNumber: e.target.value.replace(/[^\d]/g, "") })}
                          placeholder="1234567890"
                          inputMode="numeric"
                          className="h-10 font-mono text-sm"
                        />
                      </Field>
                    </div>
                    <div className="sm:col-span-3">
                      <Field label="Atas nama">
                        <Input
                          value={bank.accountHolder}
                          onChange={(e) => updateBank(bank.id, { accountHolder: e.target.value })}
                          placeholder="Aliyya"
                          maxLength={60}
                          className="h-10 text-sm"
                        />
                      </Field>
                    </div>
                    <div className="sm:col-span-3">
                      <Field label="Akun akuntansi">
                        <Select
                          value={bank.accountingAccountId}
                          onChange={(e) => updateBank(bank.id, { accountingAccountId: e.target.value })}
                          className="h-10 text-sm"
                        >
                          {cashAccounts.length === 0 ? <option value="">— Belum ada akun kas —</option> : null}
                          {cashAccounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.code} · {acc.name}
                            </option>
                          ))}
                        </Select>
                      </Field>
                    </div>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-4">
                      <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink-2">
                        <input
                          type="checkbox"
                          checked={bank.isActive}
                          onChange={(e) => updateBank(bank.id, { isActive: e.target.checked })}
                          className="h-3.5 w-3.5 accent-sky-deep"
                        />
                        Aktif ditampilkan ke klien
                      </label>
                      <label className="flex items-center gap-1.5 text-xs text-muted">
                        Urutan
                        <Input
                          type="number"
                          min={0}
                          value={bank.sortOrder ?? index + 1}
                          onChange={(e) => updateBank(bank.id, { sortOrder: Number(e.target.value) || 0 })}
                          className="h-8 w-16 py-1 text-xs"
                        />
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeBank(bank.id)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-rose-600 transition hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Hapus rekening
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>

      {/* Blokir jadwal */}
      <Card id="blokir" className="scroll-mt-24 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-slate-100 text-slate-600">
              <CalendarCog className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-ink">Blokir jadwal</h2>
              <p className="mt-0.5 text-xs text-muted">Tutup slot untuk jadwal pribadi, istirahat, atau acara lain di luar jam operasional.</p>
            </div>
          </div>
          <Button size="sm" variant="outline" onClick={() => setBlockModal("new")}>
            <Plus className="h-3.5 w-3.5" />
            Tambah blokir
          </Button>
        </div>

        {blocks.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-line bg-ice/40 px-4 py-5 text-center text-xs text-muted">
            Belum ada blokir jadwal.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-line/60">
            {blocks.map((block) => (
              <li key={block.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink">{block.reason || "Jadwal pribadi"}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {formatDateID(toDateKey(block.startAt), { weekday: "long", day: "numeric", month: "long", year: "numeric" })} ·{" "}
                    {formatTimeRange(block.startAt, block.endAt)}
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="outline" className="h-8 px-2.5 text-xs" onClick={() => setBlockModal(block)}>
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 px-2 text-rose-600 hover:bg-rose-50"
                    onClick={() => setDeletingBlock(block)}
                    aria-label="Hapus blokir"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Google Calendar */}
      <Card id="google" className="scroll-mt-24 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-sky-soft text-sky-deep">
            <Settings className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-bold text-ink">Google Calendar</h2>
            <p className="mt-0.5 text-xs text-muted">Satu arah: booking terkonfirmasi ditulis ke kalender owner, jadwal sibuk dibaca untuk cek bentrok.</p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field
            label="ID Google Calendar owner"
            hint="Ambil dari Google Calendar → Setelan kalender → Integrasikan kalender. Gunakan email kalender atau ID kalender."
          >
            <Input
              value={form.googleCalendarId}
              onChange={(e) => set("googleCalendarId", e.target.value.trim())}
              placeholder="owner@gmail.com"
            />
          </Field>
          <div className="rounded-2xl border border-line bg-ice/50 p-3.5">
            <p className="text-xs font-bold text-ink">Pengingat otomatis di HP owner</p>
            <p className="mt-1 text-[0.72rem] leading-relaxed text-muted">
              Event yang dibuat berisi pengingat popup 1 hari dan 2 jam sebelum acara:{" "}
              <span className="font-semibold text-ink-2">{form.reminderMinutes.map((m) => (m >= 60 ? `${Math.round(m / 60)} jam` : `${m} menit`)).join(", ") || "—"}</span>.
              Aktifkan notifikasi Google Calendar di HP agar pengingat muncul.
            </p>
          </div>
        </div>

        <HintBanner tone="sky" className="mt-4">
          Koneksi Google Calendar membutuhkan service account yang dibuat owner di Google Cloud dan dibagikan akses ke
          kalender. Langkah lengkap ada di <span className="font-mono">docs/SETUP.md</span>. Tanpa itu, sinkronisasi
          kalender akan menampilkan pesan gagal di halaman booking/kalender.
        </HintBanner>
      </Card>

      {/* Lain-lain */}
      <Card id="lain" className="scroll-mt-24 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-rose-50 text-rose-600">
            <RotateCcw className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-bold text-ink">Data & status backend</h2>
            <p className="mt-0.5 text-xs text-muted">
              {snapshot ? `${snapshot.bookings.length} booking · ${snapshot.journals.length} jurnal · ${snapshot.accounts.length} akun` : ""}
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-line bg-ice/50 p-4">
            <p className="text-sm font-bold text-ink">Mode data: {backend.isDemo ? "Demo (browser)" : "Supabase (cloud)"}</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {backend.isDemo
                ? "Semua data disimpan di localStorage browser ini saja. Cocok untuk mencoba alur tanpa akun Supabase. Data tidak pindah ke perangkat lain."
                : "Data tersimpan di proyek Supabase dan tersinkron ke semua perangkat admin. Bukti bayar ada di bucket privat."}
            </p>
            {backend.isDemo ? (
              <Button size="sm" variant="outline" className="mt-3 text-rose-600 hover:bg-rose-50" onClick={() => setResetOpen(true)}>
                <RotateCcw className="h-3.5 w-3.5" />
                Reset data demo
              </Button>
            ) : null}
          </div>
          <div className="rounded-2xl border border-line bg-ice/50 p-4">
            <p className="inline-flex items-center gap-1.5 text-sm font-bold text-ink">
              <Banknote className="h-4 w-4 text-sky-deep" />
              Akuntansi
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Akun kas/bank, akun beban, dan laporan ada di menu Akuntansi. Ringkasan cepat:
            </p>
            <p className="mt-2 text-xs text-ink-2">
              {cashAccounts.length} akun kas aktif · DP {form.dpEnabled ? `${form.dpPercent}%` : "tidak diaktifkan"} · hold {form.holdMinutes} menit
            </p>
            <Link href="/admin/akuntansi" className="mt-2 inline-block text-xs font-bold text-sky-deep hover:underline">
              Buka ringkasan akuntansi →
            </Link>
          </div>
        </div>
      </Card>

      <div className="sticky bottom-20 z-10 flex justify-end md:bottom-4">
        <Button variant="dark" onClick={saveAll} loading={busy === "saveAll"} className="shadow-lg">
          <Save className="h-4 w-4" />
          Simpan semua pengaturan
        </Button>
      </div>

      {blockModal ? (
        <BlockModal
          key={blockModal === "new" ? "new" : blockModal.id}
          block={blockModal === "new" ? null : blockModal}
          onClose={() => setBlockModal(null)}
          onSaved={async () => {
            setBlockModal(null);
            await reload();
          }}
        />
      ) : null}

      <Modal
        open={Boolean(deletingBlock)}
        onClose={() => setDeletingBlock(null)}
        title="Hapus blokir jadwal?"
        description={deletingBlock?.reason}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeletingBlock(null)}>
              Batal
            </Button>
            <Button
              variant="danger"
              loading={busy === "delBlock"}
              onClick={async () => {
                if (!deletingBlock) return;
                await run(
                  "delBlock",
                  async () => {
                    await backend.deleteTimeBlock(deletingBlock.id);
                    await reload();
                    setDeletingBlock(null);
                  },
                  "Blokir jadwal dihapus.",
                );
              }}
            >
              Hapus
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">Slot yang diblokir akan terbuka kembali untuk booking klien.</p>
      </Modal>

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset data demo?"
        description="Semua perubahan lokal di browser ini akan hilang dan diganti data contoh awal."
        footer={
          <>
            <Button variant="ghost" onClick={() => setResetOpen(false)}>
              Batal
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                resetDemoData();
                window.location.reload();
              }}
            >
              Reset sekarang
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-muted">
          Booking demo, jurnal yang kamu buat, layanan, galeri, dan pengaturan di perangkat ini akan dikembalikan ke
          kondisi awal. Tindakan ini hanya tersedia di mode demo dan tidak menyentuh data Supabase.
        </p>
      </Modal>
    </div>
  );
}

function defaultHours(): WeeklyHour[] {
  return [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
    weekday,
    isOpen: weekday !== 0,
    openTime: "09:00",
    closeTime: "18:00",
  }));
}

function BlockModal({
  block,
  onClose,
  onSaved,
}: {
  block: TimeBlock | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { run, show } = useAction();
  const start = block?.startAt ?? "";
  const [date, setDate] = useState(() => (start ? toDateKey(start) : todayDateKey()));
  const [startTime, setStartTime] = useState(() => (start ? toTimeKey(start) : "12:00"));
  const [endTime, setEndTime] = useState(() => (block ? toTimeKey(block.endAt) : "13:00"));
  const [reason, setReason] = useState(block?.reason ?? "");

  const submit = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      show("Tanggal tidak valid.", "error");
      return;
    }
    if (minutesFromTime(endTime) <= minutesFromTime(startTime)) {
      show("Waktu selesai harus setelah waktu mulai.", "error");
      return;
    }
    if (reason.trim().length < 2) {
      show("Tulis alasan blokir, misalnya Istirahat atau Acara keluarga.", "error");
      return;
    }
    const startAt = localDateTimeToIso(date, startTime);
    const endAt = localDateTimeToIso(date, endTime);
    await run(
      "saveBlock",
      async () => {
        await backend.saveTimeBlock({ id: block?.id, startAt, endAt, reason: reason.trim() });
        await onSaved();
        show(block ? "Blokir jadwal diperbarui." : "Jadwal berhasil diblokir.", "success");
      },
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={block ? "Edit blokir jadwal" : "Tambah blokir jadwal"}
      description="Waktu dalam WITA. Blokir menutup slot dari booking klien."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button variant="dark" loading={false} onClick={submit}>
            <Save className="h-4 w-4" />
            Simpan blokir
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Tanggal">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Mulai (WITA)">
            <Select value={startTime} onChange={(e) => setStartTime(e.target.value)}>
              {timeOptions().map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Selesai (WITA)">
            <Select value={endTime} onChange={(e) => setEndTime(e.target.value)}>
              {timeOptions().map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Alasan">
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Contoh: Istirahat / acara keluarga / libur"
            maxLength={100}
          />
        </Field>
        <p className="text-xs text-muted">
          {formatDateID(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} pukul {startTime}–{endTime} WITA.
        </p>
      </div>
    </Modal>
  );
}

function timeOptions(): string[] {
  const list: string[] = [];
  for (let m = 5 * 60; m <= 23 * 60; m += 30) list.push(timeFromMinutes(m));
  return list;
}
