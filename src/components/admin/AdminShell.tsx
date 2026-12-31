"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, ExternalLink, LogOut, Menu, PanelLeftClose, PanelLeftOpen, UserRound, X } from "lucide-react";
import { backend } from "@/lib/data";
import { useRealtimeRefresh } from "@/lib/hooks";
import { formatDateID, TZ_LABEL, toClockKey } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { AdminSession, AdminSnapshot } from "@/lib/types";
import { Badge, LoadingBlock, Spinner } from "@/components/ui";
import { BrandLogo } from "@/components/BrandLogo";
import { Breadcrumb, type BreadcrumbItem } from "@/components/Breadcrumb";
import { AdminNotifications } from "./AdminNotifications";
import {
  ACCOUNTING_NAV,
  CONTENT_NAV,
  CUSTOMER_NAV,
  FINANCE_EXTRA_NAV,
  INVOICE_ORIGINS,
  MOBILE_TABS,
  PRIMARY_NAV,
  SETTINGS_NAV,
  isNavActive,
  parseInvoiceOrigin,
  sidebarCounts,
  type NavItem,
} from "./nav";

interface AdminContextValue {
  session: AdminSession;
  snapshot: AdminSnapshot | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  updateSession: (session: AdminSession) => void;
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

const PROFILE_HREF = "/admin/profil";
const SNAPSHOT_CACHE_PREFIX = "riasflow.admin.snapshot.v1:";

function snapshotCacheKey(email: string): string {
  return `${SNAPSHOT_CACHE_PREFIX}${email}`;
}

function readSnapshotCache(email: string): AdminSnapshot | null {
  try {
    const raw = window.sessionStorage.getItem(snapshotCacheKey(email));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AdminSnapshot;
    return parsed && Array.isArray(parsed.bookings) && parsed.settings ? parsed : null;
  } catch {
    return null;
  }
}

function writeSnapshotCache(email: string, snapshot: AdminSnapshot): void {
  try {
    window.sessionStorage.setItem(snapshotCacheKey(email), JSON.stringify(snapshot));
  } catch {
    // Storage full or unavailable; live data still works without cache.
  }
}

function clearSnapshotCache(): void {
  try {
    for (let i = window.sessionStorage.length - 1; i >= 0; i -= 1) {
      const key = window.sessionStorage.key(i);
      if (key?.startsWith(SNAPSHOT_CACHE_PREFIX)) window.sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors.
  }
}

function adminBreadcrumbs(pathname: string, invoiceFrom: string | null = null): BreadcrumbItem[] {
  const items: BreadcrumbItem[] = [{ label: "Admin", href: "/admin" }];
  if (pathname === "/admin") return [...items, { label: "Dashboard" }];
  if (pathname === PROFILE_HREF) return [...items, { label: "Profil" }];
  if (pathname === "/admin/invoice") {
    const origin = parseInvoiceOrigin(invoiceFrom);
    if (origin) items.push(INVOICE_ORIGINS[origin]);
    return [...items, { label: "Invoice" }];
  }
  if (pathname.startsWith("/admin/akuntansi")) {
    if (pathname === "/admin/akuntansi") {
      items.push({ label: "Akuntansi" });
      return items;
    }
    items.push({ label: "Akuntansi", href: "/admin/akuntansi" });
    const item = ACCOUNTING_NAV.find((entry) => entry.href === pathname);
    items.push({ label: item?.label ?? "Ringkasan" });
    return items;
  }
  const current = [...PRIMARY_NAV, ...CUSTOMER_NAV, ...CONTENT_NAV, ...FINANCE_EXTRA_NAV, SETTINGS_NAV].find(
    (item) => item.href === pathname,
  );
  items.push({ label: current?.label ?? "Halaman" });
  return items;
}

function isOwnerOnlyPath(pathname: string): boolean {
  return (
    pathname.startsWith("/admin/akuntansi") ||
    pathname === "/admin/beban" ||
    pathname === "/admin/pengaturan"
  );
}

function SidebarLink({
  item,
  pathname,
  badge,
  collapsed = false,
}: {
  item: NavItem;
  pathname: string;
  badge?: number;
  collapsed?: boolean;
}) {
  const active = isNavActive(pathname, item.href);
  const Icon = item.icon;
  const label = badge !== undefined ? `${item.label} (${badge})` : item.label;
  return (
    <Link
      href={item.href}
      title={collapsed ? label : undefined}
      aria-label={collapsed ? label : undefined}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex items-center gap-2.5 rounded-full px-3 py-2 text-[0.84rem] font-medium transition-[background-color,color,box-shadow] duration-200 ease-out",
        collapsed && "justify-center px-0",
        active ? "bg-white text-brand-deep shadow-sm" : "text-white/80 hover:bg-white/10 hover:text-white",
      )}
    >
      <Icon
        className={cn(
          "h-4 w-4 shrink-0 transition-colors duration-200",
          active ? "text-brand" : "text-white/70 group-hover:text-white",
        )}
      />
      {collapsed ? null : <span className="truncate">{item.label}</span>}
      {badge !== undefined && !collapsed ? (
        <span
          className={cn(
            "ml-auto rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums transition-colors duration-200",
            active ? "bg-brand text-white" : "bg-white/15 text-white",
          )}
        >
          {badge}
        </span>
      ) : null}
    </Link>
  );
}

function SidebarSection({
  title,
  collapsed = false,
  children,
}: {
  title: string;
  collapsed?: boolean;
  children: ReactNode;
}) {
  return (
    <div>
      <p className={cn("mb-1.5 px-3 text-xs font-semibold text-white/60", collapsed && "sr-only")}>{title}</p>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = normalize(usePathname() || "/admin");
  const searchParams = useSearchParams();
  const invoiceOrigin = pathname === "/admin/invoice" ? parseInvoiceOrigin(searchParams.get("from")) : null;
  const navPath = invoiceOrigin
    ? INVOICE_ORIGINS[invoiceOrigin].href
    : pathname === "/admin/invoice"
      ? "/admin/booking"
      : pathname;
  const router = useRouter();
  const [session, setSession] = useState<AdminSession | null | undefined>(undefined);
  const [snapshot, setSnapshot] = useState<AdminSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [accountingOpen, setAccountingOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [clock, setClock] = useState<Date | null>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const sidebarNavRef = useRef<HTMLElement>(null);
  const mobileNavRef = useRef<HTMLElement>(null);
  const cacheEmailRef = useRef<string | null>(null);
  const reloadingRef = useRef(false);
  const reloadQueuedRef = useRef(false);

  const fetchSnapshot = useCallback(async () => {
    const snap = await backend.adminSnapshot();
    setSnapshot(snap);
    setError(null);
    const email = cacheEmailRef.current;
    if (email && !backend.isDemo) writeSnapshotCache(email, snap);
  }, []);

  const reload = useCallback(async () => {
    if (reloadingRef.current) {
      reloadQueuedRef.current = true;
      return;
    }
    reloadingRef.current = true;
    try {
      do {
        reloadQueuedRef.current = false;
        await fetchSnapshot();
      } while (reloadQueuedRef.current);
    } catch (err) {
      reloadQueuedRef.current = false;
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
        if (s) {
          cacheEmailRef.current = s.email;
          if (!backend.isDemo) {
            const cached = readSnapshotCache(s.email);
            if (cached) {
              setSnapshot(cached);
              setLoading(false);
            }
          }
        }
        setSession(s);
        if (!s) router.replace(`/admin/login/?next=${encodeURIComponent(pathname)}`);
      })
      .catch(() => {
        if (cancelled) return;
        setSession(null);
        router.replace(`/admin/login/?next=${encodeURIComponent(pathname)}`);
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
    setAccountMenuOpen(false);
    if (pathname.startsWith("/admin/akuntansi")) setAccountingOpen(true);
  }, [pathname]);

  useEffect(() => {
    setSidebarCollapsed(window.localStorage.getItem("riasflow.admin.sidebar.collapsed") === "1");
    const tick = () => setClock(new Date());
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!accountMenuRef.current?.contains(event.target as Node)) setAccountMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAccountMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [accountMenuOpen]);

  useEffect(() => {
    if (!session) return;
    const scrollToActive = (nav: HTMLElement | null) => {
      if (!nav) return;
      const navRect = nav.getBoundingClientRect();
      if (navRect.height === 0) return;
      const active = nav.querySelector<HTMLElement>('[aria-current="page"]');
      if (!active) return;
      const rect = active.getBoundingClientRect();
      if (rect.top < navRect.top) nav.scrollTop += rect.top - navRect.top - 12;
      else if (rect.bottom > navRect.bottom) nav.scrollTop += rect.bottom - navRect.bottom + 12;
    };
    scrollToActive(sidebarNavRef.current);
    if (mobileMenuOpen) scrollToActive(mobileNavRef.current);
  }, [navPath, sidebarCollapsed, session, mobileMenuOpen, accountingOpen]);

  const updateSession = useCallback((next: AdminSession) => setSession(next), []);

  const toggleSidebar = () => {
    const next = !sidebarCollapsed;
    setSidebarCollapsed(next);
    window.localStorage.setItem("riasflow.admin.sidebar.collapsed", next ? "1" : "0");
  };

  const counts = snapshot ? sidebarCounts(snapshot) : {};

  const logout = async () => {
    await backend.logout().catch(() => undefined);
    clearSnapshotCache();
    router.replace("/admin/login");
  };

  useRealtimeRefresh(
    () => {
      void reload().catch(() => undefined);
    },
    Boolean(session),
  );

  if (session === undefined) {
    return <LoadingBlock label="Memeriksa sesi admin…" />;
  }
  if (!session) {
    return <LoadingBlock label="Mengarahkan ke halaman masuk…" />;
  }

  const ctxValue: AdminContextValue = { session, snapshot, loading, error, reload, updateSession };
  const displayName = session.name?.trim() || session.email.split("@")[0] || "Admin";
  const initial = (displayName[0] ?? "A").toUpperCase();
  const avatar = session.avatarUrl ? (
    <img src={session.avatarUrl} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" />
  ) : (
    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-semibold text-brand-deep">
      {initial}
    </span>
  );

  const isActiveGroup = (items: NavItem[]) => items.some((i) => isNavActive(navPath, i.href));
  const breadcrumbs = adminBreadcrumbs(pathname, invoiceOrigin);
  const profileActive = pathname === PROFILE_HREF;
  const isOwner = session.role !== "staff";
  const roleLabel = isOwner ? "Owner" : "Staf";
  const mobileTabs = isOwner ? MOBILE_TABS : MOBILE_TABS.filter((tab) => tab.href !== "/admin/akuntansi");
  const blockedForStaff = !isOwner && isOwnerOnlyPath(pathname);

  return (
    <AdminContext.Provider value={ctxValue}>
      <div className="min-h-dvh bg-paper">
        {/* Desktop sidebar */}
        <aside
          id="admin-sidebar"
          className={cn(
            "fixed inset-y-0 left-0 z-40 hidden flex-col bg-brand transition-[width] duration-300 ease-in-out lg:flex print:hidden",
            sidebarCollapsed ? "w-20" : "w-60",
          )}
        >
          <div className="relative flex h-16 items-center justify-center border-b border-white/15 px-3">
            <BrandLogo href="/admin" compact tone="light" />
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={sidebarCollapsed ? "Buka sidebar" : "Lipat sidebar"}
              aria-expanded={!sidebarCollapsed}
              title={sidebarCollapsed ? "Buka sidebar" : "Lipat sidebar"}
              className="absolute top-1/2 -right-3.5 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full border border-line bg-white text-brand-deep shadow-sm transition-colors hover:bg-brand-deep hover:text-white"
            >
              {sidebarCollapsed ? <PanelLeftOpen className="h-3.5 w-3.5" /> : <PanelLeftClose className="h-3.5 w-3.5" />}
            </button>
          </div>
          <nav
            ref={sidebarNavRef}
            className={cn(
              "no-scrollbar flex-1 space-y-5 overflow-y-auto py-4",
              sidebarCollapsed ? "px-2" : "px-3",
            )}
          >
            <SidebarSection title="Utama" collapsed={sidebarCollapsed}>
              {PRIMARY_NAV.map((item) => (
                <SidebarLink
                  key={item.href}
                  item={item}
                  pathname={navPath}
                  badge={counts[item.href]}
                  collapsed={sidebarCollapsed}
                />
              ))}
            </SidebarSection>

            <SidebarSection title="Pelanggan" collapsed={sidebarCollapsed}>
              {CUSTOMER_NAV.map((item) => (
                <SidebarLink
                  key={item.href}
                  item={item}
                  pathname={navPath}
                  badge={counts[item.href]}
                  collapsed={sidebarCollapsed}
                />
              ))}
            </SidebarSection>

            <SidebarSection title="Konten" collapsed={sidebarCollapsed}>
              {CONTENT_NAV.map((item) => (
                <SidebarLink
                  key={item.href}
                  item={item}
                  pathname={navPath}
                  badge={counts[item.href]}
                  collapsed={sidebarCollapsed}
                />
              ))}
            </SidebarSection>

            {isOwner ? (
              <div>
                {sidebarCollapsed ? (
                  <div className="mx-2 mb-2 border-t border-white/15" aria-hidden="true" />
                ) : (
                  <button
                    type="button"
                    onClick={() => setAccountingOpen((v) => !v)}
                    aria-expanded={accountingOpen}
                    aria-controls="sidebar-accounting-links"
                    className={cn(
                      "mb-1.5 flex w-full items-center justify-between rounded-full px-3 py-2 text-left transition-colors duration-200 hover:bg-white/10",
                      isActiveGroup(ACCOUNTING_NAV) && "bg-white/10",
                    )}
                  >
                    <span className="text-xs font-medium text-white/60">Akuntansi</span>
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 text-white/60 transition-transform duration-300 ease-out",
                        accountingOpen && "rotate-180",
                      )}
                    />
                  </button>
                )}
                <div
                  id="sidebar-accounting-links"
                  className={cn(
                    "grid transition-[grid-template-rows,opacity] duration-300 ease-out",
                    accountingOpen || sidebarCollapsed ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
                  )}
                  inert={!(accountingOpen || sidebarCollapsed)}
                >
                  <div className="overflow-hidden">
                    <div className={cn("space-y-0.5", !sidebarCollapsed && "border-l border-white/15 pl-2")}>
                      {ACCOUNTING_NAV.map((item) => (
                        <SidebarLink
                          key={item.href}
                          item={item}
                          pathname={navPath}
                          badge={counts[item.href]}
                          collapsed={sidebarCollapsed}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {isOwner ? (
              <SidebarSection title="Lainnya" collapsed={sidebarCollapsed}>
                {[...FINANCE_EXTRA_NAV, SETTINGS_NAV].map((item) => (
                  <SidebarLink
                    key={item.href}
                    item={item}
                    pathname={navPath}
                    badge={counts[item.href]}
                    collapsed={sidebarCollapsed}
                  />
                ))}
              </SidebarSection>
            ) : null}
          </nav>
        </aside>

        {/* Mobile top bar */}
        <header className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-line bg-white px-4 lg:hidden print:hidden">
          <BrandLogo href="/admin" name="RiasFlow" compact />
          <div className="flex items-center gap-2">
            {clock ? (
              <span
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-line bg-paper px-2 py-1 text-[0.68rem] font-medium text-ink-2 tabular-nums"
                title={`${formatDateID(clock.toISOString(), { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · ${toClockKey(clock)} ${TZ_LABEL}`}
              >
                <span className="inline-block w-[8ch] text-center">{toClockKey(clock)}</span>
                <span className="hidden text-muted min-[390px]:inline">{TZ_LABEL}</span>
              </span>
            ) : null}
            <AdminNotifications snapshot={snapshot} canPush={isOwner} />
            {backend.isDemo ? (
              <Badge tone="neutral" className="hidden text-xs sm:inline-flex">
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
            <div className="absolute inset-y-0 right-0 flex w-[88%] max-w-sm flex-col border-l border-white/15 bg-brand">
              <div className="flex h-16 items-center justify-between border-b border-white/15 px-4">
                <div>
                  <p className="font-display text-lg text-white">Menu admin</p>
                  <p className="mt-0.5 truncate text-xs text-white/70">
                    {session.email} · {roleLabel}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Tutup menu"
                  className="grid h-9 w-9 place-items-center rounded-md border border-white/25 text-white transition-colors hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav ref={mobileNavRef} className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
                <SidebarSection title="Utama">
                  {PRIMARY_NAV.map((item) => (
                    <SidebarLink key={item.href} item={item} pathname={navPath} badge={counts[item.href]} />
                  ))}
                </SidebarSection>
                <SidebarSection title="Pelanggan">
                  {CUSTOMER_NAV.map((item) => (
                    <SidebarLink key={item.href} item={item} pathname={navPath} badge={counts[item.href]} />
                  ))}
                </SidebarSection>
                <SidebarSection title="Konten">
                  {CONTENT_NAV.map((item) => (
                    <SidebarLink key={item.href} item={item} pathname={navPath} badge={counts[item.href]} />
                  ))}
                </SidebarSection>
                {isOwner ? (
                  <>
                    <SidebarSection title="Akuntansi">
                      {ACCOUNTING_NAV.map((item) => (
                        <SidebarLink key={item.href} item={item} pathname={navPath} badge={counts[item.href]} />
                      ))}
                    </SidebarSection>
                    <SidebarSection title="Lainnya">
                      {[...FINANCE_EXTRA_NAV, SETTINGS_NAV].map((item) => (
                        <SidebarLink key={item.href} item={item} pathname={navPath} badge={counts[item.href]} />
                      ))}
                    </SidebarSection>
                  </>
                ) : null}
              </nav>
              <div className="space-y-2 border-t border-white/15 p-4">
                <Link
                  href={PROFILE_HREF}
                  aria-current={profileActive ? "page" : undefined}
                  onClick={() => setMobileMenuOpen(false)}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-full border px-3 py-2.5 text-xs font-medium transition-colors",
                    profileActive
                      ? "border-transparent bg-white font-semibold text-brand-deep"
                      : "border-white/25 text-white hover:bg-white/10",
                  )}
                >
                  <UserRound className="h-3.5 w-3.5" />
                  Profil
                </Link>
                <Link href="/" target="_blank" className="flex items-center justify-center gap-1.5 rounded-md border border-white/25 px-3 py-2.5 text-xs font-medium text-white transition-colors hover:bg-white/10">
                  <ExternalLink className="h-3.5 w-3.5" />
                  Lihat situs publik
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className="flex w-full items-center justify-center gap-1.5 rounded-md border border-white/25 px-3 py-2.5 text-xs font-medium text-white transition-colors hover:border-danger hover:bg-danger"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Keluar
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Main content */}
        <div className={cn("transition-[padding-left] duration-300 ease-in-out print:pl-0", sidebarCollapsed ? "lg:pl-20" : "lg:pl-60")}>
          <header className="sticky top-0 z-30 hidden h-16 items-center justify-between gap-4 border-b border-line bg-white/95 px-6 backdrop-blur lg:flex lg:px-8 2xl:px-10 print:hidden">
            <Breadcrumb items={breadcrumbs} className="min-w-0" />
            <div className="flex items-center gap-3">
              {clock ? (
                <span
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-paper px-3 py-1.5 text-xs font-medium text-ink-2 tabular-nums"
                  title={`${formatDateID(clock.toISOString(), { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · ${toClockKey(clock)} ${TZ_LABEL}`}
                >
                  <span className="hidden xl:inline">
                    {formatDateID(clock.toISOString(), { weekday: "long", day: "numeric", month: "long", year: "numeric" })} ·{" "}
                  </span>
                  <span className="inline-block w-[8ch] text-center">{toClockKey(clock)}</span>
                  <span className="text-muted">{TZ_LABEL}</span>
                </span>
              ) : null}
              <AdminNotifications snapshot={snapshot} canPush={isOwner} />
              <div ref={accountMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={accountMenuOpen}
                className="flex items-center gap-2.5 rounded-xl border border-line bg-paper py-1.5 pr-2 pl-2 transition-colors hover:border-line-strong"
              >
                {avatar}
                <div className="min-w-0 max-w-[12rem] text-left">
                  <p className="truncate text-xs font-medium text-ink">{displayName}</p>
                  <p className="mt-0.5 truncate text-[0.68rem] text-muted">{session.email}</p>
                </div>
                <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted transition-transform", accountMenuOpen && "rotate-180")} />
              </button>
              {accountMenuOpen ? (
                <div
                  role="menu"
                  className="absolute top-full right-0 z-50 mt-2 w-64 rounded-2xl border border-line bg-white p-1.5 shadow-lift"
                >
                  <div className="border-b border-line px-3 py-2">
                    <p className="truncate text-sm font-medium text-ink">{displayName}</p>
                    <p className="mt-0.5 truncate text-xs text-muted">{session.email}</p>
                    <p className="mt-1 text-[0.68rem] text-muted">
                      {session.isDemo ? `Mode demo lokal · ${roleLabel}` : roleLabel}
                    </p>
                  </div>
                  <Link
                    href={PROFILE_HREF}
                    role="menuitem"
                    aria-current={profileActive ? "page" : undefined}
                    onClick={() => setAccountMenuOpen(false)}
                    className={cn(
                      "flex items-center gap-2 rounded-full px-3 py-2 text-sm transition-colors",
                      profileActive ? "bg-brand-soft font-semibold text-brand-deep" : "text-ink hover:bg-paper",
                    )}
                  >
                    <UserRound className={cn("h-4 w-4", profileActive ? "text-brand" : "text-muted")} />
                    Profil
                  </Link>
                  <Link
                    href="/"
                    target="_blank"
                    rel="noopener noreferrer"
                    role="menuitem"
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-ink transition-colors hover:bg-paper"
                  >
                    <ExternalLink className="h-4 w-4 text-muted" />
                    Lihat situs publik
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      void logout();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-danger transition-colors hover:bg-danger-soft"
                  >
                    <LogOut className="h-4 w-4" />
                    Keluar
                  </button>
                </div>
              ) : null}
            </div>
            </div>
          </header>
          <main className="mx-auto w-full max-w-[1600px] px-4 pt-3 pb-28 sm:px-6 lg:px-8 lg:pt-4 lg:pb-12 2xl:px-10 print:max-w-none print:p-0">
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
                {blockedForStaff ? (
                  <div className="rounded-xl border border-ochre/25 bg-ochre-soft p-6 text-center">
                    <p className="font-medium text-ochre">Halaman khusus owner</p>
                    <p className="mt-1 text-sm leading-relaxed text-ochre">
                      Akun staf tidak dapat membuka halaman ini. Hubungi owner bila perlu bantuan.
                    </p>
                    <Link
                      href="/admin"
                      className="mt-4 inline-flex rounded-full bg-ink px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-ink-2"
                    >
                      Kembali ke dashboard
                    </Link>
                  </div>
                ) : (
                  children
                )}
              </>
            )}
          </main>
        </div>

        {/* Mobile bottom tab bar */}
        <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white lg:hidden print:hidden">
          <div
            className={cn(
              "mx-auto grid max-w-lg px-2 pt-1.5 pb-1.5 sm:px-4",
              mobileTabs.length === 5 ? "grid-cols-5" : "grid-cols-4",
            )}
          >
            {mobileTabs.map((tab) => {
              const active = tab.href === "/admin/akuntansi"
                ? pathname.startsWith("/admin/akuntansi")
                : isNavActive(navPath, tab.href);
              const Icon = tab.icon;
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-lg px-1 py-1.5 text-xs font-medium transition-colors duration-200 ease-out",
                    active ? "text-brand-deep" : "text-muted",
                  )}
                >
                  <span
                    className={cn(
                      "grid h-7 w-10 place-items-center rounded-full transition-colors duration-200 ease-out",
                      active ? "bg-brand-soft text-brand" : "text-muted",
                    )}
                  >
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
