#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { importPKCS8, SignJWT } from "jose";
import { writeMigrationKit } from "./migration-kit-format.mjs";

const TABS_TO_EXPORT = [
  "Config!A1:B",
  "Concerts!A1:K",
  "Board!A1:E",
  "Leadership!A1:G",
  "Giving_Tiers!A1:E",
  "Media!A1:F",
  "Roster!A1:G",
];

function loadDotEnv() {
  const envPath = path.resolve(process.cwd(), ".env");
  const map = {};
  if (!fs.existsSync(envPath)) return map;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    map[key] = val;
  }
  return map;
}

function extractId(raw = "") {
  const t = raw.trim();
  const folder = /\/folders\/([a-zA-Z0-9_-]{15,})/.exec(t);
  if (folder) return folder[1];
  const doc = /\/d\/([a-zA-Z0-9_-]{15,})/.exec(t);
  if (doc) return doc[1];
  return t;
}

function buildDemoSnapshot() {
  return {
    timestamp: new Date().toISOString(),
    sheetId: "DEMO",
    tabs: {
      Config: [
        ["Key", "Value"],
        ["Choir_Name", "Kantorei"],
        ["Conductor_Name", "Artistic Director"],
        ["Hero_Tagline", "Twin Cities Chamber Choir"],
        ["Mission_Statement", "{Choir_Name} brings choral artistry to Minnesota audiences."],
        ["Contact_Email", "info@kantoreimn.org"],
      ],
      Concerts: [
        ["Concert_Slug", "Title", "Dates_Display", "Venue_Name", "Venue_Address", "Status"],
        [
          "winter-sample",
          "Winter Sample Concert",
          "Sat Dec 19 (3:00 PM)",
          "Sample Hall",
          "MN",
          "On_Sale",
        ],
      ],
      Board: [
        ["Name", "Role", "Order", "Bio_Notes", "Active"],
        ["Sample Chair", "Board Chair", "1", "", "TRUE"],
      ],
      Leadership: [
        ["Name", "Title", "Bio", "Order", "Email", "Image_URL", "Active"],
        [
          "Sample Director",
          "Artistic Director",
          "Sample bio.",
          "1",
          "director@example.com",
          "",
          "TRUE",
        ],
      ],
      Giving_Tiers: [
        ["Tier_Name", "Amount_Range", "Description", "Order", "Active"],
        ["Friend", "$100-$249", "Supports concert programming.", "1", "TRUE"],
      ],
      Media: [
        ["Media_ID", "Title", "Subtitle", "YouTube_URL", "Category", "Description"],
        [
          "yt-sample",
          "Sample Recording",
          "Kantorei",
          "https://youtube.com/@kantoreiMN",
          "Video",
          "",
        ],
      ],
      Roster: [
        ["Email", "Name", "Voice_Part", "Section_Group", "Role", "Phone", "Active"],
        [
          "elena.rostova@example.com",
          "Elena Rostova",
          "S1",
          "Soprano",
          "Singer",
          "612-555-0101",
          "Active",
        ],
      ],
    },
  };
}

async function fetchLiveSnapshot(env) {
  const clientEmail = (env.GOOGLE_SERVICE_ACCOUNT_EMAIL || "").trim();
  const privateKeyRaw = (env.GOOGLE_PRIVATE_KEY || "").trim();
  const sheetId = extractId(env.GOOGLE_SHEET_ID || env.GOOGLE_MASTER_SHEET_ID || "");
  if (!clientEmail || !privateKeyRaw || !sheetId || sheetId === "DEMO") return null;

  const privateKey = await importPKCS8(privateKeyRaw.replace(/\\n/g, "\n"), "RS256");
  const now = Math.floor(Date.now() / 1000);
  const assertion = await new SignJWT({
    scope: "https://www.googleapis.com/auth/spreadsheets.readonly",
  })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(clientEmail)
    .setSubject(clientEmail)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(privateKey);

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  if (!tokenRes.ok) throw new Error(`Google token exchange failed (${tokenRes.status})`);
  const { access_token: token } = await tokenRes.json();

  const tabs = {};
  for (const range of TABS_TO_EXPORT) {
    const tabName = range.split("!")[0];
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(range)}`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    tabs[tabName] = res.ok ? (await res.json()).values || [] : [];
  }
  return { timestamp: new Date().toISOString(), sheetId, tabs };
}

function parseArgs(argv) {
  const opts = { demo: false, fromBackup: "", out: "" };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--demo") opts.demo = true;
    else if (argv[i] === "--from-backup" && argv[i + 1]) opts.fromBackup = argv[++i];
    else if (argv[i] === "--out" && argv[i + 1]) opts.out = argv[++i];
  }
  return opts;
}

async function runCli() {
  const opts = parseArgs(process.argv.slice(2));
  const env = { ...loadDotEnv(), ...process.env };
  const dateTag = new Date().toISOString().slice(0, 10);
  const outDir = opts.out
    ? path.resolve(process.cwd(), opts.out)
    : path.resolve(process.cwd(), "backups", `migration-kit-${dateTag}`);

  let snapshot = null;
  if (opts.fromBackup) {
    snapshot = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), opts.fromBackup), "utf8"));
  } else if (opts.demo) {
    snapshot = buildDemoSnapshot();
  } else {
    snapshot = await fetchLiveSnapshot(env);
  }

  if (!snapshot) {
    console.log("Missing live Google credentials (or GOOGLE_SHEET_ID=DEMO).");
    console.log("Pass --demo for a sample kit or --from-backup <file.json> for an offline export.");
    process.exit(0);
  }

  const { copiedAssets } = writeMigrationKit({
    outDir,
    snapshot,
    publicEnv: {
      PUBLIC_SITE_URL: env.PUBLIC_SITE_URL || "https://kantoreimn.org",
      PUBLIC_TICKET_TAILOR_BOX_OFFICE_URL: env.PUBLIC_TICKET_TAILOR_BOX_OFFICE_URL || "",
      PUBLIC_LGL_FORM_URL: env.PUBLIC_LGL_FORM_URL || "",
      YOUTUBE_CHANNEL_ID: env.YOUTUBE_CHANNEL_ID || "",
    },
    assetsSourceDir: path.resolve(process.cwd(), "public/images"),
  });

  console.log(
    `Migration kit exported to ${path.relative(process.cwd(), outDir)} (${copiedAssets} image assets copied).`
  );
  console.log(
    "Upload this folder to Google Drive (Website & Tech Handover/). Do not commit backups/ to Git."
  );
}

runCli().catch((err) => {
  console.error("Migration kit export failed:", err.message);
  process.exit(1);
});
