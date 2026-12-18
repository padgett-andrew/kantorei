import { Copy, Layers, X } from "lucide-react";
import { type SyntheticEvent, useMemo, useState } from "react";
import type { ConcertEvent } from "../../../types/public";
import type { SeatingChart, SeatingRow } from "../../../types/seating";
import ChartGridSizeFields from "./ChartGridSizeFields";
import DuplicateChartPanel from "./DuplicateChartPanel";
import { buildBlankChartRows, cloneChartRows, computeChartStats } from "./newChartUtils";

interface Props {
  concerts: ConcertEvent[];
  currentSeason: string;
  existingCharts?: SeatingChart[];
  sourceChart?: SeatingChart;
  onClose: () => void;
  onSubmit: (chartData: {
    title: string;
    season: string;
    concertSlug?: string;
    concertTitle?: string;
    description?: string;
    status: "Draft" | "Published";
    rows: SeatingRow[];
  }) => Promise<void>;
}

export default function NewChartModal({
  concerts,
  currentSeason,
  existingCharts = [],
  sourceChart,
  onClose,
  onSubmit,
}: Props) {
  const availableCharts = useMemo(() => {
    const list = [...existingCharts];
    if (sourceChart && !list.some((c) => c.id === sourceChart.id)) {
      list.unshift(sourceChart);
    }
    return list;
  }, [existingCharts, sourceChart]);

  const hasExistingCharts = availableCharts.length > 0;
  const [creationMode, setCreationMode] = useState<"scratch" | "duplicate">(
    sourceChart ? "duplicate" : "scratch"
  );
  const [selectedSourceId, setSelectedSourceId] = useState<string>(
    sourceChart?.id || availableCharts[0]?.id || ""
  );

  const selectedSourceChart = useMemo(
    () => availableCharts.find((c) => c.id === selectedSourceId) || sourceChart || null,
    [availableCharts, selectedSourceId, sourceChart]
  );

  const sourceStats = useMemo(() => computeChartStats(selectedSourceChart), [selectedSourceChart]);

  const [title, setTitle] = useState(sourceChart ? `${sourceChart.title} (Copy)` : "");
  const [season, setSeason] = useState(sourceChart?.season || currentSeason);
  const [concertSlug, setConcertSlug] = useState(sourceChart?.concertSlug || "");
  const [status, setStatus] = useState<"Draft" | "Published">("Draft");
  const [rowCount, setRowCount] = useState(3);
  const [seatsPerRow, setSeatsPerRow] = useState(17);
  const [copySingers, setCopySingers] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function applySourceDefaults(source: SeatingChart, onlyIfBlankTitle: boolean) {
    if (!onlyIfBlankTitle || !title.trim() || title === "New Seating Chart") {
      setTitle(`${source.title} (Copy)`);
    }
    setSeason(source.season || currentSeason);
    if (source.concertSlug) {
      setConcertSlug(source.concertSlug);
    }
  }

  function handleModeChange(newMode: "scratch" | "duplicate") {
    setCreationMode(newMode);
    setError(null);
    if (newMode === "duplicate") {
      const source = selectedSourceChart || availableCharts[0];
      if (source) applySourceDefaults(source, true);
    }
  }

  function handleSourceSelect(sourceId: string) {
    setSelectedSourceId(sourceId);
    const newSource = availableCharts.find((c) => c.id === sourceId);
    if (newSource) applySourceDefaults(newSource, false);
  }

  async function handleSubmit(e: SyntheticEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError("Please provide a title for this seating chart.");
      return;
    }
    if (!season.trim()) {
      setError("Season is required (e.g. 2026–2027).");
      return;
    }
    if (creationMode === "duplicate" && !selectedSourceChart) {
      setError("Please select an existing seating chart to duplicate.");
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const rows =
        creationMode === "duplicate" && selectedSourceChart
          ? cloneChartRows(selectedSourceChart, copySingers)
          : buildBlankChartRows(rowCount, seatsPerRow);

      const selectedConcert = concerts.find((c) => c.slug === concertSlug);
      await onSubmit({
        title: title.trim(),
        season: season.trim(),
        concertSlug: concertSlug || undefined,
        concertTitle: selectedConcert?.title,
        status,
        rows,
      });

      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create seating chart.");
    } finally {
      setBusy(false);
    }
  }

  const isDuplicateMode = creationMode === "duplicate";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <button
        type="button"
        aria-label="Close modal"
        tabIndex={-1}
        onClick={onClose}
        className="fixed inset-0 cursor-default"
      />
      <div className="relative z-10 max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-sm border border-stone-300 bg-[#FAF7F2] shadow-2xl">
        <div className="flex items-start justify-between border-b border-stone-200/90 bg-white px-6 py-5">
          <div>
            <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-copper-600">
              Stage Formation
            </span>
            <h2 className="mt-0.5 font-editorial text-2xl font-normal text-navy-950">
              {isDuplicateMode ? "Duplicate Formation Chart" : "Create Formation Chart"}
            </h2>
            <p className="mt-0.5 text-xs text-stone-500">
              {isDuplicateMode
                ? "Clone an existing stage arrangement into a new editable draft."
                : "Configure rows, concert cycle, and initial capacity."}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] cursor-pointer items-center justify-center rounded-sm text-stone-400 hover:bg-stone-100 hover:text-navy-950"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-4 rounded-sm border-l-2 border-[#84372d] bg-[#f7ebe8] p-3 text-xs text-[#84372d]">
              {error}
            </div>
          )}

          {hasExistingCharts && (
            <div className="mb-4">
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-600">
                Starting Template
              </label>
              <div className="grid grid-cols-2 gap-1 rounded-sm bg-[#f5efe8] p-1">
                <button
                  type="button"
                  onClick={() => handleModeChange("scratch")}
                  className={`inline-flex min-h-[44px] sm:min-h-[38px] cursor-pointer items-center justify-center gap-2 rounded-sm px-3 py-2 text-xs font-semibold uppercase tracking-[0.12em] transition ${
                    creationMode === "scratch"
                      ? "bg-navy-950 text-white"
                      : "text-stone-600 hover:text-navy-950"
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>Blank Chart</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleModeChange("duplicate")}
                  className={`inline-flex min-h-[44px] sm:min-h-[38px] cursor-pointer items-center justify-center gap-2 rounded-sm px-3 py-2 text-xs font-semibold uppercase tracking-[0.12em] transition ${
                    creationMode === "duplicate"
                      ? "bg-navy-950 text-white"
                      : "text-stone-600 hover:text-navy-950"
                  }`}
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Duplicate Existing</span>
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isDuplicateMode && (
              <DuplicateChartPanel
                availableCharts={availableCharts}
                selectedSourceId={selectedSourceId}
                sourceStats={sourceStats}
                copySingers={copySingers}
                onSelectSource={handleSourceSelect}
                onToggleCopySingers={setCopySingers}
              />
            )}

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-600">
                Chart Title <span className="text-[#84372d]">*</span>
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Advent with Kantorei — Shoreview Sanctuary"
                className="mt-1.5 min-h-[44px] w-full rounded-sm border border-stone-300 bg-white px-3.5 py-2 text-base sm:text-sm text-navy-950 focus:border-navy-950 focus:outline-none focus:ring-2 focus:ring-navy-950/25"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-600">
                  Concert Season <span className="text-[#84372d]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={season}
                  onChange={(e) => setSeason(e.target.value)}
                  placeholder="2026–2027"
                  className="mt-1.5 min-h-[44px] w-full rounded-sm border border-stone-300 bg-white px-3.5 py-2 text-base sm:text-sm text-navy-950 focus:border-navy-950 focus:outline-none focus:ring-2 focus:ring-navy-950/25"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-600">
                  Concert Cycle (Optional)
                </label>
                <select
                  value={concertSlug}
                  onChange={(e) => setConcertSlug(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-sm border border-stone-300 bg-white px-3.5 py-2 text-base sm:text-sm text-navy-950 focus:border-navy-950 focus:outline-none focus:ring-2 focus:ring-navy-950/25"
                >
                  <option value="">General / All Season</option>
                  {concerts.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {!isDuplicateMode && (
              <ChartGridSizeFields
                rowCount={rowCount}
                seatsPerRow={seatsPerRow}
                onRowCountChange={setRowCount}
                onSeatsPerRowChange={setSeatsPerRow}
              />
            )}

            <div className="border-t border-stone-200/80 pt-3">
              <label className="block text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-600">
                Initial Visibility
              </label>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:gap-5">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-navy-950">
                  <input
                    type="radio"
                    name="status"
                    value="Draft"
                    checked={status === "Draft"}
                    onChange={() => setStatus("Draft")}
                    className="text-navy-950"
                  />
                  <span>Draft (Admins &amp; Section Leaders only)</span>
                </label>

                <label className="flex cursor-pointer items-center gap-2 text-xs text-navy-950">
                  <input
                    type="radio"
                    name="status"
                    value="Published"
                    checked={status === "Published"}
                    onChange={() => setStatus("Published")}
                    className="text-navy-950"
                  />
                  <span>Published (Visible to all singers)</span>
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-stone-200/80 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] sm:min-h-[38px] cursor-pointer rounded-sm border border-stone-300 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-stone-700 hover:border-navy-950 hover:text-navy-950"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-[44px] sm:min-h-[38px] cursor-pointer items-center gap-1.5 rounded-sm bg-navy-950 px-5 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-white transition hover:bg-navy-900 disabled:opacity-50"
              >
                {busy ? "Creating…" : isDuplicateMode ? "Create Duplicate" : "Create Chart"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
