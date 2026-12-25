import type { APIRoute } from "astro";
import { matchRosterEmail } from "../../lib/auth";
import { buildIcsCalendar, verifyCalendarFeedToken } from "../../lib/domain/calendar";
import { getPortalConfig } from "../../lib/providers/google/sheets-config";
import { getRoster, getSchedule } from "../../lib/providers/google/sheets-operations";
import { canAccessPortal } from "../../types/portal";

export const GET: APIRoute = async ({ url, locals }) => {
  let authorized = Boolean(locals.singer && canAccessPortal(locals.singer));

  if (!authorized) {
    const token = url.searchParams.get("token");
    const verified = await verifyCalendarFeedToken(token, locals);
    if (verified.valid && verified.email) {
      try {
        const roster = await getRoster(locals);
        const member = roster.find((s) => matchRosterEmail(s.email, verified.email ?? ""));
        authorized = Boolean(member && canAccessPortal(member));
      } catch {
        authorized = false;
      }
    }
  }

  if (!authorized) {
    return new Response("Unauthorized calendar token.", {
      status: 401,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const [schedule, config] = await Promise.all([getSchedule(locals), getPortalConfig(locals)]);

  const choirName = config.Choir_Name || "Kantorei";
  const timeZone = config.Calendar_Timezone || "America/Chicago";

  const icsBody = buildIcsCalendar({
    events: schedule,
    choirName,
    timeZone,
  });

  return new Response(icsBody, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="kantorei-rehearsals.ics"',
      "Cache-Control": "private, no-store",
    },
  });
};
