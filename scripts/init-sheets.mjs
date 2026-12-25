#!/usr/bin/env node
import { extractGoogleId, loadMergedEnv } from "./lib/env-utils.mjs";
import { getGoogleServiceAccountToken } from "./lib/google-auth.mjs";
import {
  ensureTabsAndHeaders,
  fetchSheetMap,
  harmonizeConfigTab,
  harmonizeRosterStatus,
  provisionDropdownValidations,
  syncCanonicalRoster,
} from "./sheets/provision-helpers.mjs";
import { CONFIG_SCHEMA } from "./sheets/schema-config.mjs";
import { OPS_SCHEMA_TABS } from "./sheets/schema-ops.mjs";
import { PUBLIC_SCHEMA_TABS } from "./sheets/schema-public.mjs";

const SCHEMA_SPEC = {
  Roster: OPS_SCHEMA_TABS.Roster,
  Schedule: OPS_SCHEMA_TABS.Schedule,
  Absences: OPS_SCHEMA_TABS.Absences,
  Concerts: PUBLIC_SCHEMA_TABS.Concerts,
  Config: CONFIG_SCHEMA,
  Board: PUBLIC_SCHEMA_TABS.Board,
  Leadership: PUBLIC_SCHEMA_TABS.Leadership,
  Giving_Tiers: PUBLIC_SCHEMA_TABS.Giving_Tiers,
  Media: PUBLIC_SCHEMA_TABS.Media,
  Seating_Charts: OPS_SCHEMA_TABS.Seating_Charts,
  Snacks: OPS_SCHEMA_TABS.Snacks,
  Messages: OPS_SCHEMA_TABS.Messages,
  Auditions: OPS_SCHEMA_TABS.Auditions,
};

function printDemoSchema() {
  console.log("ℹ️   Running in DEMO mode or missing Google credentials.");
  console.log("   Here is the canonical schema layout for the Choir Google Sheet:\n");
  for (const [tab, spec] of Object.entries(SCHEMA_SPEC)) {
    console.log(`   📄 [${tab}]`);
    console.log(`      Columns: ${spec.headers.join(", ")}`);
    if (spec.validations?.length) {
      for (const v of spec.validations) {
        console.log(`      🔘 Dropdown on "${v.column}": [${v.options.join(", ")}]`);
      }
    }
    console.log("");
  }
  console.log("Set your credentials in .env to provision live sheets automatically.\n");
}

async function run() {
  const env = loadMergedEnv();
  const clientEmail = (env.GOOGLE_SERVICE_ACCOUNT_EMAIL || "").trim();
  const privateKeyRaw = (env.GOOGLE_PRIVATE_KEY || "").trim();
  const sheetId = extractGoogleId(env.GOOGLE_SHEET_ID || env.GOOGLE_MASTER_SHEET_ID || "");

  console.log("\n======================================================");
  console.log(" 🛠️   KANTOREI CHOIR GOOGLE SHEET SCHEMA PROVISIONER");
  console.log("======================================================\n");

  if (!clientEmail || !privateKeyRaw || !sheetId || sheetId === "DEMO") {
    printDemoSchema();
    process.exit(0);
  }

  try {
    process.stdout.write("🔑 Authenticating with Google Cloud...");
    const token = await getGoogleServiceAccountToken({
      clientEmail,
      privateKeyRaw,
      scope: "https://www.googleapis.com/auth/spreadsheets",
    });
    console.log(" Connected!\n");

    console.log(`🔍 Inspecting Google Spreadsheet ID: ${sheetId}...`);
    const { title, sheetMap } = await fetchSheetMap(sheetId, token);
    console.log(`   Spreadsheet Title: "${title}"`);
    console.log(`   Existing Tabs: ${Array.from(sheetMap.keys()).join(", ")}\n`);

    await ensureTabsAndHeaders(sheetId, token, sheetMap, SCHEMA_SPEC);

    const { sheetMap: updatedSheetMap } = await fetchSheetMap(sheetId, token);
    await provisionDropdownValidations(sheetId, token, updatedSheetMap, SCHEMA_SPEC);
    await harmonizeRosterStatus(sheetId, token);
    await harmonizeConfigTab(sheetId, token, updatedSheetMap, SCHEMA_SPEC.Config.sampleRows);

    if (process.argv.includes("--sync-roster")) {
      await syncCanonicalRoster(sheetId, token, SCHEMA_SPEC.Roster.sampleRows);
    }

    console.log("\n======================================================");
    console.log("🎉 Google Sheet Schema & Dropdown Provisioning Complete!");
    console.log("======================================================\n");
  } catch (err) {
    console.error("\n❌ Provisioning failed:", err.message);
    process.exit(1);
  }
}

run();
