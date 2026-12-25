import { importPKCS8, SignJWT } from "jose";

/**
 * Exchanges a Google Cloud Service Account PEM key for an OAuth2 Bearer access token.
 */
export async function getGoogleServiceAccountToken({ clientEmail, privateKeyRaw, scope }) {
  const normalizedPem = privateKeyRaw.replace(/\\n/g, "\n");
  const privateKey = await importPKCS8(normalizedPem, "RS256");
  const now = Math.floor(Date.now() / 1000);

  const assertion = await new SignJWT({ scope })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(clientEmail)
    .setSubject(clientEmail)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(privateKey);

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    signal: AbortSignal.timeout(10_000),
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google token exchange failed (${res.status}): ${errText}`);
  }

  const payload = await res.json();
  return payload.access_token;
}
