import { CheckCircle2, ExternalLink, Info, Ticket, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { buildCleanLocationQuery } from "../../lib/domain/maps";
import type { ConcertPerformance, ResolvedTicketTailorEntry } from "../../types/public";
import AddToCalendarButton from "../common/AddToCalendarButton";
import LocationDirectionsButton from "../common/LocationDirectionsButton";
import TicketTailorDemoCard from "./TicketTailorDemoCard";
import TicketTailorDemoModal from "./TicketTailorDemoModal";

interface Props {
  mode: "season-pass" | "concert";
  resolvedEntries?: ResolvedTicketTailorEntry[];
  concertTitle?: string;
  datesDisplay?: string;
  venueName?: string;
  venueAddress?: string;
  boxOfficeNote?: string;
  performances?: ConcertPerformance[];
  concertDescription?: string;
}

export default function TicketTailorEmbed({
  mode,
  resolvedEntries = [],
  concertTitle = "Concert Program",
  datesDisplay = "Sat (7:30 PM) & Sun (3:00 PM)",
  venueName,
  venueAddress,
  boxOfficeNote,
  performances,
  concertDescription,
}: Props) {
  const isDemo = resolvedEntries.length === 0;

  // Active modal state: null when closed, or index of the performance being viewed
  const [activeModalIdx, setActiveModalIdx] = useState<number | null>(null);
  const [iframeLoading, setIframeLoading] = useState(true);
  const [mounted, setMounted] = useState(false);

  const modalRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const lastFocusedElement = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Lock body scroll, handle ESC key, trap focus, and restore focus on modal dismissal
  useEffect(() => {
    if (activeModalIdx === null) return;

    lastFocusedElement.current = document.activeElement as HTMLElement | null;

    const focusTimer = setTimeout(() => {
      if (closeButtonRef.current) {
        closeButtonRef.current.focus();
      } else if (modalRef.current) {
        modalRef.current.focus();
      }
    }, 50);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setActiveModalIdx(null);
        return;
      }

      if (e.key === "Tab" && modalRef.current) {
        const focusables = modalRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!first || !last) return;

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = originalOverflow;
      if (lastFocusedElement.current && typeof lastFocusedElement.current.focus === "function") {
        lastFocusedElement.current.focus();
      }
    };
  }, [activeModalIdx]);

  // Construct normalized performance list
  const performancesList: ConcertPerformance[] =
    performances && performances.length > 0
      ? performances
      : datesDisplay.includes("&")
        ? datesDisplay.split("&").map((d) => ({
            dateDisplay: d.trim(),
            venueName: venueName || "",
            venueAddress: venueAddress || "",
          }))
        : [
            {
              dateDisplay: datesDisplay,
              venueName: venueName || "",
              venueAddress: venueAddress || "",
            },
          ];

  if (mode === "season-pass") {
    return <TicketTailorDemoCard />;
  }

  const activeEntry =
    activeModalIdx !== null ? resolvedEntries[activeModalIdx] || resolvedEntries[0] : null;
  const activePerf = activeModalIdx !== null ? performancesList[activeModalIdx] : null;

  return (
    <div className="space-y-3.5">
      {performancesList.map((perf, idx) => {
        const entry = resolvedEntries[idx] || resolvedEntries[0];
        const isExternal = Boolean(entry?.isExternal);
        const isFree = Boolean(
          entry?.isFree || /free|open seating|goodwill|admission/i.test(entry?.label || "")
        );
        const providerName =
          entry?.externalProvider ||
          (() => {
            try {
              return entry?.publicUrl
                ? new URL(entry.publicUrl).hostname.replace(/^www\./, "")
                : "Partner Box Office";
            } catch {
              return "Partner Box Office";
            }
          })();

        const cleanLoc = buildCleanLocationQuery(perf.venueName, perf.venueAddress);

        const fullVenueLabel = perf.venueName
          ? perf.venueAddress &&
            !perf.venueName
              .toLowerCase()
              .includes(perf.venueAddress.toLowerCase().replace(/,\s*mn$/i, ""))
            ? `${perf.venueName} · ${perf.venueAddress}`
            : perf.venueName
          : cleanLoc || perf.venueAddress || "";

        return (
          <div
            key={`${perf.dateDisplay}-${idx}`}
            className="rounded-xl border border-stone-200/80 bg-stone-50/50 p-4 sm:p-5 transition hover:border-stone-300 hover:bg-stone-50/80 shadow-2xs"
          >
            {/* Header: Full-width Date, Calendar Button & Free Admission Badge */}
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-serif text-lg sm:text-xl font-semibold text-navy-950 leading-snug">
                {perf.dateDisplay}
              </h3>
              <div className="flex items-center gap-2 shrink-0">
                {isFree && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-emerald-900">
                    <CheckCircle2 className="h-3 w-3 text-emerald-700" />
                    Free Admission
                  </span>
                )}
                <AddToCalendarButton
                  title={concertTitle}
                  description={concertDescription}
                  dateStr={perf.dateDisplay}
                  location={cleanLoc}
                  venueName={perf.venueName}
                  venueAddress={perf.venueAddress}
                  iconOnly={true}
                  align="right"
                />
              </div>
            </div>

            {(cleanLoc || fullVenueLabel) && (
              <div className="mt-1">
                <LocationDirectionsButton
                  location={cleanLoc || fullVenueLabel}
                  venueName={perf.venueName}
                  label={fullVenueLabel}
                  variant="inline"
                />
              </div>
            )}

            {/* Informational Sub-Cards for Free or Partner Concerts */}
            {isFree && (
              <div className="mt-3.5 rounded-lg border-l-2 border-emerald-500 bg-emerald-50/70 p-3 text-sm leading-relaxed text-emerald-950">
                <strong className="font-semibold text-emerald-900">
                  Open Seating · No Advance Ticket Required.
                </strong>{" "}
                Doors open 30 minutes prior to concert time. Goodwill offerings supporting
                Kantorei&apos;s artistic and community programs are gratefully accepted at the door.
              </div>
            )}

            {isExternal && (
              <div className="mt-3.5 rounded-lg border-l-2 border-amber-500 bg-amber-50/70 p-3 text-sm leading-relaxed text-amber-950">
                <div className="flex items-start gap-2">
                  <Info className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
                  <div>
                    <strong className="font-semibold text-amber-950">
                      Tickets Managed by {providerName}.
                    </strong>{" "}
                    {boxOfficeNote || (
                      <span>
                        Kantorei is performing as a featured guest ensemble. All ticket purchases,
                        seating, and box office policies are administered directly by {providerName}
                        .
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Bottom Action Footer for Ticket Tailor & Partner Presenters */}
            {!isFree && (
              <div className="mt-4 pt-3.5 border-t border-stone-200/70 flex flex-wrap items-center justify-between gap-3">
                {isExternal ? (
                  <a
                    href={entry?.publicUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-copper-500 hover:bg-copper-600 px-5 py-2.5 text-xs sm:text-sm font-bold uppercase tracking-wider text-white shadow-xs transition active:scale-[0.99]"
                  >
                    Tickets via {providerName}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModalIdx(idx);
                      setIframeLoading(true);
                    }}
                    className="cursor-pointer inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-copper-500 hover:bg-copper-600 px-5 py-2.5 text-xs sm:text-sm font-bold uppercase tracking-wider text-white shadow-xs transition active:scale-[0.99]"
                  >
                    <Ticket className="h-4 w-4" />
                    Select Tickets
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}

      {/* High-Breathability Mobile & Desktop Checkout Modal Sheet */}
      {mounted &&
        activeModalIdx !== null &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex flex-col justify-end sm:justify-center sm:items-center bg-navy-950/80 backdrop-blur-xs transition-opacity duration-200"
            role="dialog"
            aria-modal="true"
            aria-label={`Tickets for ${concertTitle}`}
          >
            {/* Backdrop click dismiss */}
            <button
              type="button"
              aria-label="Close ticket dialog"
              tabIndex={-1}
              className="absolute inset-0 -z-10 cursor-default"
              onClick={() => setActiveModalIdx(null)}
            />

            {/* Modal Container */}
            <div
              ref={modalRef}
              tabIndex={-1}
              className="relative flex flex-col w-full h-[94vh] sm:h-[88vh] sm:max-w-2xl bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden border border-stone-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper-500/50"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-stone-200/80 px-4 py-3 sm:px-6 sm:py-3.5 bg-stone-50/90 shrink-0">
                <div className="min-w-0 pr-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-copper-600 truncate">
                    {concertTitle}
                  </p>
                  <h4 className="text-sm sm:text-base font-bold text-navy-950 truncate">
                    {activePerf?.dateDisplay}
                    {activePerf?.venueName ? ` · ${activePerf.venueName}` : ""}
                  </h4>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {activeEntry?.publicUrl && (
                    <a
                      href={activeEntry.publicUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-0 items-center justify-center gap-1 text-xs font-semibold text-stone-500 hover:text-navy-950 px-2 py-1 rounded-md hover:bg-stone-200/50 transition"
                      title="Open box office in new tab"
                    >
                      <span className="hidden sm:inline">New Tab</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                  <button
                    ref={closeButtonRef}
                    type="button"
                    onClick={() => setActiveModalIdx(null)}
                    className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] cursor-pointer items-center justify-center rounded-full text-stone-500 hover:bg-stone-200 hover:text-navy-950 transition focus:outline-2 focus:outline-copper-500"
                    aria-label="Close ticket checkout"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* Modal Body / Iframe or Demo Preview */}
              <div className="relative flex-1 w-full bg-stone-50 overflow-y-auto">
                {!isDemo && activeEntry?.widgetUrl ? (
                  <>
                    {iframeLoading && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/90 z-10 text-stone-500">
                        <div className="h-8 w-8 animate-spin motion-reduce:animate-none rounded-full border-3 border-stone-200 border-t-copper-500" />
                        <span className="mt-3 text-sm font-medium">
                          Connecting to secure Ticket Tailor box office…
                        </span>
                      </div>
                    )}

                    <iframe
                      src={activeEntry.widgetUrl}
                      title={`Tickets for ${concertTitle}`}
                      onLoad={() => setIframeLoading(false)}
                      className="w-full h-full border-0 min-h-[500px]"
                      allow="payment; fullscreen"
                    />
                  </>
                ) : (
                  <TicketTailorDemoModal />
                )}
              </div>

              {/* Modal Footer reassurance */}
              <div className="flex items-center justify-between border-t border-stone-200/80 bg-white px-4 py-2 sm:px-6 text-xs text-stone-600 shrink-0">
                <span>🔒 256-bit SSL Secure Checkout</span>
                <button
                  type="button"
                  onClick={() => setActiveModalIdx(null)}
                  className="inline-flex min-h-[44px] sm:min-h-[32px] items-center text-xs sm:text-sm font-semibold text-stone-600 hover:text-navy-950 underline cursor-pointer"
                >
                  Close Window
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
