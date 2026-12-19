export const DEFAULT_CONCERT_TIMEZONE = "America/Chicago";

export const MONTHS: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

interface ZonedWallClockParts {
  year: number;
  /** 1-indexed month (1-12) */
  month: number;
  /** 1-indexed day of month (1-31) */
  day: number;
  /** 24-hour clock hour (0-23) */
  hours: number;
  /** Minute (0-59) */
  minutes: number;
  /** Second (0-59) */
  seconds: number;
}

export interface ParsedNaturalDate {
  /** True UTC instant representing the parsed wall-clock date/time in `timeZone`. */
  date: Date;
  isoDate: string;
  year: number;
  /** 1-indexed month (1-12) in `timeZone`. */
  month: number;
  /** 1-indexed day (1-31) in `timeZone`. */
  day: number;
  /** 24-hour wall-clock hour (0-23) in `timeZone`. */
  hours: number;
  /** Wall-clock minute (0-59) in `timeZone`. */
  minutes: number;
  timeZone: string;
  hasTime: boolean;
  venueHint: string;
  raw: string;
}

export interface ParseNaturalDateOptions {
  timeZone?: string;
  fallbackIsoDate?: string;
}

/**
 * Extracts wall-clock date/time parts for a `Date` instant in the given IANA timezone,
 * completely independent of the host process `TZ` (e.g. `TZ=UTC` on Cloudflare Workers).
 */
function getZonedDateParts(date: Date, timeZone = DEFAULT_CONCERT_TIMEZONE): ZonedWallClockParts {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  let year = date.getUTCFullYear();
  let month = date.getUTCMonth() + 1;
  let day = date.getUTCDate();
  let hours = date.getUTCHours();
  let minutes = date.getUTCMinutes();
  let seconds = date.getUTCSeconds();

  for (const part of formatter.formatToParts(date)) {
    if (part.type === "year") year = Number.parseInt(part.value, 10);
    else if (part.type === "month") month = Number.parseInt(part.value, 10);
    else if (part.type === "day") day = Number.parseInt(part.value, 10);
    else if (part.type === "hour") {
      const parsedHour = Number.parseInt(part.value, 10);
      hours = parsedHour === 24 ? 0 : parsedHour;
    } else if (part.type === "minute") minutes = Number.parseInt(part.value, 10);
    else if (part.type === "second") seconds = Number.parseInt(part.value, 10);
  }

  return { year, month, day, hours, minutes, seconds };
}

function getTimeZoneOffsetMs(instantMs: number, timeZone: string): number {
  const parts = getZonedDateParts(new Date(instantMs), timeZone);
  const asUtcMs = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hours,
    parts.minutes,
    parts.seconds
  );
  return asUtcMs - instantMs;
}

/**
 * Converts a wall-clock date/time in an IANA timezone (default `America/Chicago`)
 * into the exact UTC `Date` instant, performing a second pass for DST boundary transitions.
 */
function zonedWallClockToDate(
  year: number,
  monthIndex: number,
  day: number,
  hours: number,
  minutes: number,
  timeZone = DEFAULT_CONCERT_TIMEZONE
): Date {
  const wallAsUtcMs = Date.UTC(year, monthIndex, day, hours, minutes, 0, 0);
  try {
    const offset1 = getTimeZoneOffsetMs(wallAsUtcMs, timeZone);
    let instantMs = wallAsUtcMs - offset1;
    const offset2 = getTimeZoneOffsetMs(instantMs, timeZone);
    if (offset2 !== offset1) {
      instantMs = wallAsUtcMs - offset2;
    }
    return new Date(instantMs);
  } catch {
    return new Date(wallAsUtcMs);
  }
}

/**
 * Formats an instant as `YYYYMMDDTHHMMSS` in the specified IANA timezone for RFC 5545 `TZID` lines.
 */
export function formatZonedCompactDateTime(
  date: Date,
  timeZone = DEFAULT_CONCERT_TIMEZONE
): string {
  const p = getZonedDateParts(date, timeZone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.year}${pad(p.month)}${pad(p.day)}T${pad(p.hours)}${pad(p.minutes)}${pad(p.seconds)}`;
}

/**
 * Formats 24-hour wall-clock `(hours, minutes)` as `"3:00 PM"` with standard ASCII spaces.
 */
export function formatWallClockTime12h(hours: number, minutes: number): string {
  const meridiem = hours >= 12 ? "PM" : "AM";
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour12}:${String(minutes).padStart(2, "0")} ${meridiem}`;
}

/**
 * Parses an individual natural date string into a structured Date object representing
 * wall-clock time in `America/Chicago` (immune to `TZ=UTC` on Cloudflare Workers),
 * extracting optional venue hint in parentheses or after hyphen.
 *
 * Supported formats:
 * - "12/19/2026 3:00 PM (Shoreview)"
 * - "12/20/26 3pm - Edina"
 * - "Dec 19, 2026 3pm"
 * - "Saturday, December 19, 3:00 PM"
 * - "2027-03-20 7:30 PM"
 * - "May 14 at 8:00 PM"
 * - "12/19 3pm" (infers choir season year)
 */
export function parseSingleNaturalDate(
  raw: string,
  options?: ParseNaturalDateOptions
): ParsedNaturalDate | null {
  const trimmed = (raw || "").trim();
  if (!trimmed) return null;

  const timeZone = options?.timeZone || DEFAULT_CONCERT_TIMEZONE;
  let venueHint = "";
  let cleaned = trimmed;

  // Extract optional venue/label in parentheses e.g. (Shoreview) or after hyphen/dash e.g. - Shoreview
  const parenMatch = /\(([^)]+)\)$/.exec(cleaned);
  if (parenMatch?.[1]) {
    const inside = parenMatch[1].trim();
    const timeInParen = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i.exec(inside);
    if (timeInParen) {
      cleaned = cleaned.replace(/\(([^)]+)\)$/, timeInParen[0]);
      venueHint = inside
        .replace(timeInParen[0], "")
        .replace(/^[\s·—–:-]+|[\s·—–:-]+$/g, "")
        .trim();
    } else {
      venueHint = inside;
      cleaned = cleaned.replace(/\s*\([^)]+\)$/, "").trim();
    }
  } else {
    const dashMatch = /\s+[-—–]\s+([A-Za-z\s,.'-]+)$/.exec(cleaned);
    if (dashMatch?.[1]) {
      venueHint = dashMatch[1].trim();
      cleaned = cleaned.slice(0, dashMatch.index).trim();
    }
  }

  let year: number | undefined;
  let month: number | undefined;
  let day: number | undefined;

  const slashMatch = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/.exec(cleaned);
  const isoMatch = /\b(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/.exec(cleaned);
  const textMonthMatch =
    /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\b\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(20\d{2}))?/i.exec(
      cleaned
    );

  if (slashMatch?.[1] && slashMatch[2]) {
    month = Number.parseInt(slashMatch[1], 10) - 1;
    day = Number.parseInt(slashMatch[2], 10);
    if (slashMatch[3]) {
      year = Number.parseInt(slashMatch[3], 10);
      if (year < 100) year += 2000;
    }
  } else if (isoMatch?.[1] && isoMatch[2] && isoMatch[3]) {
    year = Number.parseInt(isoMatch[1], 10);
    month = Number.parseInt(isoMatch[2], 10) - 1;
    day = Number.parseInt(isoMatch[3], 10);
  } else if (textMonthMatch?.[1] && textMonthMatch[2]) {
    month = MONTHS[textMonthMatch[1].toLowerCase()];
    day = Number.parseInt(textMonthMatch[2], 10);
    if (textMonthMatch[3]) {
      year = Number.parseInt(textMonthMatch[3], 10);
    }
  }

  // Fallback to explicit isoDate if raw text lacked a parseable date or year
  const fallbackIsoMatch = options?.fallbackIsoDate
    ? /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.exec(options.fallbackIsoDate.trim())
    : null;
  if (fallbackIsoMatch) {
    if (year === undefined) {
      year = Number.parseInt(fallbackIsoMatch[1] ?? "2026", 10);
    }
    if (month === undefined || day === undefined) {
      month = Number.parseInt(fallbackIsoMatch[2] ?? "1", 10) - 1;
      day = Number.parseInt(fallbackIsoMatch[3] ?? "1", 10);
    }
  }

  if (month !== undefined && day !== undefined) {
    if (!year) {
      // Choral season heuristic evaluated in choir timezone (America/Chicago):
      // Aug-Dec is fall of current season; Jan-Jul is spring.
      const nowParts = getZonedDateParts(new Date(), timeZone);
      const currentYear = nowParts.year;
      const currentMonth = nowParts.month - 1;
      if (currentMonth >= 7) {
        year = month >= 7 ? currentYear : currentYear + 1;
      } else {
        year = month >= 7 ? currentYear - 1 : currentYear;
      }
    }

    let hours = 19;
    let minutes = 30;
    let hasTime = false;

    const tMatch =
      /(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i.exec(cleaned) ||
      /(?:at\s+)?(\d{1,2}):(\d{2})/i.exec(cleaned);

    if (tMatch?.[1]) {
      hasTime = true;
      let h = Number.parseInt(tMatch[1], 10);
      const m = tMatch[2] ? Number.parseInt(tMatch[2], 10) : 0;
      const ampm = tMatch[3] ? tMatch[3].toLowerCase() : "";
      if (ampm === "pm" && h < 12) h += 12;
      if (ampm === "am" && h === 12) h = 0;
      hours = h;
      minutes = m;
    }

    const d = zonedWallClockToDate(year, month, day, hours, minutes, timeZone);
    if (!Number.isNaN(d.getTime())) {
      const isoDate = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      return {
        date: d,
        isoDate,
        year,
        month: month + 1,
        day,
        hours,
        minutes,
        timeZone,
        hasTime,
        venueHint,
        raw: trimmed,
      };
    }
  }

  return null;
}

/**
 * Splits a raw date cell value into individual performance segments.
 * Supports:
 * - Newlines (Option+Enter in Google Sheets)
 * - Pipe delimiters "|"
 * - Semicolons ";"
 * - Ampersands " & "
 */
export function splitDateSegments(raw: string): string[] {
  const trimmed = (raw || "").trim();
  if (!trimmed) return [];

  if (trimmed.includes("\n")) {
    return trimmed
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (trimmed.includes("|")) {
    return trimmed
      .split(/\s*\|\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (trimmed.includes(";")) {
    return trimmed
      .split(/\s*;\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (trimmed.includes(" & ")) {
    return trimmed
      .split(/\s+&\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  return [trimmed];
}
