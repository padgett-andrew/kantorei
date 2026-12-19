import { AlertCircle, CheckCircle2, Send, Users } from "lucide-react";
import type React from "react";
import { formatEventDate } from "../../../lib/domain/utils";
import type { AbsenceRecord, ScheduleEvent } from "../../../types/schedule";
import {
  ABSENCE_OPTIONS,
  type AbsenceFeedback,
  type AbsenceRecipientsSummary,
  LATE_OPTIONS,
} from "./constants";

interface Props {
  upcomingEvents: ScheduleEvent[];
  selectedEventId: string;
  onSelectEventId: (eventId: string) => void;
  statusType: "Absent" | "Late";
  onStatusTypeChange: (nextType: "Absent" | "Late") => void;
  reason: string;
  onReasonChange: (nextReason: string) => void;
  activeRecordMap: Map<string, AbsenceRecord>;
  existingForSelected?: AbsenceRecord;
  recipientsInfo: AbsenceRecipientsSummary;
  feedback: AbsenceFeedback | null;
  submitting: boolean;
  onSubmit: (e: React.SyntheticEvent<HTMLFormElement>) => void;
}

export default function AbsenceFormCard({
  upcomingEvents,
  selectedEventId,
  onSelectEventId,
  statusType,
  onStatusTypeChange,
  reason,
  onReasonChange,
  activeRecordMap,
  existingForSelected,
  recipientsInfo,
  feedback,
  submitting,
  onSubmit,
}: Props) {
  return (
    <div className="rounded-sm border border-stone-200/90 bg-white p-6 sm:p-7">
      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-copper-600">
        Attendance Notice
      </p>
      <h2 className="mt-1 font-editorial text-2xl font-normal text-navy-950 sm:text-3xl">
        Report Absence or Late Arrival
      </h2>
      <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
        Submitting notifies {recipientsInfo.summaryText} automatically.
      </p>

      <div aria-live="polite">
        {feedback && (
          <div
            role={feedback.type === "error" ? "alert" : "status"}
            className={`mt-5 flex items-start gap-2.5 rounded-sm border-l-2 p-3.5 text-sm ${
              feedback.type === "success"
                ? "border-copper-600 bg-[#FAF7F2] text-navy-950"
                : "border-[#84372d] bg-[#f7ebe8] text-[#84372d]"
            }`}
          >
            {feedback.type === "success" ? (
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-copper-600"
                aria-hidden="true"
              />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#84372d]" aria-hidden="true" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}
      </div>

      <form onSubmit={onSubmit} className="mt-6 space-y-5">
        {/* 2-mode toggle: Full Absence vs Running Late */}
        <div>
          <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-600">
            Notice Type
          </label>
          <div className="grid grid-cols-2 gap-1 rounded-sm bg-[#f5efe8] p-1">
            <button
              type="button"
              onClick={() => onStatusTypeChange("Absent")}
              className={`min-h-[44px] sm:min-h-[38px] cursor-pointer rounded-sm py-2 text-xs font-semibold uppercase tracking-[0.12em] transition ${
                statusType === "Absent"
                  ? "bg-navy-950 text-white"
                  : "text-stone-600 hover:text-navy-950"
              }`}
            >
              Full Absence
            </button>
            <button
              type="button"
              onClick={() => onStatusTypeChange("Late")}
              className={`min-h-[44px] sm:min-h-[38px] cursor-pointer rounded-sm py-2 text-xs font-semibold uppercase tracking-[0.12em] transition ${
                statusType === "Late"
                  ? "bg-copper-600 text-white"
                  : "text-stone-600 hover:text-navy-950"
              }`}
            >
              Running Late
            </button>
          </div>
        </div>

        <div>
          <label
            htmlFor="absence-event"
            className="block text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-600"
          >
            Rehearsal or Performance Call
          </label>
          <select
            id="absence-event"
            value={selectedEventId}
            onChange={(e) => onSelectEventId(e.target.value)}
            className="mt-1.5 min-h-[44px] w-full rounded-sm border border-stone-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-navy-950 focus:border-navy-950 focus:outline-none focus:ring-2 focus:ring-navy-950/25"
          >
            {upcomingEvents.map((ev) => {
              const existingRecord = activeRecordMap.get(ev.eventId);
              return (
                <option key={ev.eventId} value={ev.eventId}>
                  {formatEventDate(ev.date)} — {ev.title} ({ev.type})
                  {existingRecord
                    ? existingRecord.status === "Late"
                      ? " · Marked Running Late"
                      : " · Marked Absent"
                    : ""}
                </option>
              );
            })}
          </select>
        </div>

        {existingForSelected && (
          <div className="rounded-sm border-l-2 border-copper-500 bg-[#f9efe8]/75 px-3.5 py-2.5 text-xs leading-relaxed text-navy-950">
            You currently have a{" "}
            {existingForSelected.status === "Late" ? "running-late" : "absence"} notice on file for
            this date (
            <em className="text-stone-700">&ldquo;{existingForSelected.reason}&rdquo;</em>).
            Submitting below will update your existing entry.
          </div>
        )}

        <div>
          <div className="flex items-center justify-between">
            <label
              htmlFor="absence-reason"
              className="block text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-600"
            >
              {statusType === "Late" ? "Estimated Arrival / Note" : "Reason / Note"}{" "}
              <span className="font-normal lowercase tracking-normal text-stone-400">
                (optional)
              </span>
            </label>
            <span className="text-[10px] uppercase tracking-[0.14em] text-stone-400">
              Quick Select
            </span>
          </div>

          {/* Quick Reason Chips */}
          <div className="mt-2 mb-2.5 flex flex-wrap gap-1.5">
            {(statusType === "Late" ? LATE_OPTIONS : ABSENCE_OPTIONS).map((chip) => {
              const isSelected = reason === chip.text;
              return (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => onReasonChange(chip.text)}
                  className={`min-h-[44px] sm:min-h-[32px] cursor-pointer rounded-sm px-3 py-2 sm:px-2.5 sm:py-1 text-xs transition ${
                    isSelected
                      ? "bg-navy-950 font-medium text-white"
                      : "bg-[#f5efe8] text-stone-700 hover:bg-stone-200/70 hover:text-navy-950"
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          <textarea
            id="absence-reason"
            rows={2}
            value={reason}
            onChange={(e) => onReasonChange(e.target.value)}
            placeholder={
              statusType === "Late"
                ? "e.g. ETA 7:25 PM, traffic delay on I-94"
                : "Select a quick note above or enter details…"
            }
            className="w-full rounded-sm border border-stone-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-navy-950 focus:border-navy-950 focus:outline-none focus:ring-2 focus:ring-navy-950/25"
          />
        </div>

        {/* Who Will Be Notified Card */}
        <div className="rounded-sm bg-[#f5efe8]/80 p-3 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-navy-950">
            <Users className="h-3.5 w-3.5 text-copper-600" />
            <span>Who will be notified</span>
          </div>
          <ul className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-stone-600">
            {recipientsInfo.formattedList.map((item, idx) => (
              <li key={idx} className="flex items-start gap-1.5">
                <span className="font-bold text-copper-600" aria-hidden="true">
                  •
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <button
          type="submit"
          disabled={submitting || upcomingEvents.length === 0}
          className={`flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-sm px-5 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-white transition disabled:opacity-60 ${
            statusType === "Late"
              ? "bg-copper-600 hover:bg-copper-700"
              : "bg-navy-950 hover:bg-navy-900"
          }`}
        >
          <Send className="h-3.5 w-3.5" />
          {submitting
            ? "Recording Notice…"
            : existingForSelected
              ? statusType === "Late"
                ? "Update Late Notice"
                : "Update Absence Notice"
              : statusType === "Late"
                ? "Submit Late Notice"
                : "Submit Absence Notice"}
        </button>
      </form>
    </div>
  );
}
