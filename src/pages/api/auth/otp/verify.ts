import type { APIRoute } from "astro";
import { z } from "zod";
import {
  createSessionToken,
  matchRosterEmail,
  OTP_CHALLENGE_COOKIE,
  setSessionCookie,
  verifyOtpChallengeDetailed,
} from "../../../../lib/auth";
import {
  isOtpChallengeBlocked,
  markOtpChallengeConsumed,
  recordOtpVerificationFailure,
} from "../../../../lib/otp-rate-limit";
import { getRoster } from "../../../../lib/providers/google/sheets-operations";
import { canAccessPortal } from "../../../../types/portal";

const VerifySchema = z.object({
  email: z.string().trim().email(),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code."),
});

const OTP_TIMING_FLOOR_MS = 250;

async function padOtpTiming(startedAt: number): Promise<void> {
  if (import.meta.env.MODE === "test") return;
  const remaining = OTP_TIMING_FLOOR_MS - (Date.now() - startedAt);
  if (remaining > 0) {
    await new Promise((resolve) => setTimeout(resolve, remaining));
  }
}

export const POST: APIRoute = async ({ request, url, cookies, locals }) => {
  const startedAt = Date.now();
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON request body." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const parsed = VerifySchema.safeParse(rawBody);
  if (!parsed.success) {
    return new Response(
      JSON.stringify({ error: parsed.error.issues[0]?.message ?? "Invalid code format." }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  try {
    const challengeToken = cookies.get(OTP_CHALLENGE_COOKIE)?.value;
    if (!challengeToken) {
      await padOtpTiming(startedAt);
      return new Response(
        JSON.stringify({
          error: "Code expired or not requested in this browser. Please request a new code.",
        }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      );
    }

    const normalizedEmail = parsed.data.email.toLowerCase();
    const { valid, jti } = await verifyOtpChallengeDetailed({
      challengeToken,
      email: normalizedEmail,
      code: parsed.data.code,
      locals,
    });

    if (jti && (await isOtpChallengeBlocked(jti, locals))) {
      cookies.delete(OTP_CHALLENGE_COOKIE, { path: "/" });
      await padOtpTiming(startedAt);
      return new Response(
        JSON.stringify({
          error: "Too many incorrect attempts or code already used. Please request a new code.",
        }),
        { status: 429, headers: { "Content-Type": "application/json" } }
      );
    }

    if (!valid) {
      if (jti) {
        const { locked } = await recordOtpVerificationFailure(jti, locals);
        if (locked) {
          cookies.delete(OTP_CHALLENGE_COOKIE, { path: "/" });
          await padOtpTiming(startedAt);
          return new Response(
            JSON.stringify({
              error: "Too many incorrect attempts. Please request a new login code.",
            }),
            { status: 429, headers: { "Content-Type": "application/json" } }
          );
        }
      }
      await padOtpTiming(startedAt);
      return new Response(JSON.stringify({ error: "Incorrect or expired 6-digit code." }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    const roster = await getRoster(locals);
    const singer = roster.find(
      (s) => matchRosterEmail(s.email, normalizedEmail) && canAccessPortal(s)
    );
    if (!singer) {
      await padOtpTiming(startedAt);
      return new Response(
        JSON.stringify({ error: "Your email is not currently marked Active on the choir roster." }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      );
    }

    if (jti) {
      await markOtpChallengeConsumed(jti, locals);
    }
    cookies.delete(OTP_CHALLENGE_COOKIE, { path: "/" });
    const sessionJwt = await createSessionToken(singer, locals);
    setSessionCookie(cookies, sessionJwt, url);

    await padOtpTiming(startedAt);
    return new Response(JSON.stringify({ ok: true, redirectTo: "/portal" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[OTP Verify Error]", err);
    await padOtpTiming(startedAt);
    return new Response(JSON.stringify({ error: "Verification failed." }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
