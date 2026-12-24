// Downloads free Pexels stock (optional) and emits responsive WebP variants.
// Usage: STOCK_DIR=/path/to/downloaded/jpgs pnpm optimize:images
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const manifest = JSON.parse(
  await fs.readFile(path.join(root, "scripts", "stock-manifest.json"), "utf8"),
);
const sourceDir = process.env.STOCK_DIR
  ? path.resolve(process.env.STOCK_DIR)
  : path.join(root, ".stock-source");
const outDir = path.join(root, "public", "images", "stock");
const widths = [480, 960, 1440];

await fs.mkdir(outDir, { recursive: true });

async function ensureSource(entry) {
  const src = path.join(sourceDir, `${entry.slug}.jpg`);
  try {
    const stat = await fs.stat(src);
    if (stat.size > 1000) return src;
  } catch {
    // download below
  }
  await fs.mkdir(sourceDir, { recursive: true });
  const url = `https://images.pexels.com/photos/${entry.pexelsId}/pexels-photo-${entry.pexelsId}.jpeg?auto=compress&cs=tinysrgb&w=1600`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed for ${entry.slug}: ${res.status}`);
  await fs.writeFile(src, Buffer.from(await res.arrayBuffer()));
  return src;
}

let totalBytes = 0;
for (const entry of manifest) {
  const src = await ensureSource(entry);
  for (const width of widths) {
    const out = path.join(outDir, `${entry.slug}-${width}.webp`);
    await sharp(src)
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: width === 1440 ? 80 : 78, effort: 6 })
      .toFile(out);
    const stat = await fs.stat(out);
    totalBytes += stat.size;
  }
}

console.log(
  `Optimized ${manifest.length} images into ${manifest.length * widths.length} WebP files (${(totalBytes / 1024 / 1024).toFixed(2)} MB).`,
);
