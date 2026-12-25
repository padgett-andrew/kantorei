import type { AstroCookies } from "astro";
import { jwtVerify, SignJWT } from "jose";
import {
  canAccessPortal,
  type MemberRole,
  type SectionGroup,
  type Singer,
  type SingerStatus,
  type VoicePart,
} from "../types/portal";
import { getAuthSecret, isDevPreviewEnabled, isPublicDemoMode } from "./env";
import { getRoster } from "./providers/google/sheets-operations";

export const SESSION_COOKIE = "kantorei_session";
export const OTP_CHALLENGE_COOKIE = "kantorei_otp";
export const OAUTH_STATE_COOKIE = "kantorei_oauth_state";
export const OAUTH_VERIFIER_COOKIE = "kantorei_oauth_verifier";
export const OAUTH_NEXT_COOKIE = "kantorei_oauth_next";
export const DEV_ROLE_EMAIL_COOKIE = "kantorei_dev_email";
export const DEV_SIGNOUT_COOKIE = "kantorei_dev_signed_out";
export const DEMO_ROLE_EMAIL_COOKIE = "kantorei_demo_email";

export const PUBLIC_DEMO_PERSONAS = [
  { email: "director@example.com", label: "Artistic Director" },
  { email: "elena.rostova@example.com", label: "Section Leader" },
  { email: "claire.lindqvist@example.com", label: "Soprano 1" },
] as const;

function getSecretKey(locals?: App.Locals): Uint8Array {
  const raw = getAuthSecret(locals);
  return new TextEncoder().encode(raw);
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function generateRandomUrlSafeString(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

export interface SessionSingerClaims {
  email: string;
  name?: string;
  voicePart?: VoicePart | "";
  sectionGroup?: SectionGroup | "";
  role?: MemberRole;
  phone?: string;
  active?: boolean;
  status?: SingerStatus;
  picture?: string;
}

export async function createSessionToken(
  singerOrEmail: Singer | string,
  locals?: App.Locals,
  picture?: string
): Promise<string> {
  const isSingerObj = typeof singerOrEmail === "object" && singerOrEmail !== null;
  const email = isSingerObj ? singerOrEmail.email : singerOrEmail;
  const normalized = email.trim().toLowerCase();
  const now = Math.floor(Date.now() / 1000);
  const pic =
    picture || (isSingerObj ? singerOrEmail.picture || singerOrEmail.photoUrl : undefined);

  return new SignJWT({
    typ: "session",
    ...(isSingerObj
      ? {
          name: singerOrEmail.name,
          voicePart: singerOrEmail.voicePart,
          sectionGroup: singerOrEmail.sectionGroup,
          role: singerOrEmail.role,
          phone: singerOrEmail.phone,
          active: singerOrEmail.active,
          status: singerOrEmail.status,
        }
      : {}),
    ...(pic ? { picture: pic } : {}),
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(normalized)
    .setIssuedAt(now)
    .setExpirationTime(now + 60 * 60 * 24 * 180) // 180 days (full choral season)
    .sign(getSecretKey(locals));
}

export async function verifySessionToken(
  token: string,
  locals?: App.Locals
): Promise<SessionSingerClaims | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(locals));
    if (payload.typ !== "session" || typeof payload.sub !== "string") return null;
    return {
      email: payload.sub.trim().toLowerCase(),
      name: typeof payload.name === "string" ? payload.name : undefined,
      voicePart:
        typeof payload.voicePart === "string" ? (payload.voicePart as VoicePart) : undefined,
      sectionGroup:
        typeof payload.sectionGroup === "string"
          ? (payload.sectionGroup as SectionGroup)
          : undefined,
      role: typeof payload.role === "string" ? (payload.role as MemberRole) : undefined,
      phone: typeof payload.phone === "string" ? payload.phone : undefined,
      active: typeof payload.active === "boolean" ? payload.active : true,
      status: typeof payload.status === "string" ? (payload.status as SingerStatus) : "Active",
      picture: typeof payload.picture === "string" ? payload.picture : undefined,
    };
  } catch {
    return null;
  }
}

export function generateSixDigitCode(): string {
  const array = new Uint32Array(1);
  crypto.getRandomValues(array);
  const num = (array[0] ?? 0) % 1_000_000;
  return String(num).padStart(6, "0");
}

export function timingSafeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const bufA = encoder.encode(a);
  const bufB = encoder.encode(b);
  if (bufA.length !== bufB.length) {
    let dummy = 0;
    for (let i = 0; i < bufA.length; i++) dummy |= (bufA[i] ?? 0) ^ (bufA[i] ?? 0);
    return dummy === 1;
  }
  let diff = 0;
  for (let i = 0; i < bufA.length; i++) diff |= (bufA[i] ?? 0) ^ (bufB[i] ?? 0);
  return diff === 0;
}

export async function createOtpChallengeToken(
  email: string,
  code: string,
  locals?: App.Locals
): Promise<string> {
  const normalized = email.trim().toLowerCase();
  const digest = await sha256Hex(`${normalized}:${code}:${getAuthSecret(locals)}`);
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ typ: "otp", email: normalized, digest })
    .setProtectedHeader({ alg: "HS256" })
    .setJti(generateRandomUrlSafeString(16))
    .setIssuedAt(now)
    .setExpirationTime(now + 60 * 10)
    .sign(getSecretKey(locals));
}

export async function createDecoyOtpChallengeToken(
  email: string,
  locals?: App.Locals
): Promise<string> {
  const normalized = email.trim().toLowerCase();
  const digest = await sha256Hex(`decoy:${normalized}:${generateRandomUrlSafeString(32)}`);
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ typ: "otp", email: normalized, digest })
    .setProtectedHeader({ alg: "HS256" })
    .setJti(generateRandomUrlSafeString(16))
    .setIssuedAt(now)
    .setExpirationTime(now + 60 * 10)
    .sign(getSecretKey(locals));
}

export async function verifyOtpChallengeDetailed(params: {
  challengeToken: string;
  email: string;
  code: string;
  locals?: App.Locals;
}): Promise<{ valid: boolean; jti: string | null }> {
  const { challengeToken, email, code, locals } = params;
  const normalized = email.trim().toLowerCase();
  const cleanCode = code.replace(/\s+/g, "");

  try {
    const { payload } = await jwtVerify(challengeToken, getSecretKey(locals));
    const jti = typeof payload.jti === "string" && payload.jti ? payload.jti : null;
    if (
      payload.typ !== "otp" ||
      payload.email !== normalized ||
      typeof payload.digest !== "string"
    ) {
      return { valid: false, jti };
    }

    const expected = await sha256Hex(`${normalized}:${cleanCode}:${getAuthSecret(locals)}`);
    return { valid: timingSafeEqual(expected, payload.digest), jti };
  } catch {
    return { valid: false, jti: null };
  }
}

export async function verifyOtpChallengeToken(
  params: Parameters<typeof verifyOtpChallengeDetailed>[0]
): Promise<boolean> {
  return (await verifyOtpChallengeDetailed(params)).valid;
}

export function setSessionCookie(cookies: AstroCookies, token: string, requestUrl: URL): void {
  const isSecure = requestUrl.protocol === "https:";
  const maxAge = 60 * 60 * 24 * 180; // 180 days (full choral season so singers never get logged out mid-cycle)
  cookies.set(SESSION_COOKIE, token, {
    path: "/",
    httpOnly: true,
    secure: isSecure,
    sameSite: "lax",
    maxAge,
    expires: new Date(Date.now() + maxAge * 1000),
  });
  cookies.delete(DEV_SIGNOUT_COOKIE, { path: "/" });
}

export function matchRosterEmail(rosterEmail: string, candidateEmail: string): boolean {
  return rosterEmail.trim().toLowerCase() === candidateEmail.trim().toLowerCase();
}

async function resolvePublicDemoSinger(
  cookies: AstroCookies,
  locals?: App.Locals
): Promise<{ singer: Singer | null; isDevPreview: boolean }> {
  try {
    const roster = await getRoster(locals);
    const requestedEmail = cookies.get(DEMO_ROLE_EMAIL_COOKIE)?.value?.trim().toLowerCase();
    const isDemoExample = (s: Singer) =>
      canAccessPortal(s) && s.email.trim().toLowerCase().endsWith("@example.com");

    const demoSinger =
      (requestedEmail
        ? roster.find((s) => isDemoExample(s) && matchRosterEmail(s.email, requestedEmail))
        : undefined) ??
      roster.find((s) => isDemoExample(s) && s.role === "Admin") ??
      roster.find((s) => isDemoExample(s)) ??
      null;

    return { singer: demoSinger, isDevPreview: false };
  } catch {
    return { singer: null, isDevPreview: false };
  }
}

function buildFallbackSessionSinger(
  session: NonNullable<Awaited<ReturnType<typeof verifySessionToken>>>
): Singer {
  return {
    email: session.email,
    name: session.name || session.email.split("@")[0] || session.email,
    voicePart: session.voicePart || "",
    sectionGroup: session.sectionGroup || "",
    role: session.role || "Singer",
    phone: session.phone || "",
    active: session.active ?? true,
    status: session.status || "Active",
    ...(session.picture ? { picture: session.picture, photoUrl: session.picture } : {}),
  };
}

async function resolveSessionCookieSinger(
  sessionToken: string,
  locals?: App.Locals
): Promise<{ singer: Singer | null; isDevPreview: boolean } | null> {
  const session = await verifySessionToken(sessionToken, locals);
  if (!session) return null;

  try {
    const roster = await getRoster(locals);
    const match = roster.find((s) => matchRosterEmail(s.email, session.email));
    if (match && canAccessPortal(match)) {
      return {
        singer: {
          ...match,
          ...(session.picture ? { picture: session.picture, photoUrl: session.picture } : {}),
        },
        isDevPreview: false,
      };
    }
    // Explicitly inactive, revoked, or deleted from the Roster sheet — NEVER fall through to JWT claims
    return { singer: null, isDevPreview: false };
  } catch (rosterErr) {
    console.warn(
      `[Auth Resilience] Google Sheets roster unreachable for session ${session.email}. Serving verified session claims. Reason:`,
      rosterErr instanceof Error ? rosterErr.message : rosterErr
    );
    const fallbackSinger = buildFallbackSessionSinger(session);
    return canAccessPortal(fallbackSinger) ? { singer: fallbackSinger, isDevPreview: false } : null;
  }
}

async function resolveDevPreviewSinger(
  cookies: AstroCookies,
  locals?: App.Locals
): Promise<{ singer: Singer | null; isDevPreview: boolean } | null> {
  if (cookies.get(DEV_SIGNOUT_COOKIE)?.value === "1") return null;
  try {
    const roster = await getRoster(locals);
    const requestedDevEmail = cookies.get(DEV_ROLE_EMAIL_COOKIE)?.value?.trim().toLowerCase();
    const devSinger =
      (requestedDevEmail
        ? roster.find((s) => matchRosterEmail(s.email, requestedDevEmail) && canAccessPortal(s))
        : undefined) ??
      roster.find((s) => s.role === "Admin" && s.active) ??
      roster.find((s) => s.active) ??
      null;

    return devSinger ? { singer: devSinger, isDevPreview: true } : null;
  } catch {
    return null;
  }
}

export async function resolveAuthenticatedSinger(
  cookies: AstroCookies,
  locals?: App.Locals
): Promise<{ singer: Singer | null; isDevPreview: boolean }> {
  // Strictly isolated zero-PII public demo mode (only active when PUBLIC_DEMO_MODE="true" and zero live credentials exist)
  if (isPublicDemoMode(locals)) {
    return resolvePublicDemoSinger(cookies, locals);
  }

  const sessionToken = cookies.get(SESSION_COOKIE)?.value;
  if (sessionToken) {
    const resolved = await resolveSessionCookieSinger(sessionToken, locals);
    if (resolved) return resolved;
  }

  // Strictly honored ONLY when import.meta.env.DEV === true && DEV_PREVIEW_BYPASS === 'true'
  if (isDevPreviewEnabled(locals)) {
    const devResolved = await resolveDevPreviewSinger(cookies, locals);
    if (devResolved) return devResolved;
  }

  return { singer: null, isDevPreview: false };
}

export function hasRole(singer: Singer | undefined, allowedRoles: MemberRole[]): boolean {
  if (!singer || !canAccessPortal(singer)) return false;
  return allowedRoles.includes(singer.role);
}

/**
 * Defense-in-depth route guard: verifies an authenticated, portal-eligible singer exists on locals.
 */
export function requireSinger(locals: App.Locals): Singer | null {
  const singer = locals.singer;
  if (!singer || !canAccessPortal(singer)) return null;
  return singer;
}

/**
 * Defense-in-depth admin/leadership guard: requires an authenticated singer with one of the allowed roles.
 */
export function requireAdmin(
  locals: App.Locals,
  allowedRoles: MemberRole[] = ["Admin"]
): Singer | null {
  const singer = requireSinger(locals);
  if (!singer || !hasRole(singer, allowedRoles)) return null;
  return singer;
}

export function unauthorizedJson(message = "Authentication required."): Response {
  return new Response(JSON.stringify({ error: message }), {
    status: 401,
    headers: { "Content-Type": "application/json" },
  });
}

export function forbiddenJson(message = "Insufficient permissions."): Response {
  return new Response(JSON.stringify({ error: message }), {
    status: 403,
    headers: { "Content-Type": "application/json" },
  });
}
