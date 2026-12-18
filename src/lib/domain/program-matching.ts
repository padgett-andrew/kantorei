import type { RepertoirePiece } from "../../types/portal";
import type { KeyMatch, PieceGroup } from "./program-types";

const EXT_RE = /\.(pdf|mp3|m4a|wav|aac|ogg|flac|docx?|txt|rtf)$/i;
export const NUM_PREFIX_RE = /^\s*(\d{1,3})\s*[.)\-—–_:]+\s*/;

const STOP = new Set([
  "the",
  "a",
  "an",
  "of",
  "de",
  "la",
  "el",
  "los",
  "las",
  "del",
  "in",
  "on",
  "at",
  "and",
  "y",
  "en",
  "from",
  "to",
  "for",
  "with",
  "o",
]);

const NOISE = new Set([
  "w",
  "markings",
  "marking",
  "marked",
  "suggested",
  "formatted",
  "percussion",
  "ssaa",
  "satb",
  "ttbb",
  "ssa",
  "ttb",
  "sa",
  "tb",
  "atr",
  "tr",
  "pdf",
  "score",
  "full",
  "edition",
  "language",
  "guide",
  "instrumental",
  "parts",
  "part",
  "pronunciation",
  "spanish",
  "english",
  "reference",
  "track",
  "audio",
  "rehearsal",
  "copy",
  "version",
  "arr",
  "arranged",
  "by",
]);

export function normalizeText(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’‘`´]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function toks(s: string): string[] {
  const n = normalizeText(s);
  return n ? n.split(" ") : [];
}

function withinOneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

function tokEq(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length < 4 || b.length < 4) return false;
  if (withinOneEdit(a, b)) return true;
  return Math.min(a.length, b.length) >= 6 && (a.startsWith(b) || b.startsWith(a));
}

function findPhrase(hay: string[], phrase: string[]): number {
  outer: for (let i = 0; i + phrase.length <= hay.length; i++) {
    for (let k = 0; k < phrase.length; k++) {
      const h = hay[i + k];
      const p = phrase[k];
      if (h === undefined || p === undefined || !tokEq(h, p)) continue outer;
    }
    return i;
  }
  return -1;
}

export function findKey(hay: string[], key: string[]): KeyMatch | null {
  if (key.length === 0 || hay.length === 0) return null;

  // Single word key (e.g. "Veni", "Refugee", "Gaudete", or composer surname like "Deignan", "Sandström")
  if (key.length === 1) {
    const word = key[0];
    if (word && word.length >= 4 && !STOP.has(word) && !NOISE.has(word)) {
      const i = findPhrase(hay, [word]);
      if (i >= 0) return { pos: i, score: 3 };
    }
    return null;
  }

  // Multi-word key (e.g. "Silent Night", "People Look East", "Love Came Down at Christmas"):
  // 1. Leading phrase of the title (longest first, >= 2 words)
  for (let n = Math.min(4, key.length); n >= 2; n--) {
    const phrase = key.slice(0, n);
    if (!phrase.some((t) => t.length >= 4 && !STOP.has(t))) continue;
    const i = findPhrase(hay, phrase);
    if (i >= 0) return { pos: i, score: n + 2 };
  }

  // 2. Any distinctive word pair inside the title
  for (let s = 0; s + 1 < key.length && s <= 4; s++) {
    const pair = key.slice(s, s + 2);
    if (pair.some((t) => t.length >= 4 && !STOP.has(t) && !NOISE.has(t))) {
      const i = findPhrase(hay, pair);
      if (i >= 0) return { pos: i, score: 2 };
    }
  }

  return null;
}

export function extractNameVariants(name: string): string[] {
  const s = name
    .replace(EXT_RE, "")
    .replace(/^\s*\d{1,3}\s*[.)\-—–_:]+\s*/, "")
    .replace(/_+/g, " ")
    .replace(/\([^)]*\)/g, " ")
    .trim();

  const variants = [s];

  // If "Composer: Title" or "Title: Subtitle"
  if (s.includes(":")) {
    const parts = s.split(":");
    for (const p of parts) {
      const trimmed = p.trim();
      if (trimmed.length >= 2) variants.push(trimmed);
    }
  }

  // If "Composer — Title" or "Title — Composer"
  if (/\s+[-–—]\s+/.test(s)) {
    const parts = s.split(/\s+[-–—]\s+/);
    for (const p of parts) {
      const trimmed = p.trim();
      if (trimmed.length >= 2) variants.push(trimmed);
    }
  }

  return Array.from(new Set(variants));
}

function cleanNameForKey(name: string): string {
  let s = name
    .replace(EXT_RE, "")
    .replace(/^\s*\d{1,3}\s*[.)\-_:—–]+\s*/, "")
    .replace(/[-_]+/g, " ")
    .replace(/\([^)]*\)/g, " ");
  const withoutComposer = s.replace(/\s+[-–—]\s+.*$/, "");
  if (withoutComposer.trim().length >= 3) s = withoutComposer;
  return s;
}

export function keyTokens(name: string): string[] {
  const t = toks(cleanNameForKey(name)).filter((x) => !NOISE.has(x));
  while (t.length > 1 && /^\d+$/.test(t[t.length - 1] ?? "")) t.pop();
  return t;
}

export function cleanDisplayName(name: string): string {
  return name
    .replace(EXT_RE, "")
    .replace(/^\s*\d{1,3}\s*[.)]\s*/, "")
    .replace(/w[_/]\s*markings?/gi, "")
    .replace(/\((?:marked|suggested)[^)]*\)/gi, "")
    .replace(/_+/g, " ")
    .replace(/\s+-\s+/g, " — ")
    .replace(/\s{2,}/g, " ")
    .replace(/[\s—-]+$/, "")
    .trim();
}

export function matchScore(entryTokens: string[], groupKeys: string[][]): number {
  let best = 0;
  for (const key of groupKeys) {
    if (key.length === 0) continue;
    const pIdx = findPhrase(entryTokens, key);
    if (pIdx >= 0) {
      const score = key.length * 10;
      if (score > best) best = score;
      continue;
    }
    for (let s = 0; s + 1 < key.length; s++) {
      const pair = key.slice(s, s + 2);
      if (findPhrase(entryTokens, pair) >= 0) {
        if (20 > best) best = 20;
      }
    }
    for (const word of key) {
      if (word.length >= 4 && !STOP.has(word) && !NOISE.has(word)) {
        if (findPhrase(entryTokens, [word]) >= 0) {
          const s = word.length >= 6 ? 10 : 5;
          if (s > best) best = s;
        }
      }
    }
  }
  return best;
}

export function addKey(group: PieceGroup, key: string[]) {
  if (key.length === 0) return;
  const joined = key.join(" ");
  if (!group.keys.some((k) => k.join(" ") === joined)) group.keys.push(key);
}

export function bestGroupInTokens(
  tokens: string[],
  groups: PieceGroup[],
  maxPos = Number.POSITIVE_INFINITY
): PieceGroup | null {
  let best: { group: PieceGroup; score: number; pos: number } | null = null;
  for (const g of groups) {
    for (const key of g.keys) {
      const m = findKey(tokens, key);
      if (!m || m.pos > maxPos) continue;
      if (!best || m.score > best.score || (m.score === best.score && m.pos < best.pos)) {
        best = { group: g, score: m.score, pos: m.pos };
      }
    }
  }
  return best?.group ?? null;
}

export function isRootCollection(piece: RepertoirePiece, concertId: string, concertTitle: string) {
  return (
    piece.folderId === concertId ||
    piece.title === concertTitle ||
    /—\s*Scores & Tracks$/.test(piece.title)
  );
}
