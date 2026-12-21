import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearMemoryCache } from "../src/lib/cache";
import {
  addSubscriberToMailchimp,
  extractMailchimpDatacenter,
  resolveMailchimpPingUrl,
} from "../src/lib/providers/mailchimp";
import { addNewsletterSubscriber } from "../src/lib/providers/newsletter";
import { POST as subscribePost } from "../src/pages/api/subscribe";

function makeLocals(envOverrides: Record<string, string | undefined> = {}): App.Locals {
  return {
    requestOrigin: "https://kantoreimn.org",
    runtime: {
      env: {
        ENVIRONMENT: "production",
        ...envOverrides,
      },
    },
  } as unknown as App.Locals;
}

describe("Mailchimp provider & unified newsletter router", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearMemoryCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("extractMailchimpDatacenter & resolveMailchimpPingUrl", () => {
    it("extracts datacenter suffix and builds ping URL", () => {
      expect(extractMailchimpDatacenter("EXAMPLE_MAILCHIMP_KEY-us21")).toBe("us21");
      expect(extractMailchimpDatacenter("invalid-key-without-dc")).toBeNull();
      expect(resolveMailchimpPingUrl("EXAMPLE_MAILCHIMP_KEY-us14")).toBe(
        "https://us14.api.mailchimp.com/3.0/ping"
      );
      expect(resolveMailchimpPingUrl("DEMO")).toBeNull();
    });
  });

  describe("addSubscriberToMailchimp", () => {
    it("submits member to Mailchimp Marketing API v3 with FNAME/LNAME and source tag", async () => {
      const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(JSON.stringify({ id: "mc_member_123" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );

      const res = await addSubscriberToMailchimp(
        {
          email: "  Patron@Example.COM ",
          name: "Clara Schumann",
          source: "Home_Page",
        },
        makeLocals({
          MAILCHIMP_API_KEY: "EXAMPLE_MAILCHIMP_KEY-us21",
          MAILCHIMP_AUDIENCE_ID: "aud_98765",
        })
      );

      expect(res.success).toBe(true);
      expect(res.provider).toBe("mailchimp");
      expect(res.mode).toBe("live");
      expect(res.subscriberId).toBe("mc_member_123");

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [calledUrl, calledInit] = fetchSpy.mock.calls[0]!;
      expect(calledUrl).toBe("https://us21.api.mailchimp.com/3.0/lists/aud_98765/members");
      const sentBody = JSON.parse(String(calledInit?.body)) as Record<string, unknown>;
      expect(sentBody).toEqual({
        email_address: "patron@example.com",
        status: "subscribed",
        merge_fields: { FNAME: "Clara", LNAME: "Schumann" },
        tags: ["Home_Page"],
      });
    });

    it("treats Mailchimp 400 'Member Exists' as idempotent success", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            title: "Member Exists",
            status: 400,
            detail: "patron@example.com is already a list member.",
          }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        )
      );

      const res = await addSubscriberToMailchimp(
        { email: "patron@example.com", source: "Footer" },
        makeLocals({
          MAILCHIMP_API_KEY: "EXAMPLE_MAILCHIMP_KEY-us21",
          MAILCHIMP_AUDIENCE_ID: "aud_98765",
        })
      );

      expect(res.success).toBe(true);
      expect(res.message).toContain("already in Mailchimp");
    });

    it("auto-discovers Mailchimp audience when MAILCHIMP_AUDIENCE_ID is omitted", async () => {
      const fetchSpy = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              lists: [
                { id: "list_other", name: "Board Archive" },
                { id: "list_friends", name: "Friends of Kantorei" },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          )
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ id: "mc_auto_456" }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          })
        );

      const res = await addSubscriberToMailchimp(
        { email: "singer@example.com", name: "Elena" },
        makeLocals({ MAILCHIMP_API_KEY: "EXAMPLE_MAILCHIMP_KEY-us19" })
      );

      expect(res.success).toBe(true);
      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(fetchSpy.mock.calls[1]?.[0]).toBe(
        "https://us19.api.mailchimp.com/3.0/lists/list_friends/members"
      );
    });
  });

  describe("addNewsletterSubscriber & /api/subscribe routing", () => {
    it("routes /api/subscribe to Mailchimp when MAILCHIMP_API_KEY is set and MAILERLITE_API_KEY is unset", async () => {
      const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(JSON.stringify({ id: "mc_web_789" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );

      const res = await subscribePost({
        request: new Request("https://kantoreimn.org/api/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: "newfriend@example.com",
            name: "Jordan Singer",
            source: "Home_Page",
          }),
        }),
        locals: makeLocals({
          MAILCHIMP_API_KEY: "EXAMPLE_MAILCHIMP_KEY-us21",
          MAILCHIMP_AUDIENCE_ID: "aud_friends",
        }),
      } as unknown as Parameters<typeof subscribePost>[0]);

      expect(res.status).toBe(200);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(String(fetchSpy.mock.calls[0]?.[0])).toContain("us21.api.mailchimp.com");
    });

    it("prefers MailerLite over Mailchimp once MAILERLITE_API_KEY is configured for future migration", async () => {
      const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { id: "ml_sub_001" } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );

      const res = await addNewsletterSubscriber(
        { email: "migrated@example.com", name: "Alex" },
        makeLocals({
          MAILERLITE_API_KEY: "EXAMPLE_MAILERLITE_TOKEN",
          MAILERLITE_GROUP_ID: "1234567890",
          MAILCHIMP_API_KEY: "EXAMPLE_MAILCHIMP_KEY-us21",
          MAILCHIMP_AUDIENCE_ID: "aud_friends",
        })
      );

      expect(res.success).toBe(true);
      expect(res.provider).toBe("mailerlite");
      expect(String(fetchSpy.mock.calls[0]?.[0])).toContain("connect.mailerlite.com");
    });
  });
});
