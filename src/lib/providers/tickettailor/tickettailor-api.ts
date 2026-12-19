import type { ConcertEvent, ConcertPerformance, ConcertStatus } from "../../../types/public";
import { cachedFetchJson } from "../../cache";
import { extractDateOnly } from "../../domain/dates-concerts";
import { stripHtml } from "../../domain/sanitize";
import { getTodayIso, sanitizeHeroImageUrl } from "../../domain/utils";
import { getEnv } from "../../env";

interface TicketTailorRawOccurrence {
  id: string;
  start?: { date?: string; time?: string; formatted?: string; iso?: string };
  end?: { date?: string; time?: string; formatted?: string; iso?: string };
  status?: string;
  venue?: { name?: string; postal_address?: string };
  checkout_url?: string;
  url?: string;
}

interface TicketTailorRawEvent {
  id: string;
  name: string;
  description?: string | null;
  status: "draft" | "published" | "closed" | string;
  start?: { date?: string; time?: string; formatted?: string; iso?: string };
  end?: { date?: string; time?: string; formatted?: string; iso?: string };
  venue?: { name?: string; postal_address?: string; country?: string };
  images?: { header?: string; thumbnail?: string };
  checkout_url?: string;
  url?: string;
  hidden?: string | boolean;
  hidden_event?: boolean;
  occurrences?: TicketTailorRawOccurrence[];
}

interface GroupedEventItem {
  ev: TicketTailorRawEvent;
  subLabel: string;
}

function formatSingleDate(
  isoString?: string,
  fallbackDate?: string,
  fallbackTime?: string
): string {
  if (isoString) {
    try {
      const d = new Date(isoString);
      if (!Number.isNaN(d.getTime())) {
        const datePart = d.toLocaleDateString("en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
          timeZone: "America/Chicago",
        });
        const timePart = d.toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          timeZone: "America/Chicago",
        });
        return `${datePart} (${timePart})`;
      }
    } catch {
      // Fall through to raw date/time join
    }
  }
  return [fallbackDate, fallbackTime].filter(Boolean).join(" ");
}

function formatPerformanceDate(iso?: string, fallback?: string): string {
  if (iso) {
    try {
      const d = new Date(iso);
      if (!Number.isNaN(d.getTime())) {
        const datePart = d.toLocaleDateString("en-US", {
          weekday: "long",
          month: "long",
          day: "numeric",
          timeZone: "America/Chicago",
        });
        const timePart = d.toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          timeZone: "America/Chicago",
        });
        return `${datePart} · ${timePart}`;
      }
    } catch {
      // Fall through to fallback string
    }
  }
  return fallback || "";
}

function parseEventName(name: string): { baseTitle: string; subLabel: string } {
  const trimmed = name.trim();
  const patterns = [
    /^(.*?)\s*[-—–:]\s*(Night\s*\d+|Day\s*\d+|Performance\s*\d+|Saturday|Sunday|Shoreview|Edina|Minneapolis|St\.\s*Paul.*)$/i,
    /^(.*?)\s+((?:Night|Day|Part)\s*\d+)$/i,
    /^(.*?)\s*\((Saturday|Sunday|Shoreview|Edina|Night\s*\d+|Day\s*\d+)\)$/i,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(trimmed);
    if (match?.[1]?.trim() && match[2]) {
      return { baseTitle: match[1].trim(), subLabel: match[2].trim() };
    }
  }
  return { baseTitle: trimmed, subLabel: "" };
}

function slugifyConcertTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function resolveCityLabel(venueName: string, fallback: string): string {
  const lower = venueName.toLowerCase();
  if (lower.includes("shoreview")) return "Shoreview";
  if (lower.includes("edina")) return "Edina";
  if (lower.includes("minneapolis")) return "Minneapolis";
  if (lower.includes("st. paul") || lower.includes("saint paul")) return "St. Paul";
  if (fallback) return fallback;
  const parts = venueName.split(/,\s*/);
  return parts[parts.length - 1] || venueName;
}

function resolveVenueShortLabel(venueName: string | undefined, fallback: string): string {
  if (venueName?.includes("Shoreview")) return "Shoreview";
  if (venueName?.includes("Edina")) return "Edina";
  return fallback;
}

function resolveStatusFromSignals(params: {
  isDraft: boolean;
  isPublished: boolean;
  isClosed: boolean;
  latestDate: string | null;
  today: string;
}): ConcertStatus {
  const { isDraft, isPublished, isClosed, latestDate, today } = params;
  if (isDraft || (!isPublished && !isClosed)) return "Draft";
  if (latestDate && latestDate < today) return "Past";
  if (isPublished) return "On_Sale";
  if (isClosed) return "Past";
  return "Draft";
}

function getLatestDateFromEvents(
  events: Array<Pick<TicketTailorRawEvent, "start" | "end">>
): string | null {
  const dates: string[] = [];
  for (const ev of events) {
    for (const raw of [ev.start?.date, ev.start?.iso, ev.end?.date, ev.end?.iso]) {
      const parsed = extractDateOnly(raw);
      if (parsed) dates.push(parsed);
    }
  }
  dates.sort();
  return dates[dates.length - 1] ?? null;
}

function groupRawEventsByProgram(
  rawEvents: TicketTailorRawEvent[]
): Map<string, GroupedEventItem[]> {
  const sorted = [...rawEvents].sort((a, b) => {
    const aIso = a.start?.iso || a.start?.date || "";
    const bIso = b.start?.iso || b.start?.date || "";
    return aIso.localeCompare(bIso);
  });

  const programMap = new Map<string, GroupedEventItem[]>();
  for (const ev of sorted) {
    const { baseTitle, subLabel } = parseEventName(ev.name);
    const list = programMap.get(baseTitle) ?? [];
    list.push({ ev, subLabel });
    programMap.set(baseTitle, list);
  }
  return programMap;
}

function buildMultiNightConcert(
  baseTitle: string,
  items: GroupedEventItem[],
  today: string
): ConcertEvent {
  const firstEv = items[0]!.ev;
  const datesDisplay = items
    .map((it) => formatSingleDate(it.ev.start?.iso, it.ev.start?.date, it.ev.start?.time))
    .filter(Boolean)
    .join(" & ");

  const uniqueVenues = Array.from(
    new Set(items.map((it) => it.ev.venue?.name?.trim()).filter((v): v is string => Boolean(v)))
  );
  const venueName = uniqueVenues.join(" · ") || "Twin Cities Sanctuary";
  const venueAddress = firstEv.venue?.postal_address || "";

  const ttEventSeriesId = items
    .map((it) => {
      const dateLabel = formatSingleDate(it.ev.start?.iso, it.ev.start?.date, it.ev.start?.time);
      const venueShort = resolveVenueShortLabel(it.ev.venue?.name, it.subLabel);
      const label = [dateLabel, venueShort ? `(${venueShort})` : ""].filter(Boolean).join(" ");
      const targetUrl = it.ev.checkout_url || it.ev.url || it.ev.id;
      return `${label}: ${targetUrl}`;
    })
    .join(" | ");

  const latestDate = getLatestDateFromEvents(items.map((it) => it.ev));
  const status = resolveStatusFromSignals({
    isDraft: items.every((it) => it.ev.status === "draft"),
    isPublished: items.some((it) => it.ev.status === "published"),
    isClosed: items.some((it) => it.ev.status === "closed"),
    latestDate,
    today,
  });

  const performances: ConcertPerformance[] = items.map((it) => {
    const vName = it.ev.venue?.name?.trim() || "Twin Cities Sanctuary";
    return {
      dateDisplay: formatPerformanceDate(it.ev.start?.iso, it.ev.start?.formatted),
      venueName: vName,
      venueAddress: it.ev.venue?.postal_address?.trim() || "",
      label: resolveCityLabel(vName, it.subLabel),
      isoDate: extractDateOnly(it.ev.start?.iso || it.ev.start?.date) || undefined,
    };
  });

  return {
    slug: slugifyConcertTitle(baseTitle),
    title: baseTitle,
    datesDisplay,
    venueName,
    venueAddress,
    description: firstEv.description
      ? stripHtml(firstEv.description)
      : "Join Kantorei for this seasonal concert performance across Twin Cities venues.",
    ttEventSeriesId,
    status,
    heroImageUrl: sanitizeHeroImageUrl(firstEv.images?.header || firstEv.images?.thumbnail),
    posterImageUrl: sanitizeHeroImageUrl(firstEv.images?.thumbnail || firstEv.images?.header),
    performances,
  };
}

function buildSingleEventConcert(ev: TicketTailorRawEvent, today: string): ConcertEvent {
  const occurrences = ev.occurrences && ev.occurrences.length > 0 ? ev.occurrences : [];
  const hasMultipleOccurrences = occurrences.length > 1;

  const datesDisplay = hasMultipleOccurrences
    ? occurrences
        .map((occ) => formatSingleDate(occ.start?.iso, occ.start?.date, occ.start?.time))
        .filter(Boolean)
        .join(" & ")
    : formatSingleDate(ev.start?.iso, ev.start?.date, ev.start?.time);

  const venueName = ev.venue?.name || occurrences[0]?.venue?.name || "Twin Cities Sanctuary";
  const venueAddress = ev.venue?.postal_address || occurrences[0]?.venue?.postal_address || "";

  const performances: ConcertPerformance[] = hasMultipleOccurrences
    ? occurrences.map((occ, idx) => ({
        dateDisplay: formatPerformanceDate(occ.start?.iso, occ.start?.formatted),
        venueName: occ.venue?.name?.trim() || venueName,
        venueAddress: occ.venue?.postal_address?.trim() || venueAddress,
        label: `Performance ${idx + 1}`,
        isoDate: extractDateOnly(occ.start?.iso || occ.start?.date) || undefined,
      }))
    : [
        {
          dateDisplay: formatPerformanceDate(ev.start?.iso, ev.start?.formatted),
          venueName,
          venueAddress,
          isoDate: extractDateOnly(ev.start?.iso || ev.start?.date) || undefined,
        },
      ];

  const latestDate = getLatestDateFromEvents([ev, ...occurrences]);
  const status = resolveStatusFromSignals({
    isDraft: ev.status === "draft" || !ev.status,
    isPublished: ev.status === "published",
    isClosed: ev.status === "closed",
    latestDate,
    today,
  });

  const baseSeriesUrl = ev.checkout_url || ev.url || ev.id;
  const ttEventSeriesId =
    hasMultipleOccurrences && occurrences.some((o) => o.url || o.checkout_url)
      ? occurrences
          .map((o) => {
            const label = formatSingleDate(o.start?.iso, o.start?.date, o.start?.time);
            return `${label}: ${o.checkout_url || o.url || baseSeriesUrl}`;
          })
          .join(" | ")
      : baseSeriesUrl;

  return {
    slug: slugifyConcertTitle(ev.name || ev.id),
    title: ev.name,
    datesDisplay,
    venueName,
    venueAddress,
    description: ev.description
      ? stripHtml(ev.description)
      : "Join Kantorei for this seasonal concert performance.",
    ttEventSeriesId,
    status,
    heroImageUrl: sanitizeHeroImageUrl(ev.images?.header || ev.images?.thumbnail),
    posterImageUrl: sanitizeHeroImageUrl(ev.images?.thumbnail || ev.images?.header),
    performances,
  };
}

/**
 * Directly fetches live concerts from Ticket Tailor REST API (`/v1/events`).
 * Eliminates redundant double-entry in Google Sheets when TICKET_TAILOR_API_KEY is configured.
 */
export async function fetchTicketTailorEvents(locals?: App.Locals): Promise<ConcertEvent[]> {
  const apiKey = getEnv("TICKET_TAILOR_API_KEY", locals)
    .trim()
    .replace(/^['"]|['"]$/g, "");
  if (!apiKey || apiKey === "DEMO") {
    return [];
  }

  try {
    return await cachedFetchJson(
      "tickettailor_events",
      180,
      async () => {
        const res = await fetch("https://api.tickettailor.com/v1/events?limit=50", {
          headers: {
            Authorization: `Basic ${btoa(`${apiKey}:`)}`,
            Accept: "application/json",
          },
          signal: AbortSignal.timeout(8_000),
        });

        if (!res.ok) {
          throw new Error(`Ticket Tailor HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
        }

        const json = (await res.json()) as { data?: TicketTailorRawEvent[] };
        const visibleEvents = (json.data || []).filter(
          (ev) => ev.hidden !== "true" && ev.hidden !== true && !ev.hidden_event
        );

        const today = getTodayIso("America/Chicago");
        const grouped = groupRawEventsByProgram(visibleEvents);
        const concerts: ConcertEvent[] = [];

        for (const [baseTitle, items] of grouped.entries()) {
          const first = items[0];
          if (!first) continue;
          concerts.push(
            items.length > 1
              ? buildMultiNightConcert(baseTitle, items, today)
              : buildSingleEventConcert(first.ev, today)
          );
        }

        return concerts;
      },
      locals
    );
  } catch (err) {
    console.warn("[TicketTailor] Error in fetchTicketTailorEvents:", err);
    return [];
  }
}
