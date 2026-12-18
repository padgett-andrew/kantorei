import type { PortalConfig } from "../../../types/public";
import { cachedFetchJson } from "../../cache";
import { interpolateAllConfig } from "../../domain/config-interpolate";
import { getEnv, isSandboxSheetMode } from "../../env";
import { readSheetValues } from "./client";
import { demoStore } from "./demo-store";

export async function getPortalConfig(locals?: App.Locals): Promise<PortalConfig> {
  const envRepertoireFolder = getEnv("REPERTOIRE_DRIVE_FOLDER_ID", locals).trim();

  if (isSandboxSheetMode(locals)) {
    return interpolateAllConfig({
      ...demoStore.config,
      ...(envRepertoireFolder ? { Repertoire_Drive_Folder_ID: envRepertoireFolder } : {}),
    });
  }

  return cachedFetchJson("config", 60, async () => {
    const rows = await readSheetValues("Config!A2:C", locals);
    const map: PortalConfig = {
      Choir_Name: "Kantorei",
      Conductor_Name: "Adam Reinwald",
      Conductor_Email: "adam.reinwald@kantorei.net",
      Manager_Email: "",
      Repertoire_Drive_Folder_ID: envRepertoireFolder || "DEMO",
      Handbook_Google_Doc_ID: "DEMO",
      Strategic_Plan_Google_Doc_ID: "DEMO",
      Season_Pass_TT_Widget_URL: "DEMO",
      Portal_Announcement: "",
      Calendar_Timezone: "America/Chicago",
      YouTube_URL: "https://www.youtube.com/@kantoreiMN",
      Instagram_URL: "https://www.instagram.com/kantorei_mn",
      Facebook_URL: "https://www.facebook.com/kantoreimn",
      Contact_Email: "info@kantorei.net",
      Contact_Phone: "612-21-SINGS (612-217-4647)",
      Contact_Address: "660 23rd Ave NW, Saint Paul, MN 55112",
      Mission_Statement:
        "Expanding the worldview of artists and audiences through passionate and crafted artistic performances, partnerships, and projects.",
      Vision_Statement:
        "Fascinatingly remarkable artistic expression, inviting deep meaning and belonging.",
      Hero_Tagline: "Sing, Laugh, Cry. Be Real…Together.",
      Hero_Subtitle:
        "Kantorei is an a cappella chamber choir based in the Minnesota Twin Cities. Fascinatingly remarkable artistic expression, inviting deep meaning and belonging.",
      About_Header_Title: "Vocal health, effortless sound, and singing for a lifetime.",
      About_History_P1:
        "Founded in 1988 by Dr. Axel Theimer, and now led by Adam Reinwald, Kantorei is one of the premier choral ensembles in Minnesota. With an integral focus on vocal health, Kantorei’s singers have set a standard in Minnesota for rich and effortless choral sound. Kantorei performs a wide range of mostly a cappella music from around the world. Most concerts include signature pieces complementing pieces from both well-known and emerging composers.",
      About_History_P2:
        "Kantorei performs primarily in Minnesota and shares recordings worldwide. Through its outreach programming, Kantorei invites audiences of all ages to share its pursuit of singing for a lifetime.",
      Auditions_Blurb:
        "We welcome inquiries from experienced Twin Cities choral singers across all voice parts (SATB · general sections and split parts) who share our commitment to vocal health, independent preparation, and expressive a cappella ensemble singing.",
      Auditions_Timing_Note:
        "We hold auditions in the Spring (usually mid-May) and the Fall (mid-August) to fill out a roster of singers for the coming season. Auditions are heard by Artistic Director Adam Reinwald and section leaders, and consist of singing a prepared selection a cappella, some basic musicianship checks, and a brief interview. Inquiries and submissions are warmly welcomed year-round. Come sing with us!",
      Auditions_Rehearsal_Cadence:
        "Kantorei rehearses Sunday evenings at rotating venues across the Twin Cities metro area (typically 6–8 rehearsals per concert cycle), beginning each season with a community retreat.",
      Auditions_Process_Note:
        "Auditions are heard by Artistic Director Adam Reinwald and section leaders, and consist of singing a prepared selection a cappella, some basic musicianship checks, and a brief interview.",
      Auditions_Form_URL: "",
      Support_Hero_Title: "Sustain choral artistry and lifelong singing in Minnesota.",
      Support_Hero_Subtitle:
        "Every contribution to Kantorei funds performances, composer commissions, recordings shared worldwide, Friends of Kantorei community programming, and keeps ensemble membership free of mandatory singer dues.",
      Support_Gala_Title: "Annual Kantorei Gala & Friendraisers",
      Support_Gala_Blurb:
        "Our annual Gala is Kantorei’s signature fundraising celebration—bringing singers, alumni, and patrons together for live music, hospitality, and community support. Follow us on Instagram and Facebook for upcoming Gala dates and sponsorship opportunities.",
      Support_Matching_Title: "Employer Matching, DAFs & Checks",
      Support_Matching_Blurb:
        "Kantorei welcomes corporate matching gifts (Benevity, CyberGrants, YourCause), Donor-Advised Fund grants, and gifts of appreciated securities. Contact [info@kantorei.net](mailto:info@kantorei.net) or call [612-21-SINGS (612-217-4647)](tel:+16122174647) for our EIN and delivery instructions. Checks may be mailed to 660 23rd Ave NW, Saint Paul, MN 55112.",
      Support_Auditions_Title: "Audition for Kantorei",
      Support_Auditions_Blurb:
        "Beyond financial contributions, Kantorei is sustained by the dedication and artistry of our singers. We hold auditions in the Spring (usually mid-May) and the Fall (mid-August) to fill out our roster of singers for the coming season, rehearsing at rotating venues across the Twin Cities. Inquiries and submissions are warmly welcomed year-round. Come sing with us!",
      Tax_Exempt_Disclaimer:
        "Kantorei is a registered 501(c)(3) nonprofit arts organization in Minnesota. Contributions are tax-deductible to the fullest extent permitted by law.",
      Newsletter_Category: "Friends of Kantorei",
      Newsletter_Headline: "Stay in tune with our season.",
      Newsletter_Description:
        "Receive concert announcements, early-access ticket alerts, and artistic listening guides from conductor Adam Reinwald.",
      Newsletter_Button_Text: "Join Free",
      Footer_About_Blurb:
        "Founded in 1988 by Axel Theimer and led by Artistic Director Adam Reinwald, Kantorei is one of Minnesota’s premier choral ensembles—sharing rich, effortless a cappella sound and singing for a lifetime.",
      Home_Newsletter_Title: "Stay in Tune with Friends of Kantorei",
      Home_Newsletter_Description:
        "Join our circle of patrons, alumni, and choral lovers. Get first access to concert tickets, conductor Adam Reinwald’s listening guides, and unreleased choral recordings.",
      Concerts_Newsletter_Title: "Never Miss a Concert Announcement",
      Concerts_Newsletter_Description:
        "Be the first to hear about upcoming season programs, early-access ticket sales, and guest artist appearances across the Twin Cities.",
      No_Concerts_Title: "No Upcoming Concerts",
      No_Concerts_Blurb:
        "We don't have any upcoming concerts scheduled at this time. Join our email list below to be notified as soon as new concert dates, programs, and tickets are announced.",
      Home_Spotlight_Type: "",
      Home_Spotlight_Media_ID: "",
      Home_Spotlight_Title: "Stay in Touch with Kantorei",
      Home_Spotlight_Description:
        "We don't have any upcoming concerts scheduled right now. Join Friends of Kantorei to receive season announcements, recording releases, and priority ticket access.",
      LGL_Form_URL: "https://secure.lglforms.com/form_engine/s/BM1h-KN91G0MJHiPSzPbsA",
    };

    const DISALLOWED_SHEET_SECRET_KEYS = new Set([
      "resend_api_key",
      "mailerlite_api_key",
      "mailerlite_key",
      "mailerlite_token",
      "ticket_tailor_api_key",
      "tt_webhook_secret",
      "ticket_tailor_webhook_secret",
      "tickettailor_webhook_secret",
      "tt_secret",
      "webhook_secret",
      "email_bot_webhook_secret",
      "auth_secret",
      "google_private_key",
      "google_oauth_client_secret",
    ]);

    for (const row of rows) {
      const key = (row[0] ?? "").trim();
      const val = (row[1] ?? "").trim();
      if (key && val && !DISALLOWED_SHEET_SECRET_KEYS.has(key.toLowerCase())) {
        map[key] = val;
      }
    }
    return interpolateAllConfig(map);
  });
}
