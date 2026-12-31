import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatIDR(value: number): string {
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(Math.round(value));
  return `${sign}Rp ${abs.toLocaleString("id-ID")}`;
}

export function formatNumberID(value: number): string {
  return Math.round(value).toLocaleString("id-ID");
}

function terbilang(value: number): string {
  const words = [
    "",
    "satu",
    "dua",
    "tiga",
    "empat",
    "lima",
    "enam",
    "tujuh",
    "delapan",
    "sembilan",
    "sepuluh",
    "sebelas",
  ];
  if (value < 12) return words[value];
  if (value < 20) return `${terbilang(value - 10)} belas`;
  if (value < 100) return `${terbilang(Math.floor(value / 10))} puluh ${terbilang(value % 10)}`;
  if (value < 200) return `seratus ${terbilang(value - 100)}`;
  if (value < 1000) return `${terbilang(Math.floor(value / 100))} ratus ${terbilang(value % 100)}`;
  if (value < 2000) return `seribu ${terbilang(value - 1000)}`;
  if (value < 1_000_000) return `${terbilang(Math.floor(value / 1000))} ribu ${terbilang(value % 1000)}`;
  if (value < 1_000_000_000) return `${terbilang(Math.floor(value / 1_000_000))} juta ${terbilang(value % 1_000_000)}`;
  return `${terbilang(Math.floor(value / 1_000_000_000))} miliar ${terbilang(value % 1_000_000_000)}`;
}

export function formatTerbilang(value: number): string {
  const abs = Math.round(Math.abs(value));
  if (abs === 0) return "nol rupiah";
  const words = terbilang(abs).replace(/\s+/g, " ").trim();
  return `${value < 0 ? "minus " : ""}${words} rupiah`;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** Normalizes Indonesian phone input to 62xxxxxxxxxx for wa.me. */
export function normalizePhone(input: string): string {
  const digits = input.replace(/\D/g, "");
  if (digits.startsWith("62")) return digits;
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

export function isValidPhone(input: string): boolean {
  const phone = normalizePhone(input);
  return /^628[1-9][0-9]{6,11}$/.test(phone);
}

export function waLink(phone: string, message: string): string {
  return `https://wa.me/${normalizePhone(phone)}?text=${encodeURIComponent(message)}`;
}

/** Derives the 1440 variant for stock WebPs; returns the same URL otherwise. */
export function fullImageUrl(url: string): string {
  return url.replace(/-(480|960|1440)\.webp(\?.*)?$/, "-1440.webp");
}

export function stockSrcSet(baseUrl: string): string {
  if (!/\/images\/stock\/[a-z0-9-]+-(480|960|1440)\.webp(\?.*)?$/.test(baseUrl)) return "";
  const base = baseUrl.replace(/-(480|960|1440)\.webp(\?.*)?$/, "");
  return `${base}-480.webp 480w, ${base}-960.webp 960w, ${base}-1440.webp 1440w`;
}

export function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function downloadCsv(filename: string, rows: Array<Array<string | number>>) {
  const csv = rows
    .map((row) =>
      row
        .map((cell) => {
          const text = String(cell ?? "");
          return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
        })
        .join(","),
    )
    .join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
