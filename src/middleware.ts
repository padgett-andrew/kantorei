import { defineMiddleware } from "astro:middleware";
import { hasRole, resolveAuthenticatedSinger, SESSION_COOKIE } from "./lib/auth";
import { isDevPreviewEnabled } from "./lib/env";

const PUBLIC_API_PREFIXES = ["/api/auth/", "/api/webhooks/"];
const PUBLIC_API_EXACT = new Set([
  "/api/health",
  "/api/calendar.ics",
  "/api/auditions/submit",
  "/api/subscribe",
]);

// Narrow CSRF exemption: signed webhooks use HMAC secrets; OAuth redirect routes are GET-only.
// POST /api/auth/logout, /api/auth/otp/send, /api/auth/otp/verify, and /api/auth/dev-bypass all enforce CSRF checks.
const CSRF_EXEMPT_EXACT = new Set(["/api/auth/google", "/api/auth/google/callback"]);

const CSP_REPORT_ONLY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.instagram.com https://cdn.tickettailor.com https://www.tickettailor.com https://secure.lglforms.com https://www.youtube.com https://www.youtube-nocookie.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://www.tickettailor.com https://api.tickettailor.com https://secure.lglforms.com",
  "frame-src 'self' https://www.tickettailor.com https://buytickets.at https://secure.lglforms.com https://www.youtube.com https://www.youtube-nocookie.com https://docs.google.com https://www.instagram.com",
  "media-src 'self' blob: https:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://accounts.google.com",
  "frame-ancestors 'self'",
].join("; ");

const PERMISSIONS_POLICY = "camera=(), microphone=(), geolocation=(), payment=(), usb=()";

function logStructuredError(event: string, meta: Record<string, unknown>): void {
  console.error(
    JSON.stringify({
      level: "error",
      event,
      timestamp: new Date().toISOString(),
      ...meta,
    })
  );
}

function applySecurityHeaders(response: Response, isHttps: boolean): void {
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "SAMEORIGIN");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Permissions-Policy", PERMISSIONS_POLICY);
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  response.headers.set("Content-Security-Policy-Report-Only", CSP_REPORT_ONLY_POLICY);
  if (isHttps) {
    response.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
}

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname, search } = context.url;
  context.locals.requestOrigin = context.url.origin;

  // Skip static assets quickly
  if (
    pathname.startsWith("/_astro/") ||
    pathname.startsWith("/favicon") ||
    /\.(css|js|png|jpg|jpeg|svg|webp|ico|woff2?)$/i.test(pathname)
  ) {
    return next();
  }

  // Hydrate authenticated singer for portal/API/login routes AND any public page when a session cookie is present
  const hasSessionCookie = context.cookies.has(SESSION_COOKIE);
  const needsAuthHydration =
    pathname.startsWith("/portal") ||
    pathname.startsWith("/api/") ||
    pathname === "/login" ||
    hasSessionCookie ||
    isDevPreviewEnabled(context.locals);

  if (needsAuthHydration) {
    try {
      const { singer, isDevPreview } = await resolveAuthenticatedSinger(
        context.cookies,
        context.locals
      );
      context.locals.singer = singer ?? undefined;
      context.locals.isDevPreview = isDevPreview;
    } catch (err) {
      logStructuredError("middleware_auth_error", {
        path: pathname,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // Gate all /portal routes (preserving query string across login redirect)
  if (pathname.startsWith("/portal")) {
    if (!context.locals.singer) {
      const returnTo = encodeURIComponent(`${pathname}${search}`);
      return context.redirect(`/login?next=${returnTo}`);
    }

    if (
      pathname.startsWith("/portal/admin") &&
      !hasRole(context.locals.singer, ["Section_Leader", "Admin"])
    ) {
      return context.redirect("/portal?error=insufficient_role");
    }
  }

  // Edge CSRF Defense: Block cross-origin mutations to API endpoints (including /api/auth/logout & /api/auth/otp/*)
  const isMutatingMethod = ["POST", "PUT", "DELETE", "PATCH"].includes(context.request.method);
  const isExcludedFromCsrf =
    pathname.startsWith("/api/webhooks/") || CSRF_EXEMPT_EXACT.has(pathname);

  if (isMutatingMethod && pathname.startsWith("/api/") && !isExcludedFromCsrf) {
    const secFetchSite = context.request.headers.get("sec-fetch-site");
    if (secFetchSite === "cross-site") {
      return new Response(JSON.stringify({ error: "Cross-origin mutation forbidden." }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }

    const origin = context.request.headers.get("origin");
    if (origin) {
      try {
        const originUrl = new URL(origin);
        const isLocalDev =
          import.meta.env.DEV &&
          (originUrl.hostname === "localhost" || originUrl.hostname === "127.0.0.1");

        if (!isLocalDev && originUrl.host !== context.url.host) {
          return new Response(JSON.stringify({ error: "Origin mismatch forbidden." }), {
            status: 403,
            headers: { "Content-Type": "application/json" },
          });
        }
      } catch {
        return new Response(JSON.stringify({ error: "Invalid origin header." }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
    }
  }

  const isPublicApiRoute =
    PUBLIC_API_EXACT.has(pathname) ||
    PUBLIC_API_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  // Gate protected /api routes
  if (pathname.startsWith("/api/") && !isPublicApiRoute) {
    if (!context.locals.singer) {
      return new Response(JSON.stringify({ error: "Authentication required." }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  try {
    const response = await next();
    applySecurityHeaders(response, context.url.protocol === "https:");
    return response;
  } catch (err) {
    logStructuredError("unhandled_request_error", {
      method: context.request.method,
      path: pathname,
      message: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
});
