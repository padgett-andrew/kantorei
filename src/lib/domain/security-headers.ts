const BASE_CSP_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://cdn.tickettailor.com https://www.tickettailor.com https://secure.lglforms.com https://www.youtube.com https://www.youtube-nocookie.com",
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
];

export const PERMISSIONS_POLICY =
  'camera=(), microphone=(), geolocation=(), payment=(self "https://www.tickettailor.com" "https://buytickets.at" "https://secure.lglforms.com"), usb=()';

export function buildContentSecurityPolicy(isHttps: boolean): string {
  return isHttps
    ? [...BASE_CSP_DIRECTIVES, "upgrade-insecure-requests"].join("; ")
    : BASE_CSP_DIRECTIVES.join("; ");
}

export function applySecurityHeaders(
  response: Response,
  isHttps: boolean,
  options?: { cacheControl?: string; robotsTag?: string }
): Response {
  const apply = (headers: Headers) => {
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("X-Frame-Options", "SAMEORIGIN");
    headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    headers.set("Permissions-Policy", PERMISSIONS_POLICY);
    headers.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    headers.set("Content-Security-Policy", buildContentSecurityPolicy(isHttps));
    if (isHttps) {
      headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    if (options?.cacheControl) {
      headers.set("Cache-Control", options.cacheControl);
    }
    if (options?.robotsTag) {
      headers.set("X-Robots-Tag", options.robotsTag);
    }
  };

  try {
    apply(response.headers);
    return response;
  } catch {
    const clonedHeaders = new Headers(response.headers);
    apply(clonedHeaders);
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: clonedHeaders,
    });
  }
}
