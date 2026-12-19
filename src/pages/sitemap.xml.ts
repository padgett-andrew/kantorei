import type { APIRoute } from "astro";
import { getSiteUrl } from "../lib/domain/seo";
import { getTodayIso } from "../lib/domain/utils";

/**
 * Generates a clean RFC-compliant XML Sitemap containing canonical public routes
 * (omitting `#fragment` URLs, which search engines ignore or flag as duplicates).
 */
export const GET: APIRoute = async ({ locals }) => {
  const siteUrl = getSiteUrl(locals);
  const today = getTodayIso("America/Chicago");

  const publicPages = [
    { loc: `${siteUrl}/`, changefreq: "weekly", priority: "1.0", lastmod: today },
    { loc: `${siteUrl}/concerts`, changefreq: "weekly", priority: "0.9", lastmod: today },
    { loc: `${siteUrl}/auditions`, changefreq: "monthly", priority: "0.8", lastmod: today },
    { loc: `${siteUrl}/about`, changefreq: "monthly", priority: "0.8", lastmod: today },
    { loc: `${siteUrl}/media`, changefreq: "monthly", priority: "0.7", lastmod: today },
    { loc: `${siteUrl}/support`, changefreq: "monthly", priority: "0.7", lastmod: today },
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
        xsi:schemaLocation="http://www.sitemaps.org/schemas/sitemap/0.9
        http://www.sitemaps.org/schemas/sitemap/0.9/sitemap.xsd">
${publicPages
  .map(
    (page) => `  <url>
    <loc>${page.loc}</loc>
    <lastmod>${page.lastmod}</lastmod>
    <changefreq>${page.changefreq}</changefreq>
    <priority>${page.priority}</priority>
  </url>`
  )
  .join("\n")}
</urlset>`;

  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    },
  });
};
