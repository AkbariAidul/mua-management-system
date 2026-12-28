"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, Clock, MessageCircle } from "lucide-react";
import { PublicShell, usePublicData } from "@/components/public/PublicShell";
import { SmartImage } from "@/components/SmartImage";
import { Button, LoadingBlock, SectionTitle } from "@/components/ui";
import { formatIDR, waLink } from "@/lib/utils";

const MOMENTS = ["Wisuda", "Pernikahan", "Engagement", "Pesta & kondangan", "Photoshoot", "Harian per jam", "Custom"];

const STEPS = [
  {
    title: "Konsultasi via WhatsApp",
    text: "Ceritakan acara, outfit, dan look yang kamu suka. Termasuk layanan custom — semua dibicarakan dulu tanpa biaya.",
  },
  {
    title: "Pilih layanan & jadwal",
    text: "Buka halaman booking, pilih layanan, lalu lihat jam kosong yang tersedia secara real-time. Tanpa perlu daftar akun.",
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

  if (loading && !data) return <LoadingBlock label="Menyiapkan halaman…" />;
  if (error && !data) return null;

  const dpPercent = settings?.dpPercent ?? 30;
  const city = settings?.city || "Banjarmasin";
  const heroImage = settings?.heroImage || "/images/stock/hero-960.webp";
  const aboutImage = settings?.aboutImage || "/images/stock/about-960.webp";
  const primaryItem = previewItems[0];
  const secondaryItems = previewItems.slice(1);

  return (
    <>
      {/* ---------------------------------- Hero --------------------------------- */}
      <section className="mx-auto max-w-6xl px-4 pt-10 pb-12 sm:px-6 sm:pt-16 sm:pb-16 lg:pt-20">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-14">
          <div className="lg:col-span-6">
            <p className="eyebrow">Makeup artist di {city}</p>

            <h1 className="mt-4 font-display text-[2.75rem] leading-[1.04] font-medium tracking-[-0.02em] text-ink sm:text-[3.8rem] lg:text-[4.35rem]">
              Riasan yang membuatmu percaya diri di setiap momen.
            </h1>

            <p className="mt-6 max-w-xl text-[0.98rem] leading-relaxed text-muted sm:text-lg">
              Dari wisuda sampai hari pernikahan, {settings?.brandName || "Aliyya MakeUp"} bantu temukan look yang
              paling kamu. Konsultasi dulu via WhatsApp, lalu pilih jadwal dan bayar DP langsung dari web.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link href="/booking" className="sm:w-auto">
                <Button size="lg" className="w-full sm:w-auto">
                  Booking sekarang
                </Button>
              </Link>
              <a href={waHref} target="_blank" rel="noopener noreferrer" className="sm:w-auto">
                <Button variant="outline" size="lg" className="w-full sm:w-auto">
                  <MessageCircle className="h-4 w-4" />
                  Konsultasi via WhatsApp
                </Button>
              </a>
            </div>

            <dl className="mt-10 grid grid-cols-3 gap-3 border-t border-line pt-5 text-sm">
              {[
                ["Tanpa daftar akun", "Cukup nama & WhatsApp"],
                ["DP atau lunas", "QRIS atau transfer bank"],
                ["Jadwal real-time", "Slot langsung terlihat"],
              ].map(([title, text]) => (
                <div key={title}>
                  <dt className="font-medium text-ink">{title}</dt>
                  <dd className="mt-1 text-xs leading-relaxed text-muted">{text}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="lg:col-span-6">
            <figure className="mx-auto max-w-md lg:ml-auto">
              <div className="overflow-hidden rounded-xl border border-line bg-white">
                <SmartImage
                  src={heroImage}
                  alt="Makeup artist tersenyum sambil memegang kuas makeup"
                  priority
                  sizes="(max-width: 1024px) 90vw, 440px"
                  className="aspect-[4/5] w-full object-cover object-top"
                />
              </div>
              <figcaption className="mt-3 flex items-start justify-between gap-4 text-xs text-muted">
                <span>Look disesuaikan dengan acara dan kepribadianmu.</span>
                <span className="shrink-0 text-right">DP {dpPercent}% · per jam atau sesi</span>
              </figcaption>
            </figure>
          </div>
        </div>

        <ul className="mt-12 flex flex-wrap gap-x-7 gap-y-2 border-y border-line py-4 text-sm text-muted sm:mt-16">
          {MOMENTS.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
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
            className="border-b border-ink pb-1 text-sm font-medium text-ink transition-colors hover:border-berry hover:text-berry"
          >
            Lihat semua layanan
          </Link>
        </div>

        {services.length === 0 ? (
          <p className="mt-10 rounded-xl border border-dashed border-line-strong bg-white p-10 text-center text-sm text-muted">
            Daftar layanan sedang disiapkan. Silakan hubungi kami via WhatsApp.
          </p>
        ) : (
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {services.slice(0, 3).map((service) => (
              <article
                key={service.id}
                className="flex flex-col overflow-hidden rounded-xl border border-line bg-white transition-colors hover:border-line-strong"
              >
                <div className="aspect-[4/3] overflow-hidden bg-paper">
                  <SmartImage
                    src={service.coverUrl}
                    alt={service.name}
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <p className="text-xs font-medium text-berry">{service.category}</p>
                  <h3 className="mt-2 font-display text-[1.35rem] leading-snug font-medium text-ink">{service.name}</h3>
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
                      <span className="mt-0.5 block font-display text-[1.4rem] font-medium text-ink">
                        {formatIDR(service.price)}
                        <span className="ml-1 font-sans text-xs font-normal text-muted">
                          / {service.mode === "hourly" ? "jam" : "sesi"}
                        </span>
                      </span>
                    </div>
                    <Link href={`/booking?layanan=${service.slug}`}>
                      <Button size="sm" variant="outline">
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
      <section className="mt-16 border-y border-line bg-white sm:mt-24">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <SectionTitle eyebrow="Cara booking" title="Empat langkah, tanpa ribet." />
            <p className="max-w-sm text-sm leading-relaxed text-muted">
              Semua bisa dilakukan dari HP. Link status booking aman dan bisa dibuka kapan saja.
            </p>
          </div>

          <ol className="mt-10 grid gap-7 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => (
              <li key={step.title} className="border-t border-line pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5">
                <p className="text-xs font-medium text-berry">Langkah {index + 1}</p>
                <h3 className="mt-2 text-[0.98rem] font-medium text-ink">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{step.text}</p>
              </li>
            ))}
          </ol>

          <p className="mt-9 border-t border-line pt-5 text-sm leading-relaxed text-muted">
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
            title="Sekilas hasil riasan kami."
            description="Dokumentasi dikelompokkan per kategori. Foto stok dipakai sebagai ilustrasi sementara dan akan diganti dengan dokumentasi asli."
          />
          <Link
            href="/galeri"
            className="border-b border-ink pb-1 text-sm font-medium text-ink transition-colors hover:border-berry hover:text-berry"
          >
            Buka galeri lengkap
          </Link>
        </div>

        {galleryCategories.length > 0 ? (
          <>
            <div className="no-scrollbar mt-8 flex gap-6 overflow-x-auto border-b border-line pb-0">
              {galleryCategories.map((cat) => {
                const active = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`shrink-0 border-b-2 pb-2.5 text-sm transition-colors ${
                      active
                        ? "border-berry font-medium text-ink"
                        : "border-transparent text-muted hover:text-ink"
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
                    <div className="overflow-hidden rounded-xl border border-line bg-white">
                      <SmartImage
                        src={primaryItem.imageUrl}
                        alt={primaryItem.altText}
                        sizes="(max-width: 1024px) 100vw, 50vw"
                        className="aspect-[4/5] w-full object-cover"
                      />
                    </div>
                    <p className="mt-2.5 text-sm text-ink">
                      {primaryItem.caption || galleryCategories.find((c) => c.id === primaryItem.categoryId)?.name}
                    </p>
                  </Link>
                ) : null}
                <div className="grid content-start gap-5 sm:grid-cols-2">
                  {secondaryItems.map((item) => (
                    <Link key={item.id} href="/galeri" className="group block">
                      <div className="overflow-hidden rounded-xl border border-line bg-white">
                        <SmartImage
                          src={item.thumbUrl}
                          alt={item.altText}
                          sizes="(max-width: 1024px) 50vw, 25vw"
                          className="aspect-[4/5] w-full object-cover"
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
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <SmartImage
                src={aboutImage}
                alt="Makeup artist menyiapkan palet dan kuas makeup"
                sizes="(max-width: 1024px) 90vw, 420px"
                className="aspect-[4/5] w-full object-cover"
              />
            </div>
            <figcaption className="mt-3 text-xs text-muted">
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
                "Aliyya MakeUp percaya bahwa riasan yang tepat membuat kamu merasa nyaman dan percaya diri. Setiap look dibicarakan dulu lewat WhatsApp, lalu dijadwalkan dengan rapi lewat sistem booking online."}
            </p>

            <dl className="mt-7 divide-y divide-line border-y border-line">
              {PRINCIPLES.map((item) => (
                <div key={item.title} className="grid gap-1 py-3.5 sm:grid-cols-[10rem_1fr] sm:gap-4">
                  <dt className="text-sm font-medium text-ink">{item.title}</dt>
                  <dd className="text-sm leading-relaxed text-muted">{item.text}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-7">
              <a href={waHref} target="_blank" rel="noopener noreferrer">
                <Button variant="outline">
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
              title="Masih ada yang mau ditanyakan?"
              description="Beberapa pertanyaan yang paling sering muncul. Kalau belum terjawab, langsung chat kami saja."
            />
            <a href={waHref} target="_blank" rel="noopener noreferrer" className="mt-6 inline-block">
              <Button variant="outline">
                <MessageCircle className="h-4 w-4" />
                Tanya via WhatsApp
              </Button>
            </a>
          </div>
          <div className="border-t border-line lg:col-span-8">
            {FAQS.map((faq, index) => {
              const open = openFaq === index;
              return (
                <div key={faq.q} className="border-b border-line">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(open ? null : index)}
                    aria-expanded={open}
                    className="flex w-full items-center justify-between gap-4 py-5 text-left"
                  >
                    <span className="text-sm font-medium text-ink sm:text-[0.95rem]">{faq.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`}
                      aria-hidden
                    />
                  </button>
                  {open ? <p className="max-w-2xl pb-5 text-sm leading-relaxed text-muted">{faq.a}</p> : null}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* -------------------------------- Final CTA ------------------------------- */}
      <section className="mx-auto max-w-6xl px-4 pt-16 sm:px-6 sm:pt-24">
        <div className="rounded-xl border border-line bg-white px-6 py-14 text-center sm:px-10 sm:py-16">
          <p className="eyebrow">Slot terbatas per hari</p>
          <h2 className="mx-auto mt-3 max-w-2xl font-display text-3xl leading-[1.12] font-medium tracking-tight text-ink sm:text-[2.7rem]">
            Siap tampil memukau di momen spesialmu?
          </h2>
          <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-muted sm:text-base">
            Pilih layanan dan jam yang pas sekarang. Slot ditahan sementara selama {settings?.holdMinutes ?? 60} menit
            sampai kamu menyelesaikan pembayaran.
          </p>
          <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href="/booking" className="w-full sm:w-auto">
              <Button size="lg" className="w-full sm:w-auto">
                Booking sekarang
              </Button>
            </Link>
            <a href={waHref} target="_blank" rel="noopener noreferrer" className="w-full sm:w-auto">
              <Button size="lg" variant="outline" className="w-full sm:w-auto">
                <MessageCircle className="h-4 w-4" />
                Konsultasi dulu
              </Button>
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
