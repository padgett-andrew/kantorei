import { Check, Clock, Mail, MessageSquare, Phone, UserX, X } from "lucide-react";
import { useState } from "react";
import { voicePartBadgeColor } from "../../../lib/domain/utils";
import { inferSectionGroup, type Singer } from "../../../types/portal";
import type { AbsenceRecord, ScheduleEvent } from "../../../types/schedule";
import type { SeatingRow, SeatingSeat } from "../../../types/seating";

interface Props {
  seat: SeatingSeat;
  row: SeatingRow;
  event: ScheduleEvent;
  singer?: Singer;
  absenceRecord?: AbsenceRecord;
  onClose: () => void;
  onUpdateStatus: (
    target: Singer,
    status: "Present" | "Late" | "Absent",
    reason?: string
  ) => Promise<void>;
}

const PRESET_REASONS = [
  "Marked at roll call",
  "Running late (traffic / transit)",
  "Illness / vocal rest",
  "Work conflict",
  "Family obligation",
  "Unexcused",
];

export default function AttendancePopover({
  seat,
  row,
  event,
  singer,
  absenceRecord,
  onClose,
  onUpdateStatus,
}: Props) {
  const [customReason, setCustomReason] = useState(absenceRecord?.reason || "");
  const [busy, setBusy] = useState(false);

  const displayName = seat.singerName || singer?.name || seat.singerEmail || "Singer";
  const voicePart = seat.voicePart || singer?.voicePart || "B1";
  const badgeClass = voicePartBadgeColor(voicePart);

  const currentStatus: "Present" | "Late" | "Absent" =
    absenceRecord?.status === "Absent"
      ? "Absent"
      : absenceRecord?.status === "Late"
        ? "Late"
        : "Present";

  async function handleAction(status: "Present" | "Late" | "Absent") {
    if (!singer && seat.singerEmail) {
      const minimalSinger: Singer = {
        email: seat.singerEmail,
        name: displayName,
        voicePart,
        sectionGroup: inferSectionGroup(voicePart),
        role: "Singer",
        phone: "",
        active: true,
        status: "Active",
      };
      setBusy(true);
      try {
        await onUpdateStatus(minimalSinger, status, customReason);
        onClose();
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!singer) return;
    setBusy(true);
    try {
      await onUpdateStatus(singer, status, customReason);
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <button
        type="button"
        aria-label="Close attendance popover"
        tabIndex={-1}
        onClick={onClose}
        className="fixed inset-0 cursor-default"
      />
      <div className="relative z-10 w-full max-w-md rounded-sm border border-stone-300 bg-[#FAF7F2] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-stone-200/90 bg-white px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`rounded-sm border px-1.5 py-0.5 text-[10px] font-semibold ${badgeClass}`}
              >
                {voicePart}
              </span>
              <h3 className="font-editorial text-2xl font-normal text-navy-950">{displayName}</h3>
            </div>
            <p className="mt-0.5 text-xs text-stone-500">
              {row.name}, Seat #{seat.seatIndex} · {event.title} ({event.date})
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] cursor-pointer items-center justify-center rounded-sm text-stone-400 hover:bg-stone-100 hover:text-navy-950"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Existing Absence Notice */}
          {absenceRecord && absenceRecord.status !== "Cleared" && (
            <div className="rounded-sm border-l-2 border-copper-500 bg-[#f9efe8]/75 p-3 text-xs text-navy-950">
              <div className="flex items-center justify-between font-semibold">
                <span>Current Status: {absenceRecord.status}</span>
                <span className="text-[10px] font-normal text-stone-500">
                  Recorded by {absenceRecord.submittedBy}
                </span>
              </div>
              {absenceRecord.reason && (
                <p className="mt-1 italic text-stone-700">&ldquo;{absenceRecord.reason}&rdquo;</p>
              )}
            </div>
          )}

          {/* Attendance Action Buttons */}
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-stone-500">
              Roll Call Status
            </label>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleAction("Present")}
                className={`flex min-h-[56px] cursor-pointer flex-col items-center justify-center rounded-sm p-2.5 text-center transition ${
                  currentStatus === "Present"
                    ? "bg-navy-950 text-white"
                    : "bg-white text-stone-700 hover:bg-[#f5efe8]"
                }`}
              >
                <Check className="mb-1 h-4 w-4" />
                <span className="text-[11px] font-semibold uppercase tracking-wider">Present</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => handleAction("Late")}
                className={`flex min-h-[56px] cursor-pointer flex-col items-center justify-center rounded-sm p-2.5 text-center transition ${
                  currentStatus === "Late"
                    ? "bg-copper-600 text-white"
                    : "bg-white text-stone-700 hover:bg-[#f5efe8]"
                }`}
              >
                <Clock className="mb-1 h-4 w-4" />
                <span className="text-[11px] font-semibold uppercase tracking-wider">Late</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => handleAction("Absent")}
                className={`flex min-h-[56px] cursor-pointer flex-col items-center justify-center rounded-sm p-2.5 text-center transition ${
                  currentStatus === "Absent"
                    ? "bg-[#84372d] text-white"
                    : "bg-white text-stone-700 hover:bg-[#f5efe8]"
                }`}
              >
                <UserX className="mb-1 h-4 w-4" />
                <span className="text-[11px] font-semibold uppercase tracking-wider">Absent</span>
              </button>
            </div>
          </div>

          {/* Reason / Notes Input */}
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-stone-500">
              Note / Reason (Optional)
            </label>
            <input
              type="text"
              value={customReason}
              onChange={(e) => setCustomReason(e.target.value)}
              placeholder="e.g. Transit delay, vocal rest…"
              className="mt-1.5 min-h-[44px] sm:min-h-[38px] w-full rounded-sm border border-stone-300 bg-white px-3 py-2 text-base sm:text-xs text-navy-950 focus:border-navy-950 focus:outline-none focus:ring-2 focus:ring-navy-950/25"
            />

            <div className="mt-2 flex flex-wrap gap-1.5">
              {PRESET_REASONS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => setCustomReason(reason)}
                  className="min-h-[44px] sm:min-h-[30px] cursor-pointer rounded-sm bg-white px-2.5 py-1.5 sm:px-2 sm:py-0.5 text-[11px] text-stone-600 hover:bg-[#f5efe8] hover:text-navy-950"
                >
                  {reason}
                </button>
              ))}
            </div>
          </div>

          {/* Direct Contact Links */}
          {singer && (singer.phone || singer.email) && (
            <div className="border-t border-stone-200/80 pt-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-stone-500">
                Direct Contact
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {singer.phone && (
                  <>
                    <a
                      href={`tel:${singer.phone}`}
                      className="inline-flex min-h-[44px] sm:min-h-[32px] items-center gap-1.5 rounded-sm bg-white px-3 py-1.5 sm:px-2.5 sm:py-1 text-xs font-medium text-navy-950 hover:bg-[#f5efe8]"
                    >
                      <Phone className="h-3 w-3 text-copper-600" />
                      Call {singer.phone}
                    </a>
                    <a
                      href={`sms:${singer.phone}`}
                      className="inline-flex min-h-[44px] sm:min-h-[32px] items-center gap-1.5 rounded-sm bg-white px-3 py-1.5 sm:px-2.5 sm:py-1 text-xs font-medium text-navy-950 hover:bg-[#f5efe8]"
                    >
                      <MessageSquare className="h-3 w-3 text-copper-600" />
                      Text
                    </a>
                  </>
                )}
                {singer.email && (
                  <a
                    href={`mailto:${singer.email}`}
                    className="inline-flex min-h-[44px] sm:min-h-[32px] items-center gap-1.5 rounded-sm bg-white px-3 py-1.5 sm:px-2.5 sm:py-1 text-xs font-medium text-navy-950 hover:bg-[#f5efe8]"
                  >
                    <Mail className="h-3 w-3 text-copper-600" />
                    Email
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
