import { formatEventDate } from "../../../lib/domain/utils";
import { fetchWithTimeout } from "../../../lib/fetch-with-timeout";
import { enqueueOfflineMutation } from "../../../lib/offline-queue";
import type { AbsenceRecord } from "../../../types/schedule";
import type { AbsenceFeedback } from "./constants";

function isNetworkDropError(err: unknown): boolean {
  return (
    err instanceof TypeError ||
    (err instanceof Error && err.name === "TimeoutError") ||
    (typeof navigator !== "undefined" && !navigator.onLine)
  );
}

export interface SubmitAbsenceParams {
  eventId: string;
  eventDate: string;
  eventTitle: string;
  reason: string;
  status: "Absent" | "Late";
  singerName: string;
  singerEmail: string;
  voicePart: AbsenceRecord["voicePart"];
  recipientSummary: string;
}

export interface SubmitAbsenceResult {
  record?: AbsenceRecord;
  feedback: AbsenceFeedback;
}

export async function submitAbsenceNotice(
  params: SubmitAbsenceParams
): Promise<SubmitAbsenceResult> {
  const {
    eventId,
    eventDate,
    eventTitle,
    reason,
    status,
    singerName,
    singerEmail,
    voicePart,
    recipientSummary,
  } = params;

  const makeOfflineResult = (): SubmitAbsenceResult => {
    const optimisticRecord: AbsenceRecord = {
      timestamp: new Date().toISOString(),
      eventId,
      date: eventDate,
      singerName,
      singerEmail,
      voicePart,
      reason,
      submittedBy: "Self",
      status,
    };
    enqueueOfflineMutation({
      url: "/api/absences",
      method: "POST",
      body: { eventId, reason, status },
      label: `${status} notice for ${eventTitle || eventDate}`,
    });
    return {
      record: optimisticRecord,
      feedback: {
        type: "success",
        text: `Notice saved offline on your device. It will automatically transmit to ${recipientSummary} as soon as your phone reconnects.`,
      },
    };
  };

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return makeOfflineResult();
  }

  try {
    const res = await fetchWithTimeout(
      "/api/absences",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, reason, status }),
      },
      4000
    );

    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      absence?: AbsenceRecord;
      recipients?: { summaryText: string; formattedList: string[] };
    };

    if (!res.ok || !data.absence) {
      return {
        feedback: {
          type: "error",
          text: data.error ?? "Unable to submit notice right now.",
        },
      };
    }

    const isLate = data.absence.status === "Late";
    const recipientMsg = data.recipients?.summaryText || recipientSummary;
    return {
      record: data.absence,
      feedback: {
        type: "success",
        text: isLate
          ? `Late notice recorded for ${formatEventDate(data.absence.date)}. ${recipientMsg} have been notified.`
          : `Absence recorded for ${formatEventDate(data.absence.date)}. ${recipientMsg} have been notified.`,
      },
    };
  } catch (err) {
    if (isNetworkDropError(err)) {
      return makeOfflineResult();
    }
    return { feedback: { type: "error", text: "Network error submitting notice." } };
  }
}

export async function withdrawAbsenceNotice(
  eventId: string,
  date: string
): Promise<AbsenceFeedback> {
  const queueOffline = (): AbsenceFeedback => {
    enqueueOfflineMutation({
      url: "/api/absences",
      method: "DELETE",
      body: { eventId },
      label: `Withdraw notice for ${date}`,
    });
    return {
      type: "success",
      text: "Withdrawal saved offline. It will automatically transmit to your section leader when connection returns.",
    };
  };

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return queueOffline();
  }

  try {
    const res = await fetchWithTimeout(
      "/api/absences",
      {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId }),
      },
      4000
    );

    const data = (await res.json()) as {
      error?: string;
      skippedEmailBecausePastDate?: boolean;
    };

    if (!res.ok) {
      return { type: "error", text: data.error ?? "Failed to withdraw notice." };
    }

    return {
      type: "success",
      text: data.skippedEmailBecausePastDate
        ? `Your notice for ${formatEventDate(date)} has been withdrawn. (No email was sent since this call date has passed).`
        : `Your notice for ${formatEventDate(date)} has been withdrawn. Section leadership has been updated.`,
    };
  } catch (err) {
    if (isNetworkDropError(err)) {
      return queueOffline();
    }
    return { type: "error", text: "Network error clearing record." };
  }
}
