import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildRosterImportCsv,
  buildSquarespaceCopyPack,
  buildUrlInventoryCsv,
  csvEscape,
  interpolateConfigText,
  parseConfigMap,
  writeMigrationKit,
} from "../scripts/migration-kit-format.mjs";

const tempDirs: string[] = [];

function makeTempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kantorei-migration-kit-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("export-migration-kit", () => {
  it("excludes secret-like keys when parsing the Config tab", () => {
    const config = parseConfigMap([
      ["Key", "Value"],
      ["Choir_Name", "Kantorei"],
      ["LGL_Form_URL", "https://secure.lglforms.com/example"],
      ["RESEND_API_KEY", "EXAMPLE_RESEND_KEY"],
      ["AUTH_SECRET", "EXAMPLE_AUTH_VALUE"],
      ["INSTAGRAM_ACCESS_TOKEN", "IG_EXAMPLE_LOGIN_TOKEN"],
      ["EMAIL_BOT_WEBHOOK_SECRET", "EXAMPLE_WEBHOOK_VALUE"],
    ]);

    expect(config).toEqual({
      Choir_Name: "Kantorei",
      LGL_Form_URL: "https://secure.lglforms.com/example",
    });
  });

  it("interpolates dynamic choir config tokens cleanly", () => {
    const rendered = interpolateConfigText(
      "{Choir_Name} is led by {Conductor_Name}. Email {Contact_Email} or call {Contact_Phone_Clean}.",
      {
        Choir_Name: "Kantorei",
        Conductor_Name: "Sample Director",
        Contact_Email: "info@kantoreimn.org",
        Contact_Phone: "(612) 555-0100",
      }
    );

    expect(rendered).toBe(
      "Kantorei is led by Sample Director. Email info@kantoreimn.org or call 6125550100."
    );
  });

  it("escapes CSV quotes/commas and neutralizes formula prefixes", () => {
    expect(csvEscape('Jane "Alto", Doe')).toBe('"Jane ""Alto"", Doe"');
    expect(csvEscape("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
  });

  it("builds a Squarespace copy pack skipping drafts and inactive entries", () => {
    const md = buildSquarespaceCopyPack({
      config: {
        Choir_Name: "Kantorei",
        Hero_Tagline: "{Choir_Name} — Twin Cities",
        Mission_Statement: "Singing together since 1988.",
      },
      concerts: [
        {
          Concert_Slug: "winter-2026",
          Title: "Light in the Winter Dark",
          Dates_Display: "Dec 19",
          Venue_Name: "Main Hall",
          Status: "On_Sale",
          TT_Event_Series_ID: "ev_123",
        },
        {
          Concert_Slug: "secret-draft",
          Title: "Unannounced Concert",
          Status: "Draft",
        },
      ],
      leadership: [
        { Name: "Active Leader", Title: "Director", Order: "1", Active: "TRUE", Bio: "Bio." },
        { Name: "Former Leader", Title: "Director", Order: "2", Active: "FALSE", Bio: "Old." },
      ],
      board: [
        { Name: "Active Member", Role: "President", Order: "1", Active: "TRUE" },
        { Name: "Retired Member", Role: "Secretary", Order: "2", Active: "FALSE" },
      ],
      givingTiers: [
        {
          Tier_Name: "Patron",
          Amount_Range: "$500+",
          Description: "Supports season.",
          Order: "1",
          Active: "TRUE",
        },
      ],
      media: [
        {
          Title: "Winter Song",
          YouTube_URL: "https://youtube.com/watch?v=abc",
          Category: "Concert",
        },
      ],
      publicEnv: {
        PUBLIC_TICKET_TAILOR_BOX_OFFICE_URL: "https://www.tickettailor.com/events/kantorei",
      },
      generatedAt: "2026-12-23T00:00:00.000Z",
    });

    expect(md).toContain("Kantorei — Twin Cities");
    expect(md).toContain("Light in the Winter Dark");
    expect(md).not.toContain("Unannounced Concert");
    expect(md).toContain("Active Leader");
    expect(md).not.toContain("Former Leader");
    expect(md).toContain("Active Member");
    expect(md).not.toContain("Retired Member");
    expect(md).toContain("#0d1826");
    expect(md).toContain("Cormorant Garamond");
  });

  it("exports active and on-leave singers to ROSTER-IMPORT.csv while excluding inactive rows", () => {
    const csv = buildRosterImportCsv([
      ["Email", "Name", "Voice_Part", "Section_Group", "Role", "Phone", "Active"],
      ["ELENA@EXAMPLE.COM", "Elena Rostova", "S1", "Soprano", "Singer", "612-555-0101", "TRUE"],
      [
        "marcus@example.com",
        "Marcus Vance",
        "B2",
        "Bass",
        "Section_Leader",
        "612-555-0102",
        "On_Leave",
      ],
      ["former@example.com", "Former Singer", "T1", "Tenor", "Singer", "612-555-0103", "Inactive"],
      ["disabled@example.com", "Disabled Singer", "A1", "Alto", "Singer", "612-555-0104", "FALSE"],
    ]);

    expect(csv).toContain("Elena Rostova,elena@example.com,S1,Soprano,Singer,612-555-0101,Active");
    expect(csv).toContain(
      "Marcus Vance,marcus@example.com,B2,Bass,Section_Leader,612-555-0102,On_Leave"
    );
    expect(csv).not.toContain("former@example.com");
    expect(csv).not.toContain("disabled@example.com");
  });

  it("writes all migration kit artifacts and copies image assets into outDir", () => {
    const outDir = makeTempDir();
    const assetsDir = makeTempDir();
    fs.mkdirSync(path.join(assetsDir, "leadership"), { recursive: true });
    fs.writeFileSync(path.join(assetsDir, "logo.png"), "png-bytes");
    fs.writeFileSync(path.join(assetsDir, "leadership", "director.webp"), "webp-bytes");

    const result = writeMigrationKit({
      outDir,
      snapshot: {
        timestamp: "2026-12-23T00:00:00.000Z",
        tabs: {
          Config: [
            ["Key", "Value"],
            ["Choir_Name", "Kantorei"],
          ],
          Roster: [
            ["Email", "Name", "Voice_Part", "Section_Group", "Role", "Phone", "Active"],
            [
              "elena@example.com",
              "Elena Rostova",
              "S1",
              "Soprano",
              "Singer",
              "612-555-0101",
              "Active",
            ],
          ],
        },
      },
      publicEnv: { PUBLIC_SITE_URL: "https://kantoreimn.org" },
      assetsSourceDir: assetsDir,
    });

    expect(result.copiedAssets).toBe(2);
    expect(fs.existsSync(path.join(outDir, "SQUARESPACE-COPY-PACK.md"))).toBe(true);
    expect(fs.existsSync(path.join(outDir, "URL-INVENTORY.csv"))).toBe(true);
    expect(fs.existsSync(path.join(outDir, "ROSTER-IMPORT.csv"))).toBe(true);
    expect(fs.existsSync(path.join(outDir, "assets", "logo.png"))).toBe(true);
    expect(fs.existsSync(path.join(outDir, "assets", "leadership", "director.webp"))).toBe(true);

    const urlsCsv = buildUrlInventoryCsv("https://kantoreimn.org/");
    expect(urlsCsv).toContain("https://kantoreimn.org/concerts,/concerts");
    expect(urlsCsv).toContain("https://kantoreimn.org/portal,/singers");
  });
});
