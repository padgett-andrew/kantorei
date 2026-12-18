import {
  BookOpen,
  Calendar,
  CheckSquare,
  Layers,
  Mail,
  MoreHorizontal,
  Music,
  Users,
  UserX,
  X,
} from "lucide-react";
import type { Singer } from "../../types/portal";
import MobileNavSecondarySections from "./mobile-nav/MobileNavSecondarySections";
import { useBottomSheetSwipe } from "./mobile-nav/useBottomSheetSwipe";

interface Props {
  currentPath: string;
  singer?: Singer;
  isAdmin?: boolean;
  singerName?: string;
  voicePart?: string;
  repertoireDriveUrl?: string;
  sheetUrl?: string;
  masterSheetUrl?: string;
  isSheetAdmin?: boolean;
  calendarUrl?: string;
}

export default function MobileBottomNav({
  currentPath,
  singer,
  isAdmin = false,
  singerName = "",
  voicePart: _voicePart = "",
  repertoireDriveUrl,
  sheetUrl,
  masterSheetUrl,
  isSheetAdmin = isAdmin,
  calendarUrl,
}: Props) {
  const resolvedSheetUrl = sheetUrl || masterSheetUrl;
  const {
    showMoreMenu,
    setShowMoreMenu,
    isDragging,
    sheetRef,
    backdropRef,
    openMenu,
    closeWithAnimation,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
  } = useBottomSheetSwipe();

  // Harmonized active tab detection
  const isScheduleActive = currentPath === "/portal" || currentPath === "/portal/";
  const isMessagesActive = currentPath.startsWith("/portal/messages");
  const isMusicActive = currentPath.startsWith("/portal/music");
  const isAbsencesActive = currentPath.startsWith("/portal/absences");
  const isSnacksActive = currentPath.startsWith("/portal/snacks");
  const isSeatingActive = currentPath.startsWith("/portal/seating");
  const isMoreActive =
    showMoreMenu ||
    isMessagesActive ||
    currentPath.startsWith("/portal/directory") ||
    currentPath.startsWith("/portal/handbook") ||
    isSeatingActive;

  // Singer identity normalization
  const singerDisplayName = singer?.name || singerName || "Singer";
  const singerRole = singer?.role || (isAdmin ? "Admin" : "Singer");
  const singerStatus = singer?.status || "Active";
  const avatarUrl = singer?.picture || singer?.photoUrl;
  const isLeaderOrAdmin = isSheetAdmin || singerRole !== "Singer";

  const initials =
    singerDisplayName
      .split(" ")
      .filter(Boolean)
      .map((part) => part[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "K";

  const rowLinkClass = (active = false) =>
    `flex min-h-[44px] items-center justify-between px-3 py-2.5 text-sm transition ${
      active
        ? "bg-[#f5efe8] text-navy-950 font-medium border-l-2 border-copper-500"
        : "text-stone-700 hover:bg-[#f5efe8] hover:text-navy-950"
    }`;

  return (
    <>
      {/* Unified Slide-Up Mobile & Tablet Sheet in Warm Cotton-Ivory */}
      {showMoreMenu && (
        <div className="fixed inset-0 z-50 xl:hidden">
          {/* Backdrop */}
          <div
            ref={backdropRef}
            onClick={closeWithAnimation}
            className="fixed inset-0 bg-navy-950/55 backdrop-blur-xs"
            aria-hidden="true"
          />

          {/* Sheet Container */}
          <div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-label="Singer Navigation & Account Menu"
            className="fixed inset-x-0 bottom-0 z-50 max-h-[88vh] overflow-y-auto overscroll-y-contain rounded-t-xl border-t border-stone-200 bg-[#FAF7F2] p-5 text-stone-800 shadow-2xl pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] sm:inset-x-4 sm:bottom-6 sm:mx-auto sm:max-w-xl sm:rounded-2xl sm:border sm:border-stone-200/90 sm:pb-6"
          >
            {/* Grab Handle (Draggable Target) */}
            <div
              onPointerDown={(e) => handlePointerDown(e, "handle")}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerCancel}
              className="group -mt-2 -mx-5 mb-2 flex cursor-grab touch-none items-center justify-center py-3 select-none active:cursor-grabbing"
              aria-label="Swipe down to close menu"
              title="Swipe down to close"
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  closeWithAnimation();
                }
              }}
            >
              <div
                className={`h-1.5 w-12 rounded-full transition-colors ${
                  isDragging ? "bg-copper-500" : "bg-stone-300 group-hover:bg-stone-400"
                }`}
                aria-hidden="true"
              />
            </div>

            {/* Identity Header (Also Draggable) */}
            <div
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest("button, a, input, select, textarea")) return;
                handlePointerDown(e, "header");
              }}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerCancel}
              className="flex items-start justify-between border-b border-stone-200/90 pb-4 select-none touch-none cursor-grab active:cursor-grabbing"
            >
              <div className="flex items-center gap-3 min-w-0">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={singerDisplayName}
                    referrerPolicy="no-referrer"
                    className="block h-11 w-11 shrink-0 rounded-full object-cover object-center ring-1 ring-stone-200"
                  />
                ) : (
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#f9efe8] text-sm font-semibold text-copper-600 ring-1 ring-copper-200">
                    {initials}
                  </span>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-editorial text-xl font-semibold leading-tight text-navy-950">
                      {singerDisplayName}
                    </p>
                    {isAdmin && (
                      <span className="shrink-0 rounded-xs border border-copper-300/80 bg-[#f9efe8] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-copper-600">
                        Admin
                      </span>
                    )}
                  </div>
                  {singer?.email && (
                    <p className="mt-0.5 max-w-[220px] truncate text-xs text-stone-500">
                      {singer.email}
                    </p>
                  )}
                  {singerStatus === "On_Leave" && (
                    <div className="mt-1.5">
                      <span className="border border-copper-300/80 bg-[#f9efe8] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-copper-600">
                        Season Leave
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={closeWithAnimation}
                aria-label="Close menu"
                className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-sm text-stone-400 transition hover:bg-[#f5efe8] hover:text-navy-950"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Section 1: Singer Portal Workspaces */}
            <div className="mt-4">
              <div className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-copper-600">
                Ensemble Workspaces
              </div>

              <div className="divide-y divide-stone-200/70 border-y border-stone-200/80">
                <a
                  href="/portal"
                  onClick={() => setShowMoreMenu(false)}
                  className={rowLinkClass(isScheduleActive)}
                >
                  <div className="flex items-center gap-3">
                    <Calendar className="h-4 w-4 shrink-0 text-copper-600" />
                    <div>
                      <p className="font-medium text-navy-950">Schedule &amp; Rehearsals</p>
                      <p className="text-xs text-stone-500">Calls, times &amp; calendar feed</p>
                    </div>
                  </div>
                </a>

                <a
                  href="/portal/messages"
                  onClick={() => setShowMoreMenu(false)}
                  className={rowLinkClass(isMessagesActive)}
                >
                  <div className="flex items-center gap-3">
                    <Mail className="h-4 w-4 shrink-0 text-copper-600" />
                    <div>
                      <p className="font-medium text-navy-950">Ensemble Bulletin Board</p>
                      <p className="text-xs text-stone-500">
                        Dispatches &amp; singers@kantorei.net
                      </p>
                    </div>
                  </div>
                </a>

                <a
                  href="/portal/music"
                  onClick={() => setShowMoreMenu(false)}
                  className={rowLinkClass(isMusicActive)}
                >
                  <div className="flex items-center gap-3">
                    <Music className="h-4 w-4 shrink-0 text-copper-600" />
                    <div>
                      <p className="font-medium text-navy-950">Music Library &amp; Audio</p>
                      <p className="text-xs text-stone-500">Score PDFs &amp; practice tracks</p>
                    </div>
                  </div>
                </a>

                <a
                  href="/portal/absences"
                  onClick={() => setShowMoreMenu(false)}
                  className={rowLinkClass(isAbsencesActive)}
                >
                  <div className="flex items-center gap-3">
                    <UserX className="h-4 w-4 shrink-0 text-copper-600" />
                    <div>
                      <p className="font-medium text-navy-950">Absence Reporting</p>
                      <p className="text-xs text-stone-500">Submit requests &amp; check standing</p>
                    </div>
                  </div>
                </a>

                <a
                  href="/portal/snacks"
                  onClick={() => setShowMoreMenu(false)}
                  className={rowLinkClass(isSnacksActive)}
                >
                  <div className="flex items-center gap-3">
                    <CheckSquare className="h-4 w-4 shrink-0 text-copper-600" />
                    <div>
                      <p className="font-medium text-navy-950">Sign-Ups &amp; Duties</p>
                      <p className="text-xs text-stone-500">
                        Hospitality snacks &amp; concert crew
                      </p>
                    </div>
                  </div>
                </a>

                <a
                  href="/portal/seating"
                  onClick={() => setShowMoreMenu(false)}
                  className={rowLinkClass(isSeatingActive)}
                >
                  <div className="flex items-center gap-3">
                    <Layers className="h-4 w-4 shrink-0 text-copper-600" />
                    <div>
                      <p className="font-medium text-navy-950">Seating &amp; Stage Formation</p>
                      <p className="text-xs text-stone-500">Stage placement &amp; seating chart</p>
                    </div>
                  </div>
                </a>

                <a
                  href="/portal/directory"
                  onClick={() => setShowMoreMenu(false)}
                  className={rowLinkClass(currentPath.startsWith("/portal/directory"))}
                >
                  <div className="flex items-center gap-3">
                    <Users className="h-4 w-4 shrink-0 text-copper-600" />
                    <div>
                      <p className="font-medium text-navy-950">Roster &amp; Member Directory</p>
                      <p className="text-xs text-stone-500">Contact info &amp; section cohorts</p>
                    </div>
                  </div>
                </a>

                <a
                  href="/portal/handbook"
                  onClick={() => setShowMoreMenu(false)}
                  className={rowLinkClass(currentPath.startsWith("/portal/handbook"))}
                >
                  <div className="flex items-center gap-3">
                    <BookOpen className="h-4 w-4 shrink-0 text-copper-600" />
                    <div>
                      <p className="font-medium text-navy-950">Handbook &amp; Ensemble Documents</p>
                      <p className="text-xs text-stone-500">Policies, governance &amp; bylaws</p>
                    </div>
                  </div>
                </a>
              </div>
            </div>

            <MobileNavSecondarySections
              isLeaderOrAdmin={isLeaderOrAdmin}
              isAdmin={isAdmin}
              resolvedSheetUrl={resolvedSheetUrl}
              repertoireDriveUrl={repertoireDriveUrl}
              calendarUrl={calendarUrl}
              rowLinkClass={rowLinkClass}
              onNavigate={() => setShowMoreMenu(false)}
            />
          </div>
        </div>
      )}

      {/* Fixed Bottom Bar on Mobile & Tablet — Cohesive Warm Cotton-Ivory */}
      <nav
        aria-label="Portal Navigation"
        className="fixed right-0 bottom-0 left-0 z-40 border-t border-stone-200/90 bg-[#FAF7F2]/96 px-2 pt-1 shadow-[0_-4px_20px_rgba(13,24,38,0.05)] backdrop-blur-md xl:hidden pb-[calc(0.45rem+env(safe-area-inset-bottom,0px))] sm:py-1.5"
      >
        <div className="mx-auto flex max-w-xl items-center justify-around sm:px-4">
          {[
            { href: "/portal", label: "Schedule", active: isScheduleActive, Icon: Calendar },
            { href: "/portal/music", label: "Music", active: isMusicActive, Icon: Music },
            { href: "/portal/absences", label: "Absences", active: isAbsencesActive, Icon: UserX },
            {
              href: "/portal/snacks",
              label: "Sign-Ups",
              active: isSnacksActive,
              Icon: CheckSquare,
            },
          ].map(({ href, label, active, Icon }) => (
            <a
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className="relative flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 px-2.5 py-1.5 text-[10px] transition sm:px-4 sm:py-2 sm:text-[11px]"
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 right-2 left-2 h-[1.5px] bg-copper-500 sm:right-3 sm:left-3"
                />
              )}
              <Icon
                className={`h-4 w-4 transition-colors sm:h-5 sm:w-5 ${
                  active ? "text-copper-600" : "text-stone-400"
                }`}
              />
              <span
                className={`tracking-[0.04em] transition-colors ${
                  active ? "font-semibold text-navy-950" : "font-medium text-stone-500"
                }`}
              >
                {label}
              </span>
            </a>
          ))}

          {/* More / Menu */}
          <button
            type="button"
            aria-label="More navigation options and account"
            aria-expanded={showMoreMenu}
            aria-haspopup="dialog"
            onClick={openMenu}
            className="relative flex min-h-[44px] min-w-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 px-2.5 py-1.5 text-[10px] transition sm:px-4 sm:py-2 sm:text-[11px]"
          >
            {isMoreActive && (
              <span
                aria-hidden="true"
                className="absolute top-0 right-2 left-2 h-[1.5px] bg-copper-500 sm:right-3 sm:left-3"
              />
            )}
            <MoreHorizontal
              className={`h-4 w-4 transition-colors sm:h-5 sm:w-5 ${
                isMoreActive ? "text-copper-600" : "text-stone-400"
              }`}
            />
            <span
              className={`tracking-[0.04em] transition-colors ${
                isMoreActive ? "font-semibold text-navy-950" : "font-medium text-stone-500"
              }`}
            >
              More
            </span>
          </button>
        </div>
      </nav>
    </>
  );
}
