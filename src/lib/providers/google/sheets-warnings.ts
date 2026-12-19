import type { SheetWarning } from "../../../types/portal";
import { getPortalConfigWithWarnings } from "./sheets-config";
import {
  getAbsencesWithWarnings,
  getBulletinMessagesWithWarnings,
  getRosterWithWarnings,
  getScheduleWithWarnings,
  getSeatingChartsWithWarnings,
} from "./sheets-operations";
import {
  getBoardMembersWithWarnings,
  getConcertsWithWarnings,
  getGivingTiersWithWarnings,
  getLeadershipWithWarnings,
  getMediaWithWarnings,
} from "./sheets-public";

export async function getAllSheetWarnings(locals?: App.Locals): Promise<SheetWarning[]> {
  const [cfg, r, s, a, c, m, sc, b, l, gt, msg] = await Promise.all([
    getPortalConfigWithWarnings(locals),
    getRosterWithWarnings(locals),
    getScheduleWithWarnings(locals),
    getAbsencesWithWarnings(locals),
    getConcertsWithWarnings(locals),
    getMediaWithWarnings(locals),
    getSeatingChartsWithWarnings(locals),
    getBoardMembersWithWarnings(locals),
    getLeadershipWithWarnings(locals),
    getGivingTiersWithWarnings(locals),
    getBulletinMessagesWithWarnings(locals),
  ]);
  return [
    ...cfg.warnings,
    ...r.warnings,
    ...s.warnings,
    ...a.warnings,
    ...c.warnings,
    ...m.warnings,
    ...sc.warnings,
    ...b.warnings,
    ...l.warnings,
    ...gt.warnings,
    ...msg.warnings,
  ];
}
