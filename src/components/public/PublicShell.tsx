"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarPlus, Menu, X } from "lucide-react";
import { backend } from "@/lib/data";
import { useAsync, useRealtimeRefresh } from "@/lib/hooks";
import { waLink } from "@/lib/utils";
import type { PublicData } from "@/lib/types";
import { Button } from "@/components/ui";
import { InstallButton } from "@/components/InstallButton";
import { BrandLogo } from "@/components/BrandLogo";
import { WhatsAppIcon } from "@/components/WhatsAppIcon";
import { Breadcrumb, type BreadcrumbItem } from "@/components/Breadcrumb";

function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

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

const DEFAULT_BRAND = "RiasFlow";
const PUBLIC_CACHE_PREFIX = "riasflow.public.v1";

function publicCacheKey(): string {
  return `${PUBLIC_CACHE_PREFIX}:${backend.isDemo ? "demo" : "live"}`;
}

function readPublicCache(): PublicData | null {
  try {
    const raw = window.localStorage.getItem(publicCacheKey());
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PublicData;
    return parsed && parsed.settings && Array.isArray(parsed.services) && Array.isArray(parsed.galleryItems)
      ? parsed
      : null;
  } catch {
    return null;
  }
}

function writePublicCache(data: PublicData): void {
  try {
    window.localStorage.setItem(publicCacheKey(), JSON.stringify(data));
  } catch {
    // Storage full or unavailable; live data still works without cache.
  }
}

function normalize(path: string): string {
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
}

function breadcrumbFor(pathname: string): BreadcrumbItem[] | null {
  if (pathname === "/layanan") return [{ label: "Beranda", href: "/" }, { label: "Layanan" }];
  if (pathname === "/galeri") return [{ label: "Beranda", href: "/" }, { label: "Galeri" }];
  if (pathname === "/booking") return [{ label: "Beranda", href: "/" }, { label: "Booking" }];
  if (pathname === "/booking/status") {
    return [{ label: "Beranda", href: "/" }, { label: "Booking", href: "/booking" }, { label: "Cek status" }];
  }
  return null;
}

export function PublicShell({ children }: { children: ReactNode }) {
  const pathname = normalize(usePathname() || "/");
  const { data, error, loading, reload, setData } = useAsync(
    async () => {
      const fresh = await backend.getPublicData();
      writePublicCache(fresh);
      return fresh;
    },
    [],
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const settings = data?.settings;
  const brandName = settings?.brandName || DEFAULT_BRAND;
  const waNumber = settings?.whatsapp ?? "";
  const waHref = waLink(
    waNumber,
    `Halo ${brandName}! Saya mau konsultasi dulu soal makeup dan jadwal. Boleh dibantu?`,
  );
  const breadcrumb = breadcrumbFor(pathname);

  // Public profile, services, gallery, settings, and reviews refresh in realtime.
  useRealtimeRefresh(reload);

  useEffect(() => {
    const cached = readPublicCache();
    if (cached) setData(cached);
  }, [setData]);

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
        <header className="sticky top-0 z-50 border-b border-line bg-white/95 backdrop-blur">
          <div className="mx-auto flex h-[4.25rem] max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
            <BrandLogo name={brandName} />

            <nav className="hidden items-center gap-1 lg:flex" aria-label="Navigasi utama">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive(item.href) ? "page" : undefined}
                  className={`rounded-full px-4 py-2 text-sm transition-colors ${
                    isActive(item.href)
                      ? "bg-brand-soft font-semibold text-brand-deep"
                      : "font-medium text-ink-2 hover:bg-paper hover:text-ink"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </nav>

            <div className="flex items-center gap-2 sm:gap-3">
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-ink-2 transition-colors hover:bg-paper hover:text-ink sm:inline-flex"
              >
                <WhatsAppIcon className="h-4 w-4" />
                WhatsApp
              </a>
              <Link href="/booking" className="hidden sm:block">
                <Button size="sm" variant="primary" className="h-9">
                  Booking
                </Button>
              </Link>
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label={menuOpen ? "Tutup menu" : "Buka menu"}
                aria-expanded={menuOpen}
                className="grid h-9 w-9 place-items-center rounded-full border border-line-strong bg-white text-ink transition-colors hover:border-brand hover:text-brand lg:hidden"
              >
                {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </div>
        </header>

        {menuOpen ? (
          <div className="fixed inset-x-0 top-[4.25rem] bottom-0 z-50 flex flex-col overflow-y-auto bg-paper px-4 pt-2 pb-6 lg:hidden">
            <nav className="flex flex-col" aria-label="Navigasi seluler">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center justify-between border-b border-line py-4 font-display text-xl ${
                    isActive(item.href) ? "text-brand" : "text-ink"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
              <Link
                href="/booking/status"
                className="flex items-center justify-between border-b border-line py-4 font-display text-xl text-ink"
              >
                Cek status booking
              </Link>
            </nav>
            <div className="mt-auto flex flex-col gap-3 pt-8">
              <InstallButton className="justify-center rounded-md border border-line-strong bg-white py-2.5" />
              <div className="grid grid-cols-2 gap-3">
                <a href={waHref} target="_blank" rel="noopener noreferrer">
                  <Button variant="outline" className="w-full">
                    <WhatsAppIcon className="h-4 w-4" />
                    WhatsApp
                  </Button>
                </a>
                <Link href="/booking">
                  <Button variant="primary" className="w-full">
                    <CalendarPlus className="h-4 w-4" />
                    Booking
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        ) : null}

        <main className="flex-1">
          {breadcrumb ? (
            <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-6 sm:pt-5">
              <Breadcrumb items={breadcrumb} separator="slash" />
            </div>
          ) : null}
          {children}
          {error && !data ? (
            <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-danger">
                <span>Gagal memuat data: {error}</span>
                <button type="button" onClick={reload} className="font-medium underline underline-offset-2">
                  Coba lagi
                </button>
              </div>
            </div>
          ) : null}
        </main>

        <PublicFooter data={data} brandName={brandName} waHref={waHref} />

        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Konsultasi via WhatsApp"
          className="fixed right-4 bottom-5 z-40 grid h-12 w-12 place-items-center rounded-full bg-moss text-white shadow-[0_12px_28px_rgba(18,128,92,0.3)] transition-transform hover:scale-105 sm:right-6"
        >
          <WhatsAppIcon className="h-6 w-6" />
        </a>
      </div>
    </PublicContext.Provider>
  );
}

function PublicFooter({
  data,
  brandName,
  waHref,
}: {
  data: PublicData | null;
  brandName: string;
  waHref: string;
}) {
  const settings = data?.settings;
  const tagline = settings?.tagline?.trim();
  const footerTagline =
    tagline && tagline !== "Riasan yang bikin kamu percaya diri di setiap momen."
      ? tagline
      : "Riasan yang bikin kamu percaya diri di setiap momen, dari wisuda, pernikahan, engagement, pesta, hingga photoshoot.";
  const year = new Date().getFullYear();
  const instagram = settings?.instagram?.replace(/^@/, "");
  const tiktok = settings?.tiktok?.replace(/^@/, "");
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
      <div className="h-1 w-full bg-brand" />
      <div className="mx-auto max-w-6xl px-4 pt-14 pb-8 sm:px-6">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-5">
            <BrandLogo name={brandName} tone="light" />
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-white/65">
              {footerTagline}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-white/70">
              {instagram ? (
                <a
                  href={`https://instagram.com/${instagram}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 border-b border-white/25 pb-0.5 transition-colors hover:border-white hover:text-white"
                  aria-label={`Instagram @${instagram}`}
                >
                  <InstagramIcon className="h-4 w-4 shrink-0" />
                  @{instagram}
                </a>
              ) : null}
              {tiktok ? (
                <a
                  href={`https://tiktok.com/@${tiktok}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="border-b border-white/25 pb-0.5 transition-colors hover:border-white hover:text-white"
                >
                  TikTok @{tiktok}
                </a>
              ) : null}
            </div>
          </div>

          <div className="md:col-span-2">
            <p className="text-[0.8rem] font-medium text-white/50">Navigasi</p>
            <ul className="mt-4 space-y-2.5 text-sm text-white/75">
              <li><Link className="transition-colors hover:text-white" href="/">Beranda</Link></li>
              <li><Link className="transition-colors hover:text-white" href="/layanan">Layanan & harga</Link></li>
              <li><Link className="transition-colors hover:text-white" href="/galeri">Galeri</Link></li>
              <li><Link className="transition-colors hover:text-white" href="/booking">Booking online</Link></li>
              <li><Link className="transition-colors hover:text-white" href="/booking/status">Cek status booking</Link></li>
              <li><Link className="transition-colors hover:text-white" href="/admin">Area admin</Link></li>
            </ul>
          </div>

          <div className="md:col-span-2">
            <p className="text-[0.8rem] font-medium text-white/50">Layanan</p>
            <ul className="mt-4 space-y-2.5 text-sm text-white/75">
              {services.map((s) => (
                <li key={s.id}>
                  <Link className="transition-colors hover:text-white" href={`/booking?layanan=${s.slug}`}>
                    {s.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-3">
            <p className="text-[0.8rem] font-medium text-white/50">Kontak</p>
            <ul className="mt-4 space-y-2.5 text-sm text-white/75">
              {settings?.address ? (
                <li>
                  {settings.address}
                  {settings.city ? `, ${settings.city}` : ""}
                </li>
              ) : null}
              <li>Jam operasional: {summary}</li>
              {settings?.email ? (
                <li>
                  <a className="transition-colors hover:text-white" href={`mailto:${settings.email}`}>
                    {settings.email}
                  </a>
                </li>
              ) : null}
            </ul>
            <a href={waHref} target="_blank" rel="noopener noreferrer" className="mt-5 inline-block">
              <Button size="sm" variant="primary">
                <WhatsAppIcon className="h-4 w-4" />
                Chat WhatsApp
              </Button>
            </a>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-white/45 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {brandName}. Semua hak dilindungi.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <InstallButton className="text-white/70 hover:text-white" label="Pasang aplikasi" />
            {backend.isDemo ? <span className="text-white/60">Mode demo lokal</span> : null}
          </div>
        </div>
      </div>
    </footer>
  );
}
