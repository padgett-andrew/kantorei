import { importPKCS8, SignJWT } from "jose";
import { extractGoogleId, getEnv } from "../../env";

export class ConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConflictError";
  }
}

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}

const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/drive.readonly",
  "https://www.googleapis.com/auth/calendar.readonly",
].join(" ");

const cachedAccessTokens = new Map<string, { token: string; expiresAt: number }>();
const inFlightAccessTokens = new Map<string, Promise<string>>();

export function clearGoogleTokenCache(): void {
  cachedAccessTokens.clear();
  inFlightAccessTokens.clear();
}

const DEFAULT_GOOGLE_FETCH_TIMEOUT_MS = 8_000;
const MAX_RETRY_DELAY_MS = 2_000;

function withTimeoutSignal(
  init?: RequestInit,
  timeoutMs = DEFAULT_GOOGLE_FETCH_TIMEOUT_MS
): RequestInit {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!init?.signal) {
    return { ...init, signal: timeoutSignal };
  }
  const combinedSignal =
    typeof AbortSignal.any === "function"
      ? AbortSignal.any([init.signal, timeoutSignal])
      : timeoutSignal;
  return { ...init, signal: combinedSignal };
}

/**
 * Executes a fetch request with bounded exponential backoff, jitter, and per-attempt timeout.
 * Retries automatically on HTTP 429 (rate limit), 500, 502, 503, 504, or network timeouts.
 */
export async function fetchWithRetry(
  url: string | URL,
  init?: RequestInit,
  maxRetries = 2,
  baseDelayMs = 300,
  timeoutMs = DEFAULT_GOOGLE_FETCH_TIMEOUT_MS
): Promise<Response> {
  let attempt = 0;
  while (true) {
    try {
      const res = await fetch(url, withTimeoutSignal(init, timeoutMs));
      const isTransient =
        res.status === 429 ||
        res.status === 500 ||
        res.status === 502 ||
        res.status === 503 ||
        res.status === 504;

      if (!isTransient || attempt >= maxRetries) {
        return res;
      }

      const retryAfterSec = Number(res.headers.get("retry-after"));
      const rawDelayMs =
        !Number.isNaN(retryAfterSec) && retryAfterSec > 0
          ? retryAfterSec * 1000
          : baseDelayMs * 2 ** attempt + Math.random() * 100;
      const delayMs = Math.min(rawDelayMs, MAX_RETRY_DELAY_MS);

      console.warn(
        `[Google API Retry] Transient HTTP ${res.status} on ${url.toString().split("?")[0]}. Retrying in ${Math.round(delayMs)}ms (attempt ${attempt + 1}/${maxRetries})...`
      );

      await res.body?.cancel().catch(() => undefined);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      attempt++;
    } catch (err) {
      if (attempt >= maxRetries) {
        throw err;
      }
      const delayMs = Math.min(
        baseDelayMs * 2 ** attempt + Math.random() * 100,
        MAX_RETRY_DELAY_MS
      );
      console.warn(
        `[Google API Retry] Network error on ${url.toString().split("?")[0]}. Retrying in ${Math.round(delayMs)}ms (attempt ${attempt + 1}/${maxRetries})...`
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      attempt++;
    }
  }
}

export async function getGoogleAccessToken(locals?: App.Locals): Promise<string> {
  const clientEmail = getEnv("GOOGLE_SERVICE_ACCOUNT_EMAIL", locals).trim();
  const rawPrivateKey = getEnv("GOOGLE_PRIVATE_KEY", locals).trim();
  if (!clientEmail || !rawPrivateKey) {
    throw new Error("Missing Google Service Account credentials.");
  }

  const cached = cachedAccessTokens.get(clientEmail);
  if (cached && cached.expiresAt > Date.now() + 60_000) {
    return cached.token;
  }

  const existingInFlight = inFlightAccessTokens.get(clientEmail);
  if (existingInFlight) {
    return existingInFlight;
  }

  const pending = (async () => {
    const normalizedPem = rawPrivateKey.replace(/\\n/g, "\n");
    const privateKey = await importPKCS8(normalizedPem, "RS256");
    const nowSec = Math.floor(Date.now() / 1000);

    const assertion = await new SignJWT({ scope: GOOGLE_SCOPES })
      .setProtectedHeader({ alg: "RS256", typ: "JWT" })
      .setIssuer(clientEmail)
      .setSubject(clientEmail)
      .setAudience("https://oauth2.googleapis.com/token")
      .setIssuedAt(nowSec - 30) // 30s skew tolerance for edge-to-Google clock drift
      .setExpirationTime(nowSec + 300) // 5 minutes (assertion is exchanged immediately)
      .sign(privateKey);

    const res = await fetchWithRetry("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Google OAuth token exchange failed (${res.status}): ${errText}`);
    }

    const payload = (await res.json()) as { access_token: string; expires_in: number };
    cachedAccessTokens.set(clientEmail, {
      token: payload.access_token,
      expiresAt: Date.now() + (payload.expires_in - 120) * 1000,
    });
    return payload.access_token;
  })().finally(() => {
    inFlightAccessTokens.delete(clientEmail);
  });

  inFlightAccessTokens.set(clientEmail, pending);
  return pending;
}

export async function readSheetValues(range: string, locals?: App.Locals): Promise<string[][]> {
  const sheetId = extractGoogleId(getEnv("GOOGLE_SHEET_ID", locals));
  const token = await getGoogleAccessToken(locals);
  const encodedRange = encodeURIComponent(range);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodedRange}`;

  const res = await fetchWithRetry(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Sheets read failed for ${range} (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { values?: string[][] };
  return data.values ?? [];
}

const FORMULA_TRIGGER_RE = /^[\t\r]*[=+\-@]/;

/**
 * Neutralizes spreadsheet formula injection (CSV/Sheets injection) on untrusted cell values
 * by prefixing a leading apostrophe whenever a cell begins with `=`, `+`, `-`, `@`, tab, or CR.
 */
export function sanitizeSheetCell(value: string): string {
  if (typeof value !== "string" || value.length === 0) return value;
  return FORMULA_TRIGGER_RE.test(value) ? `'${value}` : value;
}

export function sanitizeSheetValues(values: string[][]): string[][] {
  return values.map((row) => row.map((cell) => sanitizeSheetCell(cell)));
}

export async function writeSheetValues(
  range: string,
  values: string[][],
  locals?: App.Locals
): Promise<void> {
  const sheetId = extractGoogleId(getEnv("GOOGLE_SHEET_ID", locals));
  const token = await getGoogleAccessToken(locals);
  const encodedRange = encodeURIComponent(range);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodedRange}?valueInputOption=RAW`;
  const safeValues = sanitizeSheetValues(values);

  const res = await fetchWithRetry(url, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ range, majorDimension: "ROWS", values: safeValues }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Sheets write failed for ${range} (${res.status}): ${errText}`);
  }
}

export async function appendSheetValues(
  range: string,
  values: string[][],
  locals?: App.Locals
): Promise<void> {
  const sheetId = extractGoogleId(getEnv("GOOGLE_SHEET_ID", locals));
  const token = await getGoogleAccessToken(locals);
  const encodedRange = encodeURIComponent(range);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodedRange}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
  const safeValues = sanitizeSheetValues(values);

  const res = await fetchWithRetry(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ majorDimension: "ROWS", values: safeValues }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Sheets append failed for ${range} (${res.status}): ${errText}`);
  }
}

export function padRow(row: string[], length: number): string[] {
  const out = new Array<string>(length).fill("");
  for (let i = 0; i < length; i++) {
    out[i] = row[i] ?? "";
  }
  return out;
}

export function isBlankRow(row: string[]): boolean {
  return row.every((cell) => !cell || cell.trim() === "");
}

/**
 * Returns true only when Google Sheets rejects a range because the target tab does not exist yet
 * (HTTP 400 "Unable to parse range"). Never matches ConflictError, auth errors, or 5xx/429 outages.
 */
export function isMissingSheetTabError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (err instanceof ConflictError || err instanceof NotFoundError) return false;
  const msg = err.message;
  return /\(400\)/.test(msg) && /unable to parse range/i.test(msg);
}

function columnIndexToLetter(count: number): string {
  let n = Math.max(1, count);
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

/**
 * Idempotently creates a missing Google Sheet tab via batchUpdate and writes its header row using RAW mode.
 * Returns `{ created: false }` without overwriting Row 1 if another request created the tab concurrently.
 */
export async function ensureSheetTab(
  tabName: string,
  headers: string[],
  locals?: App.Locals
): Promise<{ created: boolean }> {
  const sheetId = extractGoogleId(getEnv("GOOGLE_SHEET_ID", locals));
  const token = await getGoogleAccessToken(locals);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}:batchUpdate`;

  const res = await fetchWithRetry(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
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

  let alreadyExisted = false;
  if (!res.ok) {
    const errText = await res.text();
    // Ignore benign race if another request just created the tab
    if (res.status === 400 && /already exists/i.test(errText)) {
      alreadyExisted = true;
    } else {
      throw new Error(`Google Sheets addSheet failed for ${tabName} (${res.status}): ${errText}`);
    }
  }

  if (!alreadyExisted && headers.length > 0) {
    const endCol = columnIndexToLetter(headers.length);
    await writeSheetValues(`${tabName}!A1:${endCol}1`, [headers], locals);
  }

  return { created: !alreadyExisted };
}
