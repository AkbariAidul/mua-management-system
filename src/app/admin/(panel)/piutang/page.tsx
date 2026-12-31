"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ExternalLink, HandCoins, ReceiptText, Search } from "lucide-react";
import { useAdmin } from "@/components/admin/AdminShell";
import { BookingStatusBadge } from "@/components/admin/StatusBadges";
import { StatCard, TableShell } from "@/components/admin/AdminKit";
import { Button, Card, EmptyState, Input, PageHeader } from "@/components/ui";
import { WhatsAppIcon } from "@/components/WhatsAppIcon";
import { billingWaMessage, bookingRemaining, listReceivables } from "@/lib/operations";
import { formatDateRangeLong, toDateKey, todayDateKey } from "@/lib/time";
import { formatIDR, normalizePhone, waLink } from "@/lib/utils";

export default function AdminReceivablesPage() {
  const { snapshot } = useAdmin();
  const [query, setQuery] = useState("");
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const receivables = useMemo(
    () => (snapshot ? listReceivables(snapshot.bookings) : []),
    [snapshot],
  );
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return receivables;
    const digits = needle.replace(/\D/g, "");
    const phoneNeedle = digits.length >= 2 ? normalizePhone(needle) : "";
    return receivables.filter(
      (booking) =>
        booking.customerName.toLowerCase().includes(needle) ||
        booking.code.toLowerCase().includes(needle) ||
        booking.serviceName.toLowerCase().includes(needle) ||
        (phoneNeedle.length > 0 && normalizePhone(booking.customerPhone).includes(phoneNeedle)),
    );
  }, [receivables, query]);

  if (!snapshot) return null;

  const settings = snapshot.settings;
  const totalOutstanding = receivables.reduce((sum, booking) => sum + bookingRemaining(booking), 0);
  const today = todayDateKey();
  const pastDue = receivables.filter((booking) => toDateKey(booking.startAt) < today).length;
  const confirmedCount = receivables.filter((booking) => booking.status === "confirmed").length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Piutang"
        description="Booking terkonfirmasi atau selesai yang masih memiliki sisa tagihan. Kirim tagihan lewat WhatsApp atau buka invoice."
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Total piutang"
          value={formatIDR(totalOutstanding)}
          hint={`${receivables.length} booking belum lunas`}
          icon={HandCoins}
          tone="sky"
        />
        <StatCard
          label="Booking terkonfirmasi"
          value={confirmedCount}
          hint="Menunggu pelunasan sesuai kesepakatan"
          icon={ReceiptText}
          tone="sun"
        />
        <StatCard
          label="Jadwal sudah lewat"
          value={pastDue}
          hint="Perlu ditindaklanjuti segera"
          icon={ReceiptText}
          tone="rose"
        />
      </div>

      <Card className="p-3.5 sm:p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama, kode booking, nomor WA, atau layanan…"
            className="pl-9"
            aria-label="Cari piutang"
          />
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          title={receivables.length === 0 ? "Tidak ada piutang" : "Tidak ada piutang yang cocok"}
          description={
            receivables.length === 0
              ? "Semua booking aktif dan selesai sudah lunas."
              : "Ubah kata kunci pencarian untuk melihat piutang lain."
          }
          icon={<HandCoins className="h-5 w-5" />}
        />
      ) : (
        <TableShell minWidth="min-w-[62rem]">
          <thead>
            <tr>
              <th>Klien &amp; booking</th>
              <th>Jadwal</th>
              <th>Status</th>
              <th>Tagihan</th>
              <th className="text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((booking) => {
              const remaining = bookingRemaining(booking);
              return (
                <tr key={booking.id}>
                  <td>
                    <p className="text-sm font-semibold text-ink">{booking.customerName}</p>
                    <p className="mt-0.5 text-xs text-muted tabular-nums">{booking.code}</p>
                    <p className="mt-0.5 text-xs text-muted">{booking.serviceName}</p>
                  </td>
                  <td>
                    <p className="text-xs text-ink-2">{formatDateRangeLong(booking.startAt, booking.endAt)}</p>
                  </td>
                  <td>
                    <BookingStatusBadge status={booking.status} />
                  </td>
                  <td>
                    <p className="text-sm font-semibold text-ink tabular-nums">{formatIDR(booking.totalAmount)}</p>
                    <p className="mt-0.5 text-xs text-muted tabular-nums">
                      Dibayar {formatIDR(booking.amountPaid)}
                    </p>
                    <p className="mt-0.5 text-xs font-medium text-ochre tabular-nums">
                      Sisa {formatIDR(remaining)}
                    </p>
                  </td>
                  <td>
                    <div className="flex flex-wrap justify-end gap-2">
                      {origin ? (
                        <a
                          href={waLink(booking.customerPhone, billingWaMessage(booking, settings, origin))}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <Button size="sm" variant="primary">
                            <WhatsAppIcon className="h-3.5 w-3.5" />
                            Tagih via WhatsApp
                          </Button>
                        </a>
                      ) : (
                        <Button size="sm" variant="primary" disabled>
                          <WhatsAppIcon className="h-3.5 w-3.5" />
                          Tagih via WhatsApp
                        </Button>
                      )}
                      <Link href={`/admin/invoice?booking=${encodeURIComponent(booking.id)}&from=piutang`}>
                        <Button size="sm" variant="outline">
                          <ExternalLink className="h-3.5 w-3.5" />
                          Invoice
                        </Button>
                      </Link>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </TableShell>
      )}
    </div>
  );
}
