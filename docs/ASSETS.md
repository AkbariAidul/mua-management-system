# Aset dan Lisensi

Semua foto stok di situs ini adalah **ilustrasi sementara** untuk foto portofolio asli RiasFlow. Ganti dengan dokumentasi asli milik owner sebelum situs dipakai untuk promosi jangka panjang. Situs sudah memberi label "ilustrasi stok" pada halaman beranda, galeri, dan footer.

## Foto stok (Pexels)

- Sumber: [Pexels](https://www.pexels.com)
- Lisensi: [Pexels License](https://www.pexels.com/license/) — gratis untuk penggunaan komersial, atribusi tidak diwajibkan, tetapi tidak boleh menjual ulang foto tanpa perubahan dan tidak boleh mengesankan orang di foto sebagai endorsement.
- Catatan: nama fotografer di bawah adalah catatan saat pengambilan berkas. Pexels memblokir pemeriksaan otomatis, jadi nama penulis belum diverifikasi ulang satu per satu. Nama penulis tidak wajib dicantumkan di situs.

| Slug | Pexels ID | Fotografer (catatan) | Tautan |
| --- | --- | --- | --- |
| hero | 6144287 | cottonbro studio | https://www.pexels.com/photo/6144287/ |
| about | 10877536 | Elena Votintseva | https://www.pexels.com/photo/10877536/ |
| wisuda-1 | 10784362 | John Mark L Quizon | https://www.pexels.com/photo/10784362/ |
| wisuda-2 | 10784364 | John Mark L Quizon | https://www.pexels.com/photo/10784364/ |
| wisuda-3 | 36731585 | clarkie visuals | https://www.pexels.com/photo/36731585/ |
| pernikahan-1 | 34795915 | Ricky S | https://www.pexels.com/photo/34795915/ |
| pernikahan-2 | 17350750 | Deffo Manizo | https://www.pexels.com/photo/17350750/ |
| pernikahan-3 | 32741057 | Addi's Photography | https://www.pexels.com/photo/32741057/ |
| pernikahan-4 | 37710473 | Alexander Mass | https://www.pexels.com/photo/37710473/ |
| pernikahan-5 | 12346564 | Redwolf | https://www.pexels.com/photo/12346564/ |
| engagement-1 | 15827756 | Arif khan | https://www.pexels.com/photo/15827756/ |
| engagement-2 | 31885881 | Jimmy Elizarraras | https://www.pexels.com/photo/31885881/ |
| engagement-3 | 30890061 | Vinicius Quaresma | https://www.pexels.com/photo/30890061/ |
| pesta-1 | 33617354 | Ipur Ipur | https://www.pexels.com/photo/33617354/ |
| pesta-2 | 14863960 | Pedro Photo | https://www.pexels.com/photo/14863960/ |
| pesta-3 | 25532746 | tidak tercatat | https://www.pexels.com/photo/25532746/ |
| pesta-4 | 20331054 | Alexander Mass | https://www.pexels.com/photo/20331054/ |
| photoshoot-1 | 30935154 | BYB BYB | https://www.pexels.com/photo/30935154/ |
| photoshoot-2 | 34025154 | Fahad Puthawala | https://www.pexels.com/photo/34025154/ |
| photoshoot-3 | 7582124 | Anand Kulkarni | https://www.pexels.com/photo/7582124/ |
| photoshoot-4 | 15983864 | Danik Prihodko | https://www.pexels.com/photo/15983864/ |
| produk-1 | 6144292 | cottonbro studio | https://www.pexels.com/photo/6144292/ |
| produk-2 | 7290709 | Mart Production | https://www.pexels.com/photo/7290709/ |
| produk-3 | 324657 | freestocks | https://www.pexels.com/photo/324657/ |
| produk-4 | 7290115 | Mart Production | https://www.pexels.com/photo/7290115/ |

Daftar mesin: `scripts/stock-manifest.json` (slug, ID Pexels, catatan fotografer, alt text).

## Varian WebP

Setiap foto di atas dikonversi ke WebP dalam tiga lebar (`480`, `960`, `1440` px) di `public/images/stock/<slug>-<lebar>.webp`. Total 75 berkas.

- Konversi: `pnpm optimize:images` (Sharp; kualitas WebP 78 untuk 480/960, 80 untuk 1440).
- Skrip mengunduh ulang dari URL gambar Pexels bila berkas sumber belum ada di folder sumber (`STOCK_DIR`, default `.stock-source`). Berkas sumber tidak ikut di-commit.
- `.jpg` sumber tidak dipakai di situs; semua halaman memuat `.webp` melalui `SmartImage` dengan `srcset`.

## Aset demo (dibuat sendiri)

| Berkas | Keterangan |
| --- | --- |
| `public/images/demo/qris-sample.webp` | Gambar QRIS contoh untuk mode demo, diberi label "CONTOH". Bukan QRIS asli dan tidak bisa dibayar. |
| `public/images/demo/proof-sample.webp` | Gambar bukti transfer contoh untuk mode demo, berlabel "CONTOH". |
| `public/images/logo.png` | Sumber logo RiasFlow dari owner (1536×1024, latar transparan). |
| `public/images/logo.webp` | Versi WebP logo RiasFlow (dipotong ke area konten) untuk header, footer, dan halaman masuk. |
| `public/images/og-cover.webp` | Gambar pratinjau berbagi (Open Graph), disusun dari foto hero dan logo RiasFlow. |
| `public/icons/*.png`, `public/favicon.png`, `public/icon.svg` | Ikon PWA dan favicon, dibuat oleh `scripts/generate-icons.mjs` dari logo RiasFlow. |
| Ikon WhatsApp di UI | `src/components/WhatsAppIcon.tsx`, dari [Simple Icons](https://simpleicons.org) (CC0), untuk tautan chat WhatsApp. |

## Font

| Font | Penggunaan | Lisensi | Sumber |
| --- | --- | --- | --- |
| Poppins (400, 500, 600, 700) | Judul, teks isi, dan antarmuka | SIL Open Font License 1.1 | `@fontsource/poppins` |

Font di-host sendiri lewat paket Fontsource, tanpa permintaan ke server pihak ketiga.

## Sebelum rilis komersial

1. Ganti foto stok galeri dan beranda dengan foto asli klien (dengan izin klien).
2. Ganti gambar QRIS contoh di **Pengaturan → Pembayaran** dengan QRIS asli milik owner.
3. Ganti data rekening contoh dan nomor WhatsApp di **Pengaturan**.
4. Perbarui dokumen ini bila ada aset baru dari sumber lain.
