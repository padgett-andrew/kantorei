import fs from "node:fs";
import path from "node:path";

const SECRET_KEY_PATTERN = /(secret|token|password|private|api[_-]?key|webhook)/i;

/** @param {string[][]} [rows] @returns {Record<string, string>} */
export function parseConfigMap(rows = []) {
  /** @type {Record<string, string>} */
  const config = {};
  for (let i = 1; i < rows.length; i += 1) {
    const key = String(rows[i]?.[0] ?? "").trim();
    if (!key || SECRET_KEY_PATTERN.test(key)) continue;
    config[key] = String(rows[i]?.[1] ?? "").trim();
  }
  return config;
}

/** @param {string} text @param {Record<string, string>} [config] */
export function interpolateConfigText(text, config = {}) {
  const raw = String(text ?? "");
  if (!raw.includes("{")) return raw;
  const phone = config.Contact_Phone || "";
  const tokens = {
    "{Choir_Name}": config.Choir_Name || "Kantorei",
    "{Contact_Email}": config.Contact_Email || "",
    "{Contact_Phone}": phone,
    "{Contact_Phone_Clean}": phone.replace(/[^0-9+]/g, ""),
    "{Contact_Address}": config.Contact_Address || "",
    "{Conductor_Name}": config.Conductor_Name || "",
    "{Conductor_Email}": config.Conductor_Email || "",
    "{Manager_Email}": config.Manager_Email || "",
  };
  let output = raw;
  for (const [token, replacement] of Object.entries(tokens)) {
    if (replacement) output = output.replaceAll(token, replacement);
  }
  return output;
}

/** @param {unknown} value */
export function csvEscape(value) {
  const str = String(value ?? "")
    .replace(/\r?\n/g, " ")
    .trim();
  const safe = str.startsWith("=") ? `'${str}` : str;
  if (/[",]/.test(safe)) return `"${safe.replaceAll('"', '""')}"`;
  return safe;
}

function rowsToObjects(rows = []) {
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => String(h ?? "").trim());
  return rows.slice(1).map((row) => {
    const obj = {};
    for (let i = 0; i < headers.length; i += 1) {
      if (headers[i]) obj[headers[i]] = String(row?.[i] ?? "").trim();
    }
    return obj;
  });
}

function isTruthyActive(value) {
  const norm = String(value ?? "")
    .trim()
    .toLowerCase();
  return norm === "" || norm === "true" || norm === "active" || norm === "yes";
}

function renderKeyBlock(config, keys) {
  const lines = [];
  for (const key of keys) {
    const val = interpolateConfigText(config[key] || "", config);
    if (val) lines.push(`- **${key}:** ${val}`);
  }
  return lines.length > 0 ? lines.join("\n") : "_(No custom values set in Config tab.)_";
}

function renderConcertsSection(concerts) {
  const visible = concerts.filter((c) => c.Title && c.Status?.toLowerCase() !== "draft");
  if (visible.length === 0) return "_(No published concerts found.)_";
  return visible
    .map((c) => {
      const venue = `${c.Venue_Name || "TBA"}${c.Venue_Address ? ` — ${c.Venue_Address}` : ""}`;
      return [
        `### ${c.Title} (${c.Status || "Upcoming"})`,
        `- **Slug:** \`${c.Concert_Slug || ""}\``,
        `- **Dates:** ${c.Dates_Display || "TBA"}`,
        `- **Venue:** ${venue}`,
        `- **Ticket Tailor / Box Office:** ${c.TT_Event_Series_ID || "TBA"}`,
        c.Box_Office_Note ? `- **Box Office Note:** ${c.Box_Office_Note}` : "",
        c.Hero_Image_URL ? `- **Hero Image:** ${c.Hero_Image_URL}` : "",
        c.Poster_Image_URL ? `- **Poster Image:** ${c.Poster_Image_URL}` : "",
        c.Description ? `\n${c.Description}` : "",
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n\n");
}

function renderPeopleSection(leadership, board) {
  const activeLeaders = leadership
    .filter((l) => l.Name && isTruthyActive(l.Active))
    .sort((a, b) => Number(a.Order || 99) - Number(b.Order || 99));
  const activeBoard = board
    .filter((b) => b.Name && isTruthyActive(b.Active))
    .sort((a, b) => Number(a.Order || 99) - Number(b.Order || 99));

  const leaderMd =
    activeLeaders.length > 0
      ? activeLeaders
          .map((l) => {
            const header = `### ${l.Name} — ${l.Title || "Leadership"}`;
            const meta = [
              l.Email ? `Email: ${l.Email}` : "",
              l.Image_URL ? `Photo: ${l.Image_URL}` : "",
            ]
              .filter(Boolean)
              .join(" | ");
            return [header, meta, l.Bio].filter(Boolean).join("\n\n");
          })
          .join("\n\n")
      : "_(No active leadership entries.)_";

  const boardMd =
    activeBoard.length > 0
      ? activeBoard
          .map(
            (b) =>
              `- **${b.Name}** — ${b.Role || "Member"}${b.Bio_Notes ? ` (${b.Bio_Notes})` : ""}`
          )
          .join("\n")
      : "_(No active board members.)_";

  return `### Leadership\n\n${leaderMd}\n\n### Board of Directors\n\n${boardMd}`;
}

function renderSupportAndMedia(givingTiers, media) {
  const activeTiers = givingTiers
    .filter((t) => t.Tier_Name && isTruthyActive(t.Active))
    .sort((a, b) => Number(a.Order || 99) - Number(b.Order || 99));

  const tiersMd =
    activeTiers.length > 0
      ? activeTiers
          .map((t) => `- **${t.Tier_Name}** (${t.Amount_Range || ""}): ${t.Description || ""}`)
          .join("\n")
      : "_(No active giving tiers.)_";

  const mediaMd =
    media.length > 0
      ? media
          .filter((m) => m.Title)
          .map((m) => {
            const sub = m.Subtitle ? ` — ${m.Subtitle}` : "";
            const desc = m.Description ? `\n  ${m.Description}` : "";
            return `- **${m.Title}**${sub} (${m.Category || "Video"}): ${m.YouTube_URL || ""}${desc}`;
          })
          .join("\n")
      : "_(No curated media entries.)_";

  return { tiersMd, mediaMd };
}

/**
 * @param {{
 *   config?: Record<string, string>;
 *   concerts?: Record<string, string>[];
 *   board?: Record<string, string>[];
 *   leadership?: Record<string, string>[];
 *   givingTiers?: Record<string, string>[];
 *   media?: Record<string, string>[];
 *   publicEnv?: Record<string, string>;
 *   generatedAt?: string;
 * }} params
 */
export function buildSquarespaceCopyPack({
  config = {},
  concerts = [],
  board = [],
  leadership = [],
  givingTiers = [],
  media = [],
  publicEnv = {},
  generatedAt = new Date().toISOString(),
}) {
  const { tiersMd, mediaMd } = renderSupportAndMedia(givingTiers, media);
  const ticketUrl = publicEnv.PUBLIC_TICKET_TAILOR_BOX_OFFICE_URL || "";
  const lglUrl = config.LGL_Form_URL || publicEnv.PUBLIC_LGL_FORM_URL || "";
  const seasonPassUrl = config.Season_Pass_TT_Widget_URL || "";
  const youtubeChannel = config.YouTube_URL || publicEnv.YOUTUBE_CHANNEL_ID || "";

  return [
    "# Kantorei Squarespace Migration Copy Pack",
    "",
    `Generated: \`${generatedAt}\`  `,
    "Note: API keys and webhook secrets are intentionally excluded from this export.",
    "",
    "## Brand Styles (Squarespace Site Styles)",
    "- **Primary Navy:** `#0d1826` (secondary `#142438`, `#1f3652`)",
    "- **Burnished Copper:** `#b16437` (dark `#955029`, light `#cb7b4b`)",
    "- **Warm Ivory Background:** `#FAF7F2` (alt `#F5EFE8`) | **Body Ink:** `#18181b`",
    "- **Fonts (Native Google Fonts):** Headings `Cormorant Garamond`, Body `Inter`",
    "",
    "## External Embeds & Links",
    `- **Ticket Tailor Box Office:** ${ticketUrl || "_(Set from Ticket Tailor dashboard)_"}`,
    `- **Flex Season Pass Widget:** ${seasonPassUrl || "_(Not set)_"}`,
    `- **Little Green Light (LGL) Donation Form:** ${lglUrl || "_(Set from LGL dashboard)_"}`,
    `- **YouTube:** ${youtubeChannel || "_(Not set)_"}`,
    `- **Instagram:** ${config.Instagram_URL || "_(Not set)_"}`,
    `- **Facebook:** ${config.Facebook_URL || "_(Not set)_"}`,
    "",
    "## 1. Home (`/`)",
    renderKeyBlock(config, [
      "Choir_Name",
      "Hero_Tagline",
      "Hero_Subtitle",
      "Mission_Statement",
      "Home_Spotlight_Title",
      "Home_Spotlight_Description",
      "Footer_About_Blurb",
    ]),
    "",
    "## 2. Concerts (`/concerts`)",
    renderConcertsSection(concerts),
    "",
    "## 3. Auditions (`/auditions`)",
    renderKeyBlock(config, [
      "Auditions_Blurb",
      "Auditions_Timing_Note",
      "Auditions_Rehearsal_Cadence",
      "Auditions_Process_Note",
      "Auditions_Form_URL",
      "Contact_Email",
      "Conductor_Name",
      "Conductor_Email",
      "Manager_Email",
    ]),
    "",
    "## 4. Support (`/support`)",
    renderKeyBlock(config, [
      "Support_Hero_Title",
      "Support_Hero_Subtitle",
      "Support_Gala_Title",
      "Support_Gala_Blurb",
      "Support_Matching_Title",
      "Support_Matching_Blurb",
      "Tax_Exempt_Disclaimer",
    ]),
    "",
    "### Giving Tiers",
    tiersMd,
    "",
    "## 5. About (`/about`)",
    renderKeyBlock(config, [
      "About_Header_Title",
      "About_History_P1",
      "About_History_P2",
      "Vision_Statement",
      "Contact_Phone",
      "Contact_Address",
    ]),
    "",
    renderPeopleSection(leadership, board),
    "",
    "## 6. Media (`/media`)",
    mediaMd,
    "",
  ].join("\n");
}

export function buildUrlInventoryCsv(siteUrl = "https://kantoreimn.org") {
  const base = siteUrl.replace(/\/+$/, "");
  const rows = [
    ["Current_URL", "Target_Slug", "Page_Purpose", "Migration_Action"],
    [`${base}/`, "/", "Home & Hero Spotlight", "Rebuild on Squarespace homepage"],
    [
      `${base}/concerts`,
      "/concerts",
      "Concerts & Ticket Tailor Box Office",
      "Rebuild + paste Ticket Tailor embeds",
    ],
    [
      `${base}/auditions`,
      "/auditions",
      "Prospective Singer Auditions",
      "Rebuild + Squarespace or Google Form",
    ],
    [
      `${base}/support`,
      "/support",
      "Fundraising & LGL Donations",
      "Rebuild + paste Little Green Light form",
    ],
    [
      `${base}/about`,
      "/about",
      "History, Leadership & Board",
      "Rebuild from About copy & portraits",
    ],
    [
      `${base}/media`,
      "/media",
      "YouTube Recordings & Social Showcase",
      "Rebuild with YouTube video blocks",
    ],
    [
      `${base}/login`,
      "/singers",
      "Legacy Singer Login",
      "Add 301 redirect to /singers or Choir SaaS",
    ],
    [
      `${base}/portal`,
      "/singers",
      "Legacy Singer Portal",
      "Add 301 redirect to /singers or Choir SaaS",
    ],
  ];
  return `${rows.map((r) => r.map(csvEscape).join(",")).join("\n")}\n`;
}

/** @param {string[][]} [rosterRows] */
export function buildRosterImportCsv(rosterRows = []) {
  const entries = rowsToObjects(rosterRows);
  const header = ["Name", "Email", "Voice_Part", "Section_Group", "Role", "Phone", "Status"];
  const lines = [header.join(",")];
  for (const singer of entries) {
    const status = singer.Active || "Active";
    if (!singer.Email || status.toLowerCase() === "false" || status.toLowerCase() === "inactive") {
      continue;
    }
    const normalizedStatus = status.toLowerCase() === "true" ? "Active" : status;
    const row = [
      singer.Name,
      singer.Email.toLowerCase(),
      singer.Voice_Part,
      singer.Section_Group,
      singer.Role || "Singer",
      singer.Phone,
      normalizedStatus,
    ];
    lines.push(row.map(csvEscape).join(","));
  }
  return `${lines.join("\n")}\n`;
}

function copyDirIfExists(srcDir, destDir) {
  if (!fs.existsSync(srcDir)) return 0;
  fs.mkdirSync(destDir, { recursive: true });
  let count = 0;
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      count += copyDirIfExists(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
      count += 1;
    }
  }
  return count;
}

/**
 * @param {{
 *   outDir: string;
 *   snapshot: { timestamp?: string; tabs?: Record<string, string[][]> };
 *   publicEnv?: Record<string, string>;
 *   assetsSourceDir?: string;
 * }} params
 */
export function writeMigrationKit({ outDir, snapshot, publicEnv = {}, assetsSourceDir }) {
  fs.mkdirSync(outDir, { recursive: true });
  const tabs = snapshot.tabs || {};
  const config = parseConfigMap(tabs.Config || []);
  const copyPack = buildSquarespaceCopyPack({
    config,
    concerts: rowsToObjects(tabs.Concerts || []),
    board: rowsToObjects(tabs.Board || []),
    leadership: rowsToObjects(tabs.Leadership || []),
    givingTiers: rowsToObjects(tabs.Giving_Tiers || []),
    media: rowsToObjects(tabs.Media || []),
    publicEnv,
    generatedAt: snapshot.timestamp || new Date().toISOString(),
  });

  fs.writeFileSync(path.join(outDir, "SQUARESPACE-COPY-PACK.md"), copyPack, "utf8");
  fs.writeFileSync(
    path.join(outDir, "URL-INVENTORY.csv"),
    buildUrlInventoryCsv(publicEnv.PUBLIC_SITE_URL || "https://kantoreimn.org"),
    "utf8"
  );
  fs.writeFileSync(
    path.join(outDir, "ROSTER-IMPORT.csv"),
    buildRosterImportCsv(tabs.Roster || []),
    "utf8"
  );

  const copiedAssets = assetsSourceDir
    ? copyDirIfExists(assetsSourceDir, path.join(outDir, "assets"))
    : 0;
  return { outDir, copiedAssets };
}
