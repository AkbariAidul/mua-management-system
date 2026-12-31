"use client";

import { useMemo, useState } from "react";
import { Plus, Star, Trash2 } from "lucide-react";
import { useAdmin } from "@/components/admin/AdminShell";
import { Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select, Textarea, useAction } from "@/components/ui";
import { backend } from "@/lib/data";
import { formatDateID, toDateKey } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { Review, ReviewInput } from "@/lib/types";

type Filter = "all" | "pending" | "published";

const EMPTY_FORM: ReviewInput = {
  name: "",
  rating: 5,
  comment: "",
  serviceName: "",
  isPublished: true,
};

export default function AdminReviewsPage() {
  const { snapshot, reload } = useAdmin();
  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState<Review | "new" | null>(null);
  const [deleting, setDeleting] = useState<Review | null>(null);
  const { busy, run } = useAction();

  const reviews = snapshot?.reviews ?? [];
  const filtered = useMemo(() => {
    if (filter === "pending") return reviews.filter((r) => !r.isPublished);
    if (filter === "published") return reviews.filter((r) => r.isPublished);
    return reviews;
  }, [reviews, filter]);

  if (!snapshot) return null;

  const pendingCount = reviews.filter((r) => !r.isPublished).length;

  const togglePublish = (review: Review) =>
    run(
      `publish-${review.id}`,
      async () => {
        await backend.saveReview({
          id: review.id,
          name: review.name,
          rating: review.rating,
          comment: review.comment,
          serviceName: review.serviceName,
          isPublished: !review.isPublished,
        });
        await reload();
      },
      review.isPublished ? "Ulasan disembunyikan dari situs." : "Ulasan diterbitkan di situs.",
    );

  const remove = (review: Review) =>
    run(
      `delete-${review.id}`,
      async () => {
        await backend.deleteReview(review.id);
        await reload();
        setDeleting(null);
      },
      "Ulasan dihapus.",
    );

  return (
    <div className="space-y-5 pb-4">
      <PageHeader
        title="Ulasan"
        description="Kelola ulasan pelanggan. Ulasan baru langsung tampil di beranda."
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" />
            Tambah ulasan
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs text-muted">Total ulasan</p>
          <p className="mt-1 font-display text-2xl text-ink">{reviews.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted">Disembunyikan</p>
          <p className="mt-1 font-display text-2xl text-ochre">{pendingCount}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted">Tampil di situs</p>
          <p className="mt-1 font-display text-2xl text-moss">{reviews.filter((r) => r.isPublished).length}</p>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3 sm:px-5">
          {([
            ["all", `Semua (${reviews.length})`],
            ["pending", `Disembunyikan (${pendingCount})`],
            ["published", `Tampil (${reviews.length - pendingCount})`],
          ] as Array<[Filter, string]>).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                filter === value ? "bg-brand text-white" : "bg-paper text-ink-2 hover:bg-brand-soft hover:text-brand-deep",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title={reviews.length === 0 ? "Belum ada ulasan" : "Tidak ada ulasan di filter ini"}
              description={
                reviews.length === 0
                  ? "Ulasan yang dikirim pelanggan lewat beranda langsung tampil di situs dan muncul di sini."
                  : "Coba pilih filter lain."
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-paper text-xs font-semibold text-muted">
                <tr>
                  <th className="px-4 py-3 sm:px-5">Tanggal</th>
                  <th className="px-4 py-3">Pelanggan</th>
                  <th className="px-4 py-3">Rating</th>
                  <th className="px-4 py-3">Ulasan</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right sm:px-5">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((review) => (
                  <tr key={review.id} className="align-top">
                    <td className="px-4 py-4 text-xs text-muted sm:px-5">
                      {formatDateID(toDateKey(review.createdAt))}
                    </td>
                    <td className="px-4 py-4">
                      <p className="font-medium text-ink">{review.name}</p>
                      {review.serviceName ? <p className="mt-0.5 text-xs text-muted">{review.serviceName}</p> : null}
                    </td>
                    <td className="px-4 py-4">
                      <span className="inline-flex items-center gap-1 font-medium text-ink">
                        <Star className="h-4 w-4 fill-ochre text-ochre" aria-hidden />
                        {review.rating}/5
                      </span>
                    </td>
                    <td className="max-w-md px-4 py-4">
                      <p className="line-clamp-3 text-sm leading-relaxed text-ink-2">{review.comment}</p>
                    </td>
                    <td className="px-4 py-4">
                      <button
                        type="button"
                        onClick={() => void togglePublish(review)}
                        disabled={busy === `publish-${review.id}`}
                        aria-label={review.isPublished ? "Sembunyikan ulasan" : "Terbitkan ulasan"}
                        className={cn(
                          "rounded-full px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-50",
                          review.isPublished
                            ? "bg-moss-soft text-moss hover:bg-moss hover:text-white"
                            : "bg-ochre-soft text-ochre hover:bg-ochre hover:text-white",
                        )}
                      >
                        {review.isPublished ? "Tampil" : "Disembunyikan"}
                      </button>
                    </td>
                    <td className="px-4 py-4 sm:px-5">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="outline" onClick={() => setEditing(review)}>
                          Edit
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Hapus ulasan ${review.name}`}
                          onClick={() => setDeleting(review)}
                          className="h-9 w-9 text-muted hover:text-danger"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {editing ? (
        <ReviewModal
          review={editing === "new" ? null : editing}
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
        title="Hapus ulasan?"
        description={deleting ? `Ulasan dari ${deleting.name} akan dihapus permanen.` : undefined}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Batal
            </Button>
            <Button variant="danger" loading={busy === `delete-${deleting?.id}`} onClick={() => deleting && void remove(deleting)}>
              Hapus
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">Tindakan ini tidak bisa dibatalkan.</p>
      </Modal>
    </div>
  );
}

function ReviewModal({
  review,
  onClose,
  onSaved,
}: {
  review: Review | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { busy, run } = useAction();
  const [form, setForm] = useState<ReviewInput>(() =>
    review
      ? {
          id: review.id,
          name: review.name,
          rating: review.rating,
          comment: review.comment,
          serviceName: review.serviceName,
          isPublished: review.isPublished,
        }
      : { ...EMPTY_FORM },
  );

  const set = <K extends keyof ReviewInput>(key: K, value: ReviewInput[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    await run(
      "save-review",
      async () => {
        await backend.saveReview(form);
        await onSaved();
      },
      review ? "Ulasan diperbarui." : "Ulasan ditambahkan.",
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={review ? "Edit ulasan" : "Tambah ulasan"}
      description="Ulasan manual sebaiknya berasal dari pesan pelanggan yang memang diterima."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="review-form" loading={busy === "save-review"}>
            Simpan
          </Button>
        </>
      }
    >
      <form id="review-form" onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama pelanggan">
            <Input value={form.name} onChange={(e) => set("name", e.target.value)} maxLength={80} minLength={2} required />
          </Field>
          <Field label="Rating">
            <Select value={form.rating} onChange={(e) => set("rating", Number(e.target.value))}>
              {[5, 4, 3, 2, 1].map((value) => (
                <option key={value} value={value}>
                  {value} bintang
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Layanan (opsional)">
          <Input
            value={form.serviceName}
            onChange={(e) => set("serviceName", e.target.value)}
            placeholder="Contoh: Makeup Wisuda"
            maxLength={80}
          />
        </Field>
        <Field label="Isi ulasan">
          <Textarea
            value={form.comment}
            onChange={(e) => set("comment", e.target.value)}
            rows={4}
            maxLength={1000}
            minLength={5}
            required
          />
        </Field>
        <label className="flex items-center gap-2.5 rounded-xl border border-line bg-paper px-4 py-3 text-sm text-ink-2">
          <input
            type="checkbox"
            checked={form.isPublished}
            onChange={(e) => set("isPublished", e.target.checked)}
            className="h-4 w-4 accent-brand"
          />
          Tampilkan ulasan ini di halaman beranda
        </label>
      </form>
    </Modal>
  );
}
