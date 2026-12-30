/** Browser-side image compression to WebP, with JPEG/PNG fallback when WebP encoding is unavailable. */

const MAX_INPUT_BYTES = 15 * 1024 * 1024;

export function imageMime(blob: Blob): string {
  const type = (blob.type || "").toLowerCase();
  if (type === "image/png" || type === "image/jpeg" || type === "image/jpg" || type === "image/webp") {
    return type === "image/jpg" ? "image/jpeg" : type;
  }
  return "image/jpeg";
}

/** File extension that matches the MIME type actually returned by the browser. */
export function imageExtension(blob: Blob): "webp" | "jpg" | "png" {
  const mime = imageMime(blob);
  if (mime === "image/png") return "png";
  if (mime === "image/jpeg") return "jpg";
  return "webp";
}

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

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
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

  const quality = opts.quality ?? 0.8;
  let blob = await toBlob(canvas, "image/webp", quality);
  // Browsers without a WebP encoder silently fall back to PNG; try JPEG for size.
  if (blob && blob.type !== "image/webp") {
    const jpeg = await toBlob(canvas, "image/jpeg", quality);
    if (jpeg && jpeg.type === "image/jpeg") blob = jpeg;
  }
  if (!blob) throw new Error("Gagal mengompres gambar.");
  const mime = (blob.type || "").toLowerCase();
  if (!mime.startsWith("image/")) throw new Error("Format gambar hasil kompresi tidak dikenali.");
  return blob;
}

/** Full (max 1600px) and thumb (max 640px) variants for gallery/admin uploads. */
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
