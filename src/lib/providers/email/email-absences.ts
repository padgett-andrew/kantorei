import type { Singer } from "../../../types/portal";
import type { PortalConfig } from "../../../types/public";
import type { AbsenceRecord, ScheduleEvent } from "../../../types/schedule";
import { formatEventDate } from "../../domain/utils";
import {
  type EmailSendResult,
  escapeHtml,
  resolveAbsenceRecipients,
  sendResendMail,
} from "./email-transport";

export async function sendAbsenceAlertEmail(params: {
  absence: AbsenceRecord;
  event?: ScheduleEvent;
  sectionGroup: string;
  sectionLeaders: Singer[];
  admins?: Singer[];
  config: PortalConfig;
  sectionAbsenceCount: number;
  sectionLateCount?: number;
  locals?: App.Locals;
}): Promise<EmailSendResult> {
  const {
    absence,
    event,
    sectionGroup,
    sectionLeaders,
    admins = [],
    config,
    sectionAbsenceCount,
    sectionLateCount = 0,
    locals,
  } = params;

  const { intendedRecipients, finalTo, fromEmail, apiKey, useSandboxRouting } =
    resolveAbsenceRecipients({ sectionLeaders, admins, config, locals });

  const isLate = absence.status === "Late";
  const pluralSection = !sectionGroup
    ? "Ensemble"
    : sectionGroup === "Bass"
      ? "Basses"
      : `${sectionGroup}s`;
  const formattedDate = formatEventDate(absence.date);
  const eventTitle = event ? `${event.title} (${event.time})` : formattedDate;
  const partTag = absence.voicePart ? ` (${absence.voicePart})` : "";

  const subject = isLate
    ? `[${config.Choir_Name || "Kantorei"} Running Late] ${absence.singerName}${partTag} — ${formattedDate}`
    : `[${config.Choir_Name || "Kantorei"} Absence] ${absence.singerName}${partTag} — ${formattedDate}`;

  const headerBannerLabel = isLate ? "Running Late Notification" : "Rehearsal Absence Notification";
  const headerSubtitleColor = isLate ? "#fcd34d" : "#dbb46e";
  const statusLabel = isLate ? "Running Late" : "Absent";
  const reasonLabel = isLate ? "ETA / Note" : "Reason";

  const headcountText = isLate
    ? `${sectionAbsenceCount} absent, ${sectionLateCount} running late (${escapeHtml(pluralSection)}) for ${escapeHtml(absence.date)}.`
    : `${sectionAbsenceCount} ${escapeHtml(pluralSection)} now marked absent${sectionLateCount > 0 ? ` (${sectionLateCount} running late)` : ""} for ${escapeHtml(absence.date)}.`;

  const sandboxBannerHtml = useSandboxRouting
    ? `<div style="background:#fef3c7;border:1px solid #f59e0b;padding:12px 16px;border-radius:8px;margin-bottom:18px;font-size:13px;color:#92400e;">
        <strong>Sandbox Routing Safeguard Active:</strong> Intended recipients:
        <code>${escapeHtml(intendedRecipients.join(", ") || "None configured")}</code>
      </div>`
    : "";

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:560px;margin:0 auto;color:#18181b;">
      ${sandboxBannerHtml}
      <div style="background:#101b33;color:#fcfbf8;padding:20px 24px;border-radius:12px 12px 0 0;">
        <p style="margin:0;font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:${headerSubtitleColor};">${headerBannerLabel}</p>
        <h2 style="margin:6px 0 0;font-size:20px;">${escapeHtml(absence.singerName)} (${escapeHtml(absence.voicePart)})</h2>
      </div>
      <div style="border:1px solid #e4e4e7;border-top:none;padding:20px 24px;border-radius:0 0 12px 12px;background:#ffffff;">
        <p style="margin:0 0 12px;"><strong>Event:</strong> ${escapeHtml(eventTitle)}</p>
        <p style="margin:0 0 12px;"><strong>Date:</strong> ${escapeHtml(formattedDate)}</p>
        <p style="margin:0 0 12px;"><strong>Status:</strong> ${escapeHtml(statusLabel)}</p>
        <p style="margin:0 0 12px;"><strong>${reasonLabel}:</strong> ${escapeHtml(absence.reason || (isLate ? "Running late" : "No reason provided"))}</p>
        <p style="margin:0 0 16px;"><strong>Submitted By:</strong> ${escapeHtml(absence.submittedBy)}</p>
        <div style="background:#f4f4f5;padding:12px 16px;border-radius:8px;font-size:14px;">
          <strong>Section Headcount Alert:</strong> ${headcountText}
        </div>
      </div>
    </div>
  `;

  return sendResendMail({
    apiKey,
    fromEmail,
    finalTo,
    intendedRecipients,
    useSandboxRouting,
    subject,
    html,
  });
}

export async function sendAbsenceRescindedEmail(params: {
  absence: AbsenceRecord;
  event?: ScheduleEvent;
  sectionGroup: string;
  sectionLeaders: Singer[];
  admins?: Singer[];
  config: PortalConfig;
  sectionAbsenceCount: number;
  sectionLateCount?: number;
  rescindedBy: string;
  locals?: App.Locals;
}): Promise<EmailSendResult> {
  const {
    absence,
    event,
    sectionGroup,
    sectionLeaders,
    admins = [],
    config,
    sectionAbsenceCount,
    sectionLateCount = 0,
    rescindedBy,
    locals,
  } = params;

  const { intendedRecipients, finalTo, fromEmail, apiKey, useSandboxRouting } =
    resolveAbsenceRecipients({ sectionLeaders, admins, config, locals });

  const wasLate = absence.status === "Late";
  const pluralSection = !sectionGroup
    ? "Ensemble"
    : sectionGroup === "Bass"
      ? "Basses"
      : `${sectionGroup}s`;
  const formattedDate = formatEventDate(absence.date);
  const eventTitle = event ? `${event.title} (${event.time})` : formattedDate;
  const partTag = absence.voicePart ? ` (${absence.voicePart})` : "";

  const noticeTypeLabel = wasLate ? "Running Late Notice" : "Absence";
  const subject = `[${config.Choir_Name || "Kantorei"} ${noticeTypeLabel} Withdrawn] ${absence.singerName}${partTag} — ${formattedDate}`;

  const bannerText = wasLate
    ? "Running Late Withdrawn · On Time"
    : "Absence Withdrawn · Attending Call";

  const statusText = wasLate ? "Cleared · Arriving on Time for Call" : "Cleared · Attending Call";

  const sandboxBannerHtml = useSandboxRouting
    ? `<div style="background:#fef3c7;border:1px solid #f59e0b;padding:12px 16px;border-radius:8px;margin-bottom:18px;font-size:13px;color:#92400e;">
        <strong>Sandbox Routing Safeguard Active:</strong> Intended recipients:
        <code>${escapeHtml(intendedRecipients.join(", ") || "None configured")}</code>
      </div>`
    : "";

  const headcountText = `${sectionAbsenceCount} absent${sectionLateCount > 0 ? `, ${sectionLateCount} running late` : ""} (${escapeHtml(pluralSection)}) for ${escapeHtml(absence.date)}.`;

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:560px;margin:0 auto;color:#18181b;">
      ${sandboxBannerHtml}
      <div style="background:#064e3b;color:#fcfbf8;padding:20px 24px;border-radius:12px 12px 0 0;">
        <p style="margin:0;font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#6ee7b7;">${escapeHtml(bannerText)}</p>
        <h2 style="margin:6px 0 0;font-size:20px;">${escapeHtml(absence.singerName)} (${escapeHtml(absence.voicePart)})</h2>
      </div>
      <div style="border:1px solid #e4e4e7;border-top:none;padding:20px 24px;border-radius:0 0 12px 12px;background:#ffffff;">
        <p style="margin:0 0 12px;"><strong>Event:</strong> ${escapeHtml(eventTitle)}</p>
        <p style="margin:0 0 12px;"><strong>Date:</strong> ${escapeHtml(formattedDate)}</p>
        <p style="margin:0 0 12px;"><strong>Status:</strong> <span style="color:#047857;font-weight:600;">${escapeHtml(statusText)}</span></p>
        <p style="margin:0 0 12px;"><strong>Withdrawn By:</strong> ${escapeHtml(rescindedBy)}</p>
        ${
          absence.reason
            ? `<p style="margin:0 0 16px;color:#71717a;font-size:13px;"><em>Prior notice note: ${escapeHtml(absence.reason)}</em></p>`
            : ""
        }
        <div style="background:#f0fdf4;border:1px solid #bbf7d0;padding:12px 16px;border-radius:8px;font-size:14px;color:#166534;">
          <strong>Updated Section Headcount:</strong> ${headcountText}
        </div>
      </div>
    </div>
  `;

  return sendResendMail({
    apiKey,
    fromEmail,
    finalTo,
    intendedRecipients,
    useSandboxRouting,
    subject,
    html,
  });
}
