import { describe, expect, it } from "vitest";
import {
  extractDateOnly,
  isConcertPastByDate,
  processConcertDates,
  resolveConcertStatus,
} from "../src/lib/domain/dates-concerts";
import { MONTHS, parseSingleNaturalDate } from "../src/lib/domain/dates-parser";

describe("dates utility", () => {
  describe("MONTHS mapping", () => {
    it("maps standard short and long month names to 0-11 indices", () => {
      expect(MONTHS.jan).toBe(0);
      expect(MONTHS.january).toBe(0);
      expect(MONTHS.dec).toBe(11);
      expect(MONTHS.december).toBe(11);
    });
  });

  describe("parseSingleNaturalDate", () => {
    it("parses formatted date with time and parenthetical venue hint", () => {
      const parsed = parseSingleNaturalDate("12/19/2026 3:00 PM (Shoreview)");
      expect(parsed).not.toBeNull();
      expect(parsed?.isoDate).toBe("2026-12-19");
      expect(parsed?.hasTime).toBe(true);
      expect(parsed?.venueHint).toBe("Shoreview");
      expect(parsed?.year).toBe(2026);
      expect(parsed?.month).toBe(12); // December (1-indexed)
      expect(parsed?.day).toBe(19);
      expect(parsed?.date.toISOString()).toBe("2026-12-19T21:00:00.000Z");
    });

    it("parses hyphenated venue hint and 2-digit year", () => {
      const parsed = parseSingleNaturalDate("12/20/26 3pm - Edina");
      expect(parsed).not.toBeNull();
      expect(parsed?.isoDate).toBe("2026-12-20");
      expect(parsed?.hasTime).toBe(true);
      expect(parsed?.venueHint).toBe("Edina");
    });

    it("parses ISO date format YYYY-MM-DD", () => {
      const parsed = parseSingleNaturalDate("2027-03-20 7:30 PM");
      expect(parsed).not.toBeNull();
      expect(parsed?.isoDate).toBe("2027-03-20");
      expect(parsed?.hasTime).toBe(true);
      expect(parsed?.year).toBe(2027);
      expect(parsed?.date.toISOString()).toBe("2027-03-21T00:30:00.000Z");
    });

    it("returns null for empty strings", () => {
      expect(parseSingleNaturalDate("")).toBeNull();
      expect(parseSingleNaturalDate("   ")).toBeNull();
    });
  });

  describe("processConcertDates", () => {
    it("splits delimited multi-performance dates and extracts venue hints", () => {
      const input = "12/19/2026 3:00 PM (Shoreview)\n12/20/2026 3:00 PM (Edina)";
      const result = processConcertDates(input, "Default Venue", "Default Addr");
      expect(result.performances.length).toBe(2);
      expect(result.performances[0]?.isoDate).toBe("2026-12-19");
      expect(result.performances[0]?.label).toBe("Shoreview");
      expect(result.performances[1]?.isoDate).toBe("2026-12-20");
      expect(result.performances[1]?.label).toBe("Edina");
    });
  });

  describe("isConcertPastByDate", () => {
    it("returns true when concert latest performance date is strictly before today", () => {
      expect(isConcertPastByDate({ datesDisplay: "2026-01-01" }, "2026-05-01")).toBe(true);
    });

    it("returns false when concert date is today or in the future", () => {
      expect(isConcertPastByDate({ datesDisplay: "2026-05-01" }, "2026-05-01")).toBe(false);
      expect(isConcertPastByDate({ datesDisplay: "2026-12-01" }, "2026-05-01")).toBe(false);
    });
  });

  describe("resolveConcertStatus", () => {
    it("preserves Draft status regardless of date", () => {
      expect(resolveConcertStatus("Draft", { datesDisplay: "2026-01-01" }, "2026-05-01")).toBe(
        "Draft"
      );
      expect(resolveConcertStatus("Draft", { datesDisplay: "2027-01-01" }, "2026-05-01")).toBe(
        "Draft"
      );
    });

    it("automatically transitions past On_Sale concert to Past", () => {
      expect(resolveConcertStatus("On_Sale", { datesDisplay: "2026-01-01" }, "2026-05-01")).toBe(
        "Past"
      );
    });

    it("keeps upcoming concert On_Sale when date is >= today", () => {
      expect(resolveConcertStatus("On_Sale", { datesDisplay: "2026-12-01" }, "2026-05-01")).toBe(
        "On_Sale"
      );
    });
  });

  describe("extractDateOnly", () => {
    it("extracts YYYY-MM-DD from ISO strings", () => {
      expect(extractDateOnly("2026-11-10T19:30:00Z")).toBe("2026-11-10");
      expect(extractDateOnly("2026-11-10")).toBe("2026-11-10");
    });
  });

  describe("America/Chicago wall-clock fidelity under TZ=UTC (Cloudflare Workers parity)", () => {
    it("parses winter CST and summer CDT dates as exact America/Chicago instants without 5-6h drift", () => {
      // Dec 19, 2026 3:00 PM CST (UTC-6) === 2026-12-19T21:00:00.000Z
      const winter = parseSingleNaturalDate("12/19/2026 3:00 PM (Shoreview)");
      expect(winter).not.toBeNull();
      expect(winter?.date.toISOString()).toBe("2026-12-19T21:00:00.000Z");
      expect(winter?.hours).toBe(15);
      expect(winter?.minutes).toBe(0);
      expect(winter?.day).toBe(19);

      // May 14, 2027 7:30 PM CDT (UTC-5) === 2027-05-15T00:30:00.000Z (next UTC day!)
      const summer = parseSingleNaturalDate("2027-05-14 7:30 PM");
      expect(summer).not.toBeNull();
      expect(summer?.date.toISOString()).toBe("2027-05-15T00:30:00.000Z");
      expect(summer?.isoDate).toBe("2027-05-14");
      expect(summer?.day).toBe(14);
      expect(summer?.hours).toBe(19);
      expect(summer?.minutes).toBe(30);
    });

    it("formats concert datesDisplay and performances in America/Chicago wall-clock time", () => {
      const result = processConcertDates(
        "12/19/2026 3:00 PM (Shoreview)\n05/14/2027 7:30 PM (Edina)",
        "Shoreview Church · Edina Church",
        "Shoreview, MN · Edina, MN"
      );

      expect(result.performances[0]?.dateDisplay).toBe("Saturday, December 19 · 3:00 PM");
      expect(result.performances[1]?.dateDisplay).toBe("Friday, May 14 · 7:30 PM");
      expect(result.datesDisplay).toContain("Sat, Dec 19 (3:00 PM · Shoreview)");
      expect(result.datesDisplay).toContain("Fri, May 14 (7:30 PM · Edina)");
    });

    it("emits accurate UTC Google Calendar URLs and TZID=America/Chicago .ics for AddToCalendar", async () => {
      const { buildIcsCalendar } = await import("../src/lib/domain/calendar");
      const { buildConcertCalendarArtifacts } = await import("../src/lib/domain/concert-calendar");

      const artifacts = buildConcertCalendarArtifacts({
        fullTitle: "Advent with Kantorei",
        description: "Annual Advent concert",
        fullLocation: "Shepherd of the Hills, Shoreview, MN",
        dateStr: "Saturday, December 19 · 3:00 PM",
        isoDate: "2026-12-19",
        durationHours: 2,
      });

      // 3:00 PM - 5:00 PM CST === 21:00Z - 23:00Z (never 15:00Z / 9:00 AM CST!)
      expect(artifacts.startDate.toISOString()).toBe("2026-12-19T21:00:00.000Z");
      expect(artifacts.endDate.toISOString()).toBe("2026-12-19T23:00:00.000Z");
      expect(artifacts.googleUrl).toContain("dates=20261219T210000Z%2F20261219T230000Z");
      expect(artifacts.googleUrl).toContain("ctz=America%2FChicago");
      expect(artifacts.outlookLiveUrl).toContain("startdt=2026-12-19T21%3A00%3A00.000Z");
      expect(artifacts.icsContent).toContain("BEGIN:VTIMEZONE");
      expect(artifacts.icsContent).toContain("DTSTART;TZID=America/Chicago:20261219T150000");
      expect(artifacts.icsContent).toContain("DTEND;TZID=America/Chicago:20261219T170000");

      // Rehearsal time ranges without AM/PM on start inherit end meridiem cleanly
      const portalIcs = buildIcsCalendar({
        choirName: "Kantorei",
        timeZone: "America/Chicago",
        events: [
          {
            eventId: "reh-evening",
            date: "2026-11-10",
            time: "7:00 - 9:30 PM",
            type: "Rehearsal",
            title: "Sunday Rehearsal",
            location: "Sanctuary",
            snack1Name: "",
            snack2Name: "",
            snack3Name: "",
            snack4Name: "",
            notes: "",
          },
          {
            eventId: "retreat-midday",
            date: "2026-11-14",
            time: "11:00 - 1:30 PM",
            type: "Retreat",
            title: "Sectional Retreat",
            location: "Chapel",
            snack1Name: "",
            snack2Name: "",
            snack3Name: "",
            snack4Name: "",
            notes: "",
          },
        ],
      });

      expect(portalIcs).toContain("DTSTART;TZID=America/Chicago:20261110T190000");
      expect(portalIcs).toContain("DTEND;TZID=America/Chicago:20261110T213000");
      expect(portalIcs).toContain("DTSTART;TZID=America/Chicago:20261114T110000");
      expect(portalIcs).toContain("DTEND;TZID=America/Chicago:20261114T133000");
      expect(portalIcs).not.toContain("VALUE=DATE");
    });
  });
});
