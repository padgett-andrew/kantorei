export const VOICE_PARTS = [
  "S",
  "S1",
  "S2",
  "A",
  "A1",
  "A2",
  "T",
  "T1",
  "T2",
  "B",
  "B1",
  "B2",
] as const;

export const SECTION_GROUPS = ["Soprano", "Alto", "Tenor", "Bass"] as const;
export const MEMBER_ROLES = ["Singer", "Section_Leader", "Admin"] as const;
export const SINGER_STATUSES = ["Active", "On_Leave", "Inactive"] as const;

export const BULLETIN_CATEGORIES = [
  "Rehearsal_Notes",
  "Announcement",
  "Part_Assignments",
  "Logistics",
  "Discussion",
] as const;

export const BULLETIN_MESSAGE_STATUSES = ["Published", "Pinned", "Archived"] as const;

export type VoicePart = (typeof VOICE_PARTS)[number];
export type SectionGroup = (typeof SECTION_GROUPS)[number];
export type MemberRole = (typeof MEMBER_ROLES)[number];
export type SingerStatus = (typeof SINGER_STATUSES)[number];
export type BulletinCategory = (typeof BULLETIN_CATEGORIES)[number];
export type BulletinMessageStatus = (typeof BULLETIN_MESSAGE_STATUSES)[number];

export interface Singer {
  email: string; // Primary key (normalized lowercase)
  name: string;
  voicePart?: VoicePart | "";
  sectionGroup?: SectionGroup | "";
  role: MemberRole;
  phone: string;
  /** True only when actively singing in the current concert cycle (included in roll call & alerts) */
  active: boolean;
  /** 'Active' = singing this season; 'On_Leave' = skipping season (asleep: no roll call or season alerts); 'Inactive' = former member */
  status: SingerStatus;
  /** Optional Google profile picture or avatar URL */
  picture?: string;
  photoUrl?: string;
}

export interface SheetWarning {
  tab:
    | "Config"
    | "Roster"
    | "Schedule"
    | "Absences"
    | "Concerts"
    | "Media"
    | "Seating_Charts"
    | "Board"
    | "Leadership"
    | "Giving_Tiers"
    | "Messages";
  rowNumber: number;
  message: string;
}

export interface BulletinMessage {
  id: string;
  timestamp: string;
  fromName: string;
  fromEmail: string;
  subject: string;
  bodyText: string;
  category: BulletinCategory;
  pinned: boolean;
  status: BulletinMessageStatus;
  threadId?: string;
}

export interface DriveMusicFile {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes?: number;
  isPdf: boolean;
  isAudio: boolean;
  isDoc?: boolean;
  canExportPdf?: boolean;
  matchesUserSection?: boolean;
}

export interface RepertoirePiece {
  folderId: string;
  title: string;
  concertId?: string;
  concertTitle?: string;
  files: DriveMusicFile[];
}

export function canAccessPortal(singer?: Pick<Singer, "status" | "active"> | null): boolean {
  if (!singer) return false;
  return singer.status === "Active" || singer.status === "On_Leave" || singer.active;
}

export function inferSectionGroup(voicePart?: VoicePart | string | null): SectionGroup | "" {
  const norm = String(voicePart || "")
    .trim()
    .toUpperCase();
  if (!norm) return "";
  if (norm.startsWith("S")) return "Soprano";
  if (norm.startsWith("A")) return "Alto";
  if (norm.startsWith("T")) return "Tenor";
  if (norm.startsWith("B")) return "Bass";
  return "";
}

export function formatVoicePartLabel(vp: VoicePart | string): string {
  switch (vp) {
    case "S":
      return "S — Soprano (General)";
    case "S1":
      return "S1 — Soprano 1";
    case "S2":
      return "S2 — Soprano 2";
    case "A":
      return "A — Alto (General)";
    case "A1":
      return "A1 — Alto 1";
    case "A2":
      return "A2 — Alto 2";
    case "T":
      return "T — Tenor (General)";
    case "T1":
      return "T1 — Tenor 1";
    case "T2":
      return "T2 — Tenor 2";
    case "B":
      return "B — Bass (General)";
    case "B1":
      return "B1 — Bass 1";
    case "B2":
      return "B2 — Bass 2";
    default:
      return String(vp || "");
  }
}

export function normalizeVoicePart(raw: unknown): VoicePart | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[\s_-]+/g, "");
  if (!cleaned) return null;

  if ((VOICE_PARTS as readonly string[]).includes(cleaned)) {
    return cleaned as VoicePart;
  }

  // Common full name and variation handling
  if (/^SOPRANO1?$/i.test(cleaned)) return cleaned.endsWith("1") ? "S1" : "S";
  if (/^SOPRANO2$/i.test(cleaned)) return "S2";
  if (/^ALTO1?$/i.test(cleaned)) return cleaned.endsWith("1") ? "A1" : "A";
  if (/^ALTO2$/i.test(cleaned)) return "A2";
  if (/^TENOR1?$/i.test(cleaned)) return cleaned.endsWith("1") ? "T1" : "T";
  if (/^TENOR2$/i.test(cleaned)) return "T2";
  if (/^BASS1?$/i.test(cleaned)) return cleaned.endsWith("1") ? "B1" : "B";
  if (/^BASS2$/i.test(cleaned)) return "B2";
  if (/^BARITONE$/i.test(cleaned)) return "B1";
  if (/^MEZZO(SOPRANO)?$/i.test(cleaned)) return "A1";

  return null;
}
