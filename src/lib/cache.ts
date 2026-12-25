import { getEnv } from "./env";

export type CacheTag =
  | "roster"
  | "schedule:gcal"
  | "schedule:sheet"
  | "absences"
  | "concerts"
  | "tickettailor_events"
  | "youtube_media"
  | "instagram_media"
  | "media"
  | "config"
  | "board"
  | "leadership"
  | "giving_tiers"
  | "music"
  | "seating_charts"
  | `repertoire-doc:${string}`
  | "handbook"
  | "strategic-plan"
  | "messages";

type WaitUntilFn = (promise: Promise<unknown>) => void;

export interface CacheFetchOptions {
  locals?: App.Locals;
  origin?: string;
  swrSeconds?: number;
  waitUntil?: WaitUntilFn;
}

interface CacheEnvelope<T> {
  __kantoreiCache: 1;
  data: T;
  fetchedAt: number;
  freshUntil: number;
  staleUntil: number;
}

interface MemoryCacheEntry {
  dataJson: string;
  fetchedAt: number;
  freshUntil: number;
  staleUntil: number;
}

interface FetchCtx<T> {
  key: string;
  tag: CacheTag;
  ttlMs: number;
  swrMs: number;
  edgeCache: Cache | null;
  waitUntil?: WaitUntilFn;
  fetcher: () => Promise<T>;
  staleFallbackJson?: string;
}

const EDGE_FRESH_HEADER = "X-Cache-Fresh-Until";
const EDGE_STALE_HEADER = "X-Cache-Stale-Until";
const DEFAULT_SWR_SECONDS = 86_400;

const memoryCache = new Map<string, MemoryCacheEntry>();
const persistentMemoryCache = new Map<string, string>();
const inFlight = new Map<string, Promise<string>>();
const keyGenerations = new Map<string, number>();
let globalCacheGeneration = 0;

function getKeyGeneration(key: string): string {
  return `${globalCacheGeneration}:${keyGenerations.get(key) ?? 0}`;
}

function bumpKeyGeneration(key: string): void {
  keyGenerations.set(key, (keyGenerations.get(key) ?? 0) + 1);
}

function normalizeOrigin(raw?: string | null): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.origin : null;
  } catch {
    return null;
  }
}

function isCacheOptions(
  input?: string | App.Locals | CacheFetchOptions
): input is CacheFetchOptions {
  return (
    typeof input === "object" &&
    input !== null &&
    ("locals" in input || "origin" in input || "swrSeconds" in input || "waitUntil" in input)
  );
}

function bindWaitUntil(locals?: App.Locals): WaitUntilFn | undefined {
  const ctx = locals?.cfContext;
  return ctx && typeof ctx.waitUntil === "function" ? ctx.waitUntil.bind(ctx) : undefined;
}

function resolveOptions(input?: string | App.Locals | CacheFetchOptions) {
  if (typeof input === "string") {
    return {
      explicitOrigin: input,
      locals: undefined,
      swrSeconds: DEFAULT_SWR_SECONDS,
      waitUntil: undefined,
    };
  }
  if (isCacheOptions(input)) {
    return {
      explicitOrigin: input.origin,
      locals: input.locals,
      swrSeconds: input.swrSeconds ?? DEFAULT_SWR_SECONDS,
      waitUntil: input.waitUntil ?? bindWaitUntil(input.locals),
    };
  }
  return {
    explicitOrigin: undefined,
    locals: input,
    swrSeconds: DEFAULT_SWR_SECONDS,
    waitUntil: bindWaitUntil(input),
  };
}

export function resolveCacheOrigin(originOrLocals?: string | App.Locals): string {
  const explicit = typeof originOrLocals === "string" ? originOrLocals : undefined;
  const locals = typeof originOrLocals === "object" ? originOrLocals : undefined;
  // Prefer canonical PUBLIC_SITE_URL when configured so apex/www/preview hosts share one invalidation key;
  // fall back to per-request locals.requestOrigin when PUBLIC_SITE_URL is unset.
  return (
    normalizeOrigin(explicit) ||
    normalizeOrigin(getEnv("PUBLIC_SITE_URL", locals)) ||
    normalizeOrigin(locals?.requestOrigin) ||
    "https://kantoreimn.org"
  );
}

export function buildCacheUrl(tag: CacheTag, originOrLocals?: string | App.Locals): string {
  return `${resolveCacheOrigin(originOrLocals)}/__kantorei_cache__/v5/${encodeURIComponent(tag)}`;
}

function getEdgeCache(): Cache | null {
  try {
    if (typeof caches !== "undefined" && "default" in caches) {
      return (caches as unknown as { default: Cache }).default;
    }
  } catch {
    // Non-worker runtime
  }
  return null;
}

function isCacheEnvelope<T>(value: unknown): value is CacheEnvelope<T> {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as Record<string, unknown>).__kantoreiCache === 1 &&
    "data" in value &&
    typeof (value as Record<string, unknown>).fetchedAt === "number"
  );
}

function writeEdgeEnvelope<T>(
  edgeCache: Cache | null,
  key: string,
  envelope: CacheEnvelope<T>,
  waitUntil?: WaitUntilFn
): void {
  if (!edgeCache) return;
  const maxAgeSec = Math.max(1, Math.ceil((envelope.staleUntil - Date.now()) / 1000));
  const response = new Response(JSON.stringify(envelope), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": `public, max-age=${maxAgeSec}`,
      [EDGE_FRESH_HEADER]: String(envelope.freshUntil),
      [EDGE_STALE_HEADER]: String(envelope.staleUntil),
    },
  });
  const putPromise = edgeCache.put(key, response).catch(() => undefined);
  if (waitUntil) waitUntil(putPromise);
  else void putPromise;
}

async function readEdgeEnvelope<T>(
  edgeCache: Cache,
  key: string,
  fallbackTtlMs: number,
  fallbackSwrMs: number
): Promise<CacheEnvelope<T> | null> {
  try {
    const matched = await edgeCache.match(key);
    if (!matched) return null;
    const parsed: unknown = JSON.parse(await matched.text());
    if (isCacheEnvelope<T>(parsed)) {
      const freshUntil =
        Number.isFinite(parsed.freshUntil) && parsed.freshUntil > 0
          ? parsed.freshUntil
          : Number(matched.headers.get(EDGE_FRESH_HEADER) ?? 0) || parsed.fetchedAt + fallbackTtlMs;
      const staleUntil =
        Number.isFinite(parsed.staleUntil) && parsed.staleUntil > 0
          ? parsed.staleUntil
          : Number(matched.headers.get(EDGE_STALE_HEADER) ?? 0) || freshUntil + fallbackSwrMs;
      return {
        __kantoreiCache: 1,
        data: parsed.data,
        fetchedAt: parsed.fetchedAt,
        freshUntil,
        staleUntil,
      };
    }
    const now = Date.now();
    return {
      __kantoreiCache: 1,
      data: parsed as T,
      fetchedAt: now,
      freshUntil: now + fallbackTtlMs,
      staleUntil: now + fallbackTtlMs + fallbackSwrMs,
    };
  } catch {
    return null;
  }
}

function startDedupedFetch<T>(ctx: FetchCtx<T>): Promise<T> {
  const gen = getKeyGeneration(ctx.key);
  const jsonPromise: Promise<string> = (async () => {
    try {
      const freshData = await ctx.fetcher();
      const dataJson = JSON.stringify(freshData);
      if (getKeyGeneration(ctx.key) === gen) {
        const now = Date.now();
        const freshUntil = now + ctx.ttlMs;
        const staleUntil = freshUntil + ctx.swrMs;
        memoryCache.set(ctx.key, { dataJson, fetchedAt: now, freshUntil, staleUntil });
        persistentMemoryCache.set(ctx.key, dataJson);
        writeEdgeEnvelope(
          ctx.edgeCache,
          ctx.key,
          { __kantoreiCache: 1, data: freshData, fetchedAt: now, freshUntil, staleUntil },
          ctx.waitUntil
        );
      }
      return dataJson;
    } catch (err) {
      const fallbackJson = ctx.staleFallbackJson ?? persistentMemoryCache.get(ctx.key);
      if (fallbackJson !== undefined) {
        console.warn(
          `[Cache Resilience] Fetch failed for tag "${ctx.tag}". Serving stale cached data. Reason:`,
          err instanceof Error ? err.message : err
        );
        return fallbackJson;
      }
      throw err;
    }
  })();

  inFlight.set(ctx.key, jsonPromise);
  const cleanup = () => {
    if (inFlight.get(ctx.key) === jsonPromise) inFlight.delete(ctx.key);
  };
  void jsonPromise.then(cleanup, cleanup);
  return jsonPromise.then((dataJson) => JSON.parse(dataJson) as T);
}

function triggerBackgroundRefresh<T>(ctx: FetchCtx<T>): void {
  if (inFlight.has(ctx.key)) return;
  const refresh = startDedupedFetch(ctx).catch(() => undefined);
  ctx.waitUntil?.(refresh);
}

export async function cachedFetchJson<T>(
  tag: CacheTag,
  ttlSeconds: number,
  fetcher: () => Promise<T>,
  originOrOptions?: string | App.Locals | CacheFetchOptions
): Promise<T> {
  const resolved = resolveOptions(originOrOptions);
  const key = buildCacheUrl(tag, resolved.explicitOrigin ?? resolved.locals);
  const now = Date.now();
  const ttlMs = Math.max(
    1000,
    (import.meta.env.DEV ? Math.min(ttlSeconds, 10) : ttlSeconds) * 1000
  );
  const swrMs = Math.max(0, resolved.swrSeconds * 1000);
  const edgeCache = getEdgeCache();
  const baseCtx: FetchCtx<T> = {
    key,
    tag,
    ttlMs,
    swrMs,
    edgeCache,
    waitUntil: resolved.waitUntil,
    fetcher,
  };

  // 1. In-memory SWR check
  const memHit = memoryCache.get(key);
  if (memHit) {
    if (now < memHit.freshUntil) return JSON.parse(memHit.dataJson) as T;
    if (now < memHit.staleUntil) {
      triggerBackgroundRefresh({ ...baseCtx, staleFallbackJson: memHit.dataJson });
      return JSON.parse(memHit.dataJson) as T;
    }
  }

  // 2. In-flight request deduplication (clone parsed JSON per waiter to prevent shared-mutation bugs)
  const pending = inFlight.get(key);
  if (pending) return JSON.parse(await pending) as T;

  // 3. Cloudflare caches.default SWR envelope read (guarded by per-key generation across await)
  let staleEdgeFallbackJson: string | undefined;
  if (edgeCache) {
    const edgeGen = getKeyGeneration(key);
    const env = await readEdgeEnvelope<T>(edgeCache, key, ttlMs, swrMs);
    if (env && getKeyGeneration(key) === edgeGen) {
      const dataJson = JSON.stringify(env.data);
      persistentMemoryCache.set(key, dataJson);
      staleEdgeFallbackJson = dataJson;

      if (now < env.freshUntil || now < env.staleUntil) {
        memoryCache.set(key, {
          dataJson,
          fetchedAt: env.fetchedAt,
          freshUntil: env.freshUntil,
          staleUntil: env.staleUntil,
        });
        if (now >= env.freshUntil) {
          triggerBackgroundRefresh({ ...baseCtx, staleFallbackJson: dataJson });
        }
        return JSON.parse(dataJson) as T;
      }
    }

    const racedPending = inFlight.get(key);
    if (racedPending) return JSON.parse(await racedPending) as T;
  }

  return startDedupedFetch({
    ...baseCtx,
    staleFallbackJson: memHit?.dataJson ?? staleEdgeFallbackJson,
  });
}

export async function invalidateCacheTag(
  tag: CacheTag,
  originOrLocals?: string | App.Locals
): Promise<void> {
  const key = buildCacheUrl(tag, originOrLocals);
  bumpKeyGeneration(key);
  memoryCache.delete(key);
  persistentMemoryCache.delete(key);
  inFlight.delete(key);

  const edgeCache = getEdgeCache();
  if (edgeCache) {
    await edgeCache.delete(key).catch(() => undefined);
  }
}

const ALL_STATIC_CACHE_TAGS: readonly CacheTag[] = [
  "roster",
  "schedule:gcal",
  "schedule:sheet",
  "absences",
  "concerts",
  "tickettailor_events",
  "youtube_media",
  "instagram_media",
  "media",
  "config",
  "board",
  "leadership",
  "giving_tiers",
  "music",
  "seating_charts",
  "handbook",
  "strategic-plan",
  "messages",
];

export async function invalidateAllCaches(
  originOrLocals?: string | App.Locals
): Promise<readonly CacheTag[]> {
  clearMemoryCache();
  const edgeCache = getEdgeCache();
  if (edgeCache) {
    await Promise.all(
      ALL_STATIC_CACHE_TAGS.map((tag) =>
        edgeCache.delete(buildCacheUrl(tag, originOrLocals)).catch(() => undefined)
      )
    );
  }
  return ALL_STATIC_CACHE_TAGS;
}

export function clearMemoryCache(): void {
  globalCacheGeneration += 1;
  keyGenerations.clear();
  memoryCache.clear();
  persistentMemoryCache.clear();
  inFlight.clear();
}
