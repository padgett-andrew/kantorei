import { Mail, MessageSquarePlus, Search, Terminal, X } from "lucide-react";
import { useMemo, useState } from "react";
import type {
  BulletinCategory,
  BulletinMessage,
  RepertoirePiece,
  Singer,
} from "../../types/portal";
import BotSetupModal from "./bulletin/BotSetupModal";
import ComposeDispatchModal from "./bulletin/ComposeDispatchModal";
import DispatchCard from "./bulletin/DispatchCard";
import { formatDispatchBody } from "./bulletin/dispatchParser";

interface Props {
  initialMessages: BulletinMessage[];
  currentSinger: Singer;
  roster: Singer[];
  repertoire: RepertoirePiece[];
  canManage: boolean;
}

export default function BulletinBoard({
  initialMessages,
  currentSinger,
  roster,
  repertoire,
  canManage,
}: Props) {
  const [messages, setMessages] = useState<BulletinMessage[]>(initialMessages);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<"ALL" | "MY_MENTIONS" | BulletinCategory>(
    "ALL"
  );
  const [showComposeModal, setShowComposeModal] = useState(false);
  const [showBotSetupModal, setShowBotSetupModal] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  const [draftSubject, setDraftSubject] = useState("");
  const [draftCategory, setDraftCategory] = useState<BulletinCategory>("Rehearsal_Notes");
  const [draftBody, setDraftBody] = useState("");
  const [draftPinned, setDraftPinned] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [composeError, setComposeError] = useState<string | null>(null);

  const enrichedMessages = useMemo(() => {
    return messages.map((msg) => {
      const parsed = formatDispatchBody(msg.bodyText, currentSinger, repertoire);
      const senderRosterMatch = roster.find(
        (s) =>
          s.email.toLowerCase() === msg.fromEmail.toLowerCase() ||
          s.name.toLowerCase() === msg.fromName.toLowerCase()
      );
      return {
        msg,
        parsed,
        senderRole: msg.fromName.toLowerCase().includes("adam reinwald")
          ? "Artistic & Executive Director"
          : msg.fromName.toLowerCase().includes("tony rangel")
            ? "Assistant Conductor"
            : senderRosterMatch?.role === "Admin"
              ? "Managing Director / Board"
              : senderRosterMatch?.role === "Section_Leader"
                ? `${senderRosterMatch.sectionGroup} Section Leader`
                : senderRosterMatch
                  ? `${senderRosterMatch.sectionGroup} · ${senderRosterMatch.voicePart}`
                  : "Kantorei Mailing List",
      };
    });
  }, [messages, currentSinger, repertoire, roster]);

  const myMentionCount = useMemo(
    () => enrichedMessages.filter((item) => item.parsed.mentionsCurrentSinger).length,
    [enrichedMessages]
  );

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedMessages.filter(({ msg, parsed }) => {
      if (activeCategory === "MY_MENTIONS" && !parsed.mentionsCurrentSinger) {
        return false;
      }
      if (
        activeCategory !== "ALL" &&
        activeCategory !== "MY_MENTIONS" &&
        msg.category !== activeCategory
      ) {
        return false;
      }
      if (!q) return true;
      return (
        msg.subject.toLowerCase().includes(q) ||
        msg.fromName.toLowerCase().includes(q) ||
        msg.bodyText.toLowerCase().includes(q)
      );
    });
  }, [enrichedMessages, activeCategory, searchQuery]);

  async function handleTogglePin(msg: BulletinMessage) {
    if (!canManage || busyId) return;
    setBusyId(msg.id);
    try {
      const res = await fetch("/api/messages", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: msg.id, pinned: !msg.pinned }),
      });
      const data = await res.json();
      if (res.ok && data.messages) {
        setMessages(data.messages);
        setFeedbackBanner(
          !msg.pinned
            ? `Pinned "${msg.subject}" to the top of the Singer Portal.`
            : `Unpinned "${msg.subject}".`
        );
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleArchive(msg: BulletinMessage) {
    if (!canManage || busyId) return;
    setBusyId(msg.id);
    try {
      const res = await fetch("/api/messages", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: msg.id, status: "Archived" }),
      });
      const data = await res.json();
      if (res.ok && data.messages) {
        setMessages(data.messages);
        setFeedbackBanner(`Archived "${msg.subject}".`);
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateDispatch(e: { preventDefault: () => void }) {
    e.preventDefault();
    setComposeError(null);
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: draftSubject,
          bodyText: draftBody,
          category: draftCategory,
          pinned: draftPinned,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setComposeError(data.error || "Could not publish dispatch.");
        return;
      }
      if (data.messages) {
        setMessages(data.messages);
      }
      setDraftSubject("");
      setDraftBody("");
      setDraftPinned(false);
      setShowComposeModal(false);
      setFeedbackBanner("Dispatch published to the ensemble bulletin board.");
    } catch {
      setComposeError("Network error while publishing dispatch.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Mailing List Synchronization Status Bar */}
      <div className="flex flex-col justify-between gap-4 rounded-sm border border-stone-200/90 bg-[#f5efe8]/80 px-5 py-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3.5 sm:items-center">
          <span
            className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-emerald-600 sm:mt-0"
            aria-hidden="true"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-copper-600">
                Mailing List Archive
              </span>
              <span className="text-stone-300" aria-hidden="true">
                ·
              </span>
              <code className="rounded-xs bg-white/80 px-1.5 py-0.5 text-xs font-medium text-navy-950 ring-1 ring-stone-200/90">
                singers@kantorei.net
              </code>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-stone-600">
              Messages sent to{" "}
              <span className="font-medium text-stone-800">singers@kantorei.net</span> are
              automatically archived here with direct links to referenced scores in the Music
              Library.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <a
            href="mailto:singers@kantorei.net"
            className="inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1.5 rounded-sm border border-stone-300 bg-white px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-navy-950 transition hover:border-copper-400 hover:text-copper-600"
          >
            <Mail className="h-3.5 w-3.5 text-copper-600" />
            <span>Email List</span>
          </a>

          {canManage && (
            <>
              <button
                type="button"
                onClick={() => setShowBotSetupModal(true)}
                className="inline-flex min-h-[44px] sm:min-h-[36px] cursor-pointer items-center gap-1.5 rounded-sm border border-stone-300 bg-white px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-700 transition hover:border-navy-950 hover:text-navy-950"
              >
                <Terminal className="h-3.5 w-3.5 text-copper-600" />
                <span>Bot Setup</span>
              </button>
              <button
                type="button"
                onClick={() => setShowComposeModal(true)}
                className="inline-flex min-h-[44px] sm:min-h-[36px] cursor-pointer items-center gap-1.5 rounded-sm bg-navy-950 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.15em] text-ivory-50 transition hover:bg-navy-900"
              >
                <MessageSquarePlus className="h-3.5 w-3.5 text-copper-400" />
                <span>Post Dispatch</span>
              </button>
            </>
          )}
        </div>
      </div>

      <div aria-live="polite">
        {feedbackBanner && (
          <div
            role="status"
            className="flex items-center justify-between gap-2 border-l-2 border-copper-500 bg-[#f5efe8] px-4 py-2 text-xs text-stone-800"
          >
            <span>{feedbackBanner}</span>
            <button
              type="button"
              onClick={() => setFeedbackBanner(null)}
              className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] shrink-0 cursor-pointer items-center justify-center text-stone-500 hover:text-navy-950"
              aria-label="Dismiss notice"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col justify-between gap-4 border-b border-stone-200/90 pb-4 lg:flex-row lg:items-center">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="Filter dispatches"
        >
          {[
            { id: "ALL", label: `All Dispatches (${messages.length})` },
            {
              id: "MY_MENTIONS",
              label: `Mentions ${currentSinger.name.split(" ")[0]} (${myMentionCount})`,
              highlight: myMentionCount > 0,
            },
            { id: "Rehearsal_Notes", label: "Rehearsal Notes" },
            { id: "Logistics", label: "Venue & Logistics" },
            { id: "Announcement", label: "Announcements" },
          ].map((tab) => {
            const active = activeCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() =>
                  setActiveCategory(tab.id as "ALL" | "MY_MENTIONS" | BulletinCategory)
                }
                className={`min-h-[44px] sm:min-h-[34px] cursor-pointer rounded-sm px-3.5 py-2 sm:px-3 sm:py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] transition ${
                  active
                    ? "bg-navy-950 text-ivory-50"
                    : tab.highlight
                      ? "bg-[#f9efe8] text-copper-600 hover:bg-copper-200/50"
                      : "text-stone-600 hover:bg-[#f5efe8] hover:text-navy-950"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Search Input */}
        <div className="relative w-full lg:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-stone-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search pieces, names, or notes..."
            aria-label="Search ensemble dispatches"
            className="min-h-[44px] sm:min-h-[38px] w-full rounded-sm border border-stone-300/90 bg-white py-2 sm:py-1.5 pr-11 pl-9 text-base sm:text-sm text-navy-950 placeholder:text-stone-400 focus:border-copper-500 focus:outline-none focus:ring-2 focus:ring-copper-500/30"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute top-1/2 right-0 inline-flex min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] -translate-y-1/2 cursor-pointer items-center justify-center text-stone-400 hover:text-navy-950"
            >
              <X className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Dispatches Feed */}
      {filteredMessages.length === 0 ? (
        <div className="rounded-sm border border-stone-200/90 bg-white px-6 py-14 text-center">
          <p className="font-editorial text-2xl text-navy-950">No matching dispatches found</p>
          <p className="mt-1.5 text-xs text-stone-500">
            Try clearing your search filter or viewing all messages from singers@kantorei.net.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {filteredMessages.map(({ msg, parsed, senderRole }) => (
            <DispatchCard
              key={msg.id}
              msg={msg}
              parsed={parsed}
              senderRole={senderRole}
              currentSinger={currentSinger}
              canManage={canManage}
              busyId={busyId}
              onTogglePin={handleTogglePin}
              onArchive={handleArchive}
            />
          ))}
        </div>
      )}

      {showComposeModal && (
        <ComposeDispatchModal
          draftSubject={draftSubject}
          onDraftSubjectChange={setDraftSubject}
          draftCategory={draftCategory}
          onDraftCategoryChange={setDraftCategory}
          draftBody={draftBody}
          onDraftBodyChange={setDraftBody}
          draftPinned={draftPinned}
          onDraftPinnedChange={setDraftPinned}
          isSubmitting={isSubmitting}
          composeError={composeError}
          onSubmit={handleCreateDispatch}
          onClose={() => setShowComposeModal(false)}
        />
      )}

      {showBotSetupModal && <BotSetupModal onClose={() => setShowBotSetupModal(false)} />}
    </div>
  );
}
