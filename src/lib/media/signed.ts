/**
 * Signed links for stored media, made when an image is shown. Requests in the same tick go out as one
 * batch, and links are reused until shortly before they expire.
 */
import { useEffect, useSyncExternalStore } from "react";
import { pathOf, SIGNED_FOR_SEC, type Signer } from "./store";

const REUSE_MS = (SIGNED_FOR_SEC - 600) * 1000;
const cache = new Map<string, { url: string; until: number }>();
const queued = new Set<string>();
const inFlight = new Set<string>();
const listeners = new Set<() => void>();
let signer: Signer | null = null;
let version = 0;
let timer: ReturnType<typeof setTimeout> | null = null;

export function setSigner(s: Signer | null) {
  signer = s;
  cache.clear();
}

function notify() {
  version++;
  listeners.forEach((fn) => fn());
}

async function flush() {
  timer = null;
  const paths = [...queued].filter((p) => !inFlight.has(p));
  queued.clear();
  if (!signer || !paths.length) return;
  paths.forEach((p) => inFlight.add(p));
  try {
    const got = await signer(paths);
    const until = Date.now() + REUSE_MS;
    for (const [p, url] of got) cache.set(p, { url, until });
  } catch (err) {
    if (import.meta.env.DEV) console.error("[media] couldn't sign links", err);
  } finally {
    paths.forEach((p) => inFlight.delete(p));
    notify();
  }
}

/** The link to show for a stored URL, or undefined while it's being signed. Anything else passes through. */
export function resolve(url: string | undefined, now = Date.now()): string | undefined {
  if (!url) return undefined;
  const path = pathOf(url);
  if (path === null) return url;
  const hit = cache.get(path);
  if (hit && hit.until > now) return hit.url;
  return hit?.url;
}

export function prefetch(urls: (string | undefined)[]) {
  const now = Date.now();
  for (const u of urls) {
    const path = u ? pathOf(u) : null;
    if (path === null) continue;
    const hit = cache.get(path);
    if (!hit || hit.until <= now) queued.add(path);
  }
  if (queued.size && !timer) timer = setTimeout(flush, 0);
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** Resolves stored URLs to signed links, re-rendering when they arrive. */
export function useResolvedUrls(urls: (string | undefined)[]): (string | undefined)[] {
  useSyncExternalStore(subscribe, () => version);
  const key = urls.join("\n");
  useEffect(() => prefetch(key.split("\n")), [key]);
  return urls.map((u) => resolve(u));
}
