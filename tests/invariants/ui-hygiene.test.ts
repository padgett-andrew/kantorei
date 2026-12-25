import fs from "node:fs";
import path from "node:path";
import { describeUiHygiene } from "@apadgett/design/testing";
import { describe, expect, it } from "vitest";

const rootDir = path.resolve(import.meta.dirname, "..", "..");

/**
 * Brand-agnostic UI hygiene & WCAG 2.1 AA contrast compliance for Kantorei.
 * Preserves Kantorei's custom light-only Navy / Copper / Ivory brand tokens
 * defined in src/styles/global.css while mechanically enforcing full 4.5:1 AA contrast,
 * defined Tailwind v4 tokens, reduced motion, mobile ergonomics, and zero inline style=.
 */
describeUiHygiene({
  rootDir,
  suiteName: "Kantorei UI hygiene & Navy/Copper/Ivory WCAG 2.1 AA compliance",
  sourceDirs: ["src/components", "src/layouts", "src/pages"],
  contrastPairs: [
    // Primary body & editorial headings on Ivory surfaces
    { name: "Body ink (#18181b) on Ivory 50 (#FAF7F2)", fg: "#18181b", bg: "#FAF7F2" },
    { name: "Navy 950 (#0d1826) on Ivory 50 (#FAF7F2)", fg: "#0d1826", bg: "#FAF7F2" },
    { name: "Navy 900 (#142438) on Ivory 100 (#f5efe8)", fg: "#142438", bg: "#f5efe8" },
    { name: "Navy 800 (#1f3652) on White (#ffffff)", fg: "#1f3652", bg: "#ffffff" },
    // Copper accents on light surfaces (strict >= 4.5:1 AA)
    { name: "Copper 600 (#955029) on Ivory 50 (#FAF7F2)", fg: "#955029", bg: "#FAF7F2" },
    { name: "Copper 600 (#955029) on Ivory 100 (#f5efe8)", fg: "#955029", bg: "#f5efe8" },
    { name: "Copper 600 (#955029) on White (#ffffff)", fg: "#955029", bg: "#ffffff" },
    { name: "Copper 600 (#955029) on Copper 100 (#f9efe8)", fg: "#955029", bg: "#f9efe8" },
    { name: "Copper 700 (#7c4120) on Copper 50 (#fcf7f3)", fg: "#7c4120", bg: "#fcf7f3" },
    { name: "Copper 800 (#633318) on Copper 100 (#f9efe8)", fg: "#633318", bg: "#f9efe8" },
    { name: "Copper 900 (#4b2612) on Copper 100 (#f9efe8)", fg: "#4b2612", bg: "#f9efe8" },
    // Light text & warm copper highlights on Navy hero/footer surfaces
    { name: "White (#ffffff) on Navy 950 (#0d1826)", fg: "#ffffff", bg: "#0d1826" },
    { name: "Ivory 50 (#FAF7F2) on Navy 950 (#0d1826)", fg: "#FAF7F2", bg: "#0d1826" },
    { name: "White (#ffffff) on Navy 900 (#142438)", fg: "#ffffff", bg: "#142438" },
    { name: "Copper 300 (#e8b291) on Navy 950 (#0d1826)", fg: "#e8b291", bg: "#0d1826" },
    { name: "Copper 400 (#cb7b4b) on Navy 950 (#0d1826)", fg: "#cb7b4b", bg: "#0d1826" },
    // Primary button contrast (strict >= 4.5:1 AA — zero weakened 3.0 exceptions)
    { name: "White (#ffffff) on Copper 600 (#955029)", fg: "#ffffff", bg: "#955029" },
    { name: "White (#ffffff) on Copper 700 (#7c4120)", fg: "#ffffff", bg: "#7c4120" },
  ],
});

function walkSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkSourceFiles(full));
    } else if (/\.(astro|tsx|ts)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe("Kantorei Palette Tokens, Native Dialog & Conversion Invariants", () => {
  it("defines every referenced navy/copper/ivory Tailwind token in src/styles/global.css @theme and forbids duplicate gold-* tokens", () => {
    const globalCss = fs.readFileSync(path.join(rootDir, "src/styles/global.css"), "utf8");
    const definedTokens = new Set<string>();
    for (const m of globalCss.matchAll(/--color-((?:navy|gold|copper|ivory)-\d+)\s*:/g)) {
      if (m[1]) definedTokens.add(m[1]);
    }
    expect(globalCss).not.toContain("--color-gold-");

    const tokenRe =
      /\b(?:bg|text|border|ring|decoration|from|via|to|fill|stroke|outline|shadow)-((?:navy|gold|copper|ivory)-\d+)\b/g;
    const violations: string[] = [];

    for (const file of walkSourceFiles(path.join(rootDir, "src"))) {
      const rel = path.relative(rootDir, file);
      const src = fs.readFileSync(file, "utf8");
      for (const m of src.matchAll(tokenRe)) {
        const token = m[1];
        if (token && !definedTokens.has(token)) {
          violations.push(`${rel}: undefined token "${token}"`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it("uses native <dialog> via src/components/ui/Dialog.tsx across modal dialogs and renders AuditionForm inline", () => {
    const dialogSrc = fs.readFileSync(path.join(rootDir, "src/components/ui/Dialog.tsx"), "utf8");
    expect(dialogSrc).toContain("<dialog");
    expect(dialogSrc).toContain("showModal()");

    const auditionSrc = fs.readFileSync(
      path.join(rootDir, "src/components/public/AuditionForm.tsx"),
      "utf8"
    );
    expect(auditionSrc).not.toContain("Dialog");
    expect(auditionSrc).not.toContain('role="dialog"');

    const migratedModals = [
      "src/components/public/MediaGallery.tsx",
      "src/components/public/TicketTailorEmbed.tsx",
      "src/components/portal/CalendarSubscribeModal.tsx",
      "src/components/portal/QuickLateNoticeModal.tsx",
      "src/components/portal/music/PdfPreviewModal.tsx",
      "src/components/portal/music/DocMarkingsModal.tsx",
      "src/components/portal/snacks/SnackClaimModal.tsx",
      "src/components/portal/admin/MemberModal.tsx",
      "src/components/portal/seating/NewChartModal.tsx",
      "src/components/portal/seating/SingerPickerModal.tsx",
      "src/components/portal/seating/AttendancePopover.tsx",
      "src/components/portal/bulletin/BotSetupModal.tsx",
      "src/components/portal/bulletin/ComposeDispatchModal.tsx",
    ];

    for (const rel of migratedModals) {
      const src = fs.readFileSync(path.join(rootDir, rel), "utf8");
      expect(src, `${rel} should import Dialog`).toContain("Dialog");
      expect(src, `${rel} should not hand-roll role="dialog"`).not.toContain('role="dialog"');
    }
  });

  it("keeps LGLFormEmbed free of scrolling='no' clip traps and includes Drive modifiedTime in music ETags", () => {
    const lglSrc = fs.readFileSync(
      path.join(rootDir, "src/components/public/LGLFormEmbed.tsx"),
      "utf8"
    );
    expect(lglSrc).not.toContain('scrolling: "no"');
    expect(lglSrc).not.toContain('scrolling="no"');

    const musicApiSrc = fs.readFileSync(
      path.join(rootDir, "src/pages/api/music/[fileId].ts"),
      "utf8"
    );
    expect(musicApiSrc).toContain("meta.modifiedTime");

    const pdfModalSrc = fs.readFileSync(
      path.join(rootDir, "src/components/portal/music/PdfPreviewModal.tsx"),
      "utf8"
    );
    expect(pdfModalSrc).toContain("Open Score in New Tab");
    expect(pdfModalSrc).toContain("Download PDF Copy");
  });
});
