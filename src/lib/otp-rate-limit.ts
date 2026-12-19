import { resolveCacheOrigin } from "./cache";

export const MAX_OTP_VERIFY_ATTEMPTS = 5;
export const MAX_OTP_SENDS_PER_EMAIL = 5;
const MAX_OTP_SENDS_PER_IP = 15;
const OTP_STATE_TTL_SECONDS = 60 * 10; // Match 10-minute OTP challenge expiry
const OTP_SEND_WINDOW_SECONDS = 60 * 15; // 15-minute OTP send throttle window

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

function buildOtpStateKey(key: string, locals?: App.Locals): string {
  return `${resolveCacheOrigin(locals)}/__kantorei_otp_state__/v2/${encodeURIComponent(key)}`;
}

async function readState(key: string, locals?: App.Locals): Promise<OtpAttemptState | null> {
  const now = Date.now();
  const mem = memoryAttempts.get(key);
  const validMem = mem && mem.expiresAt > now ? mem : null;
  if (mem && !validMem) {
    memoryAttempts.delete(key);
  }

  const edgeCache = getEdgeCache();
  if (edgeCache) {
    try {
      const cached = await edgeCache.match(buildOtpStateKey(key, locals));
      if (cached) {
        const parsed = (await cached.json()) as OtpAttemptState;
        if (parsed.expiresAt > now) {
          const merged: OtpAttemptState = validMem
            ? {
                count: Math.max(validMem.count, parsed.count),
                blocked: validMem.blocked || parsed.blocked,
                expiresAt: Math.max(validMem.expiresAt, parsed.expiresAt),
              }
            : parsed;
          memoryAttempts.set(key, merged);
          return merged;
        }
      }
    } catch {
      // Ignore edge cache read failures; fall back to isolate memory below
    }
  }

  return validMem;
}

async function writeState(key: string, state: OtpAttemptState, locals?: App.Locals): Promise<void> {
  memoryAttempts.set(key, state);

  // Opportunistic prune so long-lived isolates stay bounded
  if (memoryAttempts.size > 500) {
    const now = Date.now();
    for (const [k, entry] of memoryAttempts.entries()) {
      if (entry.expiresAt <= now) memoryAttempts.delete(k);
    }
  }

  const edgeCache = getEdgeCache();
  if (!edgeCache) return;

  try {
    const ttlSeconds = Math.max(1, Math.ceil((state.expiresAt - Date.now()) / 1000));
    await edgeCache.put(
      buildOtpStateKey(key, locals),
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

export async function isOtpChallengeBlocked(jti: string, locals?: App.Locals): Promise<boolean> {
  if (!jti) return false;
  const state = await readState(`verify:${jti}`, locals);
  return Boolean(state && (state.blocked || state.count >= MAX_OTP_VERIFY_ATTEMPTS));
}

export async function recordOtpVerificationFailure(
  jti: string,
  locals?: App.Locals
): Promise<{ count: number; locked: boolean }> {
  const key = `verify:${jti}`;
  const existing = await readState(key, locals);
  const count = (existing?.count ?? 0) + 1;
  const locked = count >= MAX_OTP_VERIFY_ATTEMPTS;
  await writeState(
    key,
    {
      count,
      blocked: locked,
      expiresAt: existing?.expiresAt ?? Date.now() + OTP_STATE_TTL_SECONDS * 1000,
    },
    locals
  );
  return { count, locked };
}

export async function markOtpChallengeConsumed(jti: string, locals?: App.Locals): Promise<void> {
  if (!jti) return;
  await writeState(
    `verify:${jti}`,
    {
      count: MAX_OTP_VERIFY_ATTEMPTS,
      blocked: true,
      expiresAt: Date.now() + OTP_STATE_TTL_SECONDS * 1000,
    },
    locals
  );
}

/**
 * Enforces per-email and per-IP rate limits on POST /api/auth/otp/send to prevent
 * Resend quota exhaustion and singer inbox flooding.
 */
export async function checkAndRecordOtpSendLimit(params: {
  email: string;
  clientIp?: string | null;
  locals?: App.Locals;
}): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const { email, clientIp, locals } = params;
  const now = Date.now();
  const normalizedEmail = email.trim().toLowerCase();
  const emailKey = `send-email:${normalizedEmail}`;
  const ipKey = clientIp ? `send-ip:${clientIp.trim()}` : null;

  const [emailState, ipState] = await Promise.all([
    readState(emailKey, locals),
    ipKey ? readState(ipKey, locals) : Promise.resolve(null),
  ]);

  if (emailState && emailState.count >= MAX_OTP_SENDS_PER_EMAIL) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((emailState.expiresAt - now) / 1000)),
    };
  }
  if (ipState && ipState.count >= MAX_OTP_SENDS_PER_IP) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((ipState.expiresAt - now) / 1000)),
    };
  }

  const nextEmailExpiry = emailState?.expiresAt ?? now + OTP_SEND_WINDOW_SECONDS * 1000;
  const writes: Promise<void>[] = [
    writeState(
      emailKey,
      {
        count: (emailState?.count ?? 0) + 1,
        blocked: false,
        expiresAt: nextEmailExpiry,
      },
      locals
    ),
  ];

  if (ipKey) {
    const nextIpExpiry = ipState?.expiresAt ?? now + OTP_SEND_WINDOW_SECONDS * 1000;
    writes.push(
      writeState(
        ipKey,
        {
          count: (ipState?.count ?? 0) + 1,
          blocked: false,
          expiresAt: nextIpExpiry,
        },
        locals
      )
    );
  }

  await Promise.all(writes);
  return { allowed: true, retryAfterSeconds: 0 };
}

export function resetOtpRateLimitState(): void {
  memoryAttempts.clear();
}
