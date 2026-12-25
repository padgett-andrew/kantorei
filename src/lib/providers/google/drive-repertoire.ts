import type { DriveMusicFile, RepertoirePiece } from "../../../types/portal";
import { cachedFetchJson } from "../../cache";
import { extractGoogleId, hasGoogleServiceAccount, isSandboxSheetMode } from "../../env";
import { fetchWithRetry, getGoogleAccessToken } from "./client";
import { demoStore } from "./demo-store";
import { getDriveFileMetadata } from "./drive-docs";
import { getPortalConfig } from "./sheets-config";
import { type ConfiguredFolderTarget, parseRepertoireFolderTargets } from "./workspace-links";

const DRIVE_LIST_MAX_PAGES = 10;
const DRIVE_CONCURRENCY_LIMIT = 4;

interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  shortcutDetails?: {
    targetId?: string;
    targetMimeType?: string;
  };
}

/**
 * Bounded async worker pool capping concurrent outbound Google Drive requests
 * (<= 4 in-flight) to stay well within Cloudflare Workers' 6-connection ceiling
 * and avoid Drive 429 bursts on large repertoire archives.
 */
async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) return [];
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  const poolSize = Math.max(1, Math.min(limit, items.length));

  async function runWorker(): Promise<void> {
    while (nextIndex < items.length) {
      const current = nextIndex;
      nextIndex += 1;
      const item = items[current];
      if (item !== undefined) {
        results[current] = await worker(item, current);
      }
    }
  }

  await Promise.all(Array.from({ length: poolSize }, () => runWorker()));
  return results;
}

function resolveDriveItem(item: DriveFileItem): {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
} {
  if (
    item.mimeType === "application/vnd.google-apps.shortcut" &&
    item.shortcutDetails?.targetId &&
    item.shortcutDetails?.targetMimeType
  ) {
    return {
      id: item.shortcutDetails.targetId,
      name: item.name,
      mimeType: item.shortcutDetails.targetMimeType,
      size: item.size,
    };
  }
  return item;
}

function isSupportedDocItem(
  mimeType: string,
  name: string
): {
  isDoc: boolean;
  canExportPdf: boolean;
} {
  if (mimeType === "application/vnd.google-apps.document") {
    return { isDoc: true, canExportPdf: true };
  }
  const lower = name.toLowerCase();
  if (
    mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    mimeType === "application/msword" ||
    mimeType === "text/plain" ||
    mimeType === "application/rtf" ||
    /\.(docx|doc|txt|rtf)$/i.test(lower)
  ) {
    return { isDoc: true, canExportPdf: false };
  }
  return { isDoc: false, canExportPdf: false };
}

function toDriveMusicFile(rawItem: DriveFileItem, prefixLabel?: string): DriveMusicFile | null {
  const f = resolveDriveItem(rawItem);
  const isPdf = f.mimeType === "application/pdf" || f.name.toLowerCase().endsWith(".pdf");
  const isAudio = f.mimeType.startsWith("audio/") || /\.(mp3|m4a|wav|aac|ogg|flac)$/i.test(f.name);
  const docInfo = isSupportedDocItem(f.mimeType, f.name);
  if (!isPdf && !isAudio && !docInfo.isDoc) return null;

  return {
    id: f.id,
    name: prefixLabel ? `${prefixLabel} — ${f.name}` : f.name,
    mimeType: f.mimeType,
    sizeBytes: f.size ? Number(f.size) : undefined,
    isPdf,
    isAudio,
    isDoc: docInfo.isDoc || undefined,
    canExportPdf: docInfo.canExportPdf || undefined,
  };
}

function partitionFolderChildren(items: DriveFileItem[]): {
  files: DriveMusicFile[];
  folders: { id: string; name: string }[];
} {
  const files: DriveMusicFile[] = [];
  const folders: { id: string; name: string }[] = [];
  for (const raw of items) {
    const resolved = resolveDriveItem(raw);
    if (resolved.mimeType === "application/vnd.google-apps.folder") {
      folders.push({ id: resolved.id, name: resolved.name });
    } else {
      const musicFile = toDriveMusicFile(raw);
      if (musicFile) files.push(musicFile);
    }
  }
  return { files, folders };
}

export async function driveListQuery(query: string, locals?: App.Locals): Promise<DriveFileItem[]> {
  const token = await getGoogleAccessToken(locals);
  const items: DriveFileItem[] = [];
  let pageToken: string | undefined;

  for (let page = 0; page < DRIVE_LIST_MAX_PAGES; page += 1) {
    const params = new URLSearchParams({
      q: query,
      fields: "nextPageToken,files(id,name,mimeType,size,shortcutDetails(targetId,targetMimeType))",
      orderBy: "name",
      pageSize: "200",
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true",
    });
    if (pageToken) {
      params.set("pageToken", pageToken);
    }

    const res = await fetchWithRetry(
      `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Google Drive list failed (${res.status}): ${errText}`);
    }

    const data = (await res.json()) as { files?: DriveFileItem[]; nextPageToken?: string };
    if (Array.isArray(data.files)) {
      items.push(...data.files);
    }
    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }

  return items;
}

async function resolveFolderConcertName(
  target: ConfiguredFolderTarget,
  fallbackConcertTitle: string,
  locals?: App.Locals
): Promise<string> {
  if (target.explicitLabel) return target.explicitLabel;
  try {
    const meta = await getDriveFileMetadata(target.folderId, locals);
    const cleaned = meta.name
      .replace(/\s+(?:music\s+files|sheet\s+music|music\s+folder|repertoire\s+files)$/i, "")
      .trim();
    if (cleaned && !/^(music|scores|repertoire|folder|shared)$/i.test(cleaned)) {
      return cleaned;
    }
  } catch {
    // Ignore metadata read failure and fall back cleanly
  }
  return fallbackConcertTitle;
}

async function scanSubfolder(params: {
  folder: { id: string; name: string };
  concertTitle: string;
  rootFolderId: string;
  singleRootWithoutFiles: boolean;
  locals?: App.Locals;
}): Promise<RepertoirePiece[]> {
  const { folder, concertTitle, rootFolderId, singleRootWithoutFiles, locals } = params;
  const escapedFolder = folder.id.replace(/'/g, "\\'");
  const children = await driveListQuery(
    `'${escapedFolder}' in parents and trashed = false`,
    locals
  );
  const { files: directFiles, folders: nestedFolders } = partitionFolderChildren(children);

  if (nestedFolders.length > 0) {
    const nestedResults = await mapWithConcurrency(
      nestedFolders,
      DRIVE_CONCURRENCY_LIMIT,
      async (nf) => {
        const escapedNested = nf.id.replace(/'/g, "\\'");
        const nestedRaw = await driveListQuery(
          `'${escapedNested}' in parents and trashed = false`,
          locals
        );
        return {
          folder: nf,
          files: nestedRaw
            .map((item) => toDriveMusicFile(item))
            .filter((f): f is DriveMusicFile => f !== null),
        };
      }
    );

    if (directFiles.length === 0) {
      const groupTitle = singleRootWithoutFiles ? folder.name : concertTitle;
      const groupId = singleRootWithoutFiles ? folder.id : rootFolderId;
      return nestedResults
        .filter((nr) => nr.files.length > 0)
        .map((nr) => ({
          folderId: nr.folder.id,
          title: nr.folder.name,
          concertId: groupId,
          concertTitle: groupTitle,
          files: nr.files,
        }));
    }

    for (const nr of nestedResults) {
      for (const f of nr.files) {
        directFiles.push({
          ...f,
          name: `${nr.folder.name} — ${f.name}`,
        });
      }
    }
  }

  if (directFiles.length === 0) return [];
  const treatSubfolderAsConcert = singleRootWithoutFiles && directFiles.length > 3;

  return [
    {
      folderId: folder.id,
      title: folder.name,
      concertId: treatSubfolderAsConcert ? folder.id : rootFolderId,
      concertTitle: treatSubfolderAsConcert ? folder.name : concertTitle,
      files: directFiles,
    },
  ];
}

async function scanConcertRootFolder(
  target: ConfiguredFolderTarget,
  fallbackConcertTitle: string,
  totalRoots: number,
  locals?: App.Locals
): Promise<RepertoirePiece[]> {
  const concertTitle = await resolveFolderConcertName(target, fallbackConcertTitle, locals);
  const rootFolderId = target.folderId;
  const escapedRoot = rootFolderId.replace(/'/g, "\\'");
  const rootChildren = await driveListQuery(
    `'${escapedRoot}' in parents and trashed = false`,
    locals
  );

  const { files: rootMusicFiles, folders: subfolders } = partitionFolderChildren(rootChildren);
  const singleRootWithoutFiles = totalRoots === 1 && rootMusicFiles.length === 0;

  const subfolderPieces = await mapWithConcurrency(subfolders, DRIVE_CONCURRENCY_LIMIT, (folder) =>
    scanSubfolder({
      folder,
      concertTitle,
      rootFolderId,
      singleRootWithoutFiles,
      locals,
    })
  );

  const pieces: RepertoirePiece[] = [];
  if (rootMusicFiles.length > 0) {
    pieces.push({
      folderId: rootFolderId,
      title: subfolders.length > 0 ? `${concertTitle} — Scores & Tracks` : concertTitle,
      concertId: rootFolderId,
      concertTitle,
      files: rootMusicFiles,
    });
  }
  for (const group of subfolderPieces) {
    pieces.push(...group);
  }

  return pieces;
}

async function attachExtraDirectorNotesDoc(
  flat: RepertoirePiece[],
  rawDocId: string,
  locals?: App.Locals
): Promise<void> {
  const extraDocId = extractGoogleId(rawDocId);
  if (!extraDocId || extraDocId === "DEMO" || extraDocId.startsWith("PASTE_")) return;
  if (flat.some((p) => p.files.some((f) => f.id === extraDocId))) return;

  try {
    const meta = await getDriveFileMetadata(extraDocId, locals);
    const docInfo = isSupportedDocItem(meta.mimeType, meta.name);
    if (docInfo.isDoc && flat[0]) {
      flat[0].files.unshift({
        id: meta.id,
        name: meta.name,
        mimeType: meta.mimeType,
        sizeBytes: meta.size,
        isPdf: false,
        isAudio: false,
        isDoc: true,
        canExportPdf: docInfo.canExportPdf || undefined,
      });
    }
  } catch {
    // Ignore invalid or unshared optional doc ID
  }
}

export async function getRepertoire(locals?: App.Locals): Promise<RepertoirePiece[]> {
  const config = await getPortalConfig(locals);
  const targets = parseRepertoireFolderTargets(config);

  if (isSandboxSheetMode(locals) || !hasGoogleServiceAccount(locals) || targets.length === 0) {
    if (isSandboxSheetMode(locals)) {
      return demoStore.repertoire.map((piece) => ({
        ...piece,
        files: piece.files.map((f) => ({ ...f })),
      }));
    }
    return [];
  }

  const activeConcertTitle = config.Current_Program_Title?.trim() || "Concert Repertoire";

  return cachedFetchJson(
    "music",
    300,
    async () => {
      const groups = await mapWithConcurrency(targets, DRIVE_CONCURRENCY_LIMIT, (target, idx) =>
        scanConcertRootFolder(
          target,
          idx === 0 ? activeConcertTitle : `Concert Program ${idx + 1}`,
          targets.length,
          locals
        )
      );
      const flat = groups.flat();

      await attachExtraDirectorNotesDoc(
        flat,
        config.Director_Notes_Doc_ID || config.Repertoire_Notes_Doc_ID || "",
        locals
      );

      return flat;
    },
    locals
  );
}
