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

export interface ParsedNaturalDate {
  date: Date;
  isoDate: string;
  hasTime: boolean;
  venueHint: string;
  raw: string;
}

/**
 * Parses an individual natural date string into a structured Date object,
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
export function parseSingleNaturalDate(raw: string): ParsedNaturalDate | null {
  const trimmed = (raw || "").trim();
  if (!trimmed) return null;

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

  const now = new Date();
  const currentYear = now.getFullYear();

  if (slashMatch?.[1] && slashMatch[2]) {
    month = parseInt(slashMatch[1], 10) - 1;
    day = parseInt(slashMatch[2], 10);
    if (slashMatch[3]) {
      year = parseInt(slashMatch[3], 10);
      if (year < 100) year += 2000;
    }
  } else if (isoMatch?.[1] && isoMatch[2] && isoMatch[3]) {
    year = parseInt(isoMatch[1], 10);
    month = parseInt(isoMatch[2], 10) - 1;
    day = parseInt(isoMatch[3], 10);
  } else if (textMonthMatch?.[1] && textMonthMatch[2]) {
    month = MONTHS[textMonthMatch[1].toLowerCase()];
    day = parseInt(textMonthMatch[2], 10);
    if (textMonthMatch[3]) {
      year = parseInt(textMonthMatch[3], 10);
    }
  }

  if (month !== undefined && day !== undefined) {
    if (!year) {
      // Choral season heuristic:
      // Aug-Dec is fall of current season (current year).
      // Jan-Jul is spring. If current month is Aug-Dec, spring is next year.
      const currentMonth = now.getMonth();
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
      let h = parseInt(tMatch[1], 10);
      const m = tMatch[2] ? parseInt(tMatch[2], 10) : 0;
      const ampm = tMatch[3] ? tMatch[3].toLowerCase() : "";
      if (ampm === "pm" && h < 12) h += 12;
      if (ampm === "am" && h === 12) h = 0;
      hours = h;
      minutes = m;
    }

    const d = new Date(year, month, day, hours, minutes);
    if (!Number.isNaN(d.getTime())) {
      const isoDate = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      return { date: d, isoDate, hasTime, venueHint, raw: trimmed };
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
