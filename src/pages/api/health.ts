import type { APIRoute } from "astro";
import { extractGoogleId, getAuthSecret, getEnv, getEnvironmentMode } from "../../lib/env";
import {
  checkGoogleDrive,
  checkGoogleSheets,
  checkInstagram,
  checkMailchimp,
  checkOptionalJsonProbe,
  checkResend,
  type ServiceCheckStatus,
} from "../../lib/providers/health-probes";
import { resolveInstagramApiTarget } from "../../lib/providers/instagram";

export interface HealthCheckResult {
  status: "healthy" | "degraded" | "unhealthy";
  timestamp: string;
  environment: string;
  services: {
    authSecret?: ServiceCheckStatus;
    googleSheets: ServiceCheckStatus;
    googleDrive: ServiceCheckStatus;
    resend: ServiceCheckStatus;
    ticketTailor?: ServiceCheckStatus;
    mailerLite?: ServiceCheckStatus;
    mailchimp?: ServiceCheckStatus;
    instagram?: ServiceCheckStatus;
  };
}

const HEALTH_CACHE_TTL_MS = 30_000;

interface CachedHealthEntry {
  expiresAt: number;
  body: string;
}

const healthCache = new Map<string, CachedHealthEntry>();

export function clearHealthCheckCache(): void {
  healthCache.clear();
}

function checkAuthSecret(
  locals: App.Locals,
  allowDemo: boolean
): { result: ServiceCheckStatus; criticalError: boolean } {
  try {
    getAuthSecret(locals);
    return { result: { status: "ok" }, criticalError: false };
  } catch {
    return {
      result: {
        status: "error",
        message: allowDemo ? "Missing or weak AUTH_SECRET." : "Auth secret misconfigured.",
      },
      criticalError: !allowDemo,
    };
  }
}

function finalizeHealthResponse(params: {
  mode: string;
  allowDemo: boolean;
  cacheKey: string;
  services: HealthCheckResult["services"];
  hasCriticalError: boolean;
  hasDegradedError: boolean;
}): Response {
  const { mode, allowDemo, cacheKey, services, hasCriticalError, hasDegradedError } = params;
  const overallStatus: HealthCheckResult["status"] = hasCriticalError
    ? "unhealthy"
    : hasDegradedError
      ? "degraded"
      : "healthy";
  const statusCode = hasCriticalError ? 503 : 200;

  const payload = JSON.stringify(
    {
      status: overallStatus,
      timestamp: new Date().toISOString(),
      environment: mode,
      services,
    } satisfies HealthCheckResult,
    null,
    2
  );

  const cacheable = !allowDemo && statusCode === 200;
  if (cacheable) {
    healthCache.set(cacheKey, {
      expiresAt: Date.now() + HEALTH_CACHE_TTL_MS,
      body: payload,
    });
  }

  return new Response(payload, {
    status: statusCode,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": cacheable
        ? "public, max-age=30, s-maxage=30"
        : "no-store, no-cache, must-revalidate",
    },
  });
}

export const GET: APIRoute = async ({ locals }) => {
  const mode = getEnvironmentMode(locals);
  const allowDemo = mode === "development";

  const sheetId = extractGoogleId(getEnv("GOOGLE_SHEET_ID", locals));
  const hasGoogleCreds = Boolean(
    getEnv("GOOGLE_SERVICE_ACCOUNT_EMAIL", locals) && getEnv("GOOGLE_PRIVATE_KEY", locals)
  );
  const hasLiveSheetId = Boolean(sheetId && sheetId !== "DEMO");
  const driveId = extractGoogleId(getEnv("REPERTOIRE_DRIVE_FOLDER_ID", locals));
  const resendKey = getEnv("RESEND_API_KEY", locals).trim();
  const ttKey = getEnv("TICKET_TAILOR_API_KEY", locals).trim();
  const mailerKey = getEnv("MAILERLITE_API_KEY", locals).trim();
  const mailchimpKey = getEnv("MAILCHIMP_API_KEY", locals).trim();
  const instagramTarget = resolveInstagramApiTarget(locals);

  const authCheck = checkAuthSecret(locals, allowDemo);

  const cacheKey = `${mode}:${authCheck.criticalError ? "noauth" : "authok"}:${hasLiveSheetId ? "live" : "none"}:${Boolean(driveId)}:${Boolean(resendKey)}:${Boolean(ttKey)}:${Boolean(mailerKey)}:${Boolean(mailchimpKey)}:${Boolean(instagramTarget)}`;
  if (!allowDemo) {
    const cached = healthCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return new Response(cached.body, {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "public, max-age=30, s-maxage=30",
        },
      });
    }
  }

  const sheetsCheck = await checkGoogleSheets({
    sheetId,
    hasLiveSheetId,
    hasGoogleCreds,
    allowDemo,
    locals,
  });

  const [driveCheck, resendCheck, ttCheck, mailerCheck, mailchimpCheck, instagramCheck] =
    await Promise.all([
      checkGoogleDrive({
        driveId,
        hasGoogleCreds,
        cachedToken: sheetsCheck.token,
        allowDemo,
        locals,
      }),
      checkResend(resendKey, allowDemo),
      checkOptionalJsonProbe({
        name: "Ticket Tailor",
        key: ttKey,
        url: "https://api.tickettailor.com/v1/events?limit=1",
        authorization: () => `Basic ${btoa(`${ttKey}:`)}`,
        allowDemo,
      }),
      checkOptionalJsonProbe({
        name: "MailerLite",
        key: mailerKey,
        url: "https://connect.mailerlite.com/api/groups?limit=1",
        authorization: `Bearer ${mailerKey}`,
        allowDemo,
      }),
      checkMailchimp(mailchimpKey, allowDemo),
      checkInstagram(instagramTarget, allowDemo),
    ]);

  return finalizeHealthResponse({
    mode,
    allowDemo,
    cacheKey,
    services: {
      authSecret: authCheck.result,
      googleSheets: sheetsCheck.result,
      googleDrive: driveCheck.result,
      resend: resendCheck.result,
      ...(ttCheck.result ? { ticketTailor: ttCheck.result } : {}),
      ...(mailerCheck.result ? { mailerLite: mailerCheck.result } : {}),
      ...(mailchimpCheck.result ? { mailchimp: mailchimpCheck.result } : {}),
      ...(instagramCheck.result ? { instagram: instagramCheck.result } : {}),
    },
    hasCriticalError: authCheck.criticalError || sheetsCheck.criticalError,
    hasDegradedError: [
      driveCheck,
      resendCheck,
      ttCheck,
      mailerCheck,
      mailchimpCheck,
      instagramCheck,
    ].some((c) => c.degraded),
  });
};
