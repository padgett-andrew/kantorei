import { AlertTriangle, CheckCircle2, RefreshCw, Wifi, WifiOff, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
  clearSyncErrors,
  flushOfflineQueue,
  getPendingMutations,
  getSyncErrors,
  isOfflineQueueFlushing,
  type OfflineSyncError,
  type QueuedMutation,
} from "../../lib/offline-queue";

interface BannerPresentation {
  toneClass: string;
  heading: string;
  detail: string;
  icon: "error" | "offline" | "syncing" | "reconnected" | "pending";
}

function resolveBannerPresentation(params: {
  latestError: OfflineSyncError | null;
  isOffline: boolean;
  isSyncing: boolean;
  justReconnected: boolean;
  pendingCount: number;
}): BannerPresentation {
  const { latestError, isOffline, isSyncing, justReconnected, pendingCount } = params;
  const plural = pendingCount === 1 ? "notice" : "notices";

  if (latestError) {
    return {
      toneClass: "border-rose-400/80 bg-rose-50/95 text-rose-950",
      heading: latestError.requiresReauth
        ? "Sign-In Required to Sync"
        : latestError.status === 409
          ? "Sync Conflict"
          : "Sync Failed",
      detail: `${latestError.label}: ${latestError.reason}`,
      icon: "error",
    };
  }
  if (isOffline) {
    return {
      toneClass: "border-amber-400/80 bg-amber-50/95 text-amber-950",
      heading: "Offline in Rehearsal",
      detail:
        pendingCount > 0
          ? `${pendingCount} ${plural} queued for sync`
          : "Viewing cached schedule & notes",
      icon: "offline",
    };
  }
  if (isSyncing) {
    return {
      toneClass: "border-copper-300/80 bg-[#FAF7F2]/95 text-stone-900",
      heading: "Syncing notices…",
      detail: "Sending queued notices to director",
      icon: "syncing",
    };
  }
  if (justReconnected) {
    return {
      toneClass: "border-emerald-400/80 bg-emerald-50/95 text-emerald-950",
      heading: "Back Online",
      detail: "All rehearsal data refreshed",
      icon: "reconnected",
    };
  }
  return {
    toneClass: "border-copper-300/80 bg-[#FAF7F2]/95 text-stone-900",
    heading: "Pending Sync",
    detail: `${pendingCount} ${plural} waiting for network`,
    icon: "pending",
  };
}

function BannerIcon({ kind }: { kind: BannerPresentation["icon"] }) {
  switch (kind) {
    case "error":
      return <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />;
    case "offline":
      return <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />;
    case "syncing":
      return (
        <RefreshCw
          className="mt-0.5 h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none text-copper-600"
          aria-hidden="true"
        />
      );
    case "reconnected":
      return (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
      );
    default:
      return <Wifi className="mt-0.5 h-4 w-4 shrink-0 text-copper-600" aria-hidden="true" />;
  }
}

export default function OfflineStatusBanner() {
  const [isOffline, setIsOffline] = useState(false);
  const [justReconnected, setJustReconnected] = useState(false);
  const [pendingItems, setPendingItems] = useState<QueuedMutation[]>([]);
  const [syncErrors, setSyncErrors] = useState<OfflineSyncError[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof navigator !== "undefined") {
      setIsOffline(!navigator.onLine);
    }
    setPendingItems(getPendingMutations());
    setSyncErrors(getSyncErrors());
    setIsSyncing(isOfflineQueueFlushing());

    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let active = true;

    function showReconnectedToast() {
      if (!active) return;
      if (typeof navigator !== "undefined" && "onLine" in navigator && !navigator.onLine) return;
      setJustReconnected(true);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(() => {
        if (active) setJustReconnected(false);
      }, 4000);
    }

    function handleOnline() {
      setIsOffline(false);
      setDismissed(false);
      setJustReconnected(false);
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }

      const hasWork = getPendingMutations().length > 0 || isOfflineQueueFlushing();
      if (hasWork) {
        setIsSyncing(true);
      }

      void flushOfflineQueue().finally(() => {
        if (!active) return;
        const remaining = getPendingMutations();
        const errors = getSyncErrors();
        setIsSyncing(false);
        setPendingItems(remaining);
        setSyncErrors(errors);
        if (errors.length === 0 && remaining.length === 0) {
          showReconnectedToast();
        }
      });
    }

    function handleOffline() {
      setIsOffline(true);
      setIsSyncing(false);
      setJustReconnected(false);
      setDismissed(false);
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    }

    function handleSyncStart() {
      setIsSyncing(true);
      setJustReconnected(false);
      setDismissed(false);
    }

    function handleSyncEnd() {
      setIsSyncing(false);
      setPendingItems(getPendingMutations());
      setSyncErrors(getSyncErrors());
    }

    function handleOutboxUpdate(e: Event) {
      const custom = e as CustomEvent<{ count: number; items: QueuedMutation[] }>;
      setPendingItems(custom.detail?.items ?? getPendingMutations());
    }

    function handleOutboxError(e: Event) {
      const custom = e as CustomEvent<{ errors?: OfflineSyncError[] }>;
      const nextErrors = custom.detail?.errors ?? getSyncErrors();
      setSyncErrors(nextErrors);
      if (nextErrors.length > 0) setDismissed(false);
    }

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("kantorei:outbox-sync-start", handleSyncStart);
    window.addEventListener("kantorei:outbox-sync-end", handleSyncEnd);
    window.addEventListener("kantorei:outbox-updated", handleOutboxUpdate);
    window.addEventListener("kantorei:outbox-error", handleOutboxError);

    return () => {
      active = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("kantorei:outbox-sync-start", handleSyncStart);
      window.removeEventListener("kantorei:outbox-sync-end", handleSyncEnd);
      window.removeEventListener("kantorei:outbox-updated", handleOutboxUpdate);
      window.removeEventListener("kantorei:outbox-error", handleOutboxError);
    };
  }, []);

  const latestError = syncErrors[0] ?? null;
  if (
    dismissed ||
    (!isOffline && !isSyncing && !justReconnected && pendingItems.length === 0 && !latestError)
  ) {
    return null;
  }

  const presentation = resolveBannerPresentation({
    latestError,
    isOffline,
    isSyncing,
    justReconnected,
    pendingCount: pendingItems.length,
  });

  const currentNext =
    typeof window !== "undefined"
      ? encodeURIComponent(window.location.pathname + window.location.search)
      : encodeURIComponent("/portal");

  const handleDismiss = () => {
    if (latestError) {
      clearSyncErrors();
      setSyncErrors([]);
    }
    setDismissed(true);
  };

  return (
    <aside
      aria-label="Network Connectivity & Sync Status"
      aria-live="polite"
      className="fixed bottom-20 left-4 right-4 z-40 mx-auto max-w-sm transition-all sm:bottom-6 sm:left-auto sm:right-6"
    >
      <div
        role={latestError ? "alert" : "status"}
        className={`flex items-center justify-between gap-3 rounded-sm border px-3.5 py-2.5 shadow-lg backdrop-blur-md transition-colors ${presentation.toneClass}`}
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <BannerIcon kind={presentation.icon} />
          <div className="min-w-0">
            <p className="text-xs font-semibold leading-tight">{presentation.heading}</p>
            <p className="mt-0.5 text-xs opacity-85 leading-snug">{presentation.detail}</p>
            {latestError?.requiresReauth && (
              <a
                href={`/login?next=${currentNext}`}
                className="mt-1.5 inline-flex min-h-[44px] items-center rounded-xs bg-rose-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-rose-800"
              >
                Sign In Again
              </a>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] shrink-0 cursor-pointer items-center justify-center rounded-xs opacity-70 transition hover:opacity-100"
          aria-label="Dismiss offline status banner"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </aside>
  );
}
