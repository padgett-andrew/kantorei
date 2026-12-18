import { Archive, Mail, Music, Pin, UserCheck, Users } from "lucide-react";
import type { BulletinMessage, Singer } from "../../../types/portal";
import {
  formatCategoryLabel,
  formatReadableTimestamp,
  type ParsedDispatch,
} from "./dispatchParser";

interface Props {
  msg: BulletinMessage;
  parsed: ParsedDispatch;
  senderRole: string;
  currentSinger: Singer;
  canManage: boolean;
  busyId: string | null;
  onTogglePin: (msg: BulletinMessage) => void;
  onArchive: (msg: BulletinMessage) => void;
}

export default function DispatchCard({
  msg,
  parsed,
  senderRole,
  currentSinger,
  canManage,
  busyId,
  onTogglePin,
  onArchive,
}: Props) {
  const { dateStr, timeStr } = formatReadableTimestamp(msg.timestamp);
  const initials =
    msg.fromName
      .split(" ")
      .filter(Boolean)
      .map((p) => p[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "K";

  const replySubject = msg.subject.toLowerCase().startsWith("re:")
    ? msg.subject
    : `Re: ${msg.subject}`;

  return (
    <article
      id={msg.id}
      className={`rounded-sm border bg-white transition ${
        msg.pinned
          ? "border-t-2 border-stone-300/90 border-t-navy-950 shadow-xs"
          : "border-stone-200/90"
      }`}
    >
      {/* Dispatch Header Bar */}
      <header className="border-b border-stone-200/80 bg-[#FAF7F2]/65 px-5 py-5 sm:px-8 sm:py-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {msg.pinned && (
              <span className="inline-flex items-center gap-1 rounded-xs bg-navy-950 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-ivory-50">
                <Pin className="h-3 w-3 text-copper-400" />
                <span>Pinned</span>
              </span>
            )}
            <span className="rounded-xs bg-[#f5efe8] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.15em] text-copper-600">
              {formatCategoryLabel(msg.category)}
            </span>
            {parsed.mentionsCurrentSinger && (
              <span className="inline-flex items-center gap-1 rounded-xs bg-[#f9efe8] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-copper-600">
                <UserCheck className="h-3 w-3" />
                <span>Mentions {currentSinger.name.split(" ")[0]}</span>
              </span>
            )}
          </div>

          <time
            dateTime={msg.timestamp}
            className="text-xs font-medium tabular-nums text-stone-500"
          >
            {dateStr}
            {timeStr ? ` · ${timeStr}` : ""}
          </time>
        </div>

        <h2 className="mt-3 font-editorial text-2xl font-medium leading-snug tracking-tight text-navy-950 sm:text-3xl">
          {msg.subject}
        </h2>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 pt-1">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#f9efe8] text-xs font-semibold text-copper-600 ring-1 ring-copper-200">
              {initials}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-navy-950">{msg.fromName}</span>
                <span className="text-xs text-stone-500">· {senderRole}</span>
              </div>
              <p className="text-[11px] text-stone-500">
                via <span className="font-medium text-stone-700">singers@kantorei.net</span>
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Clean Editorial Message Body */}
      <div className="px-5 py-6 sm:px-8 sm:py-8">
        <div className="max-w-3xl space-y-1 text-sm leading-relaxed text-stone-800 sm:text-[15px]">
          {parsed.lines.map((line, idx) => {
            if (!line.trimmed) {
              return <div key={idx} className="h-3" aria-hidden="true" />;
            }

            if (line.isDivider) {
              return (
                <div
                  key={idx}
                  className="my-2 pl-4 sm:pl-8 text-xs font-semibold uppercase tracking-[0.2em] text-copper-600"
                >
                  {line.trimmed}
                </div>
              );
            }

            if (line.isNumberedHeading) {
              return (
                <div
                  key={idx}
                  className="pt-3 pb-1 flex flex-wrap items-baseline gap-2 font-medium text-navy-950"
                >
                  <span className="font-semibold text-copper-600">{line.numberLabel}</span>
                  <span className="font-semibold text-navy-950">{line.headingText}</span>
                  {line.matchedPieceTitle && (
                    <a
                      href="/portal/music"
                      className="inline-flex items-center gap-1 rounded-xs bg-[#f9efe8] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-copper-600 transition hover:bg-copper-200/50"
                    >
                      <Music className="h-2.5 w-2.5" />
                      <span>Score ↗</span>
                    </a>
                  )}
                </div>
              );
            }

            return (
              <div
                key={idx}
                className={`flex flex-wrap items-baseline gap-x-2.5 gap-y-1 ${
                  line.isIndented ? "pl-4 sm:pl-8" : ""
                } ${
                  line.mentionsCurrentSinger
                    ? "rounded-xs border-l-2 border-copper-500 bg-[#f9efe8]/60 py-0.5 pr-2 pl-3 font-medium text-navy-950"
                    : ""
                }`}
              >
                <span className="whitespace-pre-wrap">{line.trimmed}</span>
                {line.matchedPieceTitle && (
                  <a
                    href="/portal/music"
                    className="inline-flex items-center gap-1 rounded-xs bg-[#f5efe8] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-copper-600 transition hover:bg-[#f9efe8]"
                  >
                    <Music className="h-2.5 w-2.5" />
                    <span>Score ↗</span>
                  </a>
                )}
              </div>
            );
          })}
        </div>

        {/* Referenced Scores Footer Bar */}
        {parsed.matchedRepertoireTitles.length > 0 && (
          <div className="mt-7 border-t border-stone-200/80 pt-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-stone-500">
              Referenced Repertoire in Music Library
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {parsed.matchedRepertoireTitles.map((title) => (
                <a
                  key={title}
                  href="/portal/music"
                  className="inline-flex min-h-[44px] sm:min-h-[34px] items-center gap-1.5 rounded-sm bg-[#f5efe8] px-3.5 py-2 sm:px-3 sm:py-1.5 text-xs font-medium text-navy-950 transition hover:bg-[#f9efe8] hover:text-copper-600"
                >
                  <Music className="h-3.5 w-3.5 text-copper-600" />
                  <span>{title}</span>
                  <span aria-hidden="true" className="text-stone-400">
                    ↗
                  </span>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Dispatch Footer Actions */}
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200/80 bg-[#FAF7F2]/50 px-5 py-2 sm:px-8 sm:py-3">
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <a
            href={`mailto:${msg.fromEmail}?subject=${encodeURIComponent(replySubject)}`}
            className="inline-flex min-h-[44px] sm:min-h-[32px] items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-navy-950 transition hover:text-copper-600"
          >
            <Mail className="h-3.5 w-3.5 text-copper-600" />
            <span>Reply to {msg.fromName.split(" ")[0]}</span>
          </a>
          <span className="text-stone-300" aria-hidden="true">
            ·
          </span>
          <a
            href={`mailto:singers@kantorei.net?subject=${encodeURIComponent(replySubject)}`}
            className="inline-flex min-h-[44px] sm:min-h-[32px] items-center gap-1.5 text-xs font-medium uppercase tracking-[0.14em] text-stone-600 transition hover:text-navy-950"
          >
            <Users className="h-3.5 w-3.5 text-stone-400" />
            <span>Reply All to Choir</span>
          </a>
        </div>

        {canManage && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={busyId === msg.id}
              onClick={() => onTogglePin(msg)}
              className="inline-flex min-h-[44px] sm:min-h-[32px] cursor-pointer items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-600 transition hover:text-copper-600 disabled:opacity-50"
            >
              <Pin className="h-3.5 w-3.5" />
              <span>{msg.pinned ? "Unpin" : "Pin to Top"}</span>
            </button>
            <span className="text-stone-300" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              disabled={busyId === msg.id}
              onClick={() => onArchive(msg)}
              className="inline-flex min-h-[44px] sm:min-h-[32px] cursor-pointer items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-500 transition hover:text-rose-700 disabled:opacity-50"
            >
              <Archive className="h-3.5 w-3.5" />
              <span>Archive</span>
            </button>
          </div>
        )}
      </footer>
    </article>
  );
}
