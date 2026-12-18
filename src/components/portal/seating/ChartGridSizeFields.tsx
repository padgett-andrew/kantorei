interface Props {
  rowCount: number;
  seatsPerRow: number;
  onRowCountChange: (value: number) => void;
  onSeatsPerRowChange: (value: number) => void;
}

export default function ChartGridSizeFields({
  rowCount,
  seatsPerRow,
  onRowCountChange,
  onSeatsPerRowChange,
}: Props) {
  return (
    <div className="grid grid-cols-2 gap-3 border-t border-stone-200/80 pt-3">
      <div>
        <label className="block text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-600">
          Initial Rows
        </label>
        <select
          value={rowCount}
          onChange={(e) => onRowCountChange(Number(e.target.value))}
          className="mt-1.5 min-h-[44px] w-full rounded-sm border border-stone-300 bg-white px-3.5 py-2 text-base sm:text-sm text-navy-950 focus:border-navy-950 focus:outline-none focus:ring-2 focus:ring-navy-950/25"
        >
          <option value={2}>2 Rows</option>
          <option value={3}>3 Rows (Standard)</option>
          <option value={4}>4 Rows</option>
          <option value={5}>5 Rows</option>
          <option value={6}>6 Rows</option>
        </select>
      </div>

      <div>
        <label className="block text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-600">
          Seats Per Row
        </label>
        <select
          value={seatsPerRow}
          onChange={(e) => onSeatsPerRowChange(Number(e.target.value))}
          className="mt-1.5 min-h-[44px] w-full rounded-sm border border-stone-300 bg-white px-3.5 py-2 text-base sm:text-sm text-navy-950 focus:border-navy-950 focus:outline-none focus:ring-2 focus:ring-navy-950/25"
        >
          <option value={17}>17 Seats (~51 total)</option>
          <option value={16}>16 Seats (~48 total)</option>
          <option value={18}>18 Seats (~54 total)</option>
          <option value={20}>20 Seats (~60 total)</option>
          <option value={14}>14 Seats (~42 total)</option>
          <option value={12}>12 Seats (~36 total)</option>
          <option value={10}>10 Seats</option>
          <option value={8}>8 Seats</option>
        </select>
      </div>
    </div>
  );
}
