import { getEnv } from "../env";
import { getPortalConfig } from "./google/sheets-config";

export interface MailerLiteSubscriberInput {
  email: string;
  name?: string;
  source?: string;
  groupId?: string;
}

export interface MailerLiteResult {
  success: boolean;
  mode: "live" | "demo" | "disabled";
  subscriberId?: string;
  error?: string;
  message?: string;
}

interface MailerLiteErrorPayload {
  message?: string;
  errors?: Record<string, string[]>;
}

const MAILERLITE_SUBSCRIBERS_URL = "https://connect.mailerlite.com/api/subscribers";

function mailerLiteHeaders(apiKey: string): Record<string, string> {
  return {
    "Content-Type": "application/json",
    Accept: "application/json",
    Authorization: `Bearer ${apiKey}`,
  };
}

async function resolveTargetGroupFromSheet(
  input: MailerLiteSubscriberInput,
  currentGroup: string,
  locals?: App.Locals
): Promise<string> {
  if (!locals || (currentGroup && currentGroup !== "DEMO")) {
    return currentGroup;
  }

  try {
    const config = await getPortalConfig(locals);
    const isTicket = (input.source || "").toLowerCase().includes("ticket");
    const ttEnvGroup = isTicket ? getEnv("MAILERLITE_TT_GROUP_ID", locals).trim() : "";
    const sheetGroup = isTicket
      ? config.MailerLite_TT_Group_ID ||
        config.Ticket_Tailor_Group_ID ||
        config.TT_Group_ID ||
        ttEnvGroup ||
        config.MailerLite_Group_ID ||
        config.MailerLite_Group ||
        config.MAILERLITE_GROUP_ID
      : config.MailerLite_Group_ID || config.MailerLite_Group || config.MAILERLITE_GROUP_ID;

    if (typeof sheetGroup === "string" && sheetGroup.trim()) {
      return sheetGroup.trim();
    }
  } catch {
    // Gracefully fall back if sheet config is inaccessible
  }

  return currentGroup;
}

async function discoverMailerLiteGroupId(apiKey: string, targetGroup: string): Promise<string> {
  if (targetGroup && (/^\d{8,}$/.test(targetGroup) || targetGroup === "DEMO")) {
    return targetGroup;
  }

  try {
    const res = await fetch("https://connect.mailerlite.com/api/groups?limit=50", {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      },
    });
    if (!res.ok) return targetGroup;

    const groupsJson = (await res.json()) as { data?: { id: string; name: string }[] };
    const groups = groupsJson.data || [];
    const normTarget = targetGroup.toLowerCase();
    const found =
      (normTarget && groups.find((g) => g.name.toLowerCase() === normTarget)) ||
      groups.find((g) => g.name.toLowerCase().includes("friend")) ||
      groups.find((g) => g.name.toLowerCase().includes("newsletter")) ||
      groups.find((g) => g.name.toLowerCase().includes("kantorei")) ||
      groups[0];

    return found ? String(found.id) : targetGroup;
  } catch {
    return targetGroup;
  }
}

function buildSubscriberPayload(params: {
  email: string;
  name: string;
  source?: string;
  targetGroup: string;
}): { payload: Record<string, unknown>; fields: Record<string, string> } {
  const fields: Record<string, string> = {
    source: params.source || "Website",
  };

  if (params.name) {
    const parts = params.name.split(/\s+/);
    const lastName = parts.slice(1).join(" ");
    fields.name = params.name;
    if (lastName) {
      fields.last_name = lastName;
    }
  }

  const payload: Record<string, unknown> = {
    email: params.email,
    status: "active",
    fields,
  };

  if (params.targetGroup && params.targetGroup !== "DEMO") {
    const parsedGroups = params.targetGroup
      .split(/[,;\s]+/)
      .map((g) => g.trim())
      .filter(Boolean);
    if (parsedGroups.length > 0) {
      payload.groups = parsedGroups;
    }
  }

  return { payload, fields };
}

async function tryClassicMailerLiteFallback(params: {
  apiKey: string;
  email: string;
  name: string;
  targetGroup: string;
  fields: Record<string, string>;
}): Promise<MailerLiteResult | null> {
  const { apiKey, email, name, targetGroup, fields } = params;
  if (apiKey.startsWith("ml_") || apiKey.length > 40) {
    return null;
  }

  try {
    const classicUrl =
      targetGroup && /^\d+$/.test(targetGroup)
        ? `https://api.mailerlite.com/api/v2/groups/${targetGroup}/subscribers`
        : "https://api.mailerlite.com/api/v2/subscribers";

    const classicRes = await fetch(classicUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-MailerLite-ApiKey": apiKey,
      },
      body: JSON.stringify({ email, name, fields }),
    });

    if (classicRes.ok) {
      return {
        success: true,
        mode: "live",
        message: "Successfully subscribed to MailerLite (Classic)",
      };
    }
  } catch {
    // Fall back to standard error handling
  }

  return null;
}

async function postSubscriberJson(
  apiKey: string,
  body: Record<string, unknown>,
  signal?: AbortSignal
): Promise<Response> {
  return fetch(MAILERLITE_SUBSCRIBERS_URL, {
    method: "POST",
    headers: mailerLiteHeaders(apiKey),
    body: JSON.stringify(body),
    signal,
  });
}

async function retrySourceFieldCreation(
  apiKey: string,
  payload: Record<string, unknown>,
  fields: Record<string, string>
): Promise<MailerLiteResult | null> {
  try {
    const createFieldRes = await fetch("https://connect.mailerlite.com/api/fields", {
      method: "POST",
      headers: mailerLiteHeaders(apiKey),
      body: JSON.stringify({ name: "source", type: "text" }),
    });

    if (createFieldRes.ok) {
      const retryRes = await postSubscriberJson(apiKey, payload);
      if (retryRes.ok) {
        const retryData = (await retryRes.json()) as { data?: { id?: string } };
        return {
          success: true,
          mode: "live",
          subscriberId: retryData?.data?.id,
          message: "Successfully subscribed to MailerLite",
        };
      }
    }
  } catch {
    // Fall back to retrying without the custom source field
  }

  const fallbackFields = { ...fields };
  delete fallbackFields.source;
  const fallbackPayload = { ...payload, fields: fallbackFields };

  try {
    const fallbackRes = await postSubscriberJson(apiKey, fallbackPayload);
    if (fallbackRes.ok) {
      const fbData = (await fallbackRes.json()) as { data?: { id?: string } };
      return {
        success: true,
        mode: "live",
        subscriberId: fbData?.data?.id,
        message: "Successfully subscribed to MailerLite",
      };
    }
  } catch {
    // Fall through to standard error handling
  }

  return null;
}

function formatMailerLiteError(status: number, errorJson: MailerLiteErrorPayload): string {
  if (errorJson.message) return errorJson.message;
  if (errorJson.errors) return Object.values(errorJson.errors).flat().join(", ");
  return `HTTP ${status}`;
}

function isMissingSourceFieldError(status: number, errorJson: MailerLiteErrorPayload): boolean {
  return (
    status === 422 &&
    Boolean(errorJson.errors) &&
    Object.keys(errorJson.errors ?? {}).some((k) => k.toLowerCase().includes("source"))
  );
}

/**
 * Creates or updates a subscriber in MailerLite via their v2 REST API (https://connect.mailerlite.com/api/subscribers).
 * Gracefully handles missing API keys during sandbox development or CI.
 */
export async function addSubscriberToMailerLite(
  input: MailerLiteSubscriberInput,
  locals?: App.Locals
): Promise<MailerLiteResult> {
  const normEmail = (input.email || "").trim().toLowerCase();
  const normName = (input.name || "").trim();
  const apiKey = getEnv("MAILERLITE_API_KEY", locals).trim();
  const initialGroup = (input.groupId || getEnv("MAILERLITE_GROUP_ID", locals)).trim();
  let targetGroup = await resolveTargetGroupFromSheet(input, initialGroup, locals);

  if (!normEmail) {
    return {
      success: false,
      mode: "disabled",
      error: "Missing required email address",
    };
  }

  if (!apiKey || apiKey === "DEMO" || apiKey.startsWith("demo_")) {
    if (import.meta.env.DEV) {
      console.log(
        `[MailerLite Sandbox] Added subscriber: "${normEmail}" (${normName || "No Name"}) via source "${input.source || "Website"}"`
      );
    }
    return {
      success: true,
      mode: "demo",
      subscriberId: `demo_sub_${Date.now()}`,
      message: "Demo subscriber simulated successfully (No MAILERLITE_API_KEY set)",
    };
  }

  targetGroup = await discoverMailerLiteGroupId(apiKey, targetGroup);
  const { payload, fields } = buildSubscriberPayload({
    email: normEmail,
    name: normName,
    source: input.source,
    targetGroup,
  });

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);
    const res = await postSubscriberJson(apiKey, payload, controller.signal);
    clearTimeout(timeout);

    if (res.ok) {
      const data = (await res.json()) as { data?: { id?: string } };
      return {
        success: true,
        mode: "live",
        subscriberId: data?.data?.id,
        message: "Successfully subscribed to MailerLite",
      };
    }

    if (res.status === 401) {
      const classicResult = await tryClassicMailerLiteFallback({
        apiKey,
        email: normEmail,
        name: normName,
        targetGroup,
        fields,
      });
      if (classicResult) return classicResult;
    }

    const errorJson = (await res.json().catch(() => ({}))) as MailerLiteErrorPayload;
    if (isMissingSourceFieldError(res.status, errorJson)) {
      const recovered = await retrySourceFieldCreation(apiKey, payload, fields);
      if (recovered) return recovered;
    }

    const errorMsg = formatMailerLiteError(res.status, errorJson);
    if (
      (res.status === 422 || res.status === 409) &&
      /(already.*(exists|subscribed|taken|added)|email.*taken|member.*already)/i.test(errorMsg)
    ) {
      return {
        success: true,
        mode: "live",
        message: "Subscriber already in MailerLite audience",
      };
    }

    console.warn(`[MailerLite Warning] HTTP ${res.status}: ${errorMsg}`);
    return { success: false, mode: "live", error: errorMsg };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn(`[MailerLite Error] Connection error: ${message}`);
    return { success: false, mode: "live", error: message };
  }
}
