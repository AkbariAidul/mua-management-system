"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Bell, BellRing, CalendarClock, ChevronRight, ReceiptText, type LucideIcon } from "lucide-react";
import { backend } from "@/lib/data";
import {
  currentPushSubscription,
  isPushConfigured,
  pushSupported,
  subscribeToPush,
  unsubscribeFromPush,
} from "@/lib/push";
import { formatDateRangeLong, formatDateTimeID } from "@/lib/time";
import { cn, formatIDR } from "@/lib/utils";
import type { AdminSnapshot } from "@/lib/types";

interface NotificationItem {
  id: string;
  href: string;
  title: string;
  meta: string;
  time: string;
  icon: LucideIcon;
}

export function AdminNotifications({
  snapshot,
  canPush = false,
}: {
  snapshot: AdminSnapshot | null;
  canPush?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pushReady, setPushReady] = useState(false);
  const [pushOn, setPushOn] = useState(false);
  const [pushDenied, setPushDenied] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const pushConfigured = isPushConfigured();

  useEffect(() => {
    if (!canPush || !pushConfigured || !pushSupported()) return;
    let cancelled = false;
    setPushReady(true);
    setPushDenied(typeof Notification !== "undefined" && Notification.permission === "denied");
    currentPushSubscription()
      .then((sub) => {
        if (!cancelled) setPushOn(Boolean(sub));
      })
      .catch(() => {
        if (!cancelled) setPushOn(false);
      });
    return () => {
      cancelled = true;
    };
  }, [canPush, pushConfigured]);

  const enablePush = async () => {
    setPushBusy(true);
    setPushError(null);
    try {
      const payload = await subscribeToPush();
      await backend.savePushSubscription(payload);
      setPushOn(true);
      setPushDenied(false);
    } catch (err) {
      setPushError(err instanceof Error ? err.message : "Gagal mengaktifkan notifikasi.");
    } finally {
      setPushBusy(false);
    }
  };

  const disablePush = async () => {
    setPushBusy(true);
    setPushError(null);
    try {
      const endpoint = await unsubscribeFromPush();
      if (endpoint) await backend.removePushSubscription(endpoint).catch(() => undefined);
      setPushOn(false);
    } catch (err) {
      setPushError(err instanceof Error ? err.message : "Gagal mematikan notifikasi.");
    } finally {
      setPushBusy(false);
    }
  };

  const items = useMemo<NotificationItem[]>(() => {
    if (!snapshot) return [];
    const pendingProofs = snapshot.payments
      .filter((p) => p.status === "pending" && (p.proofUrl || p.proofNote))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const pendingBookingIds = new Set(pendingProofs.map((p) => p.bookingId));
    const awaitingWithoutProof = snapshot.bookings.filter(
      (b) => b.status === "awaiting_verification" && !pendingBookingIds.has(b.id),
    );

    return [
      ...pendingProofs.map((payment) => {
        const booking = snapshot.bookings.find((b) => b.id === payment.bookingId);
        const kindLabel =
          payment.kind === "dp" ? "DP" : payment.kind === "settlement" ? "Pelunasan" : "Lunas";
        return {
          id: `payment-${payment.id}`,
          href: "/admin/pembayaran",
          title: `${booking?.customerName ?? "Booking"} · ${formatIDR(payment.amount)}`,
          meta: `${booking?.code ? `${booking.code} · ` : ""}${kindLabel} · bukti bayar siap dicek`,
          time: formatDateTimeID(payment.createdAt),
          icon: ReceiptText,
        };
      }),
      ...awaitingWithoutProof.map((booking) => ({
        id: `booking-${booking.id}`,
        href: `/admin/booking?q=${encodeURIComponent(booking.code)}`,
        title: `${booking.customerName} · menunggu verifikasi`,
        meta: `${booking.code} · ${booking.serviceName}`,
        time: formatDateRangeLong(booking.startAt, booking.endAt),
        icon: CalendarClock,
      })),
    ];
  }, [snapshot]);

  const count = items.length;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={count > 0 ? `Notifikasi, ${count} perlu dicek` : "Notifikasi"}
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Notifikasi"
        className={cn(
          "relative grid h-9 w-9 place-items-center rounded-full border border-line bg-white text-ink-2 transition-colors hover:border-brand hover:text-brand",
          open && "border-brand bg-brand-soft text-brand",
        )}
      >
        <Bell className="h-4 w-4" />
        {count > 0 ? (
          <span className="absolute -top-0.5 -right-0.5 grid h-[1.1rem] min-w-[1.1rem] place-items-center rounded-full bg-brand px-1 text-[0.62rem] leading-none font-semibold text-white tabular-nums">
            {count > 99 ? "99+" : count}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Notifikasi perlu dicek"
          className="fixed inset-x-4 top-[4.25rem] z-[75] overflow-hidden rounded-2xl border border-line bg-white shadow-lift lg:absolute lg:inset-x-auto lg:top-full lg:right-0 lg:z-50 lg:mt-2 lg:w-[22rem]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
              <Bell className="h-3.5 w-3.5 text-brand" />
              Perlu dicek ({count})
            </p>
          </div>
          {count === 0 ? (
            <div className="px-4 py-8 text-center">
              <p className="text-sm font-medium text-ink">Tidak ada yang perlu dicek</p>
              <p className="mt-1 text-xs text-muted">Semua pembayaran dan verifikasi sudah beres.</p>
            </div>
          ) : (
            <div className="max-h-80 divide-y divide-line/70 overflow-y-auto overscroll-contain">
              {items.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-paper"
                >
                  <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-ochre-soft text-ochre">
                    <item.icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs leading-snug font-medium text-ink">{item.title}</span>
                    <span className="mt-0.5 block text-[0.7rem] leading-snug text-muted">{item.meta}</span>
                    <span className="mt-1 block text-[0.68rem] leading-snug text-muted">{item.time}</span>
                  </span>
                  <ChevronRight className="mt-1 h-3.5 w-3.5 shrink-0 text-muted" />
                </Link>
              ))}
            </div>
          )}
          {canPush && pushConfigured ? (
            <div className="border-t border-line bg-paper px-4 py-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                <BellRing className="h-3.5 w-3.5 text-brand" />
                Notifikasi HP
              </p>
              {!pushReady && !pushSupported() ? (
                <p className="mt-1 text-[0.7rem] leading-relaxed text-muted">
                  Browser ini belum mendukung notifikasi Web Push.
                </p>
              ) : (
                <>
                  <p className="mt-1 text-[0.7rem] leading-relaxed text-muted">
                    {pushOn
                      ? "Notifikasi aktif di perangkat ini."
                      : pushDenied
                        ? "Izin notifikasi browser ditolak. Ubah izin situs untuk mengaktifkan."
                        : "Aktifkan pengingat booking dan pembayaran di perangkat ini."}
                  </p>
                  {pushError ? <p className="mt-1 text-[0.7rem] leading-relaxed text-danger">{pushError}</p> : null}
                  <button
                    type="button"
                    disabled={pushBusy || pushDenied}
                    onClick={() => (pushOn ? void disablePush() : void enablePush())}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-white px-3 py-1.5 text-xs font-medium text-ink-2 transition-colors hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <BellRing className="h-3.5 w-3.5" />
                    {pushBusy ? "Memproses…" : pushOn ? "Matikan notifikasi" : "Aktifkan notifikasi"}
                  </button>
                </>
              )}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
