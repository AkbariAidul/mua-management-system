"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Expand, ImageIcon, X } from "lucide-react";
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
  const [categoryId, setCategoryId] = useState<string>("all");
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const items = data?.galleryItems ?? [];
  const categories = data?.galleryCategories ?? [];
  const categoriesWithItems = useMemo(
    () => categories.filter((c) => items.some((i) => i.categoryId === c.id)),
    [categories, items],
  );
  const filtered = useMemo(
    () => (categoryId === "all" ? items : items.filter((i) => i.categoryId === categoryId)),
    [categoryId, items],
  );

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
    <div className="mx-auto max-w-6xl px-4 pt-10 pb-4 sm:px-6 sm:pt-16">
      <div className="max-w-2xl">
        <p className="eyebrow">Galeri</p>
        <h1 className="mt-3 font-display text-[2.2rem] leading-[1.06] font-semibold tracking-tight text-ink sm:text-5xl">
          Dokumentasi <span className="text-sky-deep italic">setiap momen.</span>
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-muted sm:text-base">
          Riasan wisuda, pengantin, engagement, pesta, photoshoot, sampai di balik layar. Pilih kategori untuk melihat
          koleksi lainnya.
        </p>
        <p className="mt-3 inline-flex items-start gap-2 rounded-xl bg-sun-soft/70 px-3 py-2 text-xs leading-relaxed text-[#92400e]">
          <ImageIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Foto pada galeri ini adalah ilustrasi stok gratis (Pexels) dan akan diganti dengan dokumentasi asli klien.
        </p>
      </div>

      <div className="no-scrollbar mt-8 flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => {
            setCategoryId("all");
            setActiveIndex(null);
          }}
          className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${
            categoryId === "all"
              ? "bg-ink text-white"
              : "border border-line bg-white text-ink-2 hover:border-sky hover:bg-sky-soft/60"
          }`}
        >
          Semua
        </button>
        {categoriesWithItems.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => {
              setCategoryId(cat.id);
              setActiveIndex(null);
            }}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${
              categoryId === cat.id
                ? "bg-ink text-white"
                : "border border-line bg-white text-ink-2 hover:border-sky hover:bg-sky-soft/60"
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {categoryId !== "all" ? (
        <p className="mt-4 text-sm text-muted">
          {categories.find((c) => c.id === categoryId)?.description}
        </p>
      ) : null}

      {filtered.length === 0 ? (
        <div className="mt-8 rounded-3xl border border-dashed border-line bg-white/70 p-12 text-center text-sm text-muted">
          Belum ada foto di kategori ini.
        </div>
      ) : (
        <div className="mt-6 columns-2 gap-3 sm:gap-4 md:columns-3 lg:columns-4 [&>*]:mb-3 sm:[&>*]:mb-4">
          {filtered.map((item, index) => {
            const cat = categories.find((c) => c.id === item.categoryId);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveIndex(index)}
                className="group relative block w-full break-inside-avoid overflow-hidden rounded-2xl bg-sky-soft text-left sm:rounded-3xl"
                aria-label={`Perbesar foto: ${item.altText}`}
              >
                <SmartImage
                  src={item.imageUrl}
                  alt={item.altText}
                  sizes="(max-width: 768px) 50vw, 300px"
                  className="w-full transition duration-500 group-hover:scale-[1.03]"
                />
                <span className="absolute top-2.5 left-2.5 rounded-full bg-white/90 px-2.5 py-1 text-[0.65rem] font-bold text-ink backdrop-blur">
                  {cat?.name}
                </span>
                <span className="absolute inset-0 flex items-end bg-gradient-to-t from-ink/70 via-transparent to-transparent p-3 opacity-0 transition group-hover:opacity-100">
                  <span className="line-clamp-2 text-xs font-semibold text-white">{item.caption || item.altText}</span>
                  <span className="ml-auto grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/90 text-ink">
                    <Expand className="h-3.5 w-3.5" />
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {activeItem && activeIndex !== null ? (
        <div
          className="fixed inset-0 z-[90] flex flex-col bg-ink/95 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Tampilan foto galeri"
        >
          <div className="flex items-center justify-between px-4 py-4 text-white sm:px-6">
            <div className="min-w-0">
              <p className="text-xs font-bold tracking-wider text-sky-300 uppercase">{activeCategory?.name}</p>
              <p className="mt-0.5 truncate text-sm font-semibold">{activeItem.caption || activeItem.altText}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold whitespace-nowrap">
                {activeIndex + 1} / {filtered.length}
              </span>
              <button
                type="button"
                onClick={close}
                aria-label="Tutup"
                className="grid h-10 w-10 place-items-center rounded-full bg-white/10 transition hover:bg-white/20"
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
              className="absolute left-2 z-10 grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/25 sm:left-5"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <SmartImage
              key={activeItem.id}
              src={activeItem.imageUrl}
              alt={activeItem.altText}
              priority
              sizes="(max-width: 768px) 100vw, 900px"
              className="max-h-full max-w-full rounded-2xl object-contain shadow-2xl"
            />
            <button
              type="button"
              onClick={() => step(1)}
              aria-label="Foto berikutnya"
              className="absolute right-2 z-10 grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/25 sm:right-5"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
          <p className="px-5 pb-6 text-center text-xs text-sky-100/70 sm:text-sm">{activeItem.altText}</p>
        </div>
      ) : null}
    </div>
  );
}
