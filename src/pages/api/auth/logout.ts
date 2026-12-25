import type { APIRoute } from "astro";
import { DEMO_ROLE_EMAIL_COOKIE, DEV_SIGNOUT_COOKIE, SESSION_COOKIE } from "../../../lib/auth";
import { isDevPreviewEnabled } from "../../../lib/env";

function handleSignOut(cookies: Parameters<APIRoute>[0]["cookies"], locals: App.Locals) {
  cookies.delete(SESSION_COOKIE, { path: "/" });
  cookies.delete(DEMO_ROLE_EMAIL_COOKIE, { path: "/" });
  if (isDevPreviewEnabled(locals)) {
    cookies.set(DEV_SIGNOUT_COOKIE, "1", {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
    });
  }
}

function buildLogoutRedirectResponse(): Response {
  return new Response(null, {
    status: 302,
    headers: {
      Location: "/login",
      "Clear-Site-Data": '"cache"',
      "Cache-Control": "no-store",
    },
  });
}

// POST-only to prevent cross-site GET logout CSRF (img/link prefetch traps)
export const POST: APIRoute = async ({ cookies, locals }) => {
  handleSignOut(cookies, locals);
  return buildLogoutRedirectResponse();
};
