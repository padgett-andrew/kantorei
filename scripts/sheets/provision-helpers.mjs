/**
 * Google Sheets provisioning helpers used by scripts/init-sheets.mjs.
 */
const SHEETS_API_BASE = "https://sheets.googleapis.com/v4/spreadsheets";

function authHeaders(token, withJson = false) {
  return {
    Authorization: `Bearer ${token}`,
    ...(withJson ? { "Content-Type": "application/json" } : {}),
  };
}

export async function fetchSheetMap(sheetId, token) {
  const res = await fetch(`${SHEETS_API_BASE}/${sheetId}`, {
    headers: authHeaders(token),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to read spreadsheet metadata (${res.status}): ${errText}`);
  }
  const meta = await res.json();
  const sheetMap = new Map();
  for (const sheet of meta.sheets || []) {
    sheetMap.set(sheet.properties.title, sheet.properties.sheetId);
  }
  return {
    title: meta.properties?.title || "Choir Sheet",
    sheetMap,
  };
}

async function createMissingTab(sheetId, token, tabName, spec) {
  console.log(`➕ Creating missing tab [${tabName}]...`);
  const addRes = await fetch(`${SHEETS_API_BASE}/${sheetId}:batchUpdate`, {
    method: "POST",
    headers: authHeaders(token, true),
    signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({
      requests: [
        {
          addSheet: {
            properties: {
              title: tabName,
              gridProperties: { frozenRowCount: 1 },
            },
          },
        },
      ],
    }),
  });
  if (!addRes.ok) {
    console.error(`   ⚠️ Failed to create sheet [${tabName}]:`, await addRes.text());
    return;
  }

  const valuesToWrite = [spec.headers, ...(spec.sampleRows || [])];
  const writeRes = await fetch(
    `${SHEETS_API_BASE}/${sheetId}/values/${encodeURIComponent(`${tabName}!A1`)}?valueInputOption=USER_ENTERED`,
    {
      method: "PUT",
      headers: authHeaders(token, true),
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        range: `${tabName}!A1`,
        majorDimension: "ROWS",
        values: valuesToWrite,
      }),
    }
  );
  if (writeRes.ok) {
    console.log(`   ✅ Created [${tabName}] with ${spec.headers.length} canonical headers.`);
  }
}

async function ensureExistingTabHeaders(sheetId, token, tabName, spec) {
  const headRes = await fetch(
    `${SHEETS_API_BASE}/${sheetId}/values/${encodeURIComponent(`${tabName}!A1:Z1`)}`,
    { headers: authHeaders(token), signal: AbortSignal.timeout(10_000) }
  );
  if (!headRes.ok) return;

  const headData = await headRes.json();
  const currentHeaders = headData.values?.[0] || [];
  const missing = spec.headers.filter(
    (h) => !currentHeaders.some((ch) => ch.trim().toLowerCase() === h.toLowerCase())
  );

  if (missing.length === 0) {
    console.log(`✅ [${tabName}] is healthy (all ${spec.headers.length} headers present).`);
    return;
  }

  console.log(`⚠️  [${tabName}] is missing columns: ${missing.join(", ")}`);
  const updatedHeaders = [...currentHeaders, ...missing];
  await fetch(
    `${SHEETS_API_BASE}/${sheetId}/values/${encodeURIComponent(`${tabName}!A1`)}?valueInputOption=USER_ENTERED`,
    {
      method: "PUT",
      headers: authHeaders(token, true),
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        range: `${tabName}!A1`,
        majorDimension: "ROWS",
        values: [updatedHeaders],
      }),
    }
  );
  console.log(`   ✅ Appended missing columns to [${tabName}].`);
}

export async function ensureTabsAndHeaders(sheetId, token, sheetMap, schemaSpec) {
  for (const [tabName, spec] of Object.entries(schemaSpec)) {
    if (!sheetMap.has(tabName)) {
      await createMissingTab(sheetId, token, tabName, spec);
    } else {
      await ensureExistingTabHeaders(sheetId, token, tabName, spec);
    }
  }
}

export async function provisionDropdownValidations(sheetId, token, updatedSheetMap, schemaSpec) {
  console.log("\n🔽 Provisioning In-Cell Dropdowns & Data Validation Rules...");
  const validationRequests = [];

  for (const [tabName, spec] of Object.entries(schemaSpec)) {
    if (!spec.validations?.length) continue;
    const targetSheetId = updatedSheetMap.get(tabName);
    if (targetSheetId === undefined) continue;

    const headRes = await fetch(
      `${SHEETS_API_BASE}/${sheetId}/values/${encodeURIComponent(`${tabName}!A1:Z1`)}`,
      { headers: authHeaders(token), signal: AbortSignal.timeout(10_000) }
    );
    if (!headRes.ok) continue;

    const headData = await headRes.json();
    const currentHeaders = (headData.values?.[0] || []).map((h) => h.trim().toLowerCase());

    for (const v of spec.validations) {
      const colIdx = currentHeaders.indexOf(v.column.trim().toLowerCase());
      if (colIdx === -1) {
        console.warn(`   ⚠️ Column "${v.column}" not found in [${tabName}], skipping validation.`);
        continue;
      }
      validationRequests.push({
        tabName,
        column: v.column,
        optionCount: v.options.length,
        request: {
          setDataValidation: {
            range: {
              sheetId: targetSheetId,
              startRowIndex: 1,
              startColumnIndex: colIdx,
              endColumnIndex: colIdx + 1,
            },
            rule: {
              condition: {
                type: "ONE_OF_LIST",
                values: v.options.map((opt) => ({ userEnteredValue: opt })),
              },
              inputMessage: v.message,
              strict: false,
              showCustomUi: true,
            },
          },
        },
      });
    }
  }

  if (validationRequests.length === 0) return;

  const batchRes = await fetch(`${SHEETS_API_BASE}/${sheetId}:batchUpdate`, {
    method: "POST",
    headers: authHeaders(token, true),
    signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({ requests: validationRequests.map((vr) => vr.request) }),
  });

  if (!batchRes.ok) {
    console.error(`   ⚠️ Failed to apply dropdown validation rules: ${await batchRes.text()}`);
    return;
  }

  for (const vr of validationRequests) {
    console.log(
      `   🔘 [${vr.tabName}] Dropdown configured for "${vr.column}" (${vr.optionCount} options)`
    );
  }
  console.log(
    `   ✅ Successfully configured ${validationRequests.length} interactive dropdown rules!`
  );
}

export async function harmonizeRosterStatus(sheetId, token) {
  try {
    const res = await fetch(
      `${SHEETS_API_BASE}/${sheetId}/values/${encodeURIComponent("Roster!A2:G")}`,
      { headers: authHeaders(token), signal: AbortSignal.timeout(10_000) }
    );
    if (!res.ok) return;
    const rows = (await res.json()).values || [];
    let needsUpdate = false;
    const patchedRows = rows.map((r) => {
      if (r[6] === "TRUE" || r[6] === "true") {
        needsUpdate = true;
        const copy = [...r];
        copy[6] = "Active";
        return copy;
      }
      return r;
    });
    if (!needsUpdate) return;

    await fetch(
      `${SHEETS_API_BASE}/${sheetId}/values/${encodeURIComponent("Roster!A2:G")}?valueInputOption=USER_ENTERED`,
      {
        method: "PUT",
        headers: authHeaders(token, true),
        signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({ range: "Roster!A2:G", majorDimension: "ROWS", values: patchedRows }),
      }
    );
    console.log('\n✨ Harmonized existing Roster active rows to display "Active".');
  } catch (err) {
    console.warn("   ⚠️ Could not harmonize existing Roster rows:", err.message);
  }
}

async function formatConfigSheetColumns(sheetId, token, configSheetId) {
  if (configSheetId === undefined) return;
  await fetch(`${SHEETS_API_BASE}/${sheetId}:batchUpdate`, {
    method: "POST",
    headers: authHeaders(token, true),
    signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({
      requests: [
        {
          updateDimensionProperties: {
            range: { sheetId: configSheetId, dimension: "COLUMNS", startIndex: 0, endIndex: 1 },
            properties: { pixelSize: 240 },
            fields: "pixelSize",
          },
        },
        {
          updateDimensionProperties: {
            range: { sheetId: configSheetId, dimension: "COLUMNS", startIndex: 1, endIndex: 3 },
            properties: { pixelSize: 460 },
            fields: "pixelSize",
          },
        },
        {
          repeatCell: {
            range: {
              sheetId: configSheetId,
              startRowIndex: 1,
              startColumnIndex: 1,
              endColumnIndex: 3,
            },
            cell: { userEnteredFormat: { wrapStrategy: "WRAP" } },
            fields: "userEnteredFormat.wrapStrategy",
          },
        },
      ],
    }),
  });
  console.log(
    "✨ Configured [Config] column widths (240px key, 460px value & notes) and wrapping."
  );
}

export async function harmonizeConfigTab(sheetId, token, updatedSheetMap, configSampleRows) {
  try {
    const configRes = await fetch(
      `${SHEETS_API_BASE}/${sheetId}/values/${encodeURIComponent("Config!A1:C")}`,
      { headers: authHeaders(token), signal: AbortSignal.timeout(10_000) }
    );
    if (!configRes.ok) return;

    const configValues = (await configRes.json()).values || [];
    const currentHeaders = configValues[0] || [];
    const dataRows = configValues.slice(1);

    if (currentHeaders.length < 3 || !currentHeaders[2]?.toLowerCase().includes("description")) {
      await fetch(
        `${SHEETS_API_BASE}/${sheetId}/values/${encodeURIComponent("Config!C1")}?valueInputOption=USER_ENTERED`,
        {
          method: "PUT",
          headers: authHeaders(token, true),
          signal: AbortSignal.timeout(10_000),
          body: JSON.stringify({
            range: "Config!C1",
            majorDimension: "ROWS",
            values: [["Description / Where It Appears"]],
          }),
        }
      );
      console.log('   ✅ Added "Description / Where It Appears" column header to [Config].');
    }

    const existingKeyMap = new Map();
    dataRows.forEach((row, idx) => {
      const key = (row[0] || "").trim();
      if (key) existingKeyMap.set(key.toLowerCase(), { rowIndex: idx + 2, row });
    });

    const updateBatch = [];
    const rowsToAppend = [];

    for (const [key, defVal, desc] of configSampleRows) {
      const existing = existingKeyMap.get(key.toLowerCase());
      if (!existing) {
        rowsToAppend.push([key, defVal, desc]);
      } else if (
        key === "Support_Matching_Blurb" &&
        existing.row[1] &&
        !existing.row[1].includes("{")
      ) {
        updateBatch.push({
          range: `Config!B${existing.rowIndex}:C${existing.rowIndex}`,
          values: [[defVal, desc]],
        });
      } else if (!existing.row[2] || existing.row[2].trim() === "" || existing.row[2] !== desc) {
        updateBatch.push({ range: `Config!C${existing.rowIndex}`, values: [[desc]] });
      }
    }

    if (updateBatch.length > 0) {
      await fetch(`${SHEETS_API_BASE}/${sheetId}/values:batchUpdate`, {
        method: "POST",
        headers: authHeaders(token, true),
        signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({ valueInputOption: "USER_ENTERED", data: updateBatch }),
      });
      console.log(`\n✨ Annotated ${updateBatch.length} existing [Config] keys with descriptions.`);
    }

    if (rowsToAppend.length > 0) {
      await fetch(
        `${SHEETS_API_BASE}/${sheetId}/values/${encodeURIComponent("Config!A:C")}:append?valueInputOption=USER_ENTERED`,
        {
          method: "POST",
          headers: authHeaders(token, true),
          signal: AbortSignal.timeout(10_000),
          body: JSON.stringify({ majorDimension: "ROWS", values: rowsToAppend }),
        }
      );
      console.log(`✨ Added ${rowsToAppend.length} missing canonical keys to [Config].`);
    }

    await formatConfigSheetColumns(sheetId, token, updatedSheetMap.get("Config"));
  } catch (err) {
    console.warn("   ⚠️ Could not harmonize Config tab:", err.message);
  }
}

export async function syncCanonicalRoster(sheetId, token, rosterRows) {
  try {
    console.log("\n👥 Synchronizing full canonical Roster to Choir Sheet...");
    await fetch(`${SHEETS_API_BASE}/${sheetId}/values/${encodeURIComponent("Roster!A2:G")}:clear`, {
      method: "POST",
      headers: authHeaders(token, true),
      signal: AbortSignal.timeout(10_000),
    });
    const syncRes = await fetch(
      `${SHEETS_API_BASE}/${sheetId}/values/${encodeURIComponent("Roster!A2:G")}?valueInputOption=USER_ENTERED`,
      {
        method: "PUT",
        headers: authHeaders(token, true),
        signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({ range: "Roster!A2:G", majorDimension: "ROWS", values: rosterRows }),
      }
    );
    if (syncRes.ok) {
      console.log(`   ✅ Wrote ${rosterRows.length} active singers to [Roster]!`);
    } else {
      console.error("   ⚠️ Failed to sync roster rows:", await syncRes.text());
    }
  } catch (err) {
    console.error("   ⚠️ Error synchronizing roster:", err.message);
  }
}
