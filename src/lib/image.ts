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

async function encodeCanvas(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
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
  return encodeCanvas(canvas, opts.quality ?? 0.8);
}

export interface CropLayout {
  viewportWidth: number;
  viewportHeight: number;
  displayWidth: number;
  displayHeight: number;
  left: number;
  top: number;
  offsetX: number;
  offsetY: number;
  maxOffsetX: number;
  maxOffsetY: number;
  crop: { sx: number; sy: number; sw: number; sh: number };
}

/** Maps a zoomed/panned image inside a fixed aspect viewport to source crop pixels. */
export function cropViewportLayout(opts: {
  imageWidth: number;
  imageHeight: number;
  aspect: number;
  zoom: number;
  offsetX?: number;
  offsetY?: number;
}): CropLayout {
  const imageWidth = Math.max(1, opts.imageWidth);
  const imageHeight = Math.max(1, opts.imageHeight);
  const aspect = opts.aspect > 0 ? opts.aspect : 1;
  const zoom = Math.max(1, opts.zoom);
  const viewportWidth = 1000;
  const viewportHeight = viewportWidth / aspect;
  const baseScale = Math.max(viewportWidth / imageWidth, viewportHeight / imageHeight);
  const scale = baseScale * zoom;
  const displayWidth = imageWidth * scale;
  const displayHeight = imageHeight * scale;
  const maxOffsetX = Math.max(0, (displayWidth - viewportWidth) / 2);
  const maxOffsetY = Math.max(0, (displayHeight - viewportHeight) / 2);
  const offsetX = Math.min(maxOffsetX, Math.max(-maxOffsetX, opts.offsetX ?? 0));
  const offsetY = Math.min(maxOffsetY, Math.max(-maxOffsetY, opts.offsetY ?? 0));
  const left = (viewportWidth - displayWidth) / 2 + offsetX;
  const top = (viewportHeight - displayHeight) / 2 + offsetY;
  return {
    viewportWidth,
    viewportHeight,
    displayWidth,
    displayHeight,
    left,
    top,
    offsetX,
    offsetY,
    maxOffsetX,
    maxOffsetY,
    crop: {
      sx: -left / scale,
      sy: -top / scale,
      sw: viewportWidth / scale,
      sh: viewportHeight / scale,
    },
  };
}

export async function cropImage(
  file: Blob,
  opts: {
    sx: number;
    sy: number;
    sw: number;
    sh: number;
    width: number;
    height: number;
    quality?: number;
  },
): Promise<Blob> {
  if (file.size > MAX_INPUT_BYTES) throw new Error("Ukuran gambar maksimal 15 MB.");
  if (file.type && !file.type.startsWith("image/")) throw new Error("File harus berupa gambar.");
  const bitmap = await loadBitmap(file);
  const sourceWidth = "width" in bitmap ? bitmap.width : 0;
  const sourceHeight = "height" in bitmap ? bitmap.height : 0;
  if (!sourceWidth || !sourceHeight) throw new Error("Gambar tidak bisa dibaca.");
  const sx = Math.min(Math.max(0, opts.sx), Math.max(0, sourceWidth - 1));
  const sy = Math.min(Math.max(0, opts.sy), Math.max(0, sourceHeight - 1));
  const sw = Math.max(1, Math.min(opts.sw, sourceWidth - sx));
  const sh = Math.max(1, Math.min(opts.sh, sourceHeight - sy));
  const width = Math.max(1, Math.round(opts.width));
  const height = Math.max(1, Math.round(opts.height));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Browser tidak mendukung pengolahan gambar.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, width, height);
  if ("close" in bitmap && typeof bitmap.close === "function") bitmap.close();
  return encodeCanvas(canvas, opts.quality ?? 0.82);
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
