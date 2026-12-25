import type { APIRoute } from "astro";
import { SubscribeRequestSchema } from "../../lib/domain/schemas-public";
import { addNewsletterSubscriber } from "../../lib/providers/newsletter";
import { checkPublicFormRateLimit } from "../../lib/public-rate-limit";

const SUBSCRIBE_MAX_REQUESTS_PER_WINDOW = 10;
const SUBSCRIBE_RATE_WINDOW_SECONDS = 900;

export const POST: APIRoute = async ({ request, locals }) => {
  let body: Record<string, unknown> = {};

  try {
    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      body = await request.json();
    } else if (
      contentType.includes("application/x-www-form-urlencoded") ||
      contentType.includes("multipart/form-data")
    ) {
      const formData = await request.formData();
      body = Object.fromEntries(formData.entries());
    } else {
      return new Response(JSON.stringify({ ok: false, error: "Expected JSON or form payload" }), {
        status: 415,
        headers: { "Content-Type": "application/json" },
      });
    }
  } catch {
    return new Response(JSON.stringify({ ok: false, error: "Malformed request payload" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  // 1. Silent honeypot rejection for automated bot submissions
  if (typeof body.website_hp === "string" && body.website_hp.trim().length > 0) {
    return new Response(
      JSON.stringify({
        ok: true,
        message: "Thank you for joining Friends of Kantorei!",
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }

  // 2. Per-IP edge rate limit against newsletter abuse
  const rateLimit = await checkPublicFormRateLimit({
    bucket: "subscribe",
    request,
    maxRequests: SUBSCRIBE_MAX_REQUESTS_PER_WINDOW,
    windowSeconds: SUBSCRIBE_RATE_WINDOW_SECONDS,
    locals,
  });
  if (!rateLimit.allowed) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: "Too many newsletter signup attempts. Please try again in a few minutes.",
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

  // 3. Validate request parameters
  const parsed = SubscribeRequestSchema.safeParse(body);
  if (!parsed.success) {
    const firstError = parsed.error.issues[0]?.message || "Invalid subscription details";
    return new Response(JSON.stringify({ ok: false, error: firstError }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { email, name, source } = parsed.data;

  // 4. Dispatch subscriber to the active newsletter provider (MailerLite or Mailchimp)
  try {
    const subRes = await addNewsletterSubscriber(
      {
        email,
        name,
        source: source || "Website",
      },
      locals
    );

    if (subRes.success === false) {
      console.warn(`[Subscribe Warning] ${subRes.provider} sync returned error:`, subRes.error);
      return new Response(
        JSON.stringify({
          ok: false,
          error:
            "We could not complete your newsletter signup right now. Please try again in a moment.",
        }),
        { status: 502, headers: { "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({
        ok: true,
        message:
          "Thank you for joining Friends of Kantorei! You're on the list to receive concert announcements, listening guides, and recordings.",
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  } catch (err: unknown) {
    console.error("[Subscribe Error]", err);
    return new Response(
      JSON.stringify({
        ok: false,
        error: "Unable to complete your newsletter signup right now. Please try again shortly.",
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
};
