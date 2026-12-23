import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    {
      name: "mock-cloudflare-workers",
      resolveId(id) {
        if (id === "cloudflare:workers") {
          return "\0cloudflare:workers";
        }
        return undefined;
      },
      load(id) {
        if (id === "\0cloudflare:workers") {
          return "export const env = {};";
        }
        return undefined;
      },
    },
  ],
});
