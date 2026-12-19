import { cachedFetchJson } from "../../cache";
import { convertDocxToHtml, convertPlainTextToHtml } from "../../domain/docx";
import { DEFAULT_HANDBOOK_HTML, DEFAULT_STRATEGIC_PLAN_HTML } from "../../domain/handbook-content";
import { sanitizeHandbookHtml } from "../../domain/sanitize";
import { extractGoogleId, hasGoogleServiceAccount } from "../../env";
import { fetchWithRetry, getGoogleAccessToken, NotFoundError } from "./client";
import { getPortalConfig } from "./sheets-config";

const DEMO_DIRECTOR_MARKINGS_HTML: Record<string, string> = {
  "demo-doc-advent-markings": sanitizeHandbookHtml(`
    <p><strong>FINAL - </strong></p>
    <p>1.</p>
    <p>Aer Enim - Linda Kachelmeier. 3.5’ - SSAA - TR - marimba DFE orff, tam, clicker</p>
    <p>Veni (arr. Steele) - 2.5’ - TTBB - ATR conducts - hand drum</p>
    <p>Lo, How a Rose (Sandström) - 3.5’ - ATR conducts</p>
    <p><strong>Carol: People Look East!</strong></p>
    <p>——</p>
    <p>2.</p>
    <p>In the Stillness (Beamish) - 2.5’ -- small group A - ATR conducts</p>
    <p>His Voice as the Sound (Parker) - 2 - TR</p>
    <p>O Magnum Mysterium (Lauridsen) - 6 - TR</p>
    <p><strong>Carol: Stil, Still, Stil?</strong></p>
    <p>——</p>
    <p>3.</p>
    <p>Gloria from Masque of Angels (Argento) - 4’ — TR conducts, organ</p>
    <p>Refugee (Deignan) - 7’ - ATR conducts - piano</p>
    <p>——</p>
    <p>4.</p>
    <p>Love Came Down at Christmas (Grundahl) - 3.5 - TR - organ + oboe</p>
    <p>A Spotless Rose (Howells) - 3’ - ATR conducts</p>
    <p>Rise Up, Shepherd (PJC) - 3.5 TR</p>
    <p><strong>Carol: Away In The Manger</strong></p>
    <p>——</p>
    <p>5.</p>
    <p>Regem Natum (Gallus) - 2.5’ — small group - Group B - TR</p>
    <p>Gaudete (Sametz) - 4.5 - ATR conducts</p>
    <p>The Times they are A-Changing (Podd) - 4 - TR - piano</p>
    <p><strong>Carol: Silent Night</strong></p>
    <p><strong>Total time: 52’ + carols + speaking + interludes = 65’</strong></p>
    <h3>Concert Notes &amp; Reference Recordings</h3>
    <ul>
      <li><strong>Veni (arr. Steele):</strong> <a href="https://www.youtube.com/watch?v=QEX8AEPwVQI">Steele Reference Recording</a></li>
      <li><strong>Lo, How a Rose (Sandström):</strong> <a href="https://www.youtube.com/watch?v=sb-TvOUZ4o0">Sandström Reference Recording</a></li>
      <li><strong>O Magnum Mysterium (Lauridsen):</strong> <a href="https://www.youtube.com/watch?v=nn5ken3RJBo">Lauridsen Reference Recording</a></li>
      <li><strong>Gaudete (Sametz):</strong> <a href="https://www.youtube.com/watch?v=9yM6S6qU4uY">Sametz Reference Recording</a></li>
    </ul>
  `),
  "demo-doc-muertos-markings": sanitizeHandbookHtml(`
    <h2>Concert Order &amp; Markings — Día de los Muertos</h2>
    <p><strong>Rehearsal &amp; Performance Notes:</strong> Attacca transitions between Movements I &amp; II of the Howells Requiem.</p>
    <ul>
      <li><strong>1. J.S. Bach — Lobet den Herrn, BWV 230:</strong> Observe breath marks in marked score; B1/B2 detached 8ths in continuo-style passages, legato on melismas. Reference: https://www.youtube.com/watch?v=c6b6B8T3a7E</li>
      <li><strong>2. Herbert Howells — Requiem:</strong> S1/A1 float upper cathedral resonance without heavy vibrato; T1/T2 lean into suspensions at rehearsal [C]. Reference: <a href="https://www.youtube.com/watch?v=1bZ0vF3y4fA">Howells Requiem Reference</a></li>
    </ul>
  `),
};

export async function getRepertoireDocHtml(
  fileId: string,
  requestedName: string,
  locals?: App.Locals
): Promise<{
  title: string;
  html: string;
  sourceType: "gdoc" | "docx" | "text" | "legacy-doc";
  canExportPdf: boolean;
}> {
  if (fileId.startsWith("demo-doc-")) {
    return {
      title: requestedName,
      html:
        DEMO_DIRECTOR_MARKINGS_HTML[fileId] ||
        DEMO_DIRECTOR_MARKINGS_HTML["demo-doc-advent-markings"] ||
        "",
      sourceType: "docx",
      canExportPdf: true,
    };
  }

  return cachedFetchJson(
    `repertoire-doc:${fileId}`,
    300,
    async () => {
      const meta = await getDriveFileMetadata(fileId, locals);
      const title = meta.name || requestedName;

      if (meta.mimeType === "application/vnd.google-apps.document") {
        const token = await getGoogleAccessToken(locals);
        const res = await fetchWithRetry(
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
            fileId
          )}/export?mimeType=text/html`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (!res.ok) {
          throw new Error(`Google Doc markings export failed (${res.status}).`);
        }
        const rawHtml = await res.text();
        return {
          title,
          html: sanitizeHandbookHtml(rawHtml),
          sourceType: "gdoc" as const,
          canExportPdf: true,
        };
      }

      const lower = title.toLowerCase();
      const isDocx =
        meta.mimeType ===
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
        lower.endsWith(".docx");

      if (isDocx) {
        const mediaRes = await fetchDriveMediaResponse(fileId, null, locals);
        if (!mediaRes.ok) {
          throw new Error(`Failed to fetch .docx markings from Google Drive (${mediaRes.status}).`);
        }
        const bytes = new Uint8Array(await mediaRes.arrayBuffer());
        const html = await convertDocxToHtml(bytes);
        return {
          title,
          html,
          sourceType: "docx" as const,
          canExportPdf: false,
        };
      }

      if (meta.mimeType === "text/plain" || lower.endsWith(".txt")) {
        const mediaRes = await fetchDriveMediaResponse(fileId, null, locals);
        if (!mediaRes.ok) {
          throw new Error(`Failed to fetch text notes from Google Drive (${mediaRes.status}).`);
        }
        const rawText = await mediaRes.text();
        return {
          title,
          html: convertPlainTextToHtml(rawText),
          sourceType: "text" as const,
          canExportPdf: false,
        };
      }

      return {
        title,
        html: sanitizeHandbookHtml(
          `<p>This markings file (<strong>${title}</strong>) uses a legacy Word format (<code>.doc</code> / <code>.rtf</code>). Click <strong>Download Original</strong> above to view it, or open it in Google Docs / save as <code>.docx</code> in Drive for instant inline viewing.</p>`
        ),
        sourceType: "legacy-doc" as const,
        canExportPdf: false,
      };
    },
    locals
  );
}

export async function exportGoogleDocPdfResponse(
  fileId: string,
  locals?: App.Locals
): Promise<Response> {
  const token = await getGoogleAccessToken(locals);
  return fetchWithRetry(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      fileId
    )}/export?mimeType=application/pdf`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
}

export async function getDriveFileMetadata(
  fileId: string,
  locals?: App.Locals
): Promise<{
  id: string;
  name: string;
  mimeType: string;
  size?: number;
  parents?: string[];
  modifiedTime?: string;
}> {
  const token = await getGoogleAccessToken(locals);
  const params = new URLSearchParams({
    fields: "id,name,mimeType,size,parents,modifiedTime",
    supportsAllDrives: "true",
  });
  const res = await fetchWithRetry(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?${params.toString()}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );

  if (!res.ok) {
    throw new NotFoundError(`Drive file ${fileId} not found (${res.status}).`);
  }

  const meta = (await res.json()) as {
    id: string;
    name: string;
    mimeType: string;
    size?: string;
    parents?: string[];
    modifiedTime?: string;
  };
  return {
    id: meta.id,
    name: meta.name,
    mimeType: meta.mimeType,
    size: meta.size ? Number(meta.size) : undefined,
    parents: Array.isArray(meta.parents) ? meta.parents : undefined,
    modifiedTime: typeof meta.modifiedTime === "string" ? meta.modifiedTime : undefined,
  };
}

export async function fetchDriveMediaResponse(
  fileId: string,
  rangeHeader: string | null,
  locals?: App.Locals
): Promise<Response> {
  const token = await getGoogleAccessToken(locals);
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  if (rangeHeader) {
    headers.Range = rangeHeader;
  }

  return fetchWithRetry(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      fileId
    )}?alt=media&supportsAllDrives=true`,
    { headers }
  );
}

export async function getHandbookHtml(
  locals?: App.Locals
): Promise<{ html: string; isDemo: boolean }> {
  const config = await getPortalConfig(locals);
  const docId = extractGoogleId(config.Handbook_Google_Doc_ID || "");

  if (
    !hasGoogleServiceAccount(locals) ||
    !docId ||
    docId === "DEMO" ||
    docId.startsWith("PASTE_")
  ) {
    return { html: DEFAULT_HANDBOOK_HTML, isDemo: true };
  }

  const sanitized = await cachedFetchJson(
    "handbook",
    300,
    async () => {
      const token = await getGoogleAccessToken(locals);
      const res = await fetchWithRetry(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
          docId
        )}/export?mimeType=text/html`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!res.ok) {
        throw new Error(`Handbook Google Doc export failed (${res.status})`);
      }
      const rawHtml = await res.text();
      return sanitizeHandbookHtml(rawHtml);
    },
    locals
  );

  return { html: sanitized, isDemo: false };
}

export async function getStrategicPlanHtml(
  locals?: App.Locals
): Promise<{ html: string; isDemo: boolean }> {
  const config = await getPortalConfig(locals);
  const docId = extractGoogleId(config.Strategic_Plan_Google_Doc_ID || "");

  if (
    !hasGoogleServiceAccount(locals) ||
    !docId ||
    docId === "DEMO" ||
    docId.startsWith("PASTE_")
  ) {
    return { html: DEFAULT_STRATEGIC_PLAN_HTML, isDemo: true };
  }

  const sanitized = await cachedFetchJson(
    "strategic-plan",
    300,
    async () => {
      const token = await getGoogleAccessToken(locals);
      const res = await fetchWithRetry(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
          docId
        )}/export?mimeType=text/html`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!res.ok) {
        throw new Error(`Strategic Plan Google Doc export failed (${res.status})`);
      }
      const rawHtml = await res.text();
      return sanitizeHandbookHtml(rawHtml);
    },
    locals
  );

  return { html: sanitized, isDemo: false };
}
