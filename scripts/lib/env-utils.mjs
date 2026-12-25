import fs from "node:fs";
import path from "node:path";

/**
 * Loads key=value entries from a local .env file without mutating process.env.
 */
function loadDotEnv(cwd = process.cwd()) {
  const envPath = path.resolve(cwd, ".env");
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

/**
 * Returns merged environment variables where explicit process.env takes precedence over .env
 * (unless preferDotEnv is set, where non-empty .env values override shell defaults).
 */
export function loadMergedEnv(options = {}) {
  const dotEnv = loadDotEnv(options.cwd);
  if (options.preferDotEnv) {
    const merged = { ...process.env };
    for (const [k, v] of Object.entries(dotEnv)) {
      if (v !== "") merged[k] = v;
    }
    return merged;
  }
  return { ...dotEnv, ...process.env };
}

/**
 * Extracts a Google Sheets / Docs / Drive folder ID from a full URL or raw ID.
 */
export function extractGoogleId(raw = "") {
  const trimmed = String(raw).trim();
  const folder = /\/folders\/([a-zA-Z0-9_-]{15,})/.exec(trimmed);
  if (folder?.[1]) return folder[1];
  const doc = /\/d\/([a-zA-Z0-9_-]{15,})/.exec(trimmed);
  if (doc?.[1]) return doc[1];
  const idParam = /[?&]id=([a-zA-Z0-9_-]{15,})/.exec(trimmed);
  if (idParam?.[1]) return idParam[1];
  return trimmed;
}
