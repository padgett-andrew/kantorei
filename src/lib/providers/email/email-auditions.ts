import { formatVoicePartLabel, type VoicePart } from "../../../types/portal";
import type { PortalConfig } from "../../../types/public";
import { getEnvironmentMode, isSandboxSheetMode } from "../../env";
import { escapeHtml, isUnconfiguredResendKey, resolveResendConfig } from "./email-transport";

export interface AuditionEmailInput {
  name: string;
  email: string;
  phone: string;
  voicePart: VoicePart;
  preparedSelection: string;
  experience: string;
  config: PortalConfig;
  locals?: App.Locals;
}

export interface AuditionEmailResult {
  delivered: boolean;
  sandboxMode: boolean;
  applicantConfirmationSent: boolean;
  error?: string;
}

export async function sendAuditionSubmissionEmail(
  input: AuditionEmailInput
): Promise<AuditionEmailResult> {
  const { name, email, phone, voicePart, preparedSelection, experience, config, locals } = input;
  const choirName = config.Choir_Name || "Kantorei";
  const conductorEmail =
    config.Conductor_Email || config.Contact_Email || "adam.reinwald@kantorei.net";

  const {
    apiKey: resendApiKey,
    fromEmail,
    sandboxOverride,
  } = resolveResendConfig(config, locals, "Kantorei Portal <onboarding@resend.dev>");

  if (isUnconfiguredResendKey(resendApiKey)) {
    if (isSandboxSheetMode(locals) || getEnvironmentMode(locals) !== "production") {
      console.info(
        `[Audition Email Sandbox] Applicant: ${name} (${voicePart}) -> ${conductorEmail}`
      );
      return {
        delivered: false,
        sandboxMode: true,
        applicantConfirmationSent: false,
      };
    }
    console.error("[Audition Email] RESEND_API_KEY is not configured in production.");
    return {
      delivered: false,
      sandboxMode: false,
      applicantConfirmationSent: false,
      error: "Email delivery service is not configured.",
    };
  }

  const isOnboardingFrom = fromEmail.toLowerCase().includes("onboarding@resend.dev");
  const destination = isOnboardingFrom ? sandboxOverride || "delivered@resend.dev" : conductorEmail;

  const safeName = escapeHtml(name);
  const safeEmail = escapeHtml(email);
  const safePhone = escapeHtml(phone);
  const safeVoicePart = escapeHtml(formatVoicePartLabel(voicePart));
  const safePreparedSelection = escapeHtml(preparedSelection);
  const safeExperience = escapeHtml(experience);
  const safeChoirName = escapeHtml(choirName);

  const sandboxNotice = isOnboardingFrom
    ? `<div style="background:#fef3c7;border:1px solid #f59e0b;padding:10px 14px;border-radius:6px;margin-bottom:14px;font-size:12px;color:#92400e;">
        <strong>Sandbox Routing Active:</strong> Intended recipient: <code>${escapeHtml(conductorEmail)}</code>
       </div>`
    : "";

  const safeSubjectChoir = choirName.replace(/[\r\n]+/g, " ").trim();
  const safeSubjectName = name.replace(/[\r\n]+/g, " ").trim();

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(8_000),
    body: JSON.stringify({
      from: fromEmail,
      to: [destination],
      reply_to: email,
      subject: `[${safeSubjectChoir} Audition] ${safeSubjectName} (${voicePart})`,
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #1e293b;">
          ${sandboxNotice}
          <h2 style="color: #0f172a; border-bottom: 2px solid #e2e8f0; padding-bottom: 8px;">
            New Audition Inquiry for ${safeChoirName}
          </h2>
          <table style="width: 100%; border-collapse: collapse; margin-top: 16px;">
            <tr><td style="padding: 6px 0; font-weight: bold; width: 140px;">Applicant:</td><td>${safeName}</td></tr>
            <tr><td style="padding: 6px 0; font-weight: bold;">Email:</td><td><a href="mailto:${safeEmail}">${safeEmail}</a></td></tr>
            <tr><td style="padding: 6px 0; font-weight: bold;">Phone:</td><td>${safePhone}</td></tr>
            <tr><td style="padding: 6px 0; font-weight: bold;">Voice Part:</td><td><strong style="color: #b45309;">${safeVoicePart}</strong></td></tr>
            <tr><td style="padding: 6px 0; font-weight: bold;">Prepared Solo:</td><td>${safePreparedSelection}</td></tr>
          </table>
          <div style="margin-top: 20px; padding: 14px; background-color: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0;">
            <strong style="display: block; margin-bottom: 6px;">Choral Background & Experience:</strong>
            <p style="margin: 0; white-space: pre-wrap; font-size: 14px; line-height: 1.5;">${safeExperience}</p>
          </div>
          <p style="margin-top: 24px; font-size: 12px; color: #94a3b8;">
            Submitted online via the ${safeChoirName} Audition form. You can reply directly to this email to contact the applicant.
          </p>
        </div>
      `,
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    console.error(`[Audition Email] Resend HTTP ${res.status}:`, errBody.slice(0, 300));
    return {
      delivered: false,
      sandboxMode: false,
      applicantConfirmationSent: false,
      error: `Email delivery failed (HTTP ${res.status}).`,
    };
  }

  return {
    delivered: true,
    sandboxMode: isOnboardingFrom,
    applicantConfirmationSent: false,
  };
}
