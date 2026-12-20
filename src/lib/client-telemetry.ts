/**
 * Tiny zero-dependency client Web Vitals (`LCP`, `CLS`, `INP`) and runtime error beacon.
 * Posts strictly PII-free payloads to same-origin `/api/telemetry` (works under enforcing `connect-src 'self'`).
 */

type VitalMetric = "LCP" | "CLS" | "INP";
type VitalRating = "good" | "needs-improvement" | "poor";

interface LayoutShiftEntry extends PerformanceEntry {
  value: number;
  hadRecentInput: boolean;
}

interface EventTimingEntry extends PerformanceEntry {
  interactionId?: number;
}

interface TelemetryWindow extends Window {
  __kantoreiTelemetryInit?: boolean;
}

const TELEMETRY_ENDPOINT = "/api/telemetry";
const MAX_ERRORS_PER_PAGE = 5;

function rateVital(metric: VitalMetric, value: number): VitalRating {
  if (metric === "LCP") {
    return value <= 2500 ? "good" : value <= 4000 ? "needs-improvement" : "poor";
  }
  if (metric === "CLS") {
    return value <= 0.1 ? "good" : value <= 0.25 ? "needs-improvement" : "poor";
  }
  return value <= 200 ? "good" : value <= 500 ? "needs-improvement" : "poor";
}

function sendBeaconPayload(payload: Record<string, unknown>): void {
  try {
    const json = JSON.stringify(payload);
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const sent = navigator.sendBeacon(
        TELEMETRY_ENDPOINT,
        new Blob([json], { type: "application/json" })
      );
      if (sent) return;
    }
    if (typeof fetch === "function") {
      void fetch(TELEMETRY_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: json,
        keepalive: true,
      }).catch(() => undefined);
    }
  } catch {
    // Telemetry must never disrupt page execution
  }
}

function safeSourcePath(rawSource?: string): string | undefined {
  if (!rawSource) return undefined;
  try {
    const parsed = new URL(rawSource, window.location.origin);
    return parsed.pathname.slice(0, 160) || undefined;
  } catch {
    return undefined;
  }
}

export function initClientTelemetry(): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const win = window as TelemetryWindow;
  if (win.__kantoreiTelemetryInit) return;
  win.__kantoreiTelemetryInit = true;

  let errorCount = 0;
  let lcpValue: number | null = null;
  let clsValue = 0;
  let hasCls = false;
  let inpValue: number | null = null;
  let vitalsFlushed = false;

  const currentPath = () => window.location.pathname || "/";

  // 1. Observe Web Vitals (LCP, CLS, INP) using native PerformanceObserver
  if (typeof PerformanceObserver === "function") {
    try {
      const lcpObserver = new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const last = entries[entries.length - 1];
        if (last && Number.isFinite(last.startTime)) {
          lcpValue = last.startTime;
        }
      });
      lcpObserver.observe({ type: "largest-contentful-paint", buffered: true });
    } catch {
      // Unsupported browser
    }

    try {
      const clsObserver = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const shift = entry as LayoutShiftEntry;
          if (!shift.hadRecentInput && Number.isFinite(shift.value)) {
            clsValue += shift.value;
            hasCls = true;
          }
        }
      });
      clsObserver.observe({ type: "layout-shift", buffered: true });
    } catch {
      // Unsupported browser
    }

    try {
      const inpObserver = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const ev = entry as EventTimingEntry;
          if (ev.interactionId && ev.interactionId > 0 && Number.isFinite(ev.duration)) {
            inpValue = inpValue === null ? ev.duration : Math.max(inpValue, ev.duration);
          }
        }
      });
      inpObserver.observe({
        type: "event",
        buffered: true,
        durationThreshold: 40,
      } as PerformanceObserverInit);
    } catch {
      // Unsupported browser
    }
  }

  function flushVitals(): void {
    if (vitalsFlushed) return;
    vitalsFlushed = true;
    const path = currentPath();

    if (lcpValue !== null) {
      sendBeaconPayload({
        kind: "vital",
        metric: "LCP",
        value: Math.round(lcpValue),
        rating: rateVital("LCP", lcpValue),
        path,
      });
    }
    if (hasCls) {
      const roundedCls = Math.round(clsValue * 10000) / 10000;
      sendBeaconPayload({
        kind: "vital",
        metric: "CLS",
        value: roundedCls,
        rating: rateVital("CLS", roundedCls),
        path,
      });
    }
    if (inpValue !== null) {
      sendBeaconPayload({
        kind: "vital",
        metric: "INP",
        value: Math.round(inpValue),
        rating: rateVital("INP", inpValue),
        path,
      });
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      flushVitals();
    }
  });
  window.addEventListener("pagehide", flushVitals, { once: true });

  // 2. Report uncaught first-party runtime errors & unhandled promise rejections
  window.addEventListener("error", (event: ErrorEvent) => {
    if (errorCount >= MAX_ERRORS_PER_PAGE) return;
    const message = (event.message || "").trim();
    // Skip opaque cross-origin third-party "Script error." noise
    if (!message || message === "Script error.") return;
    errorCount += 1;

    sendBeaconPayload({
      kind: "error",
      name: event.error instanceof Error ? event.error.name.slice(0, 80) : "Error",
      message: message.slice(0, 300),
      source: safeSourcePath(event.filename),
      line: typeof event.lineno === "number" && event.lineno >= 0 ? event.lineno : undefined,
      col: typeof event.colno === "number" && event.colno >= 0 ? event.colno : undefined,
      path: currentPath(),
    });
  });

  window.addEventListener("unhandledrejection", (event: PromiseRejectionEvent) => {
    if (errorCount >= MAX_ERRORS_PER_PAGE) return;
    const reason = event.reason;
    const name = reason instanceof Error ? reason.name.slice(0, 80) : "UnhandledRejection";
    const message =
      reason instanceof Error
        ? reason.message
        : typeof reason === "string"
          ? reason
          : "Unhandled promise rejection";
    if (!message.trim()) return;
    errorCount += 1;

    sendBeaconPayload({
      kind: "error",
      name,
      message: message.slice(0, 300),
      path: currentPath(),
    });
  });
}
