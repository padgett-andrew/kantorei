import type { ConcertProgram, ProgramPiece } from "../../../lib/domain/program";
import { doesFileApplyToSinger, isSpecificVoicePartMatch } from "../../../lib/domain/utils";
import type { DriveMusicFile, Singer } from "../../../types/portal";
import type { FilteredProgram } from "./ProgramSection";
import { prettifyScoreName } from "./utils";

export function filterConcertPrograms(
  rawPrograms: ConcertProgram[],
  options: {
    selectedConcertId: string;
    filterMode: "all" | "my-part";
    normalizedQuery: string;
    voicePart: Singer["voicePart"];
    sectionGroup: Singer["sectionGroup"];
  }
): FilteredProgram[] {
  const { selectedConcertId, filterMode, normalizedQuery, voicePart, sectionGroup } = options;

  return rawPrograms
    .filter((prog) => selectedConcertId === "all" || prog.id === selectedConcertId)
    .map((prog) => {
      const matchingPieces: ProgramPiece[] = [];
      for (const piece of prog.pieces) {
        const pieceApplies = doesFileApplyToSinger(
          piece.title,
          voicePart,
          sectionGroup,
          `${prog.title} ${piece.subtitle} ${piece.notesHtml}`
        );

        if (filterMode === "my-part" && !pieceApplies) {
          continue;
        }

        const annotatedFiles: DriveMusicFile[] = piece.files.map((f) => ({
          ...f,
          matchesUserSection: isSpecificVoicePartMatch(f.name, voicePart, sectionGroup),
        }));

        const visibleFiles = annotatedFiles.filter((f) => {
          if (
            filterMode === "my-part" &&
            !doesFileApplyToSinger(
              f.name,
              voicePart,
              sectionGroup,
              `${prog.title} ${piece.title} ${piece.subtitle}`
            )
          ) {
            return false;
          }
          if (!normalizedQuery) return true;
          return (
            prog.title.toLowerCase().includes(normalizedQuery) ||
            piece.title.toLowerCase().includes(normalizedQuery) ||
            piece.subtitle.toLowerCase().includes(normalizedQuery) ||
            piece.notesHtml.toLowerCase().includes(normalizedQuery) ||
            f.name.toLowerCase().includes(normalizedQuery) ||
            prettifyScoreName(f.name).toLowerCase().includes(normalizedQuery)
          );
        });

        const matchesTextQuery =
          !normalizedQuery ||
          prog.title.toLowerCase().includes(normalizedQuery) ||
          piece.title.toLowerCase().includes(normalizedQuery) ||
          piece.subtitle.toLowerCase().includes(normalizedQuery) ||
          piece.notesHtml.toLowerCase().includes(normalizedQuery) ||
          piece.recordings.some((r) => r.label.toLowerCase().includes(normalizedQuery));

        if (filterMode === "my-part" && visibleFiles.length === 0) {
          continue;
        }

        if (normalizedQuery && visibleFiles.length === 0 && !matchesTextQuery) {
          continue;
        }

        const filesToUse =
          visibleFiles.length > 0 ? visibleFiles : normalizedQuery ? annotatedFiles : [];
        if (filesToUse.length > 0 || piece.recordings.length > 0) {
          matchingPieces.push({
            ...piece,
            files: filesToUse,
          });
        }
      }

      const totalVisibleFiles = matchingPieces.reduce((s, p) => s + p.files.length, 0);

      return {
        ...prog,
        pieces: matchingPieces,
        visibleFileCount: totalVisibleFiles,
      };
    })
    .filter((prog) => prog.pieces.length > 0 || prog.docs.length > 0);
}
