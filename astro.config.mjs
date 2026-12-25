import cloudflare from "@astrojs/cloudflare";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

const isProd =
  globalThis.process?.argv?.includes("build") || globalThis.process?.env?.NODE_ENV === "production";

export default defineConfig({
  site: "https://kantoreimn.org",
  server: {
    port: 4321,
  },
  output: "server",
  compressHTML: true,
  // Zero-database stateless auth uses jose JWT cookies; session: false prevents @astrojs/cloudflare from demanding a KV 'SESSION' binding
  session: false,
  adapter: cloudflare({
    imageService: "passthrough",
  }),
  prefetch: {
    prefetchAll: false,
    defaultStrategy: "hover",
  },
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
    optimizeDeps: {
      include: [
        "react",
        "react-dom",
        "react-dom/client",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "lucide-react",
        "clsx",
        "tailwind-merge",
      ],
    },
    build: {
      cssTarget: ["chrome111", "edge111", "firefox114", "safari16.4", "ios16.4"],
    },
    resolve: {
      alias: isProd
        ? {
            "react-dom/server": "react-dom/server.edge",
          }
        : undefined,
    },
  },
});
