#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

function loadDotEnv() {
  const envPath = path.resolve(process.cwd(), ".env");
  const map = {};
  if (!fs.existsSync(envPath)) return map;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    map[key] = val;
  }
  return map;
}

const dotEnv = loadDotEnv();
const env = { ...dotEnv, ...process.env };
const args = new Set(process.argv.slice(2));

const token = (env.INSTAGRAM_ACCESS_TOKEN || "").trim();
const userId = (env.INSTAGRAM_USER_ID || "").trim();

console.log("\n======================================================");
console.log(" 📸  KANTOREI OFFICIAL INSTAGRAM API VERIFIER");
console.log("======================================================\n");

if (!token || token === "DEMO") {
  console.log("❌ INSTAGRAM_ACCESS_TOKEN is unset or DEMO.");
  console.log("   Set INSTAGRAM_ACCESS_TOKEN in .env (or Doppler) and retry.\n");
  process.exit(1);
}

const isInstagramLoginToken = /^IG/i.test(token);
if (!isInstagramLoginToken && !userId) {
  console.log(
    "⚠️  Token does not start with 'IG' (looks like a Facebook Graph / System User token)"
  );
  console.log("   but INSTAGRAM_USER_ID is empty. Set INSTAGRAM_USER_ID for graph.facebook.com.\n");
}

if (args.has("--refresh")) {
  if (!isInstagramLoginToken) {
    console.log(
      "ℹ️  --refresh only applies to 60-day Instagram Login tokens (graph.instagram.com)."
    );
    console.log(
      "   Meta Business Manager System User tokens do not expire and do not need refreshing.\n"
    );
    process.exit(0);
  }
  const refreshUrl = new URL("https://graph.instagram.com/refresh_access_token");
  refreshUrl.searchParams.set("grant_type", "ig_refresh_token");
  refreshUrl.searchParams.set("access_token", token);
  const res = await fetch(refreshUrl.toString(), { headers: { Accept: "application/json" } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.log(
      `❌ Token refresh failed (HTTP ${res.status}): ${body?.error?.message || "Unknown error"}\n`
    );
    process.exit(1);
  }
  const days = body.expires_in ? Math.round(body.expires_in / 86400) : 60;
  console.log(`✅ Token refreshed successfully! Valid for ~${days} days.`);
  console.log("   Update INSTAGRAM_ACCESS_TOKEN in Doppler / Cloudflare Worker secrets:\n");
  console.log(`   ${body.access_token}\n`);
  process.exit(0);
}

const useFacebookGraph = Boolean(userId && !isInstagramLoginToken);
const baseUrl = useFacebookGraph
  ? `https://graph.facebook.com/v22.0/${encodeURIComponent(userId)}`
  : `https://graph.instagram.com/${userId ? encodeURIComponent(userId) : "me"}`;

console.log(
  `🔑 Testing ${useFacebookGraph ? "Instagram Graph API (graph.facebook.com)" : "Instagram API with Instagram Login (graph.instagram.com)"}...`
);

try {
  const profileUrl = new URL(baseUrl);
  profileUrl.searchParams.set("fields", "id,username");
  profileUrl.searchParams.set("access_token", token);

  const profileRes = await fetch(profileUrl.toString(), {
    headers: { Accept: "application/json" },
  });
  const profileBody = await profileRes.json().catch(() => ({}));
  if (!profileRes.ok) {
    console.log(
      `❌ Profile check failed (HTTP ${profileRes.status}): ${profileBody?.error?.message || "Invalid token"}\n`
    );
    process.exit(1);
  }

  console.log(
    `✅ Connected account: @${profileBody.username || "unknown"} (ID: ${profileBody.id})`
  );

  const mediaUrl = new URL(`${baseUrl}/media`);
  mediaUrl.searchParams.set(
    "fields",
    "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp"
  );
  mediaUrl.searchParams.set("limit", "6");
  mediaUrl.searchParams.set("access_token", token);

  const mediaRes = await fetch(mediaUrl.toString(), { headers: { Accept: "application/json" } });
  const mediaBody = await mediaRes.json().catch(() => ({}));
  if (!mediaRes.ok) {
    console.log(
      `❌ Media fetch failed (HTTP ${mediaRes.status}): ${mediaBody?.error?.message || "Check permissions"}\n`
    );
    process.exit(1);
  }

  const posts = Array.isArray(mediaBody.data) ? mediaBody.data : [];
  console.log(`🖼️  Latest posts fetched: ${posts.length}\n`);
  for (const post of posts) {
    const date = post.timestamp ? new Date(post.timestamp).toISOString().slice(0, 10) : "unknown";
    const hasImg = Boolean(post.media_type === "VIDEO" ? post.thumbnail_url : post.media_url);
    console.log(
      `   • [${date}] ${post.media_type || "POST"} (${hasImg ? "thumb ok" : "no thumb"}) ${post.permalink || ""}`
    );
  }

  console.log("\n======================================================");
  console.log("🎉 OFFICIAL INSTAGRAM API IS READY FOR KANTOREI!");
  console.log("======================================================\n");
} catch (err) {
  console.error("❌ Connection error:", err instanceof Error ? err.message : err);
  process.exit(1);
}
