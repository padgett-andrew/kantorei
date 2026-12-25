import type { APIRoute } from "astro";
import { z } from "zod";
import { voicePartSchema } from "../../../lib/domain/schemas-portal";
import { sendAuditionSubmissionEmail } from "../../../lib/providers/email/email-auditions";
import { appendAuditionSubmission } from "../../../lib/providers/google/mutations-auditions";
import { getPortalConfig } from "../../../lib/providers/google/sheets-config";
import { checkPublicFormRateLimit } from "../../../lib/public-rate-limit";

const AUDITION_MAX_SUBMISSIONS_PER_WINDOW = 5;
const AUDITION_RATE_WINDOW_SECONDS = 900;

const AuditionSubmissionSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(120, "Name must be 120 characters or fewer"),
  email: z.string().trim().email("Valid email is required").max(254, "Email address is too long"),
  phone: z.string().trim().min(1, "Phone is required").max(40, "Phone number is too long"),
  voicePart: voicePartSchema,
  preparedSelection: z
    .string()
    .trim()
    .min(1, "Prepared selection is required")
    .max(300, "Prepared selection must be 300 characters or fewer"),
  experience: z
    .string()
    .trim()
    .min(1, "Choral experience is required")
    .max(4000, "Choral experience must be 4,000 characters or fewer"),
  website_hp: z.string().max(200).optional(),
});

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    let parsedJson: unknown;
    try {
      parsedJson = await request.json();
    } catch {
      return new Response(JSON.stringify({ ok: false, error: "Invalid JSON payload." }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (!parsedJson || typeof parsedJson !== "object" || Array.isArray(parsedJson)) {
      return new Response(
        JSON.stringify({ ok: false, error: "Invalid audition submission payload." }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    const rawBody = parsedJson as Record<string, unknown>;

    // Silent honeypot rejection for automated bot submissions
    if (typeof rawBody.website_hp === "string" && rawBody.website_hp.trim().length > 0) {
      return new Response(
        JSON.stringify({
          ok: true,
          confirmationEmailSent: false,
          message: "Thank you for your audition submission!",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    const rateLimit = await checkPublicFormRateLimit({
      bucket: "auditions",
      request,
      maxRequests: AUDITION_MAX_SUBMISSIONS_PER_WINDOW,
      windowSeconds: AUDITION_RATE_WINDOW_SECONDS,
      locals,
    });
    if (!rateLimit.allowed) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: "Too many audition submissions from this connection. Please try again shortly.",
        }),
        {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            "Retry-After": String(rateLimit.retryAfterSeconds),
          },
        }
      );
    }

    const parsed = AuditionSubmissionSchema.safeParse(rawBody);

    if (!parsed.success) {
      const errorMsg = parsed.error.issues.map((i) => i.message).join(", ");
      return new Response(JSON.stringify({ ok: false, error: errorMsg }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const config = await getPortalConfig(locals);
    const contactEmail = config.Contact_Email || "info@kantorei.net";

    let sheetSaved = false;
    try {
      await appendAuditionSubmission({
        name: parsed.data.name,
        email: parsed.data.email,
        phone: parsed.data.phone,
        voicePart: parsed.data.voicePart,
        preparedSelection: parsed.data.preparedSelection,
        experience: parsed.data.experience,
        locals,
      });
      sheetSaved = true;
    } catch (err) {
      console.error(
        "[Audition Submit] Failed to persist audition submission to Google Sheets:",
        err
      );
    }

    let emailResult: {
      delivered: boolean;
      sandboxMode: boolean;
      applicantConfirmationSent: boolean;
      error?: string;
    };
    try {
      emailResult = await sendAuditionSubmissionEmail({ ...parsed.data, config, locals });
    } catch (err) {
      console.error("[Audition Submit] Failed to send audition notification email:", err);
      emailResult = {
        delivered: false,
        sandboxMode: false,
        applicantConfirmationSent: false,
        error: err instanceof Error ? err.message : "Email transport error",
      };
    }

    const emailOk = emailResult.delivered || emailResult.sandboxMode;
    if (!sheetSaved || !emailOk) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: `We could not complete delivery of your audition inquiry right now. Please try again or email ${contactEmail} directly.`,
        }),
        {
          status: 502,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    return new Response(
      JSON.stringify({
        ok: true,
        confirmationEmailSent: emailResult.applicantConfirmationSent,
        message: "Audition submission successfully received",
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (err: unknown) {
    console.error("[Audition Submit] Unexpected server error:", err);
    return new Response(JSON.stringify({ ok: false, error: "Internal server error" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
