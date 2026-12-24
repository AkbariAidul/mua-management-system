// Next.js on Windows writes nested RSC payload folders (__next.route/__PAGE__.txt)
// while the client requests dot-separated flat names (__next.route.__PAGE__.txt).
// Copy nested payloads to their flat alias so prefetch works on every OS.
import fs from "node:fs/promises";
import path from "node:path";

const outDir = path.join(process.cwd(), "out");
let copied = 0;

async function walk(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await walk(full);
      continue;
    }
    const segments = path.relative(outDir, full).split(path.sep);
    const marker = segments.findIndex((segment) => segment.startsWith("__next."));
    if (marker === -1 || marker === segments.length - 1) continue;
    const alias = path.join(outDir, ...segments.slice(0, marker), segments.slice(marker).join("."));
    await fs.copyFile(full, alias);
    copied += 1;
  }
}

await fs.access(outDir);
await walk(outDir);
console.log(`flatten-rsc: ${copied} alias file(s) written`);
