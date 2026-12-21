import type { MediaItem } from "../../types/public";
import { cachedFetchJson } from "../cache";
import { getEnv } from "../env";
import { getPortalConfig } from "./google/sheets-config";

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

/**
 * Resolves a YouTube channel ID from either an explicit ID, an environment variable,
 * or by fetching the @handle page to find the canonical channel ID.
 */
async function resolveYouTubeChannelId(
  handleUrl: string,
  locals?: App.Locals
): Promise<string | null> {
  const envChannelId = getEnv("YOUTUBE_CHANNEL_ID", locals).trim();
  if (envChannelId && /^UC[\w-]{22}$/.test(envChannelId)) {
    return envChannelId;
  }

  try {
    const res = await fetch(handleUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)",
        Accept: "text/html",
      },
      signal: AbortSignal.timeout(6_000),
    });
    if (res.ok) {
      const html = await res.text();
      // Match 1: <meta itemprop="identifier" content="UC...">
      const metaMatch = /itemprop=["']identifier["']\s+content=["'](UC[\w-]{22})["']/i.exec(html);
      if (metaMatch?.[1]) return metaMatch[1];

      // Match 2: <link rel="canonical" href="https://www.youtube.com/channel/UC...">
      const linkMatch = /channel\/(UC[\w-]{22})/i.exec(html);
      if (linkMatch?.[1]) return linkMatch[1];

      // Match 3: "browseId":"UC..."
      const browseMatch = /["']browseId["']\s*:\s*["'](UC[\w-]{22})["']/i.exec(html);
      if (browseMatch?.[1]) return browseMatch[1];
    }
  } catch {
    // Return null on offline or network failure
  }

  return null;
}

/**
 * Fetches the latest published videos from Kantorei's public YouTube RSS feed.
 * No API key required; zero quota cost; cached with Cloudflare Cache API.
 */
export async function fetchYouTubeChannelMedia(locals?: App.Locals): Promise<MediaItem[]> {
  try {
    return await cachedFetchJson(
      "youtube_media",
      300,
      async () => {
        const config = await getPortalConfig(locals);
        const youtubeUrl = config.YouTube_URL || "https://www.youtube.com/@kantoreiMN";

        const channelId = await resolveYouTubeChannelId(youtubeUrl, locals);
        if (!channelId) {
          throw new Error("Could not resolve YouTube channel ID");
        }

        const feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`;
        const res = await fetch(feedUrl, {
          headers: { Accept: "application/atom+xml, application/xml, text/xml" },
          signal: AbortSignal.timeout(6_000),
        });

        if (!res.ok) {
          throw new Error(`YouTube RSS HTTP ${res.status}`);
        }

        const xml = await res.text();
        const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
        const mediaItems: MediaItem[] = [];

        for (const entry of entries) {
          const idMatch = /<yt:videoId>([^<]+)<\/yt:videoId>/i.exec(entry);
          const titleMatch = /<title>([^<]+)<\/title>/i.exec(entry);
          const publishedMatch = /<published>([^<]+)<\/published>/i.exec(entry);
          const descMatch = /<media:description>([\s\S]*?)<\/media:description>/i.exec(entry);

          if (!idMatch?.[1] || !titleMatch?.[1]) continue;

          const videoId = idMatch[1].trim();
          const rawTitle = decodeXmlEntities(titleMatch[1]);
          const rawDesc = descMatch?.[1] ? decodeXmlEntities(descMatch[1]) : "";

          let formattedDate = "";
          if (publishedMatch?.[1]) {
            try {
              const d = new Date(publishedMatch[1]);
              formattedDate = d.toLocaleDateString("en-US", {
                year: "numeric",
                month: "short",
                timeZone: "America/Chicago",
              });
            } catch {
              // Ignore date parsing failure
            }
          }

          mediaItems.push({
            id: `yt-${videoId}`,
            title: rawTitle,
            subtitle: formattedDate ? `Kantorei · Published ${formattedDate}` : "Kantorei MN",
            youtubeUrl: `https://www.youtube.com/watch?v=${videoId}`,
            category: "Featured Recording",
            description: rawDesc ? `${rawDesc.slice(0, 180)}…` : undefined,
          });
        }

        return mediaItems;
      },
      locals
    );
  } catch (err) {
    console.warn("[YouTube RSS] Error fetching channel media:", err);
    return [];
  }
}
