"use client";

import { useMemo, useRef, useState } from "react";
import { FolderPlus, ImagePlus, Images, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { useAdmin } from "@/components/admin/AdminShell";
import { TableShell } from "@/components/admin/AdminKit";
import { Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select, Textarea, useAction, useToast } from "@/components/ui";
import { backend } from "@/lib/data";
import { makeImageVariants } from "@/lib/image";
import { formatBytes, slugify } from "@/lib/utils";
import type { GalleryCategory, GalleryCategoryInput, GalleryItem, GalleryItemInput } from "@/lib/types";

export default function AdminGalleryPage() {
  const { snapshot, reload } = useAdmin();
  const { busy, run } = useAction();
  const [categoryModal, setCategoryModal] = useState<GalleryCategory | "new" | null>(null);
  const [itemModal, setItemModal] = useState<GalleryItem | "new" | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<GalleryCategory | null>(null);
  const [deletingItem, setDeletingItem] = useState<GalleryItem | null>(null);
  const [filterCategory, setFilterCategory] = useState<string>("all");

  const categories = useMemo(
    () => [...(snapshot?.galleryCategories ?? [])].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [snapshot],
  );
  const items = useMemo(() => {
    const list = [...(snapshot?.galleryItems ?? [])];
    return list
      .filter((i) => filterCategory === "all" || i.categoryId === filterCategory)
      .sort((a, b) => a.sortOrder - b.sortOrder || b.id.localeCompare(a.id));
  }, [snapshot, filterCategory]);

  if (!snapshot) return null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Galeri"
        description="Kategori dan foto portofolio. Semua unggahan dikompres otomatis ke WebP (versi penuh dan thumbnail)."
        actions={
          <>
            <Button size="sm" variant="outline" onClick={() => setCategoryModal("new")}>
              <FolderPlus className="h-4 w-4" />
              Kategori baru
            </Button>
            <Button size="sm" variant="primary" onClick={() => setItemModal("new")} disabled={categories.length === 0}>
              <Plus className="h-4 w-4" />
              Tambah foto
            </Button>
          </>
        }
      />

      {categories.length === 0 ? (
        <EmptyState
          title="Belum ada kategori galeri"
          description="Buat kategori dulu (misalnya Wisuda, Pernikahan), lalu tambahkan foto ke dalamnya."
          icon={<Images className="h-5 w-5" />}
          action={
            <Button size="sm" onClick={() => setCategoryModal("new")}>
              <FolderPlus className="h-4 w-4" />
              Kategori baru
            </Button>
          }
        />
      ) : (
        <>
          <TableShell minWidth="min-w-[48rem]">
            <thead>
              <tr>
                <th>Kategori</th>
                <th>Slug</th>
                <th>Jumlah foto</th>
                <th>Urutan</th>
                <th className="text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((category) => {
                const count = snapshot.galleryItems.filter((i) => i.categoryId === category.id).length;
                const selected = filterCategory === category.id;
                return (
                  <tr key={category.id} className={selected ? "bg-brand-soft/40" : undefined}>
                    <td>
                      <button
                        type="button"
                        onClick={() => setFilterCategory(selected ? "all" : category.id)}
                        className="text-left"
                        title={selected ? "Tampilkan semua foto" : "Tampilkan foto kategori ini"}
                      >
                        <span className={`block text-sm font-semibold ${selected ? "text-brand" : "text-ink"}`}>
                          {category.name}
                        </span>
                        <span className="mt-0.5 line-clamp-1 block max-w-xs text-xs text-muted">
                          {category.description || "—"}
                        </span>
                      </button>
                    </td>
                    <td className="text-xs text-muted">{category.slug}</td>
                    <td>
                      <span className="inline-flex rounded-full bg-paper px-2.5 py-1 text-xs font-semibold text-ink-2 tabular-nums">
                        {count} foto
                      </span>
                    </td>
                    <td className="text-xs text-muted tabular-nums">{category.sortOrder}</td>
                    <td>
                      <div className="flex items-center justify-end gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => setCategoryModal(category)}>
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-danger hover:bg-danger-soft"
                          aria-label={`Hapus kategori ${category.name}`}
                          onClick={() => setDeletingCategory(category)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </TableShell>

          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
              <div>
                <h2 className="text-sm font-semibold text-ink">Daftar foto</h2>
                <p className="mt-0.5 text-xs text-muted">
                  {items.length} foto ditampilkan
                  {filterCategory !== "all"
                    ? ` · kategori ${categories.find((c) => c.id === filterCategory)?.name ?? ""}`
                    : ""}
                  . Klik nama kategori di tabel atas untuk memfilter.
                </p>
              </div>
              <Select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="h-9 w-48 py-1.5 text-xs"
                aria-label="Filter kategori foto"
              >
                <option value="all">Semua kategori</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            {items.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  title="Belum ada foto"
                  description="Tambahkan foto portofolio ke kategori ini. Foto stok saat ini hanya ilustrasi sementara."
                  icon={<ImagePlus className="h-5 w-5" />}
                  action={
                    <Button size="sm" onClick={() => setItemModal("new")}>
                      <Plus className="h-4 w-4" />
                      Tambah foto
                    </Button>
                  }
                />
              </div>
            ) : (
              <div className="table-scroll">
                <table className="data-table min-w-[56rem]">
                  <thead>
                    <tr>
                      <th>Foto</th>
                      <th>Keterangan</th>
                      <th>Kategori</th>
                      <th>Status</th>
                      <th>Urutan</th>
                      <th className="text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => {
                      const category = categories.find((c) => c.id === item.categoryId);
                      return (
                        <tr key={item.id}>
                          <td>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={item.thumbUrl || item.imageUrl}
                              alt={item.altText}
                              className="h-16 w-12 rounded-lg border border-line bg-paper object-cover"
                            />
                          </td>
                          <td>
                            <p className="max-w-xs line-clamp-1 text-sm font-medium text-ink">
                              {item.caption || item.altText}
                            </p>
                            <p className="mt-0.5 max-w-xs line-clamp-1 text-xs text-muted">{item.altText}</p>
                          </td>
                          <td>
                            <Badge tone="neutral">{category?.name ?? "Tanpa kategori"}</Badge>
                          </td>
                          <td>
                            {item.isPublished ? <Badge tone="mint">Publik</Badge> : <Badge tone="rose">Draf</Badge>}
                          </td>
                          <td className="text-xs text-muted tabular-nums">{item.sortOrder}</td>
                          <td>
                            <div className="flex items-center justify-end gap-1.5">
                              <Button size="sm" variant="outline" onClick={() => setItemModal(item)}>
                                <Pencil className="h-3.5 w-3.5" />
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-danger hover:bg-danger-soft"
                                aria-label="Hapus foto"
                                onClick={() => setDeletingItem(item)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      {categoryModal ? (
        <CategoryModal
          key={categoryModal === "new" ? "new" : categoryModal.id}
          category={categoryModal === "new" ? null : categoryModal}
          nextSortOrder={categories.length > 0 ? Math.max(...categories.map((c) => c.sortOrder)) + 1 : 1}
          onClose={() => setCategoryModal(null)}
          onSaved={async () => {
            setCategoryModal(null);
            await reload();
          }}
        />
      ) : null}

      {itemModal && categories.length > 0 ? (
        <ItemModal
          key={itemModal === "new" ? "new" : itemModal.id}
          item={itemModal === "new" ? null : itemModal}
          categories={categories}
          defaultCategoryId={filterCategory !== "all" ? filterCategory : categories[0].id}
          nextSortOrder={(snapshot.galleryItems.length ?? 0) + 1}
          onClose={() => setItemModal(null)}
          onSaved={async () => {
            setItemModal(null);
            await reload();
          }}
        />
      ) : null}

      <Modal
        open={Boolean(deletingCategory)}
        onClose={() => setDeletingCategory(null)}
        title="Hapus kategori galeri?"
        description={deletingCategory?.name}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeletingCategory(null)}>
              Batal
            </Button>
            <Button
              variant="danger"
              loading={busy === "delCat"}
              onClick={async () => {
                if (!deletingCategory) return;
                await run(
                  "delCat",
                  async () => {
                    await backend.deleteGalleryCategory(deletingCategory.id);
                    if (filterCategory === deletingCategory.id) setFilterCategory("all");
                    await reload();
                    setDeletingCategory(null);
                  },
                  "Kategori dihapus.",
                );
              }}
            >
              Hapus
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-muted">
          Kategori hanya bisa dihapus jika belum berisi foto. Pindahkan atau hapus foto terlebih dahulu.
        </p>
      </Modal>

      <Modal
        open={Boolean(deletingItem)}
        onClose={() => setDeletingItem(null)}
        title="Hapus foto galeri?"
        description={deletingItem?.caption || deletingItem?.altText}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeletingItem(null)}>
              Batal
            </Button>
            <Button
              variant="danger"
              loading={busy === "delItem"}
              onClick={async () => {
                if (!deletingItem) return;
                await run(
                  "delItem",
                  async () => {
                    await backend.deleteGalleryItem(deletingItem.id);
                    await reload();
                    setDeletingItem(null);
                  },
                  "Foto dihapus dari galeri.",
                );
              }}
            >
              Hapus
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-muted">Foto akan hilang dari galeri publik dan panel admin.</p>
      </Modal>
    </div>
  );
}

function CategoryModal({
  category,
  nextSortOrder,
  onClose,
  onSaved,
}: {
  category: GalleryCategory | null;
  nextSortOrder: number;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { run } = useAction();
  const { show } = useToast();
  const [name, setName] = useState(category?.name ?? "");
  const [slug, setSlug] = useState(category?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(category));
  const [description, setDescription] = useState(category?.description ?? "");
  const [sortOrder, setSortOrder] = useState(category?.sortOrder ?? nextSortOrder);

  const submit = async () => {
    if (name.trim().length < 2) {
      show("Nama kategori minimal 2 karakter.", "error");
      return;
    }
    const payload: GalleryCategoryInput = {
      id: category?.id,
      name: name.trim(),
      slug: slugify(slug || name),
      description: description.trim(),
      sortOrder: Number(sortOrder) || 0,
    };
    await run(
      "saveCat",
      async () => {
        await backend.saveGalleryCategory(payload);
        await onSaved();
        show(category ? "Kategori diperbarui." : "Kategori ditambahkan.", "success");
      },
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={category ? "Edit kategori" : "Kategori galeri baru"}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button variant="primary" onClick={submit}>
            Simpan
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Nama kategori">
          <Input
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (!slugTouched) setSlug(slugify(e.target.value));
            }}
            placeholder="Contoh: Wisuda"
            maxLength={50}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Slug">
            <Input
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(slugify(e.target.value));
              }}
              placeholder="wisuda"
            />
          </Field>
          <Field label="Urutan">
            <Input type="number" value={sortOrder} onChange={(e) => setSortOrder(Number(e.target.value) || 0)} min={0} />
          </Field>
        </div>
        <Field label="Deskripsi singkat (opsional)">
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={200} />
        </Field>
      </div>
    </Modal>
  );
}

function ItemModal({
  item,
  categories,
  defaultCategoryId,
  nextSortOrder,
  onClose,
  onSaved,
}: {
  item: GalleryItem | null;
  categories: GalleryCategory[];
  defaultCategoryId: string;
  nextSortOrder: number;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { run } = useAction();
  const { show } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [categoryId, setCategoryId] = useState(item?.categoryId ?? defaultCategoryId);
  const [imageUrl, setImageUrl] = useState(item?.imageUrl ?? "");
  const [thumbUrl, setThumbUrl] = useState(item?.thumbUrl ?? "");
  const [altText, setAltText] = useState(item?.altText ?? "");
  const [caption, setCaption] = useState(item?.caption ?? "");
  const [sortOrder, setSortOrder] = useState(item?.sortOrder ?? nextSortOrder);
  const [isPublished, setIsPublished] = useState(item?.isPublished ?? true);
  const [uploading, setUploading] = useState(false);
  const [uploadInfo, setUploadInfo] = useState<string | null>(null);

  const upload = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    setUploadInfo(null);
    try {
      const { full, thumb } = await makeImageVariants(file);
      const [fullUrl, thumbUrlUploaded] = await Promise.all([
        backend.uploadAsset("gallery", full),
        backend.uploadAsset("gallery", thumb),
      ]);
      setImageUrl(fullUrl);
      setThumbUrl(thumbUrlUploaded);
      setUploadInfo(`WebP siap: penuh ${formatBytes(full.size)}, thumbnail ${formatBytes(thumb.size)}.`);
      show("Foto diunggah dan dikompres ke WebP.", "success");
    } catch (err) {
      show(err instanceof Error ? err.message : "Gagal mengunggah foto.", "error");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const submit = async () => {
    if (!categoryId) {
      show("Pilih kategori.", "error");
      return;
    }
    if (!imageUrl.trim()) {
      show("Unggah foto terlebih dahulu.", "error");
      return;
    }
    if (altText.trim().length < 4) {
      show("Teks alternatif minimal 4 karakter (untuk aksesibilitas dan SEO).", "error");
      return;
    }
    const payload: GalleryItemInput = {
      id: item?.id,
      categoryId,
      imageUrl: imageUrl.trim(),
      thumbUrl: (thumbUrl || imageUrl).trim(),
      altText: altText.trim(),
      caption: caption.trim(),
      sortOrder: Number(sortOrder) || 0,
      isPublished,
    };
    await run(
      "saveItem",
      async () => {
        await backend.saveGalleryItem(payload);
        await onSaved();
        show(item ? "Foto diperbarui." : "Foto ditambahkan ke galeri.", "success");
      },
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={item ? "Edit foto galeri" : "Tambah foto galeri"}
      description="Foto dikompres di browser menjadi WebP sebelum diunggah."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button variant="primary" onClick={submit} disabled={uploading}>
            Simpan foto
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Kategori">
            <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Urutan dalam kategori">
            <Input type="number" value={sortOrder} onChange={(e) => setSortOrder(Number(e.target.value) || 0)} min={0} />
          </Field>
        </div>

        <div>
          <p className="label">Foto</p>
          <div className="rounded-xl border border-dashed border-line bg-paper p-4">
            <input
              ref={fileRef}
              id="gallery-item-file"
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => upload(e.target.files?.[0] ?? null)}
            />
            {imageUrl ? (
              <div className="flex flex-col gap-4 sm:flex-row">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={thumbUrl || imageUrl}
                  alt="Pratinjau foto"
                  className="h-40 w-32 shrink-0 rounded-2xl border border-line bg-white shadow-card object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink">Foto siap dipakai</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    {uploadInfo ?? "Kamu bisa mengganti foto dengan mengunggah file baru di bawah."}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <label
                      htmlFor="gallery-item-file"
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-2xl border border-line bg-white shadow-card px-3 py-2 text-xs font-medium text-ink transition hover:border-brand"
                    >
                      <Upload className="h-3.5 w-3.5 text-brand" />
                      {uploading ? "Mengunggah…" : "Ganti foto"}
                    </label>
                  </div>
                </div>
              </div>
            ) : (
              <label
                htmlFor="gallery-item-file"
                className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg bg-white px-4 py-10 text-center transition-colors hover:bg-paper"
              >
                <ImagePlus className="h-6 w-6 text-brand" />
                <span className="text-sm font-medium text-ink">{uploading ? "Mengompres & mengunggah…" : "Pilih foto dari perangkat"}</span>
                <span className="text-xs text-muted">JPG, PNG, atau WebP. Maksimal 15 MB, otomatis jadi WebP.</span>
              </label>
            )}
          </div>
          {!imageUrl ? (
            <p className="mt-1.5 text-xs text-muted">
              Mode demo menyimpan gambar di localStorage browser (kuota terbatas). Di produksi, gambar masuk ke Supabase
              Storage.
            </p>
          ) : null}
        </div>

        <Field label="Teks alternatif (wajib)" hint="Deskripsi singkat foto untuk pembaca layar dan pencarian.">
          <Input
            value={altText}
            onChange={(e) => setAltText(e.target.value)}
            placeholder="Contoh: Riasan wisuda bernuansa glam lembut dengan aksen mata emas"
            maxLength={160}
          />
        </Field>

        <Field label="Caption (opsional)">
          <Input
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Contoh: Wisuda Salsabila — look soft glam"
            maxLength={120}
          />
        </Field>

        <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-line bg-white shadow-card p-3.5">
          <input
            type="checkbox"
            checked={isPublished}
            onChange={(e) => setIsPublished(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-brand"
          />
          <span>
            <span className="block text-sm font-medium text-ink">Tampilkan di galeri publik</span>
            <span className="mt-0.5 block text-xs text-muted">Hilangkan centang untuk menyimpan sebagai draf.</span>
          </span>
        </label>
      </div>
    </Modal>
  );
}
