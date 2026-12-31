# RiasFlow

Platform company profile dan booking jasa Make Up Artist untuk **RiasFlow**. Situs statis PWA berbahasa Indonesia dengan backend Supabase, pembayaran manual QRIS/transfer bank, sinkronisasi Google Calendar, panel admin, dan pembukuan double-entry.

## Fitur

- Company profile + PWA installable (bisa dipasang di HP/desktop, ada mode offline dasar).
- Katalog layanan dan harga (per sesi atau per jam).
- Booking per jam dan per sesi tanpa login klien; slot bentrok dicegah di server.
- Konsultasi dan layanan custom via WhatsApp, dengan link penawaran khusus `/booking/?quote=TOKEN`.
- Pembayaran manual via QRIS atau transfer bank, opsi lunas atau DP. Persentase DP dan batas waktu tahan slot bisa diatur owner.
- Galeri dokumentasi per kategori (Wisuda, Pernikahan, Engagement, Pesta, Photoshoot, Produk).
- Ulasan pelanggan langsung tampil di beranda dan bisa dikelola admin (`/admin/ulasan`).
- Data publik dan admin menyegarkan otomatis setelah perubahan (Supabase Realtime).
- Kalender admin (booking terisi + kosong) dan sinkronisasi satu arah ke Google Calendar owner, termasuk pengingat di HP.
- Panel admin responsif: sidebar di desktop, bottom bar bergaya aplikasi di ponsel.
- Akuntansi double-entry: bagan akun, jurnal umum, buku besar, neraca saldo, laba rugi, perubahan modal, neraca, arus kas, tutup buku, dan beban operasional.

## Stack

- Next.js App Router (static export) + TypeScript + Tailwind CSS v4
- Supabase Free (Postgres + RLS, Auth, Storage, Edge Functions Deno)
- Cloudflare Pages (hosting) dan Cloudflare Turnstile (opsional)
- Google Calendar API (service account)
- WhatsApp click-to-chat

Semua layanan di atas bisa dipakai dengan paket gratis.

## Mode demo lokal

```powershell
pnpm install
Copy-Item .env.example .env.local
pnpm dev
```

Tanpa `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY`, aplikasi berjalan dalam **mode demo**: data disimpan di `localStorage` browser dan login admin memakai akun contoh (`admin@riasflow.local` / `demo1234`, sudah terisi otomatis di formulir). Mode ini hanya untuk pratinjau UI dan latihan alur, bukan untuk pelanggan asli.

## Produksi

Ikuti [docs/SETUP.md](docs/SETUP.md): buat project Supabase (Singapore), jalankan migrasi SQL, buat akun admin, deploy Edge Functions, hubungkan Google Calendar, lalu deploy ke Cloudflare Pages.

## Perintah

| Perintah | Kegunaan |
| --- | --- |
| `pnpm dev` | Jalankan situs lokal. |
| `pnpm build` | Build static export ke `out/`. |
| `pnpm test` | Unit test logika booking dan akuntansi. |
| `pnpm test:sql` | Uji migrasi SQL, RLS, RPC, dan seed Supabase dengan PGlite (tanpa Docker). |
| `pnpm seed:sql` | Buat ulang `supabase/seed.sql` dari seed demo aplikasi. |
| `pnpm seed:remote -- --yes` | Isi project Supabase langsung dengan data demo. |
| `pnpm typecheck` | Pemeriksaan TypeScript. |
| `pnpm lint` | ESLint. |
| `pnpm optimize:images` | Regenerasi varian WebP foto stok. |

## Dokumentasi

- [docs/SETUP.md](docs/SETUP.md) — setup Supabase, Edge Functions, Google Calendar, Turnstile, Cloudflare Pages, operasional.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — arsitektur, alur data, aturan akuntansi, batasan.
- [docs/ASSETS.md](docs/ASSETS.md) - sumber dan lisensi foto stok Pexels, font, dan aset demo.
- [DESIGN.md](DESIGN.md) - sistem desain (warna, tipografi, aturan komponen).

## Lisensi

Kode milik proyek RiasFlow. Foto stok memakai lisensi bebas komersial Pexels; lihat [docs/ASSETS.md](docs/ASSETS.md).
