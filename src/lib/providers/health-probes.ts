import { getGoogleAccessToken } from "./google/client";
import type { InstagramApiTarget } from "./instagram";
import { resolveMailchimpPingUrl } from "./mailchimp";

export interface ServiceCheckStatus {
  status: "ok" | "error" | "skipped";
  latencyMs?: number;
  message?: string;
}

const UPSTREAM_TIMEOUT_MS = 5000;

function publicErrorMessage(allowDemo: boolean, devDetail: string, fallback: string): string {
  return allowDemo ? devDetail : fallback;
}

export async function checkGoogleSheets(params: {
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

export async function checkGoogleDrive(params: {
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

export async function checkResend(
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

export async function checkOptionalJsonProbe(params: {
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

export async function checkMailchimp(
  apiKey: string,
  allowDemo: boolean
): Promise<{ result?: ServiceCheckStatus; degraded: boolean }> {
  if (!apiKey || apiKey === "DEMO" || apiKey.startsWith("demo_")) {
    return { degraded: false };
  }
  const pingUrl = resolveMailchimpPingUrl(apiKey);
  if (!pingUrl) {
    return {
      result: {
        status: "error",
        message: publicErrorMessage(
          allowDemo,
          "Invalid MAILCHIMP_API_KEY format (expected '<key>-<dc>').",
          "Misconfigured API key."
        ),
      },
      degraded: true,
    };
  }
  return checkOptionalJsonProbe({
    name: "Mailchimp",
    key: apiKey,
    url: pingUrl,
    authorization: () => `Basic ${btoa(`anystring:${apiKey}`)}`,
    allowDemo,
  });
}

export async function checkInstagram(
  target: InstagramApiTarget | null,
  allowDemo: boolean
): Promise<{ result?: ServiceCheckStatus; degraded: boolean }> {
  if (!target) return { degraded: false };

  const t0 = Date.now();
  try {
    const url = new URL(target.profileEndpoint);
    url.searchParams.set("fields", "id,username");
    url.searchParams.set("access_token", target.token);

    const res = await fetch(url.toString(), {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    const latencyMs = Date.now() - t0;
    if (res.ok) {
      return { result: { status: "ok", latencyMs }, degraded: false };
    }
    const body = (await res.json().catch(() => ({}))) as {
      error?: { code?: number; message?: string };
    };
    const codeSuffix = body.error?.code ? ` (code ${body.error.code})` : "";
    console.error(`[Health Check] Instagram API HTTP ${res.status}${codeSuffix}`);
    return {
      result: {
        status: "error",
        latencyMs,
        message: publicErrorMessage(
          allowDemo,
          `HTTP ${res.status}${codeSuffix}: ${body.error?.message || "Invalid Instagram token."}`,
          `HTTP ${res.status}${codeSuffix}`
        ),
      },
      degraded: true,
    };
  } catch (err: unknown) {
    console.error("[Health Check] Instagram API error:", err instanceof Error ? err.message : err);
    return {
      result: {
        status: "error",
        latencyMs: Date.now() - t0,
        message: publicErrorMessage(
          allowDemo,
          err instanceof Error ? err.message : "Instagram API connection failed.",
          "Upstream check failed."
        ),
      },
      degraded: true,
    };
  }
}
