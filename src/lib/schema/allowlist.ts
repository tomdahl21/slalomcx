/** Domains an Elsewhere link may point to. Embeds (YouTube, Vimeo, Loom) are click-to-load (PRD open question 15). */
export const ELSEWHERE_DOMAINS = [
  "linkedin.com",
  "github.com",
  "medium.com",
  "substack.com",
  "dribbble.com",
  "behance.net",
  "read.cv",
  "youtube.com",
  "vimeo.com",
  "loom.com",
  "slalom.com",
] as const;

export function isAllowedUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  return ELSEWHERE_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
}
