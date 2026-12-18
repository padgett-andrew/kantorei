import { createRemoteJWKSet, jwtVerify } from "jose";
import { getEnv } from "../../env";

const GOOGLE_JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function computeS256CodeChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return base64UrlEncode(new Uint8Array(digest));
}

export function getGoogleOAuthConfig(
  requestUrl: URL,
  locals?: App.Locals
): { clientId: string; clientSecret: string; redirectUri: string } | null {
  const clientId = getEnv("GOOGLE_OAUTH_CLIENT_ID", locals);
  const clientSecret = getEnv("GOOGLE_OAUTH_CLIENT_SECRET", locals);
  if (!clientId || !clientSecret || clientId.includes("your-google-oauth")) {
    return null;
  }
  const configuredSite = getEnv("PUBLIC_SITE_URL", locals).trim();
  const isLocalConfigured = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(configuredSite);
  const isLocalRequest = requestUrl.hostname === "localhost" || requestUrl.hostname === "127.0.0.1";
  const siteBase =
    configuredSite && (!isLocalConfigured || isLocalRequest) ? configuredSite : requestUrl.origin;
  const redirectUri = `${siteBase.replace(/\/$/, "")}/api/auth/google/callback`;
  return { clientId, clientSecret, redirectUri };
}

export async function buildGoogleAuthorizationUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeVerifier: string;
}): Promise<string> {
  const codeChallenge = await computeS256CodeChallenge(params.codeVerifier);
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", params.clientId);
  authUrl.searchParams.set("redirect_uri", params.redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", params.state);
  authUrl.searchParams.set("code_challenge", codeChallenge);
  authUrl.searchParams.set("code_challenge_method", "S256");
  authUrl.searchParams.set("prompt", "select_account");
  return authUrl.toString();
}

export async function exchangeGoogleCodeForVerifiedEmail(params: {
  code: string;
  codeVerifier: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}): Promise<{ email?: string; emailVerified?: boolean; picture?: string }> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: params.code,
      code_verifier: params.codeVerifier,
      client_id: params.clientId,
      client_secret: params.clientSecret,
      redirect_uri: params.redirectUri,
      grant_type: "authorization_code",
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google token exchange failed (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { id_token?: string };
  if (!data.id_token) {
    throw new Error("Missing id_token in Google OAuth response.");
  }

  const { payload } = await jwtVerify(data.id_token, GOOGLE_JWKS, {
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    audience: params.clientId,
  });

  return {
    email: typeof payload.email === "string" ? payload.email.trim().toLowerCase() : undefined,
    emailVerified: Boolean(payload.email_verified),
    picture: typeof payload.picture === "string" ? payload.picture : undefined,
  };
}
