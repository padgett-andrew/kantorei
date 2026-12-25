import { generateKeyPairSync } from "node:crypto";
import type { AstroCookies } from "astro";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("astro:middleware", () => ({
  defineMiddleware: (fn: unknown) => fn,
}));

import {
  DEMO_ROLE_EMAIL_COOKIE,
  PUBLIC_DEMO_PERSONAS,
  resolveAuthenticatedSinger,
} from "../src/lib/auth";
import { buildCacheUrl, cachedFetchJson, clearMemoryCache } from "../src/lib/cache";
import { purgePortalCaches } from "../src/lib/client-logout";
import { getCalendarFeedToken, verifyCalendarFeedToken } from "../src/lib/domain/calendar";
import { sanitizeHandbookHtml } from "../src/lib/domain/sanitize";
import {
  assertPublicDemoIsolation,
  DEMO_FORBIDDEN_LIVE_CREDENTIALS,
  isPublicDemoMode,
  isSandboxSheetMode,
} from "../src/lib/env";
import {
  ConflictError,
  clearGoogleTokenCache,
  getGoogleAccessToken,
  NotFoundError,
} from "../src/lib/providers/google/client";
import { driveListQuery } from "../src/lib/providers/google/drive-repertoire";
import { upsertSeatingChart } from "../src/lib/providers/google/mutations-seating-bulletin";
import { resetPublicRateLimitState } from "../src/lib/public-rate-limit";
import { computeInstantVelocity, endSwipe, moveSwipe, startSwipe } from "../src/lib/sheet-swipe";
import { onRequest } from "../src/middleware";
import { POST as cachePurgePost } from "../src/pages/api/admin/cache-purge";
import { POST as demoPersonaPost } from "../src/pages/api/auth/demo-persona";
import { POST as otpSendPost } from "../src/pages/api/auth/otp/send";
import { POST as otpVerifyPost } from "../src/pages/api/auth/otp/verify";
import { GET as calendarIcsGet } from "../src/pages/api/calendar.ics";
import { clearHealthCheckCache, GET as healthGet } from "../src/pages/api/health";
import { POST as messagesPost } from "../src/pages/api/messages";
import { sanitizeFilename, sliceBytesForRange } from "../src/pages/api/music/[fileId]";
import { POST as subscribePost } from "../src/pages/api/subscribe";
import type { Singer } from "../src/types/portal";

const PROD_SECRET = "test-prod-secret-key-at-least-32-chars!!";

function makeLocals(env: Record<string, string | undefined> = {}, singer?: Singer): App.Locals {
  return {
    requestOrigin: "https://demo.kantorei.apadgett.com",
    env,
    ...(singer ? { singer } : {}),
  } as unknown as App.Locals;
}

function createMockCookies(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  const cookies = {
    get: (name: string) => (store.has(name) ? { value: store.get(name)! } : undefined),
    has: (name: string) => store.has(name),
    set: (name: string, value: string) => {
      store.set(name, value);
    },
    delete: (name: string) => {
      store.delete(name);
    },
  } as unknown as AstroCookies;
  return { cookies, store };
}

describe("Public Demo Isolation, Cherry-Picked Hardening & P1 Security Fixes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearMemoryCache();
    clearHealthCheckCache();
    resetPublicRateLimitState();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("1. Fail-closed PUBLIC_DEMO_MODE boot guard & 3-role persona switcher", () => {
    it("allows PUBLIC_DEMO_MODE=true when zero live credentials are bound and hydrates fictional demo personas", async () => {
      const locals = makeLocals({ ENVIRONMENT: "preview", PUBLIC_DEMO_MODE: "true" });
      expect(assertPublicDemoIsolation(locals)).toEqual({ ok: true });
      expect(isPublicDemoMode(locals)).toBe(true);
      expect(isSandboxSheetMode(locals)).toBe(true);

      const { cookies } = createMockCookies();
      const resolved = await resolveAuthenticatedSinger(cookies, locals);
      expect(resolved.singer?.email).toBe("director@example.com");
      expect(resolved.singer?.role).toBe("Admin");
      expect(resolved.isDevPreview).toBe(false);

      // Health returns 200 demo payload without external probes
      const fetchSpy = vi.spyOn(globalThis, "fetch");
      const healthRes = await healthGet({ locals } as unknown as Parameters<typeof healthGet>[0]);
      expect(healthRes.status).toBe(200);
      expect(fetchSpy).not.toHaveBeenCalled();
      const healthJson = (await healthRes.json()) as { status: string; mode?: string };
      expect(healthJson.status).toBe("healthy");
      expect(healthJson.mode).toBe("public-demo");
    });

    it("refuses ALL requests with HTTP 503 if PUBLIC_DEMO_MODE=true alongside ANY forbidden live credential", async () => {
      for (const forbiddenKey of DEMO_FORBIDDEN_LIVE_CREDENTIALS) {
        const locals = makeLocals({
          ENVIRONMENT: "preview",
          PUBLIC_DEMO_MODE: "true",
          [forbiddenKey]: "bound-live-value",
        });

        const isolation = assertPublicDemoIsolation(locals);
        expect(isolation.ok).toBe(false);
        expect(isPublicDemoMode(locals)).toBe(false);

        const next = vi.fn(async () => new Response("should not run", { status: 200 }));
        const { cookies } = createMockCookies();
        const res = await onRequest(
          {
            url: new URL("https://demo.kantorei.apadgett.com/portal"),
            request: new Request("https://demo.kantorei.apadgett.com/portal"),
            cookies,
            locals,
            redirect: (loc: string) =>
              new Response(null, { status: 302, headers: { Location: loc } }),
          } as unknown as Parameters<typeof onRequest>[0],
          next
        );

        expect(res).toBeInstanceOf(Response);
        const response = res as Response;
        expect(response.status, `expected 503 when ${forbiddenKey} is bound`).toBe(503);
        expect(response.headers.get("cache-control")).toBe("no-store");
        expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
        expect(next).not.toHaveBeenCalled();
        const text = await response.text();
        expect(text).not.toContain("bound-live-value");
      }
    });

    it("switches roles across all 3 canonical demo personas via POST /api/auth/demo-persona and rejects non-demo calls", async () => {
      // Blocked when PUBLIC_DEMO_MODE is off
      const prodLocals = makeLocals({ ENVIRONMENT: "production", AUTH_SECRET: PROD_SECRET });
      const { cookies: prodCookies } = createMockCookies();
      const blocked = await demoPersonaPost({
        request: new Request("https://kantoreimn.org/api/auth/demo-persona", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: "elena.rostova@example.com" }),
        }),
        url: new URL("https://kantoreimn.org/api/auth/demo-persona"),
        cookies: prodCookies,
        locals: prodLocals,
      } as unknown as Parameters<typeof demoPersonaPost>[0]);
      expect(blocked.status).toBe(403);

      // Works cleanly in PUBLIC_DEMO_MODE
      const demoLocals = makeLocals({ ENVIRONMENT: "preview", PUBLIC_DEMO_MODE: "true" });
      for (const persona of PUBLIC_DEMO_PERSONAS) {
        const { cookies, store } = createMockCookies();
        const res = await demoPersonaPost({
          request: new Request("https://demo.kantorei.apadgett.com/api/auth/demo-persona", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: persona.email }),
          }),
          url: new URL("https://demo.kantorei.apadgett.com/api/auth/demo-persona"),
          cookies,
          locals: demoLocals,
        } as unknown as Parameters<typeof demoPersonaPost>[0]);
        expect(res.status).toBe(200);
        expect(store.get(DEMO_ROLE_EMAIL_COOKIE)).toBe(persona.email);

        const resolved = await resolveAuthenticatedSinger(cookies, demoLocals);
        expect(resolved.singer?.email).toBe(persona.email);
      }
    });
  });

  describe("2. Per-singer revocable HMAC .ics calendar feed tokens", () => {
    it("accepts active singer tokens and revokes inactive or removed singers immediately", async () => {
      const demoLocals = makeLocals({ ENVIRONMENT: "preview", PUBLIC_DEMO_MODE: "true" });

      // Active singer token works
      const activeToken = await getCalendarFeedToken("elena.rostova@example.com", demoLocals);
      const verified = await verifyCalendarFeedToken(activeToken, demoLocals);
      expect(verified).toEqual({ valid: true, email: "elena.rostova@example.com" });

      const okRes = await calendarIcsGet({
        url: new URL(`https://demo.kantorei.apadgett.com/api/calendar.ics?token=${activeToken}`),
        locals: demoLocals,
      } as unknown as Parameters<typeof calendarIcsGet>[0]);
      expect(okRes.status).toBe(200);
      expect(okRes.headers.get("cache-control")).toBe("private, no-store");

      // Validly signed token for a former/removed singer is rejected with 401
      const formerToken = await getCalendarFeedToken("former.singer@example.com", demoLocals);
      const revokedRes = await calendarIcsGet({
        url: new URL(`https://demo.kantorei.apadgett.com/api/calendar.ics?token=${formerToken}`),
        locals: demoLocals,
      } as unknown as Parameters<typeof calendarIcsGet>[0]);
      expect(revokedRes.status).toBe(401);

      // Legacy static token without email payload is rejected
      const legacyRes = await calendarIcsGet({
        url: new URL(
          "https://demo.kantorei.apadgett.com/api/calendar.ics?token=EXAMPLE_LEGACY_TOKEN"
        ),
        locals: demoLocals,
      } as unknown as Parameters<typeof calendarIcsGet>[0]);
      expect(legacyRes.status).toBe(401);
    });
  });

  describe("3. RFC 9110 suffix byte ranges, HTTP 416, filename sanitization & sanitizeHandbookHtml", () => {
    it("supports suffix byte ranges, returns 416 on invalid ranges, and strips leading dots in filenames", async () => {
      const data = new TextEncoder().encode("0123456789");

      const suffixRes = sliceBytesForRange(data, "bytes=-4", "application/pdf", "score.pdf", false);
      expect(suffixRes.status).toBe(206);
      expect(suffixRes.headers.get("content-range")).toBe("bytes 6-9/10");
      expect(await suffixRes.text()).toBe("6789");

      const oobRes = sliceBytesForRange(data, "bytes=50-60", "application/pdf", "score.pdf", false);
      expect(oobRes.status).toBe(416);
      expect(oobRes.headers.get("content-range")).toBe("bytes */10");

      const emptyRangeRes = sliceBytesForRange(
        data,
        "bytes=-",
        "application/pdf",
        "score.pdf",
        false
      );
      expect(emptyRangeRes.status).toBe(416);

      expect(sanitizeFilename("...hidden/../../score.pdf")).toBe("hidden_.._.._score.pdf");
      expect(sanitizeFilename("....")).toBe("repertoire-file");
      expect(sanitizeFilename("a".repeat(200)).length).toBe(120);
    });

    it("rejects protocol-relative // and backslash URLs in sanitizeHandbookHtml", () => {
      const html = sanitizeHandbookHtml(
        '<p><a href="//evil.example/phish">Proto</a> <a href="/\\evil.example">Backslash</a> <a href="https://kantoreimn.org/concerts">Safe</a></p>'
      );
      expect(html).not.toContain("//evil.example");
      expect(html).not.toContain("/\\evil.example");
      expect(html).toContain('href="#"');
      expect(html).toContain('href="https://kantoreimn.org/concerts"');
    });
  });

  describe("4. Sender anti-spoofing, OTP malformed JSON 400, seating update NotFoundError & Admin cache purge", () => {
    it("derives POST /api/messages sender strictly from locals.singer (ignores spoofed fromName/fromEmail)", async () => {
      const leader: Singer = {
        email: "elena.rostova@example.com",
        name: "Elena Rostova",
        voicePart: "S1",
        sectionGroup: "Soprano",
        role: "Section_Leader",
        phone: "612-555-0101",
        active: true,
        status: "Active",
      };
      const locals = makeLocals({ ENVIRONMENT: "preview", PUBLIC_DEMO_MODE: "true" }, leader);

      const res = await messagesPost({
        request: new Request("https://demo.kantorei.apadgett.com/api/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fromName: "Spoofed Artistic Director",
            fromEmail: "spoofed@example.com",
            subject: "Sectional reminder",
            bodyText: "Meet at 6:15 PM in the chapel.",
          }),
        }),
        locals,
      } as unknown as Parameters<typeof messagesPost>[0]);

      expect(res.status).toBe(201);
      const data = (await res.json()) as { message: { fromName: string; fromEmail: string } };
      expect(data.message.fromName).toBe("Elena Rostova");
      expect(data.message.fromEmail).toBe("elena.rostova@example.com");
    });

    it("returns HTTP 400 on malformed JSON in both /api/auth/otp/send and /api/auth/otp/verify", async () => {
      const locals = makeLocals({ ENVIRONMENT: "production", AUTH_SECRET: PROD_SECRET });
      const { cookies } = createMockCookies();

      const sendRes = await otpSendPost({
        request: new Request("https://kantoreimn.org/api/auth/otp/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{not-valid-json",
        }),
        url: new URL("https://kantoreimn.org/api/auth/otp/send"),
        cookies,
        locals,
      } as unknown as Parameters<typeof otpSendPost>[0]);
      expect(sendRes.status).toBe(400);

      const verifyRes = await otpVerifyPost({
        request: new Request("https://kantoreimn.org/api/auth/otp/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{not-valid-json",
        }),
        url: new URL("https://kantoreimn.org/api/auth/otp/verify"),
        cookies,
        locals,
      } as unknown as Parameters<typeof otpVerifyPost>[0]);
      expect(verifyRes.status).toBe(400);
    });

    it("throws NotFoundError when upsertSeatingChart mode='update' targets a missing chart ID", async () => {
      const locals = makeLocals({ ENVIRONMENT: "preview", PUBLIC_DEMO_MODE: "true" });
      await expect(
        upsertSeatingChart({
          mode: "update",
          chart: {
            id: "non-existent-chart-id-999",
            title: "Ghost Chart",
            season: "2026-2027",
          },
          locals,
        })
      ).rejects.toBeInstanceOf(NotFoundError);

      const uniqueId = `test-chart-${Date.now()}`;
      await upsertSeatingChart({
        mode: "create",
        chart: {
          id: uniqueId,
          title: "First Chart",
          season: "2026-2027",
        },
        locals,
      });

      await expect(
        upsertSeatingChart({
          mode: "create",
          chart: {
            id: uniqueId,
            title: "Duplicate Chart",
            season: "2026-2027",
          },
          locals,
        })
      ).rejects.toBeInstanceOf(ConflictError);
    });

    it("enforces Admin role on POST /api/admin/cache-purge and purges memory + edge caches", async () => {
      const singer: Singer = {
        email: "claire.lindqvist@example.com",
        name: "Claire Lindqvist",
        voicePart: "S1",
        sectionGroup: "Soprano",
        role: "Singer",
        phone: "",
        active: true,
        status: "Active",
      };
      const admin: Singer = { ...singer, email: "director@example.com", role: "Admin" };

      const forbiddenRes = await cachePurgePost({
        locals: makeLocals({ ENVIRONMENT: "preview", PUBLIC_DEMO_MODE: "true" }, singer),
      } as unknown as Parameters<typeof cachePurgePost>[0]);
      expect(forbiddenRes.status).toBe(403);

      const adminLocals = makeLocals({ ENVIRONMENT: "preview", PUBLIC_DEMO_MODE: "true" }, admin);
      const deletedKeys: string[] = [];
      vi.stubGlobal("caches", {
        default: {
          match: vi.fn(async () => undefined),
          put: vi.fn(async () => undefined),
          delete: vi.fn(async (key: string) => {
            deletedKeys.push(key);
            return true;
          }),
        },
      });

      await cachedFetchJson("config", 60, async () => ({ test: 1 }), adminLocals);
      const okRes = await cachePurgePost({
        locals: adminLocals,
      } as unknown as Parameters<typeof cachePurgePost>[0]);
      expect(okRes.status).toBe(200);
      expect(deletedKeys).toContain(buildCacheUrl("config", adminLocals));

      vi.unstubAllGlobals();
    });

    it("rate limits excessive POST /api/subscribe requests from the same IP with HTTP 429", async () => {
      const locals = makeLocals({ ENVIRONMENT: "preview", PUBLIC_DEMO_MODE: "true" });
      for (let i = 0; i < 10; i += 1) {
        const res = await subscribePost({
          request: new Request("https://demo.kantorei.apadgett.com/api/subscribe", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "cf-connecting-ip": "198.51.100.42",
            },
            body: JSON.stringify({ email: `patron-${i}@example.com` }),
          }),
          locals,
        } as unknown as Parameters<typeof subscribePost>[0]);
        expect(res.status).toBe(200);
      }

      const throttled = await subscribePost({
        request: new Request("https://demo.kantorei.apadgett.com/api/subscribe", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "cf-connecting-ip": "198.51.100.42",
          },
          body: JSON.stringify({ email: "patron-overflow@example.com" }),
        }),
        locals,
      } as unknown as Parameters<typeof subscribePost>[0]);
      expect(throttled.status).toBe(429);
      expect(Number(throttled.headers.get("retry-after"))).toBeGreaterThan(0);
    });
  });

  describe("5. Google OAuth single-flight dedupe, Drive pagination, logout cache purge & swipe physics", () => {
    it("deduplicates concurrent Google OAuth token exchanges per clientEmail and paginates driveListQuery", async () => {
      clearGoogleTokenCache();
      const { privateKey } = generateKeyPairSync("rsa", {
        modulusLength: 2048,
        privateKeyEncoding: { type: "pkcs8", format: "pem" },
        publicKeyEncoding: { type: "spki", format: "pem" },
      });

      const locals = makeLocals({
        ENVIRONMENT: "production",
        GOOGLE_SERVICE_ACCOUNT_EMAIL: "svc-dedupe@example.iam.gserviceaccount.com",
        GOOGLE_PRIVATE_KEY: privateKey,
      });

      let tokenExchangeCount = 0;
      const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes("oauth2.googleapis.com/token")) {
          tokenExchangeCount += 1;
          return new Response(
            JSON.stringify({ access_token: "tok-single-flight", expires_in: 3600 }),
            {
              status: 200,
            }
          );
        }
        if (url.includes("pageToken=page-2")) {
          return new Response(
            JSON.stringify({
              files: [{ id: "f2", name: "Page2.pdf", mimeType: "application/pdf" }],
            }),
            { status: 200 }
          );
        }
        return new Response(
          JSON.stringify({
            nextPageToken: "page-2",
            files: [{ id: "f1", name: "Page1.pdf", mimeType: "application/pdf" }],
          }),
          { status: 200 }
        );
      });

      const tokens = await Promise.all([
        getGoogleAccessToken(locals),
        getGoogleAccessToken(locals),
        getGoogleAccessToken(locals),
        getGoogleAccessToken(locals),
        getGoogleAccessToken(locals),
      ]);
      expect(tokens).toEqual([
        "tok-single-flight",
        "tok-single-flight",
        "tok-single-flight",
        "tok-single-flight",
        "tok-single-flight",
      ]);
      expect(tokenExchangeCount).toBe(1);

      const files = await driveListQuery("'root' in parents and trashed = false", locals);
      expect(files.map((f) => f.id)).toEqual(["f1", "f2"]);
      expect(fetchSpy).toHaveBeenCalledTimes(3); // 1 token exchange + 2 Drive pages
      clearGoogleTokenCache();
    });

    it("purges /portal* CacheStorage entries via purgePortalCaches and computes swipe dismiss physics", async () => {
      const deleted: string[] = [];
      const mockCache = {
        keys: vi.fn(async () => [
          new Request("https://kantoreimn.org/portal"),
          new Request("https://kantoreimn.org/portal/directory"),
          new Request("https://kantoreimn.org/concerts"),
        ]),
        delete: vi.fn(async (req: Request) => {
          deleted.push(new URL(req.url).pathname);
          return true;
        }),
      };

      vi.stubGlobal("window", {
        caches: {
          keys: vi.fn(async () => ["kantorei-sw-v4"]),
          open: vi.fn(async () => mockCache),
        },
      });

      await purgePortalCaches();
      expect(deleted).toEqual(["/portal", "/portal/directory"]);
      vi.unstubAllGlobals();

      // Verify inlined sheet-swipe physics
      let s = startSwipe(100, 100, 1000, false);
      s = moveSwipe(s, 100, 160, 1040, { expanded: false, bodyScrollTop: 0 }).state;
      s = moveSwipe(s, 100, 210, 1080, { expanded: false, bodyScrollTop: 0 }).state;
      expect(computeInstantVelocity(s.samples)).toBeGreaterThan(1);
      expect(endSwipe(s, { expanded: false }, 1090)).toBe("dismiss");
    });
  });
});
