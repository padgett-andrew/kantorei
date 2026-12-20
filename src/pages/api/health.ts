import type { APIRoute } from "astro";
import { extractGoogleId, getAuthSecret, getEnv, getEnvironmentMode } from "../../lib/env";
import { getGoogleAccessToken } from "../../lib/providers/google/client";

type ServiceCheckStatus = {
  status: "ok" | "error" | "skipped";
  latencyMs?: number;
  message?: string;
};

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
  };
}

const UPSTREAM_TIMEOUT_MS = 5000;
const HEALTH_CACHE_TTL_MS = 30_000;

interface CachedHealthEntry {
  expiresAt: number;
  body: string;
}

const healthCache = new Map<string, CachedHealthEntry>();

export function clearHealthCheckCache(): void {
  healthCache.clear();
}

function publicErrorMessage(allowDemo: boolean, devDetail: string, fallback: string): string {
  return allowDemo ? devDetail : fallback;
}

async function checkGoogleSheets(params: {
  sheetId: string;
  hasLiveSheetId: boolean;
  hasGoogleCreds: boolean;
  allowDemo: boolean;
  locals: App.Locals;
}): Promise<{ result: ServiceCheckStatus; token: string | null; criticalError: boolean }> {
  const { sheetId, hasLiveSheetId, hasGoogleCreds, allowDemo, locals } = params;
  if (!hasLiveSheetId || !hasGoogleCreds) {
    if (allowDemo) {
      return {
        result: { status: "ok", message: "Demo mode active; using mock data store." },
        token: null,
        criticalError: false,
      };
    }
    return {
      result: { status: "error", message: "Google Sheets integration is not configured." },
      token: null,
      criticalError: true,
    };
  }

  const t0 = Date.now();
  try {
    const token = await getGoogleAccessToken(locals);
    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}?fields=spreadsheetId,properties.title`,
      {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      }
    );
    const latencyMs = Date.now() - t0;

    if (res.ok) {
      return { result: { status: "ok", latencyMs }, token, criticalError: false };
    }
    const errText = await res.text();
    console.error(`[Health Check] Google Sheets HTTP ${res.status}:`, errText.slice(0, 300));
    return {
      result: {
        status: "error",
        latencyMs,
        message: publicErrorMessage(
          allowDemo,
          `HTTP ${res.status}: ${errText.slice(0, 150)}`,
          `HTTP ${res.status}`
        ),
      },
      token,
      criticalError: true,
    };
  } catch (err: unknown) {
    console.error("[Health Check] Google Sheets error:", err);
    return {
      result: {
        status: "error",
        latencyMs: Date.now() - t0,
        message: publicErrorMessage(
          allowDemo,
          err instanceof Error ? err.message : "Failed to authenticate Google Service Account.",
          "Upstream check failed."
        ),
      },
      token: null,
      criticalError: true,
    };
  }
}

async function checkGoogleDrive(params: {
  driveId: string;
  hasGoogleCreds: boolean;
  cachedToken: string | null;
  allowDemo: boolean;
  locals: App.Locals;
}): Promise<{ result: ServiceCheckStatus; degraded: boolean }> {
  const { driveId, hasGoogleCreds, cachedToken, allowDemo, locals } = params;
  if (!driveId) {
    return {
      result: allowDemo
        ? { status: "ok", message: "Demo mode or drive folder unconfigured." }
        : { status: "skipped", message: "Configured via Config sheet tab or unset." },
      degraded: false,
    };
  }
  if (driveId === "DEMO" || !hasGoogleCreds) {
    if (allowDemo) {
      return { result: { status: "ok", message: "Demo mode active." }, degraded: false };
    }
    return {
      result: { status: "error", message: "Google Drive integration is not configured." },
      degraded: true,
    };
  }

  const t0 = Date.now();
  try {
    const token = cachedToken || (await getGoogleAccessToken(locals));
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${driveId}?fields=id,name&supportsAllDrives=true`,
      {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      }
    );
    const latencyMs = Date.now() - t0;

    if (res.ok) {
      return { result: { status: "ok", latencyMs }, degraded: false };
    }
    const errText = await res.text();
    console.error(`[Health Check] Google Drive HTTP ${res.status}:`, errText.slice(0, 300));
    return {
      result: {
        status: "error",
        latencyMs,
        message: publicErrorMessage(
          allowDemo,
          `HTTP ${res.status}: ${errText.slice(0, 150)}`,
          `HTTP ${res.status}`
        ),
      },
      degraded: true,
    };
  } catch (err: unknown) {
    console.error("[Health Check] Google Drive error:", err);
    return {
      result: {
        status: "error",
        latencyMs: Date.now() - t0,
        message: publicErrorMessage(
          allowDemo,
          err instanceof Error ? err.message : "Failed to connect to Google Drive.",
          "Upstream check failed."
        ),
      },
      degraded: true,
    };
  }
}

async function checkResend(
  resendKey: string,
  allowDemo: boolean
): Promise<{ result: ServiceCheckStatus; degraded: boolean }> {
  if (!resendKey || resendKey.startsWith("DEMO")) {
    return {
      result: allowDemo
        ? {
            status: "ok",
            message: "Resend API key unset; sandbox OTP on-screen fallback active.",
          }
        : { status: "skipped", message: "Resend integration not configured." },
      degraded: false,
    };
  }

  const t0 = Date.now();
  try {
    const res = await fetch("https://api.resend.com/emails?limit=1", {
      headers: { Authorization: `Bearer ${resendKey}` },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    const latencyMs = Date.now() - t0;

    if (res.ok) {
      return { result: { status: "ok", latencyMs }, degraded: false };
    }
    const body = (await res.json().catch(() => ({}))) as { name?: string; message?: string };
    // A sending-restricted key returns 401 with name: "restricted_api_key", which proves the key is valid
    if (body?.name === "restricted_api_key") {
      return { result: { status: "ok", latencyMs }, degraded: false };
    }
    console.error(`[Health Check] Resend HTTP ${res.status}:`, body?.message || "error");
    return {
      result: {
        status: "error",
        latencyMs,
        message: publicErrorMessage(
          allowDemo,
          `HTTP ${res.status}: ${body?.message || "Invalid Resend API Key."}`,
          `HTTP ${res.status}`
        ),
      },
      degraded: true,
    };
  } catch (err: unknown) {
    console.error("[Health Check] Resend error:", err);
    return {
      result: {
        status: "error",
        latencyMs: Date.now() - t0,
        message: publicErrorMessage(
          allowDemo,
          err instanceof Error ? err.message : "Failed to ping Resend API.",
          "Upstream check failed."
        ),
      },
      degraded: true,
    };
  }
}

async function checkOptionalJsonProbe(params: {
  name: string;
  key: string;
  url: string;
  authorization: string | (() => string);
  allowDemo: boolean;
}): Promise<{ result?: ServiceCheckStatus; degraded: boolean }> {
  const { name, key, url, authorization, allowDemo } = params;
  if (!key || key === "DEMO") return { degraded: false };

  const t0 = Date.now();
  try {
    const authHeader = typeof authorization === "function" ? authorization() : authorization;
    const res = await fetch(url, {
      headers: { Authorization: authHeader, Accept: "application/json" },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    const latencyMs = Date.now() - t0;
    if (res.ok) {
      return { result: { status: "ok", latencyMs }, degraded: false };
    }
    return {
      result: { status: "error", latencyMs, message: `HTTP ${res.status}` },
      degraded: true,
    };
  } catch (err: unknown) {
    console.error(`[Health Check] ${name} error:`, err);
    return {
      result: {
        status: "error",
        latencyMs: Date.now() - t0,
        message: publicErrorMessage(
          allowDemo,
          err instanceof Error ? err.message : `${name} connection failed.`,
          "Upstream check failed."
        ),
      },
      degraded: true,
    };
  }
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

  const authCheck = (() => {
    try {
      getAuthSecret(locals);
      return { result: { status: "ok" } satisfies ServiceCheckStatus, criticalError: false };
    } catch {
      return {
        result: {
          status: "error",
          message: allowDemo ? "Missing or weak AUTH_SECRET." : "Auth secret misconfigured.",
        } satisfies ServiceCheckStatus,
        criticalError: !allowDemo,
      };
    }
  })();

  const cacheKey = `${mode}:${authCheck.criticalError ? "noauth" : "authok"}:${hasLiveSheetId ? "live" : "none"}:${Boolean(driveId)}:${Boolean(resendKey)}:${Boolean(ttKey)}:${Boolean(mailerKey)}`;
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

  const [driveCheck, resendCheck, ttCheck, mailerCheck] = await Promise.all([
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
  ]);

  const services: HealthCheckResult["services"] = {
    authSecret: authCheck.result,
    googleSheets: sheetsCheck.result,
    googleDrive: driveCheck.result,
    resend: resendCheck.result,
    ...(ttCheck.result ? { ticketTailor: ttCheck.result } : {}),
    ...(mailerCheck.result ? { mailerLite: mailerCheck.result } : {}),
  };

  const hasCriticalError = authCheck.criticalError || sheetsCheck.criticalError;
  const hasDegradedError =
    driveCheck.degraded || resendCheck.degraded || ttCheck.degraded || mailerCheck.degraded;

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

  if (!allowDemo && statusCode === 200) {
    healthCache.set(cacheKey, {
      expiresAt: Date.now() + HEALTH_CACHE_TTL_MS,
      body: payload,
    });
  }

  return new Response(payload, {
    status: statusCode,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control":
        !allowDemo && statusCode === 200
          ? "public, max-age=30, s-maxage=30"
          : "no-store, no-cache, must-revalidate",
    },
  });
};
