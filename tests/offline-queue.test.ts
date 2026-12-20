import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearMutationQueue,
  clearSyncErrors,
  enqueueOfflineMutation,
  flushOfflineQueue,
  getPendingMutations,
  getSyncErrors,
  removeMutation,
} from "../src/lib/offline-queue";

describe("offline-queue", () => {
  let store: Record<string, string> = {};

  beforeEach(() => {
    store = {};
    const mockStorage = {
      getItem: (key: string) => store[key] || null,
      setItem: (key: string, val: string) => {
        store[key] = String(val);
      },
      removeItem: (key: string) => {
        delete store[key];
      },
      clear: () => {
        store = {};
      },
      get length() {
        return Object.keys(store).length;
      },
      key: (i: number) => Object.keys(store)[i] || null,
    };

    vi.stubGlobal("localStorage", mockStorage);
    vi.stubGlobal("window", {
      dispatchEvent: vi.fn(),
      addEventListener: vi.fn(),
    });
  });

  it("enqueues an offline mutation and retrieves it", () => {
    const item = enqueueOfflineMutation({
      url: "/api/absences",
      method: "POST",
      body: { eventId: "reh-1", reason: "Running 10m late", status: "Late" },
      label: "Late notice for Rehearsal 1",
    });

    expect(item.id).toMatch(/^mut-/);
    expect(item.url).toBe("/api/absences");
    expect(item.label).toBe("Late notice for Rehearsal 1");

    const pending = getPendingMutations();
    expect(pending).toHaveLength(1);
    expect(pending[0]?.id).toBe(item.id);
  });

  it("deduplicates mutations for the same event and target", () => {
    enqueueOfflineMutation({
      url: "/api/absences",
      method: "POST",
      body: { eventId: "reh-1", reason: "Running 10m late", status: "Late" },
      label: "Initial 10m late notice",
    });

    // Singer updates their notice to 30m late
    enqueueOfflineMutation({
      url: "/api/absences",
      method: "POST",
      body: { eventId: "reh-1", reason: "Running 30m late", status: "Late" },
      label: "Updated 30m late notice",
    });

    const pending = getPendingMutations();
    expect(pending).toHaveLength(1);
    expect(pending[0]?.label).toBe("Updated 30m late notice");
    expect(pending[0]?.body.reason).toBe("Running 30m late");
  });

  it("removes specific mutations by id", () => {
    const a = enqueueOfflineMutation({
      url: "/api/absences",
      method: "POST",
      body: { eventId: "reh-1" },
      label: "Notice A",
    });
    const b = enqueueOfflineMutation({
      url: "/api/absences",
      method: "POST",
      body: { eventId: "reh-2" },
      label: "Notice B",
    });

    expect(getPendingMutations()).toHaveLength(2);
    removeMutation(a.id);

    const remaining = getPendingMutations();
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.id).toBe(b.id);
  });

  it("clears all mutations", () => {
    enqueueOfflineMutation({
      url: "/api/absences",
      body: { eventId: "reh-1" },
      label: "Notice 1",
    });
    clearMutationQueue();
    expect(getPendingMutations()).toHaveLength(0);
  });

  it("flushes pending mutations with custom fetch", async () => {
    enqueueOfflineMutation({
      url: "/api/absences",
      method: "POST",
      body: { eventId: "reh-1" },
      label: "Notice 1",
    });

    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    const result = await flushOfflineQueue(mockFetch as unknown as typeof fetch);
    expect(result.sent).toBe(1);
    expect(result.remaining).toBe(0);
    expect(getPendingMutations()).toHaveLength(0);
  });

  it("retains mutations if fetch fails with a network error", async () => {
    enqueueOfflineMutation({
      url: "/api/absences",
      method: "POST",
      body: { eventId: "reh-1" },
      label: "Notice 1",
    });

    const failingFetch = vi.fn().mockRejectedValue(new Error("Failed to fetch"));

    const result = await flushOfflineQueue(failingFetch as unknown as typeof fetch);
    expect(result.sent).toBe(0);
    expect(result.remaining).toBe(1);

    const pending = getPendingMutations();
    expect(pending).toHaveLength(1);
    expect(pending[0]?.attempts).toBe(1);
  });

  it("preserves unprocessed remaining items [i+1..n] when network fails mid-flush", async () => {
    const a = enqueueOfflineMutation({
      url: "/api/absences",
      method: "POST",
      body: { eventId: "reh-1" },
      label: "Notice 1",
    });
    const b = enqueueOfflineMutation({
      url: "/api/absences",
      method: "POST",
      body: { eventId: "reh-2" },
      label: "Notice 2",
    });
    const c = enqueueOfflineMutation({
      url: "/api/absences",
      method: "POST",
      body: { eventId: "reh-3" },
      label: "Notice 3",
    });

    const flakyFetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }))
      .mockRejectedValueOnce(new Error("Connection dropped"));

    const result = await flushOfflineQueue(flakyFetch as unknown as typeof fetch);
    expect(result.sent).toBe(1);
    expect(result.remaining).toBe(2);

    const remainingIds = getPendingMutations().map((m) => m.id);
    expect(remainingIds).not.toContain(a.id);
    expect(remainingIds).toEqual([b.id, c.id]);
  });

  it("surfaces 401 session expiry while retaining queued items and surfaces 409 conflicts", async () => {
    clearSyncErrors();
    const first = enqueueOfflineMutation({
      url: "/api/snacks",
      method: "POST",
      body: { eventId: "reh-1", slot: 1 },
      label: "Claim Snack Slot 1",
    });
    const second = enqueueOfflineMutation({
      url: "/api/absences",
      method: "POST",
      body: { eventId: "reh-2" },
      label: "Late Notice",
    });

    const conflictThenUnauthFetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "Slot 1 was just claimed by Elena." }), {
          status: 409,
          headers: { "Content-Type": "application/json" },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "Authentication required." }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        })
      );

    const result = await flushOfflineQueue(conflictThenUnauthFetch as unknown as typeof fetch);
    expect(result.sent).toBe(0);
    expect(result.remaining).toBe(1);
    expect(result.failed).toHaveLength(2);
    expect(result.failed[0]?.status).toBe(409);
    expect(result.failed[0]?.reason).toContain("claimed by Elena");
    expect(result.failed[1]?.status).toBe(401);
    expect(result.failed[1]?.requiresReauth).toBe(true);

    // 409 item removed; 401 item retained for retry after sign-in
    const remainingIds = getPendingMutations().map((m) => m.id);
    expect(remainingIds).not.toContain(first.id);
    expect(remainingIds).toEqual([second.id]);
    expect(getSyncErrors().length).toBe(2);
  });

  it("retries HTTP 429 Too Many Requests instead of discarding the mutation", async () => {
    clearSyncErrors();
    const item = enqueueOfflineMutation({
      url: "/api/absences",
      method: "POST",
      body: { eventId: "reh-429" },
      label: "Rate limited notice",
    });

    const throttledFetch = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "Slow down" }), {
        status: 429,
        headers: { "Content-Type": "application/json" },
      })
    );

    const result = await flushOfflineQueue(throttledFetch as unknown as typeof fetch);
    expect(result.sent).toBe(0);
    expect(result.remaining).toBe(1);
    expect(result.failed).toHaveLength(0);

    const pending = getPendingMutations();
    expect(pending).toHaveLength(1);
    expect(pending[0]?.id).toBe(item.id);
    expect(pending[0]?.attempts).toBe(1);
  });

  it("preserves concurrently enqueued mutations and shares the active flush promise", async () => {
    const first = enqueueOfflineMutation({
      url: "/api/absences",
      method: "POST",
      body: { eventId: "reh-1" },
      label: "First notice",
    });

    let resolveFetch: ((res: Response) => void) | undefined;
    const slowFetch = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        })
    );

    // First caller starts flush; second caller (e.g. OfflineStatusBanner) joins the SAME in-flight promise
    const p1 = flushOfflineQueue(slowFetch as unknown as typeof fetch);
    const p2 = flushOfflineQueue(slowFetch as unknown as typeof fetch);

    // Enqueue a brand-new mutation while the first request is still in flight
    const midFlight = enqueueOfflineMutation({
      url: "/api/snacks",
      method: "POST",
      body: { eventId: "reh-2", slot: 2 },
      label: "Mid-flush snack claim",
    });

    resolveFetch?.(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const [r1, r2] = await Promise.all([p1, p2]);

    expect(slowFetch).toHaveBeenCalledTimes(1);
    expect(r1).toEqual(r2);
    expect(r1.sent).toBe(1);
    expect(r1.remaining).toBe(1);

    const pendingIds = getPendingMutations().map((m) => m.id);
    expect(pendingIds).not.toContain(first.id);
    expect(pendingIds).toEqual([midFlight.id]);
  });
});
