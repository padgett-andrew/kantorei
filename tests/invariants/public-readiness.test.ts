import type { AstroCookies } from "astro";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hoistedMocks = vi.hoisted(() => ({
  getRoster: vi.fn(),
  getGoogleAccessToken: vi.fn(),
}));

vi.mock("../../src/lib/providers/google/sheets-operations", async () => {
  const actual = await vi.importActual<
    typeof import("../../src/lib/providers/google/sheets-operations")
  >("../../src/lib/providers/google/sheets-operations");
  return {
    ...actual,
    getRoster: hoistedMocks.getRoster,
  };
});

vi.mock("../../src/lib/providers/google/client", async () => {
  const actual = await vi.importActual<typeof import("../../src/lib/providers/google/client")>(
    "../../src/lib/providers/google/client"
  );
  return {
    ...actual,
    getGoogleAccessToken: hoistedMocks.getGoogleAccessToken,
  };
});

import { createOtpChallengeToken, OTP_CHALLENGE_COOKIE } from "../../src/lib/auth";
import { MAX_OTP_VERIFY_ATTEMPTS, resetOtpRateLimitState } from "../../src/lib/otp-rate-limit";
import { POST as otpVerifyPost } from "../../src/pages/api/auth/otp/verify";
import { clearHealthCheckCache, GET as healthGet } from "../../src/pages/api/health";
import type { Singer } from "../../src/types/portal";

const PROD_SECRET = "test-secret-".repeat(4);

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

function makeLocals(env: Record<string, string | undefined> = {}): App.Locals {
  return {
    env,
  } as unknown as App.Locals;
}

function createMockCookies(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  const deleteCalls: string[] = [];
  const cookies = {
    get: (name: string) => {
      const value = store.get(name);
      return value !== undefined ? { value } : undefined;
    },
    set: (name: string, value: string) => {
      store.set(name, value);
    },
    delete: (name: string) => {
      deleteCalls.push(name);
      store.delete(name);
    },
  } as unknown as AstroCookies;
  return { cookies, deleteCalls };
}

describe("Public Release Endpoint Hardening", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetOtpRateLimitState();
    clearHealthCheckCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("locks an OTP challenge with 429 after max failed attempts even when replaying the same cookie", async () => {
    const locals = makeLocals({ ENVIRONMENT: "production", AUTH_SECRET: PROD_SECRET });
    const challengeToken = await createOtpChallengeToken(ACTIVE_SINGER.email, "482913", locals);
    hoistedMocks.getRoster.mockResolvedValue([ACTIVE_SINGER]);

    for (let attempt = 1; attempt < MAX_OTP_VERIFY_ATTEMPTS; attempt += 1) {
      const { cookies } = createMockCookies({ [OTP_CHALLENGE_COOKIE]: challengeToken });
      const res = await otpVerifyPost({
        request: new Request("https://kantorei.net/api/auth/otp/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: ACTIVE_SINGER.email, code: "000000" }),
        }),
        url: new URL("https://kantorei.net/api/auth/otp/verify"),
        cookies,
        locals,
      } as unknown as Parameters<typeof otpVerifyPost>[0]);
      expect(res.status).toBe(401);
    }

    // 5th wrong attempt triggers lockout (429) and clears cookie
    const { cookies: lockCookies, deleteCalls } = createMockCookies({
      [OTP_CHALLENGE_COOKIE]: challengeToken,
    });
    const lockRes = await otpVerifyPost({
      request: new Request("https://kantorei.net/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: ACTIVE_SINGER.email, code: "000000" }),
      }),
      url: new URL("https://kantorei.net/api/auth/otp/verify"),
      cookies: lockCookies,
      locals,
    } as unknown as Parameters<typeof otpVerifyPost>[0]);
    expect(lockRes.status).toBe(429);
    expect(deleteCalls).toContain(OTP_CHALLENGE_COOKIE);

    // Replaying the original cookie with the correct code is still blocked (429)
    const { cookies: replayCookies } = createMockCookies({
      [OTP_CHALLENGE_COOKIE]: challengeToken,
    });
    const replayRes = await otpVerifyPost({
      request: new Request("https://kantorei.net/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: ACTIVE_SINGER.email, code: "482913" }),
      }),
      url: new URL("https://kantorei.net/api/auth/otp/verify"),
      cookies: replayCookies,
      locals,
    } as unknown as Parameters<typeof otpVerifyPost>[0]);
    expect(replayRes.status).toBe(429);
  });

  it("prevents replaying an OTP challenge cookie after successful verification", async () => {
    const locals = makeLocals({ ENVIRONMENT: "production", AUTH_SECRET: PROD_SECRET });
    const challengeToken = await createOtpChallengeToken(ACTIVE_SINGER.email, "654321", locals);
    hoistedMocks.getRoster.mockResolvedValue([ACTIVE_SINGER]);

    const { cookies: firstCookies } = createMockCookies({
      [OTP_CHALLENGE_COOKIE]: challengeToken,
    });
    const firstRes = await otpVerifyPost({
      request: new Request("https://kantorei.net/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: ACTIVE_SINGER.email, code: "654321" }),
      }),
      url: new URL("https://kantorei.net/api/auth/otp/verify"),
      cookies: firstCookies,
      locals,
    } as unknown as Parameters<typeof otpVerifyPost>[0]);
    expect(firstRes.status).toBe(200);

    const { cookies: replayCookies } = createMockCookies({
      [OTP_CHALLENGE_COOKIE]: challengeToken,
    });
    const replayRes = await otpVerifyPost({
      request: new Request("https://kantorei.net/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: ACTIVE_SINGER.email, code: "654321" }),
      }),
      url: new URL("https://kantorei.net/api/auth/otp/verify"),
      cookies: replayCookies,
      locals,
    } as unknown as Parameters<typeof otpVerifyPost>[0]);
    expect(replayRes.status).toBe(429);
  });

  it("redacts raw upstream error details on /api/health in production and caches healthy 200 responses", async () => {
    hoistedMocks.getGoogleAccessToken.mockResolvedValue("mock-access-token");
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const locals = makeLocals({
      ENVIRONMENT: "production",
      AUTH_SECRET: PROD_SECRET,
      GOOGLE_SHEET_ID: "1LiveSpreadsheetIdExample12345",
      GOOGLE_SERVICE_ACCOUNT_EMAIL: "choir-bot@example.iam.gserviceaccount.com",
      GOOGLE_PRIVATE_KEY: "EXAMPLE_PRIVATE_KEY_FIXTURE",
    });

    // 1. Upstream error must NOT echo raw Google response body in production and caches 503 for 15s
    fetchSpy.mockResolvedValueOnce(
      new Response('{"error":{"message":"Sensitive internal quota project detail"}}', {
        status: 403,
      })
    );
    const errRes = await healthGet({ locals } as unknown as Parameters<typeof healthGet>[0]);
    expect(errRes.status).toBe(503);
    const errBody = await errRes.text();
    expect(errBody).not.toContain("Sensitive internal quota project detail");
    expect(errRes.headers.get("cache-control")).toContain("no-store");
    const callsAfterError = fetchSpy.mock.calls.length;

    const cachedErrRes = await healthGet({ locals } as unknown as Parameters<typeof healthGet>[0]);
    expect(cachedErrRes.status).toBe(503);
    expect(fetchSpy.mock.calls.length).toBe(callsAfterError);

    // 2. Healthy 200 response is cached for 30s so repeated requests do not re-hit upstream APIs
    clearHealthCheckCache();
    fetchSpy.mockResolvedValueOnce(new Response('{"spreadsheetId":"ok"}', { status: 200 }));
    const okRes1 = await healthGet({ locals } as unknown as Parameters<typeof healthGet>[0]);
    expect(okRes1.status).toBe(200);
    expect(okRes1.headers.get("cache-control")).toContain("max-age=30");
    const callsAfterFirstOk = fetchSpy.mock.calls.length;

    const okRes2 = await healthGet({ locals } as unknown as Parameters<typeof healthGet>[0]);
    expect(okRes2.status).toBe(200);
    expect(fetchSpy.mock.calls.length).toBe(callsAfterFirstOk);

    // 3. Missing AUTH_SECRET in production flags unhealthy (503) without leaking secrets
    const missingAuthLocals = makeLocals({
      ENVIRONMENT: "production",
      GOOGLE_SHEET_ID: "1LiveSpreadsheetIdExample12345",
      GOOGLE_SERVICE_ACCOUNT_EMAIL: "choir-bot@example.iam.gserviceaccount.com",
      GOOGLE_PRIVATE_KEY: "EXAMPLE_PRIVATE_KEY_FIXTURE",
    });
    fetchSpy.mockResolvedValueOnce(new Response('{"spreadsheetId":"ok"}', { status: 200 }));
    const missingAuthRes = await healthGet({
      locals: missingAuthLocals,
    } as unknown as Parameters<typeof healthGet>[0]);
    expect(missingAuthRes.status).toBe(503);
    const missingAuthJson = (await missingAuthRes.json()) as {
      status: string;
      services: { authSecret?: { status: string } };
    };
    expect(missingAuthJson.status).toBe("unhealthy");
    expect(missingAuthJson.services.authSecret?.status).toBe("error");
  });
});
