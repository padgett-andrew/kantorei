/**
 * Concert Program Builder
 *
 * Turns a concert's flat Drive folder (scores, part tracks, director docs) into an ordered list of
 * pieces that follows the concert order laid out in the director's Google Doc / Word file, with each
 * piece's YouTube reference recordings and director's notes attached directly to that piece.
 *
 * Pure functions only (no network) so it runs identically on Cloudflare Workers and in tests.
 */
import type { DriveMusicFile, RepertoirePiece } from "../../types/portal";
import {
  attachDirectorNotesToGroups,
  attachRecordingsToGroups,
  extractProgramEntriesFromUnits,
  indexDoc,
  splitProgramLine,
} from "./program-doc-parser";
import {
  addKey,
  cleanDisplayName,
  extractNameVariants,
  findKey,
  isRootCollection,
  keyTokens,
  matchScore,
  NUM_PREFIX_RE,
  toks,
} from "./program-matching";
import type {
  ConcertProgram,
  IndexedConcertDoc,
  KeyMatch,
  LoadedConcertDoc,
  PieceGroup,
  ProgramPiece,
  ProgramRecording,
} from "./program-types";
import { stripTagsToText } from "./youtube";

export type { ConcertProgram, LoadedConcertDoc, ProgramPiece, ProgramRecording };

function createPieceGroup(
  id: string,
  folderTitle?: string,
  prefixNum: number | null = null,
  folderId?: string
): PieceGroup {
  return {
    id,
    folderTitle,
    folderId,
    prefixNum,
    files: [],
    keys: [],
    matchPos: null,
    recordings: [],
    recordingKeys: new Set(),
    notes: [],
    noteKeys: new Set(),
  };
}

function addVariantsForLabel(group: PieceGroup, label: string): void {
  for (const variant of extractNameVariants(label)) {
    addKey(group, keyTokens(variant));
  }
}

function collectDocsAndGroups(
  concertId: string,
  concertTitle: string,
  pieces: RepertoirePiece[]
): { docFiles: DriveMusicFile[]; groups: PieceGroup[] } {
  const docFiles: DriveMusicFile[] = [];
  const groupsById = new Map<string, PieceGroup>();

  for (const piece of pieces) {
    for (const file of piece.files) {
      if (file.isDoc && !docFiles.some((d) => d.id === file.id)) docFiles.push(file);
    }
    const media = piece.files.filter((file) => !file.isDoc);
    if (media.length === 0) continue;

    if (!isRootCollection(piece, concertId, concertTitle)) {
      const group =
        groupsById.get(piece.folderId) ??
        createPieceGroup(piece.folderId, piece.title, null, piece.folderId);
      addVariantsForLabel(group, piece.title);
      for (const file of media) {
        group.files.push(file);
        addVariantsForLabel(group, file.name);
      }
      groupsById.set(group.id, group);
      continue;
    }

    for (const file of media) {
      const prefix = NUM_PREFIX_RE.exec(file.name);
      const key = keyTokens(file.name);
      const gid = prefix
        ? `n:${concertId}:${Number(prefix[1])}`
        : `k:${concertId}:${key.slice(0, 3).join(" ") || file.id}`;
      const group =
        groupsById.get(gid) ?? createPieceGroup(gid, undefined, prefix ? Number(prefix[1]) : null);
      group.files.push(file);
      addVariantsForLabel(group, file.name);
      groupsById.set(gid, group);
    }
  }

  return { docFiles, groups: Array.from(groupsById.values()) };
}

function selectOrderDoc(docs: IndexedConcertDoc[], groups: PieceGroup[]): IndexedConcertDoc | null {
  let bestDoc: IndexedConcertDoc | null = null;
  let bestScore = 0;

  for (const doc of docs) {
    const matched = groups.filter((g) => g.keys.some((k) => findKey(doc.index.hay, k))).length;
    const head = `${doc.loaded.title} ${stripTagsToText(doc.loaded.html).slice(0, 400)}`;
    const orderish = /\b(order|program|set ?list|running order|final|transitions)\b/i.test(head);
    const score = matched + (orderish ? 1000 : 0);
    if ((matched >= 1 || orderish) && score > bestScore) {
      bestDoc = doc;
      bestScore = score;
    }
  }

  return bestDoc;
}

function orderGroupsByProgramEntries(
  concertId: string,
  groups: PieceGroup[],
  programEntries: NonNullable<ReturnType<typeof extractProgramEntriesFromUnits>>,
  titleOverrides: Map<string, { title: string; rest: string }>
): PieceGroup[] {
  const claimedGroupIds = new Set<string>();
  const orderedGroups: PieceGroup[] = [];

  for (const entry of programEntries) {
    const entryTokens = toks(`${entry.title} ${entry.subtitle}`);
    let bestGroup: PieceGroup | null = null;
    let bestScore = 0;

    for (const group of groups) {
      if (claimedGroupIds.has(group.id)) continue;
      const score = matchScore(entryTokens, group.keys);
      if (score > bestScore) {
        bestScore = score;
        bestGroup = group;
      }
    }

    if (bestGroup && bestScore >= 5) {
      claimedGroupIds.add(bestGroup.id);
      bestGroup.matchPos = entry.order;
      bestGroup.prefixNum = entry.order;
      titleOverrides.set(bestGroup.id, { title: entry.title, rest: entry.subtitle });

      for (const other of groups) {
        if (claimedGroupIds.has(other.id)) continue;
        if (matchScore(entryTokens, other.keys) >= 20) {
          claimedGroupIds.add(other.id);
          bestGroup.files.push(...other.files);
          for (const key of other.keys) addKey(bestGroup, key);
        }
      }
      orderedGroups.push(bestGroup);
    } else {
      const synthGroup = createPieceGroup(
        `doc-entry:${concertId}:${entry.order}`,
        entry.title,
        entry.order
      );
      synthGroup.matchPos = entry.order;
      titleOverrides.set(synthGroup.id, { title: entry.title, rest: entry.subtitle });
      addVariantsForLabel(synthGroup, entry.title);
      orderedGroups.push(synthGroup);
    }
  }

  const unassigned = groups.filter((g) => !claimedGroupIds.has(g.id));
  return [...orderedGroups, ...unassigned];
}

function orderGroupsByInlineMatches(
  groups: PieceGroup[],
  orderDoc: IndexedConcertDoc,
  titleOverrides: Map<string, { title: string; rest: string }>
): PieceGroup[] {
  const { hay, unitOf, units } = orderDoc.index;

  for (const group of groups) {
    let best: KeyMatch | null = null;
    for (const key of group.keys) {
      const match = findKey(hay, key);
      if (
        match &&
        (!best || match.score > best.score || (match.score === best.score && match.pos < best.pos))
      ) {
        best = match;
      }
    }
    if (!best) continue;
    group.matchPos = best.pos;

    const unitIdx = unitOf[best.pos];
    const unit = unitIdx !== undefined ? units[unitIdx] : undefined;
    if (!unit) continue;

    const numMatch = /^\s*(\d{1,3})\s*[.)]/.exec(unit.text);
    if (numMatch) group.prefixNum = Number(numMatch[1]);

    if (best.pos - unit.tokStart <= 6 && unit.text.length <= 220) {
      const line = splitProgramLine(unit.text);
      if (line.title.length >= 3 && line.title.length <= 70) {
        titleOverrides.set(group.id, line);
      }
    }
  }

  const byPos = new Map<number, PieceGroup>();
  const merged: PieceGroup[] = [];
  for (const group of groups) {
    if (group.matchPos === null) {
      merged.push(group);
      continue;
    }
    const existing = byPos.get(group.matchPos);
    if (existing) {
      existing.files.push(...group.files);
      for (const key of group.keys) addKey(existing, key);
    } else {
      byPos.set(group.matchPos, group);
      merged.push(group);
    }
  }

  return merged;
}

function resolveGroupTitle(
  group: PieceGroup,
  titleOverrides: Map<string, { title: string; rest: string }>
): string {
  const override = titleOverrides.get(group.id);
  if (override) return override.title;
  if (group.folderTitle) {
    return group.folderTitle.replace(/^\s*\d{1,3}\s*[.)\-—–:]+\s*/, "").trim();
  }
  const pdfs = group.files.filter(
    (f) => f.isPdf && !/guide|instrumental|percussion|parts\b/i.test(f.name)
  );
  const candidates = (pdfs.length ? pdfs : group.files).map((f) => cleanDisplayName(f.name));
  return candidates.sort((a, b) => a.length - b.length)[0] || "Untitled";
}

function sortMusicFiles(files: DriveMusicFile[]): DriveMusicFile[] {
  return [...files].sort((a, b) => {
    if (a.isPdf !== b.isPdf) return a.isPdf ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { numeric: true });
  });
}

export function buildConcertPrograms(
  repertoire: RepertoirePiece[],
  loadedDocs: Map<string, LoadedConcertDoc>
): ConcertProgram[] {
  const concertMap = new Map<string, { id: string; title: string; pieces: RepertoirePiece[] }>();
  for (const piece of repertoire) {
    const id = piece.concertId || piece.folderId;
    const title = piece.concertTitle || piece.title;
    const entry = concertMap.get(id) ?? { id, title, pieces: [] };
    entry.pieces.push(piece);
    concertMap.set(id, entry);
  }

  return Array.from(concertMap.values()).map((concert) =>
    buildSingleProgram(concert.id, concert.title, concert.pieces, loadedDocs)
  );
}

function buildSingleProgram(
  concertId: string,
  concertTitle: string,
  pieces: RepertoirePiece[],
  loadedDocs: Map<string, LoadedConcertDoc>
): ConcertProgram {
  const { docFiles, groups: initialGroups } = collectDocsAndGroups(concertId, concertTitle, pieces);
  let groups = initialGroups;

  const docs: IndexedConcertDoc[] = docFiles
    .map((file) => ({ file, loaded: loadedDocs.get(file.id) }))
    .filter((d): d is { file: DriveMusicFile; loaded: LoadedConcertDoc } => Boolean(d.loaded))
    .map((d) => ({ ...d, index: indexDoc(d.loaded.html) }));

  const orderDoc = selectOrderDoc(docs, groups);
  const titleOverrides = new Map<string, { title: string; rest: string }>();

  if (orderDoc) {
    const programEntries = extractProgramEntriesFromUnits(orderDoc.index.units);
    groups =
      programEntries && programEntries.length >= 2
        ? orderGroupsByProgramEntries(concertId, groups, programEntries, titleOverrides)
        : orderGroupsByInlineMatches(groups, orderDoc, titleOverrides);
  }

  const unassignedRecordings = attachRecordingsToGroups(docs, groups);
  attachDirectorNotesToGroups(docs, orderDoc, groups);

  const ordered = groups
    .filter((g) => g.matchPos !== null)
    .sort((a, b) => (a.matchPos as number) - (b.matchPos as number));
  const unordered = groups
    .filter((g) => g.matchPos === null)
    .sort((a, b) => {
      if (a.prefixNum !== null && b.prefixNum !== null) return a.prefixNum - b.prefixNum;
      if (a.prefixNum !== null) return -1;
      if (b.prefixNum !== null) return 1;
      return resolveGroupTitle(a, titleOverrides).localeCompare(
        resolveGroupTitle(b, titleOverrides)
      );
    });

  const toPiece = (g: PieceGroup, defaultOrder: number | null): ProgramPiece => ({
    id: g.id,
    title: resolveGroupTitle(g, titleOverrides),
    subtitle: titleOverrides.get(g.id)?.rest ?? "",
    order: g.prefixNum ?? defaultOrder,
    files: sortMusicFiles(g.files),
    recordings: g.recordings,
    notesHtml: g.notes.join("\n"),
    folderId: g.folderId,
  });

  return {
    id: concertId,
    title: concertTitle,
    orderDocTitle: orderDoc ? orderDoc.loaded.title : null,
    docs: docs.map((d) => ({
      file: d.file,
      title: d.loaded.title,
      html: d.loaded.html,
      canExportPdf: d.loaded.canExportPdf,
      isOrderDoc: d === orderDoc,
    })),
    pieces: [
      ...ordered.map((g, i) => toPiece(g, g.prefixNum ?? i + 1)),
      ...unordered.map((g) => toPiece(g, null)),
    ],
    unassignedRecordings,
  };
}
