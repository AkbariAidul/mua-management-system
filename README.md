# Aliyya MakeUp

Platform company profile dan booking jasa Make Up Artist untuk **Aliyya MakeUp**.

## Fitur

- Company profile + PWA installable.
- Katalog layanan dan harga.
- Booking per jam dan per sesi tanpa login klien.
- Konsultasi dan layanan custom melalui WhatsApp, dengan link penawaran khusus.
- Pembayaran manual melalui QRIS atau transfer bank, opsi lunas atau DP.
- Galeri dokumentasi hasil makeup per kategori.
- Kalender booking dan sinkronisasi Google Calendar.
- Dashboard admin responsif: sidebar di desktop, bottom bar di ponsel.
- Pencatatan akuntansi double-entry: bagan akun, jurnal, buku besar, neraca saldo, laba rugi, perubahan modal, neraca, arus kas, dan tutup buku.

## Stack

- Next.js (static export), TypeScript, Tailwind CSS
- Supabase (Postgres, Auth, Storage, Edge Functions)
- Cloudflare Pages (hosting gratis)
- Google Calendar API (service account)
- WhatsApp click-to-chat

## Menjalankan secara lokal

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Tanpa konfigurasi Supabase, aplikasi berjalan dalam **mode demo** memakai data lokal browser. Mode demo ditujukan untuk pratinjau UI dan alur. Data produksi memerlukan project Supabase.

## Dokumentasi

Lihat [docs/SETUP.md](docs/SETUP.md) untuk konfigurasi Supabase, Google Calendar, Cloudflare Pages, dan operasional.

## Lisensi

Kode milik proyek Aliyya MakeUp. Foto stok memakai lisensi bebas komersial; lihat [docs/ASSETS.md](docs/ASSETS.md).
