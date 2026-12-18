import type { BulletinCategory, RepertoirePiece, Singer } from "../../../types/portal";

interface ParsedLine {
  raw: string;
  trimmed: string;
  isNumberedHeading: boolean;
  numberLabel?: string;
  headingText?: string;
  isDivider: boolean;
  isIndented: boolean;
  matchedPieceTitle?: string;
  mentionsCurrentSinger: boolean;
}

export interface ParsedDispatch {
  lines: ParsedLine[];
  mentionsCurrentSinger: boolean;
  matchedRepertoireTitles: string[];
}

function getSingerMatchTokens(singer: Singer): string[] {
  const parts = singer.name.trim().split(/\s+/);
  const first = parts[0] || "";
  const last = parts[parts.length - 1] || "";
  const tokens = new Set<string>();
  if (first.length >= 3) tokens.add(first.toLowerCase());
  if (first && last) {
    tokens.add(`${first} ${last[0]}`.toLowerCase());
    tokens.add(`${first} ${last.slice(0, 2)}`.toLowerCase());
    tokens.add(singer.name.toLowerCase());
  }
  return Array.from(tokens);
}

function textMentionsSinger(text: string, singer: Singer): boolean {
  const tokens = getSingerMatchTokens(singer);
  const lower = text.toLowerCase();
  for (const token of tokens) {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(^|[^a-z])${escaped}([^a-z]|$)`, "i");
    if (regex.test(lower)) return true;
  }
  return false;
}

function matchPieceFromLine(line: string, repertoire: RepertoirePiece[]): string | undefined {
  const lower = line.toLowerCase();
  for (const piece of repertoire) {
    if (piece.folderId.startsWith("notes-")) continue;
    const baseTitle = (piece.title.split("—")[0] ?? "").trim().toLowerCase();
    if (baseTitle.length >= 5 && lower.includes(baseTitle)) {
      return piece.title;
    }
    const cleanWords = baseTitle.replace(/^(a|the|o)\s+/i, "").trim();
    if (cleanWords.length >= 6 && lower.includes(cleanWords)) {
      return piece.title;
    }
  }
  return undefined;
}

export function formatDispatchBody(
  bodyText: string,
  currentSinger: Singer,
  repertoire: RepertoirePiece[]
): ParsedDispatch {
  const rawLines = bodyText.replace(/\r\n/g, "\n").split("\n");
  const matchedTitlesSet = new Set<string>();
  const mentionsCurrentSinger = textMentionsSinger(bodyText, currentSinger);
  const numberedHeaderRegex = /^\s*(\d+[).]?)\s+(.+)$/;

  const lines: ParsedLine[] = rawLines.map((raw) => {
    const trimmed = raw.trim();
    const matchedPieceTitle = trimmed ? matchPieceFromLine(trimmed, repertoire) : undefined;
    if (matchedPieceTitle) {
      matchedTitlesSet.add(matchedPieceTitle);
    }

    const numberedMatch = numberedHeaderRegex.exec(raw);
    const isDivider = /^--\s*.+\s*--$/.test(trimmed);
    const isIndented = /^\s{4,}/.test(raw) && !numberedMatch;

    return {
      raw,
      trimmed,
      isNumberedHeading: Boolean(numberedMatch),
      numberLabel: numberedMatch?.[1],
      headingText: numberedMatch?.[2]?.trim(),
      isDivider,
      isIndented,
      matchedPieceTitle,
      mentionsCurrentSinger: trimmed ? textMentionsSinger(trimmed, currentSinger) : false,
    };
  });

  return {
    lines,
    mentionsCurrentSinger,
    matchedRepertoireTitles: Array.from(matchedTitlesSet),
  };
}

export function formatCategoryLabel(cat: BulletinCategory): string {
  switch (cat) {
    case "Rehearsal_Notes":
      return "Rehearsal Notes";
    case "Part_Assignments":
      return "Voicing & Small Groups";
    case "Logistics":
      return "Venue & Logistics";
    case "Discussion":
      return "Ensemble Thread";
    default:
      return "Announcement";
  }
}

export function formatReadableTimestamp(iso: string): { dateStr: string; timeStr: string } {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return { dateStr: iso, timeStr: "" };
    const dateStr = d.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "America/Chicago",
    });
    const timeStr = d.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZone: "America/Chicago",
    });
    return { dateStr, timeStr };
  } catch {
    return { dateStr: iso, timeStr: "" };
  }
}
