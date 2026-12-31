"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Check as CheckIcon, Clock } from "lucide-react";
import { PublicShell, usePublicData } from "@/components/public/PublicShell";
import { WhatsAppIcon } from "@/components/WhatsAppIcon";
import { SmartImage } from "@/components/SmartImage";
import { Button, LoadingBlock, SectionTitle } from "@/components/ui";
import { formatIDR, waLink } from "@/lib/utils";

const PAYMENT_STEPS = [
  { title: "Pilih DP atau lunas", text: "DP default 30% dari total, atau bayar penuh kalau ingin selesai sekaligus." },
  { title: "Slot ditahan sementara", text: "Setelah booking, slot ditahan sementara sambil menunggu bukti dan verifikasi studio." },
  { title: "Verifikasi oleh studio", text: "Status booking berubah menjadi Terkonfirmasi. Simpan link status untuk memantau." },
];

export default function LayananPage() {
  return (
    <PublicShell>
      <LayananContent />
    </PublicShell>
  );
}

function LayananContent() {
  const { data, loading, error } = usePublicData();
  const [category, setCategory] = useState("Semua");

  const services = data?.services ?? [];
  const settings = data?.settings;
  const categories = useMemo(() => ["Semua", ...Array.from(new Set(services.map((s) => s.category)))], [services]);
  const filtered = category === "Semua" ? services : services.filter((s) => s.category === category);
  const brandName = settings?.brandName || "RiasFlow";
  const waHref = waLink(
    settings?.whatsapp ?? "",
    `Halo ${brandName}! Saya mau konsultasi layanan makeup. Boleh info lebih lanjut?`,
  );

  if (loading && !data) return <LoadingBlock label="Memuat katalog layanan…" />;
  if (error && !data) return null;

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 pb-4 sm:px-6 sm:pt-8">
      <div className="max-w-2xl">
        <p className="eyebrow">Katalog layanan</p>
        <h1 className="mt-4 font-display text-[2.3rem] leading-[1.12] text-ink sm:text-5xl">
          Layanan & harga
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted sm:text-base">
          Harga jelas, jadwal jelas. Pilih layanan yang paling dekat dengan kebutuhanmu, atau tanya dulu kalau masih
          ragu. Untuk paket khusus di luar katalog, kami buatkan penawaran terpisah lewat WhatsApp.
        </p>
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`shrink-0 rounded-full px-4 py-2 text-sm transition-colors ${
                category === cat
                  ? "bg-brand font-semibold text-white shadow-[0_6px_16px_rgba(17,120,179,0.22)]"
                  : "border border-line bg-white font-medium text-ink-2 hover:border-brand hover:text-brand"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted">{filtered.length} layanan tersedia</p>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-line-strong bg-white p-12 text-center text-sm text-muted">
          Belum ada layanan pada kategori ini.
        </div>
      ) : (
        <div className="mt-7 grid gap-6 lg:grid-cols-2">
          {filtered.map((service) => (
            <article
              key={service.id}
              className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-card transition-all hover:-translate-y-1 hover:shadow-lift sm:flex-row"
            >
              <div className="h-52 w-full shrink-0 overflow-hidden bg-paper sm:h-auto sm:w-[40%]">
                <SmartImage
                  src={service.coverUrl}
                  alt={service.name}
                  sizes="(max-width: 640px) 100vw, 300px"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <div className="flex flex-1 flex-col p-5 sm:p-6">
                <span className="inline-flex w-fit rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-deep">
                  {service.category}
                </span>
                <h2 className="mt-3 font-display text-[1.3rem] leading-tight text-ink">{service.name}</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted">{service.description}</p>

                {service.features.length > 0 ? (
                  <ul className="mt-4 grid gap-1.5">
                    {service.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2 text-[0.8rem] text-ink-2">
                        <CheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" strokeWidth={2.5} />
                        {feature}
                      </li>
                    ))}
                  </ul>
                ) : null}

                <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                  <Clock className="h-3.5 w-3.5" aria-hidden />
                  <span>
                    {service.mode === "hourly"
                      ? `Min. ${service.minHours} jam, bisa sampai 8 jam`
                      : `Durasi ± ${service.durationMinutes} menit`}
                  </span>
                  {service.bufferMinutes > 0 ? <span>· jeda {service.bufferMinutes} menit</span> : null}
                </div>

                <div className="mt-auto flex flex-wrap items-end justify-between gap-3 border-t border-line pt-4 sm:pt-5">
                  <div>
                    <span className="block text-xs text-muted">
                      {service.mode === "hourly" ? "Tarif per jam" : "Harga paket"}
                    </span>
                    <span className="mt-0.5 block font-display text-[1.5rem] leading-none text-brand">
                      {formatIDR(service.price)}
                      {service.mode === "hourly" ? (
                        <span className="ml-1 font-sans text-xs font-normal text-muted">/ jam</span>
                      ) : null}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={waLink(
                        settings?.whatsapp ?? "",
                        `Halo ${brandName}! Saya mau tanya soal layanan ${service.name}.`,
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Button size="icon" variant="outline" aria-label={`Tanya ${service.name} via WhatsApp`}>
                        <WhatsAppIcon className="h-4 w-4" />
                      </Button>
                    </a>
                    <Link href={`/booking?layanan=${service.slug}`}>
                      <Button size="sm" variant="primary">
                        Booking
                      </Button>
                    </Link>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <section className="mt-16 sm:mt-24">
        <SectionTitle
          eyebrow="Cara pembayaran"
          title="Bayar mudah, slot langsung diamankan."
          description="Tidak ada payment gateway. Kamu transfer atau scan QRIS, lalu unggah bukti bayar di halaman status booking."
        />
        <ol className="mt-8 grid gap-5 sm:grid-cols-3">
          {PAYMENT_STEPS.map((item, index) => (
            <li key={item.title} className="rounded-2xl border border-line bg-white p-5 shadow-card">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-soft font-display text-sm text-brand-deep">
                {index + 1}
              </span>
              <h3 className="mt-4 text-sm font-semibold text-ink">{item.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{item.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-14 rounded-[2rem] bg-brand px-6 py-9 text-white sm:flex sm:items-center sm:justify-between sm:gap-8 sm:px-10 sm:py-11">
        <div>
          <p className="text-sm font-medium text-white/70">Paket custom</p>
          <h2 className="mt-2 font-display text-2xl text-white sm:text-3xl">Punya konsep sendiri?</h2>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-white/80">
            Ceritakan kebutuhanmu lewat WhatsApp. Harga dan jadwal khusus akan dibuatkan dalam penawaran terpisah.
          </p>
        </div>
        <a href={waHref} target="_blank" rel="noopener noreferrer" className="mt-5 inline-block shrink-0 sm:mt-0">
          <Button variant="primary" className="bg-white text-brand-deep shadow-none hover:bg-brand-soft">
            <WhatsAppIcon className="h-4 w-4" />
            Konsultasi custom
          </Button>
        </a>
      </section>
    </div>
  );
}
