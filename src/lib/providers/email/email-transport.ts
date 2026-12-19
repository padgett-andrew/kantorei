import type { Singer } from "../../../types/portal";
import type { PortalConfig } from "../../../types/public";
import { getEnv } from "../../env";

export interface EmailSendResult {
  delivered: boolean;
  sandboxMode: boolean;
  recipients: string[];
  note?: string;
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function extractEmails(...sources: (string | undefined | null)[]): string[] {
  const result: string[] = [];
  for (const src of sources) {
    if (!src) continue;
    const items = src.split(/[,;\s\n]+/);
    for (const item of items) {
      const trimmed = item.trim().toLowerCase();
      if (trimmed.includes("@") && !result.includes(trimmed)) {
        result.push(trimmed);
      }
    }
  }
  return result;
}

export function resolveResendConfig(
  config: PortalConfig | undefined,
  locals: App.Locals | undefined,
  defaultFrom: string
): { apiKey: string; fromEmail: string; sandboxOverride: string } {
  const apiKey = getEnv("RESEND_API_KEY", locals).trim();
  let fromEmail = getEnv("PORTAL_FROM_EMAIL", locals);
  let sandboxOverride = getEnv("SANDBOX_OVERRIDE_EMAIL", locals);

  if (config) {
    if (!fromEmail) {
      const sheetFrom = config.Portal_From_Email || config.PORTAL_FROM_EMAIL;
      if (typeof sheetFrom === "string" && sheetFrom.trim()) {
        fromEmail = sheetFrom.trim();
      }
    }
    if (!sandboxOverride) {
      const sheetSandbox = config.Sandbox_Override_Email || config.SANDBOX_OVERRIDE_EMAIL;
      if (typeof sheetSandbox === "string" && sheetSandbox.trim()) {
        sandboxOverride = sheetSandbox.trim();
      }
    }
  }

  return {
    apiKey,
    fromEmail: fromEmail || defaultFrom,
    sandboxOverride,
  };
}

export function resolveAbsenceRecipients(params: {
  sectionLeaders: Singer[];
  admins?: Singer[];
  config: PortalConfig;
  locals?: App.Locals;
}): {
  intendedRecipients: string[];
  finalTo: string[];
  fromEmail: string;
  apiKey?: string;
  useSandboxRouting: boolean;
} {
  const { sectionLeaders, admins = [], config, locals } = params;
  const { apiKey, fromEmail, sandboxOverride } = resolveResendConfig(
    config,
    locals,
    "Kantorei Portal <onboarding@resend.dev>"
  );
  const envAdminEmails = getEnv("ABSENCE_NOTIFICATION_EMAILS", locals);

  // Collect configured admin emails across config tab and env
  const configAdminSources = [
    config.Conductor_Email,
    config.Associate_Director_Email,
    config.Associate_Conductor_Email,
    config.Manager_Email,
    config.Attendance_Admin_Emails,
    config.Absence_Notification_Emails,
    config.Additional_Admin_Emails,
    envAdminEmails,
  ];

  // Also collect any custom email keys added to the Google Sheet Config tab
  for (const [key, val] of Object.entries(config)) {
    if (
      typeof val === "string" &&
      /(admin|director|conductor|attendance|absence).*email/i.test(key)
    ) {
      configAdminSources.push(val);
    }
  }

  // If configured to notify all active Roster Admins
  const notifyAllAdmins = /^(true|1|yes)$/i.test(config.Notify_All_Admins_On_Absence || "");
  const rosterAdminEmails = notifyAllAdmins ? admins.map((a) => a.email) : [];

  const intendedRecipients = Array.from(
    new Set([
      ...sectionLeaders.map((s) => s.email.trim().toLowerCase()),
      ...extractEmails(...configAdminSources),
      ...extractEmails(...rosterAdminEmails),
    ])
  ).filter(Boolean);

  const isOnboardingFrom = fromEmail.toLowerCase().includes("onboarding@resend.dev");
  const useSandboxRouting = Boolean(sandboxOverride) || isOnboardingFrom;
  const finalTo = useSandboxRouting
    ? [sandboxOverride || intendedRecipients[0] || "delivered@resend.dev"]
    : intendedRecipients;

  return { intendedRecipients, finalTo, fromEmail, apiKey, useSandboxRouting };
}

const PLACEHOLDER_RESEND_KEY_RE = /^re_123456789$/;

export function isUnconfiguredResendKey(apiKey?: string): boolean {
  return !apiKey || PLACEHOLDER_RESEND_KEY_RE.test(apiKey);
}

export async function sendResendMail(params: {
  apiKey?: string;
  fromEmail: string;
  finalTo: string[];
  intendedRecipients: string[];
  useSandboxRouting: boolean;
  subject: string;
  html: string;
}): Promise<EmailSendResult> {
  const { apiKey, fromEmail, finalTo, intendedRecipients, useSandboxRouting, subject, html } =
    params;

  if (isUnconfiguredResendKey(apiKey)) {
    console.info(
      `[Email Sandbox Preview] To: ${intendedRecipients.join(", ")} | Subject: ${subject}`
    );
    return {
      delivered: false,
      sandboxMode: true,
      recipients: intendedRecipients,
      note: "RESEND_API_KEY not configured; logged notification in sandbox mode.",
    };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(8_000),
      body: JSON.stringify({
        from: fromEmail,
        to: finalTo,
        subject,
        html,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error("[Resend Error]", res.status, errText);
      return {
        delivered: false,
        sandboxMode: useSandboxRouting,
        recipients: intendedRecipients,
        note: `Resend HTTP ${res.status}`,
      };
    }

    return {
      delivered: true,
      sandboxMode: useSandboxRouting,
      recipients: intendedRecipients,
    };
  } catch (err) {
    console.error("[Resend Fetch Error]", err);
    return {
      delivered: false,
      sandboxMode: useSandboxRouting,
      recipients: intendedRecipients,
      note: "Network error contacting Resend",
    };
  }
}
