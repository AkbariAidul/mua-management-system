// Generates site logo WebP, PWA icons, favicon, and OG cover from public/images/logo.png.
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const publicDir = path.join(root, "public");
const iconsDir = path.join(publicDir, "icons");
const imagesDir = path.join(publicDir, "images");
const logoPath = path.join(imagesDir, "logo.png");
await fs.mkdir(iconsDir, { recursive: true });
await fs.mkdir(imagesDir, { recursive: true });

// Header/logo lockup as WebP, cropped to its visible content (source bbox 376,232 788x531 + 16px padding).
await sharp(logoPath)
  .extract({ left: 360, top: 216, width: 820, height: 563 })
  .resize({ width: 480 })
  .webp({ quality: 90 })
  .toFile(path.join(imagesDir, "logo.webp"));

// Icon-only crop from the logo lockup (source is 1536x1024).
const iconCrop = await sharp(logoPath)
  .extract({ left: 576, top: 194, width: 400, height: 400 })
  .resize(256, 256)
  .png()
  .toBuffer();
const iconB64 = iconCrop.toString("base64");

const iconSvg = (size, rounded = true) => {
  const box = rounded ? 400 : 320;
  const pos = (512 - box) / 2;
  return `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${rounded ? 112 : 0}" fill="#fbf6f4"/>
  <image href="data:image/png;base64,${iconB64}" x="${pos}" y="${pos}" width="${box}" height="${box}"/>
</svg>`;
};

const svgBuf = Buffer.from(iconSvg(512));
for (const [file, size, rounded] of [
  ["icon-192.png", 192, true],
  ["icon-512.png", 512, true],
  ["maskable-512.png", 512, false],
  ["apple-touch-icon.png", 180, true],
]) {
  const buf = rounded ? svgBuf : Buffer.from(iconSvg(512, false));
  await sharp(buf).resize(size, size).png().toFile(path.join(iconsDir, file));
}
await sharp(svgBuf).resize(64, 64).png().toFile(path.join(publicDir, "favicon.png"));
await fs.writeFile(path.join(publicDir, "icon.svg"), iconSvg(512));

// OG image: hero photo + ink gradient overlay + logo card + tagline.
const hero = path.join(publicDir, "images", "stock", "hero-1440.webp");
try {
  await fs.access(hero);
  const base = await sharp(hero).resize(1200, 630, { fit: "cover", position: "top" }).toBuffer();
  const logoCard = await sharp(logoPath).resize({ height: 136 }).png().toBuffer();
  const logoCardB64 = logoCard.toString("base64");
  const overlay = Buffer.from(`
  <svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#1b1213" stop-opacity="0.94"/>
        <stop offset="0.62" stop-color="#1b1213" stop-opacity="0.72"/>
        <stop offset="1" stop-color="#1b1213" stop-opacity="0.08"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="630" fill="url(#g)"/>
    <rect x="72" y="112" width="246" height="180" rx="24" fill="#fbf6f4"/>
    <image href="data:image/png;base64,${logoCardB64}" x="93" y="134" height="136" width="204"/>
    <text x="76" y="356" font-family="Poppins, 'Segoe UI', Arial, sans-serif" font-size="28" fill="#efd5cf">Riasan yang bikin kamu percaya diri</text>
    <rect x="76" y="400" width="292" height="64" rx="32" fill="#7a241b"/>
    <text x="222" y="440" text-anchor="middle" font-family="Poppins, 'Segoe UI', Arial, sans-serif" font-size="24" font-weight="600" fill="#ffffff">Booking online</text>
  </svg>`);
  await sharp(base)
    .composite([{ input: overlay }])
    .webp({ quality: 84 })
    .toFile(path.join(imagesDir, "og-cover.webp"));
} catch {
  console.warn("Hero WebP belum tersedia; OG image dilewati.");
}
console.log("Icons generated.");
