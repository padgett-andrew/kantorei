import { env as workerEnv } from "cloudflare:workers";
import { z } from "zod";

const EnvironmentModeSchema = z.enum(["development", "preview", "production"]);
export type EnvironmentMode = z.infer<typeof EnvironmentModeSchema>;

/**
 * Zod schema defining the expected shape and basic format of Kantorei environment variables.
 */
const EnvSchema = z.object({
  ENVIRONMENT: EnvironmentModeSchema.optional(),
  PUBLIC_SITE_URL: z.string().optional(),
  PUBLIC_DEMO_MODE: z.enum(["true", "false"]).or(z.literal("")).optional(),
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters").optional(),
  DEV_PREVIEW_BYPASS: z.enum(["true", "false"]).or(z.literal("")).optional(),

  GOOGLE_SERVICE_ACCOUNT_EMAIL: z.string().email().optional().or(z.literal("")),
  GOOGLE_PRIVATE_KEY: z.string().optional(),
  GOOGLE_SHEET_ID: z.string().optional(),
  GOOGLE_MASTER_SHEET_ID: z.string().optional(),
  REPERTOIRE_DRIVE_FOLDER_ID: z.string().optional(),
  GOOGLE_CALENDAR_ID: z.string().optional(),

  GOOGLE_OAUTH_CLIENT_ID: z.string().optional(),
  GOOGLE_OAUTH_CLIENT_SECRET: z.string().optional(),

  RESEND_API_KEY: z.string().optional(),
  PORTAL_FROM_EMAIL: z.string().optional(),
  SANDBOX_OVERRIDE_EMAIL: z.string().optional(),
  ABSENCE_NOTIFICATION_EMAILS: z.string().optional(),

  PUBLIC_TICKET_TAILOR_BOX_OFFICE_URL: z.string().optional(),
  TICKET_TAILOR_API_KEY: z.string().optional(),
  YOUTUBE_CHANNEL_ID: z.string().optional(),
  INSTAGRAM_ACCESS_TOKEN: z.string().optional(),
  INSTAGRAM_USER_ID: z.string().optional(),
  PUBLIC_LGL_FORM_URL: z.string().optional(),
  MAILERLITE_API_KEY: z.string().optional(),
  MAILERLITE_GROUP_ID: z.string().optional(),
  MAILCHIMP_API_KEY: z.string().optional(),
  MAILCHIMP_AUDIENCE_ID: z.string().optional(),
  TICKET_TAILOR_WEBHOOK_SECRET: z.string().optional(),
  EMAIL_BOT_WEBHOOK_SECRET: z.string().optional(),
});

export function parseRawEnv(raw: Record<string, unknown>) {
  return EnvSchema.safeParse(raw);
}

const KNOWN_ENV_KEYS = [
  "AUTH_SECRET",
  "DEV_PREVIEW_BYPASS",
  "ENVIRONMENT",
  "PUBLIC_DEMO_MODE",
  "PUBLIC_SITE_URL",
  "GOOGLE_OAUTH_CLIENT_ID",
  "GOOGLE_OAUTH_CLIENT_SECRET",
  "GOOGLE_SERVICE_ACCOUNT_EMAIL",
  "GOOGLE_PRIVATE_KEY",
  "GOOGLE_SHEET_ID",
  "GOOGLE_MASTER_SHEET_ID",
  "REPERTOIRE_DRIVE_FOLDER_ID",
  "GOOGLE_CALENDAR_ID",
  "RESEND_API_KEY",
  "PORTAL_FROM_EMAIL",
  "SANDBOX_OVERRIDE_EMAIL",
  "ABSENCE_NOTIFICATION_EMAILS",
  "PUBLIC_TICKET_TAILOR_BOX_OFFICE_URL",
  "TICKET_TAILOR_API_KEY",
  "YOUTUBE_CHANNEL_ID",
  "INSTAGRAM_ACCESS_TOKEN",
  "INSTAGRAM_USER_ID",
  "PUBLIC_LGL_FORM_URL",
  "MAILERLITE_API_KEY",
  "MAILERLITE_GROUP_ID",
  "MAILCHIMP_API_KEY",
  "MAILCHIMP_AUDIENCE_ID",
  "TICKET_TAILOR_WEBHOOK_SECRET",
  "EMAIL_BOT_WEBHOOK_SECRET",
] as const;

export type KnownEnvKey = (typeof KNOWN_ENV_KEYS)[number] | (string & {});

/**
 * Live credential/ID bindings strictly forbidden whenever `PUBLIC_DEMO_MODE === "true"`.
 * If any of these keys has a non-empty value while public demo mode is enabled,
 * the fail-closed boot guard refuses ALL requests with HTTP 503.
 */
export const DEMO_FORBIDDEN_LIVE_CREDENTIALS = [
  "GOOGLE_SHEET_ID",
  "GOOGLE_MASTER_SHEET_ID",
  "GOOGLE_SERVICE_ACCOUNT_EMAIL",
  "GOOGLE_PRIVATE_KEY",
  "RESEND_API_KEY",
  "MAILCHIMP_API_KEY",
  "MAILERLITE_API_KEY",
  "INSTAGRAM_ACCESS_TOKEN",
] as const;

export const DEV_AUTH_SECRET_FALLBACK = "kantorei-dev-fallback-secret-key-32chars";
const PUBLIC_DEMO_AUTH_SECRET_FALLBACK = "kantorei-public-demo-ephemeral-secret-32c";

function readRawEnvSingle(key: string, locals?: App.Locals): string {
  const localVal = locals?.env?.[key];
  if (typeof localVal === "string" && localVal.length > 0) {
    return localVal;
  }

  const cfVal = (workerEnv as Record<string, unknown> | undefined)?.[key];
  if (typeof cfVal === "string" && cfVal.length > 0) {
    return cfVal;
  }

  const metaEnv = (import.meta as unknown as { env?: Record<string, unknown> }).env;
  const metaVal = metaEnv?.[key];
  if (typeof metaVal === "string" && metaVal.length > 0) {
    return metaVal;
  }

  const nodeEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env;
  if (nodeEnv?.[key]) {
    return nodeEnv[key] as string;
  }

  return "";
}

/**
 * Reads an environment variable seamlessly across per-request test overrides (`locals.env`),
 * Cloudflare Workers runtime (`cloudflare:workers` `env`), Astro/Vite `import.meta.env`,
 * and Node `process.env`.
 */
export function getEnv(key: KnownEnvKey, locals?: App.Locals): string {
  const primary = readRawEnvSingle(key, locals);
  if (primary) return primary;

  // Seamless fallback between modern GOOGLE_SHEET_ID and legacy GOOGLE_MASTER_SHEET_ID
  if (key === "GOOGLE_SHEET_ID") {
    return readRawEnvSingle("GOOGLE_MASTER_SHEET_ID", locals);
  }
  if (key === "GOOGLE_MASTER_SHEET_ID") {
    return readRawEnvSingle("GOOGLE_SHEET_ID", locals);
  }

  return "";
}

/**
 * Returns true when `PUBLIC_DEMO_MODE` is explicitly configured as `"true"`.
 */
function isPublicDemoRequested(locals?: App.Locals): boolean {
  return getEnv("PUBLIC_DEMO_MODE", locals).trim().toLowerCase() === "true";
}

/**
 * Lists any forbidden live credentials bound in the current runtime environment.
 * Used by the fail-closed boot guard to prevent live choir data from ever being exposed
 * under `PUBLIC_DEMO_MODE="true"`.
 */
function getPublicDemoBoundCredentials(locals?: App.Locals): string[] {
  const bound: string[] = [];
  for (const key of DEMO_FORBIDDEN_LIVE_CREDENTIALS) {
    if (readRawEnvSingle(key, locals).trim().length > 0) {
      bound.push(key);
    }
  }
  return bound;
}

/**
 * Fail-closed boot isolation check for `PUBLIC_DEMO_MODE="true"`.
 * Returns `{ ok: false, boundKeys }` if public demo mode is enabled alongside ANY live credential.
 */
export function assertPublicDemoIsolation(
  locals?: App.Locals
): { ok: true } | { ok: false; boundKeys: string[] } {
  if (!isPublicDemoRequested(locals)) {
    return { ok: true };
  }
  const boundKeys = getPublicDemoBoundCredentials(locals);
  if (boundKeys.length > 0) {
    return { ok: false, boundKeys };
  }
  return { ok: true };
}

/**
 * Returns true ONLY when `PUBLIC_DEMO_MODE === "true"` AND zero live credentials are bound.
 */
export function isPublicDemoMode(locals?: App.Locals): boolean {
  return isPublicDemoRequested(locals) && getPublicDemoBoundCredentials(locals).length === 0;
}

/**
 * Resolves the active environment tier:
 * - 'development': local Vite / Astro dev server
 * - 'preview': PR preview builds or local `wrangler dev`
 * - 'production': live Cloudflare Worker deployment
 */
export function getEnvironmentMode(locals?: App.Locals): EnvironmentMode {
  const explicit = getEnv("ENVIRONMENT", locals).trim().toLowerCase();
  if (explicit === "production" || explicit === "preview" || explicit === "development") {
    return explicit;
  }
  if (import.meta.env.DEV) {
    return "development";
  }
  return "production";
}

/**
 * Retrieves the cryptographic secret for session JWTs, OTP challenges, and calendar feeds.
 * In production, enforces that a valid 32+ character non-default secret is configured.
 */
export function getAuthSecret(locals?: App.Locals): string {
  const raw = getEnv("AUTH_SECRET", locals).trim();
  const mode = getEnvironmentMode(locals);

  const isInsecure =
    !raw ||
    raw === DEV_AUTH_SECRET_FALLBACK ||
    raw.startsWith("dev-kantorei-secret") ||
    raw.length < 32;

  if (isInsecure) {
    if (isPublicDemoMode(locals)) {
      return PUBLIC_DEMO_AUTH_SECRET_FALLBACK;
    }
    if (mode === "production") {
      console.error(
        "[CRITICAL SECURITY VIOLATION] Insecure or missing AUTH_SECRET in production. Ensure a 32+ byte secret generated via `openssl rand -base64 32` is bound in Cloudflare."
      );
      throw new Error(
        !raw
          ? "Production environment missing AUTH_SECRET secret binding."
          : "Production AUTH_SECRET is insecure: must be at least 32 characters and not a dev default."
      );
    }
    return raw || DEV_AUTH_SECRET_FALLBACK;
  }

  return raw;
}

export function extractGoogleId(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "DEMO") return trimmed;

  // Match /folders/<id> or /d/<id> in pasted Google Drive / Sheets / Docs URLs
  const folderMatch = /\/folders\/([a-zA-Z0-9_-]{15,})/.exec(trimmed);
  if (folderMatch?.[1]) return folderMatch[1];

  const docMatch = /\/d\/([a-zA-Z0-9_-]{15,})/.exec(trimmed);
  if (docMatch?.[1]) return docMatch[1];

  const idParamMatch = /[?&]id=([a-zA-Z0-9_-]{15,})/.exec(trimmed);
  if (idParamMatch?.[1]) return idParamMatch[1];

  return trimmed;
}

export function hasGoogleServiceAccount(locals?: App.Locals): boolean {
  const email = getEnv("GOOGLE_SERVICE_ACCOUNT_EMAIL", locals);
  const key = getEnv("GOOGLE_PRIVATE_KEY", locals);
  return Boolean(email) && !email.includes("your-project") && Boolean(key) && !key.includes("...");
}

export function isSandboxSheetMode(locals?: App.Locals): boolean {
  // Dedicated zero-PII Public Demo deployment (strictly fail-closed against any live credentials)
  if (isPublicDemoMode(locals)) {
    return true;
  }
  // CRITICAL INVARIANT: Outside an isolated PUBLIC_DEMO_MODE deployment, mock sandbox data
  // (demoStore with sample singers and schedules) is strictly locked to local Vite development.
  if (import.meta.env.DEV !== true) {
    return false;
  }
  const sheetId = extractGoogleId(getEnv("GOOGLE_SHEET_ID", locals));
  return (
    !sheetId ||
    sheetId === "DEMO" ||
    sheetId === "your-choir-google-sheet-id" ||
    sheetId === "your-master-google-sheet-id" ||
    !hasGoogleServiceAccount(locals)
  );
}

/**
 * Strict invariant: Dev preview role switching is ONLY allowed during local Vite development.
 * Never permitted in production or preview edge deployments.
 */
export function isDevPreviewEnabled(locals?: App.Locals): boolean {
  return import.meta.env.DEV === true && getEnv("DEV_PREVIEW_BYPASS", locals) === "true";
}

export function getCalendarId(locals?: App.Locals): string {
  const envVal = getEnv("GOOGLE_CALENDAR_ID", locals);
  return envVal ? envVal.trim() : "";
}
