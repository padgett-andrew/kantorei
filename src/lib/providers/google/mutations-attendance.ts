import type { Singer } from "../../../types/portal";
import {
  type AbsenceRecord,
  type AbsenceStatus,
  formatSnackEntry,
  type ScheduleEvent,
} from "../../../types/schedule";
import { invalidateCacheTag } from "../../cache";
import { AbsenceRowSchema } from "../../domain/schemas-portal";
import { isSandboxSheetMode } from "../../env";
import {
  appendSheetValues,
  ConflictError,
  NotFoundError,
  padRow,
  readSheetValues,
  writeSheetValues,
} from "./client";
import { demoStore } from "./demo-store";
import { getScheduleWithWarnings } from "./sheets-operations";

export type SnackSlotNumber = 1 | 2 | 3 | 4;

function setEventSlotValue(ev: ScheduleEvent, slot: SnackSlotNumber, value: string) {
  if (slot === 1) ev.snack1Name = value;
  else if (slot === 2) ev.snack2Name = value;
  else if (slot === 3) ev.snack3Name = value;
  else ev.snack4Name = value;
}

export async function mutateSnackSlot(params: {
  eventId: string;
  slot: SnackSlotNumber;
  action: "claim" | "release" | "update_item";
  item?: string;
  caller: Singer;
  locals?: App.Locals;
}): Promise<ScheduleEvent> {
  const { eventId, slot, action, item, caller, locals } = params;

  if (isSandboxSheetMode(locals)) {
    const existingIdx = demoStore.snacks.findIndex((s) => s.eventId === eventId && s.slot === slot);
    const existing = existingIdx >= 0 ? demoStore.snacks[existingIdx] : null;

    if (action === "claim") {
      if (existing && existing.singerName.trim() !== "") {
        throw new ConflictError(`Sign-Up Slot ${slot} was just claimed by ${existing.singerName}.`);
      }
      if (existing) {
        existing.singerName = caller.name;
        existing.item = item;
        existing.updatedAt = new Date().toISOString();
      } else {
        demoStore.snacks.push({
          eventId,
          slot,
          singerName: caller.name,
          item,
          updatedAt: new Date().toISOString(),
        });
      }
    } else if (action === "update_item") {
      const canUpdate =
        caller.role === "Admin" ||
        (existing && existing.singerName.toLowerCase() === caller.name.toLowerCase());
      if (!canUpdate) {
        throw new ConflictError(
          `Only ${existing?.singerName || "the slot owner"} or an Admin can edit what they are bringing.`
        );
      }
      if (existing) {
        existing.item = item;
        existing.updatedAt = new Date().toISOString();
      }
    } else {
      const canRelease =
        caller.role === "Admin" ||
        (existing && existing.singerName.toLowerCase() === caller.name.toLowerCase());
      if (!canRelease) {
        throw new ConflictError(
          `Only ${existing?.singerName || "the slot owner"} or an Admin can release this slot.`
        );
      }
      if (existingIdx >= 0) {
        demoStore.snacks.splice(existingIdx, 1);
      }
    }

    const ev = demoStore.schedule.find((e) => e.eventId === eventId);
    if (ev) {
      setEventSlotValue(ev, slot, action === "release" ? "" : formatSnackEntry(caller.name, item));
    }
    await Promise.all([
      invalidateCacheTag("schedule:gcal", locals),
      invalidateCacheTag("schedule:sheet", locals),
    ]);
    const { schedule } = await getScheduleWithWarnings(locals);
    return schedule.find((e) => e.eventId === eventId) || ev!;
  }

  // 1. Try dedicated Snacks tab (used with Google Calendar or modernized Choir Sheet)
  try {
    const snackRows = await readSheetValues("Snacks!A2:E", locals);
    if (snackRows) {
      const existingIdx = snackRows.findIndex(
        (r) => (r[0] ?? "").trim() === eventId && Number(r[1]) === slot
      );

      if (action === "claim") {
        const existingOwner = (snackRows[existingIdx]?.[2] ?? "").trim();
        if (existingIdx !== -1 && existingOwner !== "") {
          throw new ConflictError(`Sign-Up Slot ${slot} was just claimed by ${existingOwner}.`);
        }
        const nowIso = new Date().toISOString();
        if (existingIdx !== -1) {
          await writeSheetValues(
            `Snacks!C${existingIdx + 2}:E${existingIdx + 2}`,
            [[caller.name, item || "", nowIso]],
            locals
          );
        } else {
          await appendSheetValues(
            "Snacks!A2:E",
            [[eventId, String(slot), caller.name, item || "", nowIso]],
            locals
          );
        }
      } else if (action === "update_item") {
        if (existingIdx === -1) {
          throw new NotFoundError(
            `Snack slot ${slot} for event "${eventId}" has not been claimed yet.`
          );
        }
        const existingName = (snackRows[existingIdx]?.[2] ?? "").trim();
        const canUpdate =
          caller.role === "Admin" ||
          existingName.toLowerCase() === caller.name.trim().toLowerCase();
        if (!canUpdate) {
          throw new ConflictError(
            `Only ${existingName || "the slot owner"} or an Admin can edit what they are bringing.`
          );
        }
        await writeSheetValues(
          `Snacks!D${existingIdx + 2}:E${existingIdx + 2}`,
          [[item || "", new Date().toISOString()]],
          locals
        );
      } else {
        // release
        if (existingIdx !== -1) {
          const existingName = (snackRows[existingIdx]?.[2] ?? "").trim();
          const canRelease =
            caller.role === "Admin" ||
            existingName.toLowerCase() === caller.name.trim().toLowerCase();
          if (!canRelease) {
            throw new ConflictError(
              `Only ${existingName || "the slot owner"} or an Admin can release this slot.`
            );
          }
          await writeSheetValues(
            `Snacks!C${existingIdx + 2}:E${existingIdx + 2}`,
            [["", "", new Date().toISOString()]],
            locals
          );
        }
      }

      await Promise.all([
        invalidateCacheTag("schedule:gcal", locals),
        invalidateCacheTag("schedule:sheet", locals),
      ]);
      const { schedule } = await getScheduleWithWarnings(locals);
      const ev = schedule.find((e) => e.eventId === eventId);
      if (ev) return ev;
    }
  } catch (err) {
    if (err instanceof ConflictError || err instanceof NotFoundError) throw err;
    console.error("[mutateSnackSlot] Failed to update Snacks tab:", err);
    throw err;
  }

  const { schedule } = await getScheduleWithWarnings(locals);
  const ev = schedule.find((e) => e.eventId === eventId);
  if (!ev) {
    throw new NotFoundError(`Rehearsal event "${eventId}" not found.`);
  }
  return ev;
}

export async function upsertAbsenceRecord(params: {
  eventId: string;
  date: string;
  targetSinger: Singer;
  reason: string;
  submittedBy: string;
  status?: AbsenceStatus;
  locals?: App.Locals;
}): Promise<AbsenceRecord> {
  const { eventId, date, targetSinger, reason, submittedBy, status = "Absent", locals } = params;
  const normalizedEmail = targetSinger.email.trim().toLowerCase();
  const timestamp = new Date().toISOString();

  const record: AbsenceRecord = {
    timestamp,
    eventId,
    date,
    singerName: targetSinger.name,
    singerEmail: normalizedEmail,
    voicePart: targetSinger.voicePart || "",
    reason: reason.trim(),
    submittedBy,
    status,
  };

  if (isSandboxSheetMode(locals)) {
    const existingIdx = demoStore.absences.findIndex(
      (a) => a.eventId === eventId && a.singerEmail === normalizedEmail
    );
    if (existingIdx >= 0) {
      demoStore.absences[existingIdx] = record;
    } else {
      demoStore.absences.unshift(record);
    }
    return record;
  }

  const rows = await readSheetValues("Absences!A2:I", locals);
  const existingIdx = rows.findIndex(
    (r) => (r[1] ?? "").trim() === eventId && (r[4] ?? "").trim().toLowerCase() === normalizedEmail
  );

  const rowValues = [
    record.timestamp,
    record.eventId,
    record.date,
    record.singerName,
    record.singerEmail,
    record.voicePart || "",
    record.reason,
    record.submittedBy,
    record.status,
  ];

  if (existingIdx >= 0) {
    const freshRowIndex = existingIdx + 2;
    await writeSheetValues(`Absences!A${freshRowIndex}:I${freshRowIndex}`, [rowValues], locals);
  } else {
    await appendSheetValues("Absences!A:I", [rowValues], locals);
  }

  await invalidateCacheTag("absences", locals);
  return record;
}

export async function clearAbsenceRecord(params: {
  eventId: string;
  singerEmail: string;
  clearedBy: string;
  locals?: App.Locals;
}): Promise<AbsenceRecord> {
  const { eventId, singerEmail, clearedBy, locals } = params;
  const normalizedEmail = singerEmail.trim().toLowerCase();

  if (isSandboxSheetMode(locals)) {
    const existing = demoStore.absences.find(
      (a) => a.eventId === eventId && a.singerEmail === normalizedEmail
    );
    if (!existing) {
      throw new NotFoundError("No matching absence record found.");
    }
    const priorRecord: AbsenceRecord = { ...existing };
    existing.status = "Cleared";
    existing.timestamp = new Date().toISOString();
    existing.submittedBy = clearedBy;
    return priorRecord;
  }

  const rows = await readSheetValues("Absences!A2:I", locals);
  const existingIdx = rows.findIndex(
    (r) => (r[1] ?? "").trim() === eventId && (r[4] ?? "").trim().toLowerCase() === normalizedEmail
  );

  if (existingIdx === -1) {
    throw new NotFoundError("No matching absence record found.");
  }

  const freshRowIndex = existingIdx + 2;
  const rawRow = padRow(rows[existingIdx] ?? [], 9);
  const priorRecord = AbsenceRowSchema.parse(rawRow);

  const updatedRow = [...rawRow];
  updatedRow[0] = new Date().toISOString();
  updatedRow[7] = clearedBy;
  updatedRow[8] = "Cleared";

  await writeSheetValues(`Absences!A${freshRowIndex}:I${freshRowIndex}`, [updatedRow], locals);
  await invalidateCacheTag("absences", locals);
  return priorRecord;
}
