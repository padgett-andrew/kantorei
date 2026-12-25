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
        locals: { env: { PUBLIC_SITE_URL: "https://kantorei.net" } },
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

    it("upgrades public/sw.js to v4 without caching /portal/* or /login HTML and wraps async cache ops in waitUntil", () => {
      const swSrc = fs.readFileSync(path.join(rootDir, "public/sw.js"), "utf8");
      expect(swSrc).toContain("kantorei-sw-v4");
      expect(swSrc).not.toContain("'/',");
      expect(swSrc).not.toContain("fonts.googleapis.com");
      expect(swSrc).toContain("no-store");
      expect(swSrc).toContain("isSensitiveAuthPath");
      expect(swSrc).toContain("purgeSensitiveCacheEntries");
      expect(swSrc).toContain("event.waitUntil(cache.put(");
      expect(swSrc).toContain(".then(() => self.clients.claim())");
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

    it("adopts @apadgett/design/swipe, removes crashing Instagram embed.js, and enforces UI/a11y polish", () => {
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
      expect(audioSrc).toContain('target.tagName === "AUDIO"');
      expect(audioSrc).toContain("e.metaKey || e.ctrlKey || e.altKey");
      expect(audioSrc).toContain(".play().catch(");
      expect(audioSrc).toContain("dialog[open]");

      const pdfSrc = fs.readFileSync(
        path.join(rootDir, "src/components/portal/music/PdfPreviewModal.tsx"),
        "utf8"
      );
      expect(pdfSrc).toContain('"(pointer: coarse)"');
      expect(pdfSrc).not.toContain("innerWidth < 1024");

      const swipeSrc = fs.readFileSync(
        path.join(rootDir, "src/components/portal/mobile-nav/useBottomSheetSwipe.ts"),
        "utf8"
      );
      expect(swipeSrc).toContain("sheet-swipe");
      expect(swipeSrc).not.toContain("@apadgett/design/swipe");
      expect(swipeSrc).toContain("handleTouchCancel");
      expect(swipeSrc).not.toContain('addEventListener("touchcancel", handleTouchEnd');

      const homeIgSrc = fs.readFileSync(
        path.join(rootDir, "src/components/home/HomeInstagramFeed.astro"),
        "utf8"
      );
      const mediaPageSrc = fs.readFileSync(path.join(rootDir, "src/pages/media.astro"), "utf8");
      expect(homeIgSrc).not.toContain("instagram.com/embed.js");
      expect(mediaPageSrc).not.toContain("instagram.com/embed.js");
      expect(mediaPageSrc).not.toContain("text-pink-");
      expect(mediaPageSrc).not.toContain("bg-pink-");

      const mediaGallerySrc = fs.readFileSync(
        path.join(rootDir, "src/components/public/MediaGallery.tsx"),
        "utf8"
      );
      expect(mediaGallerySrc).not.toContain("aria-label={`Play ${item.title}`}");

      const loginPageSrc = fs.readFileSync(path.join(rootDir, "src/pages/login.astro"), "utf8");
      expect(loginPageSrc).toContain("solidNavbar={true}");

      const navbarSrc = fs.readFileSync(
        path.join(rootDir, "src/components/public/Navbar.astro"),
        "utf8"
      );
      expect(navbarSrc).toContain("bg-[#0B131E]/85");
      expect(navbarSrc).not.toContain("transition-all duration-300");

      const lglSrc = fs.readFileSync(
        path.join(rootDir, "src/components/public/LGLFormEmbed.tsx"),
        "utf8"
      );
      expect(lglSrc).toContain("showBlockingSkeleton");

      const offlineBannerSrc = fs.readFileSync(
        path.join(rootDir, "src/components/portal/OfflineStatusBanner.tsx"),
        "utf8"
      );
      expect(offlineBannerSrc).toContain("min-h-[44px]");
      expect(offlineBannerSrc).not.toContain("min-h-[36px]");

      const calendarBtnSrc = fs.readFileSync(
        path.join(rootDir, "src/components/common/AddToCalendarButton.tsx"),
        "utf8"
      );
      expect(calendarBtnSrc).toContain("createPortal(");
      expect(calendarBtnSrc).toContain("fixed z-[60]");
      expect(calendarBtnSrc).not.toContain("bottom-full");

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
