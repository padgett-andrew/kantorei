import fs from "node:fs";
import path from "node:path";
import type { AstroCookies } from "astro";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hoistedMocks = vi.hoisted(() => ({
  getRoster: vi.fn(),
  getRepertoire: vi.fn(),
  getPortalConfig: vi.fn(),
  getDriveFileMetadata: vi.fn(),
  getRepertoireDocHtml: vi.fn(),
  fetchDriveMediaResponse: vi.fn(),
  exportGoogleDocPdfResponse: vi.fn(),
  appendBulletinMessage: vi.fn(),
  addSubscriberToMailerLite: vi.fn(),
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

vi.mock("../../src/lib/providers/google/sheets-config", async () => {
  const actual = await vi.importActual<
    typeof import("../../src/lib/providers/google/sheets-config")
  >("../../src/lib/providers/google/sheets-config");
  return {
    ...actual,
    getPortalConfig: hoistedMocks.getPortalConfig,
  };
});

vi.mock("../../src/lib/providers/google/mutations-seating-bulletin", async () => {
  const actual = await vi.importActual<
    typeof import("../../src/lib/providers/google/mutations-seating-bulletin")
  >("../../src/lib/providers/google/mutations-seating-bulletin");
  return {
    ...actual,
    appendBulletinMessage: hoistedMocks.appendBulletinMessage,
  };
});

vi.mock("../../src/lib/providers/google/drive-repertoire", async () => {
  const actual = await vi.importActual<
    typeof import("../../src/lib/providers/google/drive-repertoire")
  >("../../src/lib/providers/google/drive-repertoire");
  return {
    ...actual,
    getRepertoire: hoistedMocks.getRepertoire,
  };
});

vi.mock("../../src/lib/providers/google/drive-docs", async () => {
  const actual = await vi.importActual<typeof import("../../src/lib/providers/google/drive-docs")>(
    "../../src/lib/providers/google/drive-docs"
  );
  return {
    ...actual,
    getDriveFileMetadata: hoistedMocks.getDriveFileMetadata,
    getRepertoireDocHtml: hoistedMocks.getRepertoireDocHtml,
    fetchDriveMediaResponse: hoistedMocks.fetchDriveMediaResponse,
    exportGoogleDocPdfResponse: hoistedMocks.exportGoogleDocPdfResponse,
  };
});

vi.mock("../../src/lib/providers/mailerlite", async () => {
  const actual = await vi.importActual<typeof import("../../src/lib/providers/mailerlite")>(
    "../../src/lib/providers/mailerlite"
  );
  return {
    ...actual,
    addSubscriberToMailerLite: hoistedMocks.addSubscriberToMailerLite,
  };
});

import {
  createSessionToken,
  matchRosterEmail,
  OTP_CHALLENGE_COOKIE,
  resolveAuthenticatedSinger,
  SESSION_COOKIE,
  timingSafeEqual,
  verifyOtpChallengeToken,
} from "../../src/lib/auth";
import { buildCacheUrl } from "../../src/lib/cache";
import { DEV_AUTH_SECRET_FALLBACK, getAuthSecret } from "../../src/lib/env";
import { resolveResendConfig } from "../../src/lib/providers/email/email-transport";
import { sanitizeSheetCell, sanitizeSheetValues } from "../../src/lib/providers/google/client";
import { demoRosterLower } from "../../src/lib/providers/google/demo-roster-lower";
import { demoRosterUpper } from "../../src/lib/providers/google/demo-roster-upper";
import { POST as logoutPost } from "../../src/pages/api/auth/logout";
import { POST as otpSendPost } from "../../src/pages/api/auth/otp/send";
import { GET as healthGet } from "../../src/pages/api/health";
import { GET as musicGet } from "../../src/pages/api/music/[fileId]";
import { POST as subscribePost } from "../../src/pages/api/subscribe";
import { POST as incomingEmailPost } from "../../src/pages/api/webhooks/incoming-email";
import { POST as ticketTailorPost } from "../../src/pages/api/webhooks/tickettailor";
import type { Singer } from "../../src/types/portal";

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
    env,
    ...(singer ? { singer } : {}),
  } as unknown as App.Locals;
}

const ACTIVE_SINGER: Singer = {
  email: "elena.rostova@example.com",
  name: "Elena Rostova",
  voicePart: "S1",
  sectionGroup: "Soprano",
  role: "Section_Leader",
  phone: "612-555-0101",
  active: true,
  status: "Active",
};

const PROD_STRONG_SECRET = "test-secret-".repeat(4);

/** Published public box-office telephone line for Kantorei (612-21-SINGS). */
const PUBLIC_BOX_OFFICE_PHONE = "612-217-4647";
/** Standard RFC/NANP fictional drama phone numbers (555-0100 through 555-0199). */
const FICTIONAL_PHONE_RE = /^\d{3}-555-01\d{2}$/;
/** Generic 10-digit North American phone matcher. */
const US_PHONE_RE = /\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b/g;
/** Generic personal webmail provider detector. */
const PERSONAL_EMAIL_RE =
  /@(?:gmail|yahoo|hotmail|outlook|icloud|me|aol|protonmail)\.(?:com|net|org)\b/i;

describe("Security Invariants", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hoistedMocks.getPortalConfig.mockResolvedValue({
      Choir_Name: "Kantorei",
      Conductor_Email: "director@example.com",
      Manager_Email: "manager@example.com",
      Repertoire_Drive_Folder_ID: "1AllowedRepertoireRootFolderId12345",
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("1. Deleted-Roster Auth Revocation & Bus-Factor Neutrality (P0)", () => {
    it("immediately revokes access when a former singer row is deleted from the Roster sheet", async () => {
      const locals = makeLocals({
        ENVIRONMENT: "production",
        AUTH_SECRET: PROD_STRONG_SECRET,
      });
      const token = await createSessionToken(ACTIVE_SINGER, locals);
      const { cookies } = createMockCookies({ [SESSION_COOKIE]: token });

      // Roster fetch succeeds, but the singer's row has been deleted
      hoistedMocks.getRoster.mockResolvedValue([
        {
          ...ACTIVE_SINGER,
          email: "other.singer@example.com",
          name: "Other Singer",
        },
      ]);

      const result = await resolveAuthenticatedSinger(cookies, locals);
      expect(result).toEqual({ singer: null, isDevPreview: false });
    });

    it("revokes access when a singer is marked Inactive in the Roster sheet", async () => {
      const locals = makeLocals({
        ENVIRONMENT: "production",
        AUTH_SECRET: PROD_STRONG_SECRET,
      });
      const token = await createSessionToken(ACTIVE_SINGER, locals);
      const { cookies } = createMockCookies({ [SESSION_COOKIE]: token });

      hoistedMocks.getRoster.mockResolvedValue([
        { ...ACTIVE_SINGER, active: false, status: "Inactive" },
      ]);

      const result = await resolveAuthenticatedSinger(cookies, locals);
      expect(result).toEqual({ singer: null, isDevPreview: false });
    });

    it("only falls back to verified JWT session claims when Google Sheets is genuinely unreachable", async () => {
      const locals = makeLocals({
        ENVIRONMENT: "production",
        AUTH_SECRET: PROD_STRONG_SECRET,
      });
      const token = await createSessionToken(ACTIVE_SINGER, locals);
      const { cookies } = createMockCookies({ [SESSION_COOKIE]: token });

      hoistedMocks.getRoster.mockRejectedValue(new Error("Google Sheets 503 Unavailable"));

      const result = await resolveAuthenticatedSinger(cookies, locals);
      expect(result.singer).not.toBeNull();
      expect(result.singer?.email).toBe(ACTIVE_SINGER.email);
      expect(result.isDevPreview).toBe(false);
    });

    it("matches roster emails strictly by case-insensitive equality with zero hardcoded personal aliases", () => {
      expect(matchRosterEmail("personal.user@example.org", "member@kantorei.net")).toBe(false);
      expect(matchRosterEmail("member@kantorei.net", "personal.user@example.org")).toBe(false);
      expect(matchRosterEmail("Elena.Rostova@Example.COM", "elena.rostova@example.com")).toBe(true);

      const authSrc = fs.readFileSync(path.resolve(process.cwd(), "src/lib/auth.ts"), "utf8");
      expect(authSrc).not.toMatch(PERSONAL_EMAIL_RE);
    });
  });

  describe("2. Arbitrary Google Drive File Read / IDOR Protection (P0)", () => {
    it("rejects non-repertoire fileId on /api/music/[fileId] with 403 and never streams Drive media", async () => {
      const locals = makeLocals(
        {
          ENVIRONMENT: "production",
          GOOGLE_SERVICE_ACCOUNT_EMAIL: "choir-bot@kantorei-prod.iam.gserviceaccount.com",
          GOOGLE_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\nFAKE\n-----END PRIVATE KEY-----",
          REPERTOIRE_DRIVE_FOLDER_ID: "1AllowedRepertoireRootFolderId12345",
        },
        ACTIVE_SINGER
      );

      hoistedMocks.getRepertoire.mockResolvedValue([
        {
          folderId: "1PieceFolderId1234567890",
          title: "O Magnum Mysterium",
          concertId: "1AllowedRepertoireRootFolderId12345",
          concertTitle: "Advent with Kantorei",
          files: [
            {
              id: "1AuthorizedScoreFileId12345",
              name: "Score.pdf",
              mimeType: "application/pdf",
              isPdf: true,
              isAudio: false,
            },
          ],
        },
      ]);

      // Confidential file lives inside a completely different Board folder
      hoistedMocks.getDriveFileMetadata.mockImplementation(async (id: string) => {
        if (id === "1BoardConfidentialMinutesId999") {
          return {
            id,
            name: "Board_Financials.pdf",
            mimeType: "application/pdf",
            parents: ["1BoardPrivateFolderId999"],
          };
        }
        return {
          id,
          name: "Board Private",
          mimeType: "application/vnd.google-apps.folder",
          parents: [],
        };
      });

      const streamRes = await musicGet({
        params: { fileId: "1BoardConfidentialMinutesId999" },
        request: new Request("https://kantorei.net/api/music/1BoardConfidentialMinutesId999"),
        url: new URL("https://kantorei.net/api/music/1BoardConfidentialMinutesId999"),
        locals,
      } as unknown as Parameters<typeof musicGet>[0]);

      expect(streamRes.status).toBe(403);
      expect(hoistedMocks.fetchDriveMediaResponse).not.toHaveBeenCalled();
      expect(hoistedMocks.exportGoogleDocPdfResponse).not.toHaveBeenCalled();

      const htmlRes = await musicGet({
        params: { fileId: "1BoardConfidentialMinutesId999" },
        request: new Request(
          "https://kantorei.net/api/music/1BoardConfidentialMinutesId999?format=html"
        ),
        url: new URL("https://kantorei.net/api/music/1BoardConfidentialMinutesId999?format=html"),
        locals,
      } as unknown as Parameters<typeof musicGet>[0]);

      expect(htmlRes.status).toBe(403);
      expect(hoistedMocks.getRepertoireDocHtml).not.toHaveBeenCalled();
    });

    it("rejects unauthenticated requests to /api/music/[fileId] with 401", async () => {
      const res = await musicGet({
        params: { fileId: "demo-pdf-lauridsen-score" },
        request: new Request("https://kantorei.net/api/music/demo-pdf-lauridsen-score"),
        url: new URL("https://kantorei.net/api/music/demo-pdf-lauridsen-score"),
        locals: makeLocals(),
      } as unknown as Parameters<typeof musicGet>[0]);

      expect(res.status).toBe(401);
    });

    it("allows authorized repertoire fileId present in cached repertoire index", async () => {
      hoistedMocks.getRepertoire.mockResolvedValue([
        {
          folderId: "demo-piece",
          title: "O Magnum Mysterium",
          concertId: "demo-concert",
          concertTitle: "Advent with Kantorei",
          files: [
            {
              id: "demo-pdf-lauridsen-score",
              name: "Lauridsen_Score.pdf",
              mimeType: "application/pdf",
              isPdf: true,
              isAudio: false,
            },
          ],
        },
      ]);

      const res = await musicGet({
        params: { fileId: "demo-pdf-lauridsen-score" },
        request: new Request("https://kantorei.net/api/music/demo-pdf-lauridsen-score"),
        url: new URL("https://kantorei.net/api/music/demo-pdf-lauridsen-score"),
        locals: makeLocals({}, ACTIVE_SINGER),
      } as unknown as Parameters<typeof musicGet>[0]);

      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("application/pdf");
    });
  });

  describe("3. Fail-Closed Webhooks & Constant-Time Comparisons (P0)", () => {
    it("fails closed (503) on /api/webhooks/incoming-email in production when secret is unset or DEMO", async () => {
      for (const secret of [undefined, "", "DEMO"]) {
        const res = await incomingEmailPost({
          request: new Request("https://kantorei.net/api/webhooks/incoming-email", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ from: "attacker@evil.example", text: "spoofed", pinned: true }),
          }),
          locals: makeLocals({
            ENVIRONMENT: "production",
            EMAIL_BOT_WEBHOOK_SECRET: secret,
          }),
        } as unknown as Parameters<typeof incomingEmailPost>[0]);

        expect(res.status).toBe(503);
        expect(hoistedMocks.appendBulletinMessage).not.toHaveBeenCalled();
      }
    });

    it("rejects invalid /api/webhooks/incoming-email secret with 401", async () => {
      const res = await incomingEmailPost({
        request: new Request("https://kantorei.net/api/webhooks/incoming-email", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-kantorei-bot-secret": "wrong-secret",
          },
          body: JSON.stringify({ from: "attacker@evil.example", text: "spoofed" }),
        }),
        locals: makeLocals({
          ENVIRONMENT: "production",
          EMAIL_BOT_WEBHOOK_SECRET: "real-webhook-secret-xyz",
        }),
      } as unknown as Parameters<typeof incomingEmailPost>[0]);

      expect(res.status).toBe(401);
    });

    it("fails closed (503) on /api/webhooks/tickettailor in production when secret is unset or DEMO", async () => {
      for (const secret of [undefined, "", "DEMO"]) {
        const res = await ticketTailorPost({
          request: new Request("https://kantorei.net/api/webhooks/tickettailor", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              event: "order.created",
              payload: { buyer: { email: "patron@example.com" } },
            }),
          }),
          locals: makeLocals({
            ENVIRONMENT: "production",
            TICKET_TAILOR_WEBHOOK_SECRET: secret,
          }),
        } as unknown as Parameters<typeof ticketTailorPost>[0]);

        expect(res.status).toBe(503);
        expect(hoistedMocks.addSubscriberToMailerLite).not.toHaveBeenCalled();
      }
    });

    it("provides constant-time string comparison via timingSafeEqual", () => {
      expect(timingSafeEqual("abc123", "abc123")).toBe(true);
      expect(timingSafeEqual("abc123", "abc124")).toBe(false);
      expect(timingSafeEqual("abc123", "abc1234")).toBe(false);
    });
  });

  describe("4. Generic PII Scrubbing & Config Secret Isolation (P0)", () => {
    it("contains zero personal webmail addresses or non-fictional personal phone numbers in fixtures and init-sheets.mjs", () => {
      const filesToAudit = [
        "src/lib/providers/google/demo-roster-upper.ts",
        "src/lib/providers/google/demo-roster-lower.ts",
        "src/lib/providers/google/demo-seating.ts",
        "src/lib/providers/google/demo-events.ts",
        "src/lib/providers/google/demo-org.ts",
        "src/lib/domain/handbook-content.ts",
        "scripts/init-sheets.mjs",
        "scripts/sheets/schema-config.mjs",
        "scripts/sheets/schema-ops.mjs",
        "scripts/sheets/schema-public.mjs",
      ];

      for (const relPath of filesToAudit) {
        const content = fs.readFileSync(path.resolve(process.cwd(), relPath), "utf8");
        expect(
          content,
          `${relPath} must not contain personal webmail addresses — use @example.com in fixtures`
        ).not.toMatch(PERSONAL_EMAIL_RE);

        const foundPhones = content.match(US_PHONE_RE) ?? [];
        const unauthorizedPhones = foundPhones.filter(
          (phone) => !FICTIONAL_PHONE_RE.test(phone) && phone !== PUBLIC_BOX_OFFICE_PHONE
        );
        expect(
          unauthorizedPhones,
          `${relPath} contains non-fictional phone number(s): ${unauthorizedPhones.join(", ")} — use 612-555-01XX in fixtures`
        ).toEqual([]);
      }

      // Ensure no binary spreadsheet templates with potential member PII are committed under setup/
      const setupDir = path.resolve(process.cwd(), "setup");
      if (fs.existsSync(setupDir)) {
        const spreadsheets = fs
          .readdirSync(setupDir)
          .filter((name) => /\.(?:xlsx|xls|csv)$/i.test(name));
        expect(
          spreadsheets,
          "Do not commit binary spreadsheet templates containing member data under setup/ — use scripts/init-sheets.mjs"
        ).toEqual([]);
      }

      // Ensure no hardcoded live Google Drive folder URLs remain in source, scripts, or docs
      const driveAuditFiles = [
        ".env.example",
        "scripts/init-sheets.mjs",
        "scripts/sheets/schema-config.mjs",
        "scripts/sheets/schema-ops.mjs",
        "scripts/sheets/schema-public.mjs",
        "scripts/verify-google.mjs",
        "docs/production-handover.md",
        "src/components/portal/music/utils.ts",
        "src/lib/providers/google/workspace-links.ts",
        "src/lib/providers/google/sheets-config.ts",
      ];
      const liveDriveFolderRe = /drive\.google\.com\/drive\/folders\/[A-Za-z0-9_-]{20,}/;
      for (const relPath of driveAuditFiles) {
        const content = fs.readFileSync(path.resolve(process.cwd(), relPath), "utf8");
        expect(
          content,
          `${relPath} must not hardcode a live Google Drive folder ID — read REPERTOIRE_DRIVE_FOLDER_ID from env/Config`
        ).not.toMatch(liveDriveFolderRe);
      }

      // Ensure no hardcoded personal staging workers.dev URLs remain in workflows or handover docs
      const workflowAndDocFiles = [
        ".github/workflows/ci-cd.yml",
        ".github/workflows/health-check.yml",
        "docs/production-handover.md",
      ];
      const personalWorkersDevRe = /https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev/i;
      for (const relPath of workflowAndDocFiles) {
        const content = fs.readFileSync(path.resolve(process.cwd(), relPath), "utf8");
        expect(
          content,
          `${relPath} must not hardcode a personal workers.dev URL — read SITE_URL / HEALTH_CHECK_URL from repo vars`
        ).not.toMatch(personalWorkersDevRe);
      }
    });

    it("keeps realistic fictional demo roster balance across all voice parts and roles using @example.com", () => {
      const allDemo = [...demoRosterUpper, ...demoRosterLower];
      expect(allDemo.length).toBeGreaterThanOrEqual(40);
      for (const singer of allDemo) {
        expect(singer.email).toMatch(/@example\.com$/);
        if (singer.phone) {
          expect(singer.phone).toMatch(/^612-555-01\d{2}$/);
        }
      }
      const parts = new Set(allDemo.map((s) => s.voicePart).filter(Boolean));
      expect(parts).toEqual(new Set(["S1", "S2", "A1", "A2", "T1", "T2", "B1", "B2"]));
      const roles = new Set(allDemo.map((s) => s.role));
      expect(roles).toEqual(new Set(["Admin", "Section_Leader", "Singer"]));
    });

    it("never reads privileged Resend API keys from the shared Config Google Sheet", () => {
      const configWithInjectedSecret = {
        Choir_Name: "Kantorei",
        Conductor_Email: "director@example.com",
        Manager_Email: "manager@example.com",
        Repertoire_Drive_Folder_ID: "DEMO",
        Handbook_Google_Doc_ID: "DEMO",
        Strategic_Plan_Google_Doc_ID: "DEMO",
        Season_Pass_TT_Widget_URL: "DEMO",
        Portal_Announcement: "",
        Calendar_Timezone: "America/Chicago",
        YouTube_URL: "",
        Instagram_URL: "",
        Facebook_URL: "",
        Resend_API_Key: "re_leaked_sheet_key_should_never_be_used",
      };

      const resolved = resolveResendConfig(
        configWithInjectedSecret,
        makeLocals({ RESEND_API_KEY: "" }),
        "Kantorei Portal <onboarding@resend.dev>"
      );
      expect(resolved.apiKey).toBe("");
    });
  });

  describe("5. P1 Hardening (Formula Injection, AUTH_SECRET, OTP, Logout, Health, Subscribe, Cache)", () => {
    it("neutralizes spreadsheet formula injection triggers while preserving normal data", () => {
      expect(sanitizeSheetCell('=IMPORTXML("http://evil.example","//a")')).toBe(
        '\'=IMPORTXML("http://evil.example","//a")'
      );
      expect(sanitizeSheetCell("+cmd|'/C calc'!A0")).toBe("'+cmd|'/C calc'!A0");
      expect(sanitizeSheetCell("-2+3")).toBe("'-2+3");
      expect(sanitizeSheetCell("@SUM(A1:A5)")).toBe("'@SUM(A1:A5)");
      expect(sanitizeSheetCell('\t=HYPERLINK("http://evil.example")')).toBe(
        '\'\t=HYPERLINK("http://evil.example")'
      );

      // Legitimate data untouched
      expect(sanitizeSheetCell("2026-11-10")).toBe("2026-11-10");
      expect(sanitizeSheetCell("612-555-0100")).toBe("612-555-0100");
      expect(sanitizeSheetCell("Out of town for work")).toBe("Out of town for work");
      expect(sanitizeSheetCell("")).toBe("");

      const rows = sanitizeSheetValues([["Elena Rostova", "=1+1"]]);
      expect(rows).toEqual([["Elena Rostova", "'=1+1"]]);

      const clientSrc = fs.readFileSync(
        path.resolve(process.cwd(), "src/lib/providers/google/client.ts"),
        "utf8"
      );
      expect(clientSrc).toContain("valueInputOption=RAW");
      expect(clientSrc).not.toContain("valueInputOption=USER_ENTERED");
    });

    it("throws on missing, short, or default AUTH_SECRET in production", () => {
      expect(() =>
        getAuthSecret(makeLocals({ ENVIRONMENT: "production", AUTH_SECRET: "" }))
      ).toThrow();
      expect(() =>
        getAuthSecret(makeLocals({ ENVIRONMENT: "production", AUTH_SECRET: "too-short-secret" }))
      ).toThrow();
      expect(() =>
        getAuthSecret(
          makeLocals({ ENVIRONMENT: "production", AUTH_SECRET: DEV_AUTH_SECRET_FALLBACK })
        )
      ).toThrow();
      expect(
        getAuthSecret(makeLocals({ ENVIRONMENT: "production", AUTH_SECRET: PROD_STRONG_SECRET }))
      ).toBe(PROD_STRONG_SECRET);
    });

    it("sets an indistinguishable decoy OTP cookie for non-roster emails that fails verification", async () => {
      hoistedMocks.getRoster.mockResolvedValue([ACTIVE_SINGER]);
      const { cookies, setCalls } = createMockCookies();
      const locals = makeLocals({ ENVIRONMENT: "production", AUTH_SECRET: PROD_STRONG_SECRET });

      const res = await otpSendPost({
        request: new Request("https://kantorei.net/api/auth/otp/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: "not.on.roster@example.com" }),
        }),
        url: new URL("https://kantorei.net/api/auth/otp/send"),
        cookies,
        locals,
      } as unknown as Parameters<typeof otpSendPost>[0]);

      expect(res.status).toBe(200);
      expect(setCalls.length).toBe(1);
      const firstSet = setCalls[0]!;
      expect(firstSet.name).toBe(OTP_CHALLENGE_COOKIE);

      const verified = await verifyOtpChallengeToken({
        challengeToken: firstSet.value,
        email: "not.on.roster@example.com",
        code: "000000",
        locals,
      });
      expect(verified).toBe(false);
    });

    it('sends Clear-Site-Data: "cache" and Cache-Control: no-store on logout', async () => {
      const { cookies, deleteCalls } = createMockCookies({ [SESSION_COOKIE]: "tok" });
      const res = await logoutPost({
        cookies,
        locals: makeLocals({ ENVIRONMENT: "production" }),
      } as unknown as Parameters<typeof logoutPost>[0]);

      expect(res.status).toBe(302);
      expect(res.headers.get("location")).toBe("/login");
      expect(res.headers.get("clear-site-data")).toBe('"cache"');
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(deleteCalls).toContain(SESSION_COOKIE);
    });

    it("returns 503 unhealthy on /api/health in production when GOOGLE_SHEET_ID is missing or DEMO", async () => {
      const res = await healthGet({
        locals: makeLocals({ ENVIRONMENT: "production", GOOGLE_SHEET_ID: "DEMO" }),
      } as unknown as Parameters<typeof healthGet>[0]);

      expect(res.status).toBe(503);
      const body = (await res.json()) as { status: string; environment: string };
      expect(body.status).toBe("unhealthy");
      expect(body.environment).toBe("production");
    });

    it("returns 502 on /api/subscribe when MailerLite sync fails instead of silently returning 200 OK", async () => {
      hoistedMocks.addSubscriberToMailerLite.mockResolvedValue({
        success: false,
        mode: "live",
        error: "MailerLite API 500",
      });

      const res = await subscribePost({
        request: new Request("https://kantorei.net/api/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: "patron@example.com", name: "Pat Patron" }),
        }),
        locals: makeLocals({ ENVIRONMENT: "production" }),
      } as unknown as Parameters<typeof subscribePost>[0]);

      expect(res.status).toBe(502);
      const body = (await res.json()) as { ok: boolean };
      expect(body.ok).toBe(false);
    });

    it("derives edge cache key origin from per-request locals without global state races", () => {
      const stagingLocals = makeLocals();
      stagingLocals.requestOrigin = "https://kantorei.apadgett.com";
      const prodLocals = makeLocals();
      prodLocals.requestOrigin = "https://kantorei.net";

      expect(buildCacheUrl("roster", stagingLocals)).toBe(
        "https://kantorei.apadgett.com/__kantorei_cache__/v5/roster"
      );
      expect(buildCacheUrl("roster", prodLocals)).toBe(
        "https://kantorei.net/__kantorei_cache__/v5/roster"
      );
      // Verify earlier locals object was not mutated by later calls
      expect(buildCacheUrl("roster", stagingLocals)).toBe(
        "https://kantorei.apadgett.com/__kantorei_cache__/v5/roster"
      );
    });
  });
});
