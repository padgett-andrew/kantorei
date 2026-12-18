import type { VoicePart } from "./portal";

export const EVENT_TYPES = ["Rehearsal", "Sectional", "Retreat", "Dress", "Concert"] as const;
const ABSENCE_STATUSES = ["Absent", "Late", "Cleared"] as const;

export type EventType = (typeof EVENT_TYPES)[number];
export type AbsenceStatus = (typeof ABSENCE_STATUSES)[number];

export interface ScheduleEvent {
  eventId: string; // Primary key
  date: string; // YYYY-MM-DD
  time: string;
  type: EventType;
  title: string;
  location: string;
  snack1Name: string;
  snack2Name: string;
  snack3Name: string;
  snack4Name: string;
  notes: string;
  description?: string;
}

export interface ParsedSnackSlot {
  name: string;
  item: string;
}

export interface AbsenceRecord {
  timestamp: string;
  eventId: string;
  date: string;
  singerName: string;
  singerEmail: string;
  voicePart: VoicePart | "";
  reason: string;
  submittedBy: string;
  status: AbsenceStatus;
}

const OPEN_SLOT_PLACEHOLDERS = new Set([
  "open",
  "tbd",
  "vacant",
  "unclaimed",
  "available",
  "none",
  "-",
  "--",
]);

export function parseSnackEntry(raw?: string | null): ParsedSnackSlot {
  const trimmed = (raw || "").trim();
  if (!trimmed) return { name: "", item: "" };

  // Explicit bracket/parenthesis-only custom duty: "(Room Setup)" or "[Room Setup]"
  if (
    (trimmed.startsWith("(") && trimmed.endsWith(")")) ||
    (trimmed.startsWith("[") && trimmed.endsWith("]"))
  ) {
    return { name: "", item: trimmed.slice(1, -1).trim() };
  }

  // Explicit prefix: "Role: Stage Setup" or "Duty: Door Greeter"
  const prefixMatch = /^(?:role|duty|task|slot)\s*[:—–-]\s*(.+)$/i.exec(trimmed);
  if (prefixMatch?.[1]) {
    return { name: "", item: prefixMatch[1].trim() };
  }

  // Pattern 1: "Andrew Padgett (Cheese & crackers)" or "Open (Room Setup)"
  const parenMatch = /^([^(]+?)\s*\(([^)]+)\)$/.exec(trimmed);
  if (parenMatch?.[1] && parenMatch[2]) {
    const singer = parenMatch[1].trim();
    const item = parenMatch[2].trim();
    if (OPEN_SLOT_PLACEHOLDERS.has(singer.toLowerCase())) {
      return { name: "", item };
    }
    return { name: singer, item };
  }

  // Pattern 2: "Andrew Padgett — Cheese & crackers" or "Open - Room Setup"
  const dashMatch = /^([^-—:]+?)\s*[-—:]\s*(.+)$/.exec(trimmed);
  if (dashMatch?.[1] && dashMatch[2]) {
    const singer = dashMatch[1].trim();
    const item = dashMatch[2].trim();
    if (OPEN_SLOT_PLACEHOLDERS.has(singer.toLowerCase())) {
      return { name: "", item };
    }
    return { name: singer, item };
  }

  if (OPEN_SLOT_PLACEHOLDERS.has(trimmed.toLowerCase())) {
    return { name: "", item: "" };
  }

  return { name: trimmed, item: "" };
}

export function formatSnackEntry(name: string, item?: string): string {
  const trimmedName = (name || "").trim();
  const trimmedItem = (item || "").trim();
  if (!trimmedName) return trimmedItem ? `(${trimmedItem})` : "";
  if (!trimmedItem) return trimmedName;
  return `${trimmedName} (${trimmedItem})`;
}
