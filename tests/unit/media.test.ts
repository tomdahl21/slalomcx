import { describe, expect, it, vi } from "vitest";
import { renditionEdges } from "@/lib/media/resize";
import { mediaPath, pathOf, storedUrl, UploadError, xhrUpload } from "@/lib/media/store";
import { prefetch, resolve, setSigner } from "@/lib/media/signed";
import { mediaChangeProblem } from "@/lib/permissions";
import type { Media } from "@/lib/schema";

describe("rendition sizes", () => {
  it("makes every standard size below the source, and the source itself when it's smaller than the top", () => {
    expect(renditionEdges(4000)).toEqual([480, 960, 1600, 2400]);
    expect(renditionEdges(1200)).toEqual([480, 960, 1200]);
    expect(renditionEdges(960)).toEqual([480, 960]);
    expect(renditionEdges(300)).toEqual([300]);
  });
});

describe("stored paths", () => {
  it("writes and reads storage://media paths, and passes anything else through", () => {
    const path = mediaPath("p02", "m-p02-a", "960.webp");
    expect(path).toBe("p02/m-p02-a/960.webp");
    expect(storedUrl(path)).toBe("storage://media/p02/m-p02-a/960.webp");
    expect(pathOf(storedUrl(path))).toBe(path);
    expect(pathOf("data:image/webp;base64,xx")).toBeNull();
  });
});

function fakeXhr(status = 200) {
  const sent: { url?: string; headers: Record<string, string>; body?: unknown } = { headers: {} };
  const make = () => {
    const x = {
      status,
      responseText: status === 200 ? "{}" : "Duplicate",
      upload: { onprogress: null as ((e: { loaded: number }) => void) | null },
      onload: null as (() => void) | null,
      onerror: null as (() => void) | null,
      ontimeout: null as (() => void) | null,
      open: (_m: string, url: string) => void (sent.url = url),
      setRequestHeader: (k: string, v: string) => void (sent.headers[k] = v),
      send: (body: unknown) => {
        sent.body = body;
        x.upload.onprogress?.({ loaded: 2 });
        setTimeout(() => x.onload?.(), 0);
      },
    };
    return x as never;
  };
  return { sent, make };
}

describe("uploading", () => {
  it("posts to the media bucket with the user's token, never overwriting, and reports progress", async () => {
    const { sent, make } = fakeXhr();
    const upload = xhrUpload({ baseUrl: "https://x.supabase.co/", apiKey: "pk", token: async () => "tok", xhr: make });
    const seen: number[] = [];
    await upload("p02/m-p02-a/960.webp", new Blob(["abcd"], { type: "image/webp" }), (n) => seen.push(n));
    expect(sent.url).toBe("https://x.supabase.co/storage/v1/object/media/p02/m-p02-a/960.webp");
    expect(sent.headers).toMatchObject({
      authorization: "Bearer tok",
      apikey: "pk",
      "content-type": "image/webp",
      "x-upsert": "false",
    });
    expect(seen).toEqual([2, 4]);
  });

  it("says so when the session is gone or storage refuses", async () => {
    const signedOut = xhrUpload({ baseUrl: "https://x", apiKey: "pk", token: async () => null, xhr: fakeXhr().make });
    await expect(signedOut("a/b/c", new Blob(["x"]), () => {})).rejects.toThrow("You've been signed out");
    const refused = xhrUpload({ baseUrl: "https://x", apiKey: "pk", token: async () => "t", xhr: fakeXhr(409).make });
    await expect(refused("a/b/c", new Blob(["x"]), () => {})).rejects.toBeInstanceOf(UploadError);
  });
});

describe("signed links", () => {
  it("signs stored paths in one batch and passes other URLs through", async () => {
    const signer = vi.fn(async (paths: string[]) => new Map(paths.map((p) => [p, `https://signed/${p}`])));
    setSigner(signer);
    const a = storedUrl("p02/m/480.webp");
    const b = storedUrl("p02/m/960.webp");
    expect(resolve(a)).toBeUndefined();
    expect(resolve("/seed/x.webp")).toBe("/seed/x.webp");
    prefetch([a, b, "/seed/x.webp"]);
    prefetch([a]);
    await vi.waitFor(() => expect(resolve(a)).toBe("https://signed/p02/m/480.webp"));
    expect(resolve(b)).toBe("https://signed/p02/m/960.webp");
    expect(signer).toHaveBeenCalledTimes(1);
    expect(signer.mock.calls[0][0].sort()).toEqual(["p02/m/480.webp", "p02/m/960.webp"]);
    prefetch([a]);
    await new Promise((r) => setTimeout(r, 5));
    expect(signer).toHaveBeenCalledTimes(1);
    setSigner(null);
  });
});

describe("finished media", () => {
  const m: Media = {
    id: "m-p02-a",
    ownerId: "p02",
    kind: "image",
    status: "ready",
    originalKey: "p02/m-p02-a/960.webp",
    renditions: [{ label: "960", url: "storage://media/p02/m-p02-a/960.webp", mime: "image/webp", bytes: 1 }],
    confidentiality: "public",
    bytes: 1,
    createdAt: "2026-12-01T00:00:00.000Z",
  };
  it("lets descriptions change and keeps the files", () => {
    expect(mediaChangeProblem(m, { ...m, alt: "A desk", focal: { x: 0.1, y: 0.2 } })).toBeNull();
    expect(mediaChangeProblem(m, { ...m, renditions: [] })).toMatch("can't change");
    expect(mediaChangeProblem(m, { ...m, status: "uploading" })).toMatch("can't start again");
    expect(mediaChangeProblem({ ...m, status: "uploading" }, { ...m, renditions: [] })).toBeNull();
  });
});
