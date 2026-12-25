import type { SheetWarning } from "../../../types/portal";
import type { PortalConfig } from "../../../types/public";
import { cachedFetchJson } from "../../cache";
import { interpolateAllConfig } from "../../domain/config-interpolate";
import { getEnv, isSandboxSheetMode } from "../../env";
import { readSheetValues } from "./client";
import { demoStore } from "./demo-store";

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
  "instagram_access_token",
  "instagram_token",
  "instagram_app_secret",
  "mailchimp_api_key",
  "mailchimp_key",
  "mailchimp_token",
]);

function buildDefaultPortalConfig(envRepertoireFolder: string): PortalConfig {
  return {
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
      "Founded in 1988 by Dr. Axel Theimer, and now led by {Conductor_Name}, {Choir_Name} is one of the premier choral ensembles in Minnesota. With an integral focus on vocal health, {Choir_Name}’s singers have set a standard in Minnesota for rich and effortless choral sound. {Choir_Name} performs a wide range of mostly a cappella music from around the world. Most concerts include signature pieces complementing pieces from both well-known and emerging composers.",
    About_History_P2:
      "{Choir_Name} performs primarily in Minnesota and shares recordings worldwide. Through its outreach programming, {Choir_Name} invites audiences of all ages to share its pursuit of singing for a lifetime.",
    Auditions_Blurb:
      "We welcome inquiries from experienced Twin Cities choral singers across all voice parts (SATB · general sections and split parts) who share our commitment to vocal health, independent preparation, and expressive a cappella ensemble singing.",
    Auditions_Timing_Note:
      "We hold auditions in the Spring (usually mid-May) and the Fall (mid-August) to fill out a roster of singers for the coming season. Auditions are heard by Artistic Director {Conductor_Name} and section leaders, and consist of singing a prepared selection a cappella, some basic musicianship checks, and a brief interview. Inquiries and submissions are warmly welcomed year-round. Come sing with us!",
    Auditions_Rehearsal_Cadence:
      "{Choir_Name} rehearses Sunday evenings at rotating venues across the Twin Cities metro area (typically 6–8 rehearsals per concert cycle), beginning each season with a community retreat.",
    Auditions_Process_Note:
      "Auditions are heard by Artistic Director {Conductor_Name} and section leaders, and consist of singing a prepared selection a cappella, some basic musicianship checks, and a brief interview.",
    Auditions_Form_URL: "",
    Support_Hero_Title: "Sustain choral artistry and lifelong singing in Minnesota.",
    Support_Hero_Subtitle:
      "Every contribution to {Choir_Name} funds performances, composer commissions, recordings shared worldwide, Friends of {Choir_Name} community programming, and keeps ensemble membership free of mandatory singer dues.",
    Support_Gala_Title: "Annual {Choir_Name} Gala & Friendraisers",
    Support_Gala_Blurb:
      "Our annual Gala is {Choir_Name}’s signature fundraising celebration—bringing singers, alumni, and patrons together for live music, hospitality, and community support. Follow us on Instagram and Facebook for upcoming Gala dates and sponsorship opportunities.",
    Support_Matching_Title: "Employer Matching, DAFs & Checks",
    Support_Matching_Blurb:
      "{Choir_Name} welcomes corporate matching gifts (Benevity, CyberGrants, YourCause), Donor-Advised Fund grants, and gifts of appreciated securities. Contact [{Contact_Email}](mailto:{Contact_Email}) or call [{Contact_Phone}](tel:{Contact_Phone_Clean}) for our EIN and delivery instructions. Checks may be mailed to {Contact_Address}.",
    Support_Auditions_Title: "Audition for {Choir_Name}",
    Support_Auditions_Blurb:
      "Beyond financial contributions, {Choir_Name} is sustained by the dedication and artistry of our singers. We hold auditions in the Spring (usually mid-May) and the Fall (mid-August) to fill out our roster of singers for the coming season, rehearsing at rotating venues across the Twin Cities. Inquiries and submissions are warmly welcomed year-round. Come sing with us!",
    Tax_Exempt_Disclaimer:
      "{Choir_Name} is a registered 501(c)(3) nonprofit arts organization in Minnesota. Contributions are tax-deductible to the fullest extent permitted by law.",
    Newsletter_Category: "Friends of {Choir_Name}",
    Newsletter_Headline: "Stay in tune with our season.",
    Newsletter_Description:
      "Receive concert announcements, early-access ticket alerts, and artistic listening guides from conductor {Conductor_Name}.",
    Newsletter_Button_Text: "Join Free",
    Footer_About_Blurb:
      "Founded in 1988 by Axel Theimer and led by Artistic Director {Conductor_Name}, {Choir_Name} is one of Minnesota’s premier choral ensembles—sharing rich, effortless a cappella sound and singing for a lifetime.",
    Home_Newsletter_Title: "Stay in Tune with Friends of {Choir_Name}",
    Home_Newsletter_Description:
      "Join our circle of patrons, alumni, and choral lovers. Get first access to concert tickets, conductor {Conductor_Name}’s listening guides, and unreleased choral recordings.",
    Concerts_Newsletter_Title: "Never Miss a Concert Announcement",
    Concerts_Newsletter_Description:
      "Be the first to hear about upcoming season programs, early-access ticket sales, and guest artist appearances across the Twin Cities.",
    No_Concerts_Title: "No Upcoming Concerts",
    No_Concerts_Blurb:
      "We don't have any upcoming concerts scheduled at this time. Join our email list below to be notified as soon as new concert dates, programs, and tickets are announced.",
    Home_Spotlight_Type: "",
    Home_Spotlight_Media_ID: "",
    Home_Spotlight_Title: "Stay in Touch with {Choir_Name}",
    Home_Spotlight_Description:
      "We don't have any upcoming concerts scheduled right now. Join Friends of {Choir_Name} to receive season announcements, recording releases, and priority ticket access.",
    LGL_Form_URL: "https://secure.lglforms.com/form_engine/s/BM1h-KN91G0MJHiPSzPbsA",
  };
}

const KNOWN_CONFIG_KEYS = new Set([
  ...Object.keys(buildDefaultPortalConfig("")),
  "Associate_Director_Email",
  "Associate_Conductor_Email",
  "Attendance_Admin_Emails",
  "Absence_Notification_Emails",
  "Additional_Admin_Emails",
  "Notify_All_Admins_On_Absence",
  "MailerLite_Group_ID",
  "MailerLite_TT_Group_ID",
  "Mailchimp_Audience_ID",
  "Portal_From_Email",
  "PORTAL_FROM_EMAIL",
  "Sandbox_Override_Email",
  "SANDBOX_OVERRIDE_EMAIL",
  "Hero_Video_URL",
  "Hero_Image_URL",
  "Auditions_Google_Form_URL",
  "Spotlight_Type",
  "Spotlight_Media_ID",
  "Instagram_Posts",
  "Current_Season",
  "Current_Program_Title",
  "Director_Notes_Doc_ID",
  "Repertoire_Notes_Doc_ID",
  "Footer_Auditions_Blurb",
]);

function isKnownConfigKey(key: string): boolean {
  if (KNOWN_CONFIG_KEYS.has(key)) return true;
  if (/(admin|director|conductor|attendance|absence).*email/i.test(key)) return true;
  return false;
}

export async function getPortalConfigWithWarnings(
  locals?: App.Locals
): Promise<{ config: PortalConfig; warnings: SheetWarning[] }> {
  const envRepertoireFolder = getEnv("REPERTOIRE_DRIVE_FOLDER_ID", locals).trim();

  if (isSandboxSheetMode(locals)) {
    return {
      config: interpolateAllConfig({
        ...demoStore.config,
        ...(envRepertoireFolder ? { Repertoire_Drive_Folder_ID: envRepertoireFolder } : {}),
      }),
      warnings: [],
    };
  }

  try {
    return await cachedFetchJson(
      "config",
      60,
      async () => {
        const rows = await readSheetValues("Config!A2:C", locals);
        const map = buildDefaultPortalConfig(envRepertoireFolder);
        const warnings: SheetWarning[] = [];

        rows.forEach((row, idx) => {
          const key = (row[0] ?? "").trim();
          const val = (row[1] ?? "").trim();
          if (!key) return;

          if (DISALLOWED_SHEET_SECRET_KEYS.has(key.toLowerCase())) {
            warnings.push({
              tab: "Config",
              rowNumber: idx + 2,
              message: `Ignored privileged secret key "${key}" — store API keys and webhook secrets in Cloudflare Worker secrets only.`,
            });
            return;
          }

          if (!isKnownConfigKey(key)) {
            warnings.push({
              tab: "Config",
              rowNumber: idx + 2,
              message: `Unknown Config key "${key}" — check spelling against docs/sheets-schema.md.`,
            });
          }

          if (val) {
            map[key] = val;
          }
        });

        return { config: interpolateAllConfig(map), warnings };
      },
      locals
    );
  } catch (err) {
    console.warn(
      "[Config Resilience] Falling back to default portal config after cold-start outage:",
      err instanceof Error ? err.message : err
    );
    return {
      config: interpolateAllConfig(buildDefaultPortalConfig(envRepertoireFolder)),
      warnings: [],
    };
  }
}

export async function getPortalConfig(locals?: App.Locals): Promise<PortalConfig> {
  const { config } = await getPortalConfigWithWarnings(locals);
  return config;
}
