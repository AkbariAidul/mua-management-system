/** Browser-side image compression to WebP so uploads stay small and fast. */

const MAX_INPUT_BYTES = 15 * 1024 * 1024;

async function loadBitmap(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      // fall through to <img> decoding
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function compressImage(
  file: Blob,
  opts: { maxWidth: number; quality?: number },
): Promise<Blob> {
  if (file.size > MAX_INPUT_BYTES) throw new Error("Ukuran gambar maksimal 15 MB.");
  if (file.type && !file.type.startsWith("image/")) throw new Error("File harus berupa gambar.");
  const bitmap = await loadBitmap(file);
  const sourceWidth = "width" in bitmap ? bitmap.width : 0;
  const sourceHeight = "height" in bitmap ? bitmap.height : 0;
  if (!sourceWidth || !sourceHeight) throw new Error("Gambar tidak bisa dibaca.");
  const scale = Math.min(1, opts.maxWidth / sourceWidth);
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Browser tidak mendukung kompresi gambar.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, width, height);
  if ("close" in bitmap && typeof bitmap.close === "function") bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", opts.quality ?? 0.8),
  );
  if (!blob) throw new Error("Gagal mengompres gambar.");
  if (blob.type !== "image/webp") throw new Error("Browser ini belum mendukung konversi WebP. Gunakan Chrome, Edge, atau Safari terbaru.");
  return blob;
}

/** Full (max 1600px) and thumb (max 640px) WebP variants for gallery/admin uploads. */
export async function makeImageVariants(file: Blob): Promise<{ full: Blob; thumb: Blob }> {
  const [full, thumb] = await Promise.all([
    compressImage(file, { maxWidth: 1600, quality: 0.8 }),
    compressImage(file, { maxWidth: 640, quality: 0.76 }),
  ]);
  return { full, thumb };
}

export async function compressProof(file: Blob): Promise<Blob> {
  return compressImage(file, { maxWidth: 1400, quality: 0.76 });
}
