import type { SheetWarning } from "../../../types/portal";
import type {
  BoardMember,
  ConcertEvent,
  GivingTier,
  LeadershipMember,
  MediaItem,
} from "../../../types/public";
import { cachedFetchJson } from "../../cache";
import { processConcertDates, resolveConcertStatus } from "../../domain/dates-concerts";
import {
  BoardMemberRowSchema,
  ConcertRowSchema,
  GivingTierRowSchema,
  LeadershipRowSchema,
  MediaRowSchema,
} from "../../domain/schemas-public";
import { mergeAndSortConcerts, sortConcertsByDate } from "../../domain/tickettailor-merge";
import { getTodayIso } from "../../domain/utils";
import { isPublicDemoMode, isSandboxSheetMode } from "../../env";
import { fetchYouTubeChannelMedia } from "../media";
import { fetchTicketTailorEvents } from "../tickettailor/tickettailor-api";
import { isBlankRow, padRow, readSheetValues } from "./client";
import { demoStore } from "./demo-store";

export async function getConcertsWithWarnings(
  locals?: App.Locals
): Promise<{ concerts: ConcertEvent[]; warnings: SheetWarning[] }> {
  if (isSandboxSheetMode(locals)) {
    const today = getTodayIso("America/Chicago");
    const enriched = demoStore.concerts.map((c) => {
      const { datesDisplay, performances } = processConcertDates(
        c.datesDisplay,
        c.venueName,
        c.venueAddress
      );
      const perfs = performances.length > 0 ? performances : c.performances;
      const status = resolveConcertStatus(
        c.status,
        { datesDisplay: datesDisplay || c.datesDisplay, performances: perfs },
        today
      );
      return {
        ...c,
        datesDisplay: datesDisplay || c.datesDisplay,
        performances: perfs,
        status,
      };
    });
    return { concerts: sortConcertsByDate(enriched), warnings: [] };
  }

  try {
    return await cachedFetchJson(
      "concerts",
      60,
      async () => {
        const rows = await readSheetValues("Concerts!A2:K", locals);
        const concerts: ConcertEvent[] = [];
        const warnings: SheetWarning[] = [];

        rows.forEach((rawRow, idx) => {
          if (isBlankRow(rawRow)) return;
          const parsed = ConcertRowSchema.safeParse(padRow(rawRow, 11));
          if (parsed.success) {
            concerts.push(parsed.data);
          } else {
            warnings.push({
              tab: "Concerts",
              rowNumber: idx + 2,
              message: parsed.error.issues.map((i) => i.message).join("; "),
            });
          }
        });

        return { concerts: sortConcertsByDate(concerts), warnings };
      },
      locals
    );
  } catch (err) {
    console.warn(
      "[Concerts Resilience] Google Sheets Concerts tab unavailable on cold miss:",
      err instanceof Error ? err.message : err
    );
    return { concerts: [], warnings: [] };
  }
}

export async function getConcerts(locals?: App.Locals): Promise<ConcertEvent[]> {
  let ttConcerts: ConcertEvent[] = [];
  if (!isPublicDemoMode(locals)) {
    try {
      ttConcerts = await fetchTicketTailorEvents(locals);
    } catch (err) {
      console.warn("[Concerts] Error checking Ticket Tailor API, falling back to sheet:", err);
    }
  }

  const { concerts: sheetConcerts } = await getConcertsWithWarnings(locals);
  return mergeAndSortConcerts(ttConcerts, sheetConcerts);
}

export async function getMediaWithWarnings(
  locals?: App.Locals
): Promise<{ media: MediaItem[]; warnings: SheetWarning[] }> {
  if (isSandboxSheetMode(locals)) {
    return { media: [...demoStore.media], warnings: [] };
  }

  try {
    return await cachedFetchJson(
      "media",
      120,
      async () => {
        const rows = await readSheetValues("Media!A2:F", locals);
        const media: MediaItem[] = [];
        const warnings: SheetWarning[] = [];

        rows.forEach((rawRow, idx) => {
          if (isBlankRow(rawRow)) return;
          const parsed = MediaRowSchema.safeParse(padRow(rawRow, 6));
          if (parsed.success) {
            media.push(parsed.data);
          } else {
            warnings.push({
              tab: "Media",
              rowNumber: idx + 2,
              message: parsed.error.issues.map((i) => i.message).join("; "),
            });
          }
        });

        return {
          media: media.length > 0 ? media : import.meta.env.DEV ? [...demoStore.media] : [],
          warnings,
        };
      },
      locals
    );
  } catch (err) {
    console.warn(
      "[Media Resilience] Google Sheets Media tab unavailable:",
      err instanceof Error ? err.message : err
    );
    return { media: import.meta.env.DEV ? [...demoStore.media] : [], warnings: [] };
  }
}

export async function getMedia(locals?: App.Locals): Promise<MediaItem[]> {
  if (!isPublicDemoMode(locals)) {
    try {
      const ytMedia = await fetchYouTubeChannelMedia(locals);
      if (ytMedia.length > 0) {
        return ytMedia;
      }
    } catch (err) {
      console.warn("[Media] Error fetching live YouTube media, falling back to sheet:", err);
    }
  }

  const { media } = await getMediaWithWarnings(locals);
  return media;
}

export async function getBoardMembersWithWarnings(
  locals?: App.Locals
): Promise<{ board: BoardMember[]; warnings: SheetWarning[] }> {
  if (isSandboxSheetMode(locals)) {
    return { board: [...demoStore.board], warnings: [] };
  }

  try {
    return await cachedFetchJson(
      "board",
      60,
      async () => {
        const rows = await readSheetValues("Board!A2:E", locals);
        const board: BoardMember[] = [];
        const warnings: SheetWarning[] = [];

        rows.forEach((rawRow, idx) => {
          if (isBlankRow(rawRow)) return;
          const parsed = BoardMemberRowSchema.safeParse(padRow(rawRow, 5));
          if (parsed.success) {
            if (parsed.data.active) {
              board.push(parsed.data);
            }
          } else {
            warnings.push({
              tab: "Board",
              rowNumber: idx + 2,
              message: parsed.error.issues.map((i) => i.message).join("; "),
            });
          }
        });

        board.sort((a, b) => a.order - b.order);
        return {
          board: board.length > 0 ? board : import.meta.env.DEV ? [...demoStore.board] : [],
          warnings,
        };
      },
      locals
    );
  } catch (err) {
    console.warn(
      "[Board Resilience] Google Sheets Board tab unavailable:",
      err instanceof Error ? err.message : err
    );
    return { board: import.meta.env.DEV ? [...demoStore.board] : [], warnings: [] };
  }
}

export async function getBoardMembers(locals?: App.Locals): Promise<BoardMember[]> {
  const { board } = await getBoardMembersWithWarnings(locals);
  return board;
}

export async function getLeadershipWithWarnings(
  locals?: App.Locals
): Promise<{ leadership: LeadershipMember[]; warnings: SheetWarning[] }> {
  if (isSandboxSheetMode(locals)) {
    return { leadership: [...demoStore.leadership], warnings: [] };
  }

  try {
    return await cachedFetchJson(
      "leadership",
      60,
      async () => {
        const rows = await readSheetValues("Leadership!A2:G", locals);
        const leadership: LeadershipMember[] = [];
        const warnings: SheetWarning[] = [];

        rows.forEach((rawRow, idx) => {
          if (isBlankRow(rawRow)) return;
          const parsed = LeadershipRowSchema.safeParse(padRow(rawRow, 7));
          if (parsed.success) {
            if (parsed.data.active) {
              leadership.push(parsed.data);
            }
          } else {
            warnings.push({
              tab: "Leadership",
              rowNumber: idx + 2,
              message: parsed.error.issues.map((i) => i.message).join("; "),
            });
          }
        });

        leadership.sort((a, b) => a.order - b.order);
        return {
          leadership:
            leadership.length > 0
              ? leadership
              : import.meta.env.DEV
                ? [...demoStore.leadership]
                : [],
          warnings,
        };
      },
      locals
    );
  } catch (err) {
    console.warn(
      "[Leadership Resilience] Google Sheets Leadership tab unavailable:",
      err instanceof Error ? err.message : err
    );
    return { leadership: import.meta.env.DEV ? [...demoStore.leadership] : [], warnings: [] };
  }
}

export async function getLeadership(locals?: App.Locals): Promise<LeadershipMember[]> {
  const { leadership } = await getLeadershipWithWarnings(locals);
  return leadership;
}

export async function getGivingTiersWithWarnings(
  locals?: App.Locals
): Promise<{ givingTiers: GivingTier[]; warnings: SheetWarning[] }> {
  if (isSandboxSheetMode(locals)) {
    return { givingTiers: [...demoStore.givingTiers], warnings: [] };
  }

  try {
    return await cachedFetchJson(
      "giving_tiers",
      60,
      async () => {
        const rows = await readSheetValues("Giving_Tiers!A2:E", locals);
        const givingTiers: GivingTier[] = [];
        const warnings: SheetWarning[] = [];

        rows.forEach((rawRow, idx) => {
          if (isBlankRow(rawRow)) return;
          const parsed = GivingTierRowSchema.safeParse(padRow(rawRow, 5));
          if (parsed.success) {
            if (parsed.data.active) {
              givingTiers.push(parsed.data);
            }
          } else {
            warnings.push({
              tab: "Giving_Tiers",
              rowNumber: idx + 2,
              message: parsed.error.issues.map((i) => i.message).join("; "),
            });
          }
        });

        givingTiers.sort((a, b) => a.order - b.order);
        return {
          givingTiers:
            givingTiers.length > 0
              ? givingTiers
              : import.meta.env.DEV
                ? [...demoStore.givingTiers]
                : [],
          warnings,
        };
      },
      locals
    );
  } catch (err) {
    console.warn(
      "[Giving Tiers Resilience] Google Sheets Giving_Tiers tab unavailable:",
      err instanceof Error ? err.message : err
    );
    return { givingTiers: import.meta.env.DEV ? [...demoStore.givingTiers] : [], warnings: [] };
  }
}

export async function getGivingTiers(locals?: App.Locals): Promise<GivingTier[]> {
  const { givingTiers } = await getGivingTiersWithWarnings(locals);
  return givingTiers;
}
