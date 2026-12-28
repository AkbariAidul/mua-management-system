"use client";

import { useMemo, useRef, useState } from "react";
import {
  Clock,
  Copy,
  Eye,
  EyeOff,
  ImagePlus,
  Link2,
  Pencil,
  Plus,
  Scissors,
  Trash2,
  Upload,
} from "lucide-react";
import { useAdmin } from "@/components/admin/AdminShell";
import { HintBanner, TableShell } from "@/components/admin/AdminKit";
import { Badge, Button, Card, CopyButton, EmptyState, Field, Input, Modal, PageHeader, Select, Textarea, useAction, useToast } from "@/components/ui";
import { backend } from "@/lib/data";
import { MAX_HOURLY_HOURS, validateServicePricing } from "@/lib/booking";
import { compressImage } from "@/lib/image";
import { formatIDR, formatBytes, slugify } from "@/lib/utils";
import type { Service, ServiceInput, ServiceMode } from "@/lib/types";

const EMPTY_FORM: ServiceInput = {
  name: "",
  slug: "",
  category: "Wisuda",
  description: "",
  features: [],
  mode: "session",
  price: 0,
  minHours: 1,
  durationMinutes: 120,
  bufferMinutes: 30,
  coverUrl: "/images/stock/hero-960.webp",
  isPublic: true,
  quoteToken: null,
  isActive: true,
  sortOrder: 0,
};

export default function AdminServicesPage() {
  const { snapshot, reload } = useAdmin();
  const { run } = useAction();
  const [editing, setEditing] = useState<Service | "new" | null>(null);
  const [deleting, setDeleting] = useState<Service | null>(null);

  const services = useMemo(
    () => [...(snapshot?.services ?? [])].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [snapshot],
  );

  if (!snapshot) return null;
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Layanan"
        description="Kelola katalog layanan, harga, durasi, dan layanan custom non-publik dengan link penawaran khusus."
        actions={
          <Button size="sm" variant="primary" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" />
            Tambah layanan
          </Button>
        }
      />

      {services.length === 0 ? (
        <EmptyState
          title="Belum ada layanan"
          description="Tambahkan layanan pertama agar klien bisa booking dari situs publik."
          icon={<Scissors className="h-5 w-5" />}
          action={
            <Button size="sm" onClick={() => setEditing("new")}>
              <Plus className="h-4 w-4" />
              Tambah layanan
            </Button>
          }
        />
      ) : (
        <TableShell minWidth="min-w-[56rem]">
          <thead>
            <tr>
              <th>Layanan</th>
              <th>Harga</th>
              <th>Status</th>
              <th>Urutan</th>
              <th className="text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {services.map((service) => (
              <tr key={service.id}>
                <td>
                  <div className="flex items-start gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={service.coverUrl}
                      alt={service.name}
                      className="h-14 w-14 shrink-0 rounded-xl border border-line bg-paper object-cover"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-semibold text-ink">{service.name}</p>
                        <Badge tone="neutral">{service.category}</Badge>
                        {!service.isActive ? <Badge tone="rose">Nonaktif</Badge> : null}
                      </div>
                      <p className="mt-1 line-clamp-1 max-w-[18rem] text-xs text-muted">{service.description || "—"}</p>
                      {!service.isPublic && service.quoteToken ? (
                        <div className="mt-2 flex max-w-[18rem] items-center gap-1.5 rounded-lg border border-brand-soft-deep bg-brand-soft/60 px-2.5 py-1.5">
                          <Link2 className="h-3.5 w-3.5 shrink-0 text-brand-deep" />
                          <span className="min-w-0 flex-1 truncate tabular-nums text-xs text-brand-deep">
                            {origin}/booking/?quote={service.quoteToken}
                          </span>
                          <CopyButton text={`${origin}/booking/?quote=${service.quoteToken}`} label="Salin" />
                        </div>
                      ) : null}
                    </div>
                  </div>
                </td>
                <td>
                  <p className="text-sm font-semibold whitespace-nowrap text-brand tabular-nums">
                    {formatIDR(service.price)}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs whitespace-nowrap text-muted">
                    <Clock className="h-3 w-3" />
                    {service.mode === "hourly"
                      ? `Per jam · min. ${service.minHours} jam`
                      : `Sesi ${service.durationMinutes} menit`}
                    {" · "}jeda {service.bufferMinutes} menit
                  </p>
                </td>
                <td>
                  {service.isPublic ? (
                    <Badge tone="sky">
                      <Eye className="h-3 w-3" />
                      Publik
                    </Badge>
                  ) : (
                    <Badge tone="violet">
                      <EyeOff className="h-3 w-3" />
                      Custom / penawaran
                    </Badge>
                  )}
                </td>
                <td className="text-xs text-muted tabular-nums">{service.sortOrder}</td>
                <td>
                  <div className="flex items-center justify-end gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => setEditing(service)}>
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-danger hover:bg-danger-soft"
                      aria-label={`Hapus ${service.name}`}
                      onClick={() => setDeleting(service)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </TableShell>
      )}

      {editing ? (
        <ServiceFormModal
          key={editing === "new" ? "new" : editing.id}
          service={editing === "new" ? null : editing}
          nextSortOrder={services.length > 0 ? Math.max(...services.map((s) => s.sortOrder)) + 1 : 1}
          categories={Array.from(new Set(["Wisuda", "Pernikahan", "Engagement", "Pesta", "Photoshoot", "Harian", ...services.map((s) => s.category)]))}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await reload();
          }}
        />
      ) : null}

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Hapus layanan?"
        description={deleting ? deleting.name : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              Batal
            </Button>
            <Button
              variant="danger"
              loading={false}
              onClick={async () => {
                if (!deleting) return;
                await run(
                  "delete",
                  async () => {
                    await backend.deleteService(deleting.id);
                    await reload();
                    setDeleting(null);
                  },
                  "Layanan dihapus.",
                );
              }}
            >
              <Trash2 className="h-4 w-4" />
              Hapus
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-muted">
          Layanan yang sudah dipakai booking tidak bisa dihapus. Nonaktifkan saja lewat tombol Edit agar katalog publik
          menyembunyikannya tanpa merusak riwayat booking dan akuntansi.
        </p>
      </Modal>

    </div>
  );
}

function ServiceFormModal({
  service,
  nextSortOrder,
  categories,
  onClose,
  onSaved,
}: {
  service: Service | null;
  nextSortOrder: number;
  categories: string[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { run } = useAction();
  const { show } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<ServiceInput>(() =>
    service
      ? {
          id: service.id,
          name: service.name,
          slug: service.slug,
          category: service.category,
          description: service.description,
          features: service.features,
          mode: service.mode,
          price: service.price,
          minHours: service.minHours,
          durationMinutes: service.durationMinutes,
          bufferMinutes: service.bufferMinutes,
          coverUrl: service.coverUrl,
          isPublic: service.isPublic,
          quoteToken: service.quoteToken,
          isActive: service.isActive,
          sortOrder: service.sortOrder,
        }
      : { ...EMPTY_FORM, sortOrder: nextSortOrder },
  );
  const [slugTouched, setSlugTouched] = useState(Boolean(service));
  const [featuresText, setFeaturesText] = useState((service?.features ?? []).join("\n"));
  const [priceText, setPriceText] = useState(service ? String(service.price) : "");
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const set = <K extends keyof ServiceInput>(key: K, value: ServiceInput[K]) => setForm((f) => ({ ...f, [key]: value }));

  const uploadCover = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    try {
      const blob = await compressImage(file, { maxWidth: 1400, quality: 0.8 });
      const url = await backend.uploadAsset("gallery", blob);
      set("coverUrl", url);
      show(`Gambar diunggah (${formatBytes(blob.size)}, WebP).`, "success");
    } catch (err) {
      show(err instanceof Error ? err.message : "Gagal mengunggah gambar.", "error");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const submit = async () => {
    const nextErrors: Record<string, string> = {};
    const name = form.name.trim();
    const slug = slugify(form.slug || form.name);
    const price = Math.round(Number(priceText.replace(/[^\d]/g, "")));
    if (name.length < 2) nextErrors.name = "Nama layanan minimal 2 karakter.";
    if (!slug) nextErrors.slug = "Slug tidak boleh kosong.";
    if (!form.category.trim()) nextErrors.category = "Kategori wajib diisi.";
    if (form.description.trim().length < 10) nextErrors.description = "Deskripsi minimal 10 karakter.";
    if (!form.coverUrl.trim()) nextErrors.coverUrl = "Gambar sampul wajib diisi.";
    const pricingError = validateServicePricing({
      mode: form.mode,
      price,
      minHours: form.minHours,
      durationMinutes: form.durationMinutes,
      bufferMinutes: form.bufferMinutes,
    });
    if (pricingError) nextErrors.price = pricingError;
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      show("Periksa kembali isian formulir.", "error");
      return;
    }
    const payload: ServiceInput = {
      ...form,
      name,
      slug,
      category: form.category.trim(),
      description: form.description.trim(),
      features: featuresText
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 12),
      price,
      minHours: form.mode === "hourly" ? Math.round(form.minHours) : 1,
      durationMinutes: form.mode === "session" ? Math.round(form.durationMinutes) : 60,
      bufferMinutes: Math.round(form.bufferMinutes),
      coverUrl: form.coverUrl.trim(),
      sortOrder: Math.round(form.sortOrder) || 0,
    };
    await run(
      "save",
      async () => {
        await backend.saveService(payload);
        await onSaved();
        show(service ? "Layanan diperbarui." : "Layanan baru ditambahkan.", "success");
      },
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={service ? "Edit layanan" : "Tambah layanan"}
      description="Layanan custom non-publik hanya bisa dibooking lewat link penawaran dengan token unik."
      size="xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button variant="primary" loading={false} onClick={submit} disabled={uploading}>
            {service ? "Simpan perubahan" : "Simpan layanan"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama layanan" error={errors.name}>
            <Input
              value={form.name}
              onChange={(e) => {
                set("name", e.target.value);
                if (!slugTouched) set("slug", slugify(e.target.value));
              }}
              placeholder="Contoh: Makeup Wisuda Glam"
              maxLength={80}
            />
          </Field>
          <Field label="Slug URL" error={errors.slug} hint="Dipakai di link booking: /booking?layanan=slug">
            <Input
              value={form.slug}
              onChange={(e) => {
                setSlugTouched(true);
                set("slug", slugify(e.target.value));
              }}
              placeholder="makeup-wisuda-glam"
              maxLength={60}
            />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Kategori" error={errors.category}>
            <Input
              list="service-categories"
              value={form.category}
              onChange={(e) => set("category", e.target.value)}
              placeholder="Wisuda"
              maxLength={40}
            />
            <datalist id="service-categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          <Field label="Urutan tampil" hint="Angka kecil tampil lebih dulu">
            <Input
              type="number"
              value={form.sortOrder}
              onChange={(e) => set("sortOrder", Number(e.target.value) || 0)}
              min={0}
            />
          </Field>
        </div>

        <Field label="Deskripsi" error={errors.description}>
          <Textarea
            value={form.description}
            onChange={(e) => set("description", e.target.value)}
            placeholder="Jelaskan apa yang membuat layanan ini cocok untuk klien…"
            rows={3}
            maxLength={600}
          />
        </Field>

        <Field label="Fitur / yang didapat (satu per baris)">
          <Textarea
            value={featuresText}
            onChange={(e) => setFeaturesText(e.target.value)}
            placeholder={"Termasuk lashes\nTouch-up sampai selesai\nKonsultasi look via WhatsApp"}
            rows={3}
            maxLength={800}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Mode layanan">
            <Select
              value={form.mode}
              onChange={(e) => {
                set("mode", e.target.value as ServiceMode);
              }}
            >
              <option value="session">Per sesi (harga tetap)</option>
              <option value="hourly">Per jam (harga × jam)</option>
            </Select>
          </Field>
          <Field label={form.mode === "hourly" ? "Tarif per jam (Rp)" : "Harga sesi (Rp)"} error={errors.price}>
            <Input
              value={priceText}
              onChange={(e) => setPriceText(e.target.value.replace(/[^\d]/g, ""))}
              inputMode="numeric"
              placeholder="150000"
            />
          </Field>
          {form.mode === "session" ? (
            <Field label="Durasi sesi (menit)" hint="Kelipatan 30 menit">
              <Select value={form.durationMinutes} onChange={(e) => set("durationMinutes", Number(e.target.value))}>
                {Array.from({ length: 16 }, (_, i) => (i + 1) * 30).map((m) => (
                  <option key={m} value={m}>
                    {m} menit{m >= 60 ? ` (${m / 60 >= 2 ? `${Math.floor(m / 60)} jam` : "1 jam"}${m % 60 ? ` ${m % 60}` : ""})` : ""}
                  </option>
                ))}
              </Select>
            </Field>
          ) : (
            <Field label="Minimal jam" hint={`1–${MAX_HOURLY_HOURS} jam`}>
              <Select value={form.minHours} onChange={(e) => set("minHours", Number(e.target.value))}>
                {Array.from({ length: MAX_HOURLY_HOURS }, (_, i) => i + 1).map((h) => (
                  <option key={h} value={h}>
                    {h} jam
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Jeda bersih setelah sesi (menit)" hint="Waktu bersih-bersih sebelum sesi berikutnya">
            <Select value={form.bufferMinutes} onChange={(e) => set("bufferMinutes", Number(e.target.value))}>
              {[0, 30, 60, 90, 120].map((m) => (
                <option key={m} value={m}>
                  {m} menit
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Harga akhir" hint="Ringkasan harga yang akan tampil ke klien">
            <div className="field flex items-center bg-paper font-medium text-ink">
              {formatIDR(Math.round(Number(priceText.replace(/[^\d]/g, "")) || 0))}
              <span className="ml-1 text-xs font-medium text-muted">
                {form.mode === "hourly" ? "/ jam" : "per sesi"}
              </span>
            </div>
          </Field>
        </div>

        <div>
          <p className="label">Gambar sampul</p>
          <div className="flex flex-col gap-3 rounded-xl border border-line bg-paper p-3.5 sm:flex-row sm:items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={form.coverUrl || "/images/stock/hero-480.webp"}
              alt="Pratinjau sampul"
              className="h-20 w-28 shrink-0 rounded-2xl border border-line bg-white shadow-card object-cover"
            />
            <div className="min-w-0 flex-1 space-y-2">
              <Input
                value={form.coverUrl}
                onChange={(e) => set("coverUrl", e.target.value)}
                placeholder="/images/stock/... atau https://…"
                aria-label="URL gambar sampul"
              />
              {errors.coverUrl ? <p className="text-xs font-medium text-danger">{errors.coverUrl}</p> : null}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileRef}
                  id="service-cover-file"
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => uploadCover(e.target.files?.[0] ?? null)}
                />
                <label
                  htmlFor="service-cover-file"
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-2xl border border-line bg-white shadow-card px-3 py-2 text-xs font-medium text-ink transition hover:border-brand"
                >
                  <ImagePlus className="h-3.5 w-3.5 text-brand" />
                  {uploading ? "Mengunggah…" : "Unggah gambar (WebP)"}
                </label>
                <span className="text-xs text-muted">Atau gunakan foto stok yang sudah ada.</span>
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-line bg-white shadow-card p-3.5">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => set("isActive", e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-brand"
            />
            <span>
              <span className="block text-sm font-medium text-ink">Aktif</span>
              <span className="mt-0.5 block text-xs text-muted">Bisa dibooking klien.</span>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-line bg-white shadow-card p-3.5">
            <input
              type="checkbox"
              checked={form.isPublic}
              onChange={(e) => set("isPublic", e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-brand"
            />
            <span>
              <span className="block text-sm font-medium text-ink">Tampil di katalog publik</span>
              <span className="mt-0.5 block text-xs text-muted">
                Hilangkan centang untuk layanan custom yang hanya lewat link penawaran.
              </span>
            </span>
          </label>
          <div className="rounded-2xl border border-line bg-white shadow-card p-3.5">
            <p className="text-sm font-medium text-ink">Token penawaran</p>
            <p className="mt-1 text-xs text-muted">
              {form.isPublic
                ? "Tidak dipakai untuk layanan publik."
                : form.quoteToken
                  ? "Aktif. Link penawaran bisa disalin dari daftar layanan."
                  : "Token dibuat otomatis saat layanan custom disimpan."}
            </p>
          </div>
        </div>

        {!form.isPublic ? (
          <HintBanner tone="sun">
            Layanan non-publik tidak muncul di katalog atau booking biasa. Bagikan link{" "}
            <span className="tabular-nums">/booking/?quote=TOKEN</span> hanya ke klien yang sudah sepakat harga via
            WhatsApp.
          </HintBanner>
        ) : null}
      </div>
    </Modal>
  );
}
