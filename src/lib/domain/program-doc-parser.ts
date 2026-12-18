import { bestGroupInTokens, normalizeText, toks } from "./program-matching";
import type {
  DocIndex,
  DocUnit,
  IndexedConcertDoc,
  PieceGroup,
  ProgramEntry,
  ProgramRecording,
} from "./program-types";
import { decodeHtmlEntities, parseYouTubeUrl, stripTagsToText } from "./youtube";

const URL_RE = /https?:\/\/[^\s<>"]+/gi;
const ANCHOR_RE = /<a\b[^>]*?\bhref="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
const UNIT_RE = /<(li|p|h[1-6]|td|th|tr)\b[^>]*>([\s\S]*?)<\/\1>/gi;
const BLOCK_RE = /<(p|ul|ol|h[1-6]|table|blockquote)\b[^>]*>([\s\S]*?)<\/\1>|<hr\s*\/?>/gi;
const BOLD_START_RE = /^\s*(?:<span>\s*)*(?:<strong\b|<b\b|<span class="[^"]*font-semibold)/i;
const STOP_RE =
  /^\s*(congregation|carol\b|part\s+[ivx\d]+\b|[ivx]+\s*[:.]\s|the verse theme|verse\s+\d|narrator|total time|closing|final\b|fin\b|new\s*:|before verse|musical mood)/i;
const DURATION_RE =
  /(?:[\s.,]+[-–—]?\s*)\d+(?:[.:]\d+)?\s*(?:[’'′]|min\b|\s*[-–—(]|\s*[A-Z]{1,4}\b)/;
const OTHER_AUDIO_HOST_RE =
  /\b(spotify\.com|soundcloud\.com|music\.apple\.com|bandcamp\.com|vimeo\.com)\b/i;

const SET_HEADER_RE = /^\s*(\d{1,2})\s*[.)]?\s*$/;
const DIVIDER_RE = /^[—–\-\s_*]+$/;
const TOTAL_TIME_RE = /\b(total\s+time|total\s+duration)\b/i;
const PROSE_START_RE =
  /^(part\s+[ivx\d]+|[ivx\d]+\s*[:.]\s|narrator|the verse theme|verse\s+\d|reader|scene\s+\d)/i;

function looksLikeUrlText(t: string): boolean {
  return /^(https?:\/\/|www\.)/i.test(t) || /^[\w.-]+\.(com|org|net|edu)\b/i.test(t);
}

/** Plain text with URLs and URL-only link text removed (keeps descriptive link text). */
function plainWithoutUrls(html: string): string {
  const replaced = html.replace(ANCHOR_RE, (_m, _href, inner: string) => {
    const t = stripTagsToText(inner);
    return looksLikeUrlText(t) ? " " : ` ${inner} `;
  });
  return stripTagsToText(replaced).replace(URL_RE, " ").replace(/\s+/g, " ").trim();
}

/** Plain text excluding every link. */
function ownText(html: string): string {
  return stripTagsToText(html.replace(ANCHOR_RE, " "))
    .replace(URL_RE, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function indexDoc(html: string): DocIndex {
  const units: DocUnit[] = [];
  const hay: string[] = [];
  const unitOf: number[] = [];
  for (const m of html.matchAll(UNIT_RE)) {
    const rawTag = m[1];
    const rawBody = m[2];
    if (!rawTag || rawBody === undefined) continue;
    const text = plainWithoutUrls(rawBody);
    const unitIdx = units.length;
    units.push({ tag: rawTag.toLowerCase(), html: rawBody, text, tokStart: hay.length });
    for (const t of toks(text)) {
      hay.push(t);
      unitOf.push(unitIdx);
    }
  }
  return { units, hay, unitOf };
}

export function splitProgramLine(text: string): { title: string; rest: string } {
  const t = text.replace(/^\s*\d{1,3}\s*[.)]\s*/, "").replace(/^[*\s]+/, "");
  let cut = t.length;
  const d = DURATION_RE.exec(t);
  if (d && d.index >= 3) cut = Math.min(cut, d.index);
  const plus = t.search(/\s\+\s/);
  if (plus >= 3) cut = Math.min(cut, plus);
  const title = t
    .slice(0, cut)
    .replace(/\s+[-–—]\s*\(/g, " (")
    .replace(/[\s.,\-–—:]+$/, "")
    .trim();
  const rest = t
    .slice(cut)
    .replace(/^[\s.,\-–—:+]+/, "")
    .trim();
  return { title, rest };
}

export function extractProgramEntriesFromUnits(units: DocUnit[]): ProgramEntry[] | null {
  // 1. Check for table-based program rows
  const tableCells = units.filter((u) => u.tag === "td" || u.tag === "th");
  if (tableCells.length >= 2) {
    const tableEntries: ProgramEntry[] = [];
    for (const u of tableCells) {
      const numMatch = /^\s*(\d{1,3})\s*[.)]\s*(.+)/.exec(u.text);
      if (numMatch?.[1] && numMatch[2] && u.text.length <= 150) {
        const orderNum = Number(numMatch[1]);
        const parsed = splitProgramLine(numMatch[2]);
        if (parsed.title.length >= 3) {
          tableEntries.push({
            order: orderNum,
            setNum: null,
            title: parsed.title,
            subtitle: parsed.rest,
            rawText: u.text,
            unitIdx: units.indexOf(u),
            tokStart: u.tokStart,
          });
        }
      }
    }
    if (tableEntries.length >= 2) {
      return tableEntries;
    }
  }

  // 2. Check for running program block (e.g. starting with "FINAL", "Order", "Program", or set number "1.")
  let startIdx = -1;
  for (let i = 0; i < Math.min(10, units.length); i++) {
    const unit = units[i];
    if (!unit) continue;
    const t = unit.text;
    if (/\b(final|running order|concert order|program|set ?list)\b/i.test(t)) {
      startIdx = i + 1;
      break;
    }
    if (SET_HEADER_RE.test(t)) {
      startIdx = i;
      break;
    }
  }

  if (startIdx < 0) return null;

  const entries: ProgramEntry[] = [];
  let currentSet: number | null = null;

  for (let i = startIdx; i < units.length; i++) {
    const u = units[i];
    if (!u) continue;
    const t = u.text;

    if (TOTAL_TIME_RE.test(t) || PROSE_START_RE.test(t) || t.length > 250) {
      break;
    }

    if (DIVIDER_RE.test(t)) continue;

    const setMatch = SET_HEADER_RE.exec(t);
    if (setMatch) {
      currentSet = Number(setMatch[1]);
      continue;
    }

    if (t.length >= 3 && t.length <= 220) {
      const parsed = splitProgramLine(t);
      if (parsed.title.length >= 3) {
        entries.push({
          order: entries.length + 1,
          setNum: currentSet,
          title: parsed.title,
          subtitle: parsed.rest,
          rawText: t,
          unitIdx: i,
          tokStart: u.tokStart,
        });
      }
    }
  }

  return entries.length >= 2 ? entries : null;
}

function hostLabel(url: string): string {
  try {
    const h = new URL(url).hostname.replace(/^www\./, "");
    if (/youtu/.test(h)) return "YouTube";
    if (/spotify/.test(h)) return "Spotify";
    if (/soundcloud/.test(h)) return "SoundCloud";
    if (/apple/.test(h)) return "Apple Music";
    if (/bandcamp/.test(h)) return "Bandcamp";
    if (/vimeo/.test(h)) return "Vimeo";
    return h;
  } catch {
    return "Link";
  }
}

export function attachRecordingsToGroups(
  docs: IndexedConcertDoc[],
  groups: PieceGroup[]
): ProgramRecording[] {
  const unassignedRecordings: ProgramRecording[] = [];
  const unassignedKeys = new Set<string>();

  for (const d of docs) {
    let activePiece: PieceGroup | null = null;
    let linesSincePiece = 999;

    for (const unit of d.index.units) {
      linesSincePiece++;

      const own = ownText(unit.html);
      const hasOwnText = own.replace(/[^a-z0-9]/gi, "").length >= 3;
      const ownGroup =
        hasOwnText && own.length <= 220 ? bestGroupInTokens(toks(own), groups) : null;

      const anchors = new Map<string, string[]>();
      let firstAnchorIndex = -1;
      for (const m of unit.html.matchAll(ANCHOR_RE)) {
        if (!m[1]) continue;
        const href = decodeHtmlEntities(m[1]).trim();
        if (!/^https?:/i.test(href)) continue;
        if (firstAnchorIndex < 0) firstAnchorIndex = m.index ?? 0;
        const parts = anchors.get(href) ?? [];
        const t = stripTagsToText(m[2] ?? "");
        if (t && !looksLikeUrlText(t)) parts.push(t);
        anchors.set(href, parts);
      }
      // Bare pasted URLs that weren't hyperlinked
      for (const m of stripTagsToText(unit.html.replace(ANCHOR_RE, " ")).matchAll(URL_RE)) {
        if (!anchors.has(m[0])) anchors.set(m[0], []);
      }

      const beforeText =
        firstAnchorIndex > 0 ? plainWithoutUrls(unit.html.slice(0, firstAnchorIndex)) : "";
      const beforeGroup = beforeText ? bestGroupInTokens(toks(beforeText), groups) : null;

      // A line that looks like a piece title / musical work line (even if not in this concert)
      const isPossiblePieceHeader =
        hasOwnText && own.length <= 160 && (/\s+[-–—]\s+/.test(own) || DURATION_RE.test(own));

      // Update active piece tracking (only valid on same line or immediate next line)
      if (ownGroup) {
        activePiece = ownGroup;
        linesSincePiece = 0;
      } else if (beforeGroup) {
        activePiece = beforeGroup;
        linesSincePiece = 0;
      } else if (
        isPossiblePieceHeader ||
        STOP_RE.test(own) ||
        TOTAL_TIME_RE.test(own) ||
        /^[—–\-\s_*]{3,}$/.test(own) ||
        linesSincePiece > 1 ||
        /^(the verse theme|narrator|part\s+[ivx\d]+|[ivx\d]+\s*[:.]|musical mood|congregation|carol\b|brainstorm)/i.test(
          own
        )
      ) {
        activePiece = null;
      }

      for (const [href, parts] of anchors) {
        const yt = parseYouTubeUrl(href);
        const isAudioHost = OTHER_AUDIO_HOST_RE.test(href);
        if (!(yt.isYouTube && yt.embedUrl) && !isAudioHost) continue;

        const anchorText = parts.join(" ").replace(/\s+/g, " ").trim();
        const anchorGroup = anchorText ? bestGroupInTokens(toks(anchorText), groups) : null;

        // Skip article footnote citations like "[1]", "[2]", "1", "2" inside long prose (> 80 chars)
        const isCitationNumber = /^(?:\[\d+\]|\d+)$/.test(anchorText);
        if (isCitationNumber && own.length > 80) continue;

        // Target: explicit anchor/before/own match, OR immediate activePiece (same line or immediate next line)
        const isBareUrl = !anchorText || looksLikeUrlText(anchorText);
        const target =
          anchorGroup ??
          beforeGroup ??
          ownGroup ??
          (isBareUrl && linesSincePiece <= 1 ? activePiece : null);
        const dedupeKey = yt.embedUrl ?? href;

        if (!target) {
          if (!unassignedKeys.has(dedupeKey)) {
            unassignedKeys.add(dedupeKey);
            unassignedRecordings.push({
              url: href,
              label: anchorText ? anchorText.slice(0, 80) : "",
              embedUrl: yt.embedUrl,
              videoId: yt.videoId,
              isYouTube: yt.isYouTube,
              host: hostLabel(href),
            });
          }
          continue;
        }

        if (target.recordingKeys.has(dedupeKey)) continue;
        target.recordingKeys.add(dedupeKey);

        const isGeneric =
          !anchorText ||
          looksLikeUrlText(anchorText) ||
          /^(youtube|watch|listen|recording|reference|reference video|video|audio|link|here|click here|\d+)$/i.test(
            anchorText
          );
        const descriptive = anchorText && anchorGroup !== target && !isGeneric;
        const recIndex = target.recordings.length + 1;
        const finalLabel = descriptive
          ? anchorText.slice(0, 80)
          : target.recordings.length === 0
            ? "Reference Track"
            : `Reference ${recIndex}`;

        target.recordings.push({
          url: href,
          label: finalLabel,
          embedUrl: yt.embedUrl,
          videoId: yt.videoId,
          isYouTube: yt.isYouTube,
          host: hostLabel(href),
        });
      }
    }
  }

  return unassignedRecordings;
}

export function attachDirectorNotesToGroups(
  docs: IndexedConcertDoc[],
  orderDoc: IndexedConcertDoc | null,
  groups: PieceGroup[]
): void {
  const notesDocs = docs.filter((d) => !(d === orderDoc && docs.length > 1));
  for (const d of notesDocs) {
    let cur: { group: PieceGroup; mode: "bold" | "plain" } | null = null;
    const push = (g: PieceGroup, blockHtml: string) => {
      const k = normalizeText(stripTagsToText(blockHtml));
      if (!k || g.noteKeys.has(k)) return;
      g.noteKeys.add(k);
      g.notes.push(blockHtml);
    };

    for (const m of d.loaded.html.matchAll(BLOCK_RE)) {
      const blockHtml = m[0];
      const tag = (m[1] || "hr").toLowerCase();
      if (tag === "hr") {
        cur = null;
        continue;
      }
      const inner = m[2] ?? "";
      const text = plainWithoutUrls(inner);
      const own = ownText(inner);
      const isPH = tag === "p" || /^h[1-6]$/.test(tag);
      const isHeading = /^h[1-6]$/.test(tag) || (tag === "p" && BOLD_START_RE.test(inner));

      if (isPH && (STOP_RE.test(text) || (own.length > 0 && /^[—–\-\s_*]+$/.test(own)))) {
        cur = null;
        continue;
      }

      if (isPH && text.length <= 400) {
        const g = bestGroupInTokens(toks(text).slice(0, 16), groups, 2);
        if (g && (isHeading || (text.length <= 220 && DURATION_RE.test(text)))) {
          cur = { group: g, mode: isHeading ? "bold" : "plain" };
          if (!isHeading || own.length > 60) push(g, blockHtml);
          continue;
        }
        if (/^h[1-3]$/.test(tag)) {
          cur = null;
          continue;
        }
      }

      if (!cur) continue;
      const linkOnly = own.replace(/[^a-z0-9]/gi, "").length < 3;
      if (cur.mode === "plain" && !(tag === "ul" || tag === "ol" || linkOnly)) {
        cur = null;
        continue;
      }
      push(cur.group, blockHtml);
    }
  }
}
