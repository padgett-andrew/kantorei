import type { BulletinMessage, SheetWarning, Singer } from "../../../types/portal";
import { type AbsenceRecord, formatSnackEntry, type ScheduleEvent } from "../../../types/schedule";
import type { SeatingChart } from "../../../types/seating";
import { cachedFetchJson } from "../../cache";
import {
  AbsenceRowSchema,
  BulletinMessageRowSchema,
  ScheduleRowSchema,
  SeatingChartRowSchema,
  SingerRowSchema,
} from "../../domain/schemas-portal";
import { getCalendarId, hasGoogleServiceAccount, isSandboxSheetMode } from "../../env";
import { fetchGoogleCalendarEvents } from "./calendar";
import { isBlankRow, padRow, readSheetValues } from "./client";
import { demoStore, type SnackClaim } from "./demo-store";

export async function getRosterWithWarnings(
  locals?: App.Locals
): Promise<{ roster: Singer[]; warnings: SheetWarning[] }> {
  if (isSandboxSheetMode(locals)) {
    return { roster: [...demoStore.roster], warnings: [] };
  }

  return cachedFetchJson(
    "roster",
    60,
    async () => {
      const rows = await readSheetValues("Roster!A2:G", locals);
      const roster: Singer[] = [];
      const warnings: SheetWarning[] = [];

      rows.forEach((rawRow, idx) => {
        if (isBlankRow(rawRow)) return;
        const parsed = SingerRowSchema.safeParse(padRow(rawRow, 7));
        if (parsed.success) {
          roster.push(parsed.data);
        } else {
          warnings.push({
            tab: "Roster",
            rowNumber: idx + 2,
            message: parsed.error.issues.map((i) => i.message).join("; "),
          });
        }
      });

      return { roster, warnings };
    },
    locals
  );
}

export async function getRoster(locals?: App.Locals): Promise<Singer[]> {
  const { roster } = await getRosterWithWarnings(locals);
  return roster;
}

async function getSnackClaims(locals?: App.Locals): Promise<SnackClaim[]> {
  if (isSandboxSheetMode(locals)) {
    return [...(demoStore.snacks || [])];
  }

  try {
    const rows = await readSheetValues("Snacks!A2:E", locals);
    if (rows && rows.length > 0) {
      return rows
        .filter((r) => r[0] && r[1] && (r[2] || r[3]))
        .map((r) => ({
          eventId: (r[0] ?? "").trim(),
          slot: (Number(r[1]) || 1) as 1 | 2 | 3 | 4,
          singerName: (r[2] ?? "").trim(),
          item: (r[3] ?? "").trim(),
          updatedAt: (r[4] ?? "").trim(),
        }));
    }
  } catch {
    // If Snacks tab is empty or not yet initialized
  }

  return [];
}

function mergeSnackClaimsIntoSchedule(events: ScheduleEvent[], claims: SnackClaim[]): void {
  const claimMap = new Map<string, Record<number, string>>();
  for (const c of claims) {
    const formatted = formatSnackEntry(c.singerName, c.item);
    if (!claimMap.has(c.eventId)) {
      claimMap.set(c.eventId, {});
    }
    claimMap.get(c.eventId)![c.slot] = formatted;
  }

  for (const ev of events) {
    const eventClaims = claimMap.get(ev.eventId);
    if (eventClaims) {
      if (eventClaims[1]) ev.snack1Name = eventClaims[1];
      if (eventClaims[2]) ev.snack2Name = eventClaims[2];
      if (eventClaims[3]) ev.snack3Name = eventClaims[3];
      if (eventClaims[4]) ev.snack4Name = eventClaims[4];
    }
  }
}

export async function getScheduleWithWarnings(
  locals?: App.Locals
): Promise<{ schedule: ScheduleEvent[]; warnings: SheetWarning[] }> {
  const calendarId = getCalendarId(locals);

  // 1. Live Google Calendar if configured and service account credentials present
  if (calendarId && calendarId !== "DEMO" && hasGoogleServiceAccount(locals)) {
    try {
      const schedule = await cachedFetchJson(
        "schedule:gcal",
        60,
        async () => {
          const events = await fetchGoogleCalendarEvents(calendarId, locals);
          const snackClaims = await getSnackClaims(locals);
          mergeSnackClaimsIntoSchedule(events, snackClaims);
          events.sort((a, b) => a.date.localeCompare(b.date));
          return events;
        },
        locals
      );
      return { schedule, warnings: [] };
    } catch (err) {
      console.warn("[Google Calendar fetch failed, falling back to Sheet/Demo]", err);
    }
  }

  // 2. Demo mode
  if (isSandboxSheetMode(locals)) {
    const sorted = [...demoStore.schedule].sort((a, b) => a.date.localeCompare(b.date));
    mergeSnackClaimsIntoSchedule(sorted, demoStore.snacks || []);
    return { schedule: sorted, warnings: [] };
  }

  // 3. Fallback to Choir Google Sheet Schedule tab
  try {
    return await cachedFetchJson(
      "schedule:sheet",
      60,
      async () => {
        const rows = await readSheetValues("Schedule!A2:K", locals);
        const schedule: ScheduleEvent[] = [];
        const warnings: SheetWarning[] = [];

        rows.forEach((rawRow, idx) => {
          if (isBlankRow(rawRow)) return;
          const parsed = ScheduleRowSchema.safeParse(padRow(rawRow, 11));
          if (parsed.success) {
            schedule.push(parsed.data);
          } else {
            warnings.push({
              tab: "Schedule",
              rowNumber: idx + 2,
              message: parsed.error.issues.map((i) => i.message).join("; "),
            });
          }
        });

        const snackClaims = await getSnackClaims(locals);
        mergeSnackClaimsIntoSchedule(schedule, snackClaims);
        schedule.sort((a, b) => a.date.localeCompare(b.date));
        return { schedule, warnings };
      },
      locals
    );
  } catch (err) {
    console.warn(
      "[Schedule Resilience] Google Sheets Schedule tab unavailable:",
      err instanceof Error ? err.message : err
    );
    return { schedule: [], warnings: [] };
  }
}

export async function getSchedule(locals?: App.Locals): Promise<ScheduleEvent[]> {
  const { schedule } = await getScheduleWithWarnings(locals);
  return schedule;
}

export async function getAbsencesWithWarnings(
  locals?: App.Locals
): Promise<{ absences: AbsenceRecord[]; warnings: SheetWarning[] }> {
  if (isSandboxSheetMode(locals)) {
    return { absences: [...demoStore.absences], warnings: [] };
  }

  return cachedFetchJson(
    "absences",
    60,
    async () => {
      const rows = await readSheetValues("Absences!A2:I", locals);
      const absences: AbsenceRecord[] = [];
      const warnings: SheetWarning[] = [];

      rows.forEach((rawRow, idx) => {
        if (isBlankRow(rawRow)) return;
        const parsed = AbsenceRowSchema.safeParse(padRow(rawRow, 9));
        if (parsed.success) {
          absences.push(parsed.data);
        } else {
          warnings.push({
            tab: "Absences",
            rowNumber: idx + 2,
            message: parsed.error.issues.map((i) => i.message).join("; "),
          });
        }
      });

      return { absences, warnings };
    },
    locals
  );
}

export async function getAbsences(locals?: App.Locals): Promise<AbsenceRecord[]> {
  const { absences } = await getAbsencesWithWarnings(locals);
  return absences;
}

export async function getSeatingChartsWithWarnings(
  locals?: App.Locals
): Promise<{ seatingCharts: SeatingChart[]; warnings: SheetWarning[] }> {
  if (isSandboxSheetMode(locals)) {
    return { seatingCharts: [...demoStore.seatingCharts], warnings: [] };
  }

  try {
    return await cachedFetchJson(
      "seating_charts",
      60,
      async () => {
        const rows = await readSheetValues("Seating_Charts!A2:I", locals);
        const seatingCharts: SeatingChart[] = [];
        const warnings: SheetWarning[] = [];

        rows.forEach((rawRow, idx) => {
          if (isBlankRow(rawRow)) return;
          const padded = padRow(rawRow, 9);
          const rawLayoutJson = (padded[6] ?? "").trim();
          if (rawLayoutJson) {
            try {
              const parsedJson = JSON.parse(rawLayoutJson);
              if (!Array.isArray(parsedJson)) {
                warnings.push({
                  tab: "Seating_Charts",
                  rowNumber: idx + 2,
                  message: "Layout_JSON must be a JSON array of seating rows; chart loaded empty.",
                });
              }
            } catch {
              warnings.push({
                tab: "Seating_Charts",
                rowNumber: idx + 2,
                message:
                  "Malformed Layout_JSON — check syntax in Google Sheets; chart loaded empty.",
              });
            }
          }
          const parsed = SeatingChartRowSchema.safeParse(padded);
          if (parsed.success) {
            seatingCharts.push(parsed.data);
          } else {
            warnings.push({
              tab: "Seating_Charts",
              rowNumber: idx + 2,
              message: parsed.error.issues.map((i) => i.message).join("; "),
            });
          }
        });

        return { seatingCharts, warnings };
      },
      locals
    );
  } catch (err) {
    console.warn(
      "[Seating Charts Resilience] Google Sheets Seating_Charts tab unavailable:",
      err instanceof Error ? err.message : err
    );
    return {
      seatingCharts: import.meta.env.DEV ? [...demoStore.seatingCharts] : [],
      warnings: [],
    };
  }
}

export async function getSeatingCharts(locals?: App.Locals): Promise<SeatingChart[]> {
  const { seatingCharts } = await getSeatingChartsWithWarnings(locals);
  return seatingCharts;
}

export async function getBulletinMessagesWithWarnings(
  locals?: App.Locals
): Promise<{ messages: BulletinMessage[]; warnings: SheetWarning[] }> {
  const sortMessages = (list: BulletinMessage[]) =>
    [...list]
      .filter((m) => m.status !== "Archived")
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.timestamp.localeCompare(a.timestamp);
      });

  if (isSandboxSheetMode(locals)) {
    return { messages: sortMessages(demoStore.messages || []), warnings: [] };
  }

  try {
    return await cachedFetchJson(
      "messages",
      60,
      async () => {
        const rows = await readSheetValues("Messages!A2:J", locals);
        const messages: BulletinMessage[] = [];
        const warnings: SheetWarning[] = [];

        rows.forEach((rawRow, idx) => {
          if (isBlankRow(rawRow)) return;
          const parsed = BulletinMessageRowSchema.safeParse(padRow(rawRow, 10));
          if (parsed.success) {
            messages.push(parsed.data);
          } else {
            warnings.push({
              tab: "Messages",
              rowNumber: idx + 2,
              message: parsed.error.issues.map((i) => i.message).join("; "),
            });
          }
        });

        const resolved =
          messages.length > 0
            ? sortMessages(messages)
            : import.meta.env.DEV
              ? sortMessages(demoStore.messages || [])
              : [];

        return { messages: resolved, warnings };
      },
      locals
    );
  } catch (err) {
    console.warn(
      "[Messages Resilience] Google Sheets Messages tab unavailable:",
      err instanceof Error ? err.message : err
    );
    return {
      messages: import.meta.env.DEV ? sortMessages(demoStore.messages || []) : [],
      warnings: [],
    };
  }
}

export async function getBulletinMessages(locals?: App.Locals): Promise<BulletinMessage[]> {
  const { messages } = await getBulletinMessagesWithWarnings(locals);
  return messages;
}
