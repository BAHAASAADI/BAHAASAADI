/** Helpers for the shop's TikTok / Instagram links and videos. */

export type Network = "TikTok" | "Instagram" | "Facebook";

/** "@izone.dz" from https://www.tiktok.com/@izone.dz or https://instagram.com/izone.dz/ */
export function handleFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    const first = u.pathname.split("/").filter(Boolean)[0];
    if (!first) return null;
    return first.startsWith("@") ? first : `@${first}`;
  } catch {
    return null;
  }
}

/**
 * The official embed address for a TikTok or Instagram video link, or null when
 * the link is not a video. TikTok: …/@user/video/123 → tiktok.com/embed/v2/123.
 * Instagram: …/reel/CODE or …/p/CODE → instagram.com/reel/CODE/embed.
 */
export function videoEmbed(url: string): { network: Network; src: string; href: string } | null {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "").replace(/^m\./, "");
    const parts = u.pathname.split("/").filter(Boolean);
    if (host === "tiktok.com" || host.endsWith(".tiktok.com")) {
      const i = parts.indexOf("video");
      const id = i >= 0 ? parts[i + 1] : null;
      return id && /^\d{5,25}$/.test(id) ? { network: "TikTok", src: `https://www.tiktok.com/embed/v2/${id}`, href: url } : null;
    }
    if (host === "instagram.com") {
      const kind = parts[0];
      const code = parts[1];
      return (kind === "reel" || kind === "p" || kind === "tv") && code && /^[A-Za-z0-9_-]{5,40}$/.test(code)
        ? { network: "Instagram", src: `https://www.instagram.com/${kind}/${code}/embed`, href: url }
        : null;
    }
  } catch {
    /* not a link */
  }
  return null;
}

/**
 * Links copied from the TikTok and Instagram apps carry tracking parameters
 * (…?_r=1&_t=…, …?igsh=…). Keep only the address of the account or video.
 * Other links are returned unchanged.
 */
export function cleanSocialUrl(url: string | null): string | null {
  if (!url) return url;
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^(www|m|vm|vt)\./, "");
    if (host !== "tiktok.com" && host !== "instagram.com") return url;
    const path = u.pathname.replace(/\/+$/, "");
    return `https://${u.hostname}${path}`;
  } catch {
    return url;
  }
}
