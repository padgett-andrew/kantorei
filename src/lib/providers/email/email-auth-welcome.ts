import type { PortalConfig } from "../../../types/public";
import { escapeHtml, isUnconfiguredResendKey, resolveResendConfig } from "./email-transport";

export async function sendLoginOtpEmail(params: {
  toEmail: string;
  singerName: string;
  code: string;
  choirName: string;
  config?: PortalConfig;
  locals?: App.Locals;
}): Promise<{ delivered: boolean; devPreviewCode?: string }> {
  const { toEmail, singerName, code, choirName, config, locals } = params;
  const { apiKey, fromEmail, sandboxOverride } = resolveResendConfig(
    config,
    locals,
    "Kantorei Portal <onboarding@resend.dev>"
  );
  const isOnboardingFrom = fromEmail.toLowerCase().includes("onboarding@resend.dev");

  if (isUnconfiguredResendKey(apiKey)) {
    console.info(`[OTP Login Code for ${toEmail}]: ${code}`);
    return {
      delivered: false,
      devPreviewCode: import.meta.env.DEV ? code : undefined,
    };
  }

  const finalTo = sandboxOverride ? sandboxOverride.trim() : toEmail;
  const isRedirected =
    Boolean(sandboxOverride) && sandboxOverride.trim().toLowerCase() !== toEmail.toLowerCase();

  const sandboxBanner = isRedirected
    ? `<div style="background:#fef3c7;border:1px solid #f59e0b;padding:10px 14px;border-radius:8px;margin-bottom:14px;font-size:12px;color:#92400e;">
        <strong>Sandbox Routing Active:</strong> Login code requested for <code>${escapeHtml(toEmail)}</code>
      </div>`
    : "";

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:480px;margin:0 auto;color:#18181b;">
      ${sandboxBanner}
      <div style="background:#101b33;color:#fcfbf8;padding:20px 24px;border-radius:12px 12px 0 0;">
        <p style="margin:0;font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#b16437;">${escapeHtml(choirName)} Singer Portal</p>
        <h2 style="margin:6px 0 0;font-size:20px;">Your 6-Digit Sign-In Code</h2>
      </div>
      <div style="border:1px solid #e4e4e7;border-top:none;padding:24px;border-radius:0 0 12px 12px;background:#ffffff;">
        <p style="margin:0 0 16px;">Hi ${escapeHtml(singerName.split(" ")[0] || "Singer")},</p>
        <p style="margin:0 0 16px;">Enter this code to sign in to the ${escapeHtml(choirName)} Singer Portal. It expires in 10 minutes:</p>
        <div style="font-size:32px;font-weight:700;letter-spacing:0.25em;text-align:center;background:#f5f2eb;color:#101b33;padding:16px;border-radius:10px;margin:0 0 16px;">
          ${escapeHtml(code)}
        </div>
        <p style="margin:0;font-size:13px;color:#71717a;">If you didn't request this code, you can safely ignore this email.</p>
      </div>
    </div>
  `;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [finalTo],
        subject: `${code} is your ${choirName} Singer Portal code`,
        html,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error("[Resend OTP Error]", res.status, errText);
      if (isOnboardingFrom && !sandboxOverride) {
        console.warn(
          "[Resend Hint] With onboarding@resend.dev, set SANDBOX_OVERRIDE_EMAIL in .env to your Resend account email."
        );
      }
      return {
        delivered: false,
        devPreviewCode: import.meta.env.DEV ? code : undefined,
      };
    }

    return { delivered: true };
  } catch (err) {
    console.error("[Resend OTP Fetch Error]", err);
    return {
      delivered: false,
      devPreviewCode: import.meta.env.DEV ? code : undefined,
    };
  }
}
