import { resolveCacheOrigin } from "./cache";

export const MAX_OTP_VERIFY_ATTEMPTS = 5;
const OTP_STATE_TTL_SECONDS = 60 * 10; // Match 10-minute OTP challenge expiry

interface OtpAttemptState {
  count: number;
  blocked: boolean;
  expiresAt: number;
}

const memoryAttempts = new Map<string, OtpAttemptState>();

function getEdgeCache(): Cache | null {
  try {
    if (typeof caches !== "undefined" && "default" in caches) {
      return (caches as unknown as { default: Cache }).default;
    }
  } catch {
    // Fallback to isolate memory in non-worker runtimes
  }
  return null;
}

function buildOtpStateKey(jti: string): string {
  return `${resolveCacheOrigin()}/__kantorei_otp_state__/v1/${encodeURIComponent(jti)}`;
}

async function readState(jti: string): Promise<OtpAttemptState | null> {
  const now = Date.now();
  const mem = memoryAttempts.get(jti);
  if (mem) {
    if (mem.expiresAt > now) return mem;
    memoryAttempts.delete(jti);
  }

  const edgeCache = getEdgeCache();
  if (!edgeCache) return null;

  try {
    const cached = await edgeCache.match(buildOtpStateKey(jti));
    if (!cached) return null;
    const parsed = (await cached.json()) as OtpAttemptState;
    if (parsed.expiresAt > now) {
      memoryAttempts.set(jti, parsed);
      return parsed;
    }
  } catch {
    // Ignore edge cache read failures
  }
  return null;
}

async function writeState(jti: string, state: OtpAttemptState): Promise<void> {
  memoryAttempts.set(jti, state);

  // Opportunistic prune so long-lived isolates stay bounded
  if (memoryAttempts.size > 500) {
    const now = Date.now();
    for (const [key, entry] of memoryAttempts.entries()) {
      if (entry.expiresAt <= now) memoryAttempts.delete(key);
    }
  }

  const edgeCache = getEdgeCache();
  if (!edgeCache) return;

  try {
    const ttlSeconds = Math.max(1, Math.ceil((state.expiresAt - Date.now()) / 1000));
    await edgeCache.put(
      buildOtpStateKey(jti),
      new Response(JSON.stringify(state), {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": `public, max-age=${ttlSeconds}`,
        },
      })
    );
  } catch {
    // Ignore edge cache write failures
  }
}

export async function isOtpChallengeBlocked(jti: string): Promise<boolean> {
  if (!jti) return false;
  const state = await readState(jti);
  return Boolean(state && (state.blocked || state.count >= MAX_OTP_VERIFY_ATTEMPTS));
}

export async function recordOtpVerificationFailure(
  jti: string
): Promise<{ count: number; locked: boolean }> {
  const existing = await readState(jti);
  const count = (existing?.count ?? 0) + 1;
  const locked = count >= MAX_OTP_VERIFY_ATTEMPTS;
  await writeState(jti, {
    count,
    blocked: locked,
    expiresAt: existing?.expiresAt ?? Date.now() + OTP_STATE_TTL_SECONDS * 1000,
  });
  return { count, locked };
}

export async function markOtpChallengeConsumed(jti: string): Promise<void> {
  if (!jti) return;
  await writeState(jti, {
    count: MAX_OTP_VERIFY_ATTEMPTS,
    blocked: true,
    expiresAt: Date.now() + OTP_STATE_TTL_SECONDS * 1000,
  });
}

export function resetOtpRateLimitState(): void {
  memoryAttempts.clear();
}
