import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { acquireBodyScrollLock, resetBodyScrollLockForTests } from "../src/lib/body-scroll-lock";
import {
  buildCacheUrl,
  cachedFetchJson,
  clearMemoryCache,
  invalidateCacheTag,
} from "../src/lib/cache";
import { sendAuditionSubmissionEmail } from "../src/lib/providers/email/email-auditions";
import {
  ConflictError,
  fetchWithRetry,
  isMissingSheetTabError,
} from "../src/lib/providers/google/client";
import { POST as auditionSubmitPost } from "../src/pages/api/auditions/submit";
import { clearHealthCheckCache, GET as healthGet } from "../src/pages/api/health";
import { POST as telemetryPost } from "../src/pages/api/telemetry";

const rootDir = path.resolve(import.meta.dirname, "..");

function makeLocals(
  env: Record<string, string | undefined> = {},
  requestOrigin?: string
): App.Locals {
  return {
    ...(requestOrigin ? { requestOrigin } : {}),
    runtime: { env },
  } as unknown as App.Locals;
}

describe("Platform v1.7 Hardening, Cache Isolation, Dialog, Google Client & Telemetry", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearMemoryCache();
    clearHealthCheckCache();
    resetBodyScrollLockForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe("1. Body scroll lock ref-counting & Dialog invariants", () => {
    it("ref-counts overlapping body scroll locks and restores original overflow only after the final release", () => {
      const body = { style: { overflow: "auto" } };
      vi.stubGlobal("document", { body });

      const releaseFirst = acquireBodyScrollLock();
      expect(body.style.overflow).toBe("hidden");

      const releaseSecond = acquireBodyScrollLock();
      expect(body.style.overflow).toBe("hidden");

      // Closing first overlay while second is still open keeps body locked
      releaseFirst();
      releaseFirst(); // Idempotent double-release must not decrement twice
      expect(body.style.overflow).toBe("hidden");

      // Closing final overlay restores original overflow
      releaseSecond();
      expect(body.style.overflow).toBe("auto");
    });

    it("hardens Dialog.tsx against drag-select backdrop closes, double Escape, w-screen, and p-0/p-3 conflicts", () => {
      const dialogSrc = fs.readFileSync(path.join(rootDir, "src/components/ui/Dialog.tsx"), "utf8");
      expect(dialogSrc).toContain('"pointerdown"');
      expect(dialogSrc).toContain("pointerDownOnBackdrop");
      expect(dialogSrc).toContain("onCancel");
      expect(dialogSrc).toContain("onClose");
      expect(dialogSrc).not.toContain('e.key === "Escape"');
      expect(dialogSrc).toContain("acquireBodyScrollLock");
      expect(dialogSrc).toContain("w-full");
      expect(dialogSrc).not.toContain("w-screen");
      expect(dialogSrc).toContain("cn(");
    });
  });

  describe("2. Cache isolation, canonical origin, and per-key generation guards", () => {
    it("prefers canonical PUBLIC_SITE_URL over requestOrigin so apex and www share invalidation keys", () => {
      const apexLocals = makeLocals(
        { PUBLIC_SITE_URL: "https://kantorei.net" },
        "https://kantorei.net"
      );
      const wwwLocals = makeLocals(
        { PUBLIC_SITE_URL: "https://kantorei.net" },
        "https://www.kantorei.net"
      );
      expect(buildCacheUrl("concerts", apexLocals)).toBe(buildCacheUrl("concerts", wwwLocals));
    });

    it("returns isolated clones from concurrent inFlight deduplication", async () => {
      const locals = makeLocals({}, "https://kantorei.net");
      const [a, b] = await Promise.all([
        cachedFetchJson(
          "concerts",
          60,
          async () => {
            await new Promise((r) => setTimeout(r, 10));
            return { items: ["Advent"] };
          },
          locals
        ),
        cachedFetchJson("concerts", 60, async () => ({ items: ["ShouldNotRun"] }), locals),
      ]);

      a.items.push("Mutated");
      expect(b.items).toEqual(["Advent"]);
    });

    it("checks per-key generation across edgeCache await without dropping unrelated concurrent fills", async () => {
      let resolveEdgeMatch: ((res: Response) => void) | undefined;
      const fakeEdgeCache = {
        match: vi.fn(
          () =>
            new Promise<Response | undefined>((resolve) => {
              resolveEdgeMatch = resolve;
            })
        ),
        put: vi.fn(async () => undefined),
        delete: vi.fn(async () => true),
      };
      vi.stubGlobal("caches", { default: fakeEdgeCache });

      const locals = makeLocals({ PUBLIC_SITE_URL: "https://kantorei.net" });
      let freshCalls = 0;

      const concertsPromise = cachedFetchJson(
        "concerts",
        60,
        async () => {
          freshCalls += 1;
          return { version: "fresh" };
        },
        locals
      );

      // Invalidate concerts while readEdgeEnvelope is awaiting
      await invalidateCacheTag("concerts", locals);

      // Edge cache now resolves with stale envelope — must be ignored and re-fetched fresh
      resolveEdgeMatch?.(
        new Response(
          JSON.stringify({
            __kantoreiCache: 1,
            data: { version: "stale-edge" },
            fetchedAt: Date.now(),
            freshUntil: Date.now() + 60_000,
            staleUntil: Date.now() + 120_000,
          }),
          { status: 200 }
        )
      );

      const result = await concertsPromise;
      expect(result.version).toBe("fresh");
      expect(freshCalls).toBe(1);
    });
  });

  describe("3. Google client, Auditions input hardening & Health btoa safety", () => {
    it("cancels response body on retryable HTTP 429/503 responses in fetchWithRetry", async () => {
      const cancelSpy = vi.fn(async () => undefined);
      const retryableRes = {
        status: 429,
        ok: false,
        headers: new Headers(),
        body: { cancel: cancelSpy },
      } as unknown as Response;

      vi.spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(retryableRes)
        .mockResolvedValueOnce(new Response('{"ok":true}', { status: 200 }));

      const res = await fetchWithRetry("https://sheets.googleapis.com/v4/test", undefined, 1, 1);
      expect(res.status).toBe(200);
      expect(cancelSpy).toHaveBeenCalledTimes(1);
    });

    it("narrows isMissingSheetTabError strictly to HTTP 400 unable to parse range", () => {
      expect(
        isMissingSheetTabError(
          new Error(
            "Google Sheets read failed for Seating_Charts!A1:I (400): Unable to parse range"
          )
        )
      ).toBe(true);
      expect(
        isMissingSheetTabError(
          new Error(
            "Google Sheets write failed for Seating_Charts!A1:I (400): Invalid range syntax"
          )
        )
      ).toBe(false);
      expect(
        isMissingSheetTabError(
          new Error(
            "Google Sheets read failed for Seating_Charts!A1:I (400): Requested entity not found"
          )
        )
      ).toBe(false);
      expect(isMissingSheetTabError(new ConflictError("Unable to parse range (400)"))).toBe(false);
    });

    it("rejects JSON null and malformed JSON with 400 on /api/auditions/submit and strips CR/LF from email subjects", async () => {
      const nullRes = await auditionSubmitPost({
        request: new Request("https://kantorei.net/api/auditions/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "null",
        }),
        locals: makeLocals({ ENVIRONMENT: "development" }),
      } as unknown as Parameters<typeof auditionSubmitPost>[0]);
      expect(nullRes.status).toBe(400);

      const badJsonRes = await auditionSubmitPost({
        request: new Request("https://kantorei.net/api/auditions/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{not-json",
        }),
        locals: makeLocals({ ENVIRONMENT: "development" }),
      } as unknown as Parameters<typeof auditionSubmitPost>[0]);
      expect(badJsonRes.status).toBe(400);

      const fetchSpy = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response('{"id":"email_1"}', { status: 200 }));

      await sendAuditionSubmissionEmail({
        name: "Clara\r\nBcc: attacker@example.com",
        email: "clara@example.com",
        phone: "612-555-0101",
        voicePart: "S1",
        preparedSelection: "Ave Verum",
        experience: "Chamber choir",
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
        locals: makeLocals({ ENVIRONMENT: "production", RESEND_API_KEY: "re_live_123" }),
      });

      const callBody = JSON.parse(String(fetchSpy.mock.calls[0]?.[1]?.body ?? "{}")) as {
        subject?: string;
      };
      expect(callBody.subject).not.toMatch(/[\r\n]/);
      expect(callBody.subject).toBe("[Kantorei Audition] Clara Bcc: attacker@example.com (S1)");
    });

    it("catches invalid non-Latin1 Ticket Tailor keys inside health check try/catch without crashing", async () => {
      const res = await healthGet({
        locals: makeLocals({
          ENVIRONMENT: "development",
          TICKET_TAILOR_API_KEY: "sk_bad_key_\u2603",
        }),
      } as unknown as Parameters<typeof healthGet>[0]);

      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        status: string;
        services: { ticketTailor?: { status: string } };
      };
      expect(body.status).toBe("degraded");
      expect(body.services.ticketTailor?.status).toBe("error");
    });
  });

  describe("4. Track 3 Lightweight Zero-Third-Party Observability (/api/telemetry)", () => {
    it("accepts Web Vitals and client errors with 204, stripping query strings and redacting email PII", async () => {
      const logSpy = vi.spyOn(console, "log").mockImplementation(() => undefined);

      const vitalRes = await telemetryPost({
        request: new Request("https://kantorei.net/api/telemetry", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "vital",
            metric: "LCP",
            value: 1420.5,
            rating: "good",
            path: "/concerts?secret_token=abc&email=test@example.com#top",
          }),
        }),
      } as unknown as Parameters<typeof telemetryPost>[0]);

      expect(vitalRes.status).toBe(204);
      expect(vitalRes.headers.get("cache-control")).toBe("no-store");
      const vitalLog = JSON.parse(String(logSpy.mock.calls[0]?.[0])) as Record<string, unknown>;
      expect(vitalLog.event).toBe("client_web_vital");
      expect(vitalLog.metric).toBe("LCP");
      expect(vitalLog.path).toBe("/concerts");

      const errRes = await telemetryPost({
        request: new Request("https://kantorei.net/api/telemetry", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "error",
            name: "TypeError",
            message: "Failed loading user elena.rostova@example.com",
            source: "https://kantorei.net/_astro/app.js?token=secret",
            line: 42,
            col: 10,
            path: "/portal/music?doc=123",
          }),
        }),
      } as unknown as Parameters<typeof telemetryPost>[0]);

      expect(errRes.status).toBe(204);
      const errLog = JSON.parse(String(logSpy.mock.calls[1]?.[0])) as Record<string, unknown>;
      expect(errLog.event).toBe("client_runtime_error");
      expect(errLog.message).toBe("Failed loading user [redacted-email]");
      expect(errLog.source).toBe("/_astro/app.js");
      expect(errLog.path).toBe("/portal/music");
    });

    it("rejects invalid schemas and oversized payloads on /api/telemetry", async () => {
      const badSchemaRes = await telemetryPost({
        request: new Request("https://kantorei.net/api/telemetry", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "vital",
            metric: "TTFB",
            value: 100,
            path: "/",
            extraField: "disallowed",
          }),
        }),
      } as unknown as Parameters<typeof telemetryPost>[0]);
      expect(badSchemaRes.status).toBe(400);

      const oversizedRes = await telemetryPost({
        request: new Request("https://kantorei.net/api/telemetry", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "error",
            name: "Error",
            message: "x".repeat(5000),
            path: "/",
          }),
        }),
      } as unknown as Parameters<typeof telemetryPost>[0]);
      expect(oversizedRes.status).toBe(413);
    });
  });
});
