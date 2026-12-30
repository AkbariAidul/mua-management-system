"use client";

import { useRef, useState, type DragEvent } from "react";
import { ImagePlus, Loader2, Upload, X } from "lucide-react";
import { SmartImage } from "@/components/SmartImage";
import { cn } from "@/lib/utils";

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
  error?: string;
  compact?: boolean;
  previewClassName?: string;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [pickedName, setPickedName] = useState<string | null>(null);
  const shownError = error || localError;

  const pick = async (file: File | null | undefined) => {
    if (!file || busy) return;
    if (!file.type.startsWith("image/")) {
      setLocalError("File harus berupa gambar.");
      return;
    }
    setLocalError(null);
    setPickedName(file.name);
    try {
      await onFile(file);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Gagal mengunggah gambar.");
    }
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
        tabIndex={busy ? -1 : 0}
        aria-label={label ? `Unggah ${label}` : "Unggah gambar"}
        aria-disabled={busy}
        onClick={() => !busy && inputRef.current?.click()}
        onKeyDown={(event) => {
          if ((event.key === "Enter" || event.key === " ") && !busy) {
            event.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragEnter={(event) => {
          event.preventDefault();
          if (!busy) setDragging(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          if (!busy) setDragging(true);
        }}
        onDragLeave={(event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
          setDragging(false);
        }}
        onDrop={onDrop}
        className={cn(
          "relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed p-3 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
          dropClasses,
          busy && "cursor-wait opacity-70",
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
            {!busy && onRemove ? (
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
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" /> : <Upload className="h-3.5 w-3.5 text-brand" />}
              {busy ? "Mengunggah…" : "Tarik foto lain ke sini atau klik untuk mengganti"}
            </div>
          </div>
        ) : (
          <div className={cn("flex w-full flex-col items-center justify-center gap-2", compact ? "px-2 py-5" : "px-3 py-7")}>
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-soft text-brand">
              {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
            </span>
            <span className="text-sm font-semibold text-ink">
              {busy ? "Mengunggah gambar…" : "Tarik foto ke sini atau klik untuk memilih"}
            </span>
            <span className="text-xs text-muted">{pickedName || hint}</span>
          </div>
        )}
      </div>
      {shownError ? <p className="mt-1 text-xs font-medium text-danger">{shownError}</p> : null}
    </div>
  );
}
