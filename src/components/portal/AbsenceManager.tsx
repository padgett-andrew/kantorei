import type React from "react";
import { useMemo, useState } from "react";
import { formatAbsenceRecipients } from "../../lib/domain/absence-recipients";
import type { SectionGroup, Singer } from "../../types/portal";
import type { AbsenceRecord, ScheduleEvent } from "../../types/schedule";
import AbsenceFormCard from "./absences/AbsenceFormCard";
import AbsenceHistoryCard from "./absences/AbsenceHistoryCard";
import { submitAbsenceNotice, withdrawAbsenceNotice } from "./absences/absenceApi";
import { ABSENCE_OPTIONS, type AbsenceFeedback, LATE_OPTIONS } from "./absences/constants";
import RollCallOverview from "./absences/RollCallOverview";

interface Props {
  singer: Singer;
  upcomingEvents: ScheduleEvent[];
  initialAbsences: AbsenceRecord[];
  allAbsences?: AbsenceRecord[];
  activeRoster?: Singer[];
  sectionLeaders?: string[];
  conductorName?: string;
}

const DEFAULT_ABSENCE_REASON = ABSENCE_OPTIONS[0]?.text ?? "";
const DEFAULT_LATE_REASON = LATE_OPTIONS[0]?.text ?? "";

export default function AbsenceManager({
  singer,
  upcomingEvents,
  initialAbsences,
  allAbsences,
  activeRoster = [],
  sectionLeaders = [],
  conductorName = "Adam Reinwald",
}: Props) {
  const isLeaderOrAdmin =
    (singer.role === "Section_Leader" || singer.role === "Admin") &&
    Boolean(allAbsences && activeRoster.length > 0);
  const isAdmin = singer.role === "Admin";

  const resolvedSectionLeaders = useMemo(() => {
    if (sectionLeaders.length > 0) return sectionLeaders;
    if (!singer.sectionGroup || !activeRoster.length) return [];
    return activeRoster
      .filter(
        (s) => s.active && s.role === "Section_Leader" && s.sectionGroup === singer.sectionGroup
      )
      .map((s) => s.name);
  }, [sectionLeaders, activeRoster, singer.sectionGroup]);

  const recipientsInfo = useMemo(() => {
    return formatAbsenceRecipients({
      sectionGroup: singer.sectionGroup || "",
      sectionLeaders: resolvedSectionLeaders,
      conductorName,
    });
  }, [singer.sectionGroup, resolvedSectionLeaders, conductorName]);

  const [activeTab, setActiveTab] = useState<"my" | "rollcall">("my");
  const [absences, setAbsences] = useState<AbsenceRecord[]>(initialAbsences);
  const [rosterAbsences, setRosterAbsences] = useState<AbsenceRecord[]>(allAbsences || []);

  const [selectedEventId, setSelectedEventId] = useState<string>(upcomingEvents[0]?.eventId ?? "");
  const [rollCallEventId, setRollCallEventId] = useState<string>(upcomingEvents[0]?.eventId ?? "");
  const [rollCallSection, setRollCallSection] = useState<"All" | SectionGroup>(
    isAdmin || !singer.sectionGroup ? "All" : singer.sectionGroup
  );

  const [statusType, setStatusType] = useState<"Absent" | "Late">("Absent");
  const [reason, setReason] = useState(DEFAULT_ABSENCE_REASON);
  const [submitting, setSubmitting] = useState(false);
  const [clearingId, setClearingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<AbsenceFeedback | null>(null);

  const activeRecordMap = new Map(
    absences.filter((a) => a.status !== "Cleared").map((a) => [a.eventId, a])
  );

  const existingForSelected = activeRecordMap.get(selectedEventId);

  function handleTypeChange(nextType: "Absent" | "Late") {
    setStatusType(nextType);
    setReason(nextType === "Absent" ? DEFAULT_ABSENCE_REASON : DEFAULT_LATE_REASON);
  }

  function applyAbsenceRecord(savedRecord: AbsenceRecord) {
    setAbsences((prev) => [savedRecord, ...prev.filter((a) => a.eventId !== savedRecord.eventId)]);
    setRosterAbsences((prev) => [
      savedRecord,
      ...prev.filter(
        (a) =>
          !(
            a.eventId === savedRecord.eventId &&
            a.singerEmail.toLowerCase() === savedRecord.singerEmail.toLowerCase()
          )
      ),
    ]);
  }

  async function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedEventId) return;
    setSubmitting(true);
    setFeedback(null);

    const targetEv = upcomingEvents.find((ev) => ev.eventId === selectedEventId);
    try {
      const result = await submitAbsenceNotice({
        eventId: selectedEventId,
        eventDate: targetEv?.date || "",
        eventTitle: targetEv?.title || "",
        reason,
        status: statusType,
        singerName: singer.name,
        singerEmail: singer.email,
        voicePart: singer.voicePart || "",
        recipientSummary: recipientsInfo.summaryText,
      });
      if (result.record) {
        applyAbsenceRecord(result.record);
      }
      setFeedback(result.feedback);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleWithdraw(eventId: string, date: string) {
    setClearingId(eventId);
    setFeedback(null);

    const previousAbsences = absences;
    const previousRosterAbsences = rosterAbsences;

    setAbsences((prev) =>
      prev.map((a) => (a.eventId === eventId ? { ...a, status: "Cleared" } : a))
    );
    setRosterAbsences((prev) =>
      prev.map((a) =>
        a.eventId === eventId && a.singerEmail.toLowerCase() === singer.email.toLowerCase()
          ? { ...a, status: "Cleared" }
          : a
      )
    );

    try {
      const result = await withdrawAbsenceNotice(eventId, date);
      if (result.type === "error") {
        setAbsences(previousAbsences);
        setRosterAbsences(previousRosterAbsences);
      }
      setFeedback(result);
    } finally {
      setClearingId(null);
    }
  }

  const selectedRollCallEvent = useMemo(() => {
    return upcomingEvents.find((e) => e.eventId === rollCallEventId) || upcomingEvents[0] || null;
  }, [upcomingEvents, rollCallEventId]);

  const activeCohortSingers = useMemo(() => {
    return activeRoster.filter((s) =>
      rollCallSection === "All" ? true : s.sectionGroup === rollCallSection
    );
  }, [activeRoster, rollCallSection]);

  const eventCohortRecords = useMemo(() => {
    if (!selectedRollCallEvent) return [];
    return rosterAbsences.filter((rec) => {
      if (rec.eventId !== selectedRollCallEvent.eventId || rec.status === "Cleared") {
        return false;
      }
      if (rollCallSection === "All") return true;
      const matchedSinger = activeRoster.find(
        (s) => s.email.toLowerCase() === rec.singerEmail.toLowerCase()
      );
      return matchedSinger?.sectionGroup === rollCallSection;
    });
  }, [rosterAbsences, selectedRollCallEvent, rollCallSection, activeRoster]);

  const absentCohortList = useMemo(
    () => eventCohortRecords.filter((r) => r.status === "Absent"),
    [eventCohortRecords]
  );

  const lateCohortList = useMemo(
    () => eventCohortRecords.filter((r) => r.status === "Late"),
    [eventCohortRecords]
  );

  const attendingCohortSingers = useMemo(() => {
    const absentEmails = new Set(absentCohortList.map((a) => a.singerEmail.toLowerCase()));
    return activeCohortSingers.filter((s) => !absentEmails.has(s.email.toLowerCase()));
  }, [activeCohortSingers, absentCohortList]);

  const activePersonalCount = absences.filter((a) => a.status !== "Cleared").length;

  return (
    <div className="space-y-8">
      {/* Role-Adaptive Editorial Underline Tabs */}
      {isLeaderOrAdmin && (
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-200/90">
          <div className="flex flex-wrap items-center gap-6">
            <button
              type="button"
              onClick={() => setActiveTab("my")}
              className={`relative inline-flex min-h-[44px] cursor-pointer items-center pb-2 sm:pb-3 text-xs font-semibold uppercase tracking-[0.16em] transition ${
                activeTab === "my" ? "text-navy-950" : "text-stone-500 hover:text-navy-950"
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <span>My Attendance</span>
                {activePersonalCount > 0 && (
                  <span className="rounded-sm bg-[#f7ebe8] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[#84372d]">
                    {activePersonalCount}
                  </span>
                )}
              </span>
              {activeTab === "my" && (
                <span className="absolute inset-x-0 bottom-0 h-[1.5px] bg-copper-600" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("rollcall")}
              className={`relative inline-flex min-h-[44px] cursor-pointer items-center pb-2 sm:pb-3 text-xs font-semibold uppercase tracking-[0.16em] transition ${
                activeTab === "rollcall" ? "text-navy-950" : "text-stone-500 hover:text-navy-950"
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <span>
                  {isAdmin ? "Ensemble Roll Call" : `${singer.sectionGroup} Section Roll Call`}
                </span>
                {eventCohortRecords.length > 0 && (
                  <span className="rounded-sm bg-[#f8efe2] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[#7d5220]">
                    {eventCohortRecords.length}
                  </span>
                )}
              </span>
              {activeTab === "rollcall" && (
                <span className="absolute inset-x-0 bottom-0 h-[1.5px] bg-copper-600" />
              )}
            </button>
          </div>

          <p className="hidden pb-3 text-[11px] font-medium uppercase tracking-[0.15em] text-stone-400 sm:block">
            {isAdmin ? "Full Ensemble Overview" : `${singer.sectionGroup} Section Roster`}
          </p>
        </div>
      )}

      {(!isLeaderOrAdmin || activeTab === "my") && (
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <AbsenceFormCard
              upcomingEvents={upcomingEvents}
              selectedEventId={selectedEventId}
              onSelectEventId={setSelectedEventId}
              statusType={statusType}
              onStatusTypeChange={handleTypeChange}
              reason={reason}
              onReasonChange={setReason}
              activeRecordMap={activeRecordMap}
              existingForSelected={existingForSelected}
              recipientsInfo={recipientsInfo}
              feedback={feedback}
              submitting={submitting}
              onSubmit={handleSubmit}
            />
          </div>

          <div className="lg:col-span-6">
            <AbsenceHistoryCard
              absences={absences}
              clearingId={clearingId}
              onWithdraw={handleWithdraw}
            />
          </div>
        </div>
      )}

      {isLeaderOrAdmin && activeTab === "rollcall" && (
        <RollCallOverview
          isAdmin={isAdmin}
          singerSectionGroup={singer.sectionGroup}
          upcomingEvents={upcomingEvents}
          rollCallEventId={rollCallEventId}
          onSelectRollCallEventId={setRollCallEventId}
          rollCallSection={rollCallSection}
          onSelectRollCallSection={setRollCallSection}
          selectedRollCallEvent={selectedRollCallEvent}
          activeCohortSingers={activeCohortSingers}
          eventCohortRecords={eventCohortRecords}
          absentCohortList={absentCohortList}
          lateCohortList={lateCohortList}
          attendingCohortSingers={attendingCohortSingers}
        />
      )}
    </div>
  );
}
