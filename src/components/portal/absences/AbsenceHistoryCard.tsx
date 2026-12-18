import { RotateCcw } from "lucide-react";
import { formatEventDate } from "../../../lib/domain/utils";
import type { AbsenceRecord } from "../../../types/schedule";

interface Props {
  absences: AbsenceRecord[];
  clearingId: string | null;
  onWithdraw: (eventId: string, date: string) => void;
}

export default function AbsenceHistoryCard({ absences, clearingId, onWithdraw }: Props) {
  return (
    <div className="rounded-sm border border-stone-200/90 bg-white p-6 sm:p-7">
      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-stone-500">
        Season Record
      </p>
      <h2 className="mt-1 font-editorial text-2xl font-normal text-navy-950 sm:text-3xl">
        Logged Notices
      </h2>
      <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
        If your schedule clears, withdraw a notice below so your section&apos;s stage formation
        count stays accurate.
      </p>

      {absences.length === 0 ? (
        <div className="mt-6 rounded-sm bg-[#FAF7F2] px-6 py-10 text-center">
          <p className="font-editorial text-xl text-navy-950">Full Attendance on File</p>
          <p className="mt-1 text-xs text-stone-500">
            No absences or late arrival notices have been recorded this season.
          </p>
        </div>
      ) : (
        <ul className="mt-5 divide-y divide-stone-200/80 border-t border-stone-200/80">
          {absences
            .slice()
            .sort((a, b) => b.date.localeCompare(a.date))
            .map((item) => {
              const isCleared = item.status === "Cleared";
              const isLate = item.status === "Late";
              return (
                <li
                  key={`${item.eventId}-${item.timestamp}`}
                  className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-editorial text-lg font-medium text-navy-950">
                        {formatEventDate(item.date)}
                      </span>
                      <span
                        className={`rounded-sm border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${
                          isCleared
                            ? "border-stone-200 bg-stone-100 text-stone-500 line-through"
                            : isLate
                              ? "border-[#e6d5bc] bg-[#f8efe2] text-[#7d5220]"
                              : "border-[#e4c4bc] bg-[#f7ebe8] text-[#84372d]"
                        }`}
                      >
                        {isCleared ? "Withdrawn" : isLate ? "Running Late" : "Absent"}
                      </span>
                    </div>
                    {item.reason && <p className="mt-1 text-sm text-stone-600">{item.reason}</p>}
                    <p className="mt-0.5 text-[11px] text-stone-400">
                      Recorded via {item.submittedBy}
                    </p>
                  </div>

                  {!isCleared && (
                    <button
                      type="button"
                      disabled={clearingId === item.eventId}
                      onClick={() => onWithdraw(item.eventId, item.date)}
                      className="inline-flex min-h-[44px] sm:min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 self-start rounded-sm border border-stone-300 bg-white px-3.5 py-2 sm:px-3 sm:py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-stone-700 transition hover:border-navy-950 hover:text-navy-950 sm:self-center"
                    >
                      <RotateCcw className="h-3 w-3" />
                      {clearingId === item.eventId ? "Withdrawing…" : "Withdraw"}
                    </button>
                  )}
                </li>
              );
            })}
        </ul>
      )}
    </div>
  );
}
