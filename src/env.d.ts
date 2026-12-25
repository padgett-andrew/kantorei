/// <reference path="../.astro/types.d.ts" />

declare module "cloudflare:workers" {
  export const env: Record<string, unknown>;
}

type CloudflareRuntime = import("@astrojs/cloudflare").Runtime;

declare namespace App {
  interface Locals extends CloudflareRuntime {
    singer?: import("./types/portal").Singer;
    isDevPreview?: boolean;
    isPublicDemo?: boolean;
    requestOrigin?: string;
    /** Optional per-request env override for unit tests outside workerd. */
    env?: Record<string, string | undefined>;
  }
}
