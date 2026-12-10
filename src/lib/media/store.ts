/**
 * Where uploaded media lives (MEDIA.md, Delivery). One private bucket, paths `{ownerId}/{mediaId}/{file}`.
 *
 * A Media row never holds a link, only a path written as `storage://media/<path>`. Links are signed when
 * an image is shown (./signed.ts), expire after an hour, and are only made for files the viewer may read
 * (storage_object_visible in the migrations). So the row can be saved back unchanged, and an old link
 * can't outlive a takedown by more than an hour.
 */
import type { Backend } from "@/lib/backend";

export const BUCKET = "media";
const SCHEME = `storage://${BUCKET}/`;
export const SIGNED_FOR_SEC = 3600;

export const storedUrl = (path: string) => `${SCHEME}${path}`;
export const pathOf = (url: string): string | null => (url.startsWith(SCHEME) ? url.slice(SCHEME.length) : null);
export const mediaPath = (ownerId: string, mediaId: string, file: string) => `${ownerId}/${mediaId}/${file}`;

export type Upload = (path: string, blob: Blob, onProgress: (loaded: number) => void) => Promise<void>;
export type Signer = (paths: string[]) => Promise<Map<string, string>>;

export class UploadError extends Error {}

type XhrLike = Pick<XMLHttpRequest, "open" | "setRequestHeader" | "send" | "status" | "responseText"> & {
  upload: { onprogress: ((e: { loaded: number }) => void) | null };
  onload: (() => void) | null;
  onerror: (() => void) | null;
  ontimeout: (() => void) | null;
};

/**
 * Straight to storage with progress. supabase-js uploads through fetch, which can't report progress, so
 * this calls the same storage endpoint with the signed-in user's token. Never overwrites: a file, once
 * there, stays as the curator saw it.
 */
export function xhrUpload(opts: {
  baseUrl: string;
  apiKey: string;
  token: () => Promise<string | null>;
  xhr?: () => XhrLike;
}): Upload {
  const make = opts.xhr ?? (() => new XMLHttpRequest() as unknown as XhrLike);
  return async (path, blob, onProgress) => {
    const token = await opts.token();
    if (!token) throw new UploadError("You've been signed out. Sign in again to upload.");
    await new Promise<void>((resolve, reject) => {
      const x = make();
      x.open("POST", `${opts.baseUrl.replace(/\/$/, "")}/storage/v1/object/${BUCKET}/${path}`);
      x.setRequestHeader("authorization", `Bearer ${token}`);
      x.setRequestHeader("apikey", opts.apiKey);
      x.setRequestHeader("content-type", blob.type || "application/octet-stream");
      x.setRequestHeader("x-upsert", "false");
      x.upload.onprogress = (e) => onProgress(e.loaded);
      x.onload = () =>
        x.status >= 200 && x.status < 300
          ? (onProgress(blob.size), resolve())
          : reject(new UploadError(`Storage said ${x.status}: ${x.responseText.slice(0, 200)}`));
      x.onerror = () => reject(new UploadError("The connection dropped."));
      x.ontimeout = () => reject(new UploadError("The upload timed out."));
      x.send(blob);
    });
  };
}

export function storageSigner(db: Backend): Signer {
  return async (paths) => {
    const out = new Map<string, string>();
    if (!paths.length) return out;
    const { data, error } = await db.storage.from(BUCKET).createSignedUrls(paths, SIGNED_FOR_SEC);
    if (error) throw new Error(error.message);
    for (const r of data ?? []) if (r.path && r.signedUrl && !r.error) out.set(r.path, r.signedUrl);
    return out;
  };
}

/** Upload and signing for Lovable Cloud, or null when media stays in the browser (dev personas, demo). */
export function cloudMedia(db: Backend | null): { upload: Upload; sign: Signer } | null {
  const baseUrl = import.meta.env.VITE_SUPABASE_URL;
  const apiKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!db || !baseUrl || !apiKey) return null;
  return {
    upload: xhrUpload({
      baseUrl,
      apiKey,
      token: async () => (await db.auth.getSession()).data.session?.access_token ?? null,
    }),
    sign: storageSigner(db),
  };
}
