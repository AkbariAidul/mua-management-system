"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarCheck,
  Check,
  ChevronDown,
  Clock,
  MessageCircle,
  Sparkles,
  Star,
  WalletCards,
  WandSparkles,
  ShieldCheck,
  HeartHandshake,
} from "lucide-react";
import { PublicShell, usePublicData } from "@/components/public/PublicShell";
import { SmartImage } from "@/components/SmartImage";
import { Badge, Button, LoadingBlock, SectionTitle } from "@/components/ui";
import { formatIDR, waLink } from "@/lib/utils";

const MARQUEE = ["Wisuda", "Pernikahan", "Engagement", "Pesta & Kondangan", "Photoshoot", "Harian per Jam", "Custom"];

const STEPS = [
  {
    icon: MessageCircle,
    title: "Konsultasi via WhatsApp",
    text: "Ceritakan acara, outfit, dan look yang kamu suka. Termasuk layanan custom — semua dibicarakan dulu tanpa biaya.",
  },
  {
    icon: CalendarCheck,
    title: "Pilih layanan & jadwal",
    text: "Buka halaman booking, pilih layanan, lalu lihat jam kosong yang tersedia secara real-time. Tanpa perlu daftar akun.",
  },
  {
    icon: WalletCards,
    title: "Bayar DP atau lunas",
    text: "Bayar lewat QRIS atau transfer bank, lalu unggah bukti bayar. Slot kamu ditahan sementara sambil menunggu verifikasi.",
  },
  {
    icon: WandSparkles,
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
    a: "Konsultasi dulu lewat WhatsApp. Untuk permintaan di luar katalog, owner bisa membuat penawaran khusus dengan harga dan link booking tersendiri.",
  },
  {
    q: "Bisa bayar DP? Berapa persen?",
    a: "Bisa. Persentase DP diatur owner (default 30%). Kamu bisa memilih bayar DP atau lunas saat booking. Sisa pembayaran diselesaikan sesuai kesepakatan.",
  },
  {
    q: "Berapa lama slot saya ditahan setelah booking?",
    a: "Slot ditahan sementara (default 60 menit) sampai kamu mengunggah bukti pembayaran. Setelah bukti terunggah, slot tetap ditahan sambil menunggu verifikasi owner.",
  },
  {
    q: "Bagaimana cara tahu booking saya sudah dikonfirmasi?",
    a: "Buka link status booking yang kamu simpan setelah booking. Status berubah menjadi Terkonfirmasi setelah owner memverifikasi pembayaran. Kamu juga bisa menghubungi owner via WhatsApp.",
  },
];

function SectionSkeleton() {
  return <LoadingBlock label="Menyiapkan halaman…" />;
}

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
  const waHref = waLink(
    settings?.whatsapp ?? "",
    "Halo Aliyya MakeUp! Saya mau konsultasi dulu soal makeup dan jadwal. Boleh dibantu?",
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

  if (loading && !data) return <SectionSkeleton />;
  if (error && !data) return null;

  const dpPercent = settings?.dpPercent ?? 30;
  const city = settings?.city || "Banjarmasin";
  const heroImage = settings?.heroImage || "/images/stock/hero-960.webp";
  const aboutImage = settings?.aboutImage || "/images/stock/about-960.webp";

  return (
    <>
      {/* ---------------------------------- Hero --------------------------------- */}
      <section className="relative overflow-x-clip">
        <div className="hero-grid pointer-events-none absolute inset-0 -z-10" aria-hidden />
        <div
          className="pointer-events-none absolute -top-32 -right-24 -z-10 h-[26rem] w-[26rem] rounded-full bg-sky-200/60 blur-3xl"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute top-1/2 -left-32 -z-10 h-80 w-80 rounded-full bg-sun-soft/80 blur-3xl"
          aria-hidden
        />

        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 pt-8 pb-14 sm:px-6 sm:pt-14 lg:grid-cols-12 lg:gap-8 lg:pt-16 lg:pb-24">
          <div className="animate-[fade-up_0.6s_cubic-bezier(0.22,1,0.36,1)_both] lg:col-span-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-white/90 py-1.5 pr-4 pl-2 text-xs font-bold text-ink-2 shadow-[0_8px_24px_-18px_rgba(11,27,63,0.5)]">
              <span className="grid h-6 w-6 place-items-center rounded-full bg-sun text-ink">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              Makeup Artist · {city}
            </span>

            <h1 className="mt-6 font-display text-[2.55rem] leading-[1.04] font-semibold tracking-[-0.02em] text-ink sm:text-[3.6rem] lg:text-[4rem]">
              Riasan yang bikin kamu{" "}
              <span className="relative inline-block text-sky-deep italic">
                percaya diri
                <svg
                  className="absolute -bottom-2 left-0 h-3 w-full text-sun"
                  viewBox="0 0 220 14"
                  fill="none"
                  preserveAspectRatio="none"
                  aria-hidden
                >
                  <path d="M3 10C50 3 130 2 217 7" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
                </svg>
              </span>{" "}
              di setiap momen.
            </h1>

            <p className="mt-7 max-w-xl text-[0.98rem] leading-relaxed text-muted sm:text-lg">
              Dari wisuda sampai hari pernikahan, {settings?.brandName || "Aliyya MakeUp"} bantu temukan look yang
              paling kamu. Konsultasi dulu via WhatsApp, lalu pilih jadwal dan bayar DP langsung dari web.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link href="/booking" className="sm:w-auto">
                <Button size="lg" className="w-full sm:w-auto">
                  Booking Sekarang
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <a href={waHref} target="_blank" rel="noopener noreferrer" className="sm:w-auto">
                <Button variant="outline" size="lg" className="w-full border-ink/10 sm:w-auto">
                  <MessageCircle className="h-4 w-4 text-emerald-600" />
                  Konsultasi Gratis
                </Button>
              </a>
            </div>

            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2.5 text-[0.8rem] font-semibold text-ink-2 sm:text-sm">
              {["Tanpa daftar akun", "Bayar DP atau lunas", "Jadwal real-time"].map((item) => (
                <li key={item} className="inline-flex items-center gap-1.5">
                  <span className="grid h-4.5 w-4.5 place-items-center rounded-full bg-emerald-100 text-emerald-700">
                    <Check className="h-3 w-3" strokeWidth={3} />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="relative mx-auto w-full max-w-[26rem] animate-[fade-up_0.7s_cubic-bezier(0.22,1,0.36,1)_0.1s_both] lg:col-span-6 lg:max-w-none">
            <div className="relative">
              <div
                className="absolute -inset-3 -z-10 rotate-2 rounded-[2.8rem] bg-gradient-to-br from-sky-200 via-white to-sun-soft sm:-inset-5"
                aria-hidden
              />
              <div className="relative aspect-[4/5] max-h-[35rem] w-full overflow-hidden rounded-[2.4rem] border-[6px] border-white bg-sky-soft shadow-[var(--shadow-soft)] sm:mx-auto sm:max-w-md lg:mr-4 lg:ml-auto">
                <SmartImage
                  src={heroImage}
                  alt="Makeup artist tersenyum sambil memegang kuas makeup"
                  priority
                  sizes="(max-width: 1024px) 90vw, 420px"
                  className="h-full w-full object-cover object-top"
                />
                <div
                  className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-ink/55 to-transparent"
                  aria-hidden
                />
                <div className="absolute bottom-4 left-4 flex items-center gap-2 rounded-full bg-white/90 py-1.5 pr-3.5 pl-2 text-[0.7rem] font-bold text-ink backdrop-blur">
                  <span className="grid h-5 w-5 place-items-center rounded-full bg-sky text-ink">
                    <Star className="h-3 w-3 fill-current" />
                  </span>
                  Look sesuai kepribadianmu
                </div>
              </div>

              <div className="absolute top-7 -right-1 flex animate-float items-center gap-3 rounded-2xl border border-white/80 bg-white/95 p-3 pr-4 shadow-[var(--shadow-soft)] backdrop-blur sm:-right-3 lg:-right-2">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-sky-soft text-sky-deep">
                  <CalendarCheck className="h-5 w-5" />
                </span>
                <span>
                  <span className="block text-[0.78rem] font-bold text-ink">Pilih jadwal langsung</span>
                  <span className="block text-[0.68rem] text-muted">Per jam atau per sesi</span>
                </span>
              </div>

              <div className="absolute bottom-16 -left-1 flex animate-float items-center gap-3 rounded-2xl border border-white/80 bg-white/95 p-3 pr-4 shadow-[var(--shadow-soft)] backdrop-blur [animation-delay:1.4s] sm:-left-4 lg:-left-4">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-sun-soft text-[#b45309]">
                  <WalletCards className="h-5 w-5" />
                </span>
                <span>
                  <span className="block text-[0.78rem] font-bold text-ink">DP {dpPercent}%</span>
                  <span className="block text-[0.68rem] text-muted">QRIS atau transfer bank</span>
                </span>
              </div>

              <div className="absolute -top-3 left-3 -rotate-6 rounded-2xl bg-sun px-3.5 py-1.5 text-[0.7rem] font-extrabold tracking-wide text-ink shadow-[0_10px_24px_-12px_rgba(180,83,9,0.6)] sm:left-2">
                Konsultasi gratis via WA
              </div>
            </div>
          </div>
        </div>

        {/* Marquee strip */}
        <div className="overflow-hidden border-y border-line/70 bg-white/75 py-3.5 backdrop-blur">
          <div className="flex w-max animate-marquee items-center gap-8 pr-8">
            {[...MARQUEE, ...MARQUEE].map((item, index) => (
              <span key={`${item}-${index}`} className="flex items-center gap-8 text-sm font-bold text-ink-2">
                {item}
                <Star className="h-3.5 w-3.5 fill-sun text-sun" />
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* -------------------------------- Services ------------------------------- */}
      <section className="mx-auto max-w-6xl px-4 pt-16 sm:px-6 sm:pt-24">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <SectionTitle
            eyebrow="Layanan & Harga"
            title={
              <>
                Pilih momennya, <span className="text-sky-deep italic">kami siapkan</span> riasannya.
              </>
            }
            description="Harga transparan sejak awal. Butuh paket khusus? Ngobrol dulu via WhatsApp, nanti dibuatkan penawaran sendiri."
          />
          <Link href="/layanan" className="group inline-flex items-center gap-2 pb-1 text-sm font-bold text-ink transition hover:text-sky-deep">
            Lihat semua layanan
            <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>
        </div>

        {services.length === 0 ? (
          <p className="mt-10 rounded-3xl border border-dashed border-line bg-white/70 p-10 text-center text-sm text-muted">
            Daftar layanan sedang disiapkan. Silakan hubungi kami via WhatsApp.
          </p>
        ) : (
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {services.slice(0, 3).map((service) => (
              <article
                key={service.id}
                className="group flex flex-col overflow-hidden rounded-3xl border border-line/80 bg-white shadow-[var(--shadow-card)] transition duration-300 hover:-translate-y-1 hover:shadow-[var(--shadow-soft)]"
              >
                <div className="relative aspect-[4/3] overflow-hidden bg-sky-soft">
                  <SmartImage
                    src={service.coverUrl}
                    alt={service.name}
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                  <span className="absolute top-3.5 left-3.5">
                    <Badge tone="ink" className="bg-white/92 text-ink backdrop-blur">
                      {service.category}
                    </Badge>
                  </span>
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <h3 className="font-display text-[1.3rem] leading-snug font-semibold text-ink">{service.name}</h3>
                  <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted">{service.description}</p>
                  <div className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-muted">
                    <Clock className="h-3.5 w-3.5" />
                    {service.mode === "hourly" ? `Min. ${service.minHours} jam · harga per jam` : `± ${service.durationMinutes} menit`}
                  </div>
                  <div className="mt-5 flex items-end justify-between gap-3 border-t border-line/70 pt-4">
                    <div>
                      <span className="block text-[0.65rem] font-bold tracking-wider text-muted uppercase">
                        {service.mode === "hourly" ? "Mulai dari" : "Harga"}
                      </span>
                      <span className="font-display text-[1.35rem] font-semibold text-ink">
                        {formatIDR(service.price)}
                        <span className="ml-1 font-sans text-xs font-medium text-muted">
                          / {service.mode === "hourly" ? "jam" : "sesi"}
                        </span>
                      </span>
                    </div>
                    <Link href={`/booking?layanan=${service.slug}`}>
                      <Button size="sm" variant="dark" className="rounded-xl">
                        Booking
                        <ArrowRight className="h-3.5 w-3.5" />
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
      <section className="mx-auto max-w-6xl px-4 pt-16 sm:px-6 sm:pt-24">
        <div className="relative overflow-hidden rounded-[2.5rem] bg-ink px-5 py-10 text-white sm:px-10 sm:py-14">
          <div className="pointer-events-none absolute -top-24 -right-16 h-72 w-72 rounded-full bg-sky/25 blur-3xl" aria-hidden />
          <div className="pointer-events-none absolute -bottom-24 left-10 h-64 w-64 rounded-full bg-sun/20 blur-3xl" aria-hidden />
          <div className="relative flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-xl">
              <p className="eyebrow text-sky-300">Cara Booking</p>
              <h2 className="mt-3 font-display text-3xl leading-[1.1] font-semibold tracking-tight sm:text-4xl">
                Empat langkah, tanpa ribet.
              </h2>
            </div>
            <p className="max-w-xs text-sm leading-relaxed text-sky-100/70">
              Semua bisa dilakukan dari HP. Link status booking aman dan bisa dibuka kapan saja.
            </p>
          </div>

          <ol className="relative mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => (
              <li
                key={step.title}
                className="relative rounded-3xl border border-white/10 bg-white/[0.06] p-5 backdrop-blur transition hover:border-sky/50 hover:bg-white/[0.09]"
              >
                <div className="flex items-center justify-between">
                  <span className="grid h-11 w-11 place-items-center rounded-2xl bg-sky text-ink">
                    <step.icon className="h-5 w-5" />
                  </span>
                  <span className="font-display text-3xl font-semibold text-white/20">0{index + 1}</span>
                </div>
                <h3 className="mt-5 text-[0.98rem] font-bold text-white">{step.title}</h3>
                <p className="mt-2 text-[0.82rem] leading-relaxed text-sky-100/70">{step.text}</p>
              </li>
            ))}
          </ol>

          <p className="relative mt-7 text-xs leading-relaxed text-sky-100/60">
            Layanan custom atau permintaan khusus di luar katalog? Konsultasi dulu via WhatsApp, lalu owner mengirim
            link penawaran khusus untuk kamu.
          </p>
        </div>
      </section>

      {/* -------------------------------- Gallery -------------------------------- */}
      <section className="mx-auto max-w-6xl px-4 pt-16 sm:px-6 sm:pt-24">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <SectionTitle
            eyebrow="Galeri"
            title={
              <>
                Sedikit bocoran <span className="text-sky-deep italic">hasil riasan</span> kami.
              </>
            }
            description="Dokumentasi dikelompokkan per kategori. Foto stok dipakai sebagai ilustrasi sementara dan akan diganti dengan dokumentasi asli."
          />
          <Link href="/galeri" className="group inline-flex items-center gap-2 pb-1 text-sm font-bold text-ink transition hover:text-sky-deep">
            Buka galeri lengkap
            <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>
        </div>

        {galleryCategories.length > 0 ? (
          <>
            <div className="no-scrollbar mt-8 flex gap-2 overflow-x-auto pb-1">
              {galleryCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryId(cat.id)}
                  className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${
                    activeCategory === cat.id
                      ? "bg-ink text-white shadow-[0_10px_20px_-12px_rgba(11,27,63,0.8)]"
                      : "border border-line bg-white text-ink-2 hover:border-sky hover:bg-sky-soft/60"
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            <div className="mt-5 grid auto-rows-[9.5rem] grid-cols-2 gap-3 sm:auto-rows-[12rem] sm:gap-4 lg:auto-rows-[13rem] lg:grid-cols-4">
              {previewItems.map((item, index) => (
                <Link
                  key={item.id}
                  href="/galeri"
                  className={`group relative overflow-hidden rounded-2xl bg-sky-soft sm:rounded-3xl ${
                    index === 0 ? "col-span-2 row-span-2" : ""
                  }`}
                >
                  <SmartImage
                    src={index === 0 ? item.imageUrl : item.thumbUrl}
                    alt={item.altText}
                    sizes={index === 0 ? "(max-width: 1024px) 100vw, 50vw" : "(max-width: 1024px) 50vw, 25vw"}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                  <div
                    className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/70 via-ink/20 to-transparent p-3 pt-8 sm:p-4"
                    aria-hidden
                  />
                  <p className="absolute right-3 bottom-3 left-3 truncate text-[0.72rem] font-bold text-white sm:text-xs">
                    {item.caption || galleryCategories.find((c) => c.id === item.categoryId)?.name}
                  </p>
                </Link>
              ))}
            </div>
          </>
        ) : (
          <p className="mt-10 rounded-3xl border border-dashed border-line bg-white/70 p-10 text-center text-sm text-muted">
            Galeri sedang disiapkan.
          </p>
        )}
      </section>

      {/* --------------------------------- About --------------------------------- */}
      <section className="mx-auto max-w-6xl px-4 pt-16 sm:px-6 sm:pt-24">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-14">
          <div className="relative mx-auto w-full max-w-md lg:col-span-5">
            <div className="absolute -top-4 -left-3 -z-10 h-40 w-40 rounded-3xl bg-sun-soft" aria-hidden />
            <div className="absolute -right-3 -bottom-4 -z-10 h-48 w-48 rounded-full bg-sky-200/70" aria-hidden />
            <div className="overflow-hidden rounded-[2.2rem] border-[6px] border-white bg-sky-soft shadow-[var(--shadow-soft)]">
              <SmartImage
                src={aboutImage}
                alt="Makeup artist menyiapkan palet dan kuas makeup"
                sizes="(max-width: 1024px) 90vw, 420px"
                className="aspect-[4/5] w-full object-cover"
              />
            </div>
            <div className="absolute right-4 -bottom-5 flex items-center gap-2.5 rounded-2xl bg-white px-4 py-3 shadow-[var(--shadow-soft)]">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-sun text-ink">
                <HeartHandshake className="h-4.5 w-4.5" />
              </span>
              <span>
                <span className="block text-xs font-bold text-ink">Konsultasi dulu</span>
                <span className="block text-[0.68rem] text-muted">Baru tentukan jadwal</span>
              </span>
            </div>
          </div>

          <div className="lg:col-span-7">
            <SectionTitle
              eyebrow="Tentang Kami"
              title={
                <>
                  Bukan sekadar makeup, tapi cara kamu{" "}
                  <span className="text-sky-deep italic">merasa nyaman.</span>
                </>
              }
            />
            <p className="mt-5 text-[0.95rem] leading-relaxed text-muted sm:text-base">
              {settings?.aboutText ||
                "Aliyya MakeUp percaya bahwa riasan yang tepat membuat kamu merasa nyaman dan percaya diri. Setiap look dibicarakan dulu lewat WhatsApp, lalu dijadwalkan dengan rapi lewat sistem booking online."}
            </p>

            <div className="mt-7 grid gap-3 sm:grid-cols-3">
              {[
                { icon: HeartHandshake, title: "Dengar dulu", text: "Look dibicarakan sesuai acara dan kenyamananmu." },
                { icon: ShieldCheck, title: "Alat bersih", text: "Kuas dan produk dijaga higienis untuk tiap klien." },
                { icon: CalendarCheck, title: "Jadwal rapi", text: "Slot jelas, pengingat jalan, tanpa tumpang tindih." },
              ].map((item) => (
                <div key={item.title} className="rounded-2xl border border-line/80 bg-white p-4">
                  <item.icon className="h-5 w-5 text-sky-deep" />
                  <p className="mt-3 text-sm font-bold text-ink">{item.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{item.text}</p>
                </div>
              ))}
            </div>

            <div className="mt-7">
              <a href={waHref} target="_blank" rel="noopener noreferrer">
                <Button variant="dark">
                  <MessageCircle className="h-4 w-4" />
                  Tanya-tanya dulu via WhatsApp
                </Button>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------------------------- FAQ ---------------------------------- */}
      <section className="mx-auto max-w-6xl px-4 pt-16 sm:px-6 sm:pt-24">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <SectionTitle
              eyebrow="FAQ"
              title={
                <>
                  Masih ada yang <span className="text-sky-deep italic">mau ditanyakan?</span>
                </>
              }
              description="Beberapa pertanyaan yang paling sering muncul. Kalau belum terjawab, langsung chat kami saja."
            />
            <a href={waHref} target="_blank" rel="noopener noreferrer" className="mt-6 inline-block">
              <Button variant="outline">
                <MessageCircle className="h-4 w-4 text-emerald-600" />
                Tanya via WhatsApp
              </Button>
            </a>
          </div>
          <div className="space-y-3 lg:col-span-8">
            {FAQS.map((faq, index) => {
              const open = openFaq === index;
              return (
                <div
                  key={faq.q}
                  className={`overflow-hidden rounded-2xl border transition ${
                    open ? "border-sky/60 bg-white shadow-[var(--shadow-card)]" : "border-line/80 bg-white/70"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(open ? null : index)}
                    aria-expanded={open}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                  >
                    <span className="text-sm font-bold text-ink sm:text-[0.95rem]">{faq.q}</span>
                    <span
                      className={`grid h-7 w-7 shrink-0 place-items-center rounded-full transition ${
                        open ? "rotate-180 bg-ink text-white" : "bg-sky-soft text-ink"
                      }`}
                    >
                      <ChevronDown className="h-4 w-4" />
                    </span>
                  </button>
                  {open ? (
                    <p className="px-5 pb-5 text-sm leading-relaxed text-muted">{faq.a}</p>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* -------------------------------- Final CTA ------------------------------- */}
      <section className="mx-auto max-w-6xl px-4 pt-16 sm:px-6 sm:pt-24">
        <div className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-sky-soft via-white to-sun-soft px-5 py-12 text-center sm:px-10 sm:py-16">
          <div
            className="pointer-events-none absolute -top-16 -left-10 h-48 w-48 rounded-full border-[22px] border-white/70"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute -right-10 -bottom-16 h-56 w-56 rounded-full bg-sky-200/60 blur-2xl"
            aria-hidden
          />
          <div className="relative mx-auto max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-[0.7rem] font-bold text-ink-2 shadow-sm">
              <Sparkles className="h-3.5 w-3.5 text-sky-deep" />
              Slot terbatas per hari
            </span>
            <h2 className="mt-5 font-display text-3xl leading-[1.08] font-semibold tracking-tight text-ink sm:text-[2.7rem]">
              Siap tampil memukau di <span className="text-sky-deep italic">momen spesialmu?</span>
            </h2>
            <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-muted sm:text-base">
              Pilih layanan dan jam yang pas sekarang. Slot ditahan sementara selama {settings?.holdMinutes ?? 60}{" "}
              menit sampai kamu menyelesaikan pembayaran.
            </p>
            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href="/booking" className="w-full sm:w-auto">
                <Button size="lg" className="w-full sm:w-auto">
                  Booking Sekarang
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <a href={waHref} target="_blank" rel="noopener noreferrer" className="w-full sm:w-auto">
                <Button size="lg" variant="outline" className="w-full border-ink/10 bg-white/70 sm:w-auto">
                  <MessageCircle className="h-4 w-4 text-emerald-600" />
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
