import type { ScheduleEvent } from "../../types/schedule";
import { getAuthSecret } from "../env";
import { escapeIcsText, formatUtcCompact, getCentralVTimezoneLines } from "./concert-calendar";

async function computeHmacHex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 32);
}

function base64UrlEncodeUtf8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecodeUtf8(encoded: string): string | null {
  try {
    if (!/^[A-Za-z0-9_-]{3,512}$/.test(encoded)) return null;
    const padded = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const padLen = (4 - (padded.length % 4)) % 4;
    const binary = atob(`${padded}${"=".repeat(padLen)}`);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Generates a per-singer revocable HMAC calendar feed token (`<email_b64>.<hmac>`).
 * Because the token encodes the singer's email and is verified against the cached active
 * Roster on each `/api/calendar.ics` request, deactivated or removed singers lose feed
 * access automatically within the 60s roster cache TTL.
 */
export async function getCalendarFeedToken(
  singerEmail: string,
  locals?: App.Locals
): Promise<string> {
  const normalizedEmail = singerEmail.trim().toLowerCase();
  const secret = getAuthSecret(locals);
  const emailB64 = base64UrlEncodeUtf8(normalizedEmail);
  const sig = await computeHmacHex(secret, `ics:${normalizedEmail}`);
  return `${emailB64}.${sig}`;
}

export async function verifyCalendarFeedToken(
  providedToken: string | null,
  locals?: App.Locals
): Promise<{ valid: boolean; email: string | null }> {
  if (!providedToken) return { valid: false, email: null };
  const trimmed = providedToken.trim();
  const dotIdx = trimmed.indexOf(".");
  if (dotIdx <= 0 || dotIdx === trimmed.length - 1 || trimmed.indexOf(".", dotIdx + 1) !== -1) {
    return { valid: false, email: null };
  }

  const emailB64 = trimmed.slice(0, dotIdx);
  const providedSig = trimmed.slice(dotIdx + 1);
  const decodedEmail = base64UrlDecodeUtf8(emailB64)?.trim().toLowerCase() ?? "";
  if (!decodedEmail || !decodedEmail.includes("@") || decodedEmail.length > 254) {
    return { valid: false, email: null };
  }

  const secret = getAuthSecret(locals);
  const expectedSig = await computeHmacHex(secret, `ics:${decodedEmail}`);
  if (!constantTimeEqual(providedSig, expectedSig)) {
    return { valid: false, email: null };
  }

  return { valid: true, email: decodedEmail };
}

interface ParsedClockTime {
  hours: number;
  minutes: number;
  meridiem: "AM" | "PM";
  explicitMeridiem: boolean;
}

function to24Hour(hour12: number, meridiem: "AM" | "PM"): number {
  let hours = hour12;
  if (meridiem === "PM" && hours < 12) hours += 12;
  if (meridiem === "AM" && hours === 12) hours = 0;
  return hours;
}

function parseClockTime(part: string, fallbackMeridiem?: "AM" | "PM"): ParsedClockTime | null {
  const match = /(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?/i.exec(part.trim());
  if (!match?.[1]) return null;
  const rawHour = Number(match[1]);
  const minutes = Number(match[2] ?? "0");
  const explicit = match[3] ? (match[3].toUpperCase() as "AM" | "PM") : undefined;
  const meridiem = explicit ?? fallbackMeridiem;
  if (!meridiem) return null;
  if (rawHour < 1 || rawHour > 12 || minutes < 0 || minutes > 59) return null;

  return {
    hours: to24Hour(rawHour, meridiem),
    minutes,
    meridiem,
    explicitMeridiem: Boolean(explicit),
  };
}

function parseTimeRange(rawTime: string): {
  startClock: ParsedClockTime | null;
  endClock: ParsedClockTime | null;
} {
  const rangeParts = rawTime.split(/\s*[-–—]\s*/);
  const endClock = rangeParts[1] ? parseClockTime(rangeParts[1]) : null;
  let startClock = rangeParts[0] ? parseClockTime(rangeParts[0], endClock?.meridiem) : null;

  // Inherit end meridiem cleanly for ranges like "7:00 - 9:30 PM", and flip for morning-to-afternoon like "11:00 - 1:30 PM"
  if (startClock && endClock && !startClock.explicitMeridiem) {
    const startTotal = startClock.hours * 60 + startClock.minutes;
    const endTotal = endClock.hours * 60 + endClock.minutes;
    if (startTotal >= endTotal) {
      const opposite: "AM" | "PM" = endClock.meridiem === "PM" ? "AM" : "PM";
      const flipped = rangeParts[0] ? parseClockTime(rangeParts[0], opposite) : null;
      if (flipped && flipped.hours * 60 + flipped.minutes < endTotal) {
        startClock = flipped;
      }
    }
  }

  return { startClock, endClock };
}

function formatIcsLocalDateTime(isoDate: string, hours: number, minutes: number): string {
  const compactDate = isoDate.replace(/-/g, "");
  const hh = String(hours).padStart(2, "0");
  const mm = String(minutes).padStart(2, "0");
  return `${compactDate}T${hh}${mm}00`;
}

function addDaysIso(isoDate: string, days: number): string {
  const [y = 2026, m = 1, d = 1] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function addDaysCompact(isoDate: string, days: number): string {
  return addDaysIso(isoDate, days).replace(/-/g, "");
}

function buildEventTimeLines(ev: ScheduleEvent, timeZone: string): string[] {
  const { startClock, endClock } = parseTimeRange(ev.time);

  if (!startClock) {
    return [
      `DTSTART;VALUE=DATE:${ev.date.replace(/-/g, "")}`,
      `DTEND;VALUE=DATE:${addDaysCompact(ev.date, 1)}`,
    ];
  }

  const startMinutes = startClock.hours * 60 + startClock.minutes;
  let endDateIso = ev.date;
  let endHours: number;
  let endMinutesOfHour: number;

  if (endClock) {
    const parsedEndTotal = endClock.hours * 60 + endClock.minutes;
    if (parsedEndTotal <= startMinutes) {
      endDateIso = addDaysIso(ev.date, 1);
    }
    endHours = endClock.hours;
    endMinutesOfHour = endClock.minutes;
  } else {
    const defaultEndTotal = startMinutes + 120;
    if (defaultEndTotal >= 24 * 60) {
      endDateIso = addDaysIso(ev.date, 1);
    }
    endHours = Math.floor((defaultEndTotal % (24 * 60)) / 60);
    endMinutesOfHour = defaultEndTotal % 60;
  }

  return [
    `DTSTART;TZID=${timeZone}:${formatIcsLocalDateTime(
      ev.date,
      startClock.hours,
      startClock.minutes
    )}`,
    `DTEND;TZID=${timeZone}:${formatIcsLocalDateTime(endDateIso, endHours, endMinutesOfHour)}`,
  ];
}

export function buildIcsCalendar(params: {
  events: ScheduleEvent[];
  choirName: string;
  timeZone: string;
}): string {
  const { events, choirName, timeZone } = params;
  const dtStamp = formatUtcCompact(new Date());

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${escapeIcsText(choirName)}//Singer Portal Schedule//EN`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(choirName)} Rehearsals & Concerts`,
    `X-WR-TIMEZONE:${escapeIcsText(timeZone)}`,
    ...getCentralVTimezoneLines(timeZone),
  ];

  for (const ev of events) {
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${ev.eventId}@kantorei-portal`);
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(...buildEventTimeLines(ev, timeZone));
    lines.push(`SUMMARY:${escapeIcsText(`[${choirName}] ${ev.title} (${ev.type})`)}`);
    lines.push(`LOCATION:${escapeIcsText(ev.location)}`);

    const eventDescription = ev.description || ev.notes || "";
    const duties = [ev.snack1Name, ev.snack2Name, ev.snack3Name, ev.snack4Name].filter(Boolean);
    const details = [
      `Time: ${ev.time}`,
      eventDescription ? `Details & Focus:\n${eventDescription}` : "",
      duties.length > 0 ? `Sign-ups / Duties: ${duties.join(", ")}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    lines.push(`DESCRIPTION:${escapeIcsText(details)}`);
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}
