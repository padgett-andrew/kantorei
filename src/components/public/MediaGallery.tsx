import { ExternalLink, Music, Play, X } from "lucide-react";
import { useState } from "react";
import { extractYouTubeEmbedUrl } from "../../lib/domain/youtube";
import type { MediaItem } from "../../types/public";
import Dialog from "../ui/Dialog";

interface Props {
  featuredVideos: MediaItem[];
  remainingVideos?: MediaItem[];
  youtubeChannelUrl?: string;
  choirName?: string;
  conductorName?: string;
}

export default function MediaGallery({
  featuredVideos,
  remainingVideos = [],
  youtubeChannelUrl = "https://www.youtube.com/@kantoreiMN",
  choirName = "Kantorei",
  conductorName = "our Artistic Director",
}: Props) {
  const [activeVideo, setActiveVideo] = useState<MediaItem | null>(null);
  const [showAll, setShowAll] = useState(false);

  const displayedVideos = showAll ? [...featuredVideos, ...remainingVideos] : featuredVideos;
  const activeEmbedInfo = activeVideo ? extractYouTubeEmbedUrl(activeVideo.youtubeUrl) : null;

  return (
    <>
      <div className="grid gap-6 sm:gap-8 md:grid-cols-2 lg:grid-cols-3">
        {displayedVideos.map((item) => {
          const { videoId } = extractYouTubeEmbedUrl(item.youtubeUrl);
          const thumbUrl = videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : null;

          return (
            <button
              type="button"
              key={item.id || item.youtubeUrl}
              onClick={() => setActiveVideo(item)}
              className="group flex flex-col text-left overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-2xs transition duration-200 hover:border-copper-400 hover:shadow-md cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-copper-600/50"
            >
              <span className="sr-only">Play recording: </span>
              <div className="relative aspect-video w-full overflow-hidden bg-navy-950">
                {thumbUrl ? (
                  <img
                    src={thumbUrl}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="kantorei-media-fallback-glow absolute inset-0 opacity-40" />
                )}

                <div className="absolute inset-0 bg-navy-950/25 transition-colors group-hover:bg-navy-950/40" />

                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-copper-600 text-white shadow-lg transition-all duration-200 group-hover:scale-110 group-hover:bg-copper-700">
                    <Play className="h-6 w-6 fill-current ml-0.5" aria-hidden="true" />
                  </span>
                </div>

                <span className="absolute top-3 left-3 rounded-md bg-navy-950/80 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-copper-300 backdrop-blur-xs">
                  {item.category || "Concert Video"}
                </span>
              </div>

              <div className="flex flex-1 flex-col p-5 sm:p-6">
                <h3 className="font-editorial text-xl sm:text-2xl font-bold text-navy-950 leading-snug group-hover:text-copper-600 transition-colors">
                  {item.title}
                </h3>
                {item.subtitle && (
                  <p className="mt-1 text-sm font-medium text-stone-700">{item.subtitle}</p>
                )}
                {item.description && (
                  <p className="mt-2.5 text-sm sm:text-base leading-relaxed text-stone-700 line-clamp-2">
                    {item.description}
                  </p>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {remainingVideos.length > 0 && !showAll && (
        <div className="mt-10 text-center">
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className="cursor-pointer inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-stone-300 bg-white px-6 py-3 text-xs sm:text-sm font-bold uppercase tracking-wider text-navy-950 shadow-xs hover:border-navy-950 hover:bg-stone-50 transition"
          >
            <span>Show all recordings ({remainingVideos.length} more)</span>
            <span aria-hidden="true">&darr;</span>
          </button>
        </div>
      )}

      <Dialog
        open={Boolean(activeVideo)}
        onClose={() => setActiveVideo(null)}
        labelledBy="media-gallery-modal-title"
        align="sheet"
        backdropTone="dark"
        panelClassName="h-[94vh] w-full sm:h-auto sm:max-h-[90vh] sm:max-w-4xl bg-[#0B131E] text-white rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden border border-stone-800"
      >
        {activeVideo && (
          <>
            <div className="flex items-center justify-between border-b border-stone-800 px-4 py-3 sm:px-6 bg-[#070D15] shrink-0">
              <div className="min-w-0 pr-3">
                <span className="text-xs font-bold uppercase tracking-wider text-copper-300">
                  {activeVideo.category || "Concert Recording"}
                </span>
                <h4
                  id="media-gallery-modal-title"
                  className="text-sm sm:text-base font-bold text-white truncate"
                >
                  {activeVideo.title}
                </h4>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={activeVideo.youtubeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-stone-300 hover:text-white px-2 py-1 rounded transition"
                >
                  <span>Open on YouTube</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => setActiveVideo(null)}
                  className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] cursor-pointer items-center justify-center rounded-full text-stone-300 hover:bg-white/10 hover:text-white transition"
                  aria-label="Close video player"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="relative aspect-video w-full bg-black shrink-0">
              {activeEmbedInfo?.embedUrl ? (
                <iframe
                  src={`${activeEmbedInfo.embedUrl}&autoplay=1`}
                  title={activeVideo.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  className="h-full w-full border-0"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-stone-400">
                  <span>Unable to embed video.</span>
                </div>
              )}
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto max-h-[35vh] space-y-3 bg-[#0B131E]">
              {activeVideo.subtitle && (
                <p className="text-sm font-semibold text-copper-300 flex items-center gap-1.5">
                  <Music className="h-4 w-4" aria-hidden="true" />
                  {activeVideo.subtitle}
                </p>
              )}

              {activeVideo.description && (
                <p className="text-sm sm:text-base leading-relaxed text-stone-300">
                  {activeVideo.description}
                </p>
              )}

              <div className="pt-2 flex items-center justify-between text-xs sm:text-sm text-stone-300 border-t border-stone-800">
                <span>
                  {choirName} &bull; {conductorName}, Artistic Director
                </span>
                <a
                  href={youtubeChannelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] sm:min-h-0 items-center underline hover:text-copper-300"
                >
                  Visit {choirName} Channel &rarr;
                </a>
              </div>
            </div>
          </>
        )}
      </Dialog>
    </>
  );
}
