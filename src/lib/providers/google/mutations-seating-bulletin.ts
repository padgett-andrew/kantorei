import type {
  BulletinCategory,
  BulletinMessage,
  BulletinMessageStatus,
} from "../../../types/portal";
import type { SeatingChart } from "../../../types/seating";
import { invalidateCacheTag } from "../../cache";
import { inferBulletinCategory } from "../../domain/schemas-portal";
import { isSandboxSheetMode } from "../../env";
import {
  appendSheetValues,
  ConflictError,
  ensureSheetTab,
  isMissingSheetTabError,
  NotFoundError,
  padRow,
  readSheetValues,
  writeSheetValues,
} from "./client";
import { demoStore } from "./demo-store";
import { getBulletinMessages } from "./sheets-operations";

const SEATING_CHARTS_HEADERS = [
  "Chart_ID",
  "Season",
  "Concert_Slug",
  "Title",
  "Description",
  "Status",
  "Layout_JSON",
  "Created_At",
  "Updated_At",
];

const MESSAGES_HEADERS = [
  "Message_ID",
  "Timestamp",
  "From_Name",
  "From_Email",
  "Subject",
  "Body_Text",
  "Category",
  "Pinned",
  "Status",
  "Thread_ID",
];

export async function upsertSeatingChart(params: {
  chart: Partial<SeatingChart> & { title: string; season: string };
  mode?: "create" | "update";
  locals?: App.Locals;
}): Promise<SeatingChart> {
  const { chart, mode, locals } = params;
  const now = new Date().toISOString();
  const resolvedId =
    chart.id?.trim() ||
    `chart-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const normalized: SeatingChart = {
    id: resolvedId,
    season: chart.season.trim(),
    concertSlug: chart.concertSlug?.trim() || undefined,
    concertTitle: chart.concertTitle?.trim() || undefined,
    title: chart.title.trim(),
    description: chart.description?.trim() || undefined,
    status: chart.status || "Draft",
    rows: chart.rows || [],
    createdAt: chart.createdAt || now,
    updatedAt: now,
  };

  if (isSandboxSheetMode(locals)) {
    const idx = demoStore.seatingCharts.findIndex((c) => c.id === normalized.id);
    if (mode === "create" && idx >= 0) {
      throw new ConflictError(`A seating chart with ID "${normalized.id}" already exists.`);
    }
    if (mode === "update" && idx === -1) {
      throw new NotFoundError(`Seating chart with ID "${normalized.id}" not found.`);
    }
    if (idx >= 0) {
      normalized.createdAt = demoStore.seatingCharts[idx]?.createdAt ?? normalized.createdAt;
      demoStore.seatingCharts[idx] = normalized;
    } else {
      demoStore.seatingCharts.unshift(normalized);
    }
    await invalidateCacheTag("seating_charts", locals);
    return normalized;
  }

  // Google Sheets live mode: only initialize a missing Seating_Charts tab on explicit missing-tab 400 error.
  // Never catch ConflictError, NotFoundError, or transient read/write errors and overwrite existing Row 2 data.
  let allRows: string[][];
  try {
    allRows = await readSheetValues("Seating_Charts!A1:I", locals);
  } catch (err) {
    if (!isMissingSheetTabError(err)) {
      throw err;
    }
    const ensured = await ensureSheetTab("Seating_Charts", SEATING_CHARTS_HEADERS, locals);
    allRows =
      ensured?.created === false
        ? await readSheetValues("Seating_Charts!A1:I", locals)
        : [SEATING_CHARTS_HEADERS];
  }

  const headerRow = allRows[0] || [];
  const rows = allRows.slice(1);
  const matchIdx = rows.findIndex((r) => (r[0] ?? "").trim() === normalized.id);

  if (mode === "create" && matchIdx >= 0) {
    throw new ConflictError(`A seating chart with ID "${normalized.id}" already exists.`);
  }
  if (mode === "update" && matchIdx === -1) {
    throw new NotFoundError(`Seating chart with ID "${normalized.id}" not found.`);
  }

  const layoutJson = JSON.stringify(normalized.rows);
  const rowValues = [
    normalized.id,
    normalized.season,
    normalized.concertSlug || "",
    normalized.title,
    normalized.description || "",
    normalized.status,
    layoutJson,
    matchIdx >= 0 ? rows[matchIdx]?.[7] || normalized.createdAt : normalized.createdAt,
    normalized.updatedAt,
  ];

  if (matchIdx >= 0) {
    const freshRowIndex = matchIdx + 2;
    await writeSheetValues(
      `Seating_Charts!A${freshRowIndex}:I${freshRowIndex}`,
      [rowValues],
      locals
    );
  } else {
    if (allRows.length === 0 || headerRow.length === 0) {
      await writeSheetValues("Seating_Charts!A1:I1", [SEATING_CHARTS_HEADERS], locals);
    }
    await appendSheetValues("Seating_Charts!A:I", [rowValues], locals);
  }

  await invalidateCacheTag("seating_charts", locals);
  return normalized;
}

export async function deleteSeatingChart(params: {
  chartId: string;
  locals?: App.Locals;
}): Promise<{ ok: boolean; chartId: string }> {
  const { chartId, locals } = params;

  if (isSandboxSheetMode(locals)) {
    const idx = demoStore.seatingCharts.findIndex((c) => c.id === chartId);
    if (idx === -1) throw new NotFoundError(`Seating chart with ID "${chartId}" not found.`);
    demoStore.seatingCharts.splice(idx, 1);
    await invalidateCacheTag("seating_charts", locals);
    return { ok: true, chartId };
  }

  const allRows = await readSheetValues("Seating_Charts!A1:I", locals);
  const rows = allRows.slice(1);
  const matchIdx = rows.findIndex((r) => (r[0] ?? "").trim() === chartId);
  if (matchIdx === -1) {
    throw new NotFoundError(`Seating chart with ID "${chartId}" not found.`);
  }

  const freshRowIndex = matchIdx + 2;
  await writeSheetValues(
    `Seating_Charts!A${freshRowIndex}:I${freshRowIndex}`,
    [["", "", "", "", "", "", "", "", ""]],
    locals
  );

  await invalidateCacheTag("seating_charts", locals);
  return { ok: true, chartId };
}

/**
 * Appends a new dispatch/email message to the Choir Google Sheet `Messages` tab
 * (either from the inbound `singers@kantorei.net` email bot webhook or the in-portal composer).
 */
export async function appendBulletinMessage(params: {
  id?: string;
  timestamp?: string;
  fromName: string;
  fromEmail: string;
  subject: string;
  bodyText: string;
  category?: BulletinCategory;
  pinned?: boolean;
  threadId?: string;
  locals?: App.Locals;
}): Promise<BulletinMessage> {
  const {
    id,
    timestamp,
    fromName,
    fromEmail,
    subject,
    bodyText,
    category,
    pinned = false,
    threadId,
    locals,
  } = params;

  const nowIso = timestamp || new Date().toISOString();
  const resolvedId =
    id?.trim() || `msg-${nowIso.slice(0, 10)}-${Math.random().toString(36).slice(2, 7)}`;
  const resolvedCategory = category || inferBulletinCategory(subject, bodyText);
  const resolvedStatus: BulletinMessageStatus = pinned ? "Pinned" : "Published";

  const message: BulletinMessage = {
    id: resolvedId,
    timestamp: nowIso,
    fromName: fromName.trim() || "Kantorei Leadership",
    fromEmail: fromEmail.trim().toLowerCase() || "singers@kantorei.net",
    subject: subject.trim(),
    bodyText: bodyText.replace(/\r\n/g, "\n").trim(),
    category: resolvedCategory,
    pinned,
    status: resolvedStatus,
    threadId: threadId?.trim() || `thread-${resolvedId}`,
  };

  if (isSandboxSheetMode(locals)) {
    if (!demoStore.messages) demoStore.messages = [];
    const existingIdx = demoStore.messages.findIndex((m) => m.id === message.id);
    if (existingIdx >= 0) {
      demoStore.messages[existingIdx] = message;
    } else {
      demoStore.messages.unshift(message);
    }
    await invalidateCacheTag("messages", locals);
    return message;
  }

  const rowValues = [
    message.id,
    message.timestamp,
    message.fromName,
    message.fromEmail,
    message.subject,
    message.bodyText,
    message.category,
    message.pinned ? "TRUE" : "FALSE",
    message.status,
    message.threadId || "",
  ];

  try {
    let allRows: string[][];
    try {
      allRows = await readSheetValues("Messages!A1:J", locals);
    } catch (err) {
      if (!isMissingSheetTabError(err)) throw err;
      await ensureSheetTab("Messages", MESSAGES_HEADERS, locals);
      allRows = [MESSAGES_HEADERS];
    }
    if (allRows.length === 0) {
      await writeSheetValues("Messages!A1:J1", [MESSAGES_HEADERS], locals);
    }
    await appendSheetValues("Messages!A:J", [rowValues], locals);
  } catch (err) {
    console.error("[appendBulletinMessage] Failed to write to Messages tab:", err);
    throw err;
  }

  await invalidateCacheTag("messages", locals);
  return message;
}

/**
 * Updates pin or archive status of an existing message on the bulletin board.
 */
export async function updateBulletinMessageStatus(params: {
  id: string;
  pinned?: boolean;
  status?: BulletinMessageStatus;
  locals?: App.Locals;
}): Promise<BulletinMessage> {
  const { id, pinned, status, locals } = params;

  if (isSandboxSheetMode(locals)) {
    const msg = (demoStore.messages || []).find((m) => m.id === id);
    if (!msg) {
      throw new NotFoundError(`Bulletin message "${id}" not found.`);
    }
    if (typeof pinned === "boolean") {
      msg.pinned = pinned;
      if (msg.status !== "Archived") {
        msg.status = pinned ? "Pinned" : "Published";
      }
    }
    if (status) {
      msg.status = status;
      if (status === "Pinned") msg.pinned = true;
      if (status === "Published" && pinned === undefined) msg.pinned = false;
    }
    await invalidateCacheTag("messages", locals);
    return msg;
  }

  const allRows = await readSheetValues("Messages!A1:J", locals);
  const rows = allRows.slice(1);
  const matchIdx = rows.findIndex((r) => (r[0] ?? "").trim() === id);

  if (matchIdx === -1) {
    // Only allow seeding built-in demo messages in local development
    if (import.meta.env.DEV) {
      const demoFallback = (demoStore.messages || []).find((m) => m.id === id);
      if (demoFallback) {
        const nextPinned = typeof pinned === "boolean" ? pinned : demoFallback.pinned;
        const nextStatus = status || (nextPinned ? "Pinned" : "Published");
        return appendBulletinMessage({
          ...demoFallback,
          pinned: nextPinned,
          locals,
        }).then((created) => ({ ...created, status: nextStatus }));
      }
    }
    throw new NotFoundError(`Bulletin message "${id}" not found.`);
  }

  const freshRowIndex = matchIdx + 2;
  const currentRow = padRow(rows[matchIdx] ?? [], 10);
  const currentPinned = ["true", "yes", "1", "y", "pinned"].includes(
    (currentRow[7] || "").trim().toLowerCase()
  );
  const nextPinned = typeof pinned === "boolean" ? pinned : currentPinned;
  const nextStatus: BulletinMessageStatus = status || (nextPinned ? "Pinned" : "Published");

  await writeSheetValues(
    `Messages!H${freshRowIndex}:I${freshRowIndex}`,
    [[nextPinned ? "TRUE" : "FALSE", nextStatus]],
    locals
  );

  await invalidateCacheTag("messages", locals);
  const updatedList = await getBulletinMessages(locals);
  const found = updatedList.find((m) => m.id === id);
  return (
    found || {
      id,
      timestamp: currentRow[1] ?? "",
      fromName: currentRow[2] ?? "",
      fromEmail: currentRow[3] ?? "",
      subject: currentRow[4] ?? "",
      bodyText: currentRow[5] ?? "",
      category: (currentRow[6] as BulletinCategory) || "Announcement",
      pinned: nextPinned,
      status: nextStatus,
      threadId: currentRow[9] || undefined,
    }
  );
}
