# Arsitektur

Dokumen ringkas untuk pengembang yang melanjutkan proyek ini. Untuk langkah konfigurasi layanan, lihat [SETUP.md](SETUP.md). Untuk sumber aset, lihat [ASSETS.md](ASSETS.md).

## Gambaran besar

- **Frontend**: Next.js App Router dengan `output: "export"` (situs statis murni, tanpa server Next). TypeScript, Tailwind CSS v4, font Fontsource. Semua halaman di-render di klien bila membutuhkan data.
- **Hosting**: Cloudflare Pages (folder `out/`).
- **Backend**: Supabase Free — Postgres + RLS, Auth (khusus owner), Storage, Edge Functions (Deno).
- **Tanpa env Supabase**, aplikasi otomatis memakai adapter demo berbasis `localStorage` supaya UI dan alur bisa dicoba.

Zona waktu bisnis: **WITA / `Asia/Makassar` (UTC+8, tanpa DST)**. Semua perhitungan tanggal, nomor jurnal, tutup buku, dan label memakai helper di `src/lib/time.ts` (frontend) dan `supabase/functions/_shared/wita.ts` (Edge Functions), bukan zona waktu browser.

## Struktur folder

```text
src/
  app/                       halaman (static export)
    page.tsx                 beranda company profile
    layanan/                 katalog layanan dan harga
    galeri/                  portofolio per kategori (dengan lightbox)
    booking/                 formulir booking + status/ (portal klien, token)
    offline/                 fallback service worker
    admin/login/             halaman login admin (Supabase Auth / demo)
    admin/(panel)/           panel admin: dashboard, booking, kalender, pembayaran,
                             layanan, galeri, beban, akuntansi/*, profil, pengaturan, lainnya
  components/                UI bersama, admin shell, modal pembayaran, tab akuntansi
  lib/
    types.ts                 tipe domain
    time.ts                  helper WITA
    booking.ts               slot, harga, DP, status pembayaran
    accounting.ts            validasi jurnal dan laporan keuangan
    image.ts                 kompresi gambar di browser ke WebP
    backend.ts               antarmuka Backend + helper env
    data/
      index.ts               memilih adapter (demo / supabase)
      demo.ts                adapter localStorage + seed
      supabase.ts            adapter Supabase (tabel, RPC, Edge Functions)
      seed.ts                data awal mode demo
public/
  manifest.webmanifest, sw.js, icons/, images/stock/, images/demo/
functions/api/admin-profile.ts  Cloudflare Pages Function: ubah profil admin lewat Supabase Admin API
supabase/
  migrations/0001_init.sql   skema, RLS, RPC, seed
  functions/                 Edge Functions + _shared
  tests/sql_check.mjs        uji migrasi memakai PGlite
  config.toml                verify_jwt per fungsi
scripts/                     optimasi gambar stok, generator ikon, perataan payload RSC
docs/                        SETUP, ASSETS, ARCHITECTURE
```

## Lapisan data

`src/lib/data/index.ts` mengekspor satu objek `backend` bertipe `Backend` (`src/lib/backend.ts`). Semua halaman memanggil `backend.*`; tidak ada halaman yang mengimpor Supabase langsung.

- `demoBackend`: state di `localStorage` (`aliyya.demo.state.v2`), sesi admin palsu di `aliyya.demo.session.v1` (email valid + password minimal 6 karakter). Data seed tanggal relatif terhadap hari ini dan mencakup semua modul admin (booking, pembayaran, konten, ulasan, blokir jadwal, beban, akuntansi, dan periode ditutup). Sidebar menampilkan badge total data per menu. Dipakai untuk pratinjau dan pengujian UI tanpa akun Supabase.
- `supabaseBackend`: membaca/menulis tabel langsung untuk operasi admin (dijaga RLS), dan memanggil Edge Function untuk operasi publik tanpa login. Profil admin (nama, email, password, foto) diubah lewat Cloudflare Pages Function `/api/admin-profile` yang memakai Supabase Admin API dengan `email_confirm: true`, lalu klien me-refresh sesi agar JWT memakai email baru. Perubahan email disinkronkan ke `admin_users` (trigger `0004_admin_profile.sql` atau PATCH dari Function) sehingga email baru langsung aktif tanpa tautan konfirmasi.

Perbedaan yang disengaja antar-adapter dijaga seminimal mungkin; logika bisnis murni (slot, harga, jurnal) tinggal di `src/lib/booking.ts` dan `src/lib/accounting.ts` dan diuji Vitest.

### Gambar

- Foto stok/ galeri diunggah admin lewat `backend.uploadAsset(kind, blob)` setelah dikompresi di browser (`compressImage` / `makeImageVariants` di `src/lib/image.ts`). Hasil: WebP penuh 1600 px, thumbnail 640 px.
- Bukti bayar dan struk beban dikompresi (`compressProof`, 1400 px) lalu diunggah ke bucket privat `proofs`; admin melihatnya lewat signed URL berumur 1 jam.
- Di mode demo, gambar disimpan sebagai data URL di `localStorage`. Kuota browser terbatas; adapter mengembalikan pesan yang jelas bila penyimpanan penuh.

## Logika booking

- Grid mulai setiap 30 menit di dalam jam buka mingguan. Layanan `session` memakai durasi tetap; layanan `hourly` memakai `minHours` sampai 8 jam. `bufferMinutes` setelah layanan ikut dihitung sebagai waktu terpakai.
- Slot yang mulai sebelum `now` (WITA) tidak ditawarkan. Slot bentrok dengan booking aktif, `time_blocks`, atau jadwal sibuk Google Calendar tidak ditawarkan.
- **Aturan penahanan slot**: status `confirmed`, `completed`, dan `awaiting_verification` selalu menahan slot. `pending_payment` hanya menahan slot sampai `holdExpiresAt`; lewat dari itu dianggap kedaluwarsa.
- Booking kedaluwarsa disapu menjadi `expired` dan pembayaran `pending`-nya ditolak dengan alasan "Kedaluwarsa: batas waktu pembayaran habis." (di demo saat data dimuat; di produksi saat portal klien dibuka).
- Jumlah orang wajib diisi, bilangan bulat 1 sampai 100. Total: `session` = harga × jumlah orang; `hourly` = harga per jam × jumlah jam × jumlah orang. Pembayaran penuh = total. DP = `round(total × dpPercent / 100)`, tersedia bila opsi DP aktif di **Pengaturan** dan klien memilih DP; jika tidak, tagihan penuh.
- Kode booking: `ALY-YYMMDD-XXXX` (tanggal WITA). Token portal: 32 karakter heksadesimal dari UUID tanpa tanda hubung, menjadi kunci link `/booking/status/?token=...`.

## Alur pembayaran dan portal klien

1. Klien memilih layanan, jadwal, jumlah orang, opsi bayar → `create-booking` memanggil RPC `secure_create_booking` 10 argumen (mengunci bentrok, memeriksa jam buka, grid 30 menit, blokir waktu, `external_busy` dari Google, lalu membuat booking `pending_payment` dan satu pembayaran `pending` sebesar `amountDue`). Bila overload 10 argumen belum ada sebelum migrasi `0009`, fungsi memakai RPC 9 argumen lama lalu mengoreksi total dan tagihan booking.
2. Klien membuka link status. Portal menampilkan instruksi transfer/QRIS dan tombol unggah bukti. `submit-proof` menerima `multipart/form-data` (token, metode, catatan, file WebP/JPG/PNG maks. 10 MB; file atau catatan wajib ada). Jika tidak ada pembayaran `pending` (mis. bukti sebelumnya ditolak), portal membuat pembayaran `pending` baru sebesar `amountDue`. Booking berubah menjadi `awaiting_verification`.
3. Admin memverifikasi di **Pembayaran**:
   - `admin_verify_payment` mencatat uang masuk (lihat bagian akuntansi), menambah `amountPaid`, mengonfirmasi booking, dan menghapus batas waktu tahan.
   - `admin_reject_payment` menandai pembayaran `rejected` beserta alasan (minimal 3 karakter). Jika belum ada pembayaran terverifikasi, booking kembali ke `pending_payment` dan batas waktu tahan diperpanjang dari `holdMinutes`; klien bisa mengunggah ulang.
4. Admin bisa mencatat pembayaran manual (`admin_record_payment`, langsung `verified`): kasir tunai, transfer yang sudah masuk, atau pelunasan setelah booking selesai. Pembayaran manual menggantikan bukti klien yang masih `pending` (bukti itu ditolak dengan alasan sistem).
5. Saat menyelesaikan booking berstatus `confirmed`, admin memilih status sisa tagihan: langsung lunas saat layanan selesai atau menjadi piutang usaha. Jika sisa langsung lunas, aplikasi mencatat satu jurnal gabungan: kas/bank (sisa), uang muka pelanggan (sudah dibayar), dan pendapatan jasa (total), lalu mencatat pembayaran sisa berstatus `verified`. Jika menjadi piutang, aplikasi mengakui pendapatan jasa dan mencatat sisa sebagai piutang usaha. Pelunasan piutang setelah booking selesai dicatat lewat **Catat Pembayaran**.
6. Pembatalan (`admin_cancel_booking`) hanya untuk booking yang belum `completed`. Jika ada uang masuk dan owner memilih akun pengembalian, sistem membuat jurnal balik: debit Uang Muka Pelanggan, kredit kas/bank. Jika tidak ada akun pengembalian, uang muka tetap menjadi liabilitas (tampil di UI). Pembayaran `pending` milik booking yang dibatalkan ditolak.

## Akuntansi (double-entry, akrual)

Akun sistem (kolom `accounts.system_key`) dipakai oleh jurnal otomatis:

| `system_key` | Akun |
| --- | --- |
| `cash`, `bank`, `qris` | Kas / bank / QRIS (semua `is_cash = true`) |
| `accounts_receivable` | Piutang Usaha (aset) |
| `customer_deposit` | Uang Muka Pelanggan (liabilitas) |
| `service_revenue` | Pendapatan Jasa Make Up (pendapatan) |
| `owner_equity` | Modal Pemilik (ekuitas) |

Aturan jurnal (diterapkan di RPC SQL, dicerminkan di `accounting.test.ts`, `demo.accounting.test.ts`, dan `sql_check.mjs`):

| Peristiwa | Debit | Kredit |
| --- | --- | --- |
| Pembayaran terverifikasi / dicatat (sebelum selesai), termasuk lunas di muka | Kas/bank tujuan | Uang Muka Pelanggan |
| Booking diselesaikan dengan sisa menjadi piutang (`admin_complete_booking`) | Uang Muka Pelanggan (bagian yang sudah dibayar) + Piutang Usaha (sisa) | Pendapatan Jasa (total) |
| Booking diselesaikan dengan sisa dilunasi saat itu (`admin_complete_booking_settled`) | Kas/bank tujuan (sisa) + Uang Muka Pelanggan (bagian yang sudah dibayar) | Pendapatan Jasa (total) |
| Pelunasan setelah selesai (`kind = settlement`) | Kas/bank tujuan | Piutang Usaha |
| Beban operasional (`admin_create_expense`) | Akun beban | Kas/bank tujuan |
| Pembatalan dengan pengembalian dana | Uang Muka Pelanggan | Kas/bank pengembalian |
| Beban dibatalkan (`admin_void_expense`) | Kas/bank | Akun beban |
| Jurnal manual / jurnal balik | sesuai input / dibalik | sesuai input / dibalik |

- Tidak ada hapus jurnal. Koreksi memakai jurnal balik bertanggal **hari ini (WITA)**, dengan `reversal_of` menunjuk jurnal asli; satu jurnal hanya bisa dibalik sekali dan jurnal balik tidak bisa dibalik lagi. `reversedJournalIds` mengecualikan jurnal asli yang sudah dibalik dari laporan laba rugi/arus kas agar tidak dihitung ganda.
- **Tutup buku** (`closed_periods`) hanya bisa untuk bulan sebelum bulan berjalan (WITA), tidak bisa dibuka kembali. Posting baru (beban, jurnal manual, tanggal jurnal otomatis) ditolak di periode tertutup; koreksi dilakukan dengan jurnal balik di periode berjalan.
- Laporan di `src/lib/accounting.ts`: neraca saldo (per tanggal), laba rugi, perubahan modal (termasuk laba belum ditutup secara kumulatif), neraca, arus kas, buku besar per akun. Semua laporan membaca jurnal + baris jurnal yang sama dari `localStorage`/Supabase sehingga tidak ada angka turunan yang disimpan ganda.
- Arus kas diklasifikasikan per jurnal berdasarkan akun lawan: lawan berupa aset non-kas non-piutang → investasi; ekuitas atau liabilitas non-uang-muka → pendanaan; selain itu → operasi (piutang, uang muka, pendapatan, beban).
- View SQL `public.public_settings` membuka kolom profil publik tanpa `google_calendar_id`.

## Skema Supabase (`supabase/migrations/0001_init.sql`)

Tabel: `admin_users`, `accounts`, `settings`, `bank_accounts`, `services`, `gallery_categories`, `gallery_items`, `weekly_hours`, `time_blocks`, `bookings`, `payments`, `journals`, `journal_lines`, `closed_periods`, `expenses`.

RLS:

- Publik (`anon`) hanya bisa membaca `public_settings`, rekening aktif, layanan aktif-publik, kategori galeri, foto galeri terbit, jam buka mingguan, dan memanggil `get_quote_service(token)`. Tabel transaksi, akuntansi, `settings` penuh, dan `time_blocks` tidak bisa dibaca publik.
- `authenticated` hanya mendapat akses penuh jika `public.is_admin()` bernilai benar (email ada di `admin_users`, case-insensitive). Fungsi admin memakai `_require_admin()` dan `security definer`.
- Storage: bucket `gallery` publik (tulis hanya admin), bucket `proofs` privat (baca/tulis langsung hanya admin; klien mengunggah lewat Edge Function dengan service role).

RPC: `get_quote_service`, `secure_create_booking` (hanya `service_role`; migrasi `0009` menambah overload 10 argumen dengan `p_people_count` wajib, overload 9 argumen lama tetap ada), `admin_save_settings`, `admin_verify_payment`, `admin_reject_payment`, `admin_record_payment`, `admin_complete_booking`, `admin_complete_booking_settled`, `admin_cancel_booking`, `admin_create_expense`, `admin_void_expense`, `admin_save_account`, `admin_toggle_account`, `admin_create_journal`, `admin_reverse_journal`, `admin_close_period`.

Fungsi internal: `_assert_period_open`, `_post_journal`, `_account_by_key`, `_cash_account`, `_wita_today`, `_admin_email`, `_derive_payment_status`.

## Edge Functions (`supabase/functions/`)

| Fungsi | Masukan | Keluaran |
| --- | --- | --- |
| `availability` | `{ serviceId, quoteToken?, fromDate, days, hours? }` | `{ days: DayAvailability[] }` |
| `create-booking` | `CreateBookingInput` (lihat `src/lib/backend.ts`) | `{ booking, payment }` |
| `booking-portal` | JSON `{ action: "status", token }` atau multipart `action=submit-proof` | `{ data: BookingWithPayments \| null }` / `{ ok: true }` |
| `sync-calendar` | `{ action: "busy", fromDate, toDate }` atau `{ action: "sync", bookingId }` | `{ events }` / `{ googleEventId, status, error? }` |

- `availability` dan `create-booking` membaca free/busy Google secara best-effort: jika Google gagal, situs tetap jalan dan error dicatat di log fungsi.
- `create-booking` memverifikasi Cloudflare Turnstile hanya jika secret `TURNSTILE_SECRET_KEY` terisi.
- `booking-portal` menyapu booking `pending_payment` yang lewat batas tahan menjadi `expired` dan menolak bukti `pending`-nya. Portal tidak pernah mengembalikan `googleCalendarId`.
- `sync-calendar` memverifikasi token admin lewat `auth.getUser` + tabel `admin_users`. Sinkronisasi hanya untuk booking `confirmed`/`completed`; acara memuat ringkasan booking dan pengingat popup dari `settings.reminder_minutes` (default 1440 dan 120 menit). Jika acara sudah dihapus di Google (404/410), acara dibuat ulang. Kegagalan Google disimpan di `calendar_sync_status = 'failed'` beserta pesan error, lalu dikembalikan sebagai `{ status: "failed", error }`.
- Google memakai service account: JWT RS256 ditandatangani dengan WebCrypto, ditukar menjadi access token (di-cache per instance), scope `https://www.googleapis.com/auth/calendar`.

## PWA

- `public/manifest.webmanifest` + ikon di `public/icons/` (192, 512, maskable, apple-touch).
- `public/sw.js` (versi `riasflow-v9`) melakukan precache kerangka halaman (beranda, layanan, galeri, booking, status, offline, manifest, ikon), network-first untuk navigasi (fallback `/offline/`), cache-first untuk `/_next/static/`, stale-while-revalidate untuk gambar. Permintaan ke Supabase, Edge Functions (`/functions/v1/`), dan semua rute `/admin` tidak pernah di-cache agar data admin dan bukti bayar tidak tersimpan di cache publik perangkat bersama.
- Ikon dan manifest memungkinkan "Install app" di Chrome/Edge/Android; `InstallButton` memakai event `beforeinstallprompt`.

## Keamanan

- Rahasia hanya di Edge Function secrets: `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_PRIVATE_KEY`, `GOOGLE_CALENDAR_ID` (opsional), `TURNSTILE_SECRET_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, dan `VAPID_PUBLIC_KEY` (opsional). `SUPABASE_SERVICE_ROLE_KEY` otomatis tersedia di Edge Functions.
- Frontend hanya memegang `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `NEXT_PUBLIC_SITE_URL`.
- Semua operasi uang dan stok dilakukan di RPC SQL dengan `security definer` dan `_require_admin()`; frontend tidak menulis langsung ke tabel `bookings`, `payments`, `journals`, `journal_lines`, `expenses`, `closed_periods`, `settings`.
- Token portal hanya membuka satu booking; tidak ada data booking lain yang bisa diakses dengan token tersebut.

## Pengujian dan verifikasi yang sudah dijalankan

- `pnpm test`: Vitest untuk logika booking, laporan akuntansi, dan alur pembayaran demo (36 tes).
- `pnpm test:sql` — PGlite (Postgres WASM) menjalankan seluruh migrasi lalu menguji RLS (anon, authenticated non-admin, admin), pembuatan booking, verifikasi/penolakan/record pembayaran, penyelesaian + pelunasan, pelunasan langsung dalam satu jurnal, pembatalan, beban + void, bagan akun, jurnal manual + balik, tutup buku, pengaturan, dan keseimbangan seluruh jurnal (26 kelompok pemeriksaan).
- `deno check` untuk keempat Edge Function dan `_shared`.
- `pnpm typecheck`, `pnpm lint`, `pnpm build` (32 rute statis). `scripts/flatten-rsc.mjs` menyalin payload RSC ke nama datar yang diminta klien; ini menangani bug path di build Windows dan tidak mengubah apa pun saat build di Linux/Cloudflare.

## Batasan dan pekerjaan lanjutan

- **Belum diuji live** terhadap project Supabase sungguhan: Docker tidak tersedia di mesin pengembangan, jadi PGlite hanya memverifikasi SQL; Edge Function baru lolos `deno check` dan belum dijalankan terhadap PostgREST, Supabase Auth, Storage, Google Calendar asli, atau Turnstile.
- Tidak ada pembuatan booking manual/walk-in dari admin; semua booking masuk lewat formulir publik.
- Tidak ada payment gateway, WhatsApp API berbayar, pajak, gaji, inventaris, atau aplikasi native.
- Sinkronisasi Google satu arah dan hanya untuk booking `confirmed`/`completed`; menghapus booking di aplikasi tidak menghapus acara di Google.
- Booking dan jurnal tidak bisa dihapus; koreksi lewat pembatalan, jurnal balik, atau tutup buku.
- Foto stok Pexels hanya ilustrasi; ganti dengan foto asli sebelum promosi jangka panjang.
