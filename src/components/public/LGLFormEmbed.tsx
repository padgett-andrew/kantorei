import clsx from "clsx";
import { ExternalLink, Lock, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { GivingTier } from "../../types/public";

interface Props {
  lglFormUrl: string;
  siteOrigin?: string;
  choirName?: string;
  givingTiers?: GivingTier[];
}

function parseLGLHeightMessage(data: unknown): number | null {
  if (typeof data === "number" && Number.isFinite(data)) {
    return data;
  }
  if (typeof data === "string") {
    const trimmed = data.trim();
    if (/^\d+$/.test(trimmed)) {
      return Number.parseInt(trimmed, 10);
    }
    if (trimmed.startsWith("[iFrameSizer]")) {
      const parts = trimmed.split(":");
      const rawHeight = parts[1];
      if (rawHeight !== undefined) {
        const parsed = Number.parseInt(rawHeight, 10);
        if (!Number.isNaN(parsed)) return parsed;
      }
    }
  }
  return null;
}

function buildEmbedUrl(baseUrl: string, origin: string): string {
  const trimmed = baseUrl.trim();
  if (!trimmed) return "";
  if (!origin || trimmed.includes("origin=")) return trimmed;
  const separator = trimmed.includes("?") ? "&" : "?";
  return `${trimmed}${separator}origin=${encodeURIComponent(origin)}`;
}

export default function LGLFormEmbed({
  lglFormUrl,
  siteOrigin = "",
  choirName = "Kantorei",
  givingTiers = [],
}: Props) {
  const rawBaseUrl =
    (lglFormUrl || "").trim() || "https://secure.lglforms.com/form_engine/s/BM1h-KN91G0MJHiPSzPbsA";

  const [currentOrigin, setCurrentOrigin] = useState<string>(siteOrigin);
  const [iframeHeight, setIframeHeight] = useState<number | null>(null);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [slowLoad, setSlowLoad] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    if (!currentOrigin && typeof window !== "undefined" && window.location.origin) {
      setCurrentOrigin(window.location.origin);
    }
  }, [currentOrigin]);

  useEffect(() => {
    if (iframeLoaded) {
      setSlowLoad(false);
      return;
    }
    const timer = setTimeout(() => setSlowLoad(true), 4000);
    return () => clearTimeout(timer);
  }, [iframeLoaded]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const eventOrigin = event.origin || "";
      const isLglOrigin =
        eventOrigin === "https://secure.lglforms.com" || eventOrigin.endsWith(".lglforms.com");

      if (!isLglOrigin) return;

      const reportedHeight = parseLGLHeightMessage(event.data);
      if (reportedHeight !== null && reportedHeight >= 600 && reportedHeight <= 3500) {
        setIframeLoaded(true);
        setSlowLoad(false);
        const targetHeight = reportedHeight + 24;
        setIframeHeight((prev) => {
          if (!prev || Math.abs(prev - targetHeight) > 8) {
            return targetHeight;
          }
          return prev;
        });
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  useEffect(() => {
    if (!iframeRef.current) return;
    iframeRef.current.style.height = iframeHeight ? `${iframeHeight}px` : "";
  }, [iframeHeight]);

  const iframeSrc = buildEmbedUrl(rawBaseUrl, currentOrigin);
  const showBlockingSkeleton = !iframeLoaded && !slowLoad;

  return (
    <div className="space-y-8">
      {/* Outer Card */}
      <div className="overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-xs">
        {/* Top Control Bar */}
        <div className="flex items-center justify-between border-b border-stone-100 bg-stone-50/70 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-emerald-800">
              <ShieldCheck className="h-3 w-3 text-emerald-700" aria-hidden="true" />
            </span>
            <span className="text-xs font-bold uppercase tracking-wider text-navy-950">
              Secure Online Donation
            </span>
          </div>

          <a
            href={rawBaseUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1 text-xs font-semibold text-stone-600 hover:text-navy-950 transition"
            title="Open donation form in a separate window"
          >
            <span>Open in new window</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>

        {/* Non-blocking fallback banner if load event was missed or blocked by privacy shields */}
        {slowLoad && !iframeLoaded && (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 bg-ivory-50 px-4 py-3 text-xs text-stone-700 sm:px-6"
          >
            <span>Having trouble viewing the embedded form?</span>
            <a
              href={rawBaseUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-sm bg-copper-600 px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-white transition hover:bg-copper-700"
            >
              <span>Open Donation Form in New Tab</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        )}

        {/* Form Viewport: allows native scroll fallback if postMessage resize is delayed/blocked */}
        <div className="relative w-full bg-white">
          {showBlockingSkeleton && (
            <div
              role="status"
              aria-live="polite"
              className="absolute inset-0 z-10 flex flex-col items-center justify-start gap-5 bg-white px-6 pt-12"
            >
              <div className="w-full max-w-md space-y-4 animate-pulse motion-reduce:animate-none">
                <div className="h-5 w-44 rounded-sm bg-stone-200" />
                <div className="grid grid-cols-3 gap-3">
                  <div className="h-11 rounded-md bg-stone-100" />
                  <div className="h-11 rounded-md bg-stone-100" />
                  <div className="h-11 rounded-md bg-stone-100" />
                </div>
                <div className="h-11 w-full rounded-md bg-stone-100" />
                <div className="h-11 w-full rounded-md bg-stone-100" />
                <div className="h-12 w-full rounded-md bg-copper-100" />
              </div>
              <p className="text-xs font-medium text-stone-500">
                Loading secure Little Green Light donation form…
              </p>
            </div>
          )}

          <iframe
            ref={iframeRef}
            src={iframeSrc}
            title={`Donate to ${choirName}`}
            loading="eager"
            onLoad={() => {
              setIframeLoaded(true);
              setSlowLoad(false);
            }}
            className={clsx(
              "block w-full border-0 bg-white transition-[height] duration-200 ease-out",
              !iframeHeight && "min-h-[1240px] h-[1340px] sm:h-[1280px] lg:h-[1240px]"
            )}
            allow="payment"
          />
        </div>

        {/* Discreet Trust Footer */}
        <div className="flex items-center justify-between border-t border-stone-100 bg-stone-50/40 px-4 py-2.5 text-xs text-stone-600 sm:px-6">
          <div className="flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 text-stone-500" aria-hidden="true" />
            <span>256-Bit SSL Encrypted &bull; PCI DSS Compliant</span>
          </div>
          <span>501(c)(3) Tax-Deductible</span>
        </div>
      </div>

      {/* Annual Giving Circles Directory */}
      {givingTiers.length > 0 && (
        <div className="rounded-2xl border border-stone-200/80 bg-white p-6 sm:p-7 shadow-xs">
          <div className="flex items-center justify-between border-b border-stone-100 pb-3">
            <div>
              <h2 className="font-editorial text-2xl font-bold text-navy-950">
                Annual Giving Circles
              </h2>
              <p className="mt-0.5 text-sm text-stone-600">
                Choose a circle to support {choirName}’s artistic leadership and community reach.
              </p>
            </div>
            <span className="hidden sm:inline-block rounded-full bg-copper-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-copper-900">
              Tax-Deductible
            </span>
          </div>

          <ul className="mt-4 divide-y divide-stone-100">
            {givingTiers.map((tier) => (
              <li
                key={tier.name}
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 -mx-3 rounded-xl px-3 py-4 transition hover:bg-stone-50/50"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="font-serif font-bold text-navy-950 text-base sm:text-lg">
                      {tier.name}
                    </span>
                    <span className="rounded-full border border-copper-200/80 bg-copper-50 px-2 py-0.5 text-xs font-semibold text-copper-700">
                      {tier.range}
                    </span>
                  </div>
                  <p className="mt-1 text-sm sm:text-base leading-relaxed text-stone-700">
                    {tier.description}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
