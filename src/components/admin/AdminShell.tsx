"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, ExternalLink, LogOut, Menu, X } from "lucide-react";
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
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand text-sm font-bold text-white shadow-[0_6px_16px_rgba(36,71,249,0.28)]">
        A
      </span>
      <span className="flex flex-col">
        <span className="font-display text-[0.95rem] leading-none text-ink">Aliyya MakeUp</span>
        {!compact ? <span className="mt-1 text-xs text-muted">Panel admin</span> : null}
      </span>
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
        "group flex items-center gap-2.5 rounded-xl px-3 py-2 text-[0.82rem] font-medium transition-colors",
        active ? "bg-brand-soft font-semibold text-brand-deep" : "text-ink-2 hover:bg-paper hover:text-ink",
      )}
    >
      <Icon className={cn("h-4 w-4 shrink-0", active ? "text-brand" : "text-muted group-hover:text-brand")} />
      <span className="truncate">{item.label}</span>
      {badge ? (
        <span
          className={cn(
            "ml-auto rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums",
            active ? "bg-brand text-white" : "bg-danger-soft text-danger",
          )}
        >
          {badge}
        </span>
      ) : null}
    </Link>
  );
}

function SidebarSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 px-3 text-xs font-semibold text-muted">{title}</p>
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
      <div className="min-h-dvh bg-paper">
        {/* Desktop sidebar */}
        <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-line bg-white lg:flex">
          <div className="flex h-16 items-center border-b border-line px-5">
            <BrandMark />
          </div>
          <nav className="no-scrollbar flex-1 space-y-5 overflow-y-auto px-3 py-4">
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
                  "mb-1.5 flex w-full items-center justify-between rounded-lg px-3 py-2 text-left transition-colors hover:bg-paper",
                  isActiveGroup(ACCOUNTING_NAV) && "bg-paper",
                )}
              >
                <span className="text-xs font-medium text-muted">Akuntansi</span>
                <ChevronDown className={cn("h-4 w-4 text-muted transition-transform", accountingOpen && "rotate-180")} />
              </button>
              {accountingOpen ? (
                <div className="space-y-0.5 border-l border-line pl-2">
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

          <div className="border-t border-line p-3">
            <div className="flex items-center gap-2.5 rounded-xl bg-paper px-3 py-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-semibold text-brand-deep">
                {(session.email[0] ?? "A").toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-ink">{session.email}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {session.isDemo ? "Mode demo lokal" : "Owner atau admin"}
                </p>
              </div>
              <button
                type="button"
                onClick={logout}
                aria-label="Keluar"
                title="Keluar"
                className="grid h-8 w-8 place-items-center rounded-md text-muted transition-colors hover:bg-white hover:text-danger"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
            <Link
              href="/"
              target="_blank"
              className="mt-2 flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-muted transition-colors hover:bg-paper hover:text-ink"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Lihat situs publik
            </Link>
          </div>
        </aside>

        {/* Mobile top bar */}
        <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-line bg-white px-4 lg:hidden">
          <BrandMark compact />
          <div className="flex items-center gap-2">
            {backend.isDemo ? (
              <Badge tone="neutral" className="text-xs">
                Demo
              </Badge>
            ) : null}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu admin"
              className="grid h-9 w-9 place-items-center rounded-full border border-line-strong bg-white text-ink transition-colors hover:border-brand hover:text-brand"
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Mobile slide-over menu */}
        {mobileMenuOpen ? (
          <div className="fixed inset-0 z-[70] lg:hidden" role="dialog" aria-modal="true" aria-label="Menu admin">
            <div className="absolute inset-0 bg-ink/45" onClick={() => setMobileMenuOpen(false)} />
            <div className="absolute inset-y-0 right-0 flex w-[84%] max-w-xs flex-col border-l border-line bg-white">
              <div className="flex h-16 items-center justify-between border-b border-line px-4">
                <div>
                  <p className="font-display text-lg text-ink">Menu admin</p>
                  <p className="mt-0.5 truncate text-xs text-muted">{session.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Tutup menu"
                  className="grid h-9 w-9 place-items-center rounded-md border border-line text-ink"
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
              <div className="space-y-2 border-t border-line p-4">
                <Link href="/" target="_blank" className="flex items-center justify-center gap-1.5 rounded-md border border-line-strong px-3 py-2.5 text-xs font-medium text-ink transition-colors hover:border-ink">
                  <ExternalLink className="h-3.5 w-3.5" />
                  Lihat situs publik
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className="flex w-full items-center justify-center gap-1.5 rounded-md bg-danger-soft px-3 py-2.5 text-xs font-medium text-danger transition-colors hover:bg-danger-soft"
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
              <div className="rounded-xl border border-danger/25 bg-danger-soft p-6 text-center">
                <p className="font-medium text-danger">Data admin gagal dimuat</p>
                <p className="mt-1 text-sm text-danger">{error}</p>
                <button
                  type="button"
                  onClick={() => {
                    void reload().catch(() => undefined);
                  }}
                  className="mt-4 rounded-md bg-ink px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-ink-2"
                >
                  Coba lagi
                </button>
              </div>
            ) : (
              <>
                {error ? (
                  <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-ochre/25 bg-ochre-soft px-4 py-2.5 text-xs font-medium text-ochre">
                    <span>{error}</span>
                    <button type="button" onClick={() => reload().catch(() => undefined)} className="font-medium underline">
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
        <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white lg:hidden">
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
                    "flex flex-col items-center gap-1 rounded-lg px-1 py-1.5 text-xs font-medium transition-colors",
                    active ? "text-brand-deep" : "text-muted",
                  )}
                >
                  <span className={cn("grid h-7 w-10 place-items-center rounded-full transition-colors", active ? "bg-brand-soft text-brand" : "text-muted")}>
                    <Icon className="h-4 w-4" />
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
