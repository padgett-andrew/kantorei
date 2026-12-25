import { Music2 } from "lucide-react";

interface Props {
  search: string;
  effectiveFilterMode: "all" | "my-part";
  voicePart?: string;
  onClearSearch: () => void;
  onShowAll: () => void;
}

export default function MusicEmptyState({
  search,
  effectiveFilterMode,
  voicePart,
  onClearSearch,
  onShowAll,
}: Props) {
  return (
    <div className="border-y border-stone-200/90 py-14 text-center text-sm text-stone-500">
      <div className="space-y-2">
        <Music2 className="mx-auto h-6 w-6 text-stone-400" />
        <p className="font-editorial text-xl font-semibold text-navy-950">
          {search
            ? `No repertoire matching “${search}”`
            : effectiveFilterMode === "my-part"
              ? `No dedicated ${voicePart} part files found.`
              : "No repertoire posted yet."}
        </p>
        <p className="text-xs text-stone-500">
          {search
            ? "Try searching for a different work, composer, or score edition."
            : effectiveFilterMode === "my-part"
              ? "Switch back to All Repertoire to view full SATB scores and tutti reference recordings."
              : "Scores and rehearsal tracks appear automatically once uploaded to the ensemble Drive folder."}
        </p>
        {search && (
          <button
            type="button"
            onClick={onClearSearch}
            className="mt-2 inline-flex min-h-[44px] sm:min-h-0 cursor-pointer items-center text-xs font-semibold uppercase tracking-[0.14em] text-copper-600 underline underline-offset-4 hover:text-navy-950"
          >
            Clear Search
          </button>
        )}
        {!search && effectiveFilterMode === "my-part" && (
          <button
            type="button"
            onClick={onShowAll}
            className="mt-3 inline-flex min-h-[44px] sm:min-h-[36px] cursor-pointer items-center gap-1.5 rounded-sm bg-navy-950 px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-white"
          >
            Show All Repertoire
          </button>
        )}
      </div>
    </div>
  );
}
