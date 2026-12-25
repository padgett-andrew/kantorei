import { buildCacheUrl } from "./cache";

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const memoryBuckets = new Map<string, RateLimitBucket>();

function getEdgeCache(): Cache | null {
  try {
    const cachesApi = (globalThis as { caches?: { default?: Cache } }).caches;
    return cachesApi?.default ?? null;
  } catch {
    return null;
  }
}

function extractClientIp(request: Request): string {
  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return "anonymous";
}

async function hashBucketKey(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function resetPublicRateLimitState(): void {
  memoryBuckets.clear();
}

export async function checkPublicFormRateLimit(params: {
  bucket: "auditions" | "subscribe";
  request: Request;
  maxRequests: number;
  windowSeconds: number;
  locals?: App.Locals;
}): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const { bucket, request, maxRequests, windowSeconds, locals } = params;
  const clientIp = extractClientIp(request);
  const now = Date.now();
  const windowMs = windowSeconds * 1000;
  const hashed = await hashBucketKey(`${bucket}:${clientIp}`);
  const cacheUrl = `${buildCacheUrl("config", locals)}/__rl__/${bucket}/${hashed}`;
  const edgeCache = getEdgeCache();

  let current = memoryBuckets.get(cacheUrl);
  if (edgeCache) {
    try {
      const hit = await edgeCache.match(cacheUrl);
      if (hit) {
        const parsed = (await hit.json()) as RateLimitBucket;
        if (parsed.resetAt > now && (!current || parsed.count > current.count)) {
          current = parsed;
        }
      }
    } catch {
      // Fall back to isolate memory bucket
    }
  }

  if (!current || current.resetAt <= now) {
    current = { count: 0, resetAt: now + windowMs };
  }

  if (current.count >= maxRequests) {
    const retryAfterSeconds = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
    memoryBuckets.set(cacheUrl, current);
    return { allowed: false, retryAfterSeconds };
  }

  const nextBucket: RateLimitBucket = {
    count: current.count + 1,
    resetAt: current.resetAt,
  };
  memoryBuckets.set(cacheUrl, nextBucket);

  if (edgeCache) {
    const ttlSeconds = Math.max(1, Math.ceil((nextBucket.resetAt - now) / 1000));
    await edgeCache
      .put(
        cacheUrl,
        new Response(JSON.stringify(nextBucket), {
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": `max-age=${ttlSeconds}`,
          },
        })
      )
      .catch(() => undefined);
  }

  return { allowed: true, retryAfterSeconds: 0 };
}
