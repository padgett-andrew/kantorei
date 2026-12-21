import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sheetMocks = vi.hoisted(() => ({
  readSheetValues: vi.fn(),
  getGoogleAccessToken: vi.fn(),
}));

vi.mock("../src/lib/providers/google/client", async () => {
  const actual = await vi.importActual<typeof import("../src/lib/providers/google/client")>(
    "../src/lib/providers/google/client"
  );
  return {
    ...actual,
    readSheetValues: sheetMocks.readSheetValues,
    getGoogleAccessToken: sheetMocks.getGoogleAccessToken,
  };
});

import { clearMemoryCache } from "../src/lib/cache";
import { getPortalConfigWithWarnings } from "../src/lib/providers/google/sheets-config";
import { getInstagramShowcase, resolveInstagramApiTarget } from "../src/lib/providers/instagram";
import { clearHealthCheckCache, GET as healthGet } from "../src/pages/api/health";

const PROD_TEST_SECRET = "test-secret-".repeat(4);

function makeLocals(envOverrides: Record<string, string | undefined> = {}): App.Locals {
  return {
    requestOrigin: "https://kantoreimn.org",
    runtime: {
      env: {
        ENVIRONMENT: "production",
        AUTH_SECRET: PROD_TEST_SECRET,
        GOOGLE_SHEET_ID: "1LiveSheetIdExample123456",
        GOOGLE_SERVICE_ACCOUNT_EMAIL: "bot@example.iam.gserviceaccount.com",
        GOOGLE_PRIVATE_KEY: "FAKE_KEY",
        ...envOverrides,
      },
    },
  } as unknown as App.Locals;
}

describe("Official Instagram API integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearMemoryCache();
    clearHealthCheckCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("resolveInstagramApiTarget", () => {
    it("returns null when INSTAGRAM_ACCESS_TOKEN is unset or DEMO", () => {
      expect(resolveInstagramApiTarget(makeLocals())).toBeNull();
      expect(resolveInstagramApiTarget(makeLocals({ INSTAGRAM_ACCESS_TOKEN: "DEMO" }))).toBeNull();
    });

    it("uses graph.instagram.com for Instagram Login tokens (IG...)", () => {
      const target = resolveInstagramApiTarget(
        makeLocals({ INSTAGRAM_ACCESS_TOKEN: "IG_EXAMPLE_LOGIN_TOKEN" })
      );
      expect(target).toEqual({
        mode: "instagram_login",
        mediaEndpoint: "https://graph.instagram.com/me/media",
        profileEndpoint: "https://graph.instagram.com/me",
        token: "IG_EXAMPLE_LOGIN_TOKEN",
      });
    });

    it("uses graph.facebook.com when both a System User token and INSTAGRAM_USER_ID are set", () => {
      const target = resolveInstagramApiTarget(
        makeLocals({
          INSTAGRAM_ACCESS_TOKEN: "EAA_EXAMPLE_SYSTEM_TOKEN",
          INSTAGRAM_USER_ID: "17841400123456789",
        })
      );
      expect(target).toEqual({
        mode: "facebook_graph",
        mediaEndpoint: "https://graph.facebook.com/v22.0/17841400123456789/media",
        profileEndpoint: "https://graph.facebook.com/v22.0/17841400123456789",
        token: "EAA_EXAMPLE_SYSTEM_TOKEN",
      });
    });
  });

  describe("getInstagramShowcase", () => {
    it("fetches live IMAGE, VIDEO (thumbnail_url), and CAROUSEL_ALBUM posts via Instagram Login API and caches them", async () => {
      const locals = makeLocals({ INSTAGRAM_ACCESS_TOKEN: "IG_EXAMPLE_LIVE_TOKEN" });
      const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                id: "1001",
                caption: "Advent rehearsal tonight in Shoreview!   See you Sunday.",
                media_type: "IMAGE",
                media_url: "https://scontent.cdninstagram.com/v/photo-1001.jpg",
                permalink: "https://www.instagram.com/p/C9LivePhoto1/",
                timestamp: "2026-12-18T19:30:00+0000",
              },
              {
                id: "1002",
                caption: "Soundcheck clip from rehearsal",
                media_type: "VIDEO",
                media_url: "https://video.cdninstagram.com/v/clip-1002.mp4",
                thumbnail_url: "https://scontent.cdninstagram.com/v/thumb-1002.jpg",
                permalink: "https://www.instagram.com/reel/C9LiveReel2/",
                timestamp: "2026-12-15T18:00:00+0000",
              },
              {
                id: "1003",
                media_type: "CAROUSEL_ALBUM",
                media_url: "https://scontent.cdninstagram.com/v/album-1003.jpg",
                permalink: "https://www.instagram.com/p/C9LiveAlbum3/",
                timestamp: "2026-12-10T16:00:00+0000",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );

      const showcase = await getInstagramShowcase(
        { Instagram_URL: "https://www.instagram.com/kantorei_mn" },
        locals
      );

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const calledUrl = new URL(String(fetchSpy.mock.calls[0]?.[0]));
      expect(calledUrl.origin + calledUrl.pathname).toBe("https://graph.instagram.com/me/media");
      expect(calledUrl.searchParams.get("access_token")).toBe("IG_EXAMPLE_LIVE_TOKEN");

      expect(showcase.handle).toBe("@kantorei_mn");
      expect(showcase.posts).toHaveLength(3);
      expect(showcase.posts[0]).toMatchObject({
        id: "ig-api-1001",
        shortcode: "C9LivePhoto1",
        url: "https://www.instagram.com/p/C9LivePhoto1/",
        embedUrl: "https://www.instagram.com/p/C9LivePhoto1/embed/captioned/",
        imageUrl: "https://scontent.cdninstagram.com/v/photo-1001.jpg",
        caption: "Advent rehearsal tonight in Shoreview! See you Sunday.",
        mediaType: "IMAGE",
      });
      // VIDEO must use thumbnail_url rather than .mp4 media_url
      expect(showcase.posts[1]).toMatchObject({
        id: "ig-api-1002",
        shortcode: "C9LiveReel2",
        embedUrl: "https://www.instagram.com/reel/C9LiveReel2/embed/captioned/",
        imageUrl: "https://scontent.cdninstagram.com/v/thumb-1002.jpg",
        mediaType: "VIDEO",
      });

      // Second call hits edge/memory cache without calling fetch again
      const cachedShowcase = await getInstagramShowcase(
        { Instagram_URL: "https://www.instagram.com/kantorei_mn" },
        locals
      );
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(cachedShowcase.posts).toHaveLength(3);
    });

    it("falls back cleanly to Config.Instagram_Posts on token expiry without poisoning cache", async () => {
      const locals = makeLocals({ INSTAGRAM_ACCESS_TOKEN: "IG_EXAMPLE_EXPIRED_TOKEN" });
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);
      const fetchSpy = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              error: { message: "Error validating access token: Session has expired", code: 190 },
            }),
            { status: 400, headers: { "Content-Type": "application/json" } }
          )
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              data: [
                {
                  id: "2001",
                  media_type: "IMAGE",
                  media_url: "https://scontent.cdninstagram.com/v/recovered.jpg",
                  permalink: "https://www.instagram.com/p/C9Recovered1/",
                  timestamp: "2026-12-20T12:00:00+0000",
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          )
        );

      const fallbackShowcase = await getInstagramShowcase(
        {
          Instagram_URL: "https://www.instagram.com/kantorei_mn",
          Instagram_Posts: "https://www.instagram.com/p/SheetFallback1/",
        },
        locals
      );

      expect(fallbackShowcase.posts).toHaveLength(1);
      expect(fallbackShowcase.posts[0]?.shortcode).toBe("SheetFallback1");
      // Ensure token is never leaked in warning logs
      const loggedText = warnSpy.mock.calls.flat().join(" ");
      expect(loggedText).not.toContain("IG_EXAMPLE_EXPIRED_TOKEN");

      // Subsequent call retries (cache was not poisoned) and succeeds with live data
      const recoveredShowcase = await getInstagramShowcase(
        { Instagram_URL: "https://www.instagram.com/kantorei_mn" },
        locals
      );
      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(recoveredShowcase.posts[0]?.shortcode).toBe("C9Recovered1");
    });

    it("uses curated fallback shortcodes when neither token nor Config.Instagram_Posts is set", async () => {
      const fetchSpy = vi.spyOn(globalThis, "fetch");
      const showcase = await getInstagramShowcase({}, makeLocals());
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(showcase.posts).toHaveLength(6);
      expect(showcase.posts[0]?.shortcode).toBe("DfIZU6ROzOI");
    });
  });

  describe("Secret isolation & /api/health probe", () => {
    it("rejects Instagram_Access_Token if accidentally placed in the shared Config Google Sheet", async () => {
      const locals = makeLocals();
      sheetMocks.readSheetValues.mockResolvedValueOnce([
        ["Choir_Name", "Kantorei"],
        ["Instagram_Access_Token", "IG_EXAMPLE_SHEET_REJECTED"],
      ]);

      const { config, warnings } = await getPortalConfigWithWarnings(locals);
      expect(config.Instagram_Access_Token).toBeUndefined();
      expect(warnings.some((w) => w.message.includes("Instagram_Access_Token"))).toBe(true);
    });

    it("reports degraded in /api/health when INSTAGRAM_ACCESS_TOKEN is expired without leaking the secret", async () => {
      const secretToken = "IG_EXAMPLE_HEALTH_TOKEN";
      const locals = makeLocals({ INSTAGRAM_ACCESS_TOKEN: secretToken });
      sheetMocks.getGoogleAccessToken.mockResolvedValueOnce("google-token");
      vi.spyOn(console, "error").mockImplementation(() => undefined);

      vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes("sheets.googleapis.com")) {
          return new Response(JSON.stringify({ spreadsheetId: "1LiveSheetIdExample123456" }), {
            status: 200,
          });
        }
        if (url.includes("graph.instagram.com")) {
          return new Response(JSON.stringify({ error: { message: "Token expired", code: 190 } }), {
            status: 400,
          });
        }
        return new Response("{}", { status: 200 });
      });

      const res = await healthGet({ locals } as unknown as Parameters<typeof healthGet>[0]);
      const rawText = await res.text();
      expect(rawText).not.toContain(secretToken);

      const body = JSON.parse(rawText) as {
        status: string;
        services: { instagram?: { status: string; message?: string } };
      };
      expect(body.status).toBe("degraded");
      expect(body.services.instagram?.status).toBe("error");
      expect(body.services.instagram?.message).toContain("code 190");
    });
  });
});
