"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarCheck, Check as CheckIcon, ChevronDown, Clock, Send, Sparkles, Star, WalletCards } from "lucide-react";
import { PublicShell, usePublicData } from "@/components/public/PublicShell";
import { WhatsAppIcon } from "@/components/WhatsAppIcon";
import { SmartImage } from "@/components/SmartImage";
import { Button, Field, Input, LoadingBlock, SectionTitle, Select, Textarea, useToast } from "@/components/ui";
import { backend } from "@/lib/data";
import { formatDateID, toDateKey } from "@/lib/time";
import { formatIDR, waLink } from "@/lib/utils";
import type { Review, Service } from "@/lib/types";

const MOMENTS = ["Wisuda", "Pernikahan", "Engagement", "Pesta & kondangan", "Photoshoot", "Harian per jam", "Custom"];

const STEPS = [
  {
    title: "Konsultasi via WhatsApp",
    text: "Ceritakan acara, outfit, dan look yang kamu suka. Termasuk layanan custom, semuanya dibicarakan dulu tanpa biaya.",
  },
  {
    title: "Pilih layanan & jadwal",
    text: "Buka halaman booking, pilih layanan, lalu lihat jam kosong yang tersedia secara real time. Tanpa perlu daftar akun.",
  },
  {
    title: "Bayar DP atau lunas",
    text: "Bayar lewat QRIS atau transfer bank, lalu unggah bukti bayar. Slot kamu ditahan sementara sambil menunggu verifikasi.",
  },
  {
    title: "Datang & tampil percaya diri",
    text: "Simpan link status booking untuk memantau verifikasi. Datang sesuai jadwal, sisanya biar kami yang siapkan.",
  },
];

const FAQS = [
  {
    q: "Apakah saya perlu membuat akun untuk booking?",
    a: "Tidak. Cukup isi nama dan nomor WhatsApp saat booking. Setelah itu kamu mendapat link status khusus untuk mengunggah bukti bayar dan memantau verifikasi.",
  },
  {
    q: "Bagaimana kalau saya belum yakin dengan look atau butuh paket khusus?",
    a: "Konsultasi dulu lewat WhatsApp. Untuk permintaan di luar katalog, tim studio bisa membuat penawaran khusus dengan harga dan link booking tersendiri.",
  },
  {
    q: "Bisa bayar DP? Berapa persen?",
    a: "Bisa. Persentase DP diatur studio (default 30%). Kamu bisa memilih bayar DP atau lunas saat booking. Sisa pembayaran diselesaikan sesuai kesepakatan.",
  },
  {
    q: "Berapa lama slot saya ditahan setelah booking?",
    a: "Slot ditahan sementara (default 60 menit) sampai kamu mengunggah bukti pembayaran. Setelah bukti terunggah, slot tetap ditahan sambil menunggu verifikasi studio.",
  },
  {
    q: "Bagaimana cara tahu booking saya sudah dikonfirmasi?",
    a: "Buka link status booking yang kamu simpan setelah booking. Status berubah menjadi Terkonfirmasi setelah tim studio memverifikasi pembayaran. Kamu juga bisa menghubungi kami via WhatsApp.",
  },
];

const PRINCIPLES = [
  { title: "Dengar dulu", text: "Look dibicarakan sesuai acara dan kenyamananmu." },
  { title: "Alat bersih", text: "Kuas dan produk dijaga higienis untuk tiap klien." },
  { title: "Jadwal rapi", text: "Slot jelas, pengingat jalan, tanpa tumpang tindih." },
];

export default function HomePage() {
  return (
    <PublicShell>
      <HomeContent />
    </PublicShell>
  );
}

function HomeContent() {
  const { data, loading, error } = usePublicData();
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const settings = data?.settings;
  const services = data?.services ?? [];
  const brandName = settings?.brandName || "RiasFlow";
  const waHref = waLink(
    settings?.whatsapp ?? "",
    `Halo ${brandName}! Saya mau konsultasi dulu soal makeup dan jadwal. Boleh dibantu?`,
  );

  const publishedItems = useMemo(() => data?.galleryItems ?? [], [data]);
  const galleryCategories = useMemo(
    () => (data?.galleryCategories ?? []).filter((c) => publishedItems.some((i) => i.categoryId === c.id)),
    [data, publishedItems],
  );
  const activeCategory = categoryId ?? galleryCategories[0]?.id ?? null;
  const previewItems = useMemo(() => {
    const list = activeCategory ? publishedItems.filter((i) => i.categoryId === activeCategory) : publishedItems;
    return list.slice(0, 5);
  }, [activeCategory, publishedItems]);

  if (loading && !data) return <LoadingBlock label="Menyiapkan halaman…" />;
  if (error && !data) return null;

  const dpPercent = settings?.dpPercent ?? 30;
  const heroImage = settings?.heroImage || "/images/stock/hero-960.webp";
  const aboutImage = settings?.aboutImage || "/images/stock/about-960.webp";
  const primaryItem = previewItems[0];
  const secondaryItems = previewItems.slice(1);

  return (
    <>
      {/* ---------------------------------- Hero --------------------------------- */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[30rem] bg-gradient-to-b from-brand-soft via-brand-soft/50 to-transparent" />
        <div className="relative mx-auto max-w-6xl px-4 pt-[6.625rem] pb-10 sm:px-6 sm:pt-32 lg:pt-[8.25rem] lg:pb-14">
          <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
            <div className="lg:col-span-6">
              <h1 className="font-display text-[2.4rem] leading-[1.14] text-ink sm:text-[3rem] lg:text-[3.45rem]">
                Riasan yang bikin kamu <span className="text-brand">percaya diri</span> di setiap momen.
              </h1>

              <p className="mt-5 max-w-xl text-[0.98rem] leading-relaxed text-muted sm:text-[1.05rem]">
                Ceritakan acara, outfit, dan look yang kamu bayangkan lewat WhatsApp. Setelah cocok, pilih jadwal yang
                tersedia dan bayar DP langsung dari web tanpa perlu daftar akun.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link href="/booking" className="sm:w-auto">
                  <Button size="lg" className="w-full sm:w-auto">
                    Booking sekarang
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <a href={waHref} target="_blank" rel="noopener noreferrer" className="sm:w-auto">
                  <Button variant="outline" size="lg" className="w-full bg-white sm:w-auto">
                    <WhatsAppIcon className="h-4 w-4" />
                    Konsultasi via WhatsApp
                  </Button>
                </a>
              </div>

              <dl className="mt-9 grid gap-3 sm:grid-cols-3">
                {[
                  { icon: CalendarCheck, title: "Tanpa daftar akun", text: "Cukup nama & WhatsApp" },
                  { icon: WalletCards, title: "DP atau lunas", text: "QRIS atau transfer bank" },
                  { icon: Clock, title: "Jadwal real time", text: "Slot langsung terlihat" },
                ].map(({ icon: Icon, title, text }) => (
                  <div key={title} className="rounded-2xl border border-line bg-white/85 p-3.5">
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-soft text-brand">
                      <Icon className="h-4 w-4" />
                    </span>
                    <dt className="mt-2.5 text-xs font-semibold text-ink">{title}</dt>
                    <dd className="mt-0.5 text-xs leading-relaxed text-muted">{text}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="lg:col-span-6">
              <figure className="relative mx-auto w-full max-w-md pb-4 lg:ml-auto">
                <div className="rounded-[2rem] bg-brand-soft p-2.5">
                  <div className="overflow-hidden rounded-[1.6rem] bg-white">
                    <SmartImage
                      src={heroImage}
                      alt="Makeup artist tersenyum sambil memegang kuas makeup"
                      priority
                      sizes="(max-width: 1024px) 90vw, 440px"
                      className="aspect-[4/5] w-full object-cover object-top"
                    />
                  </div>
                </div>
                <div className="absolute -bottom-1 -left-2 flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3 shadow-lift sm:-left-6">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand text-white">
                    <WalletCards className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-ink">DP {dpPercent}%</p>
                    <p className="text-xs text-muted">QRIS atau transfer bank</p>
                  </div>
                </div>
                <span className="absolute top-4 -right-1 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-brand-deep shadow-card sm:-right-4">
                  <span className="h-1.5 w-1.5 rounded-full bg-moss" />
                  Slot real time
                </span>
              </figure>
            </div>
          </div>

          <ul className="mt-12 flex flex-wrap gap-2 sm:mt-14">
            {MOMENTS.map((item) => (
              <li
                key={item}
                className="rounded-full border border-line bg-white px-4 py-2 text-xs font-medium text-ink-2"
              >
                {item}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* -------------------------------- Services ------------------------------- */}
      <section className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 sm:pt-10">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <SectionTitle
            eyebrow="Layanan & harga"
            title="Pilih momennya, kami siapkan riasannya."
            description="Harga transparan sejak awal. Butuh paket khusus? Ngobrol dulu via WhatsApp, nanti dibuatkan penawaran sendiri."
          />
          <Link
            href="/layanan"
            className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-white px-4 py-2 text-sm font-semibold text-ink-2 transition-colors hover:border-brand hover:text-brand"
          >
            Lihat semua layanan
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {services.length === 0 ? (
          <p className="mt-10 rounded-2xl border border-dashed border-line-strong bg-white p-10 text-center text-sm text-muted">
            Daftar layanan sedang disiapkan. Silakan hubungi kami via WhatsApp.
          </p>
        ) : (
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {services.slice(0, 3).map((service) => (
              <article
                key={service.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-card transition-all hover:-translate-y-1 hover:shadow-lift"
              >
                <div className="aspect-[4/3] overflow-hidden bg-paper">
                  <SmartImage
                    src={service.coverUrl}
                    alt={service.name}
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <span className="inline-flex w-fit rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-deep">
                    {service.category}
                  </span>
                  <h3 className="mt-3 font-display text-[1.2rem] leading-snug text-ink">{service.name}</h3>
                  <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted">{service.description}</p>
                  <p className="mt-4 flex items-center gap-1.5 text-xs text-muted">
                    <Clock className="h-3.5 w-3.5" aria-hidden />
                    {service.mode === "hourly" ? `Min. ${service.minHours} jam, harga per jam` : `± ${service.durationMinutes} menit`}
                  </p>
                  <div className="mt-auto flex items-end justify-between gap-3 border-t border-line pt-4">
                    <div>
                      <span className="block text-xs text-muted">
                        {service.mode === "hourly" ? "Mulai dari" : "Harga"}
                      </span>
                      <span className="mt-0.5 block font-display text-[1.35rem] text-brand">
                        {formatIDR(service.price)}
                        <span className="ml-1 font-sans text-xs font-normal text-muted">
                          / {service.mode === "hourly" ? "jam" : "sesi"}
                        </span>
                      </span>
                    </div>
                    <Link href={`/booking?layanan=${service.slug}`}>
                      <Button size="sm" variant="secondary">
                        Booking
                      </Button>
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* ---------------------------------- Steps -------------------------------- */}
      <section className="mt-16 bg-paper py-14 sm:mt-24 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <SectionTitle eyebrow="Cara booking" title="Empat langkah, tanpa ribet." />
            <p className="max-w-sm text-sm leading-relaxed text-muted">
              Semua bisa dilakukan dari HP. Link status booking aman dan bisa dibuka kapan saja.
            </p>
          </div>

          <ol className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => (
              <li key={step.title} className="rounded-2xl border border-line bg-white p-5 shadow-card">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-soft font-display text-sm text-brand-deep">
                  {index + 1}
                </span>
                <h3 className="mt-4 text-[0.98rem] font-semibold text-ink">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{step.text}</p>
              </li>
            ))}
          </ol>

          <p className="mt-9 text-sm leading-relaxed text-muted">
            Layanan custom atau permintaan khusus di luar katalog? Konsultasi dulu via WhatsApp, lalu tim studio mengirim
            link penawaran khusus untuk kamu.
          </p>
        </div>
      </section>

      {/* -------------------------------- Gallery -------------------------------- */}
      <section className="mx-auto max-w-6xl px-4 pt-16 sm:px-6 sm:pt-24">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <SectionTitle
            eyebrow="Galeri"
            title="Sekilas hasil riasan kami."
            description="Dokumentasi dikelompokkan per kategori. Foto stok dipakai sebagai ilustrasi sementara dan akan diganti dengan dokumentasi asli."
          />
          <Link
            href="/galeri"
            className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-white px-4 py-2 text-sm font-semibold text-ink-2 transition-colors hover:border-brand hover:text-brand"
          >
            Buka galeri lengkap
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {galleryCategories.length > 0 ? (
          <>
            <div className="no-scrollbar mt-8 flex gap-2 overflow-x-auto pb-1">
              {galleryCategories.map((cat) => {
                const active = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`shrink-0 rounded-full px-4 py-2 text-sm transition-colors ${
                      active
                        ? "bg-brand font-semibold text-white shadow-[0_6px_16px_rgba(17,120,179,0.22)]"
                        : "border border-line bg-white font-medium text-ink-2 hover:border-brand hover:text-brand"
                    }`}
                  >
                    {cat.name}
                  </button>
                );
              })}
            </div>

            {previewItems.length > 0 ? (
              <div className="mt-6 grid gap-5 lg:grid-cols-2">
                {primaryItem ? (
                  <Link href="/galeri" className="group block">
                    <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
                      <SmartImage
                        src={primaryItem.imageUrl}
                        alt={primaryItem.altText}
                        sizes="(max-width: 1024px) 100vw, 50vw"
                        className="aspect-[4/5] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </div>
                    <p className="mt-2.5 text-sm font-medium text-ink">
                      {primaryItem.caption || galleryCategories.find((c) => c.id === primaryItem.categoryId)?.name}
                    </p>
                  </Link>
                ) : null}
                <div className="grid content-start gap-5 sm:grid-cols-2">
                  {secondaryItems.map((item) => (
                    <Link key={item.id} href="/galeri" className="group block">
                      <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
                        <SmartImage
                          src={item.thumbUrl}
                          alt={item.altText}
                          sizes="(max-width: 1024px) 50vw, 25vw"
                          className="aspect-[4/5] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-muted">
                        {item.caption || galleryCategories.find((c) => c.id === item.categoryId)?.name}
                      </p>
                    </Link>
                  ))}
                </div>
              </div>
            ) : (
              <p className="mt-8 rounded-xl border border-dashed border-line-strong bg-white p-10 text-center text-sm text-muted">
                Belum ada foto di kategori ini.
              </p>
            )}
          </>
        ) : (
          <p className="mt-10 rounded-xl border border-dashed border-line-strong bg-white p-10 text-center text-sm text-muted">
            Galeri sedang disiapkan.
          </p>
        )}
      </section>

      {/* --------------------------------- About --------------------------------- */}
      <section className="mx-auto max-w-6xl px-4 pt-16 sm:px-6 sm:pt-24">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-14">
          <figure className="mx-auto w-full max-w-md lg:col-span-5">
            <div className="rounded-[2rem] bg-brand-soft p-2.5">
              <div className="overflow-hidden rounded-[1.6rem] bg-white">
                <SmartImage
                  src={aboutImage}
                  alt="Makeup artist menyiapkan palet dan kuas makeup"
                  sizes="(max-width: 1024px) 90vw, 420px"
                  className="aspect-[4/5] w-full object-cover"
                />
              </div>
            </div>
            <figcaption className="mt-3 text-center text-xs text-muted">
              Konsultasi dulu, baru tentukan jadwal.
            </figcaption>
          </figure>

          <div className="lg:col-span-7">
            <SectionTitle
              eyebrow="Tentang kami"
              title="Bukan sekadar makeup, tapi cara kamu merasa nyaman."
            />
            <p className="mt-5 text-[0.95rem] leading-relaxed text-muted sm:text-base">
              {settings?.aboutText ||
                "RiasFlow percaya bahwa riasan yang tepat membuat kamu merasa nyaman dan percaya diri. Setiap look dibicarakan dulu lewat WhatsApp, lalu dijadwalkan dengan rapi lewat sistem booking online."}
            </p>

            <dl className="mt-7 grid gap-3">
              {PRINCIPLES.map((item) => (
                <div key={item.title} className="flex items-start gap-3 rounded-2xl bg-paper p-4">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-soft text-brand">
                    <CheckIcon className="h-4 w-4" strokeWidth={2.5} />
                  </span>
                  <div>
                    <dt className="text-sm font-semibold text-ink">{item.title}</dt>
                    <dd className="mt-0.5 text-sm leading-relaxed text-muted">{item.text}</dd>
                  </div>
                </div>
              ))}
            </dl>

            <div className="mt-7">
              <a href={waHref} target="_blank" rel="noopener noreferrer">
                <Button variant="outline" className="bg-white">
                  <WhatsAppIcon className="h-4 w-4" />
                  Tanya dulu via WhatsApp
                </Button>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* -------------------------------- Reviews -------------------------------- */}
      <ReviewsSection reviews={data?.reviews ?? []} services={services} />

      {/* ---------------------------------- FAQ ---------------------------------- */}
      <section className="mx-auto max-w-6xl px-4 pt-16 sm:px-6 sm:pt-24">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <SectionTitle
              eyebrow="FAQ"
              title="Masih ada yang mau ditanyakan?"
              description="Beberapa pertanyaan yang paling sering muncul. Kalau belum terjawab, langsung chat kami saja."
            />
            <a href={waHref} target="_blank" rel="noopener noreferrer" className="mt-6 inline-block">
              <Button variant="outline" className="bg-white">
                <WhatsAppIcon className="h-4 w-4" />
                Tanya via WhatsApp
              </Button>
            </a>
          </div>
          <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card lg:col-span-8">
            {FAQS.map((faq, index) => {
              const open = openFaq === index;
              return (
                <div key={faq.q} className="border-b border-line last:border-b-0">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(open ? null : index)}
                    aria-expanded={open}
                    aria-controls={`faq-panel-${index}`}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors duration-200 hover:bg-paper/60 sm:px-6 sm:py-5"
                  >
                    <span
                      className={`text-sm font-semibold transition-colors duration-200 sm:text-[0.95rem] ${
                        open ? "text-brand" : "text-ink"
                      }`}
                    >
                      {faq.q}
                    </span>
                    <span
                      className={`grid h-7 w-7 shrink-0 place-items-center rounded-full transition-colors duration-200 ${
                        open ? "bg-brand-soft text-brand" : "bg-paper text-muted"
                      }`}
                    >
                      <ChevronDown
                        className={`h-4 w-4 transition-transform duration-300 ease-out ${open ? "rotate-180" : ""}`}
                        aria-hidden
                      />
                    </span>
                  </button>
                  <div
                    id={`faq-panel-${index}`}
                    className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                      open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                    }`}
                    aria-hidden={!open}
                    inert={!open}
                  >
                    <div className="overflow-hidden">
                      <p className="max-w-2xl px-5 pb-5 text-sm leading-relaxed text-muted sm:px-6">{faq.a}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* -------------------------------- Final CTA ------------------------------- */}
      <section className="mx-auto max-w-6xl px-4 pt-16 sm:px-6 sm:pt-24">
        <div className="relative overflow-hidden rounded-[2rem] bg-brand px-6 py-14 text-center text-white sm:px-10 sm:py-16">
          <div className="pointer-events-none absolute -top-24 -right-20 h-64 w-64 rounded-full bg-white/10" />
          <div className="pointer-events-none absolute -bottom-28 -left-16 h-64 w-64 rounded-full bg-white/10" />
          <div className="relative">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold">
              <Sparkles className="h-3.5 w-3.5" />
              Slot terbatas per hari
            </span>
            <h2 className="mx-auto mt-4 max-w-2xl font-display text-3xl leading-[1.18] text-white sm:text-[2.6rem]">
              Siap tampil memukau di momen spesialmu?
            </h2>
            <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-white/80 sm:text-base">
              Pilih layanan dan jam yang pas sekarang. Slot ditahan sementara selama {settings?.holdMinutes ?? 60} menit
              sampai kamu menyelesaikan pembayaran.
            </p>
            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href="/booking" className="w-full sm:w-auto">
                <Button size="lg" className="w-full bg-white text-brand-deep shadow-none hover:bg-brand-soft sm:w-auto">
                  Booking sekarang
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <a href={waHref} target="_blank" rel="noopener noreferrer" className="w-full sm:w-auto">
                <Button
                  size="lg"
                  variant="outline"
                  className="w-full border-white/40 bg-transparent text-white hover:border-white hover:bg-white/10 hover:text-white sm:w-auto"
                >
                  <WhatsAppIcon className="h-4 w-4" />
                  Konsultasi dulu
                </Button>
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

function Stars({ rating, className = "" }: { rating: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-0.5 ${className}`} aria-label={`Rating ${rating} dari 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`h-4 w-4 ${n <= rating ? "fill-ochre text-ochre" : "text-line-strong"}`}
          aria-hidden
        />
      ))}
    </span>
  );
}

function ReviewsSection({ reviews, services }: { reviews: Review[]; services: Service[] }) {
  const [showAll, setShowAll] = useState(false);
  const visibleReviews = showAll ? reviews : reviews.slice(0, 4);
  return (
    <section className="mx-auto max-w-6xl px-4 pt-16 sm:px-6 sm:pt-24">
      <SectionTitle
        eyebrow="Ulasan pelanggan"
        title="Cerita mereka setelah duduk di kursi makeup."
        description="Ulasan asli dari pelanggan. Ulasan baru langsung tampil di beranda setelah dikirim."
      />
      <div className="mt-8 grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          {reviews.length === 0 ? (
            <div className="flex h-full min-h-44 flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-white px-6 py-10 text-center">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-soft text-brand">
                <Star className="h-5 w-5" />
              </span>
              <p className="mt-3 font-medium text-ink">Belum ada ulasan.</p>
              <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted">
                Sudah pernah riasan di sini? Bagikan pengalamanmu lewat formulir di samping agar jadi referensi
                pelanggan lain.
              </p>
            </div>
          ) : (
            <div>
              <div className="grid gap-4 sm:grid-cols-2">
                {visibleReviews.map((review) => (
                  <article key={review.id} className="flex flex-col rounded-2xl border border-line bg-white p-5 shadow-card">
                    <Stars rating={review.rating} />
                    <p className="mt-3 flex-1 text-sm leading-relaxed text-ink-2">“{review.comment}”</p>
                    <div className="mt-4 border-t border-line pt-3">
                      <p className="text-sm font-semibold text-ink">{review.name}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        {review.serviceName ? `${review.serviceName} · ` : ""}
                        {formatDateID(toDateKey(review.createdAt))}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
              {reviews.length > 4 ? (
                <button
                  type="button"
                  onClick={() => setShowAll((value) => !value)}
                  aria-expanded={showAll}
                  className="mt-4 w-full rounded-full border border-line-strong bg-white px-4 py-2.5 text-sm font-semibold text-ink-2 transition-colors hover:border-brand hover:text-brand"
                >
                  {showAll ? "Tampilkan lebih sedikit" : `Lihat semua ulasan (${reviews.length})`}
                </button>
              ) : null}
            </div>
          )}
        </div>
        <div className="lg:col-span-5">
          <ReviewForm services={services} />
        </div>
      </div>
    </section>
  );
}

function ReviewForm({ services }: { services: Service[] }) {
  const { show } = useToast();
  const [name, setName] = useState("");
  const [serviceName, setServiceName] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (name.trim().length < 2) {
      show("Nama minimal 2 karakter.", "error");
      return;
    }
    if (comment.trim().length < 5) {
      show("Ulasan minimal 5 karakter.", "error");
      return;
    }
    setSubmitting(true);
    try {
      await backend.submitReview({
        name: name.trim(),
        rating,
        comment: comment.trim(),
        serviceName: serviceName.trim(),
      });
      setName("");
      setServiceName("");
      setRating(5);
      setComment("");
      show("Terima kasih! Ulasanmu sudah tampil di beranda.", "success");
    } catch (err) {
      show(err instanceof Error ? err.message : "Gagal mengirim ulasan.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} className="rounded-2xl border border-line bg-white p-5 shadow-card sm:p-6">
      <h3 className="font-display text-xl text-ink">Tulis ulasanmu</h3>
      <p className="mt-1 label !mb-0">Ulasan langsung tampil di beranda setelah dikirim.</p>
      <div className="mt-4 space-y-4">
        <Field label="Nama">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nama atau inisial"
            maxLength={80}
            minLength={2}
            autoComplete="name"
            required
          />
        </Field>
        <Field label="Layanan (opsional)">
          <Select value={serviceName} onChange={(e) => setServiceName(e.target.value)}>
            <option value="">Pilih layanan yang dipakai</option>
            {services.map((service) => (
              <option key={service.id} value={service.name}>
                {service.name}
              </option>
            ))}
            <option value="Lainnya">Lainnya</option>
          </Select>
        </Field>
        <div>
          <span className="label">Rating</span>
          <div className="flex items-center gap-1" role="radiogroup" aria-label="Rating ulasan">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={rating === value}
                aria-label={`${value} bintang`}
                onClick={() => setRating(value)}
                className="rounded-full p-1 transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-brand"
              >
                <Star
                  className={`h-7 w-7 ${value <= rating ? "fill-ochre text-ochre" : "text-line-strong"}`}
                  aria-hidden
                />
              </button>
            ))}
            <span className="ml-1 text-sm font-semibold text-ink">{rating}/5</span>
          </div>
        </div>
        <Field label="Ulasan" hint={`${comment.length}/1000 karakter`}>
          <Textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Ceritakan pengalaman riasan, pelayanan, dan hasilnya…"
            rows={4}
            maxLength={1000}
            minLength={5}
            required
          />
        </Field>
        <Button type="submit" className="w-full" loading={submitting}>
          <Send className="h-4 w-4" />
          Kirim ulasan
        </Button>
      </div>
    </form>
  );
}
