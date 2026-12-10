/**
 * Browser-side image processing (MEDIA.md, v2: images are resized before upload).
 * Re-encoding through a canvas also strips EXIF, so location and camera data never leave the laptop.
 */
export const MAX_IMAGE_MB = 25;
const LONGEST_EDGE = 1600;

export type Processed = { url: string; width: number; height: number; bytes: number; mime: string; dominant: string };

export class MediaLimitError extends Error {}

export async function processImage(file: File): Promise<Processed> {
  if (!file.type.startsWith("image/"))
    throw new MediaLimitError(`${file.name} isn't an image. Images can be JPEG, PNG, WebP, AVIF or GIF.`);
  if (/heic|heif/i.test(file.type))
    throw new MediaLimitError(
      `${file.name} is HEIC, which this browser can't read yet. Export it as JPEG and try again.`,
    );
  const mb = file.size / 1024 / 1024;
  if (mb > MAX_IMAGE_MB)
    throw new MediaLimitError(`${file.name} is ${mb.toFixed(0)} MB. The limit is ${MAX_IMAGE_MB} MB.`);

  const bitmap = await createImageBitmap(file).catch(() => {
    throw new MediaLimitError(
      `${file.name} couldn't be opened. It may be damaged. Try saving it again as a JPEG or PNG.`,
    );
  });
  const scale = Math.min(1, LONGEST_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  // One pixel of the whole image is its average color: good enough for a placeholder and the Map.
  const tiny = document.createElement("canvas");
  tiny.width = tiny.height = 1;
  tiny.getContext("2d")!.drawImage(canvas, 0, 0, 1, 1);
  const [r, g, b] = tiny.getContext("2d")!.getImageData(0, 0, 1, 1).data;
  const dominant = `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`.toUpperCase();

  const mime = canvas.toDataURL("image/webp").startsWith("data:image/webp") ? "image/webp" : "image/jpeg";
  const url = canvas.toDataURL(mime, 0.8);
  return { url, width, height, bytes: Math.round((url.length * 3) / 4), mime, dominant };
}
