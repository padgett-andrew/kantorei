import { defineMiddleware } from "astro:middleware";
import { hasRole, resolveAuthenticatedSinger, SESSION_COOKIE } from "./lib/auth";
import { applySecurityHeaders } from "./lib/domain/security-headers";
import { assertPublicDemoIsolation, isDevPreviewEnabled, isPublicDemoMode } from "./lib/env";

const PUBLIC_API_PREFIXES = ["/api/auth/", "/api/webhooks/"];
const PUBLIC_API_EXACT = new Set([
  "/api/health",
  "/api/calendar.ics",
  "/api/auditions/submit",
  "/api/subscribe",
  "/api/telemetry",
]);

// Narrow CSRF exemption: signed webhooks use HMAC secrets; OAuth redirect routes are GET-only.
// POST /api/auth/logout, /api/auth/otp/send, /api/auth/otp/verify, /api/auth/dev-bypass, /api/auth/demo-persona, and /api/telemetry all enforce CSRF checks.
const CSRF_EXEMPT_EXACT = new Set(["/api/auth/google", "/api/auth/google/callback"]);

const MUTATING_METHODS = new Set(["POST", "PUT", "DELETE", "PATCH"]);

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

function jsonErrorResponse(
  error: string,
  status: number,
  isHttps: boolean,
  robotsTag?: string
): Response {
  return applySecurityHeaders(
    new Response(JSON.stringify({ error }), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
    isHttps,
    { cacheControl: "no-store", robotsTag }
  );
}

function isStaticAssetPath(pathname: string): boolean {
  return (
    pathname.startsWith("/_astro/") ||
    pathname.startsWith("/favicon") ||
    /\.(css|js|png|jpg|jpeg|svg|webp|ico|woff2?)$/i.test(pathname)
  );
}

function withImmutableAssetHeaders(pathname: string, assetResponse: Response): Response {
  if (!pathname.startsWith("/_astro/") || !assetResponse.ok) {
    return assetResponse;
  }
  try {
    assetResponse.headers.set("Cache-Control", "public, max-age=31536000, immutable");
    assetResponse.headers.set("X-Content-Type-Options", "nosniff");
    return assetResponse;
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

function checkCsrfViolation(
  request: Request,
  requestUrl: URL,
  isHttps: boolean,
  robotsTag?: string
): Response | null {
  const { pathname } = requestUrl;
  if (
    !MUTATING_METHODS.has(request.method) ||
    !pathname.startsWith("/api/") ||
    pathname.startsWith("/api/webhooks/") ||
    CSRF_EXEMPT_EXACT.has(pathname)
  ) {
    return null;
  }

  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return jsonErrorResponse("Cross-origin mutation forbidden.", 403, isHttps, robotsTag);
  }

  const origin = request.headers.get("origin");
  if (!origin) return null;

  try {
    const originUrl = new URL(origin);
    const isLocalDev =
      import.meta.env.DEV &&
      (originUrl.hostname === "localhost" || originUrl.hostname === "127.0.0.1");
    if (!isLocalDev && originUrl.host !== requestUrl.host) {
      return jsonErrorResponse("Origin mismatch forbidden.", 403, isHttps, robotsTag);
    }
    return null;
  } catch {
    return jsonErrorResponse("Invalid origin header.", 400, isHttps, robotsTag);
  }
}

function isPublicApiPath(pathname: string): boolean {
  return (
    PUBLIC_API_EXACT.has(pathname) ||
    PUBLIC_API_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  );
}

function resolveCacheControl(
  pathname: string,
  response: Response,
  isSignedIn: boolean
): string | undefined {
  if (pathname === "/login" || pathname === "/portal" || pathname.startsWith("/portal/")) {
    return "no-store";
  }
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("text/html") && !response.headers.has("cache-control")) {
    return isSignedIn ? "private, no-store" : "public, max-age=0, must-revalidate";
  }
  return undefined;
}

function shouldHydrateAuth(
  pathname: string,
  publicDemo: boolean,
  hasSessionCookie: boolean,
  locals: App.Locals
): boolean {
  return (
    publicDemo ||
    pathname.startsWith("/portal") ||
    pathname.startsWith("/api/") ||
    pathname === "/login" ||
    hasSessionCookie ||
    isDevPreviewEnabled(locals)
  );
}

function checkPortalAccessGuard(params: {
  pathname: string;
  search: string;
  locals: App.Locals;
  redirect: (path: string) => Response;
  isHttps: boolean;
  robotsTag?: string;
}): Response | null {
  const { pathname, search, locals, redirect, isHttps, robotsTag } = params;
  if (pathname !== "/portal" && !pathname.startsWith("/portal/")) {
    return null;
  }
  if (!locals.singer) {
    const returnTo = encodeURIComponent(`${pathname}${search}`);
    return applySecurityHeaders(redirect(`/login?next=${returnTo}`), isHttps, {
      cacheControl: "no-store",
      robotsTag,
    });
  }
  if (
    pathname.startsWith("/portal/admin") &&
    !hasRole(locals.singer, ["Section_Leader", "Admin"])
  ) {
    return applySecurityHeaders(redirect("/portal?error=insufficient_role"), isHttps, {
      cacheControl: "no-store",
      robotsTag,
    });
  }
  return null;
}

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname, search } = context.url;
  const isHttps =
    context.url.protocol === "https:" ||
    context.request.headers.get("x-forwarded-proto") === "https";
  context.locals.requestOrigin = context.url.origin;

  // HARD FAIL-CLOSED BOOT GUARD:
  // If PUBLIC_DEMO_MODE === "true" and ANY live credential/ID is bound, REFUSE ALL REQUESTS with HTTP 503.
  const demoIsolation = assertPublicDemoIsolation(context.locals);
  if (!demoIsolation.ok) {
    logStructuredError("public_demo_isolation_violation", {
      path: pathname,
      boundCredentialCount: demoIsolation.boundKeys.length,
      boundKeys: demoIsolation.boundKeys,
    });
    return jsonErrorResponse(
      "Service unavailable: PUBLIC_DEMO_MODE refuses requests when live credentials are bound.",
      503,
      isHttps,
      "noindex, nofollow"
    );
  }

  const publicDemo = isPublicDemoMode(context.locals);
  context.locals.isPublicDemo = publicDemo;
  const robotsTag = publicDemo ? "noindex, nofollow" : undefined;

  if (isStaticAssetPath(pathname)) {
    return withImmutableAssetHeaders(pathname, await next());
  }

  if (
    shouldHydrateAuth(pathname, publicDemo, context.cookies.has(SESSION_COOKIE), context.locals)
  ) {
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

  const portalRedirect = checkPortalAccessGuard({
    pathname,
    search,
    locals: context.locals,
    redirect: context.redirect,
    isHttps,
    robotsTag,
  });
  if (portalRedirect) return portalRedirect;

  const csrfBlocked = checkCsrfViolation(context.request, context.url, isHttps, robotsTag);
  if (csrfBlocked) return csrfBlocked;

  if (pathname.startsWith("/api/") && !isPublicApiPath(pathname) && !context.locals.singer) {
    return jsonErrorResponse("Authentication required.", 401, isHttps, robotsTag);
  }

  try {
    const response = await next();
    const cacheControl = resolveCacheControl(pathname, response, Boolean(context.locals.singer));
    return applySecurityHeaders(response, isHttps, { cacheControl, robotsTag });
  } catch (err) {
    logStructuredError("unhandled_request_error", {
      method: context.request.method,
      path: pathname,
      message: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
});
