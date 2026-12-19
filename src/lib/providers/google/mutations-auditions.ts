import type { VoicePart } from "../../../types/portal";
import type { AuditionSubmissionRecord } from "../../../types/public";
import { isSandboxSheetMode } from "../../env";
import { appendSheetValues, ensureSheetTab, isMissingSheetTabError } from "./client";
import { demoStore } from "./demo-store";

const AUDITIONS_HEADERS = [
  "Submission_ID",
  "Timestamp",
  "Name",
  "Email",
  "Phone",
  "Voice_Part",
  "Prepared_Selection",
  "Experience",
  "Status",
];

/**
 * Persists a public audition inquiry to the Choir Google Sheet `Auditions` tab using RAW mode
 * (with automatic spreadsheet formula-injection sanitization). Gracefully creates the tab with
 * headers if it has not been provisioned yet.
 */
export async function appendAuditionSubmission(params: {
  name: string;
  email: string;
  phone: string;
  voicePart: VoicePart;
  preparedSelection: string;
  experience: string;
  locals?: App.Locals;
}): Promise<AuditionSubmissionRecord> {
  const { name, email, phone, voicePart, preparedSelection, experience, locals } = params;
  const nowIso = new Date().toISOString();
  const record: AuditionSubmissionRecord = {
    id: `aud-${nowIso.slice(0, 10)}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: nowIso,
    name: name.trim(),
    email: email.trim().toLowerCase(),
    phone: phone.trim(),
    voicePart,
    preparedSelection: preparedSelection.trim(),
    experience: experience.trim(),
    status: "New",
  };

  if (isSandboxSheetMode(locals)) {
    demoStore.auditions.unshift(record);
    return record;
  }

  const rowValues = [
    record.id,
    record.timestamp,
    record.name,
    record.email,
    record.phone,
    record.voicePart,
    record.preparedSelection,
    record.experience,
    record.status,
  ];

  try {
    await appendSheetValues("Auditions!A:I", [rowValues], locals);
  } catch (err) {
    if (!isMissingSheetTabError(err)) {
      throw err;
    }
    await ensureSheetTab("Auditions", AUDITIONS_HEADERS, locals);
    await appendSheetValues("Auditions!A:I", [rowValues], locals);
  }

  return record;
}
