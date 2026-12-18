import path from "node:path";
import { describeUiHygiene } from "@apadgett/design/testing";

const rootDir = path.resolve(import.meta.dirname, "..", "..");

/**
 * Brand-agnostic UI hygiene & WCAG 2.1 AA contrast compliance for Kantorei.
 * Preserves Kantorei's custom light-only Navy / Copper / Ivory brand tokens
 * defined in src/styles/global.css while mechanically enforcing accessibility,
 * reduced motion, mobile ergonomics, and zero inline style= invariants.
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
    // Copper accents on light surfaces
    { name: "Copper 600 (#955029) on Ivory 50 (#FAF7F2)", fg: "#955029", bg: "#FAF7F2" },
    { name: "Copper 600 (#955029) on Ivory 100 (#f5efe8)", fg: "#955029", bg: "#f5efe8" },
    { name: "Copper 600 (#955029) on White (#ffffff)", fg: "#955029", bg: "#ffffff" },
    { name: "Copper 600 (#955029) on Copper 100 (#f9efe8)", fg: "#955029", bg: "#f9efe8" },
    // Light text & warm copper highlights on Navy hero/footer surfaces
    { name: "White (#ffffff) on Navy 950 (#0d1826)", fg: "#ffffff", bg: "#0d1826" },
    { name: "Ivory 50 (#FAF7F2) on Navy 950 (#0d1826)", fg: "#FAF7F2", bg: "#0d1826" },
    { name: "White (#ffffff) on Navy 900 (#142438)", fg: "#ffffff", bg: "#142438" },
    { name: "Gold 300 (#e8b291) on Navy 950 (#0d1826)", fg: "#e8b291", bg: "#0d1826" },
    { name: "Gold 400 (#cb7b4b) on Navy 950 (#0d1826)", fg: "#cb7b4b", bg: "#0d1826" },
    // Primary button contrast
    { name: "White (#ffffff) on Copper 600 (#955029)", fg: "#ffffff", bg: "#955029" },
    {
      name: "White (#ffffff) on Copper 500 (#b16437) large/bold CTA",
      fg: "#ffffff",
      bg: "#b16437",
      minRatio: 3.0,
    },
  ],
});
