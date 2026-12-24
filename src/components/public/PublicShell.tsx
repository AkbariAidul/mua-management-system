"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarPlus, Camera, MapPin, Menu, MessageCircle, Sparkles, X } from "lucide-react";
import { backend } from "@/lib/data";
import { useAsync } from "@/lib/hooks";
import { waLink } from "@/lib/utils";
import type { PublicData } from "@/lib/types";
import { Button } from "@/components/ui";
import { InstallButton } from "@/components/InstallButton";

interface PublicContextValue {
  data: PublicData | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

const PublicContext = createContext<PublicContextValue | null>(null);

export function usePublicData(): PublicContextValue {
  const ctx = useContext(PublicContext);
  if (!ctx) throw new Error("usePublicData must be used inside PublicShell");
  return ctx;
}

const NAV = [
  { href: "/", label: "Beranda" },
  { href: "/layanan", label: "Layanan" },
  { href: "/galeri", label: "Galeri" },
  { href: "/booking", label: "Booking" },
];

const DEFAULT_WA_MESSAGE =
  "Halo Aliyya MakeUp! Saya mau konsultasi dulu soal makeup dan jadwal. Boleh dibantu?";

function normalize(path: string): string {
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
}

function Logo({ name, tone = "dark" }: { name: string; tone?: "dark" | "light" }) {
  return (
    <Link href="/" className="group flex items-center gap-2.5" aria-label={`${name} — Beranda`}>
      <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-ink text-white shadow-[0_10px_20px_-10px_rgba(11,27,63,0.8)] transition-transform group-hover:-rotate-3">
        <span className="font-display text-xl leading-none font-semibold">A</span>
        <span className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full bg-sun ring-2 ring-white" />
      </span>
      <span className="leading-none">
        <span
          className={`block font-display text-[1.12rem] font-semibold tracking-tight ${tone === "light" ? "text-white" : "text-ink"}`}
        >
          {name}
        </span>
        <span
          className={`mt-1 block text-[0.58rem] font-bold tracking-[0.22em] uppercase ${tone === "light" ? "text-sky-200" : "text-muted"}`}
        >
          Makeup & Booking
        </span>
      </span>
    </Link>
  );
}

export function PublicShell({ children }: { children: ReactNode }) {
  const pathname = normalize(usePathname() || "/");
  const { data, error, loading, reload } = useAsync(() => backend.getPublicData(), []);
  const [menuOpen, setMenuOpen] = useState(false);
  const settings = data?.settings;
  const brandName = settings?.brandName ?? "Aliyya MakeUp";
  const waNumber = settings?.whatsapp ?? "";
  const waHref = waLink(waNumber, DEFAULT_WA_MESSAGE);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || (href === "/booking" && pathname.startsWith("/booking"));

  return (
    <PublicContext.Provider value={{ data, loading, error, reload }}>
      <div className="flex min-h-dvh flex-col">
        <header className="sticky top-0 z-50 border-b border-line/60 bg-white/85 backdrop-blur-xl">
          <div className="mx-auto flex h-17 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
            <Logo name={brandName} />

            <nav className="hidden items-center gap-1 rounded-full border border-line/70 bg-white/80 p-1.5 shadow-[0_8px_24px_-18px_rgba(11,27,63,0.4)] lg:flex">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                    isActive(item.href) ? "bg-ink text-white shadow-sm" : "text-ink-2 hover:bg-sky-soft"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </nav>

            <div className="flex items-center gap-2">
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Chat via WhatsApp"
                className="hidden h-10 w-10 place-items-center rounded-xl text-ink-2 transition hover:bg-emerald-50 hover:text-emerald-600 sm:grid"
              >
                <MessageCircle className="h-[1.15rem] w-[1.15rem]" />
              </a>
              <Link href="/booking" className="hidden sm:block">
                <Button size="sm" variant="primary" className="h-10 px-4">
                  <CalendarPlus className="h-4 w-4" />
                  Booking Sekarang
                </Button>
              </Link>
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label={menuOpen ? "Tutup menu" : "Buka menu"}
                aria-expanded={menuOpen}
                className="grid h-10 w-10 place-items-center rounded-xl border border-line bg-white text-ink transition hover:bg-ice lg:hidden"
              >
                {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </div>

          {menuOpen ? (
            <div className="fixed inset-x-0 top-17 bottom-0 z-50 flex flex-col bg-ice/98 px-4 pt-4 pb-6 backdrop-blur-xl lg:hidden">
              <nav className="flex flex-col gap-1.5">
                {NAV.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center justify-between rounded-2xl px-4 py-3.5 text-base font-semibold transition ${
                      isActive(item.href) ? "bg-ink text-white" : "bg-white text-ink shadow-[var(--shadow-card)]"
                    }`}
                  >
                    {item.label}
                    <span aria-hidden className="text-lg opacity-60">
                      →
                    </span>
                  </Link>
                ))}
                <Link
                  href="/booking/status"
                  className="flex items-center justify-between rounded-2xl bg-white px-4 py-3.5 text-base font-semibold text-ink shadow-[var(--shadow-card)]"
                >
                  Cek Status Booking
                  <span aria-hidden className="text-lg opacity-60">
                    →
                  </span>
                </Link>
              </nav>
              <div className="mt-auto flex flex-col gap-3 pt-6">
                <InstallButton className="justify-center rounded-2xl border border-line bg-white py-3" />
                <div className="grid grid-cols-2 gap-3">
                  <a href={waHref} target="_blank" rel="noopener noreferrer">
                    <Button variant="outline" className="w-full">
                      <MessageCircle className="h-4 w-4" />
                      WhatsApp
                    </Button>
                  </a>
                  <Link href="/booking">
                    <Button variant="dark" className="w-full">
                      <CalendarPlus className="h-4 w-4" />
                      Booking
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          ) : null}
        </header>

        <main className="flex-1">
          {children}
          {error && !data ? (
            <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                <span>Gagal memuat data: {error}</span>
                <button type="button" onClick={reload} className="font-bold underline underline-offset-2">
                  Coba lagi
                </button>
              </div>
            </div>
          ) : null}
        </main>

        <PublicFooter data={data} brandName={brandName} waHref={waHref} pathname={pathname} />

        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Konsultasi via WhatsApp"
          className="fixed right-4 bottom-5 z-40 grid h-13 w-13 place-items-center rounded-full bg-[#25D366] text-white shadow-[0_14px_30px_-10px_rgba(37,211,102,0.8)] transition hover:scale-105 active:scale-95 sm:right-6"
        >
          <span className="absolute inset-0 -z-10 animate-ping rounded-full bg-[#25D366]/40 [animation-duration:2.6s]" />
          <MessageCircle className="h-6 w-6" />
        </a>
      </div>
    </PublicContext.Provider>
  );
}

function PublicFooter({
  data,
  brandName,
  waHref,
  pathname,
}: {
  data: PublicData | null;
  brandName: string;
  waHref: string;
  pathname: string;
}) {
  void pathname;
  const settings = data?.settings;
  const year = new Date().getFullYear();
  const instagram = settings?.instagram?.replace(/^@/, "");
  const services = data?.services.slice(0, 5) ?? [];
  const openDays = data?.weeklyHours.filter((d) => d.isOpen) ?? [];
  const summary =
    openDays.length === 7
      ? "Setiap hari"
      : openDays.length > 0 && openDays.length < 7
        ? openDays
            .map((d) => ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"][d.weekday])
            .join(", ")
        : "Jadwal menyusul";

  return (
    <footer className="mt-20 bg-ink text-white sm:mt-28">
      <div className="mx-auto max-w-6xl px-4 pt-14 pb-8 sm:px-6">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-5">
            <Logo name={brandName} tone="light" />
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-sky-100/75">
              {settings?.tagline || "Riasan yang bikin kamu percaya diri di setiap momen."}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              {instagram ? (
                <a
                  href={`https://instagram.com/${instagram}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 px-3.5 py-2 text-xs font-semibold text-white/85 transition hover:border-sky hover:text-white"
                >
                  <Camera className="h-3.5 w-3.5" />
                  @{instagram}
                </a>
              ) : null}
              {settings?.tiktok ? (
                <a
                  href={`https://tiktok.com/@${settings.tiktok.replace(/^@/, "")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 px-3.5 py-2 text-xs font-semibold text-white/85 transition hover:border-sky hover:text-white"
                >
                  <Sparkles className="h-3.5 w-3.5" />@{settings.tiktok.replace(/^@/, "")}
                </a>
              ) : null}
            </div>
          </div>

          <div className="md:col-span-2">
            <p className="text-[0.68rem] font-bold tracking-[0.2em] text-sky-200/70 uppercase">Navigasi</p>
            <ul className="mt-4 space-y-2.5 text-sm text-white/80">
              <li><Link className="transition hover:text-sky" href="/">Beranda</Link></li>
              <li><Link className="transition hover:text-sky" href="/layanan">Layanan & Harga</Link></li>
              <li><Link className="transition hover:text-sky" href="/galeri">Galeri</Link></li>
              <li><Link className="transition hover:text-sky" href="/booking">Booking Online</Link></li>
              <li><Link className="transition hover:text-sky" href="/booking/status">Cek Status Booking</Link></li>
              <li><Link className="transition hover:text-sky" href="/admin">Area Admin</Link></li>
            </ul>
          </div>

          <div className="md:col-span-2">
            <p className="text-[0.68rem] font-bold tracking-[0.2em] text-sky-200/70 uppercase">Layanan</p>
            <ul className="mt-4 space-y-2.5 text-sm text-white/80">
              {services.map((s) => (
                <li key={s.id}>
                  <Link className="transition hover:text-sky" href={`/booking?layanan=${s.slug}`}>
                    {s.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-3">
            <p className="text-[0.68rem] font-bold tracking-[0.2em] text-sky-200/70 uppercase">Kontak</p>
            <ul className="mt-4 space-y-3 text-sm text-white/80">
              {settings?.address ? (
                <li className="flex gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
                  <span>
                    {settings.address}
                    {settings.city ? `, ${settings.city}` : ""}
                  </span>
                </li>
              ) : null}
              <li className="flex gap-2.5">
                <CalendarPlus className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
                <span>Jam operasional: {summary}</span>
              </li>
              {settings?.email ? (
                <li>
                  <a className="transition hover:text-sky" href={`mailto:${settings.email}`}>
                    {settings.email}
                  </a>
                </li>
              ) : null}
            </ul>
            <a href={waHref} target="_blank" rel="noopener noreferrer" className="mt-5 inline-block">
              <Button size="sm" variant="primary">
                <MessageCircle className="h-4 w-4" />
                Chat WhatsApp
              </Button>
            </a>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-white/55 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {brandName}. Semua hak dilindungi.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <InstallButton className="text-white/80 hover:bg-white/10" label="Pasang aplikasi" />
            {backend.isDemo ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sun/15 px-2.5 py-1 font-semibold text-sun">
                Mode demo lokal
              </span>
            ) : null}
            <span>Foto ilustrasi stok: Pexels</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
