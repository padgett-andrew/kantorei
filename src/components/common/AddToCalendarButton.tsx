import { Calendar, CalendarPlus, Check, Download, ExternalLink } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { buildConcertCalendarArtifacts } from "../../lib/domain/concert-calendar";

interface Props {
  title: string;
  description?: string;
  location?: string;
  venueName?: string;
  venueAddress?: string;
  dateStr: string;
  isoDate?: string;
  durationHours?: number;
  label?: string;
  variant?: "pill" | "badge" | "inline" | "dark";
  iconOnly?: boolean;
  align?: "left" | "right";
  className?: string;
}

const MENU_WIDTH_PX = 256;
const ESTIMATED_MENU_HEIGHT_PX = 264;
const VIEWPORT_MARGIN_PX = 12;
const FIXED_NAVBAR_CLEARANCE_PX = 84;

export default function AddToCalendarButton({
  title,
  description = "Concert performance by Kantorei choral ensemble. Details & tickets: https://kantoreimn.org/concerts",
  location,
  venueName,
  venueAddress,
  dateStr,
  isoDate,
  durationHours = 2,
  label = "Add to Calendar",
  variant = "pill",
  iconOnly = false,
  align = "right",
  className = "",
}: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [placement, setPlacement] = useState<"bottom" | "top">("bottom");
  const [menuCoords, setMenuCoords] = useState<{ top: number; left: number } | null>(null);
  const [downloaded, setDownloaded] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const computePopoverLayout = useCallback(() => {
    const triggerEl = menuRef.current;
    if (!triggerEl || typeof window === "undefined") return;

    const rect = triggerEl.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const measuredWidth = Math.min(
      popoverRef.current?.offsetWidth || MENU_WIDTH_PX,
      viewportWidth - VIEWPORT_MARGIN_PX * 2
    );
    const measuredHeight = popoverRef.current?.offsetHeight || ESTIMATED_MENU_HEIGHT_PX;

    const spaceBelow = viewportHeight - rect.bottom - VIEWPORT_MARGIN_PX;
    const spaceAbove = rect.top - FIXED_NAVBAR_CLEARANCE_PX;

    const openTop = spaceBelow < measuredHeight && spaceAbove >= measuredHeight;
    const nextPlacement: "bottom" | "top" = openTop ? "top" : "bottom";

    const rawTop = openTop ? rect.top - measuredHeight - 6 : rect.bottom + 6;
    const maxTop = Math.max(
      FIXED_NAVBAR_CLEARANCE_PX,
      viewportHeight - measuredHeight - VIEWPORT_MARGIN_PX
    );
    const clampedTop = Math.max(FIXED_NAVBAR_CLEARANCE_PX, Math.min(rawTop, maxTop));

    let rawLeft = align === "right" ? rect.right - measuredWidth : rect.left;
    if (viewportWidth < 340) {
      rawLeft = Math.floor((viewportWidth - measuredWidth) / 2);
    }
    const maxLeft = Math.max(
      VIEWPORT_MARGIN_PX,
      viewportWidth - measuredWidth - VIEWPORT_MARGIN_PX
    );
    const clampedLeft = Math.max(VIEWPORT_MARGIN_PX, Math.min(rawLeft, maxLeft));

    setPlacement(nextPlacement);
    setMenuCoords({ top: Math.round(clampedTop), left: Math.round(clampedLeft) });
  }, [align]);

  function handleToggle() {
    if (!isOpen) {
      computePopoverLayout();
    }
    setIsOpen((v) => !v);
  }

  useEffect(() => {
    if (!isOpen || !popoverRef.current || !menuCoords) return;
    popoverRef.current.style.top = `${menuCoords.top}px`;
    popoverRef.current.style.left = `${menuCoords.left}px`;
  }, [isOpen, menuCoords]);

  useEffect(() => {
    if (!isOpen) return;

    // Refine coordinates after portal mounts with real measured dimensions
    computePopoverLayout();

    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node | null;
      if (
        target &&
        menuRef.current &&
        !menuRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", computePopoverLayout, { passive: true, capture: true });
    window.addEventListener("resize", computePopoverLayout, { passive: true });

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", computePopoverLayout, true);
      window.removeEventListener("resize", computePopoverLayout);
    };
  }, [isOpen, computePopoverLayout]);

  const fullLocation =
    location || [venueName, venueAddress].filter(Boolean).join(", ") || "Twin Cities Sanctuary";

  const fullTitle = title.includes("Kantorei") ? title : `${title} — Kantorei`;

  const { googleUrl, outlookLiveUrl, office365Url, icsContent } = buildConcertCalendarArtifacts({
    fullTitle,
    description,
    fullLocation,
    dateStr,
    isoDate,
    durationHours,
  });

  function handleDownloadIcs() {
    const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = blobUrl;
    const slug = fullTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    link.setAttribute("download", `${slug}.ics`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(blobUrl);

    setDownloaded(true);
    setTimeout(() => {
      setDownloaded(false);
      setIsOpen(false);
    }, 1500);
  }

  const triggerClasses = {
    pill: "inline-flex min-h-[44px] sm:min-h-0 max-w-full cursor-pointer items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs sm:text-sm font-semibold text-stone-700 shadow-2xs transition hover:border-copper-400 hover:text-navy-950",
    badge:
      "inline-flex min-h-[44px] sm:min-h-0 max-w-full cursor-pointer items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs sm:text-sm font-medium text-stone-700 transition hover:bg-stone-100 hover:text-navy-950",
    inline:
      "group inline-flex min-h-[44px] sm:min-h-0 max-w-full cursor-pointer items-center gap-1.5 text-xs sm:text-sm font-semibold text-stone-700 transition hover:text-navy-950 focus:outline-none focus:ring-1 focus:ring-copper-400 rounded-md py-0.5 px-1 -mx-1",
    dark: "inline-flex min-h-[44px] sm:min-h-0 max-w-full cursor-pointer items-center gap-1.5 rounded-full border border-white/20 bg-navy-900/80 px-3 py-1 text-xs sm:text-sm font-semibold text-ivory-50 shadow-2xs transition hover:border-copper-400 hover:text-copper-300",
  }[variant];

  const popoverMenu =
    isOpen && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={popoverRef}
            role="menu"
            aria-orientation="vertical"
            className={`fixed z-[60] ${
              placement === "top" ? "origin-bottom" : "origin-top"
            } w-64 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-zinc-200 bg-white p-2 shadow-xl ring-1 ring-black/5`}
          >
            <div className="border-b border-zinc-100 px-3 py-2">
              <p className="text-xs font-bold uppercase tracking-wider text-stone-600">
                Add to Calendar
              </p>
              <p className="line-clamp-1 text-sm font-semibold text-navy-950">{fullTitle}</p>
            </div>

            <div className="py-1 space-y-1">
              {/* Apple Calendar & iCal Download */}
              <button
                type="button"
                onClick={handleDownloadIcs}
                role="menuitem"
                className="flex w-full min-h-[44px] sm:min-h-0 cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-medium text-stone-800 transition hover:bg-stone-100 hover:text-navy-950"
              >
                <div className="flex items-center gap-2.5">
                  <Calendar className="h-4 w-4 text-stone-500" aria-hidden="true" />
                  <span>Apple Calendar / iCal</span>
                </div>
                {downloaded ? (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" /> Added
                  </span>
                ) : (
                  <Download className="h-4 w-4 text-stone-400" aria-hidden="true" />
                )}
              </button>

              {/* Google Calendar Web */}
              <a
                href={googleUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setIsOpen(false)}
                role="menuitem"
                className="flex min-h-[44px] sm:min-h-0 cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-stone-800 transition hover:bg-stone-100 hover:text-navy-950"
              >
                <div className="flex items-center gap-2.5">
                  <Calendar className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  <span>Google Calendar</span>
                </div>
                <ExternalLink className="h-4 w-4 text-stone-400" aria-hidden="true" />
              </a>

              {/* Outlook.com Web */}
              <a
                href={outlookLiveUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setIsOpen(false)}
                role="menuitem"
                className="flex min-h-[44px] sm:min-h-0 cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-stone-800 transition hover:bg-stone-100 hover:text-navy-950"
              >
                <div className="flex items-center gap-2.5">
                  <Calendar className="h-4 w-4 text-blue-600" aria-hidden="true" />
                  <span>Outlook.com</span>
                </div>
                <ExternalLink className="h-4 w-4 text-stone-400" aria-hidden="true" />
              </a>

              {/* Microsoft 365 Web */}
              <a
                href={office365Url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setIsOpen(false)}
                role="menuitem"
                className="flex min-h-[44px] sm:min-h-0 cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-stone-800 transition hover:bg-stone-100 hover:text-navy-950"
              >
                <div className="flex items-center gap-2.5">
                  <Calendar className="h-4 w-4 text-sky-600" aria-hidden="true" />
                  <span>Microsoft 365</span>
                </div>
                <ExternalLink className="h-4 w-4 text-stone-400" aria-hidden="true" />
              </a>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div ref={menuRef} className={`relative inline-block max-w-full text-left ${className}`}>
      <button
        type="button"
        onClick={handleToggle}
        aria-haspopup="true"
        aria-expanded={isOpen}
        aria-label={`Add to calendar: ${fullTitle}`}
        title="Add to calendar"
        className={
          iconOnly
            ? "group inline-flex cursor-pointer items-center justify-center rounded-lg border border-stone-200/90 bg-white p-2 text-stone-600 shadow-2xs transition hover:border-copper-400 hover:bg-stone-50 hover:text-copper-600 focus:outline-none focus:ring-2 focus:ring-copper-400/40 min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px]"
            : triggerClasses
        }
      >
        {downloaded ? (
          <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
        ) : (
          <CalendarPlus
            className={`h-4 w-4 shrink-0 transition-colors ${
              variant === "inline" || iconOnly
                ? "text-copper-600 group-hover:text-copper-700"
                : "text-copper-600"
            }`}
            aria-hidden="true"
          />
        )}
        {!iconOnly && (
          <span
            className={
              variant === "inline"
                ? "underline decoration-stone-300 underline-offset-4 transition-colors group-hover:decoration-copper-500 font-medium"
                : ""
            }
          >
            {label}
          </span>
        )}
      </button>

      {popoverMenu}
    </div>
  );
}
