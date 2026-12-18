import { Check, Mail } from "lucide-react";
import { formatEventDate, voicePartBadgeColor } from "../../../lib/domain/utils";
import type { SectionGroup, Singer } from "../../../types/portal";
import { SECTION_GROUPS } from "../../../types/portal";
import type { AbsenceRecord, ScheduleEvent } from "../../../types/schedule";

interface Props {
  isAdmin: boolean;
  singerSectionGroup?: SectionGroup | "";
  upcomingEvents: ScheduleEvent[];
  rollCallEventId: string;
  onSelectRollCallEventId: (eventId: string) => void;
  rollCallSection: "All" | SectionGroup;
  onSelectRollCallSection: (section: "All" | SectionGroup) => void;
  selectedRollCallEvent: ScheduleEvent | null;
  activeCohortSingers: Singer[];
  eventCohortRecords: AbsenceRecord[];
  absentCohortList: AbsenceRecord[];
  lateCohortList: AbsenceRecord[];
  attendingCohortSingers: Singer[];
}

export default function RollCallOverview({
  isAdmin,
  singerSectionGroup,
  upcomingEvents,
  rollCallEventId,
  onSelectRollCallEventId,
  rollCallSection,
  onSelectRollCallSection,
  selectedRollCallEvent,
  activeCohortSingers,
  eventCohortRecords,
  absentCohortList,
  lateCohortList,
  attendingCohortSingers,
}: Props) {
  const sectionOptions =
    isAdmin || !singerSectionGroup
      ? (["All", ...SECTION_GROUPS] as const)
      : ([singerSectionGroup] as const);

  return (
    <div className="space-y-6">
      {/* Controls & Ledger Strip */}
      <div className="rounded-sm border border-stone-200/90 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          {/* Event Selector */}
          <div className="max-w-md flex-1">
            <label
              htmlFor="rollcall-event-select"
              className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-600"
            >
              Rehearsal or Performance Call
            </label>
            <select
              id="rollcall-event-select"
              value={rollCallEventId}
              onChange={(e) => onSelectRollCallEventId(e.target.value)}
              className="min-h-[44px] w-full rounded-sm border border-stone-300 bg-white px-3.5 py-2.5 text-base sm:text-sm font-medium text-navy-950 focus:border-navy-950 focus:outline-none focus:ring-2 focus:ring-navy-950/25"
            >
              {upcomingEvents.map((ev) => (
                <option key={ev.eventId} value={ev.eventId}>
                  {formatEventDate(ev.date)} — {ev.title} ({ev.time})
                </option>
              ))}
            </select>
          </div>

          {/* Section Filter */}
          <div>
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-600">
              Section Cohort
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {sectionOptions.map((sec) => {
                const isSelected = rollCallSection === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onSelectRollCallSection(sec)}
                    className={`min-h-[44px] sm:min-h-[34px] cursor-pointer rounded-sm px-3.5 py-2 sm:px-3 sm:py-1.5 text-xs font-semibold uppercase tracking-[0.12em] transition ${
                      isSelected
                        ? "bg-navy-950 text-white"
                        : "bg-[#f5efe8] text-stone-700 hover:bg-stone-200/70 hover:text-navy-950"
                    }`}
                  >
                    {sec}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 4-Column Hairline Numerical Ledger */}
        {selectedRollCallEvent && (
          <div className="mt-6 grid grid-cols-2 divide-y divide-stone-200/80 border-t border-stone-200/90 pt-5 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="pb-3 sm:pr-5 sm:pb-0">
              <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-stone-500">
                Expected Present
              </span>
              <span className="mt-1 block font-editorial text-3xl font-normal tabular-nums text-navy-950">
                {attendingCohortSingers.length}
              </span>
              <span className="text-xs text-stone-500">
                of {activeCohortSingers.length} active{" "}
                {rollCallSection === "All" ? "singers" : `${rollCallSection}s`}
              </span>
            </div>

            <div className="pb-3 sm:px-5 sm:pb-0">
              <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-stone-500">
                Reported Absences
              </span>
              <span
                className={`mt-1 block font-editorial text-3xl font-normal tabular-nums ${
                  absentCohortList.length > 0 ? "text-[#84372d]" : "text-navy-950"
                }`}
              >
                {absentCohortList.length}
              </span>
              <span className="text-xs text-stone-500">
                {absentCohortList.length === 1
                  ? "1 singer absent"
                  : `${absentCohortList.length} singers absent`}
              </span>
            </div>

            <div className="pt-3 sm:px-5 sm:pt-0">
              <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-stone-500">
                Running Late
              </span>
              <span
                className={`mt-1 block font-editorial text-3xl font-normal tabular-nums ${
                  lateCohortList.length > 0 ? "text-copper-600" : "text-navy-950"
                }`}
              >
                {lateCohortList.length}
              </span>
              <span className="text-xs text-stone-500">
                {lateCohortList.length === 1
                  ? "1 late arrival"
                  : `${lateCohortList.length} late arrivals`}
              </span>
            </div>

            <div className="pt-3 sm:pl-5 sm:pt-0">
              <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-stone-500">
                Active Roster
              </span>
              <span className="mt-1 block font-editorial text-3xl font-normal tabular-nums text-navy-950">
                {activeCohortSingers.length}
              </span>
              <span className="text-xs text-stone-500">Current concert cycle</span>
            </div>
          </div>
        )}
      </div>

      {/* Section Attendance Split */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Active Notices for This Event */}
        <div className="lg:col-span-7">
          <div className="rounded-sm border border-stone-200/90 bg-white p-6">
            <div className="flex items-baseline justify-between border-b border-stone-200/80 pb-3">
              <h3 className="font-editorial text-2xl font-normal text-navy-950">
                Notices on File ({eventCohortRecords.length})
              </h3>
              <span className="text-xs text-stone-500">
                {selectedRollCallEvent ? formatEventDate(selectedRollCallEvent.date) : ""}
              </span>
            </div>

            {eventCohortRecords.length === 0 ? (
              <div className="mt-6 rounded-sm bg-[#FAF7F2] px-6 py-10 text-center">
                <p className="font-editorial text-2xl text-navy-950">Full Attendance on File</p>
                <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-stone-600">
                  All {activeCohortSingers.length}{" "}
                  {rollCallSection === "All" ? "ensemble members" : `${rollCallSection} singers`}{" "}
                  are expected on time for this call.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-stone-200/80">
                {eventCohortRecords.map((item) => {
                  const isLate = item.status === "Late";
                  return (
                    <li key={item.singerEmail} className="py-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-editorial text-lg font-medium text-navy-950">
                              {item.singerName}
                            </span>
                            <span
                              className={`rounded-sm border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${voicePartBadgeColor(
                                item.voicePart
                              )}`}
                            >
                              {item.voicePart}
                            </span>
                            <span
                              className={`rounded-sm border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${
                                isLate
                                  ? "border-[#e6d5bc] bg-[#f8efe2] text-[#7d5220]"
                                  : "border-[#e4c4bc] bg-[#f7ebe8] text-[#84372d]"
                              }`}
                            >
                              {isLate ? "Running Late" : "Absent"}
                            </span>
                          </div>

                          <p className="mt-2 border-l-2 border-stone-300 pl-3 text-sm text-stone-700">
                            {item.reason || (isLate ? "Running late" : "Absence recorded")}
                          </p>
                        </div>

                        <a
                          href={`mailto:${item.singerEmail}?subject=Kantorei%20Rehearsal%20Check-In`}
                          className="inline-flex min-h-[44px] sm:min-h-[32px] items-center gap-1.5 rounded-sm border border-stone-300/90 bg-white px-3 py-2 sm:px-2.5 sm:py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-stone-600 transition hover:border-navy-950 hover:text-navy-950"
                          title={`Email ${item.singerName}`}
                        >
                          <Mail className="h-3 w-3 text-copper-600" />
                          <span>Email</span>
                        </a>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Right: Attending Roster Cohort */}
        <div className="lg:col-span-5">
          <div className="rounded-sm border border-stone-200/90 bg-white p-6">
            <div className="flex items-baseline justify-between border-b border-stone-200/80 pb-3">
              <h3 className="font-editorial text-2xl font-normal text-navy-950">
                Expected Present ({attendingCohortSingers.length})
              </h3>
              <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-stone-400">
                Roll Sheet
              </span>
            </div>

            <ul className="mt-2 max-h-[460px] divide-y divide-stone-100 overflow-y-auto pr-1">
              {attendingCohortSingers.map((member) => (
                <li key={member.email} className="flex items-center justify-between py-2.5 text-sm">
                  <div className="flex items-center gap-2.5">
                    <Check className="h-3.5 w-3.5 shrink-0 text-copper-600" />
                    <span className="text-navy-950">{member.name}</span>
                  </div>
                  {member.voicePart ? (
                    <span
                      className={`rounded-sm border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${voicePartBadgeColor(
                        member.voicePart
                      )}`}
                    >
                      {member.voicePart}
                    </span>
                  ) : (
                    <span className="text-[10px] text-stone-400">—</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
