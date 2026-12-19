import fs from "node:fs";
import path from "node:path";
import type { AstroCookies } from "astro";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getRoster: vi.fn(),
  getSchedule: vi.fn(),
  getPortalConfig: vi.fn(),
  addSubscriberToMailerLite: vi.fn(),
  exchangeGoogleCodeForVerifiedEmail: vi.fn(),
}));

vi.mock("../src/lib/providers/google/sheets-operations", async () => {
  const actual = await vi.importActual<
    typeof import("../src/lib/providers/google/sheets-operations")
  >("../src/lib/providers/google/sheets-operations");
  return {
    ...actual,
    getRoster: mocks.getRoster,
    getSchedule: mocks.getSchedule,
  };
});

vi.mock("../src/lib/providers/google/sheets-config", async () => {
  const actual = await vi.importActual<typeof import("../src/lib/providers/google/sheets-config")>(
    "../src/lib/providers/google/sheets-config"
  );
  return {
    ...actual,
    getPortalConfig: mocks.getPortalConfig,
  };
});

vi.mock("../src/lib/providers/mailerlite", async () => {
  const actual = await vi.importActual<typeof import("../src/lib/providers/mailerlite")>(
    "../src/lib/providers/mailerlite"
  );
  return {
    ...actual,
    addSubscriberToMailerLite: mocks.addSubscriberToMailerLite,
  };
});

vi.mock("../src/lib/providers/google/oauth", async () => {
  const actual = await vi.importActual<typeof import("../src/lib/providers/google/oauth")>(
    "../src/lib/providers/google/oauth"
  );
  return {
    ...actual,
    exchangeGoogleCodeForVerifiedEmail: mocks.exchangeGoogleCodeForVerifiedEmail,
  };
});

import { OAUTH_NEXT_COOKIE, OAUTH_STATE_COOKIE, OAUTH_VERIFIER_COOKIE } from "../src/lib/auth";
import { formatRichText } from "../src/lib/domain/config-interpolate";
import { serializeJsonLd } from "../src/lib/domain/seo";
import { sanitizeNextPath } from "../src/lib/domain/utils";
import { MAX_OTP_SENDS_PER_EMAIL, resetOtpRateLimitState } from "../src/lib/otp-rate-limit";
import { GET as googleAuthGet } from "../src/pages/api/auth/google";
import { GET as googleCallbackGet } from "../src/pages/api/auth/google/callback";
import * as logoutModule from "../src/pages/api/auth/logout";
import { POST as otpSendPost } from "../src/pages/api/auth/otp/send";
import { GET as calendarIcsGet } from "../src/pages/api/calendar.ics";
import { POST as ticketTailorPost } from "../src/pages/api/webhooks/tickettailor";
import type { Singer } from "../src/types/portal";

function createMockCookies(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  const setCalls: Array<{ name: string; value: string; options?: Record<string, unknown> }> = [];
  const deleteCalls: string[] = [];
  const cookies = {
    get: (name: string) => (store.has(name) ? { value: store.get(name)! } : undefined),
    has: (name: string) => store.has(name),
    set: (name: string, value: string, options?: Record<string, unknown>) => {
      store.set(name, value);
      setCalls.push({ name, value, options });
    },
    delete: (name: string) => {
      store.delete(name);
      deleteCalls.push(name);
    },
  } as unknown as AstroCookies;
  return { cookies, store, setCalls, deleteCalls };
}

function makeLocals(env: Record<string, string | undefined> = {}, singer?: Singer): App.Locals {
  return {
    requestOrigin: "https://kantorei.net",
    runtime: { env },
    ...(singer ? { singer } : {}),
  } as unknown as App.Locals;
}

const ACTIVE_SINGER: Singer = {
  email: "elena.rostova@example.com",
  name: "Elena Rostova",
  voicePart: "S1",
  sectionGroup: "Soprano",
  role: "Singer",
  phone: "612-555-0101",
  active: true,
  status: "Active",
};

const PROD_SECRET = "test-secret-".repeat(4);

describe("Part B — Security, Singer Privacy & Compliance Hardening", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetOtpRateLimitState();
    mocks.getPortalConfig.mockResolvedValue({
      Choir_Name: "Kantorei",
      Calendar_Timezone: "America/Chicago",
      Conductor_Email: "director@example.com",
      Manager_Email: "manager@example.com",
    });
    mocks.getRoster.mockResolvedValue([ACTIVE_SINGER]);
    mocks.getSchedule.mockResolvedValue([]);
    mocks.addSubscriberToMailerLite.mockResolvedValue({ success: true, mode: "sandbox" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("1. XSS neutralization (formatRichText & JSON-LD)", () => {
    it("HTML-escapes raw markup and blocks javascript:/data:/protocol-relative/tab URLs in formatRichText", () => {
      const hostile =
        "<img src=x onerror=alert(1)> Click [evil](javascript:alert(1)) or [data](data:text/html,<script>) or [proto](//evil.example/x) or [tab](/\t/evil.example) or [dot](/.//evil.example)";
      const html = formatRichText(hostile);

      expect(html).not.toContain("<img");
      expect(html).not.toContain("javascript:");
      expect(html).not.toContain("data:text/html");
      expect(html).not.toContain("//evil.example");
      expect(html).not.toContain("evil.example");
      expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
      expect(html).toContain("evil");
    });

    it("preserves safe https, http, mailto, tel, and relative / links in formatRichText", () => {
      const safe =
        "Visit [Auditions](/auditions), [Site](https://kantorei.net), call [Box Office](tel:612-217-4647), or email info@kantorei.net.";
      const html = formatRichText(safe);

      expect(html).toContain('href="/auditions"');
      expect(html).toContain('href="https://kantorei.net"');
      expect(html).toContain('href="tel:+16122174647"');
      expect(html).toContain('href="mailto:info@kantorei.net"');
    });

    it("escapes < as \\u003c in serializeJsonLd to prevent </script> breakout", () => {
      const serialized = serializeJsonLd({
        name: "Kantorei </script><script>alert(1)</script>",
      });
      expect(serialized).not.toContain("</script>");
      expect(serialized).toContain("\\u003c/script>");
      expect(JSON.parse(serialized)).toEqual({
        name: "Kantorei </script><script>alert(1)</script>",
      });
    });
  });

  describe("2. Open-redirect validation & OAuth ?next= preservation", () => {
    it("restricts sanitizeNextPath to safe same-origin relative paths while blocking dot-segment and tab bypasses", () => {
      expect(sanitizeNextPath("/portal/music?doc=abc#top")).toBe("/portal/music?doc=abc#top");
      expect(sanitizeNextPath("/portal/seating?mode=attendance")).toBe(
        "/portal/seating?mode=attendance"
      );
      expect(sanitizeNextPath("https://evil.example/phish")).toBe("/portal");
      expect(sanitizeNextPath("//evil.example/phish")).toBe("/portal");
      expect(sanitizeNextPath("/.//evil.com")).toBe("/portal");
      expect(sanitizeNextPath("/a/..//evil.com")).toBe("/portal");
      expect(sanitizeNextPath("/\t/evil.com")).toBe("/portal");
      expect(sanitizeNextPath("/\\evil.example")).toBe("/portal");
      expect(sanitizeNextPath("javascript:alert(1)")).toBe("/portal");
      expect(sanitizeNextPath("/api/auth/logout")).toBe("/portal");
    });

    it("stores validated ?next= in HttpOnly cookie on OAuth start and restores it on callback", async () => {
      const locals = makeLocals({
        ENVIRONMENT: "production",
        AUTH_SECRET: PROD_SECRET,
        GOOGLE_OAUTH_CLIENT_ID: "client-id",
        GOOGLE_OAUTH_CLIENT_SECRET: "client-secret",
      });
      const { cookies, setCalls, store } = createMockCookies();
      const redirect = (location: string) =>
        new Response(null, { status: 302, headers: { Location: location } });

      await googleAuthGet({
        url: new URL(
          "https://kantorei.net/api/auth/google?next=%2Fportal%2Fseating%3Fmode%3Dattendance"
        ),
        cookies,
        locals,
        redirect,
      } as unknown as Parameters<typeof googleAuthGet>[0]);

      const nextCookieCall = setCalls.find((c) => c.name === OAUTH_NEXT_COOKIE);
      expect(nextCookieCall?.value).toBe("/portal/seating?mode=attendance");
      expect(nextCookieCall?.options?.httpOnly).toBe(true);

      mocks.exchangeGoogleCodeForVerifiedEmail.mockResolvedValueOnce({
        email: ACTIVE_SINGER.email,
        emailVerified: true,
      });

      const cbRes = await googleCallbackGet({
        url: new URL(
          `https://kantorei.net/api/auth/google/callback?code=abc&state=${encodeURIComponent(
            store.get(OAUTH_STATE_COOKIE) || ""
          )}`
        ),
        cookies,
        locals,
        redirect,
      } as unknown as Parameters<typeof googleCallbackGet>[0]);

      expect(cbRes.status).toBe(302);
      expect(cbRes.headers.get("location")).toBe("/portal/seating?mode=attendance");
      expect(store.has(OAUTH_NEXT_COOKIE)).toBe(false);
      expect(store.has(OAUTH_VERIFIER_COOKIE)).toBe(false);
    });
  });

  describe("3. Logout POST-only, CSRF narrowing, Enforcing CSP, Headers & OTP Edge Consistency", () => {
    it("restricts /api/auth/logout strictly to POST (zero GET export)", () => {
      expect(typeof logoutModule.POST).toBe("function");
      expect("GET" in logoutModule).toBe(false);
    });

    it("enforces Content-Security-Policy, wallet Permissions-Policy, redirect headers, and immutable /_astro/* caching", async () => {
      const middlewareSrc = fs.readFileSync(
        path.resolve(process.cwd(), "src/middleware.ts"),
        "utf8"
      );
      const headersSrc = fs.readFileSync(
        path.resolve(process.cwd(), "src/lib/domain/security-headers.ts"),
        "utf8"
      );
      expect(middlewareSrc).not.toContain('pathname.startsWith("/api/auth/")');
      expect(middlewareSrc).not.toContain("Content-Security-Policy-Report-Only");
      expect(headersSrc).not.toContain("Content-Security-Policy-Report-Only");
      expect(headersSrc).toContain("Content-Security-Policy");
      expect(headersSrc).toContain("Strict-Transport-Security");
      expect(headersSrc).toContain("Permissions-Policy");
      expect(headersSrc).toContain("Cross-Origin-Opener-Policy");
      expect(headersSrc).toContain("upgrade-insecure-requests");

      const { applySecurityHeaders, buildContentSecurityPolicy, PERMISSIONS_POLICY } = await import(
        "../src/lib/domain/security-headers"
      );
      expect(buildContentSecurityPolicy(true)).toContain("upgrade-insecure-requests");
      expect(buildContentSecurityPolicy(false)).not.toContain("upgrade-insecure-requests");
      expect(buildContentSecurityPolicy(true)).not.toContain(
        "script-src 'self' 'unsafe-inline' https://www.instagram.com"
      );
      expect(PERMISSIONS_POLICY).toContain('payment=(self "https://www.tickettailor.com"');
      expect(PERMISSIONS_POLICY).toContain('"https://buytickets.at"');
      expect(PERMISSIONS_POLICY).toContain('"https://secure.lglforms.com"');

      const redirectRes = applySecurityHeaders(
        new Response(null, { status: 302, headers: { Location: "/login?next=%2Fportal" } }),
        true,
        { cacheControl: "no-store" }
      );
      expect(redirectRes.headers.get("content-security-policy")).toContain("default-src 'self'");
      expect(redirectRes.headers.get("strict-transport-security")).toContain("max-age=31536000");
      expect(redirectRes.headers.get("cross-origin-opener-policy")).toBe(
        "same-origin-allow-popups"
      );
      expect(redirectRes.headers.get("cache-control")).toBe("no-store");

      const staticHeaders = fs.readFileSync(path.resolve(process.cwd(), "public/_headers"), "utf8");
      expect(staticHeaders).toContain("/_astro/*");
      expect(staticHeaders).toContain("max-age=31536000, immutable");
    });

    it("reads OTP state from edgeCache before isolate memory so cross-isolate consumption cannot be bypassed", async () => {
      const { isOtpChallengeBlocked, markOtpChallengeConsumed, recordOtpVerificationFailure } =
        await import("../src/lib/otp-rate-limit");

      const edgeStore = new Map<string, Response>();
      const fakeEdgeCache = {
        match: vi.fn(async (key: string) => {
          const hit = edgeStore.get(key);
          return hit ? hit.clone() : undefined;
        }),
        put: vi.fn(async (key: string, res: Response) => {
          edgeStore.set(key, res.clone());
        }),
      };
      vi.stubGlobal("caches", { default: fakeEdgeCache });

      const locals = makeLocals({ ENVIRONMENT: "production", AUTH_SECRET: PROD_SECRET });
      const jti = "jti-cross-isolate-1";

      // Isolate A records 1 failed attempt (populates memoryAttempts + edgeCache)
      await recordOtpVerificationFailure(jti, locals);
      expect(await isOtpChallengeBlocked(jti, locals)).toBe(false);

      // Isolate B consumes the same challenge in edgeCache (simulated by writing directly to edgeStore
      // while Isolate A still holds stale count=1, blocked=false in memoryAttempts)
      const storedKey = Array.from(edgeStore.keys())[0]!;
      edgeStore.set(
        storedKey,
        new Response(JSON.stringify({ count: 5, blocked: true, expiresAt: Date.now() + 600_000 }), {
          headers: { "Content-Type": "application/json" },
        })
      );

      // Isolate A must consult edgeCache first and see blocked=true
      expect(await isOtpChallengeBlocked(jti, locals)).toBe(true);
      await markOtpChallengeConsumed("jti-cross-isolate-2", locals);
      expect(await isOtpChallengeBlocked("jti-cross-isolate-2", locals)).toBe(true);

      vi.unstubAllGlobals();
    });

    it("does not auto-subscribe Ticket Tailor buyers or attendees without explicit opt-in", async () => {
      const locals = makeLocals({ ENVIRONMENT: "development" });

      const noOptInRes = await ticketTailorPost({
        request: new Request("https://kantorei.net/api/webhooks/tickettailor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            event: "order.created",
            payload: {
              buyer: { email: "buyer@example.com", name: "No Opt-In Buyer" },
              issued_tickets: [{ email: "guest@example.com", name: "Guest" }],
            },
          }),
        }),
        locals,
      } as unknown as Parameters<typeof ticketTailorPost>[0]);

      expect(noOptInRes.status).toBe(200);
      const noOptInJson = (await noOptInRes.json()) as { subscribedCount: number };
      expect(noOptInJson.subscribedCount).toBe(0);
      expect(mocks.addSubscriberToMailerLite).not.toHaveBeenCalled();

      // Explicit affirmative opt-in DOES subscribe
      const optedInRes = await ticketTailorPost({
        request: new Request("https://kantorei.net/api/webhooks/tickettailor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            event: "order.created",
            payload: {
              buyer: { email: "optedin@example.com", name: "Opted In Buyer" },
              custom_questions: [{ question: "Join Friends of Kantorei?", answer: "Yes" }],
            },
          }),
        }),
        locals,
      } as unknown as Parameters<typeof ticketTailorPost>[0]);

      expect(optedInRes.status).toBe(200);
      const optedInJson = (await optedInRes.json()) as { subscribedCount: number };
      expect(optedInJson.subscribedCount).toBe(1);
      expect(mocks.addSubscriberToMailerLite).toHaveBeenCalledTimes(1);
    });

    it("sets Cache-Control: private, no-store on /api/calendar.ics", async () => {
      const res = await calendarIcsGet({
        url: new URL("https://kantorei.net/api/calendar.ics"),
        locals: makeLocals({ ENVIRONMENT: "production", AUTH_SECRET: PROD_SECRET }, ACTIVE_SINGER),
      } as unknown as Parameters<typeof calendarIcsGet>[0]);

      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("private, no-store");
    });

    it("throttles excessive /api/auth/otp/send requests with HTTP 429 and Retry-After", async () => {
      const locals = makeLocals({ ENVIRONMENT: "production", AUTH_SECRET: PROD_SECRET });

      for (let i = 0; i < MAX_OTP_SENDS_PER_EMAIL; i += 1) {
        const { cookies } = createMockCookies();
        const res = await otpSendPost({
          request: new Request("https://kantorei.net/api/auth/otp/send", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "cf-connecting-ip": "203.0.113.10",
            },
            body: JSON.stringify({ email: "rate-limited@example.com" }),
          }),
          url: new URL("https://kantorei.net/api/auth/otp/send"),
          cookies,
          locals,
        } as unknown as Parameters<typeof otpSendPost>[0]);
        expect(res.status).toBe(200);
      }

      const { cookies } = createMockCookies();
      const throttled = await otpSendPost({
        request: new Request("https://kantorei.net/api/auth/otp/send", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "cf-connecting-ip": "203.0.113.10",
          },
          body: JSON.stringify({ email: "rate-limited@example.com" }),
        }),
        url: new URL("https://kantorei.net/api/auth/otp/send"),
        cookies,
        locals,
      } as unknown as Parameters<typeof otpSendPost>[0]);

      expect(throttled.status).toBe(429);
      expect(Number(throttled.headers.get("retry-after"))).toBeGreaterThan(0);
    });

    it("gates absences in portal/seating.astro and sheetWarnings in portal/directory.astro", () => {
      const seatingSrc = fs.readFileSync(
        path.resolve(process.cwd(), "src/pages/portal/seating.astro"),
        "utf8"
      );
      expect(seatingSrc).toContain(
        "canTakeAttendance ? getAbsences(Astro.locals) : Promise.resolve([])"
      );

      const directorySrc = fs.readFileSync(
        path.resolve(process.cwd(), "src/pages/portal/directory.astro"),
        "utf8"
      );
      expect(directorySrc).toContain(
        "isAdmin ? getAllSheetWarnings(Astro.locals) : Promise.resolve([])"
      );
    });
  });
});
