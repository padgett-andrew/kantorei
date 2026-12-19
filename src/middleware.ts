import { defineMiddleware } from "astro:middleware";
import { hasRole, resolveAuthenticatedSinger, SESSION_COOKIE } from "./lib/auth";
import { applySecurityHeaders } from "./lib/domain/security-headers";
import { isDevPreviewEnabled } from "./lib/env";

const PUBLIC_API_PREFIXES = ["/api/auth/", "/api/webhooks/"];
const PUBLIC_API_EXACT = new Set([
  "/api/health",
  "/api/calendar.ics",
  "/api/auditions/submit",
  "/api/subscribe",
  "/api/telemetry",
]);

// Narrow CSRF exemption: signed webhooks use HMAC secrets; OAuth redirect routes are GET-only.
// POST /api/auth/logout, /api/auth/otp/send, /api/auth/otp/verify, /api/auth/dev-bypass, and /api/telemetry all enforce CSRF checks.
const CSRF_EXEMPT_EXACT = new Set(["/api/auth/google", "/api/auth/google/callback"]);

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

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname, search } = context.url;
  const isHttps =
    context.url.protocol === "https:" ||
    context.request.headers.get("x-forwarded-proto") === "https";
  context.locals.requestOrigin = context.url.origin;

  // Handle static assets quickly while ensuring immutable cache headers on hashed /_astro/* bundles
  if (
    pathname.startsWith("/_astro/") ||
    pathname.startsWith("/favicon") ||
    /\.(css|js|png|jpg|jpeg|svg|webp|ico|woff2?)$/i.test(pathname)
  ) {
    const assetResponse = await next();
    if (pathname.startsWith("/_astro/") && assetResponse.ok) {
      try {
        assetResponse.headers.set("Cache-Control", "public, max-age=31536000, immutable");
        assetResponse.headers.set("X-Content-Type-Options", "nosniff");
      } catch {
        const headers = new Headers(assetResponse.headers);
        headers.set("Cache-Control", "public, max-age=31536000, immutable");
        headers.set("X-Content-Type-Options", "nosniff");
        return new Response(assetResponse.body, {
          status: assetResponse.status,
          statusText: assetResponse.statusText,
          headers,
        });
      }
    }
    return assetResponse;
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

  // Gate all /portal routes (preserving query string across login redirect with full security headers + no-store)
  if (pathname === "/portal" || pathname.startsWith("/portal/")) {
    if (!context.locals.singer) {
      const returnTo = encodeURIComponent(`${pathname}${search}`);
      return applySecurityHeaders(context.redirect(`/login?next=${returnTo}`), isHttps, {
        cacheControl: "no-store",
      });
    }

    if (
      pathname.startsWith("/portal/admin") &&
      !hasRole(context.locals.singer, ["Section_Leader", "Admin"])
    ) {
      return applySecurityHeaders(context.redirect("/portal?error=insufficient_role"), isHttps, {
        cacheControl: "no-store",
      });
    }
  }

  // Edge CSRF Defense: Block cross-origin mutations to API endpoints (including /api/auth/logout, /api/auth/otp/*, /api/telemetry)
  const isMutatingMethod = ["POST", "PUT", "DELETE", "PATCH"].includes(context.request.method);
  const isExcludedFromCsrf =
    pathname.startsWith("/api/webhooks/") || CSRF_EXEMPT_EXACT.has(pathname);

  if (isMutatingMethod && pathname.startsWith("/api/") && !isExcludedFromCsrf) {
    const secFetchSite = context.request.headers.get("sec-fetch-site");
    if (secFetchSite === "cross-site") {
      return applySecurityHeaders(
        new Response(JSON.stringify({ error: "Cross-origin mutation forbidden." }), {
          status: 403,
          headers: { "Content-Type": "application/json" },
        }),
        isHttps,
        { cacheControl: "no-store" }
      );
    }

    const origin = context.request.headers.get("origin");
    if (origin) {
      try {
        const originUrl = new URL(origin);
        const isLocalDev =
          import.meta.env.DEV &&
          (originUrl.hostname === "localhost" || originUrl.hostname === "127.0.0.1");

        if (!isLocalDev && originUrl.host !== context.url.host) {
          return applySecurityHeaders(
            new Response(JSON.stringify({ error: "Origin mismatch forbidden." }), {
              status: 403,
              headers: { "Content-Type": "application/json" },
            }),
            isHttps,
            { cacheControl: "no-store" }
          );
        }
      } catch {
        return applySecurityHeaders(
          new Response(JSON.stringify({ error: "Invalid origin header." }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          }),
          isHttps,
          { cacheControl: "no-store" }
        );
      }
    }
  }

  const isPublicApiRoute =
    PUBLIC_API_EXACT.has(pathname) ||
    PUBLIC_API_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  // Gate protected /api routes
  if (pathname.startsWith("/api/") && !isPublicApiRoute) {
    if (!context.locals.singer) {
      return applySecurityHeaders(
        new Response(JSON.stringify({ error: "Authentication required." }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        }),
        isHttps,
        { cacheControl: "no-store" }
      );
    }
  }

  try {
    const response = await next();
    const isSensitivePage =
      pathname === "/login" || pathname === "/portal" || pathname.startsWith("/portal/");
    const contentType = response.headers.get("content-type") || "";
    const isHtml = contentType.includes("text/html");

    let cacheControl: string | undefined;
    if (isSensitivePage) {
      cacheControl = "no-store";
    } else if (isHtml && !response.headers.has("cache-control")) {
      cacheControl = context.locals.singer
        ? "private, no-store"
        : "public, max-age=0, must-revalidate";
    }

    return applySecurityHeaders(response, isHttps, { cacheControl });
  } catch (err) {
    logStructuredError("unhandled_request_error", {
      method: context.request.method,
      path: pathname,
      message: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
});
