import { getEnv } from "../env";
import { getPortalConfig } from "./google/sheets-config";

export interface MailchimpSubscriberInput {
  email: string;
  name?: string;
  source?: string;
  audienceId?: string;
}

export interface MailchimpResult {
  success: boolean;
  provider: "mailchimp";
  mode: "live" | "demo" | "disabled";
  subscriberId?: string;
  error?: string;
  message?: string;
}

interface MailchimpErrorPayload {
  title?: string;
  detail?: string;
  status?: number;
}

/**
 * Extracts the Mailchimp datacenter server prefix (e.g. "us21") from a Mailchimp API key ("<key>-us21").
 */
export function extractMailchimpDatacenter(apiKey: string): string | null {
  const match = /-([a-z]{2}\d{1,3})$/i.exec(apiKey.trim());
  return match?.[1] ? match[1].toLowerCase() : null;
}

/**
 * Builds the Mailchimp `/3.0/ping` health probe URL when a valid API key is configured.
 */
export function resolveMailchimpPingUrl(apiKey: string): string | null {
  const trimmed = apiKey.trim();
  if (!trimmed || trimmed === "DEMO" || trimmed.startsWith("demo_")) return null;
  const dc = extractMailchimpDatacenter(trimmed);
  return dc ? `https://${dc}.api.mailchimp.com/3.0/ping` : null;
}

function buildBasicAuthHeader(apiKey: string): string | null {
  try {
    return `Basic ${btoa(`anystring:${apiKey}`)}`;
  } catch {
    return null;
  }
}

async function resolveAudienceIdFromSheet(
  currentAudienceId: string,
  locals?: App.Locals
): Promise<string> {
  if (!locals || (currentAudienceId && currentAudienceId !== "DEMO")) {
    return currentAudienceId;
  }

  try {
    const config = await getPortalConfig(locals);
    const sheetAudience =
      config.Mailchimp_Audience_ID || config.Mailchimp_List_ID || config.MAILCHIMP_AUDIENCE_ID;
    if (typeof sheetAudience === "string" && sheetAudience.trim()) {
      return sheetAudience.trim();
    }
  } catch {
    // Gracefully fall back if sheet config is inaccessible
  }

  return currentAudienceId;
}

async function discoverMailchimpAudienceId(
  dc: string,
  authHeader: string,
  currentAudienceId: string
): Promise<string> {
  if (currentAudienceId && currentAudienceId !== "DEMO") {
    return currentAudienceId;
  }

  try {
    const res = await fetch(
      `https://${dc}.api.mailchimp.com/3.0/lists?count=20&fields=lists.id,lists.name`,
      {
        headers: { Authorization: authHeader, Accept: "application/json" },
        signal: AbortSignal.timeout(6_000),
      }
    );
    if (!res.ok) return currentAudienceId;

    const json = (await res.json()) as { lists?: Array<{ id?: string; name?: string }> };
    const lists = json.lists || [];
    const found =
      lists.find((l) => (l.name || "").toLowerCase().includes("friend")) ||
      lists.find((l) => (l.name || "").toLowerCase().includes("newsletter")) ||
      lists.find((l) => (l.name || "").toLowerCase().includes("kantorei")) ||
      lists[0];

    return found?.id ? String(found.id) : currentAudienceId;
  } catch {
    return currentAudienceId;
  }
}

function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: "" };
  return {
    firstName: parts[0] ?? "",
    lastName: parts.slice(1).join(" "),
  };
}

function buildMailchimpMemberPayload(
  normEmail: string,
  normName: string,
  source?: string
): Record<string, unknown> {
  const { firstName, lastName } = splitName(normName);
  const mergeFields: Record<string, string> = {};
  if (firstName) mergeFields.FNAME = firstName;
  if (lastName) mergeFields.LNAME = lastName;

  const sourceTag = (source || "Website").trim();
  return {
    email_address: normEmail,
    status: "subscribed",
    ...(Object.keys(mergeFields).length > 0 ? { merge_fields: mergeFields } : {}),
    ...(sourceTag ? { tags: [sourceTag] } : {}),
  };
}

async function parseMailchimpResponse(res: Response): Promise<MailchimpResult> {
  if (res.ok) {
    const data = (await res.json().catch(() => ({}))) as { id?: string };
    return {
      success: true,
      provider: "mailchimp",
      mode: "live",
      subscriberId: data.id,
      message: "Successfully subscribed to Mailchimp",
    };
  }

  const errJson = (await res.json().catch(() => ({}))) as MailchimpErrorPayload;
  const title = (errJson.title || "").trim();
  const detail = (errJson.detail || "").trim();
  if (res.status === 400 && /member exists/i.test(`${title} ${detail}`)) {
    return {
      success: true,
      provider: "mailchimp",
      mode: "live",
      message: "Subscriber already in Mailchimp audience",
    };
  }

  const errMsg = detail || title || `HTTP ${res.status}`;
  console.warn(`[Mailchimp Warning] HTTP ${res.status}: ${errMsg}`);
  return {
    success: false,
    provider: "mailchimp",
    mode: "live",
    error: errMsg,
  };
}

/**
 * Adds a subscriber to Mailchimp via the Marketing API v3 (`POST /3.0/lists/{list_id}/members`).
 * Uses native Web APIs only (Cloudflare Workers compatible, zero Node SDKs).
 */
export async function addSubscriberToMailchimp(
  input: MailchimpSubscriberInput,
  locals?: App.Locals
): Promise<MailchimpResult> {
  const normEmail = (input.email || "").trim().toLowerCase();
  const normName = (input.name || "").trim();
  const apiKey = getEnv("MAILCHIMP_API_KEY", locals).trim();

  if (!normEmail) {
    return {
      success: false,
      provider: "mailchimp",
      mode: "disabled",
      error: "Missing required email address",
    };
  }

  if (!apiKey || apiKey === "DEMO" || apiKey.startsWith("demo_")) {
    return {
      success: true,
      provider: "mailchimp",
      mode: "demo",
      subscriberId: `demo_mc_${Date.now()}`,
      message: "Demo subscriber simulated successfully (No MAILCHIMP_API_KEY set)",
    };
  }

  const dc = extractMailchimpDatacenter(apiKey);
  const authHeader = buildBasicAuthHeader(apiKey);
  if (!dc || !authHeader) {
    return {
      success: false,
      provider: "mailchimp",
      mode: "live",
      error: "Invalid MAILCHIMP_API_KEY format (expected '<key>-<dc>', e.g. '...-us21')",
    };
  }

  const initialAudience = (input.audienceId || getEnv("MAILCHIMP_AUDIENCE_ID", locals)).trim();
  const sheetAudience = await resolveAudienceIdFromSheet(initialAudience, locals);
  const audienceId = await discoverMailchimpAudienceId(dc, authHeader, sheetAudience);

  if (!audienceId || audienceId === "DEMO") {
    return {
      success: false,
      provider: "mailchimp",
      mode: "live",
      error: "Could not resolve Mailchimp audience ID (set MAILCHIMP_AUDIENCE_ID)",
    };
  }

  try {
    const res = await fetch(
      `https://${dc}.api.mailchimp.com/3.0/lists/${encodeURIComponent(audienceId)}/members`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: authHeader,
        },
        body: JSON.stringify(buildMailchimpMemberPayload(normEmail, normName, input.source)),
        signal: AbortSignal.timeout(7_000),
      }
    );
    return await parseMailchimpResponse(res);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn(`[Mailchimp Error] Connection error: ${message}`);
    return {
      success: false,
      provider: "mailchimp",
      mode: "live",
      error: message,
    };
  }
}
