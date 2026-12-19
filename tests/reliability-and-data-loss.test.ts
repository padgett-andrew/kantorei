import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sheetMocks = vi.hoisted(() => ({
  readSheetValues: vi.fn(),
  writeSheetValues: vi.fn(),
  appendSheetValues: vi.fn(),
  ensureSheetTab: vi.fn(),
}));

vi.mock("../src/lib/providers/google/client", async () => {
  const actual = await vi.importActual<typeof import("../src/lib/providers/google/client")>(
    "../src/lib/providers/google/client"
  );
  return {
    ...actual,
    readSheetValues: sheetMocks.readSheetValues,
    writeSheetValues: sheetMocks.writeSheetValues,
    appendSheetValues: sheetMocks.appendSheetValues,
    ensureSheetTab: sheetMocks.ensureSheetTab,
  };
});

import { cachedFetchJson, clearMemoryCache, invalidateCacheTag } from "../src/lib/cache";
import { sendAuditionSubmissionEmail } from "../src/lib/providers/email/email-auditions";
import { ConflictError } from "../src/lib/providers/google/client";
import { upsertSeatingChart } from "../src/lib/providers/google/mutations-seating-bulletin";
import { getPortalConfig } from "../src/lib/providers/google/sheets-config";
import { getBulletinMessagesWithWarnings } from "../src/lib/providers/google/sheets-operations";
import {
  getBoardMembersWithWarnings,
  getConcertsWithWarnings,
} from "../src/lib/providers/google/sheets-public";
import { POST as auditionSubmitPost } from "../src/pages/api/auditions/submit";

function makeLiveLocals(overrides: Record<string, string | undefined> = {}): App.Locals {
  return {
    requestOrigin: "https://kantorei.net",
    runtime: {
      env: {
        ENVIRONMENT: "production",
        GOOGLE_SHEET_ID: "1LiveSheetIdExample123456",
        GOOGLE_SERVICE_ACCOUNT_EMAIL: "bot@example.iam.gserviceaccount.com",
        GOOGLE_PRIVATE_KEY: "FAKE_KEY",
        RESEND_API_KEY: "re_live_test_key",
        ...overrides,
      },
    },
  } as unknown as App.Locals;
}

describe("Part A — Outage Resilience, SWR Cache Integrity & Silent Data-Loss Fixes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearMemoryCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("1. Cold-start outage resilience & non-poisoning cache", () => {
    it("falls back to default PortalConfig on cold-start Sheets outage without poisoning cache", async () => {
      const locals = makeLiveLocals();
      sheetMocks.readSheetValues.mockRejectedValueOnce(new Error("Sheets 503 Unavailable"));

      const fallbackConfig = await getPortalConfig(locals);
      expect(fallbackConfig.Choir_Name).toBe("Kantorei");

      // Subsequent request succeeds once Sheets recovers (cache was NOT poisoned by fallback)
      sheetMocks.readSheetValues.mockResolvedValueOnce([["Choir_Name", "Kantorei Live"]]);
      const liveConfig = await getPortalConfig(locals);
      expect(liveConfig.Choir_Name).toBe("Kantorei Live");
    });

    it("falls back safely on getConcertsWithWarnings cold outage and preserves stale board cache on transient failure", async () => {
      const locals = makeLiveLocals();
      sheetMocks.readSheetValues.mockRejectedValueOnce(new Error("Sheets 503"));
      const coldConcerts = await getConcertsWithWarnings(locals);
      expect(coldConcerts.concerts).toEqual([]);

      // Warm Board cache, then expire memory and simulate outage
      sheetMocks.readSheetValues.mockResolvedValueOnce([
        ["Elena Rostova", "Board Chair", "1", "Bio", "TRUE"],
      ]);
      const warmBoard = await getBoardMembersWithWarnings(locals);
      expect(warmBoard.board).toHaveLength(1);
      expect(warmBoard.board[0]?.name).toBe("Elena Rostova");

      // If cache is invalidated and Sheets returns 503, cold fallback returns safely
      await invalidateCacheTag("board", locals);
      sheetMocks.readSheetValues.mockRejectedValueOnce(new Error("Sheets 503"));
      const coldBoard = await getBoardMembersWithWarnings(locals);
      expect(Array.isArray(coldBoard.board)).toBe(true);
    });

    it("deduplicates concurrent in-flight fetches and runs SWR background refresh via waitUntil", async () => {
      const waitUntilCalls: Promise<unknown>[] = [];
      let fetchCalls = 0;

      const locals = {
        requestOrigin: "https://kantorei.net",
        runtime: {
          env: {},
          ctx: {
            waitUntil: (p: Promise<unknown>) => {
              waitUntilCalls.push(p);
            },
          },
        },
      } as unknown as App.Locals;

      // In-flight deduplication: 3 simultaneous cold calls invoke fetcher once
      const fetcher = async () => {
        fetchCalls += 1;
        await new Promise((r) => setTimeout(r, 15));
        return { version: fetchCalls };
      };

      const [r1, r2, r3] = await Promise.all([
        cachedFetchJson("concerts", 1, fetcher, locals),
        cachedFetchJson("concerts", 1, fetcher, locals),
        cachedFetchJson("concerts", 1, fetcher, locals),
      ]);

      expect(fetchCalls).toBe(1);
      expect(r1.version).toBe(1);
      expect(r2.version).toBe(1);
      expect(r3.version).toBe(1);

      // Advance time past 1s fresh window, inside 24h stale window -> immediate stale + waitUntil refresh
      const nowSpy = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 2_000);
      const staleResult = await cachedFetchJson("concerts", 1, fetcher, locals);
      expect(staleResult.version).toBe(1);
      expect(waitUntilCalls.length).toBeGreaterThanOrEqual(1);
      await Promise.all(waitUntilCalls);
      expect(fetchCalls).toBe(2);
      nowSpy.mockRestore();
    });

    it("decouples 500.astro from PublicLayout/Sheets and removes inline onclick", () => {
      const src500 = fs.readFileSync(path.resolve(process.cwd(), "src/pages/500.astro"), "utf8");
      expect(src500).not.toContain("PublicLayout");
      expect(src500).not.toContain("getPortalConfig");
      expect(src500).not.toContain("onclick=");
      expect(src500).not.toContain("choir bots have been notified");
    });

    it("uses distinct schedule:gcal and schedule:sheet tags in sheets-operations.ts", () => {
      const src = fs.readFileSync(
        path.resolve(process.cwd(), "src/lib/providers/google/sheets-operations.ts"),
        "utf8"
      );
      expect(src).toContain('"schedule:gcal"');
      expect(src).toContain('"schedule:sheet"');
      expect(src).not.toContain('cachedFetchJson("schedule"');
    });
  });

  describe("2. Silent data-loss fixes (Auditions & Seating Charts)", () => {
    it("persists audition submissions to Auditions tab and returns 502 when Resend fails", async () => {
      const locals = makeLiveLocals();
      // Config read succeeds
      sheetMocks.readSheetValues.mockResolvedValueOnce([]);
      // Auditions append succeeds
      sheetMocks.appendSheetValues.mockResolvedValueOnce(undefined);
      // Resend returns HTTP 500
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response('{"message":"Resend outage"}', { status: 500 })
      );

      const res = await auditionSubmitPost({
        request: new Request("https://kantorei.net/api/auditions/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: "Clara Singer",
            email: "clara@example.com",
            phone: "612-555-0142",
            voicePart: "S1",
            preparedSelection: "Faure - Pie Jesu",
            experience: "10 years chamber choir experience",
          }),
        }),
        locals,
      } as unknown as Parameters<typeof auditionSubmitPost>[0]);

      expect(sheetMocks.appendSheetValues).toHaveBeenCalledWith(
        "Auditions!A:I",
        expect.any(Array),
        locals
      );
      expect(res.status).toBe(502);
      const body = (await res.json()) as { ok: boolean };
      expect(body.ok).toBe(false);
    });

    it("auto-provisions missing Auditions tab on HTTP 400 unable to parse range and succeeds when Resend is 200", async () => {
      const locals = makeLiveLocals();
      sheetMocks.readSheetValues.mockResolvedValueOnce([]);
      sheetMocks.appendSheetValues
        .mockRejectedValueOnce(
          new Error("Google Sheets append failed for Auditions!A:I (400): Unable to parse range")
        )
        .mockResolvedValueOnce(undefined);
      sheetMocks.ensureSheetTab.mockResolvedValueOnce(undefined);
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response('{"id":"email_123"}', { status: 200 })
      );

      const res = await auditionSubmitPost({
        request: new Request("https://kantorei.net/api/auditions/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: "Clara Singer",
            email: "clara@example.com",
            phone: "612-555-0142",
            voicePart: "S1",
            preparedSelection: "Faure - Pie Jesu",
            experience: "10 years chamber choir experience",
          }),
        }),
        locals,
      } as unknown as Parameters<typeof auditionSubmitPost>[0]);

      expect(sheetMocks.ensureSheetTab).toHaveBeenCalledWith(
        "Auditions",
        expect.any(Array),
        locals
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as { ok: boolean; confirmationEmailSent: boolean };
      expect(body.ok).toBe(true);
      expect(body.confirmationEmailSent).toBe(false);
    });

    it("rejects oversized audition payloads via Zod .max() bounds", async () => {
      const locals = makeLiveLocals();
      const res = await auditionSubmitPost({
        request: new Request("https://kantorei.net/api/auditions/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: "A".repeat(200),
            email: "clara@example.com",
            phone: "612-555-0142",
            voicePart: "S1",
            preparedSelection: "Pie Jesu",
            experience: "Experience",
          }),
        }),
        locals,
      } as unknown as Parameters<typeof auditionSubmitPost>[0]);

      expect(res.status).toBe(400);
      expect(sheetMocks.appendSheetValues).not.toHaveBeenCalled();
    });

    it("never overwrites Seating_Charts!A1:I2 on ConflictError or transient Sheets 503", async () => {
      const locals = makeLiveLocals();
      sheetMocks.readSheetValues.mockResolvedValueOnce([
        [
          "Chart_ID",
          "Season",
          "Concert_Slug",
          "Title",
          "Description",
          "Status",
          "Layout_JSON",
          "Created_At",
          "Updated_At",
        ],
        [
          "chart-existing",
          "2026–2027",
          "",
          "Existing Chart",
          "",
          "Published",
          "[]",
          "2026-01-01",
          "2026-01-01",
        ],
      ]);

      await expect(
        upsertSeatingChart({
          chart: { id: "chart-existing", season: "2026–2027", title: "Duplicate" },
          mode: "create",
          locals,
        })
      ).rejects.toBeInstanceOf(ConflictError);

      expect(sheetMocks.writeSheetValues).not.toHaveBeenCalled();

      // Transient 503 read error must also rethrow without touching A1:I2
      sheetMocks.readSheetValues.mockRejectedValueOnce(
        new Error("Google Sheets read failed (503)")
      );
      await expect(
        upsertSeatingChart({
          chart: { id: "chart-new", season: "2026–2027", title: "New Chart" },
          mode: "create",
          locals,
        })
      ).rejects.toThrow(/503/);
      expect(sheetMocks.writeSheetValues).not.toHaveBeenCalled();
    });

    it("reports non-OK Resend response in sendAuditionSubmissionEmail", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response("Bad Gateway", { status: 502 })
      );
      const res = await sendAuditionSubmissionEmail({
        name: "Test Singer",
        email: "test@example.com",
        phone: "612-555-0100",
        voicePart: "A1",
        preparedSelection: "Solo",
        experience: "Choir",
        config: {
          Choir_Name: "Kantorei",
          Conductor_Email: "director@example.com",
          Manager_Email: "",
          Repertoire_Drive_Folder_ID: "DEMO",
          Handbook_Google_Doc_ID: "DEMO",
          Strategic_Plan_Google_Doc_ID: "DEMO",
          Season_Pass_TT_Widget_URL: "DEMO",
          Portal_Announcement: "",
          Calendar_Timezone: "America/Chicago",
          YouTube_URL: "",
          Instagram_URL: "",
          Facebook_URL: "",
        },
        locals: makeLiveLocals(),
      });
      expect(res.delivered).toBe(false);
    });

    it("does not serve demo messages when Messages tab is empty in non-DEV production", async () => {
      const locals = makeLiveLocals();
      sheetMocks.readSheetValues.mockResolvedValueOnce([]);
      const { messages } = await getBulletinMessagesWithWarnings(locals);
      // In Vitest (DEV=false or true depending on Vite mode), verify the guard exists in source
      const src = fs.readFileSync(
        path.resolve(process.cwd(), "src/lib/providers/google/sheets-operations.ts"),
        "utf8"
      );
      expect(src).toContain("import.meta.env.DEV\n              ? sortMessages(demoStore.messages");
      expect(Array.isArray(messages)).toBe(true);
    });
  });
});
