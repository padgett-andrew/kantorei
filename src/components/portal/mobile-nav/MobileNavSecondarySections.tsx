import {
  BookOpen,
  Calendar,
  CheckSquare,
  ExternalLink,
  FileSpreadsheet,
  Folder,
  Globe,
  Heart,
  LogOut,
  Music,
  RefreshCw,
  ShieldCheck,
  Ticket,
  Users,
} from "lucide-react";
import { useState } from "react";
import { handlePortalLogoutSubmit } from "../../../lib/client-logout";

interface Props {
  isLeaderOrAdmin: boolean;
  isAdmin: boolean;
  resolvedSheetUrl?: string;
  repertoireDriveUrl?: string;
  calendarUrl?: string;
  rowLinkClass: (active?: boolean) => string;
  onNavigate: () => void;
}

export default function MobileNavSecondarySections({
  isLeaderOrAdmin,
  isAdmin,
  resolvedSheetUrl,
  repertoireDriveUrl,
  calendarUrl,
  rowLinkClass,
  onNavigate,
}: Props) {
  const [refreshingCache, setRefreshingCache] = useState(false);
  const [cacheRefreshed, setCacheRefreshed] = useState(false);

  async function handleRefreshSiteData() {
    if (refreshingCache) return;
    setRefreshingCache(true);
    try {
      const res = await fetch("/api/admin/cache-purge", { method: "POST" });
      if (res.ok) {
        setCacheRefreshed(true);
        setTimeout(() => window.location.reload(), 350);
      }
    } finally {
      setRefreshingCache(false);
    }
  }

  return (
    <>
      {/* Section 2: Leadership & Workspace (Conditional) */}
      {isLeaderOrAdmin && (
        <div className="mt-5">
          <div className="mb-1.5 flex items-center gap-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-copper-600">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Leadership &amp; Workspace</span>
          </div>

          <div className="divide-y divide-stone-200/70 border-y border-stone-200/80">
            {resolvedSheetUrl && (
              <a
                href={resolvedSheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={rowLinkClass()}
              >
                <div className="flex items-center gap-3">
                  <FileSpreadsheet className="h-4 w-4 shrink-0 text-copper-600" />
                  <div>
                    <p className="font-medium text-navy-950">Choir Google Sheet</p>
                    <p className="text-xs text-stone-500">Roster, schedule &amp; configuration</p>
                  </div>
                </div>
                <ExternalLink className="h-3.5 w-3.5 text-stone-400" />
              </a>
            )}

            {repertoireDriveUrl && (
              <a
                href={repertoireDriveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={rowLinkClass()}
              >
                <div className="flex items-center gap-3">
                  <Folder className="h-4 w-4 shrink-0 text-copper-600" />
                  <div>
                    <p className="font-medium text-navy-950">Repertoire Google Drive</p>
                    <p className="text-xs text-stone-500">PDF scores &amp; audio storage</p>
                  </div>
                </div>
                <ExternalLink className="h-3.5 w-3.5 text-stone-400" />
              </a>
            )}

            {calendarUrl && (
              <a
                href={calendarUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={rowLinkClass()}
              >
                <div className="flex items-center gap-3">
                  <Calendar className="h-4 w-4 shrink-0 text-copper-600" />
                  <div>
                    <p className="font-medium text-navy-950">Google Calendar</p>
                    <p className="text-xs text-stone-500">Rehearsal calls &amp; locations</p>
                  </div>
                </div>
                <ExternalLink className="h-3.5 w-3.5 text-stone-400" />
              </a>
            )}

            {isAdmin && (
              <>
                <button
                  type="button"
                  disabled={refreshingCache}
                  onClick={handleRefreshSiteData}
                  className={`${rowLinkClass()} w-full cursor-pointer text-left disabled:opacity-60`}
                >
                  <div className="flex items-center gap-3">
                    <RefreshCw
                      className={`h-4 w-4 shrink-0 text-copper-600 ${
                        refreshingCache ? "animate-spin motion-reduce:animate-none" : ""
                      }`}
                    />
                    <div>
                      <p className="font-medium text-navy-950">
                        {refreshingCache
                          ? "Refreshing Site Data…"
                          : cacheRefreshed
                            ? "Site Data Refreshed"
                            : "Refresh Site Data"}
                      </p>
                      <p className="text-xs text-stone-500">
                        Pull fresh updates from Sheets &amp; Drive
                      </p>
                    </div>
                  </div>
                </button>

                <a
                  href="/portal/handbook?doc=admin-guide"
                  onClick={onNavigate}
                  className={rowLinkClass()}
                >
                  <div className="flex items-center gap-3">
                    <BookOpen className="h-4 w-4 shrink-0 text-copper-600" />
                    <div>
                      <p className="font-medium text-navy-950">Admin Operations Guide</p>
                      <p className="text-xs text-stone-500">
                        Maintenance &amp; permissions protocols
                      </p>
                    </div>
                  </div>
                </a>
              </>
            )}

            <a
              href="/portal/seating?mode=attendance"
              onClick={onNavigate}
              className={rowLinkClass()}
            >
              <div className="flex items-center gap-3">
                <CheckSquare className="h-4 w-4 shrink-0 text-copper-600" />
                <div>
                  <p className="font-medium text-navy-950">Take Roll Call</p>
                  <p className="text-xs text-stone-500">Visual chart attendance check</p>
                </div>
              </div>
            </a>
          </div>
        </div>
      )}

      {/* Section 3: Public Website & Box Office */}
      <div className="mt-5">
        <div className="mb-2 flex items-center justify-between px-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-stone-500">
            Public Website &amp; Season
          </p>
          <Globe className="h-3.5 w-3.5 text-stone-400" />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <a
            href="/concerts"
            className="flex min-h-[44px] items-center gap-2 rounded-sm bg-[#f5efe8]/85 px-3 py-2.5 text-xs font-medium text-stone-700 transition hover:bg-[#f5efe8] hover:text-navy-950"
          >
            <Ticket className="h-3.5 w-3.5 shrink-0 text-copper-600" />
            <span className="truncate">Concerts</span>
          </a>
          <a
            href="/media"
            className="flex min-h-[44px] items-center gap-2 rounded-sm bg-[#f5efe8]/85 px-3 py-2.5 text-xs font-medium text-stone-700 transition hover:bg-[#f5efe8] hover:text-navy-950"
          >
            <Music className="h-3.5 w-3.5 shrink-0 text-copper-600" />
            <span className="truncate">Media &amp; Recordings</span>
          </a>
          <a
            href="/about"
            className="flex min-h-[44px] items-center gap-2 rounded-sm bg-[#f5efe8]/85 px-3 py-2.5 text-xs font-medium text-stone-700 transition hover:bg-[#f5efe8] hover:text-navy-950"
          >
            <Users className="h-3.5 w-3.5 shrink-0 text-copper-600" />
            <span className="truncate">About Kantorei</span>
          </a>
          <a
            href="/support"
            className="flex min-h-[44px] items-center gap-2 rounded-sm bg-[#f5efe8]/85 px-3 py-2.5 text-xs font-medium text-stone-700 transition hover:bg-[#f5efe8] hover:text-navy-950"
          >
            <Heart className="h-3.5 w-3.5 shrink-0 text-copper-600" />
            <span className="truncate">Support</span>
          </a>
        </div>

        <a
          href="/"
          className="mt-2 flex min-h-[44px] items-center justify-between rounded-sm bg-[#f5efe8]/85 px-3 py-2.5 text-xs font-medium text-stone-700 transition hover:bg-[#f5efe8] hover:text-navy-950"
        >
          <span>Visit Public Home Page</span>
          <ExternalLink className="h-3.5 w-3.5 text-stone-400" />
        </a>
      </div>

      {/* Section 4: Sign Out */}
      <div className="mt-5 border-t border-stone-200/90 pt-3">
        <form method="POST" action="/api/auth/logout" onSubmit={handlePortalLogoutSubmit}>
          <button
            type="submit"
            className="flex min-h-[44px] w-full cursor-pointer items-center gap-3 rounded-sm px-3 py-2.5 text-sm font-medium text-stone-600 transition hover:bg-rose-50 hover:text-rose-800"
          >
            <LogOut className="h-4 w-4 text-stone-500" />
            <span>Sign Out</span>
          </button>
        </form>
      </div>
    </>
  );
}
