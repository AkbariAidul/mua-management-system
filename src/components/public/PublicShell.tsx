"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  CalendarCheck,
  CalendarPlus,
  ChevronRight,
  House,
  Images,
  Menu,
  Sparkles,
  X,
} from "lucide-react";
import { backend } from "@/lib/data";
import { useAsync, useRealtimeRefresh } from "@/lib/hooks";
import { cn, waLink } from "@/lib/utils";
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
  { href: "/", label: "Beranda", icon: House },
  { href: "/layanan", label: "Layanan", icon: Sparkles },
  { href: "/galeri", label: "Galeri", icon: Images },
  { href: "/booking", label: "Booking", icon: CalendarPlus },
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
  const [scrolled, setScrolled] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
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

  useEffect(() => {
    const update = () => {
      const top = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setScrolled(top > 8);
      setScrollProgress(max > 0 ? Math.min(1, Math.max(0, top / max)) : 0);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || (href === "/booking" && pathname.startsWith("/booking"));

  return (
    <PublicContext.Provider value={{ data, loading, error, reload }}>
      <div className="flex min-h-dvh flex-col">
        <header
          className={cn(
            "sticky top-0 z-50 border-b border-line/70 bg-white/85 backdrop-blur-xl transition-shadow duration-300",
            scrolled && "shadow-[0_16px_40px_rgba(122,36,27,0.10)]",
          )}
        >
          <div className="relative mx-auto flex h-[4.25rem] max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand/25 to-transparent"
              aria-hidden="true"
            />
            <BrandLogo name={brandName} className="transition-transform duration-300 hover:scale-[1.02]" />

            <nav
              className="hidden items-center gap-1 rounded-full border border-line/80 bg-paper/70 p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] lg:flex"
              aria-label="Navigasi utama"
            >
              {NAV.map((item) => {
                const active = isActive(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm transition-all duration-300",
                      active
                        ? "bg-brand font-semibold text-white shadow-[0_8px_20px_rgba(122,36,27,0.28)]"
                        : "font-medium text-ink-2 hover:-translate-y-0.5 hover:bg-white hover:text-brand-deep hover:shadow-[0_6px_16px_rgba(122,36,27,0.08)]",
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-3.5 w-3.5 transition-transform duration-300",
                        active ? "text-white" : "text-muted group-hover:scale-110 group-hover:text-brand",
                      )}
                    />
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="flex items-center gap-2 sm:gap-2.5">
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden items-center gap-2 rounded-full border border-moss/15 bg-moss-soft/70 px-3.5 py-2 text-sm font-semibold text-moss transition-all duration-300 hover:-translate-y-0.5 hover:border-moss/30 hover:bg-moss hover:text-white hover:shadow-[0_8px_20px_rgba(18,128,92,0.2)] sm:inline-flex"
              >
                <WhatsAppIcon className="h-4 w-4" />
                WhatsApp
              </a>
              <Link href="/booking" className="hidden sm:block">
                <Button
                  size="sm"
                  variant="primary"
                  className="group h-9 gap-1.5 shadow-[0_8px_20px_rgba(122,36,27,0.22)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_12px_26px_rgba(122,36,27,0.3)]"
                >
                  Booking
                  <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </Button>
              </Link>
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label={menuOpen ? "Tutup menu" : "Buka menu"}
                aria-expanded={menuOpen}
                aria-controls="public-mobile-menu"
                className="grid h-9 w-9 place-items-center rounded-full border border-line-strong bg-white text-ink transition-all duration-300 hover:border-brand hover:text-brand active:scale-90 lg:hidden"
              >
                {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>

            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden" aria-hidden="true">
              <div
                className="h-full origin-left bg-gradient-to-r from-brand via-ochre to-brand transition-transform duration-150 ease-out"
                style={{ transform: `scaleX(${scrollProgress})` }}
              />
            </div>
          </div>
        </header>

        {menuOpen ? (
          <div
            id="public-mobile-menu"
            className="animate-fade-up fixed inset-x-0 top-[4.25rem] bottom-0 z-50 flex flex-col overflow-y-auto bg-paper/95 px-4 pt-3 pb-6 backdrop-blur-xl lg:hidden"
          >
            <nav className="flex flex-col gap-2" aria-label="Navigasi seluler">
              {NAV.map((item, index) => {
                const active = isActive(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    style={{ animationDelay: `${index * 45}ms` }}
                    className={cn(
                      "animate-fade-up group flex items-center justify-between rounded-2xl border px-4 py-3.5 font-display text-lg transition-all duration-300",
                      active
                        ? "border-brand bg-brand text-white shadow-lift"
                        : "border-line bg-white text-ink hover:border-brand/30 hover:bg-brand-soft/50",
                    )}
                  >
                    <span className="flex items-center gap-3">
                      <span
                        className={cn(
                          "grid h-9 w-9 place-items-center rounded-xl transition-colors",
                          active ? "bg-white/15 text-white" : "bg-brand-soft text-brand",
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      {item.label}
                    </span>
                    <ChevronRight
                      className={cn(
                        "h-4 w-4 transition-transform duration-300 group-hover:translate-x-1",
                        active ? "text-white/80" : "text-muted",
                      )}
                    />
                  </Link>
                );
              })}
              <Link
                href="/booking/status"
                style={{ animationDelay: `${NAV.length * 45}ms` }}
                className="animate-fade-up group flex items-center justify-between rounded-2xl border border-line bg-white px-4 py-3.5 font-display text-lg text-ink transition-all duration-300 hover:border-brand/30 hover:bg-brand-soft/50"
              >
                <span className="flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-moss-soft text-moss">
                    <CalendarCheck className="h-4 w-4" />
                  </span>
                  Cek status booking
                </span>
                <ChevronRight className="h-4 w-4 text-muted transition-transform duration-300 group-hover:translate-x-1" />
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
                  className="inline-flex items-center gap-1.5 transition-colors hover:text-white"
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
