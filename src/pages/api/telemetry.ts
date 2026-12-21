import type { APIRoute } from "astro";
import { z } from "zod";

const MAX_TELEMETRY_BYTES = 4096;
const EMAIL_REDACT_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const JSON_NO_STORE_HEADERS = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};

const TelemetryVitalSchema = z
  .object({
    kind: z.literal("vital"),
    metric: z.enum(["LCP", "CLS", "INP"]),
    value: z.number().finite().min(0).max(600_000),
    rating: z.enum(["good", "needs-improvement", "poor"]).optional(),
    path: z.string().trim().min(1).max(160),
  })
  .strict();

const TelemetryErrorSchema = z
  .object({
    kind: z.literal("error"),
    name: z.string().trim().min(1).max(80),
    message: z.string().trim().min(1).max(300),
    source: z.string().trim().max(160).optional(),
    line: z.number().int().min(0).max(1_000_000).optional(),
    col: z.number().int().min(0).max(1_000_000).optional(),
    path: z.string().trim().min(1).max(160),
  })
  .strict();

const TelemetryPayloadSchema = z.discriminatedUnion("kind", [
  TelemetryVitalSchema,
  TelemetryErrorSchema,
]);

type TelemetryPayload = z.infer<typeof TelemetryPayloadSchema>;

function jsonError(status: number, error: string): Response {
  return new Response(JSON.stringify({ ok: false, error }), {
    status,
    headers: JSON_NO_STORE_HEADERS,
  });
}

function sanitizePathnameOnly(raw: string): string {
  const withoutControls = raw.replace(/[\r\n\t\0]/g, "").trim();
  if (!withoutControls) return "/";
  try {
    const parsed = new URL(withoutControls, "https://kantoreimn.org");
    return parsed.pathname.slice(0, 160) || "/";
  } catch {
    const stripped = withoutControls.split(/[?#]/)[0] ?? "/";
    return (stripped.startsWith("/") ? stripped : `/${stripped}`).slice(0, 160);
  }
}

function scrubTextPii(raw: string, maxLen: number): string {
  return raw
    .replace(/[\r\n\t\0]+/g, " ")
    .replace(EMAIL_REDACT_RE, "[redacted-email]")
    .trim()
    .slice(0, maxLen);
}

async function readBoundedJson(request: Request): Promise<{ data?: unknown; error?: Response }> {
  const declaredLength = Number(request.headers.get("content-length") ?? "");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_TELEMETRY_BYTES) {
    return { error: jsonError(413, "Payload too large.") };
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return { error: jsonError(400, "Invalid request body.") };
  }

  if (!rawText) return { error: jsonError(400, "Empty payload.") };
  if (rawText.length > MAX_TELEMETRY_BYTES) return { error: jsonError(413, "Payload too large.") };

  try {
    return { data: JSON.parse(rawText) };
  } catch {
    return { error: jsonError(400, "Malformed JSON.") };
  }
}

function logTelemetryEvent(data: TelemetryPayload): void {
  const safePath = sanitizePathnameOnly(data.path);
  const timestamp = new Date().toISOString();

  if (data.kind === "vital") {
    console.log(
      JSON.stringify({
        level: "info",
        event: "client_web_vital",
        timestamp,
        metric: data.metric,
        value: Math.round(data.value * 1000) / 1000,
        rating: data.rating ?? "good",
        path: safePath,
      })
    );
    return;
  }

  console.log(
    JSON.stringify({
      level: "warn",
      event: "client_runtime_error",
      timestamp,
      name: scrubTextPii(data.name, 80),
      message: scrubTextPii(data.message, 300),
      ...(data.source ? { source: sanitizePathnameOnly(data.source) } : {}),
      ...(typeof data.line === "number" ? { line: data.line } : {}),
      ...(typeof data.col === "number" ? { col: data.col } : {}),
      path: safePath,
    })
  );
}

/**
 * Lightweight zero-third-party observability beacon endpoint.
 * Accepts strict, PII-free Web Vitals (`LCP`, `CLS`, `INP`) and uncaught client error
 * telemetry, emitting structured JSON to Cloudflare Workers Logs (`observability: enabled`).
 */
export const POST: APIRoute = async ({ request }) => {
  const { data, error } = await readBoundedJson(request);
  if (error) return error;

  const parsed = TelemetryPayloadSchema.safeParse(data);
  if (!parsed.success) {
    return jsonError(400, "Invalid telemetry payload.");
  }

  logTelemetryEvent(parsed.data);
  return new Response(null, {
    status: 204,
    headers: { "Cache-Control": "no-store" },
  });
};
