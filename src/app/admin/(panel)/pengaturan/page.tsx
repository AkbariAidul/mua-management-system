"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CalendarCog,
  Clock,
  CreditCard,
  Database,
  Plus,
  RotateCcw,
  Save,
  Settings,
  Tag,
  Trash2,
  UserRound,
} from "lucide-react";
import { useAdmin } from "@/components/admin/AdminShell";
import { CsvButton, HintBanner } from "@/components/admin/AdminKit";
import { CHART_COLORS, DonutChart, DonutLegend } from "@/components/admin/Charts";
import { ImageDropzone } from "@/components/ImageDropzone";
import { Button, Card, Field, Input, Modal, NumberInput, PageHeader, Select, Textarea, useAction, useToast } from "@/components/ui";
import { backend } from "@/lib/data";
import { resetDemoData } from "@/lib/data/demo";
import { mapsUrlError } from "@/lib/booking";
import { compressImage } from "@/lib/image";
import {
  bookingsCsvRows,
  buildCustomerSummaries,
  customerCsvRows,
  paymentsCsvRows,
} from "@/lib/operations";
import { formatBytes, formatIDR, isValidPhone } from "@/lib/utils";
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
import type { AdminSettings, BankAccount, DataUsage, TimeBlock, Voucher, VoucherDiscountType, WeeklyHour } from "@/lib/types";

const DAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const DATA_QUOTA_BYTES = 500 * 1024 * 1024;

const SETTINGS_SECTIONS = [
  { id: "profil", label: "Profil & kontak", icon: UserRound },
  { id: "jam", label: "Jam operasional", icon: Clock },
  { id: "pembayaran", label: "Pembayaran", icon: CreditCard },
  { id: "voucher", label: "Voucher", icon: Tag },
  { id: "blokir", label: "Blokir jadwal", icon: CalendarCog },
  { id: "google", label: "Google Calendar", icon: Settings },
  { id: "lain", label: "Lainnya", icon: Database },
] as const;

type SettingsSection = (typeof SETTINGS_SECTIONS)[number]["id"];

const cleanHandle = (value: string) => value.replace(/^@/, "").replace(/[^a-zA-Z0-9._]/g, "");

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
  const [activeSection, setActiveSection] = useState<SettingsSection>("profil");
  const [qrisUploading, setQrisUploading] = useState(false);
  const [heroUploading, setHeroUploading] = useState(false);
  const [aboutUploading, setAboutUploading] = useState(false);
  const [blockModal, setBlockModal] = useState<TimeBlock | "new" | null>(null);
  const [deletingBlock, setDeletingBlock] = useState<TimeBlock | null>(null);
  const [voucherModal, setVoucherModal] = useState<Voucher | "new" | null>(null);
  const [deletingVoucher, setDeletingVoucher] = useState<Voucher | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [usage, setUsage] = useState<DataUsage | null>(null);
  const [usageError, setUsageError] = useState(false);

  useEffect(() => {
    if (!snapshot) return;
    setForm({
      ...snapshot.settings,
      mapsUrl: snapshot.settings.mapsUrl ?? "",
      instagram: cleanHandle(snapshot.settings.instagram),
      tiktok: cleanHandle(snapshot.settings.tiktok),
      bankAccounts: snapshot.settings.bankAccounts.map((b) => ({ ...b })),
    });
    const sorted = [...snapshot.weeklyHours].sort((a, b) => a.weekday - b.weekday);
    setHours(sorted.length === 7 ? sorted.map((h) => ({ ...h })) : defaultHours());
  }, [snapshot]);

  useEffect(() => {
    if (backend.isDemo || !snapshot) return;
    let alive = true;
    setUsageError(false);
    backend.getDataUsage().then(
      (next) => {
        if (alive) setUsage(next);
      },
      () => {
        if (alive) setUsageError(true);
      },
    );
    return () => {
      alive = false;
    };
  }, [snapshot]);

  const cashAccounts = useMemo(
    () =>
      (snapshot?.accounts ?? [])
        .filter((a) => a.isCash && a.type === "asset" && a.isActive)
        .sort((a, b) => a.code.localeCompare(b.code)),
    [snapshot],
  );

  if (!snapshot || !form || !hours) return null;

  const usedBytes = usage ? Math.min(Math.max(usage.databaseBytes, 0), DATA_QUOTA_BYTES) : 0;
  const remainingBytes = Math.max(DATA_QUOTA_BYTES - usedBytes, 0);
  const usedPercent = Math.round((usedBytes / DATA_QUOTA_BYTES) * 100);
  const usageChart = [
    { label: "Sudah terpakai", value: usedBytes, color: CHART_COLORS.brand },
    { label: "Masih tersisa", value: remainingBytes, color: CHART_COLORS.line },
  ];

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

  const uploadQris = async (file: File) => {
    setQrisUploading(true);
    try {
      const blob = await compressImage(file, { maxWidth: 1000, quality: 0.82 });
      const url = await backend.uploadAsset("qris", blob);
      set("qrisImageUrl", url);
      show(`Gambar QRIS diunggah (${formatBytes(blob.size)}). Jangan lupa simpan pengaturan.`, "success");
    } finally {
      setQrisUploading(false);
    }
  };

  const uploadSiteImage = async (field: "heroImage" | "aboutImage", file: File) => {
    const setBusy = field === "heroImage" ? setHeroUploading : setAboutUploading;
    setBusy(true);
    try {
      const blob = await compressImage(file, { maxWidth: 1600, quality: 0.8 });
      const url = await backend.uploadAsset(field === "heroImage" ? "hero" : "about", blob);
      set(field, url);
      show(`Foto diunggah (${formatBytes(blob.size)}). Jangan lupa simpan pengaturan.`, "success");
    } finally {
      setBusy(false);
    }
  };

  const saveAll = async () => {
    const dpPercent = Number(form.dpPercent);
    const holdMinutes = Number(form.holdMinutes);
    const mapsUrl = (form.mapsUrl ?? "").trim();
    if (!form.brandName.trim()) {
      show("Nama brand wajib diisi.", "error");
      return;
    }
    if (!isValidPhone(form.whatsapp)) {
      show("Nomor WhatsApp tidak valid. Contoh: 6281234567890.", "error");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      show("Format email tidak valid.", "error");
      return;
    }
    const mapsError = mapsUrlError(mapsUrl);
    if (mapsError) {
      show(mapsError, "error");
      return;
    }
    if (!Number.isInteger(dpPercent) || dpPercent < 1 || dpPercent > 99) {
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
      if (!/^\d{5,30}$/.test(bank.accountNumber.trim())) {
        show("Nomor rekening harus 5 sampai 30 digit angka.", "error");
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
          mapsUrl,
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
  const sectionClass = (section: SettingsSection) =>
    `scroll-mt-24 p-5 sm:p-6${activeSection === section ? "" : " hidden"}`;

  return (
    <div className="space-y-5 pb-4">
      <PageHeader
        title="Pengaturan"
        description="Profil usaha, jam operasional, pembayaran, Google Calendar, dan blokir jadwal."
        actions={
          <Button size="sm" variant="primary" onClick={saveAll} loading={busy === "saveAll"}>
            <Save className="h-4 w-4" />
            Simpan semua
          </Button>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,15.5rem)_minmax(0,1fr)] lg:items-start">
        <Card className="p-2 lg:sticky lg:top-20">
          <nav aria-label="Bagian pengaturan" className="no-scrollbar flex gap-1.5 overflow-x-auto lg:flex-col">
            {SETTINGS_SECTIONS.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  aria-current={active ? "true" : undefined}
                  className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium whitespace-nowrap transition-colors lg:w-full ${
                    active ? "bg-brand-soft text-brand-deep" : "text-ink-2 hover:bg-paper hover:text-ink"
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${active ? "text-brand" : "text-muted"}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </Card>

        <div className="min-w-0 space-y-5">
      {/* Profil & kontak */}
      <Card id="profil" className={sectionClass("profil")}>
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-paper text-brand">
            <UserRound className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-medium text-ink">Profil & kontak</h2>
            <p className="mt-0.5 text-xs text-muted">Tampil di halaman publik, footer, WhatsApp, dan invoice.</p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label="Nama brand">
            <Input value={form.brandName} onChange={(e) => set("brandName", e.target.value)} placeholder="RiasFlow" maxLength={60} />
          </Field>
          <Field label="Tagline">
            <Input value={form.tagline} onChange={(e) => set("tagline", e.target.value)} placeholder="Riasan yang membuatmu merasa jadi diri sendiri" maxLength={120} />
          </Field>
          <Field label="Nomor WhatsApp" hint="Contoh: 6281234567890 atau 081234567890.">
            <Input
              type="tel"
              value={form.whatsapp}
              onChange={(e) => set("whatsapp", e.target.value.replace(/[^\d]/g, ""))}
              placeholder="6281234567890"
              inputMode="numeric"
              pattern="(0|62)8[1-9][0-9]{6,11}"
              minLength={9}
              maxLength={15}
            />
          </Field>
          <Field label="Email">
            <Input
              type="email"
              value={form.email}
              onChange={(e) => set("email", e.target.value)}
              placeholder="halo@riasflow.id"
              maxLength={254}
              autoComplete="email"
            />
          </Field>
          <Field
            label="Alamat studio (opsional)"
            hint="Tulis alamat lengkap studio agar tampil ke klien."
          >
            <Input
              value={form.address}
              onChange={(e) => set("address", e.target.value)}
              placeholder="Jl. Contoh No. 1, Ruko 2, Banjarmasin"
              maxLength={160}
            />
          </Field>
          <Field label="Kota / area layanan">
            <Input value={form.city} onChange={(e) => set("city", e.target.value)} placeholder="Makassar" maxLength={60} />
          </Field>
          <Field
            label="Link Google Maps (opsional)"
            hint="Tempel link Google Maps lokasi studio. Tampil sebagai tombol buka lokasi di halaman booking dan status booking."
            className="sm:col-span-2"
          >
            <Input
              value={form.mapsUrl ?? ""}
              onChange={(e) => set("mapsUrl", e.target.value)}
              placeholder="https://maps.app.goo.gl/..."
              inputMode="url"
              maxLength={500}
              autoComplete="off"
            />
          </Field>
          <Field label="Instagram" hint="Username tanpa @">
            <Input
              value={form.instagram}
              onChange={(e) => set("instagram", cleanHandle(e.target.value))}
              placeholder="riasflow"
              maxLength={30}
            />
          </Field>
          <Field label="TikTok" hint="Username tanpa @">
            <Input
              value={form.tiktok}
              onChange={(e) => set("tiktok", cleanHandle(e.target.value))}
              placeholder="riasflow"
              maxLength={30}
            />
          </Field>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <ImageDropzone
            label="Foto hero (beranda)"
            value={form.heroImage}
            onFile={(file) => uploadSiteImage("heroImage", file)}
            onRemove={() => set("heroImage", "")}
            busy={heroUploading}
            hint="Tarik foto ke sini atau klik untuk memilih"
            recommended="Ukuran disarankan 1080 × 1350 px (rasio 4:5). Geser dan atur zoom setelah memilih foto."
            cropAspect={4 / 5}
            cropMaxWidth={1280}
            previewClassName="aspect-[4/5] max-h-64"
          />
          <ImageDropzone
            label="Foto tentang (about)"
            value={form.aboutImage}
            onFile={(file) => uploadSiteImage("aboutImage", file)}
            onRemove={() => set("aboutImage", "")}
            busy={aboutUploading}
            hint="Tarik foto ke sini atau klik untuk memilih"
            recommended="Ukuran disarankan 1080 × 1350 px (rasio 4:5). Geser dan atur zoom setelah memilih foto."
            cropAspect={4 / 5}
            cropMaxWidth={1280}
            previewClassName="aspect-[4/5] max-h-64"
          />
        </div>

        <Field label={`Teks tentang ${form.brandName || "RiasFlow"}`} className="mt-4">
          <Textarea value={form.aboutText} onChange={(e) => set("aboutText", e.target.value)} rows={4} maxLength={800} />
        </Field>
      </Card>

      {/* Jam operasional */}
      <Card id="jam" className={sectionClass("jam")}>
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-ochre-soft text-ochre">
            <Clock className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-medium text-ink">Jam operasional</h2>
            <p className="mt-0.5 text-xs text-muted">Waktu Indonesia Tengah (WITA, UTC+8). Slot booking hanya dibuat di dalam jam buka.</p>
          </div>
        </div>

        <div className="mt-5 space-y-2">
          {[1, 2, 3, 4, 5, 6, 0].map((weekday) => {
            const day = hours.find((h) => h.weekday === weekday) ?? { weekday, isOpen: false, openTime: "09:00", closeTime: "18:00" };
            return (
              <div key={weekday} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-paper px-3.5 py-3">
                <label className="flex w-28 cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={day.isOpen}
                    onChange={(e) => updateHour(weekday, { isOpen: e.target.checked })}
                    className="h-4 w-4 accent-brand"
                  />
                  <span className="text-sm font-medium text-ink">{DAY_NAMES[weekday]}</span>
                </label>
                {day.isOpen ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      type="time"
                      value={day.openTime}
                      onChange={(e) => e.target.value && updateHour(weekday, { openTime: e.target.value.slice(0, 5) })}
                      className="h-9 w-[8.5rem] px-3 py-1.5 text-xs"
                      aria-label={`Jam buka ${DAY_NAMES[weekday]}`}
                    />
                    <span className="text-xs text-muted">s.d.</span>
                    <Input
                      type="time"
                      value={day.closeTime}
                      onChange={(e) => e.target.value && updateHour(weekday, { closeTime: e.target.value.slice(0, 5) })}
                      className="h-9 w-[8.5rem] px-3 py-1.5 text-xs"
                      aria-label={`Jam tutup ${DAY_NAMES[weekday]}`}
                    />
                    <span className="text-xs text-muted">WITA</span>
                  </div>
                ) : (
                  <span className="text-xs font-medium text-muted">Tutup</span>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      {/* Pembayaran */}
      <Card id="pembayaran" className={sectionClass("pembayaran")}>
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-moss-soft text-moss">
            <CreditCard className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-medium text-ink">Pembayaran manual</h2>
            <p className="mt-0.5 text-xs text-muted">
              Tanpa payment gateway. Klien membayar penuh atau DP lalu mengunggah bukti bayar untuk diverifikasi.
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-line bg-white shadow-card p-3.5">
            <input
              type="checkbox"
              checked={form.dpEnabled}
              onChange={(e) => set("dpEnabled", e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-brand"
            />
            <span>
              <span className="block text-sm font-medium text-ink">Izinkan DP</span>
              <span className="mt-0.5 block text-xs text-muted">Klien bisa memilih bayar sebagian di awal.</span>
            </span>
          </label>
          <Field label="Persentase DP (%)" hint="1 sampai 99">
            <NumberInput
              min={1}
              max={99}
              value={form.dpPercent}
              onChange={(e) => set("dpPercent", Number(e.target.value) || 0)}
              className="h-11"
            />
          </Field>
          <Field label="Batas waktu bayar (menit)" hint="5 sampai 1440. Slot ditahan selama klien belum upload bukti.">
            <NumberInput
              min={5}
              max={1440}
              value={form.holdMinutes}
              onChange={(e) => set("holdMinutes", Number(e.target.value) || 0)}
              className="h-11"
            />
          </Field>
        </div>

        <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] lg:items-start">
          <ImageDropzone
            label="Gambar QRIS statis"
            value={form.qrisImageUrl}
            onFile={uploadQris}
            onRemove={() => set("qrisImageUrl", "")}
            busy={qrisUploading}
            hint="Tarik gambar QRIS ke sini atau klik untuk memilih"
            recommended="Ukuran disarankan 1000 × 1000 px (persegi). Gambar QRIS tidak dipotong agar tetap mudah dipindai."
            previewClassName="aspect-square max-h-56 object-contain p-2"
          />
          <p className="text-xs leading-relaxed text-muted lg:pt-7">
            Gambar ini tampil di halaman status booking klien. Ganti gambar contoh dengan QRIS asli sebelum menerima
            pembayaran. Simpan pengaturan setelah mengunggah.
          </p>
        </div>

        <div className="mt-6">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="label mb-0">Rekening bank tujuan transfer</p>
              <p className="mt-0.5 text-xs text-muted">
                Setiap rekening terhubung ke akun kas/bank di akuntansi agar jurnal pembayaran masuk ke akun yang benar.
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={addBank}>
              <Plus className="h-3.5 w-3.5" />
              Tambah rekening
            </Button>
          </div>
          {form.bankAccounts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line bg-paper px-4 py-6 text-center text-xs text-muted">
              Belum ada rekening bank. Klien tetap bisa membayar lewat QRIS atau tunai.
            </div>
          ) : (
            <div className="space-y-2.5">
              {form.bankAccounts.map((bank, index) => (
                <div key={bank.id} className="rounded-xl border border-line bg-paper p-3.5">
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
                          pattern="[0-9]{5,30}"
                          minLength={5}
                          maxLength={30}
                          className="h-10 tabular-nums text-sm"
                        />
                      </Field>
                    </div>
                    <div className="sm:col-span-3">
                      <Field label="Atas nama">
                        <Input
                          value={bank.accountHolder}
                          onChange={(e) => updateBank(bank.id, { accountHolder: e.target.value })}
                          placeholder="RiasFlow"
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
                          {cashAccounts.length === 0 ? <option value="">Belum ada akun kas</option> : null}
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
                      <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink-2">
                        <input
                          type="checkbox"
                          checked={bank.isActive}
                          onChange={(e) => updateBank(bank.id, { isActive: e.target.checked })}
                          className="h-3.5 w-3.5 accent-brand"
                        />
                        Aktif ditampilkan ke klien
                      </label>
                      <label className="flex items-center gap-1.5 text-xs text-muted">
                        Urutan
                        <NumberInput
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
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-danger transition hover:bg-danger-soft"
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

      {/* Voucher */}
      <Card id="voucher" className={sectionClass("voucher")}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-paper text-brand">
              <Tag className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-medium text-ink">Voucher diskon</h2>
              <p className="mt-0.5 text-xs text-muted">
                Kode voucher untuk booking publik dan booking manual. Diskon dihitung dari total layanan sebelum biaya tambahan.
              </p>
            </div>
          </div>
          <Button size="sm" variant="outline" onClick={() => setVoucherModal("new")}>
            <Plus className="h-3.5 w-3.5" />
            Tambah voucher
          </Button>
        </div>

        {snapshot.vouchers.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-line bg-paper px-4 py-5 text-center text-xs text-muted">
            Belum ada voucher. Buat kode untuk memberi potongan harga saat booking.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-line/60">
            {snapshot.vouchers.map((voucher) => (
              <li key={voucher.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium tracking-wide text-ink tabular-nums">{voucher.code}</p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        voucher.isActive ? "bg-moss-soft text-moss" : "bg-paper text-muted"
                      }`}
                    >
                      {voucher.isActive ? "Aktif" : "Nonaktif"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted">
                    Diskon{" "}
                    {voucher.discountType === "percent" ? `${voucher.value}%` : formatIDR(voucher.value)} · minimal{" "}
                    {voucher.minAmount > 0 ? formatIDR(voucher.minAmount) : "tanpa batas"}
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="outline" className="h-8 px-2.5 text-xs" onClick={() => setVoucherModal(voucher)}>
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 px-2 text-danger hover:bg-danger-soft"
                    onClick={() => setDeletingVoucher(voucher)}
                    aria-label={`Hapus voucher ${voucher.code}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Blokir jadwal */}
      <Card id="blokir" className={sectionClass("blokir")}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-paper text-muted">
              <CalendarCog className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-medium text-ink">Blokir jadwal</h2>
              <p className="mt-0.5 text-xs text-muted">Tutup slot untuk jadwal pribadi, istirahat, atau acara lain di luar jam operasional.</p>
            </div>
          </div>
          <Button size="sm" variant="outline" onClick={() => setBlockModal("new")}>
            <Plus className="h-3.5 w-3.5" />
            Tambah blokir
          </Button>
        </div>

        {blocks.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-line bg-paper px-4 py-5 text-center text-xs text-muted">
            Belum ada blokir jadwal.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-line/60">
            {blocks.map((block) => (
              <li key={block.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">{block.reason || "Jadwal pribadi"}</p>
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
                    className="h-8 px-2 text-danger hover:bg-danger-soft"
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
      <Card id="google" className={sectionClass("google")}>
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-paper text-brand">
            <Settings className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-medium text-ink">Google Calendar</h2>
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
              maxLength={254}
              autoComplete="off"
            />
          </Field>
          <div className="rounded-xl border border-line bg-paper p-3.5">
            <p className="text-xs font-medium text-ink">Pengingat otomatis di HP owner</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Event yang dibuat berisi pengingat popup 1 hari dan 2 jam sebelum acara:{" "}
              <span className="font-medium text-ink-2">{form.reminderMinutes.map((m) => (m >= 60 ? `${Math.round(m / 60)} jam` : `${m} menit`)).join(", ") || "belum diatur"}</span>.
              Aktifkan notifikasi Google Calendar di HP agar pengingat muncul.
            </p>
          </div>
        </div>

        <HintBanner tone="sky" className="mt-4">
          Koneksi Google Calendar membutuhkan service account yang dibuat owner di Google Cloud dan dibagikan akses ke
          kalender. Langkah lengkap ada di <span className="tabular-nums">docs/SETUP.md</span>. Tanpa itu, sinkronisasi
          kalender akan menampilkan pesan gagal di halaman booking/kalender.
        </HintBanner>
      </Card>

      {/* Lain-lain */}
      <Card id="lain" className={sectionClass("lain")}>
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-deep">
            <Database className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-medium text-ink">Data dan penyimpanan aplikasi</h2>
            <p className="mt-0.5 text-xs text-muted">
              {snapshot ? `${snapshot.bookings.length} booking · ${snapshot.journals.length} jurnal · ${snapshot.accounts.length} akun` : ""}
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-line bg-paper p-4 sm:p-5">
          <p className="text-sm font-medium text-ink">Penggunaan data aplikasi</p>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            {backend.isDemo
              ? "Semua data disimpan di penyimpanan browser ini saja. Cocok untuk mencoba alur tanpa akun. Data tidak pindah ke perangkat lain."
              : "Data aplikasi tersimpan otomatis dan bisa dibuka dari perangkat admin mana pun."}
          </p>
          {backend.isDemo ? (
            <Button size="sm" variant="outline" className="mt-3 text-danger hover:bg-danger-soft" onClick={() => setResetOpen(true)}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset data demo
            </Button>
          ) : usage ? (
            <>
              <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row sm:items-center">
                <DonutChart
                  data={usageChart}
                  size={188}
                  thickness={26}
                  centerValue={`${usedPercent}%`}
                  centerLabel="sudah terpakai"
                />
                <div className="w-full min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink">Kuota gratis 500 MB</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">
                    <span className="font-medium text-ink">{formatBytes(usedBytes)}</span> sudah terpakai dan{" "}
                    <span className="font-medium text-ink">{formatBytes(remainingBytes)}</span> masih tersisa.
                  </p>
                  <div className="mt-3">
                    <DonutLegend data={usageChart} formatValue={formatBytes} />
                  </div>
                </div>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-muted">
                Angka dihitung langsung dari ukuran data aplikasi yang tersimpan saat ini.
              </p>
            </>
          ) : usageError ? (
            <p className="mt-3 rounded-lg border border-line bg-white px-3 py-2 text-xs text-muted">
              Angka penggunaan belum bisa dimuat saat ini. Coba muat ulang halaman.
            </p>
          ) : (
            <p className="mt-3 text-xs text-muted">Memuat penggunaan data...</p>
          )}
        </div>

        <div className="mt-4 rounded-xl border border-line bg-paper p-4 sm:p-5">
          <p className="text-sm font-medium text-ink">Ekspor data CSV</p>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Unduh salinan data booking, pembayaran, dan pelanggan untuk backup di perangkat sendiri.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <CsvButton
              filename={`booking-${todayDateKey()}.csv`}
              rows={() => bookingsCsvRows(snapshot.bookings)}
              label="Booking CSV"
              disabled={snapshot.bookings.length === 0}
            />
            <CsvButton
              filename={`pembayaran-${todayDateKey()}.csv`}
              rows={() => paymentsCsvRows(snapshot.payments, snapshot.bookings)}
              label="Pembayaran CSV"
              disabled={snapshot.payments.length === 0}
            />
            <CsvButton
              filename={`pelanggan-${todayDateKey()}.csv`}
              rows={() => customerCsvRows(buildCustomerSummaries(snapshot))}
              label="Pelanggan CSV"
              disabled={snapshot.bookings.length === 0}
            />
          </div>
        </div>
      </Card>

      <div className="flex justify-end">
        <Button variant="primary" onClick={saveAll} loading={busy === "saveAll"}>
          <Save className="h-4 w-4" />
          Simpan semua pengaturan
        </Button>
      </div>
        </div>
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

      {voucherModal ? (
        <VoucherModal
          key={voucherModal === "new" ? "new" : voucherModal.id}
          voucher={voucherModal === "new" ? null : voucherModal}
          onClose={() => setVoucherModal(null)}
          onSaved={async () => {
            setVoucherModal(null);
            await reload();
          }}
        />
      ) : null}

      <Modal
        open={Boolean(deletingVoucher)}
        onClose={() => setDeletingVoucher(null)}
        title="Hapus voucher?"
        description={deletingVoucher?.code}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeletingVoucher(null)}>
              Batal
            </Button>
            <Button
              variant="danger"
              loading={busy === "delVoucher"}
              onClick={async () => {
                if (!deletingVoucher) return;
                await run(
                  "delVoucher",
                  async () => {
                    await backend.deleteVoucher(deletingVoucher.id);
                    await reload();
                    setDeletingVoucher(null);
                  },
                  "Voucher dihapus.",
                );
              }}
            >
              Hapus
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          Kode voucher tidak bisa dipakai lagi. Booking lama yang sudah memakai kode ini tetap tersimpan.
        </p>
      </Modal>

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
          kondisi awal. Tindakan ini hanya tersedia di mode demo dan tidak menyentuh data online.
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
          <Button variant="primary" loading={false} onClick={submit}>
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
            minLength={2}
            required
          />
        </Field>
        <p className="text-xs text-muted">
          {formatDateID(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} pukul {startTime} sampai {endTime} WITA.
        </p>
      </div>
    </Modal>
  );
}

function VoucherModal({
  voucher,
  onClose,
  onSaved,
}: {
  voucher: Voucher | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { run, busy, show } = useAction();
  const [code, setCode] = useState(voucher?.code ?? "");
  const [discountType, setDiscountType] = useState<VoucherDiscountType>(voucher?.discountType ?? "percent");
  const [value, setValue] = useState(String(voucher?.value ?? 10));
  const [minAmount, setMinAmount] = useState(String(voucher?.minAmount ?? 0));
  const [isActive, setIsActive] = useState(voucher?.isActive ?? true);

  const submit = async () => {
    const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    if (cleanCode.length < 3) {
      show("Kode voucher minimal 3 karakter huruf atau angka.", "error");
      return;
    }
    const numericValue = Number.parseInt(value, 10);
    const numericMin = Number.parseInt(minAmount || "0", 10);
    if (!Number.isInteger(numericValue) || numericValue < 1) {
      show("Nilai diskon harus bilangan bulat positif.", "error");
      return;
    }
    if (discountType === "percent" && numericValue > 100) {
      show("Diskon persen maksimal 100.", "error");
      return;
    }
    if (!Number.isInteger(numericMin) || numericMin < 0) {
      show("Minimal transaksi tidak boleh negatif.", "error");
      return;
    }
    await run("saveVoucher", async () => {
      await backend.saveVoucher({
        id: voucher?.id,
        code: cleanCode,
        discountType,
        value: numericValue,
        minAmount: numericMin,
        isActive,
      });
      await onSaved();
    }, voucher ? "Voucher diperbarui." : "Voucher ditambahkan.");
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={voucher ? "Edit voucher" : "Tambah voucher"}
      description="Diskon dihitung dari total layanan sebelum biaya transport dan biaya tambahan."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button variant="primary" loading={busy === "saveVoucher"} onClick={submit}>
            <Save className="h-4 w-4" />
            Simpan voucher
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Kode voucher" hint="Huruf besar, angka, garis bawah, atau tanda hubung. Contoh: RIAS10">
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 30))}
            placeholder="RIAS10"
            maxLength={30}
            required
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Jenis diskon">
            <Select value={discountType} onChange={(e) => setDiscountType(e.target.value as VoucherDiscountType)}>
              <option value="percent">Persen</option>
              <option value="fixed">Nominal rupiah</option>
            </Select>
          </Field>
          <Field label={discountType === "percent" ? "Diskon persen" : "Diskon rupiah"}>
            <NumberInput value={value} onChange={(e) => setValue(e.target.value)} min={1} max={discountType === "percent" ? 100 : 1000000000} required />
          </Field>
        </div>
        <Field label="Minimal transaksi (rupiah)" hint="Isi 0 jika tanpa batas minimal.">
          <NumberInput value={minAmount} onChange={(e) => setMinAmount(e.target.value)} min={0} max={1000000000} />
        </Field>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="h-4 w-4 rounded border-line" />
          Aktifkan voucher untuk booking baru
        </label>
      </div>
    </Modal>
  );
}

function timeOptions(): string[] {
  const list: string[] = [];
  for (let m = 5 * 60; m <= 23 * 60; m += 30) list.push(timeFromMinutes(m));
  return list;
}
