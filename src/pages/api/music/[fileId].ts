import type { APIRoute } from "astro";
import { requireSinger, unauthorizedJson } from "../../../lib/auth";
import { extractReferenceRecordingsFromHtml } from "../../../lib/domain/youtube";
import { NotFoundError } from "../../../lib/providers/google/client";
import {
  generateDemoPdfBytes,
  generateDemoWavBytes,
} from "../../../lib/providers/google/demo-media-bytes";
import { isAuthorizedRepertoireFile } from "../../../lib/providers/google/drive-authz";
import {
  exportGoogleDocPdfResponse,
  fetchDriveMediaResponse,
  getDriveFileMetadata,
  getRepertoireDocHtml,
} from "../../../lib/providers/google/drive-docs";

export function sanitizeFilename(raw: string): string {
  const cleaned = raw
    .replace(/[^a-zA-Z0-9._ -]/g, "_")
    .replace(/\s+/g, "_")
    .replace(/^\.+/, "")
    .slice(0, 120);
  return cleaned || "repertoire-file";
}

function buildNotModifiedResponse(etag: string): Response {
  return new Response(null, {
    status: 304,
    headers: {
      ETag: etag,
      "Cache-Control": "private, max-age=3600",
      "Accept-Ranges": "bytes",
    },
  });
}

function rangeNotSatisfiableResponse(total: number, message = "Range Not Satisfiable."): Response {
  return new Response(message, {
    status: 416,
    headers: { "Content-Range": `bytes */${total}` },
  });
}

function parseSingleByteRange(
  rangeHeader: string,
  total: number
): { start: number; end: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
  if (!match || (!match[1] && !match[2])) {
    return null;
  }

  let start: number;
  let end: number;
  if (!match[1] && match[2]) {
    // RFC 9110 suffix byte-range request (e.g. bytes=-500)
    const suffixLen = Number(match[2]);
    if (!Number.isFinite(suffixLen) || suffixLen <= 0 || total === 0) {
      return null;
    }
    start = Math.max(0, total - suffixLen);
    end = total - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
  }

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    start > end ||
    start >= total
  ) {
    return null;
  }
  return { start, end };
}

export function sliceBytesForRange(
  bytes: Uint8Array,
  rangeHeader: string | null,
  mimeType: string,
  filename: string,
  forceDownload: boolean,
  etag?: string
): Response {
  const total = bytes.byteLength;
  const disposition = `${forceDownload ? "attachment" : "inline"}; filename="${filename}"`;

  const headers: Record<string, string> = {
    "Content-Type": mimeType,
    "Accept-Ranges": "bytes",
    "Content-Disposition": disposition,
    "Cache-Control": "private, max-age=3600",
  };
  if (etag) {
    headers.ETag = etag;
  }

  if (rangeHeader?.trim().toLowerCase().startsWith("bytes=")) {
    const parsedRange = parseSingleByteRange(rangeHeader, total);
    if (!parsedRange) {
      return rangeNotSatisfiableResponse(total);
    }
    const { start, end } = parsedRange;
    const chunk = bytes.slice(start, end + 1);
    headers["Content-Length"] = String(chunk.byteLength);
    headers["Content-Range"] = `bytes ${start}-${end}/${total}`;
    return new Response(chunk.buffer, {
      status: 206,
      headers,
    });
  }

  const fullCopy = bytes.slice();
  headers["Content-Length"] = String(total);
  return new Response(fullCopy.buffer, {
    status: 200,
    headers,
  });
}

async function handleDocHtmlResponse(
  fileId: string,
  requestedName: string,
  locals: App.Locals
): Promise<Response> {
  try {
    const doc = await getRepertoireDocHtml(fileId, requestedName, locals);
    const referenceLinks = extractReferenceRecordingsFromHtml(doc.html);
    return new Response(JSON.stringify({ ...doc, referenceLinks }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (err) {
    if (err instanceof NotFoundError) {
      return new Response(JSON.stringify({ error: "Markings document not found." }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }
    console.error("[Markings HTML Error]", err);
    return new Response(JSON.stringify({ error: "Unable to render markings document." }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}

function handleDemoMediaResponse(params: {
  fileId: string;
  requestedName: string;
  rangeHeader: string | null;
  ifNoneMatch?: string;
  forceDownload: boolean;
}): Response {
  const { fileId, requestedName, rangeHeader, ifNoneMatch, forceDownload } = params;
  const cleanName = sanitizeFilename(requestedName);
  const isPdfDoc = fileId.startsWith("demo-pdf-") || fileId.startsWith("demo-doc-");

  if (isPdfDoc) {
    const basePdfName = cleanName.replace(/\.(docx|doc|txt)$/i, "");
    const pdfBytes = generateDemoPdfBytes(requestedName);
    const etag = `W/"demo-${fileId}-${pdfBytes.byteLength}"`;
    if (ifNoneMatch && (ifNoneMatch === etag || ifNoneMatch === "*")) {
      return buildNotModifiedResponse(etag);
    }
    return sliceBytesForRange(
      pdfBytes,
      rangeHeader,
      "application/pdf",
      basePdfName.endsWith(".pdf") ? basePdfName : `${basePdfName}.pdf`,
      forceDownload,
      etag
    );
  }

  const wavBytes = generateDemoWavBytes(fileId);
  const etag = `W/"demo-${fileId}-${wavBytes.byteLength}"`;
  if (ifNoneMatch && (ifNoneMatch === etag || ifNoneMatch === "*")) {
    return buildNotModifiedResponse(etag);
  }
  return sliceBytesForRange(
    wavBytes,
    rangeHeader,
    "audio/wav",
    cleanName.endsWith(".wav") ? cleanName : `${cleanName}.wav`,
    forceDownload,
    etag
  );
}

function resolveLiveContentType(
  meta: { name: string; mimeType: string },
  isPdf: boolean,
  isAudio: boolean
): string {
  if (isPdf) return "application/pdf";
  if (isAudio) {
    return /\.m4a$/i.test(meta.name) && (!meta.mimeType || meta.mimeType === "video/mp4")
      ? "audio/mp4"
      : meta.mimeType || "audio/mpeg";
  }
  return meta.mimeType || "application/octet-stream";
}

function classifyDriveFile(meta: { name: string; mimeType: string }): {
  isPdf: boolean;
  isAudio: boolean;
  isWordOrTextDoc: boolean;
} {
  const isPdf = meta.mimeType === "application/pdf" || meta.name.toLowerCase().endsWith(".pdf");
  const isAudio =
    meta.mimeType.startsWith("audio/") || /\.(mp3|m4a|wav|aac|ogg|flac)$/i.test(meta.name);
  const isWordOrTextDoc =
    meta.mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    meta.mimeType === "application/msword" ||
    meta.mimeType === "text/plain" ||
    meta.mimeType === "application/rtf" ||
    /\.(docx|doc|txt|rtf)$/i.test(meta.name);
  return { isPdf, isAudio, isWordOrTextDoc };
}

async function exportLiveGoogleDocPdf(params: {
  fileId: string;
  fallbackName: string;
  forceDownload: boolean;
  etag: string;
  locals: App.Locals;
}): Promise<Response> {
  const { fileId, fallbackName, forceDownload, etag, locals } = params;
  const pdfRes = await exportGoogleDocPdfResponse(fileId, locals);
  if (!pdfRes.ok) {
    return new Response("Failed to export Google Doc as PDF.", { status: pdfRes.status });
  }
  const baseName = sanitizeFilename(fallbackName).replace(/\.pdf$/i, "");
  return new Response(pdfRes.body, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${forceDownload ? "attachment" : "inline"}; filename="${baseName}.pdf"`,
      "Cache-Control": "private, max-age=600",
      ETag: etag,
    },
  });
}

async function handleLiveDriveStream(params: {
  fileId: string;
  url: URL;
  rangeHeader: string | null;
  ifNoneMatch?: string;
  forceDownload: boolean;
  locals: App.Locals;
}): Promise<Response> {
  const { fileId, url, rangeHeader, ifNoneMatch, forceDownload, locals } = params;
  const meta = await getDriveFileMetadata(fileId, locals);
  const etagVersion = meta.modifiedTime
    ? `${meta.modifiedTime}-${meta.size ?? "doc"}`
    : String(meta.size ?? "live");
  const etag = `W/"${fileId}-${etagVersion}"`;

  if (ifNoneMatch && (ifNoneMatch === etag || ifNoneMatch === "*")) {
    return buildNotModifiedResponse(etag);
  }

  if (meta.mimeType === "application/vnd.google-apps.document") {
    return exportLiveGoogleDocPdf({
      fileId,
      fallbackName: url.searchParams.get("name") || meta.name,
      forceDownload,
      etag,
      locals,
    });
  }

  const { isPdf, isAudio, isWordOrTextDoc } = classifyDriveFile(meta);
  if (!isPdf && !isAudio && !isWordOrTextDoc) {
    return new Response("Unsupported file type.", { status: 415 });
  }

  const driveRes = await fetchDriveMediaResponse(fileId, rangeHeader, locals);
  if (!driveRes.ok && driveRes.status !== 206) {
    return new Response("Failed to stream file from Google Drive.", { status: driveRes.status });
  }

  const cleanName = sanitizeFilename(url.searchParams.get("name") || meta.name);
  const headers = new Headers();
  headers.set("Content-Type", resolveLiveContentType(meta, isPdf, isAudio));
  headers.set(
    "Content-Disposition",
    `${forceDownload || isWordOrTextDoc ? "attachment" : "inline"}; filename="${cleanName}"`
  );
  headers.set("Accept-Ranges", "bytes");
  headers.set("Cache-Control", "private, max-age=3600");
  headers.set("ETag", etag);

  const contentLength = driveRes.headers.get("content-length");
  if (contentLength) headers.set("Content-Length", contentLength);

  const contentRange = driveRes.headers.get("content-range");
  if (contentRange) headers.set("Content-Range", contentRange);

  return new Response(driveRes.body, { status: driveRes.status, headers });
}

export const GET: APIRoute = async ({ params, request, url, locals }) => {
  if (!requireSinger(locals)) {
    return unauthorizedJson();
  }

  const fileId = params.fileId?.trim();
  if (!fileId || fileId.includes("/") || fileId.includes("..")) {
    return new Response(JSON.stringify({ error: "Invalid or missing fileId." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Strictly validate that fileId belongs to the authorized choir repertoire before any Drive access
  const authorized = await isAuthorizedRepertoireFile(fileId, locals);
  if (!authorized) {
    return new Response(
      JSON.stringify({ error: "Access denied: file is not part of the authorized repertoire." }),
      {
        status: 403,
        headers: { "Content-Type": "application/json" },
      }
    );
  }

  const requestedName = url.searchParams.get("name") || `${fileId}`;
  const format = url.searchParams.get("format");
  const forceDownload = url.searchParams.get("download") === "1";
  const rangeHeader = request.headers.get("range");
  const ifNoneMatch = request.headers.get("if-none-match")?.trim();

  if (format === "html") {
    return handleDocHtmlResponse(fileId, requestedName, locals);
  }

  if (fileId.startsWith("demo-")) {
    return handleDemoMediaResponse({
      fileId,
      requestedName,
      rangeHeader,
      ifNoneMatch,
      forceDownload,
    });
  }

  try {
    return await handleLiveDriveStream({
      fileId,
      url,
      rangeHeader,
      ifNoneMatch,
      forceDownload,
      locals,
    });
  } catch (err) {
    if (err instanceof NotFoundError) {
      return new Response("Score, track, or markings document not found.", { status: 404 });
    }
    console.error("[Music Stream Error]", err);
    return new Response("Error streaming repertoire file.", { status: 500 });
  }
};
