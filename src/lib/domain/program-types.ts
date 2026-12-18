import type { DriveMusicFile } from "../../types/portal";
import type { ReferenceRecordingLink } from "./youtube";

export interface LoadedConcertDoc {
  title: string;
  html: string;
  canExportPdf: boolean;
}

interface ConcertDoc {
  file: DriveMusicFile;
  title: string;
  html: string;
  canExportPdf: boolean;
  isOrderDoc: boolean;
}

export interface ProgramRecording extends ReferenceRecordingLink {
  host: string;
}

export interface ProgramPiece {
  id: string;
  title: string;
  /** Remainder of the concert-order line, e.g. "3.5’ - SSAA - TR - marimba" */
  subtitle: string;
  /** 1-based position in the concert order doc, or null when the piece isn't listed there */
  order: number | null;
  files: DriveMusicFile[];
  recordings: ProgramRecording[];
  notesHtml: string;
  /** Google Drive folder ID where this piece's files reside, if known */
  folderId?: string;
}

export interface ConcertProgram {
  id: string;
  title: string;
  docs: ConcertDoc[];
  orderDocTitle: string | null;
  pieces: ProgramPiece[];
  unassignedRecordings: ProgramRecording[];
}

export interface KeyMatch {
  pos: number;
  score: number;
}

export interface DocUnit {
  tag: string;
  html: string;
  text: string;
  tokStart: number;
}

export interface DocIndex {
  units: DocUnit[];
  hay: string[];
  unitOf: number[];
}

export interface IndexedConcertDoc {
  file: DriveMusicFile;
  loaded: LoadedConcertDoc;
  index: DocIndex;
}

export interface ProgramEntry {
  order: number;
  setNum: number | null;
  title: string;
  subtitle: string;
  rawText: string;
  unitIdx: number;
  tokStart: number;
}

export interface PieceGroup {
  id: string;
  folderTitle?: string;
  folderId?: string;
  prefixNum: number | null;
  files: DriveMusicFile[];
  keys: string[][];
  matchPos: number | null;
  recordings: ProgramRecording[];
  recordingKeys: Set<string>;
  notes: string[];
  noteKeys: Set<string>;
}
