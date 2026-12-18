import type { ConcertEvent, ConcertStatus } from "../../types/public";
import { isConcertPastByDate } from "./dates-concerts";
import { MONTHS } from "./dates-parser";
import { getTodayIso } from "./utils";

function parseConcertDateTimestamp(concert: ConcertEvent): number {
  if (concert.performances && concert.performances.length > 0) {
    for (const perf of concert.performances) {
      if (perf.isoDate) {
        const d = new Date(`${perf.isoDate}T12:00:00Z`);
        if (!Number.isNaN(d.getTime())) return d.getTime();
      }
      if (perf.dateDisplay) {
        const d = new Date(perf.dateDisplay);
        if (!Number.isNaN(d.getTime())) return d.getTime();
      }
    }
  }

  const raw = concert.datesDisplay || "";
  const isoMatch = /\b(202\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/.exec(raw);
  if (isoMatch) {
    const d = new Date(`${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}T12:00:00Z`);
    if (!Number.isNaN(d.getTime())) return d.getTime();
  }

  const monthMatch =
    /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\b\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(202\d))?/i.exec(
      raw
    );

  if (monthMatch?.[1] && monthMatch[2]) {
    const monthKey = monthMatch[1].toLowerCase();
    const month = MONTHS[monthKey] ?? 0;
    const day = parseInt(monthMatch[2], 10);
    const now = new Date();
    const currentYear = now.getFullYear();

    let year = monthMatch[3] ? parseInt(monthMatch[3], 10) : 0;
    if (!year) {
      const currentMonth = now.getMonth();
      if (currentMonth >= 7) {
        year = month >= 7 ? currentYear : currentYear + 1;
      } else {
        year = month >= 7 ? currentYear - 1 : currentYear;
      }
    }

    let hours = 19;
    let minutes = 30;
    const timeMatch = /(\d{1,2}):(\d{2})\s*(am|pm)/i.exec(raw);
    if (timeMatch?.[1] && timeMatch[2] && timeMatch[3]) {
      let h = parseInt(timeMatch[1], 10);
      const m = parseInt(timeMatch[2], 10);
      const ampm = timeMatch[3].toLowerCase();
      if (ampm === "pm" && h < 12) h += 12;
      if (ampm === "am" && h === 12) h = 0;
      hours = h;
      minutes = m;
    }

    const d = new Date(year, month, day, hours, minutes);
    if (!Number.isNaN(d.getTime())) return d.getTime();
  }

  return Number.MAX_SAFE_INTEGER;
}

function extractTicketIdentifiers(c: ConcertEvent): Set<string> {
  const ids = new Set<string>();
  const collect = (str?: string) => {
    if (!str) return;
    const matches = str.match(/\b(?:\d{5,}|ev_\w+)\b/g);
    if (matches) {
      for (const m of matches) ids.add(m);
    }
  };
  collect(c.ttEventSeriesId);
  collect(c.slug);
  if (c.performances) {
    for (const p of c.performances) {
      collect(p.venueAddress);
      collect(p.venueName);
    }
  }
  return ids;
}

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  let curr = new Array<number>(n + 1).fill(0);

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const diag = prev[j - 1] ?? 0;
      const up = prev[j] ?? 0;
      const left = curr[j - 1] ?? 0;
      curr[j] = a[i - 1] === b[j - 1] ? diag : 1 + Math.min(up, left, diag);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n] ?? 0;
}

function areSameConcert(a: ConcertEvent, b: ConcertEvent): boolean {
  // 1. Direct Ticket Tailor numeric ID or event ID overlap (e.g. 2507642)
  const aIds = extractTicketIdentifiers(a);
  const bIds = extractTicketIdentifiers(b);
  if (aIds.size > 0 && bIds.size > 0) {
    for (const id of aIds) {
      if (bIds.has(id)) return true;
    }
  }

  // 2. Normalized slug or title match
  const norm = (s: string) => (s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const aSlug = norm(a.slug);
  const bSlug = norm(b.slug);
  const aTitle = norm(a.title);
  const bTitle = norm(b.title);

  if (aSlug && (aSlug === bSlug || aSlug === bTitle)) return true;
  if (bSlug && (bSlug === aSlug || bSlug === aTitle)) return true;
  if (aTitle && aTitle === bTitle) return true;

  // 3. Fuzzy title match (e.g. "aventwithkantorei" vs "adventwithkantorei" = distance 1)
  if (aTitle && bTitle) {
    const dist = levenshteinDistance(aTitle, bTitle);
    const maxLen = Math.max(aTitle.length, bTitle.length);
    if (dist <= 2 || (maxLen >= 10 && dist <= 3)) {
      return true;
    }
    // Substring containment (e.g. "voicesacrossborders" contained in longer title)
    if (
      (aTitle.length >= 8 && bTitle.includes(aTitle)) ||
      (bTitle.length >= 8 && aTitle.includes(bTitle))
    ) {
      return true;
    }
  }

  // 4. Same calendar day + shared title keyword
  const aTime = parseConcertDateTimestamp(a);
  const bTime = parseConcertDateTimestamp(b);
  if (
    aTime !== Number.MAX_SAFE_INTEGER &&
    bTime !== Number.MAX_SAFE_INTEGER &&
    Math.abs(aTime - bTime) < 24 * 60 * 60 * 1000
  ) {
    const aWords = a.title
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 4);
    const bWords = b.title
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 4);
    const sharedWord = aWords.some((w) => bWords.includes(w));
    if (sharedWord) return true;
  }

  return false;
}

export function sortConcertsByDate(concerts: ConcertEvent[]): ConcertEvent[] {
  return [...concerts].sort((a, b) => {
    const aTime = parseConcertDateTimestamp(a);
    const bTime = parseConcertDateTimestamp(b);
    if (aTime !== bTime) {
      return aTime - bTime;
    }
    return a.title.localeCompare(b.title);
  });
}

export function mergeAndSortConcerts(
  ttConcerts: ConcertEvent[],
  sheetConcerts: ConcertEvent[]
): ConcertEvent[] {
  const merged: ConcertEvent[] = [];

  // Start with all Ticket Tailor concerts
  for (const tt of ttConcerts) {
    merged.push({ ...tt });
  }

  // Process Google Sheet concerts
  for (const sc of sheetConcerts) {
    const matchIdx = merged.findIndex((existing) => areSameConcert(existing, sc));
    const existing = matchIdx >= 0 ? merged[matchIdx] : undefined;
    if (!existing) {
      // New concert only in sheet (e.g. Free concert, Minnesota Orchestra collaboration)
      merged.push({ ...sc });
    } else {
      // Same concert found! Merge them cleanly:
      // Prefer Google Sheet's curated human titles, descriptions, hero posters, and venues.
      // Prefer Ticket Tailor's live checkout widget URLs and occurrences.

      // Status resolution during merge:
      // If Sheet explicitly marked Draft, keep Draft so admin can edit privately
      let resolvedStatus: ConcertStatus = existing.status;
      if (sc.status === "Draft") {
        resolvedStatus = "Draft";
      } else if (
        existing.status === "Draft" &&
        sc.status !== "On_Sale" &&
        sc.status !== "Upcoming"
      ) {
        resolvedStatus = "Draft";
      } else if (sc.status === "Past" || existing.status === "Past") {
        resolvedStatus = "Past";
      } else if (sc.status === "On_Sale" || existing.status === "On_Sale") {
        resolvedStatus = "On_Sale";
      } else {
        resolvedStatus = sc.status || existing.status;
      }

      merged[matchIdx] = {
        slug: sc.slug || existing.slug,
        title: sc.title || existing.title, // Fixes any typo in Ticket Tailor (e.g. "Avent")
        datesDisplay: sc.datesDisplay || existing.datesDisplay,
        venueName: sc.venueName || existing.venueName,
        venueAddress: sc.venueAddress || existing.venueAddress,
        description: sc.description || existing.description,
        heroImageUrl: sc.heroImageUrl || existing.heroImageUrl,
        posterImageUrl: sc.posterImageUrl || existing.posterImageUrl,
        ttEventSeriesId: existing.ttEventSeriesId || sc.ttEventSeriesId,
        status: resolvedStatus,
        boxOfficeNote: sc.boxOfficeNote || existing.boxOfficeNote,
        performances:
          existing.performances && existing.performances.length > 0
            ? existing.performances
            : sc.performances,
      };
    }
  }

  // Ensure any concert whose performance date has passed is automatically marked Past (unless Draft)
  const today = getTodayIso("America/Chicago");
  for (const c of merged) {
    if (c.status !== "Draft" && isConcertPastByDate(c, today)) {
      c.status = "Past";
    }
  }

  return sortConcertsByDate(merged);
}
