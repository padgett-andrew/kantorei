import { CheckCircle2, ExternalLink, Info, Ticket, X } from "lucide-react";
import { useEffect, useState } from "react";
import { buildCleanLocationQuery } from "../../lib/domain/maps";
import type { ConcertPerformance, ResolvedTicketTailorEntry } from "../../types/public";
import AddToCalendarButton from "../common/AddToCalendarButton";
import LocationDirectionsButton from "../common/LocationDirectionsButton";
import Dialog from "../ui/Dialog";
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

function resolveProviderName(entry?: ResolvedTicketTailorEntry): string {
  if (entry?.externalProvider) return entry.externalProvider;
  try {
    return entry?.publicUrl
      ? new URL(entry.publicUrl).hostname.replace(/^www\./, "")
      : "Partner Box Office";
  } catch {
    return "Partner Box Office";
  }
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
  const [activeModalIdx, setActiveModalIdx] = useState<number | null>(null);
  const [iframeLoading, setIframeLoading] = useState(true);
  const [iframeSlow, setIframeSlow] = useState(false);

  // Surface a direct fallback checkout CTA if the Ticket Tailor iframe hasn't loaded after 6s
  useEffect(() => {
    if (activeModalIdx === null || isDemo || !iframeLoading) {
      setIframeSlow(false);
      return;
    }
    const timer = setTimeout(() => setIframeSlow(true), 6000);
    return () => clearTimeout(timer);
  }, [activeModalIdx, isDemo, iframeLoading]);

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
  const fallbackCheckoutUrl = activeEntry?.publicUrl || activeEntry?.widgetUrl || "";

  return (
    <div className="space-y-3.5">
      {performancesList.map((perf, idx) => {
        const entry = resolvedEntries[idx] || resolvedEntries[0];
        const isExternal = Boolean(entry?.isExternal);
        const isFree = Boolean(
          entry?.isFree || /free|open seating|goodwill|admission/i.test(entry?.label || "")
        );
        const providerName = resolveProviderName(entry);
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
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-serif text-lg sm:text-xl font-semibold text-navy-950 leading-snug">
                {perf.dateDisplay}
              </h3>
              <div className="flex items-center gap-2 shrink-0">
                {isFree && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-emerald-900">
                    <CheckCircle2 className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                    Free Admission
                  </span>
                )}
                <AddToCalendarButton
                  title={concertTitle}
                  description={concertDescription}
                  dateStr={perf.dateDisplay}
                  isoDate={perf.isoDate}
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
                  <Info className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" aria-hidden="true" />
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

            {!isFree && (
              <div className="mt-4 pt-3.5 border-t border-stone-200/70 flex flex-wrap items-center justify-between gap-3">
                {isExternal ? (
                  <a
                    href={entry?.publicUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-copper-600 hover:bg-copper-700 px-5 py-2.5 text-xs sm:text-sm font-bold uppercase tracking-wider text-white shadow-xs transition active:scale-[0.99]"
                  >
                    Tickets via {providerName}
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModalIdx(idx);
                      setIframeLoading(true);
                      setIframeSlow(false);
                    }}
                    className="cursor-pointer inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-copper-600 hover:bg-copper-700 px-5 py-2.5 text-xs sm:text-sm font-bold uppercase tracking-wider text-white shadow-xs transition active:scale-[0.99]"
                  >
                    <Ticket className="h-4 w-4" aria-hidden="true" />
                    Select Tickets
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}

      {/* Native Accessible Checkout Modal Sheet */}
      <Dialog
        open={activeModalIdx !== null}
        onClose={() => setActiveModalIdx(null)}
        labelledBy="ticket-tailor-modal-title"
        align="sheet"
        panelClassName="h-[94vh] w-full sm:h-[88vh] sm:max-w-2xl bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden border border-stone-200"
      >
        <div className="flex items-center justify-between border-b border-stone-200/80 px-4 py-3 sm:px-6 sm:py-3.5 bg-stone-50/90 shrink-0">
          <div className="min-w-0 pr-3">
            <p className="text-xs font-bold uppercase tracking-wider text-copper-600 truncate">
              {concertTitle}
            </p>
            <h4
              id="ticket-tailor-modal-title"
              className="text-sm sm:text-base font-bold text-navy-950 truncate"
            >
              {activePerf?.dateDisplay}
              {activePerf?.venueName ? ` · ${activePerf.venueName}` : ""}
            </h4>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {fallbackCheckoutUrl && (
              <a
                href={fallbackCheckoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] sm:min-h-[34px] items-center justify-center gap-1.5 text-xs font-semibold text-stone-600 hover:text-navy-950 px-2.5 py-1 rounded-md hover:bg-stone-200/50 transition"
                title="Open box office in new tab"
              >
                <span>New Tab</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
            <button
              type="button"
              onClick={() => setActiveModalIdx(null)}
              className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] cursor-pointer items-center justify-center rounded-full text-stone-500 hover:bg-stone-200 hover:text-navy-950 transition"
              aria-label="Close ticket checkout"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="relative flex-1 w-full bg-stone-50 overflow-y-auto">
          {!isDemo && activeEntry?.widgetUrl ? (
            <>
              {iframeLoading && (
                <div
                  role="status"
                  aria-live="polite"
                  className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-white/95 px-6 text-center text-stone-600"
                >
                  <div className="h-8 w-8 animate-spin motion-reduce:animate-none rounded-full border-3 border-stone-200 border-t-copper-600" />
                  <span className="mt-3 text-sm font-medium">
                    Connecting to secure Ticket Tailor box office…
                  </span>
                  {iframeSlow && fallbackCheckoutUrl && (
                    <div className="mt-5 space-y-2.5">
                      <p className="text-xs text-stone-500">
                        Taking longer than expected? Some browser privacy shields block embedded
                        checkout widgets.
                      </p>
                      <a
                        href={fallbackCheckoutUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-copper-600 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-xs transition hover:bg-copper-700"
                      >
                        <span>Open Ticket Tailor Checkout</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  )}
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

        <div className="flex items-center justify-between border-t border-stone-200/80 bg-white px-4 py-2 sm:px-6 text-xs text-stone-600 shrink-0">
          <span>256-bit SSL Secure Checkout</span>
          <button
            type="button"
            onClick={() => setActiveModalIdx(null)}
            className="inline-flex min-h-[44px] sm:min-h-[32px] items-center text-xs sm:text-sm font-semibold text-stone-600 hover:text-navy-950 underline cursor-pointer"
          >
            Close Window
          </button>
        </div>
      </Dialog>
    </div>
  );
}
