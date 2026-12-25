import type { APIRoute } from "astro";
import { forbiddenJson, requireAdmin, requireSinger, unauthorizedJson } from "../../../lib/auth";
import { invalidateAllCaches } from "../../../lib/cache";
import { clearHealthCheckCache } from "../health";

/**
 * Admin-only endpoint to purge cached CMS, repertoire, schedule, and media snapshots
 * across isolate memory and Cloudflare edge cache (`caches.default`) immediately after
 * editing the Choir Google Sheet or uploading new Drive scores.
 */
export const POST: APIRoute = async ({ locals }) => {
  const authed = requireSinger(locals);
  if (!authed) return unauthorizedJson();

  const admin = requireAdmin(locals, ["Admin"]);
  if (!admin) {
    return forbiddenJson("Only Admins can refresh all site data caches.");
  }

  const purgedTags = await invalidateAllCaches(locals);
  clearHealthCheckCache();

  return new Response(
    JSON.stringify({
      ok: true,
      purgedCount: purgedTags.length,
      timestamp: new Date().toISOString(),
    }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    }
  );
};
