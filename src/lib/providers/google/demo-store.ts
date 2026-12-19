import type { BulletinMessage, RepertoirePiece, SheetWarning, Singer } from "../../../types/portal";
import type {
  AuditionSubmissionRecord,
  BoardMember,
  ConcertEvent,
  GivingTier,
  LeadershipMember,
  MediaItem,
  PortalConfig,
} from "../../../types/public";
import type { AbsenceRecord, ScheduleEvent } from "../../../types/schedule";
import type { SeatingChart } from "../../../types/seating";
import { demoAbsences, demoConcerts, demoMedia, demoSchedule } from "./demo-events";
import {
  demoBoard,
  demoConfig,
  demoGivingTiers,
  demoLeadership,
  demoMessages,
  demoSnacks,
  type SnackClaim,
} from "./demo-org";
import { demoRepertoire } from "./demo-repertoire";
import { demoRosterLower } from "./demo-roster-lower";
import { demoRosterUpper } from "./demo-roster-upper";
import { demoSeatingCharts } from "./demo-seating";

export type { SnackClaim };

export interface DemoStore {
  roster: Singer[];
  schedule: ScheduleEvent[];
  snacks: SnackClaim[];
  absences: AbsenceRecord[];
  concerts: ConcertEvent[];
  media: MediaItem[];
  config: PortalConfig;
  board: BoardMember[];
  leadership: LeadershipMember[];
  givingTiers: GivingTier[];
  repertoire: RepertoirePiece[];
  warnings: SheetWarning[];
  seatingCharts: SeatingChart[];
  messages: BulletinMessage[];
  auditions: AuditionSubmissionRecord[];
}

export const demoStore: DemoStore = {
  messages: demoMessages,
  snacks: demoSnacks,
  config: demoConfig,
  board: demoBoard,
  leadership: demoLeadership,
  givingTiers: demoGivingTiers,
  roster: [...demoRosterUpper, ...demoRosterLower],
  schedule: demoSchedule,
  absences: demoAbsences,
  concerts: demoConcerts,
  media: demoMedia,
  repertoire: demoRepertoire,
  warnings: [],
  seatingCharts: demoSeatingCharts,
  auditions: [],
};
