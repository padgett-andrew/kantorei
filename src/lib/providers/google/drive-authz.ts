import { extractGoogleId, hasGoogleServiceAccount } from "../../env";
import { getDriveFileMetadata } from "./drive-docs";
import { getRepertoire } from "./drive-repertoire";
import { getPortalConfig } from "./sheets-config";
import { parseRepertoireFolderTargets } from "./workspace-links";

/**
 * Verifies that a requested Drive fileId belongs to the choir's authorized repertoire
 * (either present in the cached repertoire index or whose parent chain resolves to a
 * configured repertoire folder / configured director notes document).
 */
export async function isAuthorizedRepertoireFile(
  fileId: string,
  locals?: App.Locals
): Promise<boolean> {
  const cleanId = fileId.trim();
  if (!cleanId || cleanId.includes("/") || cleanId.includes("..")) {
    return false;
  }

  // 1. Fast path: check cached repertoire index (covers live Drive files, resolved shortcuts, and dev demo files)
  try {
    const repertoire = await getRepertoire(locals);
    if (repertoire.some((piece) => piece.files.some((file) => file.id === cleanId))) {
      return true;
    }
  } catch {
    // Fall through to live parent-chain check if repertoire listing transiently fails
  }

  // Demo IDs are only valid when present in the active dev demo repertoire
  if (cleanId.startsWith("demo-")) {
    return false;
  }

  // 2. Fallback: verify live Drive parent chain resolves to a configured repertoire folder
  if (!hasGoogleServiceAccount(locals)) {
    return false;
  }

  try {
    const config = await getPortalConfig(locals);
    const extraDocId = extractGoogleId(
      config.Director_Notes_Doc_ID || config.Repertoire_Notes_Doc_ID || ""
    );
    if (
      extraDocId &&
      extraDocId !== "DEMO" &&
      !extraDocId.startsWith("PASTE_") &&
      cleanId === extraDocId
    ) {
      return true;
    }

    const targets = parseRepertoireFolderTargets(config);
    if (targets.length === 0) {
      return false;
    }

    const allowedRoots = new Set(targets.map((t) => t.folderId));
    if (allowedRoots.has(cleanId)) {
      return false;
    }

    const visited = new Set<string>([cleanId]);
    let frontier = [cleanId];
    const MAX_DEPTH = 6;

    for (let depth = 0; depth < MAX_DEPTH && frontier.length > 0; depth++) {
      const nextFrontier: string[] = [];
      for (const currentId of frontier) {
        const meta = await getDriveFileMetadata(currentId, locals);
        const parents = meta.parents ?? [];
        for (const parentId of parents) {
          if (allowedRoots.has(parentId)) {
            return true;
          }
          if (!visited.has(parentId)) {
            visited.add(parentId);
            nextFrontier.push(parentId);
          }
        }
      }
      frontier = nextFrontier;
    }
  } catch {
    return false;
  }

  return false;
}
