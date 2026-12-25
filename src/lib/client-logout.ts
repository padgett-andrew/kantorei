import type React from "react";
import { clearMutationQueue } from "./offline-queue";

/**
 * Purges queued offline mutations and any cached `/portal*` or `/login` HTML entries
 * from Service Worker CacheStorage before posting logout (critical on iOS Safari where
 * `Clear-Site-Data: "cache"` support is inconsistent).
 */
export async function purgePortalCaches(): Promise<void> {
  clearMutationQueue();

  try {
    if (typeof navigator !== "undefined" && navigator.serviceWorker?.controller) {
      navigator.serviceWorker.controller.postMessage({ type: "CLEAR_AUTH_CACHE" });
    }
  } catch {
    // Ignore SW postMessage failures
  }

  try {
    if (typeof window !== "undefined" && "caches" in window) {
      const keys = await window.caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("kantorei-sw-"))
          .map(async (key) => {
            const cache = await window.caches.open(key);
            const requests = await cache.keys();
            await Promise.all(
              requests
                .filter((req) => {
                  try {
                    const pathname = new URL(req.url).pathname;
                    return (
                      pathname === "/portal" ||
                      pathname.startsWith("/portal/") ||
                      pathname === "/login"
                    );
                  } catch {
                    return false;
                  }
                })
                .map((req) => cache.delete(req))
            );
          })
      );
    }
  } catch {
    // Ignore CacheStorage errors (e.g. restricted browsing contexts)
  }
}

/**
 * Intercepts a logout form submission to clear cached authenticated `/portal/*` HTML
 * from Service Worker CacheStorage and drop pending offline mutations before submitting
 * the POST request to `/api/auth/logout`.
 */
export function handlePortalLogoutSubmit(e: React.SyntheticEvent<HTMLFormElement>): void {
  const form = e.currentTarget;
  if (form.dataset.logoutPrepared === "1") {
    return;
  }
  e.preventDefault();
  form.dataset.logoutPrepared = "1";
  void purgePortalCaches().finally(() => {
    form.submit();
  });
}
