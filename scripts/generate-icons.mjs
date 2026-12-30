// Generates PWA icons, favicon, and OG cover from local SVG/WebP assets.
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const publicDir = path.join(root, "public");
const iconsDir = path.join(publicDir, "icons");
const imagesDir = path.join(publicDir, "images");
await fs.mkdir(iconsDir, { recursive: true });
await fs.mkdir(imagesDir, { recursive: true });

// Mahogany monogram + sparkle, matching BrandMark in src/components/BrandLogo.tsx.
const monogram = (scale) => `
  <g transform="translate(256 256) scale(${scale}) translate(-20.5 -18)">
    <path d="M10.6 29 18.4 10.6c.4-.9 1.7-.9 2.1 0L28.3 29" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M14.9 22.4h10.2" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round"/>
    <path d="M29.2 7.4c.25 1.75 1.15 2.65 2.9 2.9-1.75.25-2.65 1.15-2.9 2.9-.25-1.75-1.15-2.65-2.9-2.9 1.75-.25 2.65-1.15 2.9-2.9Z" fill="#ffffff"/>
  </g>`;

const iconSvg = (size, rounded = true) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${rounded ? 112 : 0}" fill="#7a241b"/>
  <circle cx="256" cy="256" r="178" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="2"/>
  ${monogram(rounded ? 13 : 9)}
</svg>`;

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

// OG image: hero photo + ink gradient overlay + brand text.
const hero = path.join(publicDir, "images", "stock", "hero-1440.webp");
try {
  await fs.access(hero);
  const base = await sharp(hero).resize(1200, 630, { fit: "cover", position: "top" }).toBuffer();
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
    <text x="72" y="272" font-family="Poppins, 'Segoe UI', Arial, sans-serif" font-size="80" font-weight="600" fill="#ffffff">Aliyya Beauty</text>
    <text x="76" y="334" font-family="Poppins, 'Segoe UI', Arial, sans-serif" font-size="28" fill="#efd5cf">Riasan yang bikin kamu percaya diri</text>
    <rect x="76" y="378" width="292" height="64" rx="32" fill="#7a241b"/>
    <text x="222" y="418" text-anchor="middle" font-family="Poppins, 'Segoe UI', Arial, sans-serif" font-size="24" font-weight="600" fill="#ffffff">Booking online</text>
  </svg>`);
  await sharp(base)
    .composite([{ input: overlay }])
    .webp({ quality: 84 })
    .toFile(path.join(imagesDir, "og-cover.webp"));
} catch {
  console.warn("Hero WebP belum tersedia; OG image dilewati.");
}
console.log("Icons generated.");
