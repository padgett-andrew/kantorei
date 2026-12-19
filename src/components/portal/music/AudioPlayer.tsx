import { Gauge, RotateCcw, RotateCw, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { DriveMusicFile } from "../../../types/portal";
import { prettifyScoreName, streamUrl } from "./utils";

export interface ActiveAudioState {
  pieceTitle: string;
  file: DriveMusicFile;
}

interface Props {
  activeAudio: ActiveAudioState | null;
  onClose: () => void;
}

const SPEED_OPTIONS = [0.75, 0.9, 1.0, 1.15];

export default function AudioPlayer({ activeAudio, onClose }: Props) {
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const skipTime = useCallback((seconds: number) => {
    if (!audioRef.current) return;
    const current = audioRef.current.currentTime;
    const duration = audioRef.current.duration || Infinity;
    audioRef.current.currentTime = Math.max(0, Math.min(duration, current + seconds));
  }, []);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // Keyboard controls for singers: ArrowLeft/ArrowRight to skip 5s, Space to play/pause
  useEffect(() => {
    if (!activeAudio) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.tagName === "BUTTON" ||
          target.tagName === "A" ||
          target.tagName === "AUDIO" ||
          target.isContentEditable ||
          Boolean(
            target.closest(
              'button, a, select, input, textarea, audio, [role="button"], dialog[open]'
            )
          ))
      ) {
        return;
      }

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        skipTime(-5);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        skipTime(5);
      } else if (e.key === " " || e.code === "Space") {
        if (audioRef.current) {
          e.preventDefault();
          if (audioRef.current.paused) {
            void audioRef.current.play().catch(() => undefined);
          } else {
            audioRef.current.pause();
          }
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeAudio, skipTime]);

  if (!activeAudio) return null;

  return (
    <div className="fixed right-0 bottom-[calc(3.75rem+env(safe-area-inset-bottom,0px))] xl:bottom-0 left-0 z-45 border-t border-white/15 bg-[#0B131E] px-4 py-3 text-white shadow-2xl sm:px-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-copper-300">
            {activeAudio.pieceTitle}
          </p>
          <p className="truncate font-editorial text-lg font-medium text-ivory-50">
            {prettifyScoreName(activeAudio.file.name)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3 sm:shrink-0">
          {/* Quick Skip Buttons */}
          <div className="flex items-center gap-0.5 rounded-sm border border-white/15 bg-white/5 p-0.5">
            <button
              type="button"
              onClick={() => skipTime(-5)}
              className="inline-flex min-h-[44px] sm:min-h-[30px] cursor-pointer items-center gap-1 rounded-xs px-2.5 sm:px-2 py-1 text-xs font-medium text-stone-300 transition hover:bg-white/10 hover:text-white"
              title="Rewind 5 seconds (←)"
              aria-label="Rewind 5 seconds"
            >
              <RotateCcw className="h-3 w-3" />
              <span>5s</span>
            </button>
            <button
              type="button"
              onClick={() => skipTime(5)}
              className="inline-flex min-h-[44px] sm:min-h-[30px] cursor-pointer items-center gap-1 rounded-xs px-2.5 sm:px-2 py-1 text-xs font-medium text-stone-300 transition hover:bg-white/10 hover:text-white"
              title="Skip forward 5 seconds (→)"
              aria-label="Skip forward 5 seconds"
            >
              <span>5s</span>
              <RotateCw className="h-3 w-3" />
            </button>
          </div>

          {/* Rehearsal Speed Buttons */}
          <div className="flex items-center gap-0.5 rounded-sm border border-white/15 bg-white/5 p-0.5">
            <span className="flex items-center px-1.5 text-[10px] text-copper-300">
              <Gauge className="h-3 w-3" />
            </span>
            {SPEED_OPTIONS.map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => setPlaybackRate(rate)}
                className={`min-h-[44px] sm:min-h-[28px] cursor-pointer rounded-xs px-2.5 sm:px-2 py-1 sm:py-0.5 text-[11px] font-semibold tabular-nums transition ${
                  playbackRate === rate
                    ? "bg-copper-600 text-white"
                    : "text-stone-300 hover:text-white"
                }`}
              >
                {rate}x
              </button>
            ))}
          </div>

          <audio
            ref={audioRef}
            key={activeAudio.file.id}
            src={streamUrl(activeAudio.file, false)}
            onLoadedMetadata={(e) => {
              e.currentTarget.playbackRate = playbackRate;
            }}
            controls
            autoPlay
            preload="metadata"
            className="h-9 sm:h-8 w-48 sm:w-64"
          />

          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] cursor-pointer items-center justify-center rounded-sm text-stone-400 transition hover:bg-white/10 hover:text-white"
            aria-label="Close player"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
