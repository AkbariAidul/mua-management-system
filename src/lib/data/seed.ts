import { addDays, addMinutes, isOverlap, localDateTimeToIso, previousPeriod, toDateKey } from "@/lib/time";
import {
  calculateDue,
  calculateTotal,
  defaultWeekdayHours,
  generateStartTimes,
  serviceDurationMinutes,
  SLOT_STEP_MINUTES,
} from "@/lib/booking";
import type {
  Account,
  AdminData,
  AdminSettings,
  Booking,
  ClosedPeriod,
  CustomerNote,
  Expense,
  GalleryCategory,
  GalleryItem,
  GoogleBusyEvent,
  Journal,
  JournalLine,
  JournalSource,
  Payment,
  PaymentMethod,
  Review,
  Service,
  TimeBlock,
} from "@/lib/types";

const svcId = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const accId = (n: number) => `20000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const catId = (n: number) => `30000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const itemId = (n: number) => `40000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const bookingId = (n: number) => `50000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const paymentId = (n: number) => `60000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const journalId = (n: number) => `70000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const lineId = (n: number) => `80000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const expenseId = (n: number) => `90000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const blockId = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const reviewId = (n: number) => `b0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const STOCK = {
  hero: "/images/stock/hero-960.webp",
  about: "/images/stock/about-960.webp",
};

export const DEMO_ACCOUNT_IDS = {
  cash: accId(1),
  bank: accId(2),
  qris: accId(3),
  receivable: accId(4),
  supplies: accId(5),
  equipment: accId(6),
  accumDep: accId(7),
  customerDeposit: accId(8),
  payable: accId(9),
  equity: accId(10),
  drawings: accId(11),
  retained: accId(12),
  serviceRevenue: accId(13),
  otherRevenue: accId(14),
  suppliesExpense: accId(15),
  transportExpense: accId(16),
  assistantExpense: accId(17),
  adsExpense: accId(18),
  opsExpense: accId(19),
  depreciationExpense: accId(20),
};

export const DEMO_BANK_ACCOUNT_ID = "90000000-0000-4000-8000-000000000101";

export const SEED_ACCOUNTS: Account[] = [
  { id: accId(1), code: "1000", name: "Kas", type: "asset", normalBalance: "debit", isCash: true, systemKey: "cash", isActive: true },
  { id: accId(2), code: "1010", name: "Bank", type: "asset", normalBalance: "debit", isCash: true, systemKey: "bank", isActive: true },
  { id: accId(3), code: "1020", name: "QRIS", type: "asset", normalBalance: "debit", isCash: true, systemKey: "qris", isActive: true },
  { id: accId(4), code: "1100", name: "Piutang Usaha", type: "asset", normalBalance: "debit", isCash: false, systemKey: "accounts_receivable", isActive: true },
  { id: accId(5), code: "1200", name: "Perlengkapan Makeup", type: "asset", normalBalance: "debit", isCash: false, systemKey: null, isActive: true },
  { id: accId(6), code: "1300", name: "Peralatan", type: "asset", normalBalance: "debit", isCash: false, systemKey: null, isActive: true },
  { id: accId(7), code: "1310", name: "Akumulasi Penyusutan Peralatan", type: "asset", normalBalance: "credit", isCash: false, systemKey: null, isActive: true },
  { id: accId(8), code: "2000", name: "Uang Muka Pelanggan", type: "liability", normalBalance: "credit", isCash: false, systemKey: "customer_deposit", isActive: true },
  { id: accId(9), code: "2100", name: "Utang Usaha", type: "liability", normalBalance: "credit", isCash: false, systemKey: null, isActive: true },
  { id: accId(10), code: "3000", name: "Modal Pemilik", type: "equity", normalBalance: "credit", isCash: false, systemKey: "owner_equity", isActive: true },
  { id: accId(11), code: "3100", name: "Prive Pemilik", type: "equity", normalBalance: "debit", isCash: false, systemKey: "owner_drawings", isActive: true },
  { id: accId(12), code: "3200", name: "Laba Ditahan", type: "equity", normalBalance: "credit", isCash: false, systemKey: "retained_earnings", isActive: true },
  { id: accId(13), code: "4000", name: "Pendapatan Jasa Makeup", type: "revenue", normalBalance: "credit", isCash: false, systemKey: "service_revenue", isActive: true },
  { id: accId(14), code: "4100", name: "Pendapatan Lainnya", type: "revenue", normalBalance: "credit", isCash: false, systemKey: null, isActive: true },
  { id: accId(15), code: "5000", name: "Beban Perlengkapan Makeup", type: "expense", normalBalance: "debit", isCash: false, systemKey: null, isActive: true },
  { id: accId(16), code: "5100", name: "Beban Transportasi", type: "expense", normalBalance: "debit", isCash: false, systemKey: null, isActive: true },
  { id: accId(17), code: "5200", name: "Beban Asisten", type: "expense", normalBalance: "debit", isCash: false, systemKey: null, isActive: true },
  { id: accId(18), code: "5300", name: "Beban Iklan & Promosi", type: "expense", normalBalance: "debit", isCash: false, systemKey: null, isActive: true },
  { id: accId(19), code: "5400", name: "Beban Operasional", type: "expense", normalBalance: "debit", isCash: false, systemKey: null, isActive: true },
  { id: accId(20), code: "5500", name: "Beban Penyusutan", type: "expense", normalBalance: "debit", isCash: false, systemKey: null, isActive: true },
];

export const SEED_SERVICES: Service[] = [
  {
    id: svcId(1),
    name: "Makeup Wisuda",
    slug: "makeup-wisuda",
    category: "Wisuda",
    description:
      "Tampil anggun di hari kelulusan dengan riasan yang difoto cantik dan tetap segar seharian.",
    features: ["Konsultasi look via WhatsApp", "Riasan tahan lama", "Bulu mata sesuai request", "Sesi foto sebelum acara"],
    mode: "session",
    price: 350000,
    minHours: 1,
    durationMinutes: 120,
    bufferMinutes: 30,
    coverUrl: "/images/stock/wisuda-1-960.webp",
    isPublic: true,
    quoteToken: null,
    isActive: true,
    sortOrder: 1,
  },
  {
    id: svcId(2),
    name: "Makeup Pernikahan",
    slug: "makeup-pernikahan",
    category: "Pernikahan",
    description:
      "Paket riasan pengantin untuk akad dan resepsi. Detail look dibicarakan langsung via WhatsApp.",
    features: ["Konsultasi look & trial via WhatsApp", "Riasan pengantin tahan lama", "Touch up selama sesi", "Termasuk jasa asisten (sesuai paket)"],
    mode: "session",
    price: 1500000,
    minHours: 1,
    durationMinutes: 240,
    bufferMinutes: 60,
    coverUrl: "/images/stock/pernikahan-1-960.webp",
    isPublic: true,
    quoteToken: null,
    isActive: true,
    sortOrder: 2,
  },
  {
    id: svcId(3),
    name: "Makeup Engagement",
    slug: "makeup-engagement",
    category: "Engagement",
    description:
      "Riasan lembut untuk momen lamaran dan pertunangan yang ingin dikenang.",
    features: ["Look soft glam atau natural", "Konsultasi outfit & aksesori", "Riasan tahan lama", "Sesi foto singkat"],
    mode: "session",
    price: 650000,
    minHours: 1,
    durationMinutes: 120,
    bufferMinutes: 30,
    coverUrl: "/images/stock/engagement-1-960.webp",
    isPublic: true,
    quoteToken: null,
    isActive: true,
    sortOrder: 3,
  },
  {
    id: svcId(4),
    name: "Makeup Pesta & Kondangan",
    slug: "makeup-pesta",
    category: "Pesta",
    description:
      "Riasan glam untuk undangan, pesta, atau acara keluarga. Bisa request look tertentu.",
    features: ["Look glam atau natural", "Riasan mata detail", "Bulu mata sesuai request", "Konsultasi via WhatsApp"],
    mode: "session",
    price: 400000,
    minHours: 1,
    durationMinutes: 90,
    bufferMinutes: 30,
    coverUrl: "/images/stock/pesta-1-960.webp",
    isPublic: true,
    quoteToken: null,
    isActive: true,
    sortOrder: 4,
  },
  {
    id: svcId(5),
    name: "Makeup Photoshoot",
    slug: "makeup-photoshoot",
    category: "Photoshoot",
    description:
      "Riasan untuk sesi foto, prewedding, atau konten yang membutuhkan tampilan lebih tegas di kamera.",
    features: ["Riasan siap kamera", "Konsultasi konsep foto", "Look sesuai referensi", "Bisa tambah jam sesuai kebutuhan"],
    mode: "session",
    price: 750000,
    minHours: 1,
    durationMinutes: 120,
    bufferMinutes: 30,
    coverUrl: "/images/stock/photoshoot-1-960.webp",
    isPublic: true,
    quoteToken: null,
    isActive: true,
    sortOrder: 5,
  },
  {
    id: svcId(6),
    name: "Makeup Harian per Jam",
    slug: "makeup-harian-per-jam",
    category: "Harian",
    description:
      "Butuh riasan natural untuk acara kantor, family gathering, atau keperluan cepat? Booking per jam sesuai kebutuhan.",
    features: ["Harga per jam", "Minimal 1 jam", "Look natural dan segar", "Bisa tambah jam hingga 8 jam"],
    mode: "hourly",
    price: 150000,
    minHours: 1,
    durationMinutes: 60,
    bufferMinutes: 30,
    coverUrl: "/images/stock/engagement-2-960.webp",
    isPublic: true,
    quoteToken: null,
    isActive: true,
    sortOrder: 6,
  },
  {
    id: svcId(7),
    name: "Paket Custom (Contoh Penawaran)",
    slug: "paket-custom-demo",
    category: "Custom",
    description:
      "Contoh layanan custom hasil negosiasi WhatsApp. Layanan ini tidak tampil di katalog publik dan hanya bisa dibuka lewat link penawaran.",
    features: ["Harga sesuai kesepakatan WA", "Tidak tampil di katalog publik", "Link penawaran khusus klien"],
    mode: "session",
    price: 500000,
    minHours: 1,
    durationMinutes: 120,
    bufferMinutes: 30,
    coverUrl: "/images/stock/pernikahan-3-960.webp",
    isPublic: false,
    quoteToken: "demo-custom",
    isActive: true,
    sortOrder: 7,
  },
];

const GALLERY_CATEGORIES: Array<Omit<GalleryCategory, "id">> = [
  { name: "Wisuda", slug: "wisuda", description: "Riasan wisuda natural hingga bold untuk hari kelulusan.", sortOrder: 1 },
  { name: "Pernikahan", slug: "pernikahan", description: "Riasan pengantin akad dan resepsi dengan detail lembut.", sortOrder: 2 },
  { name: "Engagement", slug: "engagement", description: "Look manis untuk lamaran dan pertunangan.", sortOrder: 3 },
  { name: "Pesta & Kondangan", slug: "pesta", description: "Riasan glam untuk pesta, undangan, dan acara keluarga.", sortOrder: 4 },
  { name: "Photoshoot", slug: "photoshoot", description: "Riasan siap kamera untuk sesi foto dan prewedding.", sortOrder: 5 },
  { name: "Di Balik Layar", slug: "di-balik-layar", description: "Proses, alat, dan persiapan sebelum klien duduk di kursi makeup.", sortOrder: 6 },
];

const GALLERY_IMAGES: Array<{ cat: string; slug: string; caption: string; alt: string }> = [
  { cat: "wisuda", slug: "wisuda-1", caption: "Wisuda · soft glam", alt: "Wisudawan dengan riasan soft glam" },
  { cat: "wisuda", slug: "wisuda-2", caption: "Wisuda · natural fresh", alt: "Wisudawan dengan riasan natural" },
  { cat: "wisuda", slug: "wisuda-3", caption: "Wisuda · bold & percaya diri", alt: "Wisudawan dengan riasan bold" },
  { cat: "pernikahan", slug: "pernikahan-1", caption: "Pengantin · klasik elegan", alt: "Pengantin wanita dengan riasan klasik" },
  { cat: "pernikahan", slug: "pernikahan-2", caption: "Pengantin · glam", alt: "Pengantin wanita dengan riasan glam" },
  { cat: "pernikahan", slug: "pernikahan-3", caption: "Pengantin · soft look", alt: "Pengantin wanita tersenyum" },
  { cat: "pernikahan", slug: "pernikahan-4", caption: "Persiapan pengantin", alt: "Proses merias pengantin" },
  { cat: "pernikahan", slug: "pernikahan-5", caption: "Di balik layar akad", alt: "Makeup artist merias pengantin" },
  { cat: "engagement", slug: "engagement-1", caption: "Engagement · natural", alt: "Wanita dengan cincin pertunangan" },
  { cat: "engagement", slug: "engagement-2", caption: "Engagement · soft pink", alt: "Riasan pink lembut" },
  { cat: "engagement", slug: "engagement-3", caption: "Detail riasan & cincin", alt: "Detail riasan dan cincin" },
  { cat: "pesta", slug: "pesta-1", caption: "Pesta · bold look", alt: "Riasan bold untuk pesta" },
  { cat: "pesta", slug: "pesta-2", caption: "Pesta · glam merah", alt: "Riasan glam bernuansa merah" },
  { cat: "pesta", slug: "pesta-3", caption: "Pesta · sweet glam", alt: "Riasan sweet glam" },
  { cat: "pesta", slug: "pesta-4", caption: "Pesta · colorful", alt: "Riasan colorful untuk pesta" },
  { cat: "photoshoot", slug: "photoshoot-1", caption: "Photoshoot · editorial", alt: "Riasan editorial untuk photoshoot" },
  { cat: "photoshoot", slug: "photoshoot-2", caption: "Persiapan photoshoot", alt: "Proses riasan photoshoot" },
  { cat: "photoshoot", slug: "photoshoot-3", caption: "Detail eye makeup", alt: "Close up riasan mata" },
  { cat: "photoshoot", slug: "photoshoot-4", caption: "Sesi studio", alt: "Sesi makeup di studio" },
  { cat: "di-balik-layar", slug: "about", caption: "Menyiapkan palet & kuas", alt: "Makeup artist menyiapkan alat" },
  { cat: "di-balik-layar", slug: "produk-1", caption: "Kuas makeup profesional", alt: "Deretan kuas makeup" },
  { cat: "di-balik-layar", slug: "produk-2", caption: "Palet warna favorit", alt: "Palet eyeshadow dan bedak" },
  { cat: "di-balik-layar", slug: "produk-3", caption: "Persiapan sebelum klien datang", alt: "Kuas makeup dan bedak" },
  { cat: "di-balik-layar", slug: "produk-4", caption: "Alat tempur hari ini", alt: "Flat lay kuas makeup" },
];

function buildGallery(): { categories: GalleryCategory[]; items: GalleryItem[] } {
  const categories = GALLERY_CATEGORIES.map((c, i) => ({ ...c, id: catId(i + 1) }));
  const categoryBySlug = new Map(categories.map((c) => [c.slug, c]));
  const items = GALLERY_IMAGES.map((img, i) => ({
    id: itemId(i + 1),
    categoryId: categoryBySlug.get(img.cat)!.id,
    imageUrl: `/images/stock/${img.slug}-960.webp`,
    thumbUrl: `/images/stock/${img.slug}-480.webp`,
    altText: img.alt,
    caption: img.caption,
    sortOrder: i + 1,
    isPublished: true,
  }));
  return { categories, items };
}

export function createDemoSettings(): AdminSettings {
  return {
    brandName: "RiasFlow",
    tagline: "Riasan yang bikin kamu percaya diri di setiap momen, dari wisuda, pernikahan, engagement, pesta, hingga photoshoot.",
    whatsapp: "6281234567890",
    email: "hello@riasflow.id",
    address: "Banjarmasin, Kalimantan Selatan",
    mapsUrl: "",
    city: "Banjarmasin",
    instagram: "@riasflow",
    tiktok: "",
    heroImage: STOCK.hero,
    aboutImage: STOCK.about,
    aboutText:
      "RiasFlow percaya bahwa riasan yang tepat bukan sekadar tampil cantik, tetapi membuat kamu merasa nyaman dan percaya diri. Setiap look dibicarakan dulu lewat WhatsApp, lalu dijadwalkan dengan rapi lewat sistem booking online.",
    qrisImageUrl: "/images/demo/qris-sample.webp",
    dpEnabled: true,
    dpPercent: 30,
    holdMinutes: 60,
    bankAccounts: [
      {
        id: DEMO_BANK_ACCOUNT_ID,
        bankName: "BCA",
        accountNumber: "1234567890",
        accountHolder: "RiasFlow",
        accountingAccountId: DEMO_ACCOUNT_IDS.bank,
        isActive: true,
        sortOrder: 1,
      },
    ],
    reminderMinutes: [1440, 120],
    googleCalendarId: "calendar-demo@riasflow.local",
  };
}

export function createDemoGoogleBusy(now: Date = new Date()): GoogleBusyEvent[] {
  const today = toDateKey(now);
  return [
    {
      startAt: localDateTimeToIso(addDays(today, 1), "15:00"),
      endAt: localDateTimeToIso(addDays(today, 1), "16:30"),
      title: "Acara keluarga (contoh Google Calendar)",
    },
    {
      startAt: localDateTimeToIso(addDays(today, 3), "09:00"),
      endAt: localDateTimeToIso(addDays(today, 3), "10:00"),
      title: "Konsultasi vendor (contoh Google Calendar)",
    },
    {
      startAt: localDateTimeToIso(addDays(today, 7), "10:00"),
      endAt: localDateTimeToIso(addDays(today, 7), "11:30"),
      title: "Rapat komunitas makeup (contoh Google Calendar)",
    },
    {
      startAt: localDateTimeToIso(addDays(today, 9), "14:00"),
      endAt: localDateTimeToIso(addDays(today, 9), "15:00"),
      title: "Kontrol perlengkapan (contoh Google Calendar)",
    },
    {
      startAt: localDateTimeToIso(addDays(today, 11), "09:00"),
      endAt: localDateTimeToIso(addDays(today, 11), "10:00"),
      title: "Kelas singkat fotografi (contoh Google Calendar)",
    },
    {
      startAt: localDateTimeToIso(addDays(today, 13), "15:30"),
      endAt: localDateTimeToIso(addDays(today, 13), "16:30"),
      title: "Acara keluarga (contoh Google Calendar)",
    },
  ];
}

export function createSeedState(now: Date = new Date()): AdminData {
  const today = toDateKey(now);
  const nowIso = now.toISOString();
  const openStart = `${previousPeriod(today.slice(0, 7))}-01`;
  const gallery = buildGallery();
  const settings = createDemoSettings();
  const weeklyHours = defaultWeekdayHours();

  const journals: Journal[] = [];
  const journalLines: JournalLine[] = [];
  let lineCounter = 0;
  let journalCounter = 0;

  const addJournal = (params: {
    date: string;
    memo: string;
    source: JournalSource;
    sourceId?: string | null;
    reversalOf?: string | null;
    lines: Array<{ accountId: string; debit: number; credit: number; memo?: string }>;
  }): Journal => {
    journalCounter += 1;
    const id = journalId(journalCounter);
    const number = `JU-${params.date.slice(0, 7).replace("-", "")}-${String(journalCounter).padStart(4, "0")}`;
    const journal: Journal = {
      id,
      number,
      date: params.date,
      memo: params.memo,
      source: params.source,
      sourceId: params.sourceId ?? null,
      reversalOf: params.reversalOf ?? null,
      createdAt: new Date(`${params.date}T10:00:00+08:00`).toISOString(),
      createdBy: "Seed Demo",
    };
    journals.push(journal);
    for (const l of params.lines) {
      lineCounter += 1;
      journalLines.push({
        id: lineId(lineCounter),
        journalId: id,
        accountId: l.accountId,
        debit: l.debit,
        credit: l.credit,
        memo: l.memo ?? params.memo,
      });
    }
    return journal;
  };

  const addExpense = (params: {
    id: string;
    date: string;
    description: string;
    amount: number;
    expenseAccountId: string;
    paymentAccountId: string;
    journal: Journal;
  }): Expense => ({
    id: params.id,
    date: params.date,
    description: params.description,
    amount: params.amount,
    expenseAccountId: params.expenseAccountId,
    paymentAccountId: params.paymentAccountId,
    receiptUrl: null,
    journalId: params.journal.id,
    status: "posted",
    createdAt: new Date(`${params.date}T11:00:00+08:00`).toISOString(),
  });

  // 1) Opening capital (15 days ago)
  const dOpening = addDays(today, -15);
  addJournal({
    date: dOpening,
    memo: "Setoran modal awal pemilik",
    source: "opening",
    lines: [
      { accountId: DEMO_ACCOUNT_IDS.bank, debit: 5000000, credit: 0 },
      { accountId: DEMO_ACCOUNT_IDS.equity, debit: 0, credit: 5000000 },
    ],
  });

  // Booking 2: Pernikahan, completed 3 days ago, DP paid 12 days ago via bank, sisa belum dibayar.
  const b2Date = addDays(today, -3);
  const b2Start = localDateTimeToIso(b2Date, "08:00");
  const b2Service = SEED_SERVICES[1];
  const b2Total = b2Service.price;
  const b2Due = calculateDue(b2Total, "dp", true, 30);

  addJournal({
    date: addDays(today, -12),
    memo: "DP Makeup Pernikahan · Rahma Aulia",
    source: "payment",
    lines: [
      { accountId: DEMO_ACCOUNT_IDS.bank, debit: b2Due.due, credit: 0 },
      { accountId: DEMO_ACCOUNT_IDS.customerDeposit, debit: 0, credit: b2Due.due },
    ],
  });

  // 2) Expense ads 10 days ago
  const dExpense = addDays(today, -10);
  const expJournal = addJournal({
    date: dExpense,
    memo: "Beban iklan Instagram Ads",
    source: "expense",
    sourceId: expenseId(1),
    lines: [
      { accountId: DEMO_ACCOUNT_IDS.adsExpense, debit: 200000, credit: 0 },
      { accountId: DEMO_ACCOUNT_IDS.bank, debit: 0, credit: 200000 },
    ],
  });
  const expenses: Expense[] = [
    addExpense({
      id: expenseId(1),
      date: dExpense,
      description: "Iklan Instagram Ads",
      amount: 200000,
      expenseAccountId: DEMO_ACCOUNT_IDS.adsExpense,
      paymentAccountId: DEMO_ACCOUNT_IDS.bank,
      journal: expJournal,
    }),
  ];

  const addPostedExpense = (params: {
    id: string;
    date: string;
    description: string;
    amount: number;
    expenseAccountId: string;
    paymentAccountId: string;
  }) => {
    const journal = addJournal({
      date: params.date,
      memo: `Beban: ${params.description}`,
      source: "expense",
      sourceId: params.id,
      lines: [
        { accountId: params.expenseAccountId, debit: params.amount, credit: 0 },
        { accountId: params.paymentAccountId, debit: 0, credit: params.amount },
      ],
    });
    expenses.push(addExpense({ ...params, journal }));
  };

  addPostedExpense({
    id: expenseId(2),
    date: addDays(today, -7),
    description: "Transportasi ke lokasi klien",
    amount: 75000,
    expenseAccountId: DEMO_ACCOUNT_IDS.transportExpense,
    paymentAccountId: DEMO_ACCOUNT_IDS.bank,
  });
  addPostedExpense({
    id: expenseId(3),
    date: addDays(today, -4),
    description: "Beli perlengkapan makeup habis pakai",
    amount: 150000,
    expenseAccountId: DEMO_ACCOUNT_IDS.suppliesExpense,
    paymentAccountId: DEMO_ACCOUNT_IDS.bank,
  });
  addPostedExpense({
    id: expenseId(4),
    date: addDays(today, -2),
    description: "Fee asisten untuk acara wisuda",
    amount: 100000,
    expenseAccountId: DEMO_ACCOUNT_IDS.assistantExpense,
    paymentAccountId: DEMO_ACCOUNT_IDS.bank,
  });

  // 5) Beban dibatalkan: contoh jurnal balik, efek bersih ke laporan nol.
  const voidedJournal = addJournal({
    date: addDays(today, -6),
    memo: "Beban: Pembelian palet makeup (dibatalkan)",
    source: "expense",
    sourceId: expenseId(5),
    lines: [
      { accountId: DEMO_ACCOUNT_IDS.suppliesExpense, debit: 80000, credit: 0 },
      { accountId: DEMO_ACCOUNT_IDS.bank, debit: 0, credit: 80000 },
    ],
  });
  addJournal({
    date: addDays(today, -5),
    memo: "Pembatalan beban: Pembelian palet makeup (dibatalkan)",
    source: "reversal",
    sourceId: expenseId(5),
    reversalOf: voidedJournal.id,
    lines: [
      { accountId: DEMO_ACCOUNT_IDS.bank, debit: 80000, credit: 0 },
      { accountId: DEMO_ACCOUNT_IDS.suppliesExpense, debit: 0, credit: 80000 },
    ],
  });
  expenses.push({
    ...addExpense({
      id: expenseId(5),
      date: addDays(today, -6),
      description: "Pembelian palet makeup (dibatalkan)",
      amount: 80000,
      expenseAccountId: DEMO_ACCOUNT_IDS.suppliesExpense,
      paymentAccountId: DEMO_ACCOUNT_IDS.bank,
      journal: voidedJournal,
    }),
    status: "void",
  });

  // Bulk operational expenses across the open period.
  const expenseTemplates: Array<{ accountId: string; text: string; amount: number }> = [
    { accountId: DEMO_ACCOUNT_IDS.suppliesExpense, text: "Beli kapas, spons, dan brush cleanser", amount: 85000 },
    { accountId: DEMO_ACCOUNT_IDS.suppliesExpense, text: "Beli makeup habis pakai", amount: 145000 },
    { accountId: DEMO_ACCOUNT_IDS.transportExpense, text: "Transportasi ke lokasi klien", amount: 60000 },
    { accountId: DEMO_ACCOUNT_IDS.transportExpense, text: "Parkir dan bahan bakar acara", amount: 45000 },
    { accountId: DEMO_ACCOUNT_IDS.assistantExpense, text: "Fee asisten acara wisuda", amount: 100000 },
    { accountId: DEMO_ACCOUNT_IDS.assistantExpense, text: "Fee asisten acara pernikahan", amount: 150000 },
    { accountId: DEMO_ACCOUNT_IDS.adsExpense, text: "Iklan Instagram dan TikTok", amount: 125000 },
    { accountId: DEMO_ACCOUNT_IDS.adsExpense, text: "Cetak kartu promo studio", amount: 75000 },
    { accountId: DEMO_ACCOUNT_IDS.opsExpense, text: "Listrik dan internet studio", amount: 220000 },
    { accountId: DEMO_ACCOUNT_IDS.opsExpense, text: "Langganan musik dan penyimpanan foto", amount: 55000 },
    { accountId: DEMO_ACCOUNT_IDS.opsExpense, text: "Servis ringan lampu makeup", amount: 95000 },
    { accountId: DEMO_ACCOUNT_IDS.suppliesExpense, text: "Beli palet dan setting spray", amount: 320000 },
  ];
  const expensePaymentAccounts = [
    DEMO_ACCOUNT_IDS.bank,
    DEMO_ACCOUNT_IDS.bank,
    DEMO_ACCOUNT_IDS.qris,
    DEMO_ACCOUNT_IDS.bank,
    DEMO_ACCOUNT_IDS.cash,
  ];
  let bulkExpenseNumber = 5;
  let expenseOrdinal = 0;
  for (let offset = -44; offset <= -1; offset += 2) {
    const dateKey = addDays(today, offset);
    if (dateKey < openStart) continue;
    const template = expenseTemplates[expenseOrdinal % expenseTemplates.length];
    bulkExpenseNumber += 1;
    addPostedExpense({
      id: expenseId(bulkExpenseNumber),
      date: dateKey,
      description: template.text,
      amount: template.amount + (expenseOrdinal % 3) * 5000,
      expenseAccountId: template.accountId,
      paymentAccountId: expensePaymentAccounts[expenseOrdinal % expensePaymentAccounts.length],
    });
    expenseOrdinal += 1;
  }

  // Another voided expense to illustrate reversal in the demo ledger.
  const bulkVoidNumber = bulkExpenseNumber + 1;
  const bulkVoidDate = addDays(today, -12) < openStart ? openStart : addDays(today, -12);
  const bulkReversalDate = addDays(today, -6) < bulkVoidDate ? bulkVoidDate : addDays(today, -6);
  const bulkVoidJournal = addJournal({
    date: bulkVoidDate,
    memo: "Beban: Pembelian koper makeup (dibatalkan)",
    source: "expense",
    sourceId: expenseId(bulkVoidNumber),
    lines: [
      { accountId: DEMO_ACCOUNT_IDS.suppliesExpense, debit: 260000, credit: 0 },
      { accountId: DEMO_ACCOUNT_IDS.bank, debit: 0, credit: 260000 },
    ],
  });
  addJournal({
    date: bulkReversalDate,
    memo: "Pembatalan beban: Pembelian koper makeup (dibatalkan)",
    source: "reversal",
    sourceId: expenseId(bulkVoidNumber),
    reversalOf: bulkVoidJournal.id,
    lines: [
      { accountId: DEMO_ACCOUNT_IDS.bank, debit: 260000, credit: 0 },
      { accountId: DEMO_ACCOUNT_IDS.suppliesExpense, debit: 0, credit: 260000 },
    ],
  });
  expenses.push({
    ...addExpense({
      id: expenseId(bulkVoidNumber),
      date: bulkVoidDate,
      description: "Pembelian koper makeup (dibatalkan)",
      amount: 260000,
      expenseAccountId: DEMO_ACCOUNT_IDS.suppliesExpense,
      paymentAccountId: DEMO_ACCOUNT_IDS.bank,
      journal: bulkVoidJournal,
    }),
    status: "void",
  });

  // Business asset purchase, owner drawings, and monthly depreciation.
  addJournal({
    date: addDays(today, -18),
    memo: "Pembelian peralatan makeup dan lampu studio",
    source: "manual",
    lines: [
      { accountId: DEMO_ACCOUNT_IDS.equipment, debit: 2500000, credit: 0 },
      { accountId: DEMO_ACCOUNT_IDS.bank, debit: 0, credit: 2500000 },
    ],
  });
  addJournal({
    date: addDays(today, -14),
    memo: "Prive pemilik",
    source: "manual",
    lines: [
      { accountId: DEMO_ACCOUNT_IDS.drawings, debit: 400000, credit: 0 },
      { accountId: DEMO_ACCOUNT_IDS.bank, debit: 0, credit: 400000 },
    ],
  });
  addJournal({
    date: addDays(today, -4),
    memo: "Prive pemilik",
    source: "manual",
    lines: [
      { accountId: DEMO_ACCOUNT_IDS.drawings, debit: 350000, credit: 0 },
      { accountId: DEMO_ACCOUNT_IDS.bank, debit: 0, credit: 350000 },
    ],
  });
  addJournal({
    date: addDays(today, -2),
    memo: "Beban penyusutan peralatan bulan berjalan",
    source: "manual",
    lines: [
      { accountId: DEMO_ACCOUNT_IDS.depreciationExpense, debit: 150000, credit: 0 },
      { accountId: DEMO_ACCOUNT_IDS.accumDep, debit: 0, credit: 150000 },
    ],
  });

  // Booking 3: Photoshoot, completed 2 days ago; DP via QRIS 8 days ago, pelunasan via bank kemarin.
  const b3Date = addDays(today, -2);
  const b3Start = localDateTimeToIso(b3Date, "10:00");
  const b3Service = SEED_SERVICES[4];
  const b3Total = b3Service.price;
  const b3Due = calculateDue(b3Total, "dp", true, 30);

  addJournal({
    date: addDays(today, -8),
    memo: "DP Makeup Photoshoot · Dewi Lestari",
    source: "payment",
    lines: [
      { accountId: DEMO_ACCOUNT_IDS.qris, debit: b3Due.due, credit: 0 },
      { accountId: DEMO_ACCOUNT_IDS.customerDeposit, debit: 0, credit: b3Due.due },
    ],
  });

  // Booking 1: Pesta, completed 5 days ago, lunas via transfer 6 days ago.
  const b1Date = addDays(today, -5);
  const b1Start = localDateTimeToIso(b1Date, "13:00");
  const b1Service = SEED_SERVICES[3];
  const b1Total = b1Service.price;

  addJournal({
    date: addDays(today, -6),
    memo: "Pembayaran lunas Makeup Pesta · Nabila Putri",
    source: "payment",
    lines: [
      { accountId: DEMO_ACCOUNT_IDS.bank, debit: b1Total, credit: 0 },
      { accountId: DEMO_ACCOUNT_IDS.customerDeposit, debit: 0, credit: b1Total },
    ],
  });
  addJournal({
    date: b1Date,
    memo: "Pengakuan pendapatan Makeup Pesta · Nabila Putri",
    source: "revenue",
    lines: [
      { accountId: DEMO_ACCOUNT_IDS.customerDeposit, debit: b1Total, credit: 0 },
      { accountId: DEMO_ACCOUNT_IDS.serviceRevenue, debit: 0, credit: b1Total },
    ],
  });

  addJournal({
    date: b2Date,
    memo: "Pengakuan pendapatan Makeup Pernikahan · Rahma Aulia",
    source: "revenue",
    lines: [
      { accountId: DEMO_ACCOUNT_IDS.customerDeposit, debit: b2Due.due, credit: 0 },
      { accountId: DEMO_ACCOUNT_IDS.receivable, debit: b2Total - b2Due.due, credit: 0 },
      { accountId: DEMO_ACCOUNT_IDS.serviceRevenue, debit: 0, credit: b2Total },
    ],
  });

  addJournal({
    date: b3Date,
    memo: "Pengakuan pendapatan Makeup Photoshoot · Dewi Lestari",
    source: "revenue",
    lines: [
      { accountId: DEMO_ACCOUNT_IDS.customerDeposit, debit: b3Due.due, credit: 0 },
      { accountId: DEMO_ACCOUNT_IDS.receivable, debit: b3Total - b3Due.due, credit: 0 },
      { accountId: DEMO_ACCOUNT_IDS.serviceRevenue, debit: 0, credit: b3Total },
    ],
  });
  addJournal({
    date: addDays(today, -1),
    memo: "Pelunasan Makeup Photoshoot · Dewi Lestari",
    source: "payment",
    lines: [
      { accountId: DEMO_ACCOUNT_IDS.bank, debit: b3Total - b3Due.due, credit: 0 },
      { accountId: DEMO_ACCOUNT_IDS.receivable, debit: 0, credit: b3Total - b3Due.due },
    ],
  });

  // Booking 4: Wisuda, confirmed 2 days from now, DP via bank kemarin.
  const b4Date = addDays(today, 2);
  const b4Start = localDateTimeToIso(b4Date, "08:00");
  const b4Service = SEED_SERVICES[0];
  const b4Total = b4Service.price;
  const b4Due = calculateDue(b4Total, "dp", true, 30);
  addJournal({
    date: addDays(today, -1),
    memo: "DP Makeup Wisuda · Salsabila Zahra",
    source: "payment",
    lines: [
      { accountId: DEMO_ACCOUNT_IDS.bank, debit: b4Due.due, credit: 0 },
      { accountId: DEMO_ACCOUNT_IDS.customerDeposit, debit: 0, credit: b4Due.due },
    ],
  });

  const services = SEED_SERVICES;

  const mkBooking = (b: Partial<Booking> & Pick<Booking, "id" | "code" | "serviceId" | "serviceName" | "serviceMode" | "startAt" | "totalAmount" | "customerName" | "customerPhone" | "status" | "paymentStatus">): Booking => {
    const svc = services.find((s) => s.id === b.serviceId)!;
    const hours = b.hours ?? null;
    const endAt = addMinutes(b.startAt, serviceDurationMinutes(svc, hours));
    return {
      lookupToken: `demo-token-${b.code.toLowerCase()}`,
      bufferMinutes: svc.bufferMinutes,
      endAt,
      hours,
      paymentOption: "dp",
      dpPercent: 30,
      amountDue: b.totalAmount,
      amountPaid: 0,
      notes: "",
      locationType: "studio",
      eventAddress: "",
      eventMapsUrl: "",
      peopleCount: null,
      transportFee: 0,
      addonFee: 0,
      addonNote: "",
      manualDiscount: 0,
      discountAmount: 0,
      voucherCode: "",
      isManual: false,
      holdExpiresAt: null,
      googleEventId: null,
      calendarSyncStatus: "not_synced",
      calendarSyncError: null,
      createdAt: new Date(new Date(b.startAt).getTime() - 3 * 86400000).toISOString(),
      updatedAt: nowIso,
      completedAt: null,
      ...b,
    };
  };

  const bookings: Booking[] = [
    mkBooking({
      id: bookingId(1),
      code: "ALY-DEMO-0001",
      serviceId: svcId(4),
      serviceName: b1Service.name,
      serviceMode: "session",
      startAt: b1Start,
      totalAmount: b1Total,
      paymentOption: "full",
      dpPercent: 0,
      amountDue: b1Total,
      amountPaid: b1Total,
      status: "completed",
      paymentStatus: "paid",
      customerName: "Nabila Putri",
      customerPhone: "6281234567801",
      notes: "Acara keluarga, minta look glam lembut.",
      completedAt: b1Date + "T23:59:59+08:00",
      createdAt: new Date(new Date(b1Start).getTime() - 8 * 86400000).toISOString(),
    }),
    mkBooking({
      id: bookingId(2),
      code: "ALY-DEMO-0002",
      serviceId: svcId(2),
      serviceName: b2Service.name,
      serviceMode: "session",
      startAt: b2Start,
      totalAmount: b2Total,
      paymentOption: "dp",
      dpPercent: 30,
      amountDue: b2Due.due,
      amountPaid: b2Due.due,
      status: "completed",
      paymentStatus: "dp_paid",
      customerName: "Rahma Aulia",
      customerPhone: "6281234567802",
      notes: "Akad dan resepsi. Sisa pembayaran disepakati saat acara.",
      locationType: "onsite",
      eventAddress: "Masjid Raya Sabilal Muhtadin, Banjarmasin",
      eventMapsUrl: "https://maps.google.com/?q=Masjid+Raya+Sabilal+Muhtadin+Banjarmasin",
      peopleCount: 2,
      completedAt: b2Date + "T23:59:59+08:00",
      createdAt: new Date(new Date(b2Start).getTime() - 14 * 86400000).toISOString(),
    }),
    mkBooking({
      id: bookingId(3),
      code: "ALY-DEMO-0003",
      serviceId: svcId(5),
      serviceName: b3Service.name,
      serviceMode: "session",
      startAt: b3Start,
      totalAmount: b3Total,
      paymentOption: "dp",
      dpPercent: 30,
      amountDue: b3Due.due,
      amountPaid: b3Total,
      status: "completed",
      paymentStatus: "paid",
      customerName: "Dewi Lestari",
      customerPhone: "6281234567803",
      notes: "Prewedding outdoor.",
      completedAt: b3Date + "T23:59:59+08:00",
      createdAt: new Date(new Date(b3Start).getTime() - 10 * 86400000).toISOString(),
    }),
    mkBooking({
      id: bookingId(4),
      code: "ALY-DEMO-0004",
      serviceId: svcId(1),
      serviceName: b4Service.name,
      serviceMode: "session",
      startAt: b4Start,
      totalAmount: b4Total,
      paymentOption: "dp",
      dpPercent: 30,
      amountDue: b4Due.due,
      amountPaid: b4Due.due,
      status: "confirmed",
      paymentStatus: "dp_paid",
      customerName: "Salsabila Zahra",
      customerPhone: "6281234567804",
      notes: "Wisuda pukul 10.00, minta look fresh.",
      locationType: "onsite",
      eventAddress: "Gedung Serbaguna ULM, Jl. Brigjen H. Hasan Basry, Banjarmasin",
      eventMapsUrl: "",
      peopleCount: 1,
      createdAt: new Date(new Date(b4Start).getTime() - 4 * 86400000).toISOString(),
    }),
    mkBooking({
      id: bookingId(5),
      code: "ALY-DEMO-0005",
      serviceId: svcId(4),
      serviceName: "Makeup Pesta & Kondangan",
      serviceMode: "session",
      startAt: localDateTimeToIso(addDays(today, 4), "13:00"),
      totalAmount: 400000,
      paymentOption: "dp",
      dpPercent: 30,
      amountDue: 120000,
      amountPaid: 0,
      status: "awaiting_verification",
      paymentStatus: "awaiting_verification",
      customerName: "Kirana Maharani",
      customerPhone: "6281234567805",
      notes: "Kondangan keluarga, minta look glowing.",
      holdExpiresAt: addMinutes(nowIso, 45),
      createdAt: addMinutes(nowIso, -15),
    }),
    mkBooking({
      id: bookingId(6),
      code: "ALY-DEMO-0006",
      serviceId: svcId(6),
      serviceName: "Makeup Harian per Jam",
      serviceMode: "hourly",
      hours: 2,
      startAt: localDateTimeToIso(addDays(today, 6), "09:00"),
      totalAmount: 300000,
      paymentOption: "dp",
      dpPercent: 30,
      amountDue: 90000,
      amountPaid: 0,
      status: "pending_payment",
      paymentStatus: "unpaid",
      customerName: "Alya Permata",
      customerPhone: "6281234567806",
      notes: "Acara kantor, butuh 2 jam.",
      holdExpiresAt: addMinutes(nowIso, 30),
      createdAt: addMinutes(nowIso, -30),
    }),
    mkBooking({
      id: bookingId(7),
      code: "ALY-DEMO-0007",
      serviceId: svcId(3),
      serviceName: SEED_SERVICES[2].name,
      serviceMode: "session",
      startAt: localDateTimeToIso(addDays(today, 8), "11:00"),
      totalAmount: 650000,
      paymentOption: "dp",
      dpPercent: 30,
      amountDue: 195000,
      amountPaid: 0,
      status: "cancelled",
      paymentStatus: "unpaid",
      customerName: "Intan Permatasari",
      customerPhone: "6281234567807",
      notes: "Dibatalkan klien karena jadwal bentrok.",
      holdExpiresAt: null,
      createdAt: addMinutes(nowIso, -4 * 1440),
    }),
    mkBooking({
      id: bookingId(8),
      code: "ALY-DEMO-0008",
      serviceId: svcId(4),
      serviceName: SEED_SERVICES[3].name,
      serviceMode: "session",
      startAt: localDateTimeToIso(addDays(today, 3), "14:00"),
      totalAmount: 400000,
      paymentOption: "dp",
      dpPercent: 30,
      amountDue: 120000,
      amountPaid: 0,
      status: "expired",
      paymentStatus: "unpaid",
      customerName: "Maya Anggraini",
      customerPhone: "6281234567808",
      notes: "Batas waktu pembayaran habis.",
      holdExpiresAt: addMinutes(nowIso, -60),
      createdAt: addMinutes(nowIso, -80),
    }),
  ];

  const payments: Payment[] = [
    {
      id: paymentId(1),
      bookingId: bookingId(1),
      kind: "full",
      amount: b1Total,
      method: "transfer",
      accountingAccountId: DEMO_ACCOUNT_IDS.bank,
      proofUrl: "/images/demo/proof-sample.webp",
      proofPath: null,
      proofNote: "Transfer BCA (data demo)",
      status: "verified",
      rejectionReason: null,
      verifiedAt: new Date(new Date(b1Start).getTime() - 6 * 86400000 + 3600000).toISOString(),
      createdAt: new Date(new Date(b1Start).getTime() - 6 * 86400000).toISOString(),
    },
    {
      id: paymentId(2),
      bookingId: bookingId(2),
      kind: "dp",
      amount: b2Due.due,
      method: "transfer",
      accountingAccountId: DEMO_ACCOUNT_IDS.bank,
      proofUrl: "/images/demo/proof-sample.webp",
      proofPath: null,
      proofNote: "DP via BCA (data demo)",
      status: "verified",
      rejectionReason: null,
      verifiedAt: new Date(new Date(b2Start).getTime() - 12 * 86400000 + 3600000).toISOString(),
      createdAt: new Date(new Date(b2Start).getTime() - 12 * 86400000).toISOString(),
    },
    {
      id: paymentId(3),
      bookingId: bookingId(3),
      kind: "dp",
      amount: b3Due.due,
      method: "qris",
      accountingAccountId: DEMO_ACCOUNT_IDS.qris,
      proofUrl: "/images/demo/proof-sample.webp",
      proofPath: null,
      proofNote: "DP via QRIS (data demo)",
      status: "verified",
      rejectionReason: null,
      verifiedAt: new Date(new Date(b3Start).getTime() - 8 * 86400000 + 3600000).toISOString(),
      createdAt: new Date(new Date(b3Start).getTime() - 8 * 86400000).toISOString(),
    },
    {
      id: paymentId(4),
      bookingId: bookingId(3),
      kind: "settlement",
      amount: b3Total - b3Due.due,
      method: "transfer",
      accountingAccountId: DEMO_ACCOUNT_IDS.bank,
      proofUrl: "/images/demo/proof-sample.webp",
      proofPath: null,
      proofNote: "Pelunasan via BCA (data demo)",
      status: "verified",
      rejectionReason: null,
      verifiedAt: new Date(new Date(b3Start).getTime() + 86400000 + 7200000).toISOString(),
      createdAt: new Date(new Date(b3Start).getTime() + 86400000).toISOString(),
    },
    {
      id: paymentId(5),
      bookingId: bookingId(4),
      kind: "dp",
      amount: b4Due.due,
      method: "transfer",
      accountingAccountId: DEMO_ACCOUNT_IDS.bank,
      proofUrl: "/images/demo/proof-sample.webp",
      proofPath: null,
      proofNote: "DP via BCA (data demo)",
      status: "verified",
      rejectionReason: null,
      verifiedAt: new Date(new Date(b4Start).getTime() - 3 * 86400000 + 3600000).toISOString(),
      createdAt: new Date(new Date(b4Start).getTime() - 3 * 86400000).toISOString(),
    },
    {
      id: paymentId(6),
      bookingId: bookingId(5),
      kind: "dp",
      amount: 120000,
      method: "transfer",
      accountingAccountId: DEMO_ACCOUNT_IDS.bank,
      proofUrl: "/images/demo/proof-sample.webp",
      proofPath: null,
      proofNote: "Bukti transfer klien, menunggu verifikasi owner.",
      status: "pending",
      rejectionReason: null,
      verifiedAt: null,
      createdAt: addMinutes(nowIso, -10),
    },
    {
      id: paymentId(7),
      bookingId: bookingId(6),
      kind: "dp",
      amount: 90000,
      method: "transfer",
      accountingAccountId: DEMO_ACCOUNT_IDS.bank,
      proofUrl: null,
      proofPath: null,
      proofNote: "",
      status: "pending",
      rejectionReason: null,
      verifiedAt: null,
      createdAt: addMinutes(nowIso, -30),
    },
    {
      id: paymentId(8),
      bookingId: bookingId(7),
      kind: "dp",
      amount: 195000,
      method: "transfer",
      accountingAccountId: DEMO_ACCOUNT_IDS.bank,
      proofUrl: "/images/demo/proof-sample.webp",
      proofPath: null,
      proofNote: "DP via BCA (data demo)",
      status: "rejected",
      rejectionReason: "Dibatalkan klien sebelum verifikasi.",
      verifiedAt: null,
      createdAt: addMinutes(nowIso, -3 * 1440),
    },
    {
      id: paymentId(9),
      bookingId: bookingId(8),
      kind: "dp",
      amount: 120000,
      method: "qris",
      accountingAccountId: DEMO_ACCOUNT_IDS.qris,
      proofUrl: "/images/demo/proof-sample.webp",
      proofPath: null,
      proofNote: "DP via QRIS (data demo)",
      status: "rejected",
      rejectionReason: "Kedaluwarsa: batas waktu pembayaran habis.",
      verifiedAt: null,
      createdAt: addMinutes(nowIso, -90),
    },
  ];

  const timeBlocks: TimeBlock[] = [
    {
      id: blockId(1),
      startAt: localDateTimeToIso(addDays(today, 1), "12:00"),
      endAt: localDateTimeToIso(addDays(today, 1), "13:00"),
      reason: "Istirahat & makan siang",
    },
    {
      id: blockId(2),
      startAt: localDateTimeToIso(addDays(today, 5), "10:00"),
      endAt: localDateTimeToIso(addDays(today, 5), "11:00"),
      reason: "Konsultasi klien",
    },
    {
      id: blockId(3),
      startAt: localDateTimeToIso(addDays(today, 3), "11:30"),
      endAt: localDateTimeToIso(addDays(today, 3), "12:30"),
      reason: "Istirahat & makan siang",
    },
    {
      id: blockId(4),
      startAt: localDateTimeToIso(addDays(today, 7), "14:00"),
      endAt: localDateTimeToIso(addDays(today, 7), "15:30"),
      reason: "Konsultasi klien",
    },
    {
      id: blockId(5),
      startAt: localDateTimeToIso(addDays(today, 9), "09:00"),
      endAt: localDateTimeToIso(addDays(today, 9), "10:00"),
      reason: "Persiapan alat studio",
    },
    {
      id: blockId(6),
      startAt: localDateTimeToIso(addDays(today, 10), "12:00"),
      endAt: localDateTimeToIso(addDays(today, 10), "13:00"),
      reason: "Istirahat & makan siang",
    },
    {
      id: blockId(7),
      startAt: localDateTimeToIso(addDays(today, 12), "15:00"),
      endAt: localDateTimeToIso(addDays(today, 12), "16:00"),
      reason: "Ambil pesanan perlengkapan",
    },
    {
      id: blockId(8),
      startAt: localDateTimeToIso(addDays(today, 14), "08:00"),
      endAt: localDateTimeToIso(addDays(today, 14), "09:00"),
      reason: "Perawatan alat makeup",
    },
  ];

  // 6) Bulk bookings, payments, and journals across the open period and upcoming days.
  const occupiedByDate = new Map<string, Array<{ startAt: string; endAt: string }>>();
  const reserveSlot = (dateKey: string, startAt: string, endAt: string) => {
    const list = occupiedByDate.get(dateKey) ?? [];
    list.push({ startAt, endAt });
    occupiedByDate.set(dateKey, list);
  };
  for (const booking of bookings) {
    reserveSlot(toDateKey(booking.startAt), booking.startAt, addMinutes(booking.endAt, booking.bufferMinutes));
  }
  for (const block of timeBlocks) {
    reserveSlot(toDateKey(block.startAt), block.startAt, block.endAt);
  }
  for (const busy of createDemoGoogleBusy(now)) {
    reserveSlot(toDateKey(busy.startAt), busy.startAt, busy.endAt);
  }

  const pickFreeSlot = (
    dateKey: string,
    service: Service,
    hours: number | null,
    preferAfternoon: boolean,
    minStartIso?: string,
  ) => {
    const duration = serviceDurationMinutes(service, hours);
    const labels = generateStartTimes({
      openTime: "08:00",
      closeTime: "18:00",
      durationMinutes: duration,
      bufferMinutes: service.bufferMinutes,
    });
    const ordered = preferAfternoon
      ? [...labels.filter((label) => label >= "12:00"), ...labels.filter((label) => label < "12:00")]
      : labels;
    const busy = occupiedByDate.get(dateKey) ?? [];
    for (const label of ordered) {
      const startAt = localDateTimeToIso(dateKey, label);
      if (minStartIso && new Date(startAt).getTime() <= new Date(minStartIso).getTime()) continue;
      const endAt = addMinutes(startAt, duration);
      const occupiedEnd = addMinutes(endAt, service.bufferMinutes);
      if (!busy.some((slot) => isOverlap(startAt, occupiedEnd, slot.startAt, slot.endAt))) {
        return { startAt, endAt, occupiedEnd };
      }
    }
    return null;
  };

  const paymentMethodCycle: PaymentMethod[] = ["transfer", "qris", "transfer", "cash", "qris"];
  const paymentAccountByMethod: Record<PaymentMethod, string> = {
    transfer: DEMO_ACCOUNT_IDS.bank,
    qris: DEMO_ACCOUNT_IDS.qris,
    cash: DEMO_ACCOUNT_IDS.cash,
  };
  const methodLabel: Record<PaymentMethod, string> = {
    transfer: "Bank",
    qris: "QRIS",
    cash: "Kas",
  };
  const proofFor = (method: PaymentMethod) => (method === "cash" ? null : "/images/demo/proof-sample.webp");
  const proofNoteFor = (method: PaymentMethod, role: string) =>
    method === "cash" ? `Dibayar tunai untuk ${role} (data demo)` : `${role} via ${methodLabel[method]} (data demo)`;
  const clampOpenDate = (dateKey: string) => (dateKey < openStart ? openStart : dateKey);
  const clampPastIso = (iso: string) => {
    const limit = addMinutes(nowIso, -60);
    return iso > limit ? limit : iso;
  };

  const firstNames = [
    "Aisyah",
    "Alifa",
    "Amanda",
    "Anisa",
    "Aulia",
    "Bella",
    "Bunga",
    "Citra",
    "Dewi",
    "Dinda",
    "Elsa",
    "Farah",
    "Fitri",
    "Hana",
    "Intan",
    "Kirana",
    "Laras",
    "Maya",
    "Nabila",
    "Nadia",
    "Putri",
    "Rahma",
    "Rina",
    "Salsabila",
  ];
  const lastNames = [
    "Anggraini",
    "Fadhilah",
    "Handayani",
    "Lestari",
    "Maharani",
    "Novita",
    "Oktaviani",
    "Permata",
    "Pratama",
    "Ramadhani",
    "Safitri",
    "Wulandari",
    "Zahra",
  ];
  const customerName = (seq: number) =>
    `${firstNames[seq % firstNames.length]} ${lastNames[Math.floor(seq / firstNames.length) % lastNames.length]}`;
  const serviceNotes: Record<string, string[]> = {
    "makeup-wisuda": [
      "Wisuda pagi, minta look fresh.",
      "Acara kampus, pilih soft glam.",
      "Ada sesi foto keluarga setelah wisuda.",
    ],
    "makeup-pernikahan": [
      "Akad dan resepsi di Banjarmasin.",
      "Pengantin minta look klasik elegan.",
      "Detail riasan ibu pengantin dikonfirmasi via WhatsApp.",
    ],
    "makeup-engagement": [
      "Acara lamaran keluarga.",
      "Minta look natural soft pink.",
      "Ada sesi foto bersama pasangan.",
    ],
    "makeup-pesta": [
      "Kondangan keluarga, minta look glowing.",
      "Pesta malam, pilih bold look.",
      "Acara kantor, riasan tahan lama.",
    ],
    "makeup-photoshoot": [
      "Prewedding outdoor.",
      "Sesi studio, minta look editorial.",
      "Konten produk, minta riasan tegas.",
    ],
    "makeup-harian-per-jam": [
      "Acara kantor, butuh riasan segar.",
      "Family gathering siang hari.",
      "Sesi foto singkat di rumah.",
    ],
  };

  let paymentCounter = 10;
  const addVerifiedPayment = (
    booking: Booking,
    input: {
      kind: Payment["kind"];
      amount: number;
      method: PaymentMethod;
      createdAt: string;
      verifiedAt: string;
      proofNote: string;
    },
  ) => {
    const payment: Payment = {
      id: paymentId(paymentCounter++),
      bookingId: booking.id,
      kind: input.kind,
      amount: input.amount,
      method: input.method,
      accountingAccountId: paymentAccountByMethod[input.method],
      proofUrl: proofFor(input.method),
      proofPath: null,
      proofNote: input.proofNote,
      status: "verified",
      rejectionReason: null,
      verifiedAt: input.verifiedAt,
      createdAt: input.createdAt,
    };
    payments.push(payment);
    const settlement = input.kind === "settlement";
    const label = settlement ? "Pelunasan" : input.kind === "full" ? "Pembayaran lunas" : "DP";
    addJournal({
      date: toDateKey(input.createdAt),
      memo: `${label} ${booking.serviceName} · ${booking.customerName} (${booking.code})`,
      source: "payment",
      sourceId: payment.id,
      lines: [
        {
          accountId: payment.accountingAccountId,
          debit: input.amount,
          credit: 0,
          memo: `Kas masuk via ${methodLabel[input.method]}`,
        },
        {
          accountId: settlement ? DEMO_ACCOUNT_IDS.receivable : DEMO_ACCOUNT_IDS.customerDeposit,
          debit: 0,
          credit: input.amount,
          memo: settlement ? "Pelunasan piutang usaha" : "Uang muka pelanggan",
        },
      ],
    });
    return payment;
  };

  const addUnverifiedPayment = (
    booking: Booking,
    input: {
      kind: Payment["kind"];
      amount: number;
      method: PaymentMethod;
      status: "pending" | "rejected";
      createdAt: string;
      proofUrl?: string | null;
      proofNote?: string;
      rejectionReason?: string | null;
    },
  ) => {
    const payment: Payment = {
      id: paymentId(paymentCounter++),
      bookingId: booking.id,
      kind: input.kind,
      amount: input.amount,
      method: input.method,
      accountingAccountId: paymentAccountByMethod[input.method],
      proofUrl: input.proofUrl ?? null,
      proofPath: null,
      proofNote: input.proofNote ?? "",
      status: input.status,
      rejectionReason: input.rejectionReason ?? null,
      verifiedAt: null,
      createdAt: input.createdAt,
    };
    payments.push(payment);
    return payment;
  };

  let generatedOrdinal = 0;
  for (let offset = -45; offset <= 20; offset++) {
    const dateKey = addDays(today, offset);
    if (offset < 0 && dateKey < openStart) continue;
    const dayIndex = offset + 45;
    const slots = offset < 0 ? (Math.abs(offset) % 4 === 0 ? 1 : 2) : offset % 3 === 0 ? 1 : 2;
    for (let slotIndex = 0; slotIndex < slots; slotIndex++) {
      const service = SEED_SERVICES[(dayIndex + slotIndex * 3) % 6];
      const hours = service.mode === "hourly" ? 1 + ((dayIndex + slotIndex) % 4) : null;
      const picked = pickFreeSlot(dateKey, service, hours, slotIndex === 1, offset === 0 ? nowIso : undefined);
      if (!picked) continue;
      reserveSlot(dateKey, picked.startAt, picked.occupiedEnd);

      const seq = generatedOrdinal++;
      const bookingNumber = 9 + seq;
      const code = `ALY-DEMO-${String(bookingNumber).padStart(4, "0")}`;
      const isPast = offset < 0;
      const totalAmount = calculateTotal(service, hours, 1);
      const variant = (dayIndex * 3 + slotIndex * 5 + seq) % 10;
      let status: Booking["status"] = "pending_payment";
      let paymentOption: Booking["paymentOption"] = seq % 4 === 3 ? "full" : "dp";
      let completed = false;
      if (isPast) {
        status = variant === 0 ? "cancelled" : variant === 1 ? "expired" : "completed";
        completed = status === "completed";
      } else {
        status =
          variant === 0
            ? "cancelled"
            : variant === 1
              ? "expired"
              : variant === 2 || variant === 3
                ? "awaiting_verification"
                : variant === 4
                  ? "pending_payment"
                  : "confirmed";
      }

      let pastPayMode: "paid" | "dp" | "unpaid" | null = null;
      if (completed) {
        const payVariant = (dayIndex + slotIndex * 3 + seq * 2) % 10;
        pastPayMode = payVariant === 0 ? "unpaid" : payVariant === 1 || payVariant === 2 ? "dp" : "paid";
        if (pastPayMode !== "paid") paymentOption = "dp";
      }

      const dueInfo = calculateDue(totalAmount, paymentOption, settings.dpEnabled, settings.dpPercent);
      const method = paymentMethodCycle[seq % paymentMethodCycle.length];
      const name = customerName(seq);
      const notesList = serviceNotes[service.slug] ?? [""];
      const notes = notesList[seq % notesList.length];
      const createdAt = isPast
        ? new Date(new Date(picked.startAt).getTime() - (3 + (seq % 5)) * 86400000).toISOString()
        : addMinutes(nowIso, -(6 + (seq % 5)) * 86400000);
      const booking = mkBooking({
        id: bookingId(bookingNumber),
        code,
        serviceId: service.id,
        serviceName: service.name,
        serviceMode: service.mode,
        startAt: picked.startAt,
        hours,
        totalAmount,
        paymentOption,
        dpPercent: dueInfo.appliedDpPercent,
        amountDue: dueInfo.due,
        amountPaid: 0,
        status,
        paymentStatus: "unpaid",
        customerName: name,
        customerPhone: `628123456${String(7810 + seq).padStart(4, "0")}`,
        notes,
        createdAt,
      });

      if (!isPast && (status === "awaiting_verification" || status === "pending_payment")) {
        const recentIso = addMinutes(
          nowIso,
          status === "awaiting_verification" ? -(120 + (seq % 60)) : -(20 + (seq % 20)),
        );
        booking.createdAt = recentIso;
        booking.updatedAt = recentIso;
      }

      if (completed) {
        const payMode = pastPayMode ?? "paid";
        let depositPaid = 0;
        if (payMode !== "unpaid") {
          const prePaymentDate = clampOpenDate(addDays(dateKey, -(2 + (seq % 5))));
          const payCreatedAt = clampPastIso(localDateTimeToIso(prePaymentDate, "07:00"));
          const payVerifiedAt = clampPastIso(addMinutes(payCreatedAt, 30 * 60000));
          if (paymentOption === "full") {
            addVerifiedPayment(booking, {
              kind: "full",
              amount: totalAmount,
              method,
              createdAt: payCreatedAt,
              verifiedAt: payVerifiedAt,
              proofNote: proofNoteFor(method, "Pembayaran lunas"),
            });
            booking.amountPaid = totalAmount;
            depositPaid = totalAmount;
          } else {
            addVerifiedPayment(booking, {
              kind: "dp",
              amount: dueInfo.due,
              method,
              createdAt: payCreatedAt,
              verifiedAt: payVerifiedAt,
              proofNote: proofNoteFor(method, "DP"),
            });
            booking.amountPaid = dueInfo.due;
            depositPaid = dueInfo.due;
            if (payMode === "paid") {
              const remaining = totalAmount - dueInfo.due;
              if (remaining > 0) {
                const rawSettleDate = addDays(dateKey, 1 + (seq % 2));
                const settleDate = clampOpenDate(rawSettleDate > today ? today : rawSettleDate);
                const settleIso = clampPastIso(localDateTimeToIso(settleDate, "07:00"));
                const settleMethod = paymentMethodCycle[(seq + 2) % paymentMethodCycle.length];
                addVerifiedPayment(booking, {
                  kind: "settlement",
                  amount: remaining,
                  method: settleMethod,
                  createdAt: settleIso,
                  verifiedAt: clampPastIso(addMinutes(settleIso, 30 * 60000)),
                  proofNote: proofNoteFor(settleMethod, "Pelunasan"),
                });
                booking.amountPaid = totalAmount;
              }
            }
          }
        }

        const unpaidPart = totalAmount - depositPaid;
        const revenueLines: Array<{ accountId: string; debit: number; credit: number; memo?: string }> = [];
        if (depositPaid > 0) {
          revenueLines.push({
            accountId: DEMO_ACCOUNT_IDS.customerDeposit,
            debit: depositPaid,
            credit: 0,
            memo: "Uang muka diakui sebagai pendapatan",
          });
        }
        if (unpaidPart > 0) {
          revenueLines.push({
            accountId: DEMO_ACCOUNT_IDS.receivable,
            debit: unpaidPart,
            credit: 0,
            memo: "Piutang usaha atas sisa pembayaran",
          });
        }
        revenueLines.push({
          accountId: DEMO_ACCOUNT_IDS.serviceRevenue,
          debit: 0,
          credit: totalAmount,
          memo: "Pengakuan pendapatan jasa",
        });
        addJournal({
          date: dateKey,
          memo: `Pengakuan pendapatan ${service.name} · ${name} (${code})`,
          source: "revenue",
          sourceId: booking.id,
          lines: revenueLines,
        });
        booking.status = "completed";
        booking.completedAt = new Date(`${dateKey}T23:59:59+08:00`).toISOString();
        booking.paymentStatus =
          booking.amountPaid >= totalAmount ? "paid" : booking.amountPaid > 0 ? "dp_paid" : "unpaid";
        booking.updatedAt = booking.completedAt;
      } else if (!isPast && status === "confirmed") {
        const paidIso = clampPastIso(addMinutes(nowIso, -(1 + (seq % 5)) * 86400000));
        const verifiedIso = clampPastIso(addMinutes(paidIso, 60 * 60000));
        const kind = paymentOption === "full" ? "full" : "dp";
        addVerifiedPayment(booking, {
          kind,
          amount: dueInfo.due,
          method,
          createdAt: paidIso,
          verifiedAt: verifiedIso,
          proofNote: proofNoteFor(method, kind === "full" ? "Pembayaran lunas" : "DP"),
        });
        booking.amountPaid = dueInfo.due;
        booking.paymentStatus = dueInfo.due >= totalAmount ? "paid" : "dp_paid";
        booking.status = "confirmed";
        booking.holdExpiresAt = null;
        booking.updatedAt = verifiedIso;
      } else if (!isPast && status === "awaiting_verification") {
        booking.status = "awaiting_verification";
        booking.paymentStatus = "awaiting_verification";
        booking.holdExpiresAt = null;
        const proofMethod = method === "cash" ? "transfer" : method;
        addUnverifiedPayment(booking, {
          kind: paymentOption === "full" ? "full" : "dp",
          amount: dueInfo.due,
          method: proofMethod,
          status: "pending",
          createdAt: addMinutes(nowIso, -(20 + (seq % 40))),
          proofUrl: "/images/demo/proof-sample.webp",
          proofNote: "Bukti pembayaran klien, menunggu verifikasi owner.",
        });
        booking.updatedAt = addMinutes(nowIso, -15);
      } else if (!isPast && status === "pending_payment") {
        booking.status = "pending_payment";
        booking.paymentStatus = "unpaid";
        booking.holdExpiresAt = addMinutes(booking.createdAt, settings.holdMinutes);
        addUnverifiedPayment(booking, {
          kind: paymentOption === "full" ? "full" : "dp",
          amount: dueInfo.due,
          method: method === "cash" ? "transfer" : method,
          status: "pending",
          createdAt: booking.createdAt,
          proofUrl: null,
          proofNote: "",
        });
      } else {
        const wasExpired = status === "expired";
        booking.status = status;
        booking.paymentStatus = "unpaid";
        booking.holdExpiresAt = wasExpired
          ? isPast
            ? addMinutes(picked.startAt, -60 * 60000)
            : addMinutes(nowIso, -(30 + (seq % 30)))
          : null;
        if (!isPast) {
          const cancelIso = addMinutes(nowIso, -(2 + (seq % 5)) * 86400000);
          booking.createdAt = cancelIso;
          booking.updatedAt = cancelIso;
        }
        const rawRejectedIso = wasExpired
          ? addMinutes(nowIso, -(90 + (seq % 40)))
          : addMinutes(booking.createdAt, 60 * 60000);
        const rejectedIso =
          toDateKey(rawRejectedIso) < openStart
            ? localDateTimeToIso(openStart, "07:00")
            : clampPastIso(rawRejectedIso);
        const rejectedMethod = method === "cash" ? "transfer" : method;
        addUnverifiedPayment(booking, {
          kind: paymentOption === "full" ? "full" : "dp",
          amount: dueInfo.due,
          method: rejectedMethod,
          status: "rejected",
          createdAt: rejectedIso,
          proofUrl: "/images/demo/proof-sample.webp",
          proofNote: "Bukti pembayaran sebelum dibatalkan (data demo).",
          rejectionReason: wasExpired
            ? "Kedaluwarsa: batas waktu pembayaran habis."
            : "Dibatalkan klien sebelum verifikasi.",
        });
      }

      const syncRoll = (seq + bookingNumber) % 7;
      if (booking.status === "confirmed" || booking.status === "completed") {
        if (syncRoll === 0) {
          booking.calendarSyncStatus = "synced";
          booking.googleEventId = `demo-gcal-${booking.id.slice(0, 8)}`;
        } else if (syncRoll === 1) {
          booking.calendarSyncStatus = "failed";
          booking.calendarSyncError = "Google Calendar belum terhubung di mode demo.";
        }
      }
      bookings.push(booking);
    }
  }

  const closedPeriods: ClosedPeriod[] = [
    {
      period: previousPeriod(previousPeriod(today.slice(0, 7))),
      closedAt: nowIso,
      closedBy: "Seed Demo",
    },
    {
      period: previousPeriod(previousPeriod(previousPeriod(today.slice(0, 7)))),
      closedAt: nowIso,
      closedBy: "Seed Demo",
    },
  ];
  const reviews: Review[] = [
    {
      id: reviewId(1),
      name: "Ayu Lestari",
      rating: 5,
      comment: "Riasan wisuda tahan lama dan hasilnya sesuai referensi. Proses booking lewat web juga mudah.",
      serviceName: "Makeup Wisuda",
      isPublished: true,
      createdAt: addMinutes(nowIso, -180),
      updatedAt: addMinutes(nowIso, -180),
    },
    {
      id: reviewId(2),
      name: "Fitri Handayani",
      rating: 4,
      comment: "Suka banget sama look natural untuk kondangan. Komunikasi via WhatsApp enak.",
      serviceName: "Makeup Pesta & Kondangan",
      isPublished: true,
      createdAt: addMinutes(nowIso, -420),
      updatedAt: addMinutes(nowIso, -420),
    },
    {
      id: reviewId(3),
      name: "Dinda Maharani",
      rating: 5,
      comment: "Persiapan photoshoot jadi lebih percaya diri. Detail eye makeup rapi.",
      serviceName: "Makeup Photoshoot",
      isPublished: true,
      createdAt: addMinutes(nowIso, -1440),
      updatedAt: addMinutes(nowIso, -1440),
    },
    {
      id: reviewId(4),
      name: "Rina Oktaviani",
      rating: 4,
      comment: "Paket engagement sesuai janji, on time saat hari acara.",
      serviceName: "Makeup Engagement",
      isPublished: true,
      createdAt: addMinutes(nowIso, -2880),
      updatedAt: addMinutes(nowIso, -2880),
    },
  ];

  const customerNotes: CustomerNote[] = [
    {
      id: "c0000000-0000-4000-8000-000000000001",
      phone: "6281234567801",
      notes: "Kulit sensitif, minta produk tanpa pewangi kuat.",
      updatedAt: addMinutes(nowIso, -240),
    },
    {
      id: "c0000000-0000-4000-8000-000000000002",
      phone: "6281234567802",
      notes: "Sudah pernah makeup pernikahan. Suka look klasik elegan.",
      updatedAt: addMinutes(nowIso, -480),
    },
    {
      id: "c0000000-0000-4000-8000-000000000004",
      phone: "6281234567804",
      notes: "Wisuda pagi, minta hasil tahan lama sampai sesi foto.",
      updatedAt: addMinutes(nowIso, -120),
    },
  ];

  return {
    settings,
    services,
    galleryCategories: gallery.categories,
    galleryItems: gallery.items,
    bookings,
    payments,
    weeklyHours,
    timeBlocks,
    accounts: SEED_ACCOUNTS,
    journals,
    journalLines,
    closedPeriods,
    expenses,
    reviews,
    customerNotes,
    bookingRequests: [],
    briefings: [],
    vouchers: [
      {
        id: "d0000000-0000-4000-8000-000000000001",
        code: "RIAS10",
        discountType: "percent",
        value: 10,
        minAmount: 0,
        isActive: true,
        createdAt: nowIso,
      },
    ],
  };
}

export const SEED_IDS = {
  svcId,
  accId,
  catId,
  itemId,
  bookingId,
  paymentId,
  journalId,
  lineId,
  expenseId,
  SLOT_STEP_MINUTES,
};
