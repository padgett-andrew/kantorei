/**
 * Offline Mutation Outbox & Background Sync Queue
 * Allows singers and section leaders to submit quick late notices, absence reports,
 * snack sign-ups, and roll call checkmarks even with zero bars of cellular service.
 * Actions are persisted to localStorage and automatically flushed when connectivity is restored.
 */

export interface QueuedMutation {
  id: string;
  url: string;
  method: "POST" | "DELETE";
  body: Record<string, unknown>;
  label: string;
  createdAt: number;
  attempts: number;
}

export interface OfflineSyncError {
  id: string;
  label: string;
  status: number;
  reason: string;
  requiresReauth: boolean;
  timestamp: number;
}

export interface FlushOfflineQueueResult {
  sent: number;
  remaining: number;
  failed: OfflineSyncError[];
}

const STORAGE_KEY = "kantorei_offline_outbox_v1";
const SYNC_ERRORS_KEY = "kantorei_offline_sync_errors_v1";

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof localStorage !== "undefined";
}

function dispatchOutboxEvent(name: string, detail?: Record<string, unknown>): void {
  if (!isBrowser()) return;
  try {
    window.dispatchEvent(new CustomEvent(name, detail ? { detail } : undefined));
  } catch {
    // Ignore environments where CustomEvent might be restricted
  }
}

function notifySubscribers(items: QueuedMutation[]): void {
  dispatchOutboxEvent("kantorei:outbox-updated", { count: items.length, items });
}

function notifySyncErrors(errors: OfflineSyncError[]): void {
  dispatchOutboxEvent("kantorei:outbox-error", { errors });
}

export function getSyncErrors(): OfflineSyncError[] {
  if (!isBrowser()) return [];
  try {
    const raw = localStorage.getItem(SYNC_ERRORS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineSyncError[]) : [];
  } catch {
    return [];
  }
}

function recordSyncError(error: OfflineSyncError): void {
  if (!isBrowser()) return;
  try {
    const existing = getSyncErrors().filter((e) => e.id !== error.id);
    const next = [error, ...existing].slice(0, 10);
    localStorage.setItem(SYNC_ERRORS_KEY, JSON.stringify(next));
    notifySyncErrors(next);
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSyncErrors(): void {
  if (!isBrowser()) return;
  try {
    localStorage.removeItem(SYNC_ERRORS_KEY);
    notifySyncErrors([]);
  } catch {
    // Ignore storage errors
  }
}

export function getPendingMutations(): QueuedMutation[] {
  if (!isBrowser()) return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedMutation[]) : [];
  } catch (err) {
    console.warn("[Offline Queue] Error reading pending mutations:", err);
    return [];
  }
}

export function enqueueOfflineMutation(params: {
  url: string;
  method?: "POST" | "DELETE";
  body: Record<string, unknown>;
  label: string;
}): QueuedMutation {
  const item: QueuedMutation = {
    id: `mut-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    url: params.url,
    method: params.method || "POST",
    body: params.body,
    label: params.label,
    createdAt: Date.now(),
    attempts: 0,
  };

  if (isBrowser()) {
    try {
      const current = getPendingMutations();
      // Deduplicate by URL + eventId + targetEmail if applicable
      const filtered = current.filter((existing) => {
        const sameUrl = existing.url === item.url && existing.method === item.method;
        const sameEvent = existing.body.eventId && existing.body.eventId === item.body.eventId;
        const sameSinger =
          existing.body.targetEmail && existing.body.targetEmail === item.body.targetEmail;
        return !(
          sameUrl &&
          sameEvent &&
          (sameSinger || (!existing.body.targetEmail && !item.body.targetEmail))
        );
      });

      filtered.push(item);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
      notifySubscribers(filtered);
    } catch (err) {
      console.error("[Offline Queue] Failed to enqueue mutation:", err);
    }
  }

  return item;
}

export function removeMutation(id: string): void {
  if (!isBrowser()) return;
  try {
    const current = getPendingMutations();
    const updated = current.filter((m) => m.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    notifySubscribers(updated);
  } catch (err) {
    console.error("[Offline Queue] Error removing mutation:", err);
  }
}

export function clearMutationQueue(): void {
  if (!isBrowser()) return;
  try {
    localStorage.removeItem(STORAGE_KEY);
    notifySubscribers([]);
  } catch (err) {
    console.error("[Offline Queue] Error clearing queue:", err);
  }
}

async function readServerErrorReason(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string; message?: string };
    if (typeof data.error === "string" && data.error.trim()) return data.error.trim();
    if (typeof data.message === "string" && data.message.trim()) return data.message.trim();
  } catch {
    // Response may not be JSON
  }
  return fallback;
}

function appendUnprocessedItems(
  items: QueuedMutation[],
  fromIndex: number,
  target: QueuedMutation[]
): void {
  for (let j = fromIndex; j < items.length; j += 1) {
    const rest = items[j];
    if (rest) target.push(rest);
  }
}

type ItemOutcome =
  | { kind: "sent" }
  | { kind: "retry" }
  | { kind: "stop_and_retain"; error?: OfflineSyncError }
  | { kind: "discard_with_error"; error: OfflineSyncError };

async function processQueuedItem(
  item: QueuedMutation,
  fetchFn: typeof fetch
): Promise<ItemOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    let res: Response;
    try {
      res = await fetchFn(item.url, {
        method: item.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item.body),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (res.ok) {
      dispatchOutboxEvent("kantorei:outbox-synced", { item });
      return { kind: "sent" };
    }

    if (res.status === 401) {
      const reason = await readServerErrorReason(
        res,
        "Your session expired. Sign in again to finish syncing queued updates."
      );
      return {
        kind: "stop_and_retain",
        error: {
          id: item.id,
          label: item.label,
          status: 401,
          reason,
          requiresReauth: true,
          timestamp: Date.now(),
        },
      };
    }

    // Retry transient 408 Request Timeout, 429 Too Many Requests, and 5xx server errors
    if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) {
      const fallback =
        res.status === 409
          ? "This update conflicted with a newer change and could not be applied."
          : `Could not sync "${item.label}" (HTTP ${res.status}).`;
      const reason = await readServerErrorReason(res, fallback);
      console.warn(
        `[Offline Queue] Non-retryable client error for ${item.id} (${res.status}): ${reason}`
      );
      return {
        kind: "discard_with_error",
        error: {
          id: item.id,
          label: item.label,
          status: res.status,
          reason,
          requiresReauth: false,
          timestamp: Date.now(),
        },
      };
    }

    return { kind: "retry" };
  } catch {
    return { kind: "stop_and_retain" };
  }
}

let activeFlushPromise: Promise<FlushOfflineQueueResult> | null = null;

export function isOfflineQueueFlushing(): boolean {
  return activeFlushPromise !== null;
}

async function runFlush(fetchFn: typeof fetch): Promise<FlushOfflineQueueResult> {
  const items = getPendingMutations();
  if (items.length === 0) {
    return { sent: 0, remaining: 0, failed: [] };
  }

  const processedIds = new Set(items.map((item) => item.id));
  let sentCount = 0;
  const remainingFromBatch: QueuedMutation[] = [];
  const failed: OfflineSyncError[] = [];

  dispatchOutboxEvent("kantorei:outbox-sync-start", { count: items.length });

  try {
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (!item) continue;

      const outcome = await processQueuedItem(item, fetchFn);
      if (outcome.kind === "sent") {
        sentCount++;
      } else if (outcome.kind === "retry") {
        item.attempts += 1;
        remainingFromBatch.push(item);
      } else if (outcome.kind === "discard_with_error") {
        failed.push(outcome.error);
        recordSyncError(outcome.error);
      } else {
        if (outcome.error) {
          failed.push(outcome.error);
          recordSyncError(outcome.error);
        } else {
          item.attempts += 1;
        }
        remainingFromBatch.push(item);
        appendUnprocessedItems(items, i + 1, remainingFromBatch);
        break;
      }
    }

    // Merge any mutations enqueued concurrently while awaiting network responses
    const concurrentlyEnqueued = getPendingMutations().filter((m) => !processedIds.has(m.id));
    const mergedRemaining = [...remainingFromBatch, ...concurrentlyEnqueued];

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(mergedRemaining));
    } catch (err) {
      console.error("[Offline Queue] Failed to persist queue after flush:", err);
    }
    notifySubscribers(mergedRemaining);

    const result: FlushOfflineQueueResult = {
      sent: sentCount,
      remaining: mergedRemaining.length,
      failed,
    };
    dispatchOutboxEvent("kantorei:outbox-sync-end", { ...result });
    return result;
  } catch (err) {
    dispatchOutboxEvent("kantorei:outbox-sync-end", {
      sent: sentCount,
      remaining: getPendingMutations().length,
      failed,
    });
    throw err;
  }
}

export async function flushOfflineQueue(
  fetchFn: typeof fetch = fetch
): Promise<FlushOfflineQueueResult> {
  if (!isBrowser()) {
    return { sent: 0, remaining: 0, failed: [] };
  }

  if (activeFlushPromise) {
    return activeFlushPromise;
  }

  if (typeof navigator !== "undefined" && "onLine" in navigator && !navigator.onLine) {
    return { sent: 0, remaining: getPendingMutations().length, failed: [] };
  }

  const flushPromise = runFlush(fetchFn).finally(() => {
    if (activeFlushPromise === flushPromise) {
      activeFlushPromise = null;
    }
  });
  activeFlushPromise = flushPromise;
  return flushPromise;
}

// Attach automatic listener when running in the browser
if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    void flushOfflineQueue();
  });

  // Attempt initial sync when page becomes visible
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        void flushOfflineQueue();
      }
    });
  }
}
