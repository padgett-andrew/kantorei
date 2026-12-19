import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildIcsCalendar } from "../src/lib/domain/calendar";
import { cleanPhoneNumber } from "../src/lib/domain/config-interpolate";
import { parseSingleNaturalDate } from "../src/lib/domain/dates-parser";
import { resolveCurrentSeason } from "../src/lib/domain/utils";
import { GET as sitemapGet } from "../src/pages/sitemap.xml";

const rootDir = path.resolve(import.meta.dirname, "..");

describe("Part D — Performance, Edge Polish, Operational Readiness & CMS Completeness", () => {
  describe("1. 2030+ natural date parsing & RFC 5545 ICS calendar correctness", () => {
    it("parses ISO and text dates in 2030 and beyond cleanly", () => {
      const iso = parseSingleNaturalDate("2031-12-20 7:30 PM");
      expect(iso?.isoDate).toBe("2031-12-20");
      expect(iso?.hasTime).toBe(true);

      const text = parseSingleNaturalDate("December 18, 2032 3:00 PM");
      expect(text?.isoDate).toBe("2032-12-18");
      expect(text?.hasTime).toBe(true);
    });

    it("emits RFC 5545 VTIMEZONE for America/Chicago and handles midnight wraparound on DTEND", () => {
      const ics = buildIcsCalendar({
        choirName: "Kantorei",
        timeZone: "America/Chicago",
        events: [
          {
            eventId: "late-eve-2026-12-24",
            date: "2026-12-24",
            time: "10:00 PM - 12:30 AM",
            type: "Concert",
            title: "Christmas Eve Candlelight Service",
            location: "Main Sanctuary",
            snack1Name: "",
            snack2Name: "",
            snack3Name: "",
            snack4Name: "",
            notes: "Midnight service",
          },
          {
            eventId: "late-start-no-end",
            date: "2026-12-31",
            time: "11:00 PM",
            type: "Concert",
            title: "New Year's Eve Vigil",
            location: "Chapel",
            snack1Name: "",
            snack2Name: "",
            snack3Name: "",
            snack4Name: "",
            notes: "",
          },
        ],
      });

      expect(ics).toContain("BEGIN:VTIMEZONE");
      expect(ics).toContain("TZID:America/Chicago");
      expect(ics).toContain("END:VTIMEZONE");
      expect(ics).toContain("DTSTART;TZID=America/Chicago:20261224T220000");
      expect(ics).toContain("DTEND;TZID=America/Chicago:20261225T003000");
      expect(ics).toContain("DTSTART;TZID=America/Chicago:20261231T230000");
      expect(ics).toContain("DTEND;TZID=America/Chicago:20270101T010000");
    });
  });

  describe("2. Sitemap, Service Worker, Hero LCP & CMS completeness", () => {
    it("emits canonical URLs in /sitemap.xml without invalid #fragment entries", async () => {
      const res = await sitemapGet({
        locals: { runtime: { env: { PUBLIC_SITE_URL: "https://kantorei.net" } } },
      } as unknown as Parameters<typeof sitemapGet>[0]);

      expect(res.status).toBe(200);
      const xml = await res.text();
      expect(xml).toContain("<loc>https://kantorei.net/concerts</loc>");
      expect(xml).not.toContain("#");
    });

    it("derives choral season dynamically from CMS Config or current date", () => {
      expect(resolveCurrentSeason({ Current_Season: "2028–2029" })).toBe("2028–2029");
      expect(resolveCurrentSeason({})).toMatch(/^\d{4}–\d{4}$/);
    });

    it("normalizes vanity phone strings into E.164 tel: digits for Footer", () => {
      expect(cleanPhoneNumber("612-21-SINGS (612-217-4647)")).toBe("+16122174647");
      expect(cleanPhoneNumber("(651) 555-0199")).toBe("+16515550199");
    });

    it("upgrades public/sw.js to v3 without precaching dynamic SSR '/' or intercepting external Google Fonts", () => {
      const swSrc = fs.readFileSync(path.join(rootDir, "public/sw.js"), "utf8");
      expect(swSrc).toContain("kantorei-sw-v3");
      expect(swSrc).not.toContain("'/',");
      expect(swSrc).not.toContain("fonts.googleapis.com");
      expect(swSrc).toContain("no-store");
    });

    it("guards HomeHero ambient video with prefers-reduced-motion, desktop viewport, and saveData checks", () => {
      const heroSrc = fs.readFileSync(
        path.join(rootDir, "src/components/home/HomeHero.astro"),
        "utf8"
      );
      expect(heroSrc).toContain('fetchpriority="high"');
      expect(heroSrc).toContain("prefers-reduced-motion: reduce");
      expect(heroSrc).toContain("saveData");
      expect(heroSrc).toContain("min-width: 768px");
    });

    it("restores saved music filter preference, protects AudioPlayer keyboard focus, and rolls back failed absence withdrawal", () => {
      const musicSrc = fs.readFileSync(
        path.join(rootDir, "src/components/portal/MusicLibrary.tsx"),
        "utf8"
      );
      expect(musicSrc).toContain('localStorage.getItem("kantorei_music_filter")');

      const audioSrc = fs.readFileSync(
        path.join(rootDir, "src/components/portal/music/AudioPlayer.tsx"),
        "utf8"
      );
      expect(audioSrc).toContain('target.tagName === "BUTTON"');
      expect(audioSrc).toContain("dialog[open]");

      const absenceSrc = fs.readFileSync(
        path.join(rootDir, "src/components/portal/AbsenceManager.tsx"),
        "utf8"
      );
      expect(absenceSrc).toContain("setAbsences(previousAbsences)");
      expect(absenceSrc).toContain("setRosterAbsences(previousRosterAbsences)");

      const footerSrc = fs.readFileSync(
        path.join(rootDir, "src/components/public/Footer.astro"),
        "utf8"
      );
      expect(footerSrc).toContain("href={telHref}");
      expect(footerSrc).not.toContain('href="tel:+16122174647"');
    });
  });
});
