import type { APIRoute } from "astro";
import { z } from "zod";
import { DEMO_ROLE_EMAIL_COOKIE, matchRosterEmail } from "../../../lib/auth";
import { isPublicDemoMode } from "../../../lib/env";
import { getRoster } from "../../../lib/providers/google/sheets-operations";
import { canAccessPortal } from "../../../types/portal";

const SwitchPersonaSchema = z.object({
  email: z.string().trim().email().max(254),
});

export const POST: APIRoute = async ({ request, url, cookies, locals }) => {
  if (!isPublicDemoMode(locals)) {
    return new Response(JSON.stringify({ error: "Public demo mode is not enabled." }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON request body." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const parsed = SwitchPersonaSchema.safeParse(rawBody);
  if (!parsed.success) {
    return new Response(JSON.stringify({ error: "Valid demo persona email is required." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const targetEmail = parsed.data.email.toLowerCase();
  if (!targetEmail.endsWith("@example.com")) {
    return new Response(JSON.stringify({ error: "Selected demo persona is invalid." }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  const roster = await getRoster(locals);
  const singer = roster.find(
    (s) =>
      matchRosterEmail(s.email, targetEmail) &&
      canAccessPortal(s) &&
      s.email.trim().toLowerCase().endsWith("@example.com")
  );

  if (!singer) {
    return new Response(JSON.stringify({ error: "Selected demo persona not found." }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  }

  const maxAge = 60 * 60 * 24 * 7;
  cookies.set(DEMO_ROLE_EMAIL_COOKIE, singer.email, {
    path: "/",
    httpOnly: true,
    secure: url.protocol === "https:",
    sameSite: "lax",
    maxAge,
    expires: new Date(Date.now() + maxAge * 1000),
  });

  return new Response(JSON.stringify({ ok: true, singer }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};
