"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, ExternalLink, LogOut, Menu, Sparkles, X } from "lucide-react";
import { backend } from "@/lib/data";
import { cn } from "@/lib/utils";
import type { AdminSession, AdminSnapshot } from "@/lib/types";
import { Badge, LoadingBlock, Spinner } from "@/components/ui";
import {
  ACCOUNTING_NAV,
  CONTENT_NAV,
  FINANCE_EXTRA_NAV,
  MOBILE_TABS,
  PRIMARY_NAV,
  SETTINGS_NAV,
  isNavActive,
  type NavItem,
} from "./nav";

interface AdminContextValue {
  session: AdminSession;
  snapshot: AdminSnapshot | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function useAdmin(): AdminContextValue {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error("useAdmin must be used inside AdminShell");
  return ctx;
}

function normalize(path: string): string {
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
}

function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/admin" className="flex items-center gap-2.5">
      <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-ink text-white">
        <span className="font-display text-lg leading-none font-semibold">A</span>
        <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-sun ring-2 ring-white" />
      </span>
      {!compact ? (
        <span className="leading-none">
          <span className="block font-display text-base font-semibold tracking-tight text-ink">Aliyya MakeUp</span>
          <span className="mt-1 block text-[0.55rem] font-bold tracking-[0.2em] text-muted uppercase">Panel Admin</span>
        </span>
      ) : null}
    </Link>
  );
}

function SidebarLink({ item, pathname, badge }: { item: NavItem; pathname: string; badge?: number }) {
  const active = isNavActive(pathname, item.href);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      className={cn(
        "group flex items-center gap-2.5 rounded-xl px-3 py-2 text-[0.82rem] font-semibold transition",
        active ? "bg-ink text-white shadow-[0_10px_20px_-14px_rgba(11,27,63,0.9)]" : "text-ink-2 hover:bg-sky-soft/70 hover:text-ink",
      )}
    >
      <Icon className={cn("h-4 w-4 shrink-0", active ? "text-sky" : "text-muted group-hover:text-sky-deep")} />
      <span className="truncate">{item.label}</span>
      {badge ? (
        <span className={cn("ml-auto rounded-full px-1.5 py-0.5 text-[0.62rem] font-bold", active ? "bg-sun text-ink" : "bg-rose-100 text-rose-700")}>
          {badge}
        </span>
      ) : null}
    </Link>
  );
}

function SidebarSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 px-3 text-[0.6rem] font-bold tracking-[0.18em] text-muted/80 uppercase">{title}</p>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = normalize(usePathname() || "/admin");
  const router = useRouter();
  const [session, setSession] = useState<AdminSession | null | undefined>(undefined);
  const [snapshot, setSnapshot] = useState<AdminSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [accountingOpen, setAccountingOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const reloadingRef = useRef(false);

  const fetchSnapshot = useCallback(async () => {
    const snap = await backend.adminSnapshot();
    setSnapshot(snap);
    setError(null);
  }, []);

  const reload = useCallback(async () => {
    if (reloadingRef.current) return;
    reloadingRef.current = true;
    try {
      await fetchSnapshot();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Gagal memuat data admin.";
      setError(message);
      if (/sesi admin|jwt|not admin|bukan admin/i.test(message)) {
        await backend.logout().catch(() => undefined);
        router.replace("/admin/login");
        return;
      }
      throw err;
    } finally {
      reloadingRef.current = false;
    }
  }, [fetchSnapshot, router]);

  useEffect(() => {
    let cancelled = false;
    backend
      .getSession()
      .then((s) => {
        if (cancelled) return;
        setSession(s);
        if (!s) router.replace(`/admin/login/?next=${encodeURIComponent(pathname)}`);
      })
      .catch(() => {
        if (!cancelled) setSession(null);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    setLoading(true);
    fetchSnapshot()
      .catch((err: unknown) => {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : "Gagal memuat data admin.";
        setError(message);
        if (/sesi admin|jwt|not admin|bukan admin/i.test(message)) {
          backend.logout().finally(() => router.replace("/admin/login"));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session, fetchSnapshot, router]);

  useEffect(() => {
    setMobileMenuOpen(false);
    if (pathname.startsWith("/admin/akuntansi")) setAccountingOpen(true);
  }, [pathname]);

  const pendingVerification = snapshot?.payments.filter((p) => p.status === "pending" && (p.proofUrl || p.proofNote)).length ?? 0;

  const logout = async () => {
    await backend.logout().catch(() => undefined);
    router.replace("/admin/login");
  };

  if (session === undefined) {
    return <LoadingBlock label="Memeriksa sesi admin…" />;
  }
  if (!session) {
    return <LoadingBlock label="Mengarahkan ke halaman masuk…" />;
  }

  const ctxValue: AdminContextValue = { session, snapshot, loading, error, reload };

  const isActiveGroup = (items: NavItem[]) => items.some((i) => isNavActive(pathname, i.href));

  return (
    <AdminContext.Provider value={ctxValue}>
      <div className="min-h-dvh bg-[#f2f7fd]">
        {/* Desktop sidebar */}
        <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-line/80 bg-white lg:flex">
          <div className="flex h-16 items-center px-5">
            <BrandMark />
          </div>
          <nav className="no-scrollbar flex-1 space-y-5 overflow-y-auto px-3 pt-2 pb-4">
            <SidebarSection title="Utama">
              {PRIMARY_NAV.map((item) => (
                <SidebarLink key={item.href} item={item} pathname={pathname} badge={item.href === "/admin/pembayaran" ? pendingVerification : undefined} />
              ))}
            </SidebarSection>

            <SidebarSection title="Konten">
              {CONTENT_NAV.map((item) => (
                <SidebarLink key={item.href} item={item} pathname={pathname} />
              ))}
            </SidebarSection>

            <div>
              <button
                type="button"
                onClick={() => setAccountingOpen((v) => !v)}
                aria-expanded={accountingOpen}
                className={cn(
                  "mb-1.5 flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition hover:bg-sky-soft/60",
                  isActiveGroup(ACCOUNTING_NAV) && "bg-sky-soft/50",
                )}
              >
                <span className="flex items-center gap-2">
                  <span className="grid h-6 w-6 place-items-center rounded-lg bg-sky text-ink">
                    <Sparkles className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-[0.72rem] font-bold tracking-[0.14em] text-ink uppercase">Akuntansi</span>
                </span>
                <ChevronDown className={cn("h-4 w-4 text-muted transition-transform", accountingOpen && "rotate-180")} />
              </button>
              {accountingOpen ? (
                <div className="space-y-0.5 border-l-2 border-line/70 pl-2">
                  {ACCOUNTING_NAV.map((item) => (
                    <SidebarLink key={item.href} item={item} pathname={pathname} />
                  ))}
                </div>
              ) : null}
            </div>

            <SidebarSection title="Lainnya">
              {[...FINANCE_EXTRA_NAV, SETTINGS_NAV].map((item) => (
                <SidebarLink key={item.href} item={item} pathname={pathname} />
              ))}
            </SidebarSection>
          </nav>

          <div className="border-t border-line/80 p-3">
            <div className="flex items-center gap-2.5 rounded-2xl bg-ice px-3 py-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink text-xs font-bold text-white">
                {(session.email[0] ?? "A").toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-ink">{session.email}</p>
                <p className="text-[0.65rem] font-semibold text-muted">
                  {session.isDemo ? "Mode demo lokal" : "Owner / Admin"}
                </p>
              </div>
              <button
                type="button"
                onClick={logout}
                aria-label="Keluar"
                title="Keluar"
                className="grid h-8 w-8 place-items-center rounded-lg text-muted transition hover:bg-white hover:text-rose-600"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
            <Link
              href="/"
              target="_blank"
              className="mt-2 flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-muted transition hover:bg-sky-soft/60 hover:text-ink"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Lihat situs publik
            </Link>
          </div>
        </aside>

        {/* Mobile top bar */}
        <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-line/70 bg-white/90 px-4 backdrop-blur-xl lg:hidden">
          <BrandMark />
          <div className="flex items-center gap-2">
            {backend.isDemo ? (
              <Badge tone="sun" className="text-[0.6rem]">
                Demo
              </Badge>
            ) : null}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu admin"
              className="grid h-9 w-9 place-items-center rounded-xl border border-line bg-white text-ink"
            >
              <Menu className="h-4.5 w-4.5" />
            </button>
          </div>
        </header>

        {/* Mobile slide-over menu */}
        {mobileMenuOpen ? (
          <div className="fixed inset-0 z-[70] lg:hidden" role="dialog" aria-modal="true" aria-label="Menu admin">
            <div className="absolute inset-0 bg-ink/45 backdrop-blur-sm" onClick={() => setMobileMenuOpen(false)} />
            <div className="absolute inset-y-0 right-0 flex w-[84%] max-w-xs flex-col bg-white shadow-2xl">
              <div className="flex h-16 items-center justify-between border-b border-line/70 px-4">
                <div>
                  <p className="text-sm font-bold text-ink">Menu Admin</p>
                  <p className="mt-0.5 truncate text-[0.68rem] text-muted">{session.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Tutup menu"
                  className="grid h-9 w-9 place-items-center rounded-xl border border-line text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
                <SidebarSection title="Utama">
                  {PRIMARY_NAV.map((item) => (
                    <SidebarLink key={item.href} item={item} pathname={pathname} badge={item.href === "/admin/pembayaran" ? pendingVerification : undefined} />
                  ))}
                </SidebarSection>
                <SidebarSection title="Konten">
                  {CONTENT_NAV.map((item) => (
                    <SidebarLink key={item.href} item={item} pathname={pathname} />
                  ))}
                </SidebarSection>
                <SidebarSection title="Akuntansi">
                  {ACCOUNTING_NAV.map((item) => (
                    <SidebarLink key={item.href} item={item} pathname={pathname} />
                  ))}
                </SidebarSection>
                <SidebarSection title="Lainnya">
                  {[...FINANCE_EXTRA_NAV, SETTINGS_NAV].map((item) => (
                    <SidebarLink key={item.href} item={item} pathname={pathname} />
                  ))}
                </SidebarSection>
              </nav>
              <div className="space-y-2 border-t border-line/70 p-4">
                <Link href="/" target="_blank" className="flex items-center justify-center gap-1.5 rounded-xl border border-line px-3 py-2.5 text-xs font-bold text-ink">
                  <ExternalLink className="h-3.5 w-3.5" />
                  Lihat situs publik
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-rose-50 px-3 py-2.5 text-xs font-bold text-rose-700"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Keluar
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Main content */}
        <div className="lg:pl-64">
          <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-28 sm:px-6 lg:px-8 lg:pt-8 lg:pb-12">
            {loading && !snapshot ? (
              <LoadingBlock label="Memuat data admin…" />
            ) : error && !snapshot ? (
              <div className="rounded-3xl border border-rose-200 bg-rose-50 p-6 text-center">
                <p className="font-bold text-rose-800">Data admin gagal dimuat</p>
                <p className="mt-1 text-sm text-rose-700">{error}</p>
                <button
                  type="button"
                  onClick={() => {
                    void reload().catch(() => undefined);
                  }}
                  className="mt-4 rounded-xl bg-ink px-4 py-2 text-sm font-bold text-white"
                >
                  Coba lagi
                </button>
              </div>
            ) : (
              <>
                {error ? (
                  <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800">
                    <span>{error}</span>
                    <button type="button" onClick={() => reload().catch(() => undefined)} className="font-bold underline">
                      Muat ulang
                    </button>
                  </div>
                ) : null}
                {children}
              </>
            )}
          </main>
        </div>

        {/* Mobile bottom tab bar */}
        <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line/80 bg-white/95 backdrop-blur-xl lg:hidden">
          <div className="mx-auto grid max-w-md grid-cols-5 px-2 pt-1.5 pb-1.5">
            {MOBILE_TABS.map((tab) => {
              const active = tab.href === "/admin/akuntansi"
                ? pathname.startsWith("/admin/akuntansi")
                : isNavActive(pathname, tab.href);
              const Icon = tab.icon;
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-[0.62rem] font-bold transition",
                    active ? "text-ink" : "text-muted",
                  )}
                >
                  <span className={cn("grid h-7 w-10 place-items-center rounded-full transition", active ? "bg-sky-soft text-sky-deep" : "text-muted")}>
                    <Icon className="h-4.5 w-4.5" />
                  </span>
                  {tab.label}
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </AdminContext.Provider>
  );
}

export function AdminRefreshing() {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted">
      <Spinner className="h-3.5 w-3.5" />
      Menyegarkan…
    </span>
  );
}
