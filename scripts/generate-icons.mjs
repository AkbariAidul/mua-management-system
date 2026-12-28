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

// Monogram in ink on berry, matching DESIGN.md tokens.
const iconSvg = (size, rounded = true) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${rounded ? 112 : 0}" fill="#a3213e"/>
  <circle cx="256" cy="256" r="168" fill="none" stroke="#faf8f5" stroke-opacity="0.3" stroke-width="2"/>
  <text x="256" y="336" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="500" font-size="256" fill="#faf8f5">A</text>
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
        <stop offset="0" stop-color="#17141a" stop-opacity="0.94"/>
        <stop offset="0.62" stop-color="#17141a" stop-opacity="0.72"/>
        <stop offset="1" stop-color="#17141a" stop-opacity="0.08"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="630" fill="url(#g)"/>
    <text x="72" y="270" font-family="Georgia, serif" font-size="82" font-weight="500" fill="#faf8f5">Aliyya MakeUp</text>
    <text x="76" y="332" font-family="Arial, sans-serif" font-size="28" fill="#e9cdd3">Riasan yang bikin kamu percaya diri</text>
    <rect x="76" y="376" width="272" height="60" rx="8" fill="#a3213e"/>
    <text x="212" y="414" text-anchor="middle" font-family="Arial, sans-serif" font-size="24" font-weight="600" fill="#faf8f5">Booking online</text>
  </svg>`);
  await sharp(base)
    .composite([{ input: overlay }])
    .webp({ quality: 84 })
    .toFile(path.join(imagesDir, "og-cover.webp"));
} catch {
  console.warn("Hero WebP belum tersedia; OG image dilewati.");
}
console.log("Icons generated.");
