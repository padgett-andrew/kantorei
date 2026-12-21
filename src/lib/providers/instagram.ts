import type { InstagramPostCard, InstagramShowcase } from "../../types/public";
import { cachedFetchJson } from "../cache";
import { getEnv } from "../env";

const INSTAGRAM_GRAPH_API_VERSION = "v22.0";
const INSTAGRAM_MEDIA_FIELDS = "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp";
const INSTAGRAM_CACHE_TTL_SECONDS = 1800; // 30 minutes fresh TTL (keeps signed CDN image URLs fresh)
const INSTAGRAM_CACHE_SWR_SECONDS = 10_800; // 3 hours SWR window (well within CDN URL expiry)

export interface InstagramApiTarget {
  mode: "instagram_login" | "facebook_graph";
  mediaEndpoint: string;
  profileEndpoint: string;
  token: string;
}

/**
 * Resolves the official Instagram API endpoint from Worker secrets:
 * - Instagram API with Instagram Login (`graph.instagram.com/me/media`) when only `INSTAGRAM_ACCESS_TOKEN`
 *   is set (or when the token is an `IG...` Instagram User access token).
 * - Instagram Graph API via Facebook Login / Meta Business System User (`graph.facebook.com/v22.0/{id}/media`)
 *   when both `INSTAGRAM_ACCESS_TOKEN` (non-`IG` token) and `INSTAGRAM_USER_ID` are set.
 */
export function resolveInstagramApiTarget(locals?: App.Locals): InstagramApiTarget | null {
  const token = getEnv("INSTAGRAM_ACCESS_TOKEN", locals).trim();
  if (!token || token === "DEMO") return null;

  const userId = getEnv("INSTAGRAM_USER_ID", locals).trim();
  const isInstagramLoginToken = /^IG/i.test(token);

  if (userId && !isInstagramLoginToken) {
    const encodedUserId = encodeURIComponent(userId);
    const base = `https://graph.facebook.com/${INSTAGRAM_GRAPH_API_VERSION}/${encodedUserId}`;
    return {
      mode: "facebook_graph",
      mediaEndpoint: `${base}/media`,
      profileEndpoint: base,
      token,
    };
  }

  const subject = userId ? encodeURIComponent(userId) : "me";
  const base = `https://graph.instagram.com/${subject}`;
  return {
    mode: "instagram_login",
    mediaEndpoint: `${base}/media`,
    profileEndpoint: base,
    token,
  };
}

interface RawInstagramMediaItem {
  id?: unknown;
  caption?: unknown;
  media_type?: unknown;
  media_url?: unknown;
  thumbnail_url?: unknown;
  permalink?: unknown;
  timestamp?: unknown;
}

function toSafeHttpsUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" ? parsed.toString() : undefined;
  } catch {
    return undefined;
  }
}

function normalizeCaption(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const cleaned = raw.replace(/\s+/g, " ").trim();
  return cleaned ? cleaned.slice(0, 400) : undefined;
}

function normalizeMediaType(raw: unknown): InstagramPostCard["mediaType"] {
  if (raw === "IMAGE" || raw === "VIDEO" || raw === "CAROUSEL_ALBUM") {
    return raw;
  }
  return undefined;
}

function extractInstagramEmbedUrl(rawUrl: string): {
  embedUrl: string | null;
  shortcode: string | null;
  type: "post" | "reel" | "tv" | null;
} {
  try {
    const parsed = new URL(rawUrl);
    if (!parsed.hostname.includes("instagram.com")) {
      return { embedUrl: null, shortcode: null, type: null };
    }
    const match = /\/(p|reel|tv)\/([A-Za-z0-9_-]+)/i.exec(parsed.pathname);
    if (match?.[1] && match[2]) {
      const segment = match[1].toLowerCase();
      const shortcode = match[2];
      const type = segment === "p" ? "post" : (segment as "reel" | "tv");
      return {
        embedUrl: `https://www.instagram.com/${segment}/${shortcode}/embed/captioned/`,
        shortcode,
        type,
      };
    }
  } catch {
    // Ignore invalid URL
  }
  return { embedUrl: null, shortcode: null, type: null };
}

function parseInstagramMediaItem(entry: unknown): InstagramPostCard | null {
  if (typeof entry !== "object" || entry === null) return null;
  const item = entry as RawInstagramMediaItem;
  const permalink = toSafeHttpsUrl(item.permalink);
  if (!permalink) return null;

  const { embedUrl, shortcode } = extractInstagramEmbedUrl(permalink);
  if (!embedUrl || !shortcode) return null;

  const rawId = typeof item.id === "string" ? item.id.trim() : "";
  const mediaType = normalizeMediaType(item.media_type);
  const mediaUrl = toSafeHttpsUrl(item.media_url);
  const thumbnailUrl = toSafeHttpsUrl(item.thumbnail_url);
  // Videos stream .mp4 at media_url, so render thumbnail_url for cards; images & carousels use media_url.
  const imageUrl = mediaType === "VIDEO" ? thumbnailUrl : (mediaUrl ?? thumbnailUrl);
  const caption = normalizeCaption(item.caption);
  const timestamp =
    typeof item.timestamp === "string" && !Number.isNaN(Date.parse(item.timestamp))
      ? item.timestamp
      : undefined;

  return {
    id: rawId ? `ig-api-${rawId}` : `ig-api-${shortcode}`,
    shortcode,
    url: permalink,
    embedUrl,
    ...(imageUrl ? { imageUrl } : {}),
    ...(caption ? { caption } : {}),
    ...(timestamp ? { timestamp } : {}),
    ...(mediaType ? { mediaType } : {}),
  };
}

function parseOfficialInstagramMedia(payload: unknown): InstagramPostCard[] {
  if (typeof payload !== "object" || payload === null || !("data" in payload)) {
    return [];
  }
  const rawItems = (payload as { data?: unknown }).data;
  if (!Array.isArray(rawItems)) return [];

  const posts: InstagramPostCard[] = [];
  for (const entry of rawItems) {
    const parsed = parseInstagramMediaItem(entry);
    if (parsed) posts.push(parsed);
  }
  return posts;
}

/**
 * Fetches recent posts from the official Instagram API (cached at the edge for 30 minutes).
 * Throws on upstream errors inside the cache fetcher so failed lookups never poison the cache.
 */
async function fetchOfficialInstagramMedia(locals?: App.Locals): Promise<InstagramPostCard[]> {
  const target = resolveInstagramApiTarget(locals);
  if (!target) return [];

  try {
    return await cachedFetchJson(
      "instagram_media",
      INSTAGRAM_CACHE_TTL_SECONDS,
      async () => {
        const url = new URL(target.mediaEndpoint);
        url.searchParams.set("fields", INSTAGRAM_MEDIA_FIELDS);
        url.searchParams.set("limit", "12");
        url.searchParams.set("access_token", target.token);

        const res = await fetch(url.toString(), {
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(6_000),
        });

        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as {
            error?: { code?: number; message?: string };
          };
          const codePart = errBody.error?.code ? ` (code ${errBody.error.code})` : "";
          throw new Error(`Instagram API HTTP ${res.status}${codePart}`);
        }

        const json: unknown = await res.json();
        const parsed = parseOfficialInstagramMedia(json);
        if (parsed.length === 0) {
          throw new Error("Instagram API returned zero renderable posts");
        }
        return parsed.slice(0, 6);
      },
      { locals, swrSeconds: INSTAGRAM_CACHE_SWR_SECONDS }
    );
  } catch (err) {
    console.warn(
      "[Instagram API] Falling back after upstream error:",
      err instanceof Error ? err.message : "Unknown error"
    );
    return [];
  }
}

const FALLBACK_KANTOREI_SHORTCODES = [
  "DfIZU6ROzOI",
  "DfFeKKHu2s0",
  "De7IOeOO7nx",
  "DeugmmXOggz",
  "DeR-Lvap9F2",
  "DeH689YJsrI",
  "DdzJcCgJUUW",
  "DdciNo4JXMP",
  "DdW9Frsp9HF",
  "DYVOtGFJIea",
];

/**
 * Resolves Instagram post cards in priority order:
 * 1. Official Instagram API (`INSTAGRAM_ACCESS_TOKEN`, edge-cached 30 min)
 * 2. Curated `Config.Instagram_Posts` URLs from the Choir Google Sheet
 * 3. Curated fallback shortcodes (zero-crash safety net)
 */
export async function getInstagramShowcase(
  config?: {
    Instagram_URL?: string;
    Instagram_Posts?: string;
    [key: string]: string | undefined;
  },
  locals?: App.Locals
): Promise<InstagramShowcase> {
  const profileUrl = config?.Instagram_URL || "https://www.instagram.com/kantorei_mn";
  const handleMatch = /instagram\.com\/([^/?#]+)/i.exec(profileUrl);
  const handle = handleMatch ? `@${handleMatch[1]}` : "@kantorei_mn";

  const livePosts = await fetchOfficialInstagramMedia(locals);
  if (livePosts.length > 0) {
    return {
      profileUrl,
      handle,
      posts: livePosts,
    };
  }

  if (config?.Instagram_Posts) {
    const customUrls = config.Instagram_Posts.split(/[\n,]+/)
      .map((u) => u.trim())
      .filter(Boolean);

    if (customUrls.length > 0) {
      const customPosts: InstagramPostCard[] = [];
      for (const [idx, rawUrl] of customUrls.entries()) {
        const { embedUrl, shortcode } = extractInstagramEmbedUrl(rawUrl);
        if (shortcode && embedUrl) {
          customPosts.push({
            id: `ig-custom-${idx + 1}-${shortcode}`,
            shortcode,
            url: `https://www.instagram.com/p/${shortcode}/`,
            embedUrl,
          });
        }
      }

      if (customPosts.length > 0) {
        return {
          profileUrl,
          handle,
          posts: customPosts,
        };
      }
    }
  }

  const posts: InstagramPostCard[] = FALLBACK_KANTOREI_SHORTCODES.slice(0, 6).map((code) => ({
    id: `ig-${code}`,
    shortcode: code,
    url: `https://www.instagram.com/p/${code}/`,
    embedUrl: `https://www.instagram.com/p/${code}/embed/captioned/`,
  }));

  return {
    profileUrl,
    handle,
    posts,
  };
}
