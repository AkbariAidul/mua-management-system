"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Search, UsersRound } from "lucide-react";
import { useAdmin } from "@/components/admin/AdminShell";
import { BookingStatusBadge } from "@/components/admin/StatusBadges";
import { CsvButton, TableShell } from "@/components/admin/AdminKit";
import { Button, Card, EmptyState, Field, Input, Modal, PageHeader, Textarea, useAction } from "@/components/ui";
import { WhatsAppIcon } from "@/components/WhatsAppIcon";
import { backend } from "@/lib/data";
import {
  bookingRemaining,
  buildCustomerSummaries,
  customerCsvRows,
} from "@/lib/operations";
import { formatDateID, todayDateKey } from "@/lib/time";
import { formatIDR, normalizePhone, waLink } from "@/lib/utils";

export default function AdminCustomersPage() {
  const { snapshot, reload } = useAdmin();
  const [query, setQuery] = useState("");
  const [selectedPhone, setSelectedPhone] = useState<string | null>(null);

  const summaries = useMemo(
    () => (snapshot ? buildCustomerSummaries(snapshot) : []),
    [snapshot],
  );
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return summaries;
    const digits = needle.replace(/\D/g, "");
    const phoneNeedle = digits.length >= 2 ? normalizePhone(needle) : "";
    return summaries.filter(
      (customer) =>
        customer.name.toLowerCase().includes(needle) ||
        (phoneNeedle.length > 0 && customer.phone.includes(phoneNeedle)) ||
        customer.lastServiceName.toLowerCase().includes(needle) ||
        customer.notes.toLowerCase().includes(needle),
    );
  }, [summaries, query]);

  if (!snapshot) return null;

  const selected = summaries.find((customer) => customer.phone === selectedPhone) ?? null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pelanggan"
        description="Riwayat booking per nomor WhatsApp dan catatan preferensi pelanggan."
        actions={
          <CsvButton
            filename={`pelanggan-${todayDateKey()}.csv`}
            rows={() => customerCsvRows(filtered)}
            disabled={filtered.length === 0}
          />
        }
      />

      <Card className="p-3.5 sm:p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama, nomor WA, layanan, atau catatan…"
            className="pl-9"
            aria-label="Cari pelanggan"
          />
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          title={summaries.length === 0 ? "Belum ada pelanggan" : "Tidak ada pelanggan yang cocok"}
          description="Pelanggan muncul otomatis dari booking yang dibuat lewat halaman publik."
          icon={<UsersRound className="h-5 w-5" />}
        />
      ) : (
        <TableShell minWidth="min-w-[64rem]">
          <thead>
            <tr>
              <th>Pelanggan</th>
              <th>Booking</th>
              <th>Total &amp; sisa</th>
              <th>Layanan terakhir</th>
              <th>Catatan</th>
              <th className="text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((customer) => (
              <tr key={customer.phone}>
                <td>
                  <p className="text-sm font-semibold text-ink">{customer.name}</p>
                  <p className="mt-0.5 text-xs text-muted tabular-nums">{customer.phone}</p>
                </td>
                <td>
                  <p className="text-sm font-semibold text-ink tabular-nums">{customer.bookingCount}</p>
                  <p className="mt-0.5 text-xs text-muted">booking</p>
                </td>
                <td>
                  <p className="text-xs text-ink-2 tabular-nums">Total {formatIDR(customer.totalAmount)}</p>
                  <p className="mt-0.5 text-xs text-muted tabular-nums">Dibayar {formatIDR(customer.totalPaid)}</p>
                  {customer.outstanding > 0 ? (
                    <p className="mt-0.5 text-xs font-medium text-ochre tabular-nums">
                      Sisa {formatIDR(customer.outstanding)}
                    </p>
                  ) : (
                    <p className="mt-0.5 text-xs font-medium text-moss">Lunas</p>
                  )}
                </td>
                <td>
                  <p className="text-xs font-medium text-ink-2">{customer.lastServiceName}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {formatDateID(customer.lastBookingAt, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                </td>
                <td>
                  <p className="max-w-[14rem] truncate text-xs text-ink-2">
                    {customer.notes || <span className="text-muted">Belum ada catatan</span>}
                  </p>
                </td>
                <td className="text-right">
                  <Button size="sm" variant="outline" onClick={() => setSelectedPhone(customer.phone)}>
                    Detail
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </TableShell>
      )}

      {selected ? (
        <CustomerDetailModal
          key={selected.phone}
          customer={selected}
          brandName={snapshot.settings.brandName || "RiasFlow"}
          onClose={() => setSelectedPhone(null)}
          onSaved={() => reload()}
        />
      ) : null}
    </div>
  );
}

function CustomerDetailModal({
  customer,
  brandName,
  onClose,
  onSaved,
}: {
  customer: ReturnType<typeof buildCustomerSummaries>[number];
  brandName: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { busy, run } = useAction();
  const [notes, setNotes] = useState(customer.notes);

  useEffect(() => {
    setNotes(customer.notes);
  }, [customer.notes]);

  const saveNote = async () => {
    await run(
      "note",
      async () => {
        await backend.saveCustomerNote({ phone: customer.phone, notes });
        await onSaved();
      },
      "Catatan pelanggan disimpan.",
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={customer.name}
      description={`${customer.phone} · ${customer.bookingCount} booking · Total ${formatIDR(customer.totalAmount)}`}
      size="lg"
      footer={
        <>
          <a
            href={waLink(customer.phone, `Halo ${customer.name}, ini ${brandName}.`)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Button variant="outline">
              <WhatsAppIcon className="h-4 w-4 text-moss" />
              Chat WhatsApp
            </Button>
          </a>
          <Button variant="primary" loading={busy === "note"} onClick={saveNote}>
            Simpan catatan
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 rounded-xl border border-line bg-paper p-4 sm:grid-cols-3">
          <div>
            <p className="text-xs text-muted">Total dibayar</p>
            <p className="mt-1 text-sm font-semibold text-moss tabular-nums">{formatIDR(customer.totalPaid)}</p>
          </div>
          <div>
            <p className="text-xs text-muted">Sisa tagihan</p>
            <p className="mt-1 text-sm font-semibold text-ochre tabular-nums">{formatIDR(customer.outstanding)}</p>
          </div>
          <div>
            <p className="text-xs text-muted">Layanan terakhir</p>
            <p className="mt-1 text-sm font-semibold text-ink">{customer.lastServiceName}</p>
          </div>
        </div>

        <Field
          label="Catatan pelanggan"
          hint="Contoh: preferensi warna, alergi produk, atau permintaan khusus. Maksimal 1000 karakter."
        >
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={1000}
            rows={4}
            placeholder="Tulis catatan operasional pelanggan"
          />
        </Field>

        <div>
          <p className="label">Riwayat booking</p>
          <ul className="space-y-2">
            {customer.bookings.map((booking) => {
              const remaining = bookingRemaining(booking);
              return (
                <li
                  key={booking.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white px-3.5 py-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">
                      {booking.serviceName}{" "}
                      <span className="text-xs font-medium text-muted tabular-nums">{booking.code}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {formatDateID(booking.startAt, {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                      })}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <BookingStatusBadge status={booking.status} />
                    <span className="text-xs font-medium text-ink-2 tabular-nums">
                      {formatIDR(booking.totalAmount)}
                    </span>
                    {remaining > 0 ? (
                      <span className="text-xs font-medium text-ochre tabular-nums">
                        Sisa {formatIDR(remaining)}
                      </span>
                    ) : null}
                    <Link href={`/admin/booking?q=${encodeURIComponent(booking.code)}`}>
                      <Button size="sm" variant="outline">
                        Detail
                      </Button>
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </Modal>
  );
}
