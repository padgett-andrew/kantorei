import type { APIRoute } from "astro";
import { z } from "zod";
import { voicePartSchema } from "../../../lib/domain/schemas-portal";
import { sendAuditionSubmissionEmail } from "../../../lib/providers/email/email-auditions";
import { getPortalConfig } from "../../../lib/providers/google/sheets-config";

const AuditionSubmissionSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Valid email is required"),
  phone: z.string().min(1, "Phone is required"),
  voicePart: voicePartSchema,
  preparedSelection: z.string().min(1, "Prepared selection is required"),
  experience: z.string().min(1, "Choral experience is required"),
  website_hp: z.string().optional(),
});

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const rawBody = (await request.json()) as Record<string, unknown>;

    // Silent honeypot rejection for automated bot submissions
    if (typeof rawBody.website_hp === "string" && rawBody.website_hp.trim().length > 0) {
      return new Response(
        JSON.stringify({ ok: true, message: "Thank you for your audition submission!" }),
        { status: 200, headers: { "Content-Type": "application/json" } }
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

    try {
      await sendAuditionSubmissionEmail({ ...parsed.data, config, locals });
    } catch (e) {
      console.warn("Failed to send audition notification email:", e);
    }

    return new Response(
      JSON.stringify({
        ok: true,
        message: "Audition submission successfully received",
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return new Response(JSON.stringify({ ok: false, error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
