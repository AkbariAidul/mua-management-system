"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import { PublicShell, usePublicData } from "@/components/public/PublicShell";
import { SmartImage } from "@/components/SmartImage";
import { LoadingBlock } from "@/components/ui";

export default function GaleriPage() {
  return (
    <PublicShell>
      <GaleriContent />
    </PublicShell>
  );
}

function GaleriContent() {
  const { data, loading, error } = usePublicData();
  const [categoryParam, setCategoryParam] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  useEffect(() => {
    const sync = () => setCategoryParam(new URLSearchParams(window.location.search).get("kategori"));
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  const items = data?.galleryItems ?? [];
  const categories = data?.galleryCategories ?? [];
  const categoriesWithItems = useMemo(
    () => categories.filter((c) => items.some((i) => i.categoryId === c.id)),
    [categories, items],
  );
  const activeCategoryItem = categoriesWithItems.find(
    (c) => c.slug === categoryParam || c.id === categoryParam,
  );
  const categoryId = activeCategoryItem?.id ?? "all";
  const filtered = useMemo(
    () => (categoryId === "all" ? items : items.filter((i) => i.categoryId === categoryId)),
    [categoryId, items],
  );

  useEffect(() => {
    setActiveIndex(null);
  }, [categoryId]);

  const close = useCallback(() => setActiveIndex(null), []);
  const step = useCallback(
    (delta: number) => {
      setActiveIndex((current) => {
        if (current === null || filtered.length === 0) return current;
        return (current + delta + filtered.length) % filtered.length;
      });
    },
    [filtered.length],
  );

  useEffect(() => {
    if (activeIndex === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (event.key === "ArrowRight") step(1);
      if (event.key === "ArrowLeft") step(-1);
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [activeIndex, close, step]);

  if (loading && !data) return <LoadingBlock label="Memuat galeri…" />;
  if (error && !data) return null;

  const activeItem = activeIndex !== null ? filtered[activeIndex] : null;
  const activeCategory = activeItem ? categories.find((c) => c.id === activeItem.categoryId) : null;

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 pb-4 sm:px-6 sm:pt-8">
      <div className="max-w-2xl">
        <p className="eyebrow">Galeri</p>
        <h1 className="mt-4 font-display text-[2.3rem] leading-[1.12] text-ink sm:text-5xl">
          Dokumentasi setiap momen.
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-muted sm:text-base">
          Riasan wisuda, pengantin, engagement, pesta, photoshoot, sampai di balik layar. Pilih kategori untuk melihat
          koleksi lainnya.
        </p>
      </div>

      <div className="no-scrollbar mt-8 flex gap-2 overflow-x-auto pb-1">
        <Link
          href="/galeri"
          onClick={() => setCategoryParam(null)}
          className={`shrink-0 rounded-full px-4 py-2 text-sm transition-colors ${
            categoryId === "all"
              ? "bg-brand font-semibold text-white shadow-[0_6px_16px_rgba(122,36,27,0.22)]"
              : "border border-line bg-white font-medium text-ink-2 hover:border-brand hover:text-brand"
          }`}
        >
          Semua
        </Link>
        {categoriesWithItems.map((cat) => (
          <Link
            key={cat.id}
            href={`/galeri?kategori=${encodeURIComponent(cat.slug)}`}
            onClick={() => setCategoryParam(cat.slug)}
            className={`shrink-0 rounded-full px-4 py-2 text-sm transition-colors ${
              categoryId === cat.id
                ? "bg-brand font-semibold text-white shadow-[0_6px_16px_rgba(122,36,27,0.22)]"
                : "border border-line bg-white font-medium text-ink-2 hover:border-brand hover:text-brand"
            }`}
          >
            {cat.name}
          </Link>
        ))}
      </div>

      {activeCategoryItem ? (
        <p className="mt-4 text-sm text-muted">{activeCategoryItem.description}</p>
      ) : null}

      {filtered.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-line-strong bg-white p-12 text-center text-sm text-muted">
          Belum ada foto di kategori ini.
        </div>
      ) : (
        <div className="mt-7 columns-2 gap-4 sm:gap-5 md:columns-3 lg:columns-4 [&>*]:mb-5 [&>*]:break-inside-avoid">
          {filtered.map((item, index) => {
            const cat = categories.find((c) => c.id === item.categoryId);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveIndex(index)}
                className="group block w-full text-left"
                aria-label={`Perbesar foto: ${item.altText}`}
              >
                <span className="relative block overflow-hidden rounded-2xl border border-line bg-white shadow-card">
                  <SmartImage
                    src={item.imageUrl}
                    alt={item.altText}
                    sizes="(max-width: 768px) 50vw, 300px"
                    className="w-full"
                  />
                  <span className="absolute top-2.5 right-2.5 grid h-8 w-8 place-items-center rounded-md bg-white/90 text-ink opacity-0 transition-opacity group-hover:opacity-100">
                    <Expand className="h-3.5 w-3.5" />
                  </span>
                </span>
                <span className="mt-2 block">
                  <span className="block text-xs font-semibold text-brand">{cat?.name}</span>
                  <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-ink-2">
                    {item.caption || item.altText}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {activeItem && activeIndex !== null ? (
        <div
          className="fixed inset-0 z-[90] flex flex-col bg-ink/95"
          role="dialog"
          aria-modal="true"
          aria-label="Tampilan foto galeri"
        >
          <div className="flex items-center justify-between gap-4 px-4 py-4 text-white sm:px-6">
            <div className="min-w-0">
              <p className="text-xs font-medium text-white/55">{activeCategory?.name}</p>
              <p className="mt-0.5 truncate text-sm font-medium">{activeItem.caption || activeItem.altText}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs tabular-nums text-white/60">
                {activeIndex + 1} / {filtered.length}
              </span>
              <button
                type="button"
                onClick={close}
                aria-label="Tutup"
                className="grid h-10 w-10 place-items-center rounded-md border border-white/20 text-white transition-colors hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="relative flex flex-1 items-center justify-center overflow-hidden px-3 pb-4 sm:px-16">
            <button
              type="button"
              onClick={() => step(-1)}
              aria-label="Foto sebelumnya"
              className="absolute left-2 z-10 grid h-11 w-11 place-items-center rounded-md border border-white/20 bg-ink/70 text-white transition-colors hover:bg-white/10 sm:left-5"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <SmartImage
              key={activeItem.id}
              src={activeItem.imageUrl}
              alt={activeItem.altText}
              priority
              sizes="(max-width: 768px) 100vw, 900px"
              className="max-h-full max-w-full rounded-lg object-contain"
            />
            <button
              type="button"
              onClick={() => step(1)}
              aria-label="Foto berikutnya"
              className="absolute right-2 z-10 grid h-11 w-11 place-items-center rounded-md border border-white/20 bg-ink/70 text-white transition-colors hover:bg-white/10 sm:right-5"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
          <p className="px-5 pb-6 text-center text-xs text-white/55 sm:text-sm">{activeItem.altText}</p>
        </div>
      ) : null}
    </div>
  );
}
