import type { BulletinMessage, Singer } from "../../types/portal";
import type { LeadershipMember } from "../../types/public";

const DEFAULT_BULLETIN_SENDER_ROLE = "Kantorei Mailing List";

/**
 * Strips `Inactive` former members from the Roster & Directory payload for non-admin singers
 * so their emails and phone numbers are never serialized into client island props.
 */
export function filterDirectoryRoster(roster: readonly Singer[], isAdmin: boolean): Singer[] {
  if (isAdmin) {
    return [...roster];
  }
  return roster.filter((member) => member.status !== "Inactive");
}

/**
 * Formats a concise, non-PII role badge label for a roster singer on bulletin dispatches.
 */
export function formatRosterSenderRole(
  singer: Pick<Singer, "role" | "sectionGroup" | "voicePart">
): string {
  if (singer.role === "Admin") {
    return "Managing Director / Board";
  }
  if (singer.role === "Section_Leader") {
    return singer.sectionGroup ? `${singer.sectionGroup} Section Leader` : "Section Leader";
  }
  const parts = [singer.sectionGroup?.trim(), singer.voicePart?.trim()].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : "Ensemble Member";
}

/**
 * Resolves a bulletin message sender's display role server-side using CMS Leadership records
 * first and Roster records second, avoiding hardcoded names or shipping roster PII to clients.
 */
export function resolveBulletinSenderRole(
  msg: Pick<BulletinMessage, "fromEmail" | "fromName">,
  roster: readonly Singer[],
  leadership: readonly LeadershipMember[] = []
): string {
  const fromEmail = msg.fromEmail.trim().toLowerCase();
  const fromName = msg.fromName.trim().toLowerCase();

  const activeLeadership = leadership.filter((member) => member.active !== false);
  const leaderMatch =
    activeLeadership.find(
      (member) => member.email && fromEmail && member.email.trim().toLowerCase() === fromEmail
    ) ??
    activeLeadership.find((member) => fromName && member.name.trim().toLowerCase() === fromName);

  if (leaderMatch?.title.trim()) {
    return leaderMatch.title.trim();
  }

  const rosterMatch =
    roster.find((member) => fromEmail && member.email.trim().toLowerCase() === fromEmail) ??
    roster.find((member) => fromName && member.name.trim().toLowerCase() === fromName);

  if (rosterMatch) {
    return formatRosterSenderRole(rosterMatch);
  }

  return DEFAULT_BULLETIN_SENDER_ROLE;
}

/**
 * Computes a minimal message-ID-keyed role lookup map so BulletinBoard never receives the full roster.
 */
export function buildBulletinSenderRoles(
  messages: readonly BulletinMessage[],
  roster: readonly Singer[],
  leadership: readonly LeadershipMember[] = []
): Record<string, string> {
  const roles: Record<string, string> = {};
  for (const msg of messages) {
    roles[msg.id] = resolveBulletinSenderRole(msg, roster, leadership);
  }
  return roles;
}

/**
 * Formats a dev preview persona switcher button label without stray separators when voicePart is empty.
 */
export function formatDevPersonaLabel(singer: Pick<Singer, "name" | "voicePart" | "role">): string {
  const roleLabel = singer.role.replace("_", " ");
  const details = [singer.voicePart?.trim(), roleLabel].filter(Boolean).join(" · ");
  return `${singer.name} (${details})`;
}
