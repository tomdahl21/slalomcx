/**
 * Browser-side image processing (MEDIA.md: images are resized before upload).
 * Re-encoding through a canvas also strips EXIF, so location and camera data never leave the laptop.
 * That's also why the untouched original isn't uploaded: the largest rendition stands in for it.
 */
export const MAX_IMAGE_MB = 25;
export const MAX_EDGE_PX = 8000;
/** Rendition widths along the longest edge (MEDIA.md). Larger than the source are skipped. */
export const WIDTHS = [480, 960, 1600, 2400] as const;

export type Rendition = { edge: number; width: number; height: number; blob: Blob; mime: string };
export type ProcessedImage = {
  width: number;
  height: number;
  dominant: string;
  /** About 16 pixels across, small enough to keep in the row and show while the real image loads. */
  blurDataUrl: string;
  /** Smallest first. */
  renditions: Rendition[];
};

export class MediaLimitError extends Error {}

function check(file: File) {
  if (!file.type.startsWith("image/"))
    throw new MediaLimitError(`${file.name} isn't an image. Images can be JPEG, PNG, WebP, AVIF or GIF.`);
  if (/heic|heif/i.test(file.type))
    throw new MediaLimitError(
      `${file.name} is HEIC, which this browser can't read yet. Export it as JPEG and try again.`,
    );
  const mb = file.size / 1024 / 1024;
  if (mb > MAX_IMAGE_MB)
    throw new MediaLimitError(
      `${file.name} is ${mb.toFixed(0)} MB. The limit is ${MAX_IMAGE_MB} MB, so it's ${(mb - MAX_IMAGE_MB).toFixed(0)} MB over.`,
    );
}

/** The edges to make for a source of this size: every standard width below it, and the source itself if smaller. */
export function renditionEdges(longest: number): number[] {
  const out: number[] = WIDTHS.filter((w) => w < longest);
  const top = Math.min(longest, WIDTHS[WIDTHS.length - 1]);
  if (!out.includes(top)) out.push(top);
  return out;
}

const encode = (canvas: HTMLCanvasElement, mime: string) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, 0.82));

export async function processImage(file: File): Promise<ProcessedImage> {
  check(file);
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new MediaLimitError(
      `${file.name} couldn't be opened. It may be damaged. Try saving it again as a JPEG or PNG.`,
    );
  });
  const longest = Math.max(bitmap.width, bitmap.height);
  if (longest > MAX_EDGE_PX) {
    bitmap.close();
    throw new MediaLimitError(`${file.name} is ${longest} pixels across. The limit is ${MAX_EDGE_PX}.`);
  }
  const draw = (edge: number) => {
    const scale = Math.min(1, edge / longest);
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(bitmap.width * scale));
    c.height = Math.max(1, Math.round(bitmap.height * scale));
    c.getContext("2d")!.drawImage(bitmap, 0, 0, c.width, c.height);
    return c;
  };

  try {
    const renditions: Rendition[] = [];
    for (const edge of renditionEdges(longest)) {
      const c = draw(edge);
      // WebP where the browser can encode it, JPEG where it can't.
      let blob = await encode(c, "image/webp");
      if (!blob || blob.type !== "image/webp") blob = await encode(c, "image/jpeg");
      if (!blob) throw new MediaLimitError(`${file.name} couldn't be processed. Try a JPEG or PNG.`);
      renditions.push({ edge, width: c.width, height: c.height, blob, mime: blob.type });
    }

    // One pixel of the whole image is its average color: good enough for a placeholder and the Map.
    const tiny = draw(1);
    const [r, g, b] = tiny.getContext("2d")!.getImageData(0, 0, 1, 1).data;
    const dominant = `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
    const blurDataUrl = draw(16).toDataURL("image/jpeg", 0.6);

    const top = renditions[renditions.length - 1];
    return { width: top.width, height: top.height, dominant, blurDataUrl, renditions };
  } finally {
    bitmap.close();
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
