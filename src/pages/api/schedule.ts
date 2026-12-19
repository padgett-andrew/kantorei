import type { APIRoute } from "astro";
import { z } from "zod";
import { forbiddenJson, requireAdmin, requireSinger, unauthorizedJson } from "../../lib/auth";
import { invalidateCacheTag } from "../../lib/cache";
import { ConflictError, NotFoundError } from "../../lib/providers/google/client";
import {
  deleteScheduleEvent,
  upsertScheduleEvent,
} from "../../lib/providers/google/mutations-roster-schedule";
import { getSchedule } from "../../lib/providers/google/sheets-operations";
import { EVENT_TYPES, type ScheduleEvent } from "../../types/schedule";

export const GET: APIRoute = async ({ locals, url }) => {
  const caller = requireSinger(locals);
  if (!caller) return unauthorizedJson();

  if (url.searchParams.get("action") === "sync" || url.searchParams.get("sync") === "1") {
    if (!requireAdmin(locals)) {
      return forbiddenJson("Only Admins may trigger a calendar sync.");
    }
    await Promise.all([
      invalidateCacheTag("schedule:gcal", locals),
      invalidateCacheTag("schedule:sheet", locals),
    ]);
    const schedule = await getSchedule(locals);
    return new Response(
      JSON.stringify({ ok: true, syncedAt: new Date().toISOString(), schedule }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );
  }

  const schedule = await getSchedule(locals);
  return new Response(JSON.stringify({ schedule }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};

const SchedulePayloadSchema = z.object({
  eventId: z.string().trim().optional(),
  date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format."),
  time: z.string().trim().min(1, "Time is required."),
  type: z.enum(EVENT_TYPES).default("Rehearsal"),
  title: z.string().trim().min(1, "Title is required."),
  location: z.string().trim().default("TBD"),
  notes: z.string().trim().default(""),
  description: z.string().trim().optional(),
  snack1Name: z.string().trim().optional(),
  snack2Name: z.string().trim().optional(),
  snack3Name: z.string().trim().optional(),
  snack4Name: z.string().trim().optional(),
});

async function handleScheduleMutation(
  request: Request,
  locals: App.Locals,
  mode: "create" | "update"
): Promise<Response> {
  if (!requireAdmin(locals)) {
    return forbiddenJson("Only Admins may add or edit calendar events.");
  }

  try {
    const body = await request.json();
    const parsed = SchedulePayloadSchema.safeParse(body);
    if (!parsed.success) {
      return new Response(
        JSON.stringify({ error: parsed.error.issues[0]?.message ?? "Invalid event data." }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const data = parsed.data;
    const finalDescription = (data.description || data.notes || "").trim();

    const eventToSave: ScheduleEvent = {
      eventId: data.eventId || "",
      date: data.date,
      time: data.time,
      type: data.type,
      title: data.title,
      location: data.location || "TBD",
      snack1Name: data.snack1Name || "",
      snack2Name: data.snack2Name || "",
      snack3Name: data.snack3Name || "",
      snack4Name: data.snack4Name || "",
      notes: finalDescription,
      description: finalDescription,
    };

    const saved = await upsertScheduleEvent({
      event: eventToSave,
      mode,
      locals,
    });

    return new Response(JSON.stringify({ ok: true, event: saved }), {
      status: mode === "create" ? 201 : 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    if (err instanceof ConflictError) {
      return new Response(JSON.stringify({ error: err.message }), {
        status: 409,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (err instanceof NotFoundError) {
      return new Response(JSON.stringify({ error: err.message }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }
    console.error("[Schedule API Error]", err);
    return new Response(JSON.stringify({ error: "Failed to save calendar event." }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}

export const POST: APIRoute = ({ request, locals }) =>
  handleScheduleMutation(request, locals, "create");

export const PUT: APIRoute = ({ request, locals }) =>
  handleScheduleMutation(request, locals, "update");

export const DELETE: APIRoute = async ({ request, locals, url }) => {
  if (!requireAdmin(locals)) {
    return forbiddenJson("Only Admins may remove calendar events.");
  }

  try {
    let eventId = url.searchParams.get("eventId");
    if (!eventId) {
      try {
        const body = await request.json();
        eventId = body?.eventId;
      } catch {
        // No json body
      }
    }

    if (!eventId || typeof eventId !== "string") {
      return new Response(JSON.stringify({ error: "Missing required eventId parameter." }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const result = await deleteScheduleEvent({
      eventId: eventId.trim(),
      locals,
    });

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    if (err instanceof NotFoundError) {
      return new Response(JSON.stringify({ error: err.message }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }
    console.error("[Schedule Delete Error]", err);
    return new Response(JSON.stringify({ error: "Failed to delete calendar event." }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
