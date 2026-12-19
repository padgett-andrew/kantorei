import {
  DEFAULT_CONCERT_TIMEZONE,
  formatZonedCompactDateTime,
  parseSingleNaturalDate,
} from "./dates-parser";

export function formatUtcCompact(d: Date): string {
  return d
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

export function getCentralVTimezoneLines(timeZone: string): string[] {
  if (timeZone !== "America/Chicago") return [];
  return [
    "BEGIN:VTIMEZONE",
    "TZID:America/Chicago",
    "X-LIC-LOCATION:America/Chicago",
    "BEGIN:DAYLIGHT",
    "TZOFFSETFROM:-0600",
    "TZOFFSETTO:-0500",
    "TZNAME:CDT",
    "DTSTART:19700308T020000",
    "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU",
    "END:DAYLIGHT",
    "BEGIN:STANDARD",
    "TZOFFSETFROM:-0500",
    "TZOFFSETTO:-0600",
    "TZNAME:CST",
    "DTSTART:19701101T020000",
    "RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU",
    "END:STANDARD",
    "END:VTIMEZONE",
  ];
}

export interface ConcertCalendarArtifacts {
  startDate: Date;
  endDate: Date;
  googleUrl: string;
  outlookLiveUrl: string;
  office365Url: string;
  icsContent: string;
}

/**
 * Pure client-safe builder for timezone-accurate Google Calendar, Outlook, Microsoft 365
 * links and RFC 5545 `.ics` content anchored to `America/Chicago` (zero server env / Zod imports).
 */
export function buildConcertCalendarArtifacts(params: {
  fullTitle: string;
  description: string;
  fullLocation: string;
  dateStr: string;
  isoDate?: string;
  durationHours?: number;
  timeZone?: string;
}): ConcertCalendarArtifacts {
  const {
    fullTitle,
    description,
    fullLocation,
    dateStr,
    isoDate,
    durationHours = 2,
    timeZone = DEFAULT_CONCERT_TIMEZONE,
  } = params;

  const parsed = parseSingleNaturalDate(dateStr, { timeZone, fallbackIsoDate: isoDate });
  const startDate = parsed ? parsed.date : new Date();
  const endDate = new Date(startDate.getTime() + durationHours * 60 * 60 * 1000);

  const googleUrl = (() => {
    const u = new URL("https://calendar.google.com/calendar/render");
    u.searchParams.set("action", "TEMPLATE");
    u.searchParams.set("text", fullTitle);
    u.searchParams.set("dates", `${formatUtcCompact(startDate)}/${formatUtcCompact(endDate)}`);
    u.searchParams.set("ctz", timeZone);
    u.searchParams.set("details", description);
    u.searchParams.set("location", fullLocation);
    return u.toString();
  })();

  const startIsoUtc = startDate.toISOString();
  const endIsoUtc = endDate.toISOString();

  const buildOutlookUrl = (base: string) => {
    const u = new URL(base);
    u.searchParams.set("path", "/calendar/action/compose");
    u.searchParams.set("rru", "addevent");
    u.searchParams.set("subject", fullTitle);
    u.searchParams.set("startdt", startIsoUtc);
    u.searchParams.set("enddt", endIsoUtc);
    u.searchParams.set("body", description);
    u.searchParams.set("location", fullLocation);
    return u.toString();
  };

  const icsContent = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Kantorei Choral Ensemble//Concert Calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-TIMEZONE:${escapeIcsText(timeZone)}`,
    ...getCentralVTimezoneLines(timeZone),
    "BEGIN:VEVENT",
    `UID:kantorei-concert-${startDate.getTime()}@kantorei.net`,
    `DTSTAMP:${formatUtcCompact(new Date())}`,
    `DTSTART;TZID=${timeZone}:${formatZonedCompactDateTime(startDate, timeZone)}`,
    `DTEND;TZID=${timeZone}:${formatZonedCompactDateTime(endDate, timeZone)}`,
    `SUMMARY:${escapeIcsText(fullTitle)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    `LOCATION:${escapeIcsText(fullLocation)}`,
    "STATUS:CONFIRMED",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  return {
    startDate,
    endDate,
    googleUrl,
    outlookLiveUrl: buildOutlookUrl("https://outlook.live.com/calendar/0/deeplink/compose"),
    office365Url: buildOutlookUrl("https://outlook.office.com/calendar/0/deeplink/compose"),
    icsContent: `${icsContent}\r\n`,
  };
}
