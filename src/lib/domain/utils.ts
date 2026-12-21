import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import type { VoicePart } from "../../types/portal";
import type { EventType } from "../../types/schedule";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function getTodayIso(timeZone = "America/Chicago"): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

/**
 * Validates a `?next=` redirect target to a safe same-origin relative path (`/^\/(?!\/)/`),
 * rejecting absolute URLs, protocol-relative URLs (`//evil.com`), backslashes, and control chars
 * while preserving query strings and hashes.
 */
export function sanitizeNextPath(raw?: string | null, fallback = "/portal"): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed || /[\r\n\t\0\\]/.test(trimmed)) return fallback;
  if (!/^\/(?!\/)/.test(trimmed)) return fallback;

  try {
    const parsed = new URL(trimmed, "https://kantoreimn.org");
    if (
      parsed.origin !== "https://kantoreimn.org" ||
      !parsed.pathname.startsWith("/") ||
      parsed.pathname.startsWith("//")
    ) {
      return fallback;
    }
    if (parsed.pathname === "/api/auth/logout") {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

/**
 * Derives the current choral season string (e.g. "2026–2027") dynamically from `Config.Current_Season`
 * or the current date in Central Time (choral seasons start in August).
 */
export function resolveCurrentSeason(config?: {
  Current_Season?: string;
  Calendar_Timezone?: string;
}): string {
  const configured = config?.Current_Season?.trim();
  if (configured) return configured;

  const today = getTodayIso(config?.Calendar_Timezone || "America/Chicago");
  const [yearStr, monthStr] = today.split("-");
  const year = Number(yearStr) || new Date().getFullYear();
  const month = Number(monthStr) || new Date().getMonth() + 1;
  const startYear = month >= 8 ? year : year - 1;
  return `${startYear}–${startYear + 1}`;
}

export function formatEventDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const date = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0)
  );
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function formatShortMonthDay(isoDate: string): {
  weekday: string;
  month: string;
  day: string;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return { weekday: "", month: "", day: isoDate };
  const date = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0)
  );
  return {
    weekday: new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(date),
    month: new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(date),
    day: String(Number(match[3])),
  };
}

export function voicePartBadgeColor(part: VoicePart | string): string {
  const norm = (part || "").trim().toUpperCase();
  if (norm.startsWith("S")) return "bg-[#f9efe8] text-[#7c3f1d] border-[#e8cbb8]";
  if (norm.startsWith("A")) return "bg-[#f5efe6] text-[#5c4934] border-[#dfd3c0]";
  if (norm.startsWith("T")) return "bg-[#eef1f4] text-[#23354b] border-[#cfd7e0]";
  return "bg-[#ebeeec] text-[#1e332e] border-[#cad3ce]";
}

export function eventTypeBadgeColor(type: EventType): string {
  switch (type) {
    case "Concert":
      return "bg-[#f9efe8] text-[#955029] border-[#e5c2ab]";
    case "Dress":
      return "bg-[#eef1f4] text-[#142438] border-[#cbd4df]";
    case "Retreat":
    case "Sectional":
      return "bg-[#f5efe8] text-stone-700 border-stone-300/80";
    default:
      return "bg-transparent text-stone-500 border-stone-200/90";
  }
}

export function isSpecificVoicePartMatch(
  filename: string,
  voicePart?: VoicePart | string | null,
  sectionGroup?: string | null
): boolean {
  if (!voicePart && !sectionGroup) return false;
  const lower = filename.toLowerCase();
  const partLower = (voicePart || "").toLowerCase(); // e.g., 's', 'b2'
  const sectionLower = (sectionGroup || "").toLowerCase(); // e.g., 'soprano', 'bass'

  // If general SATB (e.g. 's', 'a', 't', 'b'), match both general and split parts (e.g. s, s1, s2)
  const partRegex =
    partLower.length === 1
      ? new RegExp(`(^|[^a-z0-9])${partLower}[12]?([^a-z0-9]|$)`, "i")
      : new RegExp(`(^|[^a-z0-9])${partLower}([^a-z0-9]|$)`, "i");

  const sectionRegex = new RegExp(`(^|[^a-z])${sectionLower}(es|s)?([^a-z]|$)`, "i");

  return (
    (partLower ? partRegex.test(lower) : false) || (sectionLower ? sectionRegex.test(lower) : false)
  );
}

/**
 * Checks whether a choral piece or score file applies to a singer.
 *
 * Choral Philosophy:
 * - Most choral music is full mixed chorus (all parts / SATB / full octavo) and applies to everyone.
 * - This filter EXCLUDES music that clearly does NOT apply:
 *   1. Treble-only repertoire (SSAA, SSA, Treble Chorus) is excluded for Tenors and Basses.
 *   2. Tenor/Bass-only repertoire (TTBB, TTB, Men's Chorus) is excluded for Sopranos and Altos.
 *   3. Specific rehearsal part tracks for a DIFFERENT voice section (e.g. an Alto 1 track for a Bass) are excluded.
 *   4. Everything else (full scores, SATB, all-parts, accompaniment, or un-restricted pieces) IS INCLUDED.
 *   5. Artistic directors and staff without a voice part see all scores and rehearsal tracks.
 */
export function doesFileApplyToSinger(
  filename: string,
  voicePart?: VoicePart | string | null,
  sectionGroup?: string | null,
  pieceContext?: string
): boolean {
  if (!voicePart || !sectionGroup) {
    return true; // Staff/directors without voice parts see all music
  }

  const lowerFile = filename.toLowerCase();
  const lowerContext = (pieceContext || "").toLowerCase();
  const combined = `${lowerContext} ${lowerFile}`;

  const isTrebleSinger = sectionGroup === "Soprano" || sectionGroup === "Alto";
  const isLowerVoiceSinger = sectionGroup === "Tenor" || sectionGroup === "Bass";

  // 1. Exclude Treble-only pieces/files for Tenors & Basses
  const isTrebleOnly =
    /\b(ssaa|ssa|s\.s\.a\.a|treble\s*choir|treble\s*chorus|women'?s?\s*choir|women'?s?\s*chorus|upper\s*voices)\b/i.test(
      combined
    );
  if (isTrebleOnly && isLowerVoiceSinger) {
    return false;
  }

  // 2. Exclude TTBB-only pieces/files for Sopranos & Altos
  const isTenorBassOnly =
    /\b(ttbb|ttb|t\.t\.b\.b|men'?s?\s*choir|men'?s?\s*chorus|male\s*chorus|lower\s*voices|tenor[\s/-]bass)\b/i.test(
      combined
    );
  if (isTenorBassOnly && isTrebleSinger) {
    return false;
  }

  // 3. For individual practice audio tracks or part scores:
  const isUserPartExplicit = isSpecificVoicePartMatch(filename, voicePart, sectionGroup);
  if (!isUserPartExplicit) {
    const otherSections = ["soprano", "alto", "tenor", "bass"].filter(
      (s) => s !== sectionGroup.toLowerCase()
    );
    const otherParts = ["s", "s1", "s2", "a", "a1", "a2", "t", "t1", "t2", "b", "b1", "b2"].filter(
      (p) => {
        if (p === voicePart.toLowerCase()) return false;
        // If user has a general voice part (e.g. 'b'), do not treat 'b1' or 'b2' as other parts to exclude
        if (voicePart.length === 1 && p.startsWith(voicePart.toLowerCase())) return false;
        return true;
      }
    );

    const hasOtherSection = otherSections.some((s) => {
      const reg = new RegExp(`(^|[^a-z])${s}(es|s)?([^a-z]|$)`, "i");
      return reg.test(lowerFile);
    });
    const hasOtherPart = otherParts.some((p) => {
      const reg = new RegExp(`(^|[^a-z0-9])${p}([^a-z0-9]|$)`, "i");
      return reg.test(lowerFile);
    });

    if (hasOtherSection || hasOtherPart) {
      const isAllPartsOrMixed =
        lowerFile.includes("satb") ||
        lowerFile.includes("all parts") ||
        lowerFile.includes("full score") ||
        lowerFile.includes("accompaniment") ||
        lowerFile.includes("all choir");

      if (!isAllPartsOrMixed) {
        return false;
      }
    }
  }

  return true;
}

/**
 * Normalizes an image URL (for concerts, leadership portraits, etc.),
 * filtering out empty values, demo strings, and Ticket Tailor default/stock placeholders.
 * Automatically transforms Google Drive share links to direct, edge-cacheable thumbnail URLs.
 */
export function sanitizeHeroImageUrl(url?: string | null): string | undefined {
  if (!url || typeof url !== "string") return undefined;
  const trimmed = url.trim();
  if (
    !trimmed ||
    trimmed === "DEMO" ||
    trimmed.toLowerCase() === "undefined" ||
    trimmed.toLowerCase() === "null"
  ) {
    return undefined;
  }
  // Filter out Ticket Tailor's default global stock images
  if (trimmed.includes("/userfiles/global/")) return undefined;
  if (/abstract-\d+\.(jpg|jpeg|png|webp)/i.test(trimmed)) return undefined;
  if (/placeholder/i.test(trimmed)) return undefined;

  // Convert Google Drive view/share link into high-res CDN thumbnail URL
  if (trimmed.includes("drive.google.com")) {
    const driveMatch =
      trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) || trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (driveMatch && driveMatch[1]) {
      return `https://drive.google.com/thumbnail?id=${driveMatch[1]}&sz=w1200`;
    }
  }

  return trimmed;
}
