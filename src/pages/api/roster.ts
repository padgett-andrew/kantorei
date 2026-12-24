import type { APIRoute } from "astro";
import { z } from "zod";
import { forbiddenJson, requireAdmin } from "../../lib/auth";
import { optionalVoicePartSchema } from "../../lib/domain/schemas-portal";
import { ConflictError, NotFoundError } from "../../lib/providers/google/client";
import { upsertRosterSinger } from "../../lib/providers/google/mutations-roster-schedule";
import {
  inferSectionGroup,
  MEMBER_ROLES,
  SECTION_GROUPS,
  SINGER_STATUSES,
} from "../../types/portal";

const RosterPayloadSchema = z.object({
  originalEmail: z.preprocess(
    (v) => (v === "" || v === null ? undefined : v),
    z.string().trim().email("Valid original email address is required.").optional()
  ),
  email: z.string().trim().email("Valid email address is required."),
  name: z.string().trim().min(1, "Full name is required."),
  voicePart: optionalVoicePartSchema,
  sectionGroup: z.preprocess(
    (v) => (v === "" || v === null ? undefined : v),
    z.enum(SECTION_GROUPS).optional()
  ),
  role: z.enum(MEMBER_ROLES).default("Singer"),
  phone: z.string().trim().default(""),
  status: z.enum(SINGER_STATUSES).optional(),
  active: z.boolean().optional(),
});

async function handleRosterMutation(
  request: Request,
  locals: App.Locals,
  mode: "create" | "update"
): Promise<Response> {
  if (!requireAdmin(locals)) {
    return forbiddenJson("Only Admins may add or edit Roster members.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON request body." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const parsed = RosterPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return new Response(
      JSON.stringify({ error: parsed.error.issues[0]?.message ?? "Invalid singer data." }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  try {
    const data = parsed.data;
    const resolvedStatus = data.status ?? (data.active === false ? "Inactive" : "Active");
    const saved = await upsertRosterSinger({
      singer: {
        email: data.email.toLowerCase(),
        name: data.name,
        voicePart: data.voicePart ?? "",
        sectionGroup:
          data.sectionGroup ?? (data.voicePart ? inferSectionGroup(data.voicePart) : ""),
        role: data.role,
        phone: data.phone,
        status: resolvedStatus,
        active: resolvedStatus === "Active",
      },
      mode,
      originalEmail: mode === "update" ? data.originalEmail?.toLowerCase() : undefined,
      locals,
    });

    return new Response(JSON.stringify({ ok: true, singer: saved }), {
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
    console.error("[Roster API Error]", err);
    return new Response(JSON.stringify({ error: "Failed to save roster member." }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}

export const POST: APIRoute = ({ request, locals }) =>
  handleRosterMutation(request, locals, "create");

export const PUT: APIRoute = ({ request, locals }) =>
  handleRosterMutation(request, locals, "update");
