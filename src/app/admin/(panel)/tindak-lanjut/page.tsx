"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BadgeCheck,
  CalendarClock,
  Clock,
  ExternalLink,
  MessageCircle,
  ReceiptText,
  Star,
  WalletCards,
  type LucideIcon,
} from "lucide-react";
import { useAdmin } from "@/components/admin/AdminShell";
import { BookingStatusBadge } from "@/components/admin/StatusBadges";
import { HintBanner } from "@/components/admin/AdminKit";
import { Button, Card, EmptyState, PageHeader } from "@/components/ui";
import { WhatsAppIcon } from "@/components/WhatsAppIcon";
import { formatBookingLocationText } from "@/lib/booking";
import {
  bookingRemaining,
  buildFollowUpBuckets,
  followUpWaMessage,
  type FollowUpGroup,
} from "@/lib/operations";
import { formatDateRangeLong } from "@/lib/time";
import { formatIDR, waLink } from "@/lib/utils";
import type { Booking } from "@/lib/types";

const GROUPS: Array<{
  key: FollowUpGroup;
  label: string;
  description: string;
  empty: string;
  icon: LucideIcon;
  tone: "sun" | "sky" | "rose" | "mint" | "ink";
}> = [
  {
    key: "unpaid",
    label: "Belum bayar",
    description: "Booking yang menunggu pembayaran klien.",
    empty: "Tidak ada booking yang menunggu pembayaran.",
    icon: Clock,
    tone: "sun",
  },
  {
    key: "verification",
    label: "Cek bukti",
    description: "Bukti bayar masuk dan perlu diverifikasi owner.",
    empty: "Tidak ada bukti bayar yang menunggu verifikasi.",
    icon: BadgeCheck,
    tone: "sky",
  },
  {
    key: "reminder",
    label: "Pengingat jadwal",
    description: "Booking terkonfirmasi di dalam jendela pengingat yang diatur.",
    empty: "Tidak ada booking terkonfirmasi di dalam jendela pengingat.",
    icon: CalendarClock,
    tone: "rose",
  },
  {
    key: "remaining",
    label: "Sisa tagihan",
    description: "Booking terkonfirmasi atau selesai dengan sisa pembayaran.",
    empty: "Tidak ada sisa tagihan pada booking aktif.",
    icon: WalletCards,
    tone: "ink",
  },
  {
    key: "review",
    label: "Minta ulasan",
    description: "Booking selesai yang bisa dimintai ulasan.",
    empty: "Belum ada booking selesai untuk dimintai ulasan.",
    icon: Star,
    tone: "mint",
  },
];

export default function AdminFollowUpPage() {
  const { snapshot } = useAdmin();
  const [group, setGroup] = useState<FollowUpGroup>("unpaid");
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const buckets = useMemo(
    () => (snapshot ? buildFollowUpBuckets(snapshot, new Date(), snapshot.settings.reminderMinutes) : null),
    [snapshot],
  );

  if (!snapshot || !buckets) return null;

  const settings = snapshot.settings;
  const active = GROUPS.find((item) => item.key === group) ?? GROUPS[0];
  const items = buckets[group];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tindak lanjut"
        description="Daftar tugas operasional harian dengan template WhatsApp siap kirim."
      />

      <HintBanner tone="sky">
        Klik tombol WhatsApp untuk membuka chat dengan pesan yang sudah diisi. Periksa dulu isi pesan sebelum mengirim.
      </HintBanner>

      <Card className="p-3.5 sm:p-4">
        <div className="flex flex-wrap gap-2">
          {GROUPS.map((item) => {
            const Icon = item.icon;
            const count = buckets[item.key].length;
            const selected = group === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setGroup(item.key)}
                aria-pressed={selected}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  selected
                    ? "border-brand bg-brand text-white shadow-[0_6px_16px_rgba(17,120,179,0.22)]"
                    : "border-line bg-white text-ink-2 hover:border-brand hover:text-brand"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
                <span
                  className={`rounded-full px-1.5 text-xs ${
                    selected ? "bg-white/20 text-white" : "bg-paper text-muted"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      <div>
        <p className="mb-2 px-1 text-sm font-medium text-ink">{active.label}</p>
        <p className="mb-3 px-1 text-xs text-muted">{active.description}</p>
        {items.length === 0 ? (
          <EmptyState
            title="Tidak ada tugas"
            description={active.empty}
            icon={<MessageCircle className="h-5 w-5" />}
          />
        ) : (
          <ul className="space-y-3">
            {items.map((booking) => (
              <FollowUpCard
                key={booking.id}
                group={group}
                booking={booking}
                settings={settings}
                origin={origin}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function FollowUpCard({
  group,
  booking,
  settings,
  origin,
}: {
  group: FollowUpGroup;
  booking: Booking;
  settings: ReturnType<typeof useAdmin>["snapshot"] extends infer S
    ? S extends { settings: infer T }
      ? T
      : never
    : never;
  origin: string;
}) {
  const remaining = bookingRemaining(booking);
  const highlight =
    group === "unpaid"
      ? `Tagihan ${formatIDR(booking.amountDue)}`
      : group === "remaining"
        ? `Sisa ${formatIDR(remaining)}`
        : group === "verification"
          ? `Nominal ${formatIDR(booking.amountDue)}`
          : `Total ${formatIDR(booking.totalAmount)}`;
  const message = followUpWaMessage(group, booking, settings, origin);
  const showInvoice = group === "unpaid" || group === "remaining";

  return (
    <li className="rounded-2xl border border-line bg-white p-4 shadow-card sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-ink">{booking.customerName}</p>
            <BookingStatusBadge status={booking.status} />
          </div>
          <p className="mt-1 text-xs text-ink-2">
            {booking.serviceName} · <span className="tabular-nums">{booking.code}</span>
          </p>
          <p className="mt-0.5 text-xs text-muted">{formatDateRangeLong(booking.startAt, booking.endAt)}</p>
          <p className="mt-0.5 text-xs text-muted">
            {formatBookingLocationText(booking, settings)}
          </p>
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-paper px-2.5 py-1 text-xs font-medium text-ink-2 tabular-nums">
            <ReceiptText className="h-3.5 w-3.5 text-brand" />
            {highlight}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {origin ? (
            <a href={waLink(booking.customerPhone, message)} target="_blank" rel="noopener noreferrer">
              <Button size="sm" variant="primary">
                <WhatsAppIcon className="h-3.5 w-3.5" />
                Kirim WhatsApp
              </Button>
            </a>
          ) : (
            <Button size="sm" variant="primary" disabled>
              <WhatsAppIcon className="h-3.5 w-3.5" />
              Kirim WhatsApp
            </Button>
          )}
          <Link href={`/admin/booking?q=${encodeURIComponent(booking.code)}`}>
            <Button size="sm" variant="outline">
              Detail
            </Button>
          </Link>
          {showInvoice ? (
            <Link href={`/admin/invoice?booking=${encodeURIComponent(booking.id)}&from=tindak-lanjut`}>
              <Button size="sm" variant="outline">
                <ExternalLink className="h-3.5 w-3.5" />
                Invoice
              </Button>
            </Link>
          ) : null}
        </div>
      </div>
    </li>
  );
}
