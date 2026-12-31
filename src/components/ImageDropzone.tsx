"use client";

import { useEffect, useRef, useState, type DragEvent, type PointerEvent as ReactPointerEvent } from "react";
import { ImagePlus, Loader2, Upload, X } from "lucide-react";
import { SmartImage } from "@/components/SmartImage";
import { Button, Modal } from "@/components/ui";
import { cropImage, cropViewportLayout, imageExtension, imageMime } from "@/lib/image";
import { cn } from "@/lib/utils";

type PendingCrop = {
  file: File;
  url: string;
  width: number;
  height: number;
};

function readImageSize(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      if (!image.naturalWidth || !image.naturalHeight) {
        reject(new Error("Gambar tidak bisa dibaca."));
        return;
      }
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
    };
    image.onerror = () => reject(new Error("Gambar tidak bisa dibaca."));
    image.src = url;
  });
}

function withExtension(name: string, extension: string): string {
  const base = name.replace(/\.[^.]+$/, "").trim() || "foto";
  return `${base}.${extension}`;
}

/**
 * Shared drag-and-drop image picker. Admin forms upload immediately; public
 * forms can keep the File until submit by handling onFile without await.
 */
export function ImageDropzone({
  value,
  onFile,
  onRemove,
  busy = false,
  label,
  hint = "JPG, PNG, atau WebP · maks 15 MB",
  recommended,
  cropAspect,
  cropMaxWidth = 1600,
  cropQuality = 0.86,
  error,
  compact = false,
  previewClassName,
  className,
}: {
  value?: string | null;
  onFile: (file: File) => Promise<void> | void;
  onRemove?: () => void;
  busy?: boolean;
  label?: string;
  hint?: string;
  recommended?: string;
  cropAspect?: number;
  cropMaxWidth?: number;
  cropQuality?: number;
  error?: string;
  compact?: boolean;
  previewClassName?: string;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const cropUrlRef = useRef<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [pickedName, setPickedName] = useState<string | null>(null);
  const [crop, setCrop] = useState<PendingCrop | null>(null);
  const [processing, setProcessing] = useState(false);
  const working = busy || processing;
  const cropEnabled = typeof cropAspect === "number" && cropAspect > 0;
  const shownError = error || localError;

  useEffect(() => {
    return () => {
      if (cropUrlRef.current) URL.revokeObjectURL(cropUrlRef.current);
    };
  }, []);

  const releaseCrop = () => {
    if (cropUrlRef.current) {
      URL.revokeObjectURL(cropUrlRef.current);
      cropUrlRef.current = null;
    }
    setCrop(null);
    setPickedName(null);
  };

  const submitFile = async (file: File) => {
    setLocalError(null);
    setPickedName(file.name);
    setProcessing(true);
    try {
      await onFile(file);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Gagal mengunggah gambar.");
    } finally {
      setProcessing(false);
    }
  };

  const pick = async (file: File | null | undefined) => {
    if (!file || working) return;
    if (!file.type.startsWith("image/")) {
      setLocalError("File harus berupa gambar.");
      return;
    }
    setLocalError(null);
    if (cropEnabled && cropAspect) {
      let url: string | null = null;
      try {
        url = URL.createObjectURL(file);
        const size = await readImageSize(url);
        if (cropUrlRef.current) URL.revokeObjectURL(cropUrlRef.current);
        cropUrlRef.current = url;
        setPickedName(file.name);
        setCrop({ file, url, width: size.width, height: size.height });
      } catch (err) {
        if (url) URL.revokeObjectURL(url);
        setLocalError(err instanceof Error ? err.message : "Gambar tidak bisa dibaca.");
      }
      return;
    }
    await submitFile(file);
  };

  const applyCrop = async (cropped: File) => {
    releaseCrop();
    await submitFile(cropped);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    void pick(event.dataTransfer.files?.[0]);
  };

  const hasPreview = Boolean(value);
  const dropClasses = dragging
    ? "border-brand bg-brand-soft/70"
    : "border-line-strong bg-white hover:border-brand hover:bg-brand-soft/25";
  const previewHeight = previewClassName ?? (compact ? "max-h-44" : "aspect-[4/3] max-h-64");

  return (
    <div className={cn("min-w-0", className)}>
      {label ? <span className="label">{label}</span> : null}
      <div
        role="button"
        tabIndex={working ? -1 : 0}
        aria-label={label ? `Unggah ${label}` : "Unggah gambar"}
        aria-disabled={working}
        onClick={() => !working && inputRef.current?.click()}
        onKeyDown={(event) => {
          if ((event.key === "Enter" || event.key === " ") && !working) {
            event.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragEnter={(event) => {
          event.preventDefault();
          if (!working) setDragging(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          if (!working) setDragging(true);
        }}
        onDragLeave={(event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
          setDragging(false);
        }}
        onDrop={onDrop}
        className={cn(
          "relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed p-3 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
          dropClasses,
          working && "cursor-wait opacity-70",
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="sr-only"
          tabIndex={-1}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            void pick(file);
          }}
        />

        {hasPreview ? (
          <div className="relative w-full overflow-hidden rounded-xl bg-paper">
            <SmartImage
              src={value as string}
              alt={label || "Pratinjau gambar"}
              sizes="(max-width: 768px) 100vw, 420px"
              className={cn("w-full object-cover", previewHeight)}
            />
            {!working && onRemove ? (
              <button
                type="button"
                aria-label="Hapus gambar"
                onClick={(event) => {
                  event.stopPropagation();
                  setLocalError(null);
                  setPickedName(null);
                  onRemove();
                }}
                className="absolute top-2 right-2 grid h-8 w-8 place-items-center rounded-full bg-ink/70 text-white transition hover:bg-ink"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
            <div className="flex items-center justify-center gap-1.5 bg-white/95 px-3 py-2 text-[0.7rem] font-medium text-ink-2">
              {working ? <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" /> : <Upload className="h-3.5 w-3.5 text-brand" />}
              {working ? "Mengunggah…" : cropEnabled ? "Tarik foto lain atau klik untuk mengganti dan mengatur ulang" : "Tarik foto lain ke sini atau klik untuk mengganti"}
            </div>
          </div>
        ) : (
          <div className={cn("flex w-full flex-col items-center justify-center gap-2", compact ? "px-2 py-5" : "px-3 py-7")}>
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-soft text-brand">
              {working ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
            </span>
            <span className="text-sm font-semibold text-ink">
              {working ? "Mengunggah gambar…" : "Tarik foto ke sini atau klik untuk memilih"}
            </span>
            <span className="text-xs text-muted">{pickedName || hint}</span>
          </div>
        )}
      </div>
      {recommended ? <p className="mt-1.5 text-xs leading-relaxed text-muted">{recommended}</p> : null}
      {shownError ? <p className="mt-1 text-xs font-medium text-danger">{shownError}</p> : null}

      {crop && cropEnabled && cropAspect ? (
        <ImageCropModal
          crop={crop}
          aspect={cropAspect}
          maxWidth={cropMaxWidth}
          quality={cropQuality}
          onCancel={releaseCrop}
          onApply={(file) => void applyCrop(file)}
        />
      ) : null}
    </div>
  );
}

function ImageCropModal({
  crop,
  aspect,
  maxWidth,
  quality,
  onCancel,
  onApply,
}: {
  crop: PendingCrop;
  aspect: number;
  maxWidth: number;
  quality: number;
  onCancel: () => void;
  onApply: (file: File) => void;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; offsetX: number; offsetY: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [error, setError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!applying) onCancel();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [applying, onCancel]);

  const layout = cropViewportLayout({
    imageWidth: crop.width,
    imageHeight: crop.height,
    aspect,
    zoom,
    offsetX: offset.x,
    offsetY: offset.y,
  });

  const updateZoom = (nextZoom: number) => {
    const clampedZoom = Math.min(3, Math.max(1, nextZoom));
    const nextLayout = cropViewportLayout({
      imageWidth: crop.width,
      imageHeight: crop.height,
      aspect,
      zoom: clampedZoom,
      offsetX: offset.x,
      offsetY: offset.y,
    });
    setZoom(clampedZoom);
    setOffset({ x: nextLayout.offsetX, y: nextLayout.offsetY });
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      offsetX: offset.x,
      offsetY: offset.y,
    };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;
    const nextX = drag.offsetX + (event.clientX - drag.startX) * (layout.viewportWidth / rect.width);
    const nextY = drag.offsetY + (event.clientY - drag.startY) * (layout.viewportHeight / rect.height);
    const nextLayout = cropViewportLayout({
      imageWidth: crop.width,
      imageHeight: crop.height,
      aspect,
      zoom,
      offsetX: nextX,
      offsetY: nextY,
    });
    setOffset({ x: nextLayout.offsetX, y: nextLayout.offsetY });
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null;
  };

  const apply = async () => {
    setApplying(true);
    setError(null);
    try {
      const outputWidth = Math.max(1, Math.min(maxWidth, Math.round(layout.crop.sw)));
      const outputHeight = Math.max(1, Math.round(outputWidth / aspect));
      const blob = await cropImage(crop.file, {
        ...layout.crop,
        width: outputWidth,
        height: outputHeight,
        quality,
      });
      const file = new File([blob], withExtension(crop.file.name, imageExtension(blob)), {
        type: imageMime(blob),
      });
      onApply(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengolah gambar.");
      setApplying(false);
    }
  };

  const viewportMaxWidth = aspect >= 1 ? "28rem" : `min(22rem, calc(52dvh * ${aspect}))`;

  return (
    <Modal
      open
      onClose={applying ? () => undefined : onCancel}
      title="Atur posisi foto"
      description="Geser foto untuk memilih bagian yang tampil, lalu atur zoom sesuai kebutuhan."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={applying}>
            Batal
          </Button>
          <Button variant="primary" loading={applying} onClick={() => void apply()}>
            Terapkan foto
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="mx-auto w-full" style={{ maxWidth: viewportMaxWidth }}>
          <div
            ref={viewportRef}
            className="relative w-full cursor-grab touch-none overflow-hidden rounded-xl bg-ink/90 select-none active:cursor-grabbing"
            style={{ aspectRatio: String(aspect) }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onLostPointerCapture={endDrag}
          >
            <img
              src={crop.url}
              alt="Pratinjau foto"
              draggable={false}
              className="pointer-events-none absolute max-w-none select-none"
              style={{
                width: `${(layout.displayWidth / layout.viewportWidth) * 100}%`,
                height: `${(layout.displayHeight / layout.viewportHeight) * 100}%`,
                left: `${(layout.left / layout.viewportWidth) * 100}%`,
                top: `${(layout.top / layout.viewportHeight) * 100}%`,
              }}
            />
            <div className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-white/30 ring-inset" />
          </div>
        </div>

        <div className="mx-auto max-w-md space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-ink-2">
            <span>Zoom</span>
            <span>{Math.round(zoom * 100)}%</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-muted">Perkecil</span>
            <input
              type="range"
              min={1}
              max={3}
              step={0.01}
              value={zoom}
              onChange={(event) => updateZoom(Number(event.target.value))}
              className="h-2 flex-1 accent-brand"
              aria-label="Zoom foto"
            />
            <span className="text-xs text-muted">Perbesar</span>
          </div>
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => {
                updateZoom(1);
                setOffset({ x: 0, y: 0 });
              }}
              className="text-xs font-medium text-brand-deep hover:underline"
            >
              Reset posisi
            </button>
          </div>
        </div>

        {error ? <p className="text-center text-xs font-medium text-danger">{error}</p> : null}
      </div>
    </Modal>
  );
}
