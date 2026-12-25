import type { APIRoute } from "astro";
import { z } from "zod";
import {
  createDecoyOtpChallengeToken,
  createOtpChallengeToken,
  generateSixDigitCode,
  matchRosterEmail,
  OTP_CHALLENGE_COOKIE,
} from "../../../../lib/auth";
import { checkAndRecordOtpSendLimit } from "../../../../lib/otp-rate-limit";
import { sendLoginOtpEmail } from "../../../../lib/providers/email/email-auth-welcome";
import { getPortalConfig } from "../../../../lib/providers/google/sheets-config";
import { getRoster } from "../../../../lib/providers/google/sheets-operations";
import { canAccessPortal } from "../../../../types/portal";

const RequestSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address.").max(254),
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

  const parsed = RequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return new Response(
      JSON.stringify({ error: parsed.error.issues[0]?.message ?? "Invalid email." }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  try {
    const normalizedEmail = parsed.data.email.toLowerCase();
    const clientIp =
      request.headers.get("cf-connecting-ip") ||
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      null;

    const rateCheck = await checkAndRecordOtpSendLimit({
      email: normalizedEmail,
      clientIp,
      locals,
    });
    if (!rateCheck.allowed) {
      await padOtpTiming(startedAt);
      return new Response(
        JSON.stringify({
          error: "Too many login code requests. Please wait a few minutes before trying again.",
        }),
        {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            "Retry-After": String(rateCheck.retryAfterSeconds),
          },
        }
      );
    }

    const [roster, config] = await Promise.all([getRoster(locals), getPortalConfig(locals)]);

    const singer = roster.find(
      (s) => matchRosterEmail(s.email, normalizedEmail) && canAccessPortal(s)
    );

    const cookieOptions = {
      path: "/",
      httpOnly: true,
      secure: url.protocol === "https:",
      sameSite: "lax" as const,
      maxAge: 60 * 10, // 10 minutes
    };

    // Return identical generic message, 250ms timing floor, AND indistinguishable opaque challenge cookie
    // when email isn't on the active roster to eliminate enumeration side channels
    if (!singer) {
      const decoyJwt = await createDecoyOtpChallengeToken(normalizedEmail, locals);
      cookies.set(OTP_CHALLENGE_COOKIE, decoyJwt, cookieOptions);
      await padOtpTiming(startedAt);
      return new Response(
        JSON.stringify({
          ok: true,
          message:
            "If your email is on the active Kantorei roster, a 6-digit login code has been sent.",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    const code = generateSixDigitCode();
    const challengeJwt = await createOtpChallengeToken(normalizedEmail, code, locals);

    cookies.set(OTP_CHALLENGE_COOKIE, challengeJwt, cookieOptions);

    const emailResult = await sendLoginOtpEmail({
      toEmail: normalizedEmail,
      singerName: singer.name,
      code,
      choirName: config.Choir_Name || "Kantorei",
      config,
      locals,
    });

    await padOtpTiming(startedAt);

    return new Response(
      JSON.stringify({
        ok: true,
        message:
          "If your email is on the active Kantorei roster, a 6-digit login code has been sent.",
        devPreviewCode: emailResult.devPreviewCode,
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("[OTP Send Error]", err);
    await padOtpTiming(startedAt);
    return new Response(JSON.stringify({ error: "Unable to send login code right now." }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
