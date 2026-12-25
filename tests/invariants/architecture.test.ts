import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT_DIR = path.resolve(import.meta.dirname, "..", "..");
const SRC_DIR = path.join(ROOT_DIR, "src");

function collectFiles(dir: string, exts: Set<string>): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(fullPath, exts));
    } else if (exts.has(path.extname(entry.name))) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function rel(filePath: string): string {
  return path.relative(ROOT_DIR, filePath).split(path.sep).join("/");
}

/**
 * Explicit allowlist of /api/* routes that intentionally do not require a portal singer session.
 * Every entry MUST have a clear authentication/public justification and exist on disk.
 */
const PUBLIC_ROUTE_ALLOWLIST: ReadonlyMap<string, string> = new Map([
  ["src/pages/api/auditions/submit.ts", "Public audition inquiry form with honeypot"],
  ["src/pages/api/auth/dev-bypass.ts", "DEV-only persona switcher gated by isDevPreviewEnabled()"],
  [
    "src/pages/api/auth/demo-persona.ts",
    "Zero-PII public demo role switcher strictly gated by fail-closed isPublicDemoMode()",
  ],
  ["src/pages/api/auth/google.ts", "Public Google OAuth PKCE initiation"],
  ["src/pages/api/auth/google/callback.ts", "Public Google OAuth PKCE callback"],
  ["src/pages/api/auth/logout.ts", "Session logout endpoint"],
  ["src/pages/api/auth/otp/send.ts", "Public email OTP initiation (enumeration-safe)"],
  ["src/pages/api/auth/otp/verify.ts", "Public email OTP verification"],
  [
    "src/pages/api/calendar.ics.ts",
    "Per-singer revocable HMAC feed-token authenticated iCalendar feed",
  ],
  ["src/pages/api/health.ts", "Unauthenticated uptime probe (zero secret leakage)"],
  ["src/pages/api/subscribe.ts", "Public Friends of Kantorei MailerLite signup"],
  [
    "src/pages/api/telemetry.ts",
    "Public same-origin Web Vitals & runtime error beacon (strict Zod, zero PII)",
  ],
  [
    "src/pages/api/webhooks/incoming-email.ts",
    "Fail-closed secret-authenticated inbound email webhook",
  ],
  ["src/pages/api/webhooks/tickettailor.ts", "Fail-closed HMAC-signed Ticket Tailor webhook"],
]);

describe("Architecture & Auth Invariants", () => {
  describe("1. Route Authentication & DEV_PREVIEW_BYPASS Guardrails", () => {
    it("keeps zero runtime imports of @apadgett/design anywhere in src/", () => {
      const srcFiles = collectFiles(SRC_DIR, new Set([".ts", ".tsx", ".astro", ".css"]));
      const violations = srcFiles
        .filter((file) => /\bfrom\s+["']@apadgett\/design\b/.test(fs.readFileSync(file, "utf8")))
        .map(rel);
      expect(violations).toEqual([]);
    });

    it("enforces requireSinger() or requireAdmin() in every non-allowlisted /api/* and /portal/* route", () => {
      const apiFiles = collectFiles(path.join(SRC_DIR, "pages", "api"), new Set([".ts"]));
      const portalFiles = collectFiles(
        path.join(SRC_DIR, "pages", "portal"),
        new Set([".astro", ".ts"])
      );
      const allProtectedCandidates = [...apiFiles, ...portalFiles];

      // Ensure allowlist has zero stale paths
      const diskSet = new Set(allProtectedCandidates.map(rel));
      for (const allowlisted of PUBLIC_ROUTE_ALLOWLIST.keys()) {
        expect(
          diskSet.has(allowlisted),
          `[ARCH_ALLOWLIST_STALE] ${allowlisted} does not exist on disk — remove stale entry from PUBLIC_ROUTE_ALLOWLIST`
        ).toBe(true);
      }

      const violations: string[] = [];
      for (const file of allProtectedCandidates) {
        const relPath = rel(file);
        if (PUBLIC_ROUTE_ALLOWLIST.has(relPath)) continue;

        const content = fs.readFileSync(file, "utf8");
        const hasGuard = /\b(?:requireSinger|requireAdmin)\s*\(/.test(content);
        if (!hasGuard) {
          violations.push(
            `[ARCH_AUTH_GUARD] ${relPath} lacks requireSinger()/requireAdmin() -> Call requireSinger(locals) or requireAdmin(locals) from src/lib/auth.ts (or justify in PUBLIC_ROUTE_ALLOWLIST)`
          );
        }
      }

      expect(violations).toEqual([]);
    });

    it("strictly gates DEV_PREVIEW_BYPASS behind import.meta.env.DEV === true", () => {
      const envSrc = fs.readFileSync(path.join(SRC_DIR, "lib", "env.ts"), "utf8");
      expect(envSrc).toMatch(
        /export function isDevPreviewEnabled[\s\S]*?import\.meta\.env\.DEV === true\s*&&\s*getEnv\(['"]DEV_PREVIEW_BYPASS['"]/
      );

      // No other source file may read DEV_PREVIEW_BYPASS directly — must use isDevPreviewEnabled()
      const allSrcFiles = collectFiles(SRC_DIR, new Set([".ts", ".tsx", ".astro"]));
      const directReads: string[] = [];
      for (const file of allSrcFiles) {
        const relPath = rel(file);
        if (relPath === "src/lib/env.ts") continue;
        const content = fs.readFileSync(file, "utf8");
        if (/\bDEV_PREVIEW_BYPASS\b/.test(content)) {
          // Allow comment-only references; disallow runtime reads
          const codeWithoutComments = content
            .replace(/\/\*[\s\S]*?\*\//g, "")
            .replace(/\/\/.*$/gm, "");
          if (/\bDEV_PREVIEW_BYPASS\b/.test(codeWithoutComments)) {
            directReads.push(
              `[ARCH_DEV_BYPASS] ${relPath} references DEV_PREVIEW_BYPASS directly -> Use isDevPreviewEnabled(locals) from src/lib/env.ts`
            );
          }
        }
      }
      expect(directReads).toEqual([]);

      const devBypassRoute = fs.readFileSync(
        path.join(SRC_DIR, "pages", "api", "auth", "dev-bypass.ts"),
        "utf8"
      );
      expect(devBypassRoute).toContain("isDevPreviewEnabled(locals)");
    });
  });

  describe("2. Layer Boundaries & Acyclic Cleanliness", () => {
    it("keeps src/lib/domain/* pure (zero provider imports, zero fetch calls)", () => {
      const domainFiles = collectFiles(path.join(SRC_DIR, "lib", "domain"), new Set([".ts"]));
      expect(domainFiles.length).toBeGreaterThan(10);

      const violations: string[] = [];
      for (const file of domainFiles) {
        const relPath = rel(file);
        const content = fs.readFileSync(file, "utf8");
        if (/from\s+['"][^'"]*providers\//.test(content)) {
          violations.push(
            `[ARCH_PURE_DOMAIN] ${relPath} imports from src/lib/providers/ -> Move I/O orchestration into src/lib/providers/ or src/pages/`
          );
        }
        if (/\bfetch\s*\(/.test(content)) {
          violations.push(
            `[ARCH_PURE_DOMAIN] ${relPath} calls fetch() inside pure domain layer -> Move network call to src/lib/providers/`
          );
        }
      }
      expect(violations).toEqual([]);
    });

    it("keeps src/components/* isolated from src/lib/providers/*", () => {
      const componentFiles = collectFiles(
        path.join(SRC_DIR, "components"),
        new Set([".ts", ".tsx", ".astro"])
      );
      const violations: string[] = [];

      for (const file of componentFiles) {
        const relPath = rel(file);
        const content = fs.readFileSync(file, "utf8");
        if (/from\s+['"][^'"]*lib\/providers\//.test(content)) {
          violations.push(
            `[ARCH_COMPONENT_LAYER] ${relPath} imports from src/lib/providers/ -> Pass data via props or move shared types to src/types/`
          );
        }
      }
      expect(violations).toEqual([]);
    });

    it("keeps src/types/* as a leaf layer with zero src/lib or UI imports", () => {
      const typeFiles = collectFiles(path.join(SRC_DIR, "types"), new Set([".ts"]));
      expect(typeFiles.length).toBeGreaterThanOrEqual(4);

      const violations: string[] = [];
      for (const file of typeFiles) {
        const relPath = rel(file);
        const content = fs.readFileSync(file, "utf8");
        if (/from\s+['"][^'"]*(?:lib|components|pages)\//.test(content)) {
          violations.push(
            `[ARCH_LEAF_TYPES] ${relPath} imports upward from lib/components/pages -> Keep src/types/* leaf-only`
          );
        }
      }
      expect(violations).toEqual([]);
    });

    it("forbids export * barrel cascades and Node-only built-in imports in Worker-bundled src/", () => {
      const allSrcFiles = collectFiles(SRC_DIR, new Set([".ts", ".tsx", ".astro"]));
      const violations: string[] = [];

      for (const file of allSrcFiles) {
        const relPath = rel(file);
        const content = fs.readFileSync(file, "utf8");
        if (/^\s*export\s+\*\s+from\b/m.test(content)) {
          violations.push(
            `[ARCH_NO_BARREL_STAR] ${relPath} uses "export * from" -> Import directly from canonical domain/provider modules`
          );
        }
        if (/from\s+['"]node:(?:fs|path|child_process|os|net|tls|http|https)['"]/.test(content)) {
          violations.push(
            `[ARCH_WORKER_RUNTIME] ${relPath} imports Node-only built-in in Worker src/ -> Use Web APIs or move CLI code to scripts/`
          );
        }
      }
      expect(violations).toEqual([]);
    });
  });

  describe("3. UI Hygiene & Code Quality Guardrails", () => {
    it("emits zero inline style= attributes in UI pages, layouts, and components", () => {
      const uiFiles = [
        ...collectFiles(path.join(SRC_DIR, "pages"), new Set([".astro", ".tsx"])),
        ...collectFiles(path.join(SRC_DIR, "layouts"), new Set([".astro", ".tsx"])),
        ...collectFiles(path.join(SRC_DIR, "components"), new Set([".astro", ".tsx"])),
      ];

      const violations: string[] = [];
      for (const file of uiFiles) {
        const relPath = rel(file);
        const content = fs.readFileSync(file, "utf8");
        if (/\sstyle\s*=\s*(?:["'{])/.test(content)) {
          violations.push(
            `[UI_NO_INLINE_STYLE] ${relPath} contains inline style= -> Use semantic classes in src/styles/global.css or ref effects for dynamic layout`
          );
        }
      }
      expect(violations).toEqual([]);
    });

    it("pairs every animate-spin utility with motion-reduce:animate-none and bans explicit any in src/", () => {
      const allSrcFiles = collectFiles(SRC_DIR, new Set([".ts", ".tsx", ".astro"]));
      const violations: string[] = [];

      for (const file of allSrcFiles) {
        const relPath = rel(file);
        const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
        lines.forEach((line, idx) => {
          if (/\banimate-spin\b/.test(line) && !/\bmotion-reduce:animate-none\b/.test(line)) {
            violations.push(
              `[UI_REDUCED_MOTION] ${relPath}:${idx + 1} uses animate-spin without motion-reduce:animate-none`
            );
          }
          if (/:\s*any\b|\bas\s+any\b/.test(line)) {
            violations.push(
              `[TS_NO_EXPLICIT_ANY] ${relPath}:${idx + 1} uses explicit any -> Narrow with unknown or explicit interface`
            );
          }
        });
      }
      expect(violations).toEqual([]);
    });
  });
});
