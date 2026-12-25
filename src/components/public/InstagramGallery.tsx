import { ExternalLink, Eye, EyeOff, Layers, Play } from "lucide-react";
import { useState } from "react";
import type { InstagramPostCard } from "../../types/public";

interface Props {
  choirName: string;
  handle: string;
  profileUrl: string;
  posts: InstagramPostCard[];
}

function formatPostDate(timestamp?: string): string | null {
  if (!timestamp) return null;
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) return null;
  try {
    return parsed.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "America/Chicago",
    });
  } catch {
    return null;
  }
}

/**
 * Accessible, zero-crash Instagram showcase gallery.
 * Displays live Instagram thumbnails, captions, and publish dates when available from the
 * official Instagram API (zero eager `instagram.com/embed.js` scripts or auto-mounted iframes),
 * falling back to clean editorial preview cards with an opt-in click-to-load embed preview.
 */
export default function InstagramGallery({ choirName, handle, profileUrl, posts }: Props) {
  const [loadedIds, setLoadedIds] = useState<Record<string, boolean>>({});
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  function toggleEmbed(id: string) {
    setLoadedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function markImageFailed(id: string) {
    setFailedImages((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  }

  return (
    <div className="grid gap-6 sm:gap-8 md:grid-cols-2 lg:grid-cols-3 items-start">
      {posts.map((post, idx) => {
        const isLoaded = Boolean(loadedIds[post.id]);
        const hasLiveImage = Boolean(post.imageUrl && !failedImages[post.id]);
        const formattedDate = formatPostDate(post.timestamp);
        const postLabel = formattedDate ?? `post ${idx + 1}`;
        const imageAlt = post.caption
          ? post.caption.slice(0, 140)
          : `${choirName} on Instagram (${handle})`;

        return (
          <article
            key={post.id}
            className="flex w-full flex-col overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-2xs transition hover:border-copper-400/70 hover:shadow-sm"
          >
            {/* Card Header */}
            <div className="flex items-center justify-between gap-2 border-b border-stone-100 bg-ivory-50/70 px-4 py-3">
              <a
                href={profileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-2 text-xs font-bold tracking-wide text-navy-950 hover:text-copper-700 transition"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navy-950 text-copper-300">
                  <svg className="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                  </svg>
                </span>
                <span>{handle}</span>
              </a>
              {formattedDate && (
                <time
                  dateTime={post.timestamp}
                  className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-semibold text-stone-700"
                >
                  {formattedDate}
                </time>
              )}
            </div>

            {isLoaded ? (
              <div className="w-full bg-white">
                <iframe
                  src={post.embedUrl}
                  title={`Instagram ${postLabel} from ${handle}`}
                  loading="lazy"
                  allow="encrypted-media"
                  className="kantorei-ig-frame block w-full border-0"
                />
              </div>
            ) : hasLiveImage && post.imageUrl ? (
              <div className="flex flex-col bg-white">
                <a
                  href={post.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group relative block aspect-square w-full overflow-hidden bg-navy-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-copper-600"
                >
                  <img
                    src={post.imageUrl}
                    alt={imageAlt}
                    loading="lazy"
                    decoding="async"
                    onError={() => markImageFailed(post.id)}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                  />
                  {post.mediaType === "VIDEO" && (
                    <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-navy-950/85 px-2.5 py-1 text-[11px] font-semibold text-white">
                      <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                      <span>Reel</span>
                    </span>
                  )}
                  {post.mediaType === "CAROUSEL_ALBUM" && (
                    <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-navy-950/85 px-2.5 py-1 text-[11px] font-semibold text-white">
                      <Layers className="h-3 w-3" aria-hidden="true" />
                      <span>Album</span>
                    </span>
                  )}
                </a>
                {post.caption && (
                  <p className="line-clamp-3 px-4 pt-3.5 text-sm leading-relaxed text-stone-700">
                    {post.caption}
                  </p>
                )}
              </div>
            ) : (
              <div className="relative flex aspect-[4/3] w-full flex-col items-center justify-center overflow-hidden bg-navy-950 px-6 text-center text-ivory-50">
                <div className="kantorei-media-fallback-glow pointer-events-none absolute inset-0 opacity-60" />
                <div className="relative z-10 flex flex-col items-center gap-3">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-white/10 text-copper-300">
                    <svg className="h-5 w-5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                    </svg>
                  </span>
                  <p className="font-editorial text-2xl font-semibold text-white">
                    {choirName} on Instagram
                  </p>
                  <p className="text-xs leading-relaxed text-ivory-100">
                    {post.caption
                      ? post.caption.slice(0, 120)
                      : `Rehearsal glimpses, concert highlights, and stories from ${handle}.`}
                  </p>
                </div>
              </div>
            )}

            {/* Accessible Actions Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 bg-white p-3.5">
              <button
                type="button"
                onClick={() => toggleEmbed(post.id)}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3.5 py-2 text-xs font-semibold text-navy-950 transition hover:border-navy-950 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper-600"
              >
                {isLoaded ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5 text-stone-600" aria-hidden="true" />
                    <span>Hide Preview</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5 text-copper-600" aria-hidden="true" />
                    <span>Load Preview</span>
                  </>
                )}
              </button>

              <a
                href={post.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-copper-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-copper-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-950"
              >
                <span>Open on Instagram</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </article>
        );
      })}
    </div>
  );
}
