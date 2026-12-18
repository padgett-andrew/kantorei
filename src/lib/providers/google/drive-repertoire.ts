import type { DriveMusicFile, RepertoirePiece } from "../../../types/portal";
import { cachedFetchJson } from "../../cache";
import { extractGoogleId, hasGoogleServiceAccount } from "../../env";
import { fetchWithRetry, getGoogleAccessToken } from "./client";
import { demoStore } from "./demo-store";
import { getDriveFileMetadata } from "./drive-docs";
import { getPortalConfig } from "./sheets-config";
import { getConcerts } from "./sheets-public";
import { type ConfiguredFolderTarget, parseRepertoireFolderTargets } from "./workspace-links";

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

async function driveListQuery(query: string, locals?: App.Locals): Promise<DriveFileItem[]> {
  const token = await getGoogleAccessToken(locals);
  const params = new URLSearchParams({
    q: query,
    fields: "files(id,name,mimeType,size,shortcutDetails(targetId,targetMimeType))",
    orderBy: "name",
    pageSize: "200",
    supportsAllDrives: "true",
    includeItemsFromAllDrives: "true",
  });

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

  const data = (await res.json()) as { files?: DriveFileItem[] };
  return data.files ?? [];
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

  const rootMusicFiles: DriveMusicFile[] = [];
  const subfolders: { id: string; name: string }[] = [];

  for (const raw of rootChildren) {
    const resolved = resolveDriveItem(raw);
    if (resolved.mimeType === "application/vnd.google-apps.folder") {
      subfolders.push({ id: resolved.id, name: resolved.name });
    } else {
      const musicFile = toDriveMusicFile(raw);
      if (musicFile) rootMusicFiles.push(musicFile);
    }
  }

  const subfolderPieces = await Promise.all(
    subfolders.map(async (folder): Promise<RepertoirePiece[]> => {
      const escapedFolder = folder.id.replace(/'/g, "\\'");
      const children = await driveListQuery(
        `'${escapedFolder}' in parents and trashed = false`,
        locals
      );

      const directFiles: DriveMusicFile[] = [];
      const nestedFolders: { id: string; name: string }[] = [];

      for (const child of children) {
        const resolvedChild = resolveDriveItem(child);
        if (resolvedChild.mimeType === "application/vnd.google-apps.folder") {
          nestedFolders.push({ id: resolvedChild.id, name: resolvedChild.name });
        } else {
          const mf = toDriveMusicFile(child);
          if (mf) directFiles.push(mf);
        }
      }

      if (nestedFolders.length > 0) {
        const nestedResults = await Promise.all(
          nestedFolders.map(async (nf) => {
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
          })
        );

        if (directFiles.length === 0) {
          const groupTitle =
            totalRoots === 1 && rootMusicFiles.length === 0 ? folder.name : concertTitle;
          const groupId =
            totalRoots === 1 && rootMusicFiles.length === 0 ? folder.id : rootFolderId;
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

      const treatSubfolderAsConcert =
        totalRoots === 1 && rootMusicFiles.length === 0 && directFiles.length > 3;

      return directFiles.length > 0
        ? [
            {
              folderId: folder.id,
              title: folder.name,
              concertId: treatSubfolderAsConcert ? folder.id : rootFolderId,
              concertTitle: treatSubfolderAsConcert ? folder.name : concertTitle,
              files: directFiles,
            },
          ]
        : [];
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

export async function getRepertoire(locals?: App.Locals): Promise<RepertoirePiece[]> {
  const [config, concerts] = await Promise.all([getPortalConfig(locals), getConcerts(locals)]);
  const targets = parseRepertoireFolderTargets(config);

  if (!hasGoogleServiceAccount(locals) || targets.length === 0) {
    if (import.meta.env.DEV) {
      return demoStore.repertoire.map((piece) => ({
        ...piece,
        files: piece.files.map((f) => ({ ...f })),
      }));
    }
    return [];
  }

  const activeConcertTitle =
    concerts.find((c) => c.status === "On_Sale" || c.status === "Upcoming")?.title ||
    "Concert Repertoire";

  return cachedFetchJson("music", 300, async () => {
    const groups = await Promise.all(
      targets.map((target, idx) =>
        scanConcertRootFolder(
          target,
          idx === 0 ? activeConcertTitle : `Concert Program ${idx + 1}`,
          targets.length,
          locals
        )
      )
    );
    const flat = groups.flat();

    const extraDocId = extractGoogleId(
      config.Director_Notes_Doc_ID || config.Repertoire_Notes_Doc_ID || ""
    );
    if (extraDocId && extraDocId !== "DEMO" && !extraDocId.startsWith("PASTE_")) {
      const alreadyPresent = flat.some((p) => p.files.some((f) => f.id === extraDocId));
      if (!alreadyPresent) {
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
    }

    return flat;
  });
}
