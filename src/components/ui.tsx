"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Check as CheckIcon, Info, X, Loader2, Inbox } from "lucide-react";
import { cn } from "@/lib/utils";

/* ---------------------------------- Button --------------------------------- */

type ButtonVariant = "primary" | "dark" | "secondary" | "ghost" | "danger" | "outline" | "sun";
type ButtonSize = "sm" | "md" | "lg" | "icon";

const buttonVariants: Record<ButtonVariant, string> = {
  primary: "bg-brand text-white shadow-[0_8px_20px_rgba(17,120,179,0.24)] hover:bg-brand-deep hover:shadow-[0_10px_24px_rgba(17,120,179,0.3)]",
  dark: "bg-ink text-white hover:bg-ink-2",
  secondary: "bg-brand-soft text-brand-deep hover:bg-brand-soft-deep",
  outline: "border border-line-strong bg-white text-ink-2 hover:border-brand hover:text-brand",
  ghost: "text-ink-2 hover:bg-paper hover:text-ink",
  danger: "bg-danger text-white hover:bg-[#b91f30]",
  sun: "border border-ochre/25 bg-ochre-soft text-ochre hover:border-ochre",
};

const buttonSizes: Record<ButtonSize, string> = {
  sm: "h-9 rounded-full px-4 text-xs gap-1.5",
  md: "h-10 rounded-full px-5 text-sm gap-2",
  lg: "h-12 rounded-full px-6 text-sm gap-2",
  icon: "h-10 w-10 justify-center rounded-full",
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  className,
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={cn(
        "inline-flex shrink-0 items-center justify-center font-semibold whitespace-nowrap transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-50",
        buttonVariants[variant],
        buttonSizes[size],
        className,
      )}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
}

/* ---------------------------------- Cards ---------------------------------- */

export function Card({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...props} className={cn("rounded-2xl border border-line bg-white shadow-card", className)}>
      {children}
    </div>
  );
}

export function SectionTitle({
  eyebrow,
  title,
  description,
  align = "left",
  className,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  align?: "left" | "center";
  className?: string;
}) {
  return (
    <div className={cn("max-w-2xl", align === "center" && "mx-auto text-center", className)}>
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <h2 className="mt-3.5 font-display text-[1.9rem] leading-[1.2] text-ink sm:text-4xl">
        {title}
      </h2>
      {description ? <p className="mt-3.5 text-[0.95rem] leading-relaxed text-muted">{description}</p> : null}
    </div>
  );
}

/* ---------------------------------- Badge ---------------------------------- */

type BadgeTone = "sky" | "sun" | "mint" | "rose" | "ink" | "neutral" | "violet";

const badgeTones: Record<BadgeTone, string> = {
  sky: "bg-brand-soft text-brand-deep",
  sun: "bg-ochre-soft text-ochre",
  mint: "bg-moss-soft text-moss",
  rose: "bg-danger-soft text-danger",
  ink: "bg-ink text-white",
  neutral: "border border-line bg-paper text-muted",
  violet: "bg-brand-soft text-brand-deep",
};

export function Badge({
  tone = "sky",
  className,
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap",
        badgeTones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/* ---------------------------------- Inputs --------------------------------- */

export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label?: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block", className)}>
      {label ? <span className="label">{label}</span> : null}
      {children}
      {hint && !error ? <span className="mt-1 block text-xs text-muted">{hint}</span> : null}
      {error ? <span className="mt-1 block text-xs font-medium text-danger">{error}</span> : null}
    </label>
  );
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn("field", className)} />;
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...props} className={cn("field pr-10", className)}>
      {children}
    </select>
  );
}

export function NumberInput({
  className,
  onKeyDown,
  onPaste,
  step = 1,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Input
      {...props}
      type="number"
      inputMode="numeric"
      step={step}
      className={className}
      onKeyDown={(event) => {
        const isShortcut = event.ctrlKey || event.metaKey || event.altKey;
        if (!isShortcut && event.key.length === 1 && !/\d/.test(event.key)) {
          event.preventDefault();
          return;
        }
        onKeyDown?.(event);
      }}
      onPaste={(event) => {
        if (!/^\d+$/.test(event.clipboardData.getData("text").trim())) {
          event.preventDefault();
          return;
        }
        onPaste?.(event);
      }}
    />
  );
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cn("field min-h-24 resize-y", className)} />;
}

/* ---------------------------------- Modal ---------------------------------- */

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;
  const widths = { sm: "max-w-md", md: "max-w-xl", lg: "max-w-3xl", xl: "max-w-5xl" };

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-ink/50 p-0 sm:items-center sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      role="presentation"
    >
      <div
        ref={boxRef}
        role="dialog"
        aria-modal="true"
        className={cn(
          "flex max-h-[92dvh] w-full animate-fade-up flex-col overflow-hidden rounded-t-2xl border border-line bg-white shadow-lift sm:rounded-2xl",
          widths[size],
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
          <div>
            <h3 className="font-display text-lg text-ink sm:text-xl">{title}</h3>
            {description ? <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">{description}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-paper hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer ? (
          <div className="flex flex-wrap justify-end gap-2 border-t border-line bg-paper px-5 py-4 sm:px-6">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

/* ------------------------------ Image preview ------------------------------ */

export function ImagePreview({
  open,
  onClose,
  src,
  alt,
  label,
}: {
  open: boolean;
  onClose: () => void;
  src: string | null | undefined;
  alt: string;
  label?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopImmediatePropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey, true);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open || !src || typeof document === "undefined") return null;
  const closeOnBackdrop = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex flex-col bg-ink/95"
      role="dialog"
      aria-modal="true"
      aria-label={label ?? alt}
      onMouseDown={closeOnBackdrop}
    >
      <div className="flex items-center justify-between gap-4 px-4 py-4 text-white sm:px-6">
        <p className="min-w-0 truncate text-sm font-medium">{label ?? alt}</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup pratinjau"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/20 text-white transition-colors hover:bg-white/10"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <div
        className="flex flex-1 items-center justify-center overflow-hidden px-3 pb-6 sm:px-10"
        onMouseDown={closeOnBackdrop}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} className="max-h-full max-w-full rounded-lg object-contain" />
      </div>
    </div>,
    document.body,
  );
}

/* ------------------------------- Loading/Empty ------------------------------ */

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("h-5 w-5 animate-spin text-brand", className)} aria-hidden />;
}

export function LoadingBlock({ label = "Memuat data…" }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-20 text-sm text-muted">
      <Spinner className="h-6 w-6" />
      {label}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-line-strong bg-white px-6 py-14 text-center">
      <div className="grid h-11 w-11 place-items-center rounded-xl bg-brand-soft text-brand-deep">
        {icon ?? <Inbox className="h-5 w-5" />}
      </div>
      <div>
        <p className="font-medium text-ink">{title}</p>
        {description ? <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

/* ---------------------------------- Toast ---------------------------------- */

type ToastTone = "success" | "error" | "info";
interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
}

const ToastContext = createContext<{ show: (message: string, tone?: ToastTone) => void } | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const counter = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const show = useCallback(
    (message: string, tone: ToastTone = "success") => {
      counter.current += 1;
      const id = counter.current;
      setToasts((list) => [...list.slice(-3), { id, tone, message }]);
      window.setTimeout(() => dismiss(id), 4200);
    },
    [dismiss],
  );

  const value = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-4 z-[120] flex flex-col items-center gap-2 px-4"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={cn(
              "pointer-events-auto flex max-w-md animate-fade-up items-start gap-2.5 rounded-lg px-4 py-3 text-sm font-medium",
              toast.tone === "success" && "bg-ink text-white",
              toast.tone === "error" && "bg-danger text-white",
              toast.tone === "info" && "border border-line bg-white text-ink",
            )}
          >
            {toast.tone === "success" ? <CheckIcon className="mt-0.5 h-4 w-4 shrink-0" /> : null}
            {toast.tone === "error" ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> : null}
            {toast.tone === "info" ? <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand" /> : null}
            <span className="leading-snug">{toast.message}</span>
            <button
              type="button"
              aria-label="Tutup notifikasi"
              onClick={() => dismiss(toast.id)}
              className="ml-1 shrink-0 rounded p-0.5 opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}

/** Runs an async action with a busy flag and toast on error. */
export function useAction() {
  const { show } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const run = useCallback(
    async (key: string, fn: () => Promise<void>, successMessage?: string) => {
      setBusy(key);
      try {
        await fn();
        if (successMessage) show(successMessage, "success");
        return true;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Terjadi kesalahan.";
        show(message, "error");
        return false;
      } finally {
        setBusy(null);
      }
    },
    [show],
  );
  return { busy, run, show };
}

/* -------------------------------- Copy button ------------------------------- */

export function CopyButton({ text, label = "Salin", className }: { text: string; label?: string; className?: string }) {
  const { show } = useToast();
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          show("Berhasil disalin.", "success");
        } catch {
          show("Gagal menyalin. Salin secara manual.", "error");
        }
      }}
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-brand-deep transition-colors hover:bg-brand-soft",
        className,
      )}
    >
      {label}
    </button>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between", className)}>
      <div className="min-w-0 sm:flex-1">
        <h1 className="font-display text-[1.65rem] leading-tight text-ink sm:text-3xl">{title}</h1>
        {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2 sm:shrink-0">{actions}</div> : null}
    </div>
  );
}
