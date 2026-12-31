# Panduan Setup dan Operasional

Panduan ini untuk owner (atau pengembang) yang menghubungkan situs ke layanan produksi gratis: **Supabase**, **Cloudflare Pages**, **Google Calendar**, dan opsional **Cloudflare Turnstile**.

Tanpa langkah ini, situs tetap jalan dalam **mode demo lokal** (data tersimpan di browser pengunjung, hanya untuk pratinjau). Mode demo tidak cocok untuk pelanggan asli.

## Ringkasan layanan

| Bagian | Layanan | Paket |
| --- | --- | --- |
| Hosting situs | Cloudflare Pages | Free |
| Database, login admin, file, Edge Functions | Supabase | Free (region Singapore) |
| Sinkronisasi kalender | Google Cloud (Calendar API + service account) | Free |
| Verifikasi formulir anti-bot (opsional) | Cloudflare Turnstile | Free |

Kuota free tier bisa berubah. Cek halaman harga resmi masing-masing layanan sebelum rilis.

## Prasyarat

- Akun GitHub yang berisi repo `AkbariAidul/mua-management-system`.
- Akun Supabase (boleh akun baru khusus proyek ini).
- Akun Cloudflare.
- Akun Google (Gmail/Google Workspace) untuk kalender owner.
- Di komputer pengembang: Node.js 20.9 atau lebih baru, pnpm 10, dan akses internet. Docker **tidak** diperlukan untuk deploy.

---

## 1. Buat project Supabase

1. Masuk ke [supabase.com](https://supabase.com) lalu **New project**.
2. Isi nama (mis. `riasflow`), database password, dan pilih **region Singapore** (`ap-southeast-1`).
3. Tunggu 1–2 menit sampai project siap.
4. Buka **Project Settings → API**. Catat:
   - **Project URL** (mis. `https://abcdefgh.supabase.co`)
   - **anon / publishable key**
5. Jangan pernah menaruh **service_role key** di frontend, GitHub, atau variabel `NEXT_PUBLIC_*`. Key itu dipakai Edge Functions Supabase (otomatis tersedia) dan server-side Cloudflare Pages Function `/api/admin-profile` (simpan sebagai secret di Cloudflare Pages, jangan plain text).

## 2. Jalankan skema database

File `supabase/migrations/0001_init.sql` membuat semua tabel, RLS, fungsi RPC, bucket Storage (`gallery` publik, `proofs` privat), dan data contoh (20 akun, 1 rekening, 7 layanan, 6 kategori, 24 foto galeri). Jalankan juga `0002_reviews_realtime_brand.sql`, `0003_brand_riasflow.sql`, `0004_admin_profile.sql`, `0005_usage_stats.sql`, `0006_reviews_auto_publish.sql`, `0007_complete_booking_settled.sql`, `0008_operations_roles_push.sql`, dan `0009_booking_people_count.sql` untuk ulasan, realtime, nama brand terbaru, sinkronisasi profil admin, ukuran data aplikasi, ulasan yang langsung tampil di beranda, pelunasan sisa dalam satu jurnal gabungan saat jasa selesai, detail lokasi booking, peran staf, catatan pelanggan, Web Push, serta jumlah orang wajib dengan total layanan dikali jumlah orang. Untuk database yang sudah berjalan, cukup jalankan `0006`, `0007`, `0008`, lalu `0009` secara berurutan.

**Cara termudah (SQL Editor):**

1. Supabase Dashboard → **SQL Editor** → **New query**.
2. Salin seluruh isi file migrasi di `supabase/migrations/` secara berurutan (`0001` sampai `0009`), tempel, lalu **Run**.
3. Pastikan tidak ada error.

**Cara alternatif (Supabase CLI):**

```bash
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase db push
```

`<project-ref>` terlihat di URL dashboard (`https://supabase.com/dashboard/project/<project-ref>`).

Migrasi hanya perlu dijalankan sekali pada project baru. Jangan jalankan ulang di project yang sudah berisi data tanpa memeriksa isinya; seed memakai `on conflict do nothing` tetapi sebaiknya hindari.

**Seed data demo lengkap (opsional):**

Data demo berisi 117 booking, 152 pembayaran, 217 jurnal, 487 baris jurnal, 28 beban, 4 ulasan, blokir jadwal, dan periode ditutup. Sumbernya sama dengan mode demo lokal (`src/lib/data/seed.ts`).

**Cara langsung tanpa copy-paste (disarankan):**

1. Jalankan migrasi `0001` sampai `0009` terlebih dahulu.
2. Buka Supabase Dashboard → **Project Settings** → **API Keys**, salin service role key atau secret key.
3. Tambahkan ke `.env.local` (file ini sudah diabaikan Git):
   `SUPABASE_SERVICE_ROLE_KEY=isi-key`
4. Jalankan `pnpm seed:remote -- --yes`.

Jangan pernah commit atau membagikan service role key. Script ini membersihkan data operasional lewat API lalu memasukkan data demo terbaru dengan tanggal relatif terhadap hari ini.

**Alternatif lewat SQL Editor:**

File `supabase/seed.sql` berisi SQL lengkap. Jika editor terasa berat, pakai cara di atas. Untuk membuat ulang file dengan tanggal terbaru, jalankan `pnpm seed:sql`, lalu tempel seluruh isi file di **SQL Editor** → **New query** → **Run**.

**Peringatan:** seeder mengosongkan seluruh data operasional (booking, pembayaran, jurnal, beban, ulasan, layanan, galeri, dan pengaturan), lalu mengisi ulang dengan data demo. Tabel `admin_users`, pengguna Authentication, dan file Storage tidak dihapus. Hanya jalankan pada project demo atau setelah backup data production.

## 3. Buat akun admin

1. Supabase Dashboard → **Authentication → Users → Add user → Create new user**.
2. Isi email dan password owner, centang **Auto Confirm User** (atau konfirmasi lewat email).
3. Buka **SQL Editor**, jalankan:

   ```sql
   insert into public.admin_users (email, role)
   values ('email-owner@gmail.com', 'owner')
   on conflict (email) do update set role = excluded.role;
   ```

   Ganti dengan email admin yang sama persis. Hanya email di tabel `admin_users` yang boleh membuka panel admin.

4. **Peran admin:** setelah migrasi `0008`, kolom `role` berisi `owner` atau `staff`. Admin lama otomatis menjadi `owner`; admin baru default-nya `staff`. Owner melihat semua menu, termasuk akuntansi, beban, pengaturan, dan Web Push. Staf hanya melihat booking, pembayaran, kalender, tindak lanjut, piutang, pelanggan, layanan, galeri, dan ulasan. Untuk menambah staf baru, buat akun Authentications lalu jalankan:

   ```sql
   insert into public.admin_users (email, role)
   values ('email-staff@gmail.com', 'staff')
   on conflict (email) do update set role = excluded.role;
   ```

   Untuk mengubah admin menjadi owner:

   ```sql
   update public.admin_users set role = 'owner' where email = 'email-owner@gmail.com';
   ```

5. Disarankan: **Authentication → Sign In / Providers → Email**, matikan opsi yang mengizinkan pendaftaran publik (*Allow new users to sign up*), supaya tidak ada orang lain yang membuat akun. Panel admin tetap aman karena dijaga tabel `admin_users`, tetapi menutup pendaftaran lebih rapi.

Login admin ada di `/admin/login`.

## 4. Deploy Edge Functions

Ada lima fungsi di `supabase/functions/`:

| Fungsi | Akses | Kegunaan |
| --- | --- | --- |
| `availability` | publik | Menghitung slot kosong dari booking aktif, blokir waktu, jam buka, dan Google Calendar. |
| `create-booking` | publik | Membuat booking + pembayaran tertunda lewat RPC `secure_create_booking` (anti-bentrok, Turnstile opsional). |
| `booking-portal` | publik dengan token | Menampilkan status booking dan menerima unggahan bukti bayar. |
| `sync-calendar` | admin | Membaca jadwal sibuk Google Calendar dan menulis/memperbarui acara booking. |
| `send-push` | admin | Mengirim notifikasi Web Push ke perangkat owner, mis. saat booking dibatalkan. |

Semua fungsi memverifikasi otorisasinya sendiri. Karena itu `supabase/config.toml` menyetel `verify_jwt = false` untuk kelimanya; `sync-calendar` dan `send-push` tetap mewajibkan token admin, sedangkan tiga fungsi lain hanya melayani data publik atau token booking.

**Deploy (CLI, tanpa Docker):**

```bash
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase functions deploy availability
npx supabase functions deploy create-booking
npx supabase functions deploy booking-portal
npx supabase functions deploy sync-calendar
npx supabase functions deploy send-push
```

Folder `_shared` ikut ter-bundle otomatis oleh CLI.

**Atur secret** untuk Google Calendar (langkah 5), Turnstile (langkah 6), dan Web Push (opsional). Contoh setelah nilainya tersedia:

```powershell
npx supabase secrets set GOOGLE_SERVICE_ACCOUNT_EMAIL="nama@proyek.iam.gserviceaccount.com" GOOGLE_PRIVATE_KEY='-----BEGIN PRIVATE KEY-----\n...isi key...\n-----END PRIVATE KEY-----\n' GOOGLE_CALENDAR_ID="email-owner@gmail.com" TURNSTILE_SECRET_KEY="isi-secret-turnstile"
```

- Di PowerShell, gunakan kutip tunggal untuk `GOOGLE_PRIVATE_KEY` agar karakter `\n` tersimpan literal; kode fungsi mengubah `\n` menjadi baris baru.
- Di Bash/macOS/Linux, kutip ganda dengan `\n` juga bekerja, atau pakai kutip tunggal.
- Secret juga bisa diisi lewat Dashboard → **Edge Functions → Secrets** (tempel private key utuh dengan baris baru asli).
- `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY` sudah otomatis tersedia di Edge Functions; tidak perlu diisi manual.
- Setelah mengubah secret, fungsi langsung memakai nilai baru tanpa deploy ulang.

**Web Push (opsional):**

1. Buat pasangan kunci VAPID di komputer pengembang:

   ```bash
   npx web-push generate-vapid-keys
   ```

   Perintah ini menampilkan **Public Key** dan **Private Key** (format base64url). Simpan keduanya di tempat aman, jangan di-commit ke Git.

2. Isi secret Edge Functions lewat Supabase CLI:

   ```powershell
   npx supabase secrets set VAPID_PRIVATE_KEY="isi-private-key" VAPID_SUBJECT="mailto:email-owner@gmail.com"
   ```

   `VAPID_SUBJECT` boleh berupa `mailto:` email owner atau URL `https://` situs. Jika `VAPID_PUBLIC_KEY` tidak diisi sebagai secret, fungsi `send-push` menghitung kunci publik dari private key. Opsional, isi juga `VAPID_PUBLIC_KEY` dengan public key yang sama:

   ```powershell
   npx supabase secrets set VAPID_PUBLIC_KEY="isi-public-key"
   ```

3. Buka Cloudflare Pages → project situs → **Settings → Environment variables**. Tambahkan variabel `NEXT_PUBLIC_VAPID_PUBLIC_KEY` berisi **Public Key** yang sama, untuk **Production** (dan Preview bila dipakai). Variabel `NEXT_PUBLIC_*` dibaca saat build, jadi jalankan ulang deploy setelah mengubahnya.

4. Tanpa kunci VAPID, tombol notifikasi disembunyikan dan semua notifikasi dilewati tanpa mengganggu booking. Setelah owner mengaktifkan notifikasi di panel admin, langganan perangkat disimpan di tabel `push_subscriptions` (perlu migrasi `0008`). Notifikasi otomatis dikirim untuk booking baru, bukti pembayaran masuk, dan pembatalan booking.

## 5. Google Calendar (satu arah)

Tujuan: booking berstatus **Terkonfirmasi** atau **Selesai** ditulis ke Google Calendar owner, dan jadwal sibuk di Google Calendar ikut memblokir slot di situs.

### 5a. Buat service account

1. Buka [Google Cloud Console](https://console.cloud.google.com), buat project baru (mis. `RiasFlow Calendar`).
2. **APIs & Services → Library**, cari **Google Calendar API**, klik **Enable**.
3. **APIs & Services → Credentials → Create credentials → Service account**.
   - Nama bebas, mis. `riasflow-calendar`. Lanjutkan sampai selesai.
4. Buka service account tersebut → **Keys → Add key → Create new key → JSON**. File JSON terunduh.
5. Dari file JSON, ambil dua nilai:
   - `client_email` → untuk secret `GOOGLE_SERVICE_ACCOUNT_EMAIL`
   - `private_key` → untuk secret `GOOGLE_PRIVATE_KEY`
6. Simpan file JSON di tempat aman dan **jangan di-commit ke Git**.

### 5b. Bagikan kalender owner ke service account

1. Buka [Google Calendar](https://calendar.google.com) dengan akun owner.
2. Di daftar kalender, arahkan kursor ke kalender yang dipakai, klik ikon tiga titik → **Settings and sharing**.
3. Bagian **Share with specific people or groups → Add people or groups**, masukkan `client_email` service account, pilih izin **Make changes to events** (*Membuat perubahan pada acara*), lalu kirim/undang.
4. Masih di halaman yang sama, bagian **Integrate calendar**, salin **Calendar ID** (bentuknya `email-owner@gmail.com` atau `...@group.calendar.google.com`).

### 5c. Isi secret dan ID kalender

1. Simpan secret `GOOGLE_SERVICE_ACCOUNT_EMAIL` dan `GOOGLE_PRIVATE_KEY` (langkah 4).
2. Login ke panel admin → **Pengaturan → Google Calendar**, tempel **ID Google Calendar owner**, lalu **Simpan**.

Pengingat di HP owner: acara yang dibuat berisi pengingat popup **1 hari** dan **2 jam** sebelum acara. Aktifkan notifikasi aplikasi Google Calendar di HP. Nilai pengingat tersimpan di kolom `settings.reminder_minutes` (satuan menit). Untuk mengubahnya:

```sql
update public.settings set reminder_minutes = array[1440, 120, 30] where id = 1;
```

Penting:

- Integrasi ini **satu arah**. Mengubah jam acara langsung di Google Calendar tidak mengubah data booking di situs. Menekan **Sinkronkan** ulang dari panel admin akan memperbarui acara di Google.
- Jika acara dihapus di Google Calendar, sinkronisasi berikutnya akan membuat ulang acara.
- Halaman publik dan klien tidak pernah menerima ID Google Calendar owner.
- Jika Google Calendar belum dikonfigurasi atau gagal, pembuatan booking di situs tetap berjalan; panel admin menampilkan pesan error sinkronisasi.
- Sinkronisasi berjalan otomatis setelah owner memverifikasi pembayaran, atau manual lewat tombol **Sinkronkan** di halaman **Kalender** dan detail booking.

## 6. Cloudflare Turnstile (opsional, disarankan)

Melindungi formulir booking dari bot.

Widget `RiasFlow Booking` (mode *Non-interactive*) sudah dibuat di akun Cloudflare untuk hostname `riasflow.pages.dev`, `localhost`, dan `127.0.0.1`. Site key sudah dipasang di environment variable Cloudflare Pages (`NEXT_PUBLIC_TURNSTILE_SITE_KEY`). Secret key tetap harus dipasang di Supabase Edge Functions (`TURNSTILE_SECRET_KEY`) sebelum produksi; ambil dari Cloudflare Dashboard → Turnstile → widget tersebut.

Skrip Turnstile dimuat sejak halaman booking dibuka agar widget lebih cepat muncul. Token Turnstile berlaku 5 menit dan hanya bisa diverifikasi sekali. Widget di situs memakai refresh otomatis, mencoba ulang otomatis dua kali saat challenge gagal, menampilkan tombol coba lagi saat gagal, dan meminta token baru setelah percobaan booking gagal.

Jika membuat widget baru dari nol:

1. Cloudflare Dashboard → **Turnstile → Add widget**. Pilih mode *Non-interactive*.
2. Tambahkan hostname situs (mis. `riasflow.pages.dev` dan domain kustom bila ada).
3. Salin **Site Key** → variabel `NEXT_PUBLIC_TURNSTILE_SITE_KEY` di Cloudflare Pages.
4. Salin **Secret Key** → `TURNSTILE_SECRET_KEY` di secret Supabase Edge Functions (langkah 4).

Aturan: isi **keduanya** atau **kosongkan keduanya**. Jika hanya site key terisi, widget muncul tetapi server tidak memeriksa. Jika hanya secret yang terisi, server menolak semua booking baru karena token tidak ada.

## 7. Deploy situs ke Cloudflare Pages

Proyek Cloudflare Pages `riasflow` sudah terhubung ke repo GitHub `AkbariAidul/mua-management-system` (branch produksi `main`) dengan domain `https://riasflow.pages.dev`. Setiap push ke `main` memicu deploy produksi otomatis. Folder `functions/` berisi Cloudflare Pages Function `/api/admin-profile` untuk perubahan profil admin.

Jika membuat proyek baru dari nol:

1. Push repo ke GitHub (`main`).
2. Cloudflare Dashboard → **Workers & Pages → Create → Pages → Connect to Git**, pilih repo.
3. Konfigurasi build:
   - **Framework preset**: None
   - **Build command**: `pnpm build`
   - **Build output directory**: `out`
   - **Root directory**: `/` (biarkan kosong)
4. **Environment variables** (Production, boleh juga untuk Preview):

   | Variabel | Nilai |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL Supabase |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon/publishable key Supabase |
   | `NEXT_PUBLIC_SITE_URL` | `https://<nama-project>.pages.dev` (ganti bila pakai domain kustom) |
   | `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | site key Turnstile (opsional) |
   | `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | kunci publik VAPID Web Push (opsional) |
   | `SUPABASE_SERVICE_ROLE_KEY` | service role key Supabase (wajib tipe *Secret*, untuk Function `/api/admin-profile`) |
   | `NODE_VERSION` | `22` (tambahkan bila build gagal karena versi Node) |

5. **Save and Deploy**. Karena situs memakai static export (`out/`), semua nilai `NEXT_PUBLIC_*` ditanam saat build. Setelah mengubah variabel, lakukan **Retry deployment** / deploy ulang.
6. Domain kustom (opsional): **Custom domains → Set up a custom domain**. Jangan lupa perbarui `NEXT_PUBLIC_SITE_URL` lalu deploy ulang.
7. Simpan `SUPABASE_SERVICE_ROLE_KEY` sebagai secret di Environment variables (Production dan Preview) sebelum menguji perubahan email atau password dari halaman **Profil**. Perubahan email langsung aktif tanpa tautan konfirmasi ke email lama atau baru; sesi admin diperbarui otomatis setelah disimpan.

Cloudflare Pages dan Supabase Edge Functions sudah memakai CORS yang longgar (`*`) untuk mempermudah; ini aman karena autentikasi memakai token, bukan cookie.

## 8. Daftar periksa setelah go-live

1. Buka beranda, `/layanan`, `/galeri`, `/booking`. Pastikan foto tampil (`.webp`) dan tombol WhatsApp mengarah ke nomor owner (atur di **Pengaturan → Profil**).
2. Login `/admin/login` dengan akun admin. Jika muncul pesan "Akun ini bukan admin", ulangi langkah 3.
3. Di **Pengaturan**, lengkapi profil, nomor WhatsApp, rekening, QRIS asli, persentase DP, batas waktu pembayaran, jam buka mingguan, dan ID Google Calendar.
4. Buat booking uji coba dari `/booking`. Simpan link status (`/booking/status/?token=...`). Buka tombol **Lihat invoice atau cetak** di halaman status dan invoice di detail booking admin untuk memastikan cetak/PDF bekerja.
5. Unggah bukti bayar di halaman status. Di panel admin → **Pembayaran**, verifikasi. Pastikan:
   - booking menjadi **Terkonfirmasi**,
   - jurnal otomatis muncul di **Akuntansi → Jurnal Umum** (debit kas/bank, kredit Uang Muka Pelanggan),
   - acara muncul di Google Calendar owner (sinkron otomatis setelah verifikasi; jika gagal, klik **Sinkronkan** di halaman Kalender atau detail booking).
6. Uji **Selesaikan** booking. Untuk booking yang baru membayar DP, pilih apakah sisa tagihan dilunasi saat layanan selesai (masuk kas/bank) atau menjadi piutang usaha. Pastikan pendapatan diakui saat booking selesai. Uji **Catat Pembayaran** untuk melunasi piutang setelah booking selesai.
7. Uji halaman **Tindak lanjut**, **Piutang**, dan **Pelanggan**. Isi catatan pelanggan, unduh CSV, lalu coba tombol WhatsApp tagihan. Bila ingin menguji peran staf, buat akun staf seperti di langkah 3 dan pastikan menu akuntansi, beban, pengaturan, serta Web Push tidak tampil untuk staf.
8. Buka mode demo lokal (`pnpm dev` tanpa `.env.local`) bila ingin mencoba alur lain seperti pembatalan, beban, tutup buku tanpa menyentuh data produksi.

Data booking uji coba sebaiknya bukan data pelanggan asli. Aplikasi tidak menyediakan hapus booking; koreksi dilakukan lewat pembatalan dan jurnal balik agar jejak akuntansi tetap utuh.

## 9. Operasional dan batasan free tier

- **Project Supabase Free bisa di-pause** setelah tidak ada aktivitas selama sekitar satu minggu. Selama pause, situs tidak bisa membaca/menulis data. Buka dashboard Supabase secara berkala untuk mengaktifkan kembali, atau pertimbangkan paket berbayar bila trafik sudah rutin.
- **Backup**: paket Free tidak menyediakan pemulihan titik waktu. Lakukan ekspor berkala dari Supabase (Table Editor → Export CSV, atau `pg_dump` dengan connection string) dan simpan di luar repo. Data akuntansi tidak boleh dihapus manual dari database.
- **Storage**: bucket `proofs` bersifat privat. Bukti bayar diakses lewat signed URL berumur 1 jam yang dibuat Edge Function / admin.
- **Edge Functions**: `booking-portal` menolak unggahan bukti lebih dari 10 MB dan hanya menerima WebP, JPG, atau PNG. Situs mengompresi gambar di browser sebelum diunggah.
- **Kuota**: Cloudflare Pages Free umumnya tidak membatasi bandwidth untuk aset statis; Supabase dan Google memiliki kuota harian/bulanan sendiri. Pantau pemakaian di dashboard masing-masing.

## 10. Pengembangan lokal dan pengujian

```powershell
pnpm install
Copy-Item .env.example .env.local
pnpm dev
```

- Kosongkan `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY` untuk mode demo lokal.
- Isi keduanya untuk mencoba backend Supabase dari komputer lokal; daftarkan `http://localhost:3000` sebagai hostname Turnstile bila memakai Turnstile.

Perintah pemeriksaan:

| Perintah | Kegunaan |
| --- | --- |
| `pnpm test` | Unit test logika booking dan akuntansi (Vitest). |
| `pnpm test:sql` | Uji migrasi SQL, RLS, dan RPC memakai PGlite (Postgres WASM, tanpa Docker). |
| `pnpm typecheck` | Pemeriksaan TypeScript. |
| `pnpm lint` | ESLint. |
| `pnpm build` | Build static export ke `out/`. |
| `pnpm optimize:images` | Regenerasi varian WebP dari foto stok. |

## 11. Pemecahan masalah

| Gejala | Penyebab umum | Solusi |
| --- | --- | --- |
| Login gagal "Akun ini bukan admin" | Email belum ada di `admin_users` | Jalankan `insert into public.admin_users (email) ...` sesuai langkah 3. |
| Login gagal di mode produksi | Email belum dikonfirmasi | Konfirmasi user di Authentication → Users. |
| Situs menampilkan data demo padahal sudah deploy | Env `NEXT_PUBLIC_SUPABASE_URL` / `ANON_KEY` belum terisi saat build | Isi variabel di Cloudflare Pages lalu deploy ulang. |
| Booking gagal "Verifikasi keamanan belum selesai" | `TURNSTILE_SECRET_KEY` terpasang tetapi site key tidak ada / token tidak terkirim | Isi kedua variabel Turnstile atau kosongkan keduanya. |
| Widget menampilkan "Verifikasi keamanan belum berhasil" | Ekstensi, pemblokir iklan, atau DevTools terbuka memblokir challenge Turnstile (misalnya kode 600010) | Tutup DevTools, matikan pemblokir untuk situs, atau coba browser lain. Widget sudah mencoba ulang otomatis dua kali. |
| Sinkron Google gagal dengan pesan membagikan kalender | Kalender belum dibagikan ke `client_email` service account | Ulangi langkah 5b dengan izin *Make changes to events*. |
| Sinkron Google gagal "ID Google Calendar belum diisi" | Kolom ID kalender kosong | Isi di **Pengaturan → Google Calendar** lalu Simpan. |
| Sinkron Google gagal "GOOGLE_PRIVATE_KEY tidak valid" | Secret private key terpotong atau baris barunya rusak | Set ulang `GOOGLE_PRIVATE_KEY` (kutip tunggal, `\n` literal di PowerShell). |
| Edge Function membalas 401/403 dari panel admin | Sesi login kedaluwarsa atau email bukan admin | Logout lalu login ulang; periksa `admin_users`. |
| Unggah foto gagal di browser | Browser tidak mendukung WebP atau file lebih dari 15 MB | Gunakan Chrome/Edge/Firefox/Safari terbaru; kompres foto. |
| Build Cloudflare gagal karena Node | Versi Node default lebih lama dari 20.9 | Tambahkan env `NODE_VERSION=22`. |
