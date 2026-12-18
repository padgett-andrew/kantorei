import { Layers, Users } from "lucide-react";
import type { SeatingChart } from "../../../types/seating";
import type { ChartSourceStats } from "./newChartUtils";

interface Props {
  availableCharts: SeatingChart[];
  selectedSourceId: string;
  sourceStats: ChartSourceStats | null;
  copySingers: boolean;
  onSelectSource: (sourceId: string) => void;
  onToggleCopySingers: (checked: boolean) => void;
}

export default function DuplicateChartPanel({
  availableCharts,
  selectedSourceId,
  sourceStats,
  copySingers,
  onSelectSource,
  onToggleCopySingers,
}: Props) {
  return (
    <div className="space-y-3 rounded-sm bg-white p-4">
      <div>
        <label className="block text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-600">
          Source Chart <span className="text-[#84372d]">*</span>
        </label>
        <select
          value={selectedSourceId}
          onChange={(e) => onSelectSource(e.target.value)}
          className="mt-1.5 min-h-[44px] w-full rounded-sm border border-stone-300 bg-white px-3.5 py-2 text-base sm:text-sm text-navy-950 focus:border-navy-950 focus:outline-none focus:ring-2 focus:ring-navy-950/25"
        >
          {availableCharts.map((chart) => {
            const nonAisleCount = chart.rows.reduce(
              (sum, row) => sum + row.seats.filter((seat) => !seat.isAisle).length,
              0
            );
            return (
              <option key={chart.id} value={chart.id}>
                {chart.title} ({chart.season} · {chart.rows.length} rows, {nonAisleCount} seats)
              </option>
            );
          })}
        </select>
      </div>

      {sourceStats && (
        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-stone-600">
          <span className="inline-flex items-center gap-1 rounded-sm border border-stone-200 bg-[#FAF7F2] px-2 py-0.5 text-[11px] font-medium text-stone-700">
            <Layers className="h-3 w-3 text-copper-600" />
            {sourceStats.rowCount} Rows
          </span>
          <span className="inline-flex items-center gap-1 rounded-sm border border-stone-200 bg-[#FAF7F2] px-2 py-0.5 text-[11px] font-medium text-stone-700">
            {sourceStats.totalSeats} Seats
          </span>
          <span className="inline-flex items-center gap-1 rounded-sm border border-stone-200 bg-[#FAF7F2] px-2 py-0.5 text-[11px] font-medium text-stone-700">
            <Users className="h-3 w-3 text-copper-600" />
            {sourceStats.assignedSingers} Assigned
          </span>
        </div>
      )}

      <div className="border-t border-stone-200/80 pt-3">
        <label className="flex cursor-pointer items-start gap-2.5 text-xs text-navy-950">
          <input
            type="checkbox"
            checked={copySingers}
            onChange={(e) => onToggleCopySingers(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded-sm border-stone-300 text-navy-950 focus:ring-navy-950"
          />
          <div>
            <span className="font-semibold">Retain singer seat assignments</span>
            <p className="text-[11px] text-stone-500">
              {copySingers
                ? "Singers remain in identical positions in the duplicated chart."
                : "Row geometry and aisles are preserved, with all seats cleared."}
            </p>
          </div>
        </label>
      </div>
    </div>
  );
}
