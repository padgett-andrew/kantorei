import type { ResolvedTicketTailorEntry } from "../../../types/public";
import { decodeBasicHtmlEntities } from "../../domain/sanitize";

const resolvedUrlCache = new Map<string, { widgetUrl: string; expiresAt: number }>();

function normalizeBoxOfficeSlug(boxOfficeBaseUrl: string): string {
  const trimmed = (boxOfficeBaseUrl || "").trim();
  const shortMatch = /buytickets\.at\/([^/?#]+)/i.exec(trimmed);
  if (shortMatch?.[1]) return shortMatch[1];
  const eventsMatch = /tickettailor\.com\/(?:events|all-tickets)\/([^/?#]+)/i.exec(trimmed);
  if (eventsMatch?.[1] && eventsMatch[1] !== "demo") return eventsMatch[1];
  return "";
}

async function resolveEventPageToWidgetUrl(eventPageUrl: string): Promise<string> {
  const now = Date.now();
  const cached = resolvedUrlCache.get(eventPageUrl);
  if (cached && cached.expiresAt > now) {
    return cached.widgetUrl;
  }

  try {
    const res = await fetch(eventPageUrl, {
      headers: { Accept: "text/html" },
      signal: AbortSignal.timeout(6_000),
    });
    if (res.ok) {
      const html = decodeBasicHtmlEntities(await res.text());
      const chkMatch =
        /(\/checkout\/(?:view-event|new-session)\/id\/\d+\/chk\/[a-zA-Z0-9]+\/?)/i.exec(html);
      if (chkMatch) {
        const widgetUrl = `https://www.tickettailor.com${chkMatch[1]}?ref=website_widget`;
        resolvedUrlCache.set(eventPageUrl, {
          widgetUrl,
          expiresAt: now + 30 * 60 * 1000, // 30 minutes
        });
        return widgetUrl;
      }
    }
  } catch {
    // Fall back cleanly if offline or unreachable
  }

  return eventPageUrl;
}

/**
 * Detects an arts presenter, ticketing platform, or venue organization name from an external URL.
 */
export function detectProviderFromUrl(urlStr: string): string {
  try {
    const parsed = new URL(urlStr);
    const fullHost = parsed.hostname.toLowerCase();
    // Strip common technical subdomains that don't indicate the actual presenter organization
    const host = fullHost.replace(
      /^(?:www|tickets?|boxoffice|secure|events?|buy|order|store|shop|portal|app|tours?)\./,
      ""
    );

    // 1. Regional Orchestras, Halls & Twin Cities Arts Partners
    if (host.includes("minnesotaorchestra")) return "Minnesota Orchestra";
    if (host.includes("thespco") || host.includes("spco")) return "Saint Paul Chamber Orchestra";
    if (host.includes("ordway")) return "The Ordway";
    if (host.includes("schubert")) return "The Schubert Club";
    if (host.includes("vocalessence")) return "VocalEssence";
    if (host.includes("northrop")) return "Northrop";
    if (host.includes("thecedar") || host.includes("thecedar.org")) {
      return "The Cedar Cultural Center";
    }
    if (host.includes("fitzgeraldtheater") || host.includes("first-avenue")) {
      return "The Fitzgerald Theater";
    }
    if (host.includes("dakotacooks") || host.includes("dakotajazz")) return "The Dakota";
    if (host.includes("walkerart")) return "Walker Art Center";
    if (host.includes("artsmia")) return "Minneapolis Institute of Art";
    if (host.includes("choralarts")) return "Choral Arts";
    if (host.includes("dalewarland")) return "Dale Warland Singers";
    if (host.includes("lakesareamusic") || host.includes("lamf")) {
      return "Lakes Area Music Festival";
    }
    if (host.includes("carnegiehall")) return "Carnegie Hall";
    if (host.includes("kennedy-center")) return "The Kennedy Center";
    if (host.includes("mpr.org") || host.includes("yourclassical")) {
      return "Minnesota Public Radio";
    }

    // 2. Twin Cities & Regional Sacred / Cathedral Venues
    if (host.includes("cathedralsaintpaul") || host.includes("cathedral-stpaul")) {
      return "Cathedral of Saint Paul";
    }
    if (host.includes("mary.org") || host.includes("basilicastmary") || host.includes("basilica")) {
      return "The Basilica of Saint Mary";
    }
    if (host.includes("cpcstpaul")) return "Central Presbyterian Church";
    if (host.includes("westminstermpls")) return "Westminster Presbyterian Church";

    // 3. Choral Associations
    if (host.includes("acda.org") || host.includes("acda-mn")) return "ACDA";
    if (host.includes("chorusamerica")) return "Chorus America";

    // 4. Universities & Colleges
    if (host.includes("umn.edu")) return "University of Minnesota";
    if (host.includes("stthomas.edu")) return "University of St. Thomas";
    if (host.includes("stolaf.edu")) return "St. Olaf College";
    if (host.includes("gustavus.edu")) return "Gustavus Adolphus College";
    if (host.includes("cord.edu") || host.includes("concordiacollege")) return "Concordia College";
    if (host.includes("csbsju.edu")) return "College of Saint Benedict & Saint John's University";
    if (host.includes("luther.edu")) return "Luther College";
    if (host.includes("macalester.edu")) return "Macalester College";
    if (host.includes("augsburg.edu")) return "Augsburg University";
    if (host.includes("unwsp.edu")) return "University of Northwestern – St. Paul";

    // 5. Ticketing Platforms
    if (host.includes("ticketmaster") || host.includes("livenation")) return "Ticketmaster";
    if (host.includes("eventbrite")) return "Eventbrite";
    if (host.includes("axs.com") || host.includes("axs.")) return "AXS";
    if (host.includes("etix.com")) return "Etix";
    if (host.includes("tixr.com")) return "Tixr";
    if (host.includes("seatgeek")) return "SeatGeek";
    if (host.includes("ovationtix") || host.includes("audienceview")) return "AudienceView";
    if (host.includes("brownpapertickets")) return "Brown Paper Tickets";
    if (host.includes("citywinery")) return "City Winery";

    // 6. Generic clean fallback for other domains (e.g. crosstown-arts.org -> "Crosstown Arts")
    const baseName = host.split(".")[0] || "";
    if (baseName && baseName !== "tickets" && baseName !== "boxoffice") {
      const words = baseName.split(/[-_]+/).filter(Boolean);
      return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
    }
  } catch {
    // ignore
  }
  return "";
}

function isPerformanceTimeLabel(text: string): boolean {
  return /\b(?:mon|tue|wed|thu|fri|sat|sun|monday|tuesday|wednesday|thursday|friday|saturday|sunday|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december|\d{1,2}:\d{2}|\d{1,2}\s*(?:am|pm)|matinee|evening|night|performance|show)\b/i.test(
    text
  );
}

async function resolveSingleTarget(
  rawTarget: string,
  boxOfficeBaseUrl: string
): Promise<{
  widgetUrl: string;
  publicUrl: string;
  isExternal?: boolean;
  isFree?: boolean;
  externalProvider?: string;
} | null> {
  const trimmed = rawTarget.trim();
  if (!trimmed || trimmed === "DEMO" || trimmed === "DEMO_SERIES_ID") {
    return null;
  }

  // 0. Free / No tickets / Goodwill admission keywords
  if (/^(?:FREE|FREE_ADMISSION|DOOR|AT_DOOR|DONATION|NO_TICKETS|UNRESERVED)$/i.test(trimmed)) {
    return {
      widgetUrl: "",
      publicUrl: "",
      isFree: true,
    };
  }

  // 1. Pasted <script data-url="https://..."> embed snippet
  const dataUrlMatch = /data-url=["'](https:\/\/[^"']+)["']/i.exec(trimmed);
  if (dataUrlMatch?.[1]) {
    return { widgetUrl: dataUrlMatch[1], publicUrl: dataUrlMatch[1] };
  }

  // 2. Direct /checkout/view-event/... or /all-tickets/... widget URL
  const directMatch =
    /^(https?:\/\/(?:www\.)?tickettailor\.com\/(?:checkout|all-tickets)\/[^\s"']+)/i.exec(trimmed);
  if (directMatch?.[1]) {
    const cleanUrl = directMatch[1];
    const withRef = cleanUrl.includes("ref=")
      ? cleanUrl
      : `${cleanUrl}${cleanUrl.includes("?") ? "&" : "?"}ref=website_widget`;
    return { widgetUrl: withRef, publicUrl: cleanUrl };
  }

  // 3. buytickets.at/<slug>/<eventId> or buytickets.at/<slug>
  const shortMatch = /^https?:\/\/(?:www\.)?buytickets\.at\/([^/?#]+)(?:\/([^/?#]+))?/i.exec(
    trimmed
  );
  if (shortMatch) {
    const [, slug, eventId] = shortMatch;
    if (!eventId) {
      return {
        widgetUrl: `https://www.tickettailor.com/all-tickets/${slug}/?ref=website_widget`,
        publicUrl: `https://buytickets.at/${slug}`,
      };
    }
    const eventPageUrl = `https://www.tickettailor.com/events/${slug}/${eventId}`;
    const widgetUrl = await resolveEventPageToWidgetUrl(eventPageUrl);
    return {
      widgetUrl,
      publicUrl: `https://buytickets.at/${slug}/${eventId}`,
    };
  }

  // 4. tickettailor.com/events/<slug>/<eventId> or tickettailor.com/events/<slug>
  const ttEventsMatch =
    /^https?:\/\/(?:www\.)?tickettailor\.com\/events\/([^/?#]+)(?:\/([^/?#]+))?/i.exec(trimmed);
  if (ttEventsMatch) {
    const [, slug, eventId] = ttEventsMatch;
    if (slug === "demo") return null;
    if (!eventId) {
      return {
        widgetUrl: `https://www.tickettailor.com/all-tickets/${slug}/?ref=website_widget`,
        publicUrl: `https://www.tickettailor.com/events/${slug}`,
      };
    }
    const eventPageUrl = `https://www.tickettailor.com/events/${slug}/${eventId}`;
    const widgetUrl = await resolveEventPageToWidgetUrl(eventPageUrl);
    return {
      widgetUrl,
      publicUrl: eventPageUrl,
    };
  }

  // 5. Bare numeric Event ID combined with PUBLIC_TICKET_TAILOR_BOX_OFFICE_URL
  const slug = normalizeBoxOfficeSlug(boxOfficeBaseUrl);
  if (slug && /^\d+$/.test(trimmed)) {
    const eventPageUrl = `https://www.tickettailor.com/events/${slug}/${trimmed}`;
    const widgetUrl = await resolveEventPageToWidgetUrl(eventPageUrl);
    return {
      widgetUrl,
      publicUrl: `https://buytickets.at/${slug}/${trimmed}`,
    };
  }

  // 6. External partner box office (e.g. Minnesota Orchestra, SPCO, Ordway, Schubert Club, Eventbrite, etc.)
  if (/^https?:\/\//i.test(trimmed)) {
    const provider = detectProviderFromUrl(trimmed);
    const isFree = /\b(?:free|rsvp|admission|open-seating)\b/i.test(trimmed);

    return {
      widgetUrl: "",
      publicUrl: trimmed,
      isExternal: true,
      isFree,
      externalProvider: provider || undefined,
    };
  }

  return null;
}

export async function resolveTicketTailorEntries(
  rawInput: string,
  boxOfficeBaseUrl: string,
  defaultLabels: string[]
): Promise<ResolvedTicketTailorEntry[]> {
  const trimmed = (rawInput || "").trim();
  if (!trimmed || trimmed === "DEMO" || trimmed === "DEMO_SERIES_ID") {
    return [];
  }

  // Multiple <script data-url="..."> snippets pasted together
  const scriptUrls = Array.from(trimmed.matchAll(/data-url=["'](https:\/\/[^"']+)["']/gi))
    .map((m) => m[1])
    .filter((u): u is string => typeof u === "string");
  if (scriptUrls.length > 1) {
    return scriptUrls.map((url, idx) => ({
      label: defaultLabels[idx] || `Performance ${idx + 1}`,
      widgetUrl: url,
      publicUrl: url,
    }));
  }

  const parts = trimmed.includes("<script")
    ? [trimmed]
    : trimmed
        .split(/\s*(?:\||;|\r?\n)\s*/)
        .map((p) => p.trim())
        .filter(Boolean);

  // Check for explicit partner/presenter directive (e.g. "Partner: Minnesota Orchestra" or "Presenter: SPCO")
  let explicitGlobalProvider = "";
  const candidateParts: string[] = [];

  for (const part of parts) {
    const directiveMatch = /^(?:partner|presenter|host|provider|organization|org):\s*(.+)$/i.exec(
      part
    );
    if (directiveMatch?.[1]) {
      explicitGlobalProvider = directiveMatch[1].trim();
      continue;
    }
    candidateParts.push(part);
  }

  const resolved = await Promise.all(
    candidateParts.map(async (part, idx): Promise<ResolvedTicketTailorEntry | null> => {
      // Support "Label: URL", "[Label] URL", or "(Label) URL"
      const bracketMatch = /^[[(](.*?)[\])]\s*(https?:\/\/\S+|\d+)$/.exec(part);
      const colonMatch = /^(.*?):\s*(https?:\/\/\S+|\d+)$/.exec(part);
      const matched =
        bracketMatch ||
        (colonMatch?.[1] !== undefined && !/^https?$/i.test(colonMatch[1]) ? colonMatch : null);

      const customLabel = matched?.[1] ? matched[1].trim() : "";
      const targetStr = customLabel && matched?.[2] ? matched[2] : part;

      const res = await resolveSingleTarget(targetStr, boxOfficeBaseUrl);
      if (!res) return null;

      const isTimeLabel = customLabel ? isPerformanceTimeLabel(customLabel) : false;
      const providerOverride =
        explicitGlobalProvider ||
        (!isTimeLabel && customLabel ? customLabel : "") ||
        res.externalProvider;

      return {
        label:
          (isTimeLabel ? customLabel : "") ||
          defaultLabels[idx] ||
          (customLabel && !explicitGlobalProvider ? customLabel : "") ||
          (res.isFree ? "Free Admission" : `Performance ${idx + 1}`),
        widgetUrl: res.widgetUrl,
        publicUrl: res.publicUrl,
        isExternal: res.isExternal,
        isFree: res.isFree,
        externalProvider: providerOverride,
      };
    })
  );

  return resolved.filter((r): r is ResolvedTicketTailorEntry => r !== null);
}
