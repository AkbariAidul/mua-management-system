"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Clock, MessageCircle, Sparkles, WalletCards, CalendarCheck } from "lucide-react";
import { PublicShell, usePublicData } from "@/components/public/PublicShell";
import { SmartImage } from "@/components/SmartImage";
import { Badge, Button, LoadingBlock, SectionTitle } from "@/components/ui";
import { formatIDR, waLink } from "@/lib/utils";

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
  const waHref = waLink(
    settings?.whatsapp ?? "",
    "Halo Aliyya MakeUp! Saya mau konsultasi layanan makeup. Boleh info lebih lanjut?",
  );

  if (loading && !data) return <LoadingBlock label="Memuat katalog layanan…" />;
  if (error && !data) return null;

  return (
    <div className="mx-auto max-w-6xl px-4 pt-10 pb-4 sm:px-6 sm:pt-16">
      <div className="relative overflow-hidden rounded-[2.2rem] border border-line/70 bg-white px-5 py-8 shadow-[var(--shadow-card)] sm:px-10 sm:py-11">
        <div
          className="pointer-events-none absolute -top-20 -right-16 h-64 w-64 rounded-full bg-sky-200/60 blur-3xl"
          aria-hidden
        />
        <div className="relative max-w-2xl">
          <p className="eyebrow">
            <Sparkles className="h-3.5 w-3.5" />
            Katalog Layanan
          </p>
          <h1 className="mt-3 font-display text-[2.2rem] leading-[1.06] font-semibold tracking-tight text-ink sm:text-5xl">
            Layanan & <span className="text-sky-deep italic">harga</span>
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted sm:text-base">
            Harga jelas, jadwal jelas. Pilih layanan yang paling dekat dengan kebutuhanmu, atau tanya dulu kalau masih
            ragu. Untuk paket khusus di luar katalog, kami buatkan penawaran terpisah lewat WhatsApp.
          </p>
        </div>
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${
                category === cat
                  ? "bg-ink text-white shadow-[0_10px_20px_-12px_rgba(11,27,63,0.8)]"
                  : "border border-line bg-white text-ink-2 hover:border-sky hover:bg-sky-soft/60"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        <p className="text-xs font-medium text-muted">{filtered.length} layanan tersedia</p>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-6 rounded-3xl border border-dashed border-line bg-white/70 p-12 text-center text-sm text-muted">
          Belum ada layanan pada kategori ini.
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          {filtered.map((service) => (
            <article
              key={service.id}
              className="flex flex-col overflow-hidden rounded-3xl border border-line/80 bg-white shadow-[var(--shadow-card)] sm:flex-row"
            >
              <div className="relative h-52 w-full shrink-0 overflow-hidden bg-sky-soft sm:h-auto sm:w-[42%]">
                <SmartImage
                  src={service.coverUrl}
                  alt={service.name}
                  sizes="(max-width: 640px) 100vw, 300px"
                  className="h-full w-full object-cover"
                />
                <span className="absolute top-3 left-3">
                  <Badge tone="ink" className="bg-white/92 text-ink backdrop-blur">
                    {service.category}
                  </Badge>
                </span>
              </div>
              <div className="flex flex-1 flex-col p-5 sm:p-6">
                <h2 className="font-display text-[1.4rem] leading-tight font-semibold text-ink">{service.name}</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted">{service.description}</p>

                {service.features.length > 0 ? (
                  <ul className="mt-4 grid gap-1.5">
                    {service.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2 text-[0.8rem] text-ink-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-deep" strokeWidth={3} />
                        {feature}
                      </li>
                    ))}
                  </ul>
                ) : null}

                <div className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-muted">
                  <Clock className="h-3.5 w-3.5" />
                  {service.mode === "hourly"
                    ? `Min. ${service.minHours} jam · bisa sampai 8 jam`
                    : `Durasi ± ${service.durationMinutes} menit`}
                  {service.bufferMinutes > 0 ? <span className="font-normal">· jeda {service.bufferMinutes} menit</span> : null}
                </div>

                <div className="mt-auto flex flex-wrap items-end justify-between gap-3 border-t border-line/70 pt-4 sm:pt-5">
                  <div>
                    <span className="block text-[0.65rem] font-bold tracking-wider text-muted uppercase">
                      {service.mode === "hourly" ? "Tarif per jam" : "Harga paket"}
                    </span>
                    <span className="font-display text-[1.5rem] leading-none font-semibold text-ink">
                      {formatIDR(service.price)}
                      {service.mode === "hourly" ? (
                        <span className="ml-1 font-sans text-xs font-medium text-muted">/ jam</span>
                      ) : null}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={waLink(
                        settings?.whatsapp ?? "",
                        `Halo Aliyya MakeUp! Saya mau tanya soal layanan ${service.name}.`,
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Button size="sm" variant="outline" aria-label={`Tanya ${service.name} via WhatsApp`}>
                        <MessageCircle className="h-4 w-4 text-emerald-600" />
                      </Button>
                    </a>
                    <Link href={`/booking?layanan=${service.slug}`}>
                      <Button size="sm" variant="dark">
                        Booking
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <section className="mt-14 sm:mt-20">
        <SectionTitle
          eyebrow="Cara pembayaran"
          title="Bayar mudah, slot langsung diamankan."
          description="Tidak ada payment gateway. Kamu transfer atau scan QRIS, lalu unggah bukti bayar di halaman status booking."
        />
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {[
            { icon: WalletCards, title: "Pilih DP atau lunas", text: "DP default 30% dari total, atau bayar penuh kalau ingin selesai sekaligus." },
            { icon: CalendarCheck, title: "Slot ditahan sementara", text: "Setelah booking, slot ditahan sementara sambil menunggu bukti dan verifikasi owner." },
            { icon: MessageCircle, title: "Verifikasi oleh owner", text: "Status booking berubah menjadi Terkonfirmasi. Simpan link status untuk memantau." },
          ].map((item) => (
            <div key={item.title} className="rounded-3xl border border-line/80 bg-white p-5 shadow-[var(--shadow-card)]">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-sky-soft text-sky-deep">
                <item.icon className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-sm font-bold text-ink">{item.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{item.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-12 rounded-[2rem] bg-ink px-6 py-8 text-white sm:flex sm:items-center sm:justify-between sm:gap-8 sm:px-10">
        <div>
          <p className="eyebrow text-sky-300">Paket custom</p>
          <h2 className="mt-2 font-display text-2xl font-semibold sm:text-3xl">Punya konsep sendiri?</h2>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-sky-100/70">
            Ceritakan kebutuhanmu lewat WhatsApp. Harga dan jadwal khusus akan dibuatkan dalam penawaran terpisah.
          </p>
        </div>
        <a href={waHref} target="_blank" rel="noopener noreferrer" className="mt-5 inline-block shrink-0 sm:mt-0">
          <Button variant="primary">
            <MessageCircle className="h-4 w-4" />
            Konsultasi Custom
          </Button>
        </a>
      </section>
    </div>
  );
}
