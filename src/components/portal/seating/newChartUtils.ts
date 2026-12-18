import type { SeatingChart, SeatingRow, SeatingSeat } from "../../../types/seating";

export interface ChartSourceStats {
  rowCount: number;
  totalSeats: number;
  assignedSingers: number;
}

export function computeChartStats(chart: SeatingChart | null): ChartSourceStats | null {
  if (!chart) return null;
  let totalSeats = 0;
  let assignedSingers = 0;

  for (const row of chart.rows) {
    for (const seat of row.seats) {
      if (seat.isAisle) continue;
      totalSeats++;
      if (seat.singerEmail || seat.singerName) {
        assignedSingers++;
      }
    }
  }

  return {
    rowCount: chart.rows.length,
    totalSeats,
    assignedSingers,
  };
}

export function cloneChartRows(source: SeatingChart, retainSingers: boolean): SeatingRow[] {
  const cloned: SeatingRow[] = JSON.parse(JSON.stringify(source.rows));
  if (retainSingers) return cloned;

  return cloned.map((row) => ({
    ...row,
    seats: row.seats.map((seat) =>
      seat.isAisle
        ? { seatIndex: 0, isAisle: true }
        : { seatIndex: seat.seatIndex, customLabel: seat.customLabel }
    ),
  }));
}

export function buildBlankChartRows(rowCount: number, seatsPerRow: number): SeatingRow[] {
  const rows: SeatingRow[] = [];
  const halfSeats = Math.floor(seatsPerRow / 2);

  for (let r = 1; r <= rowCount; r++) {
    const rowSeats: SeatingSeat[] = [];
    for (let s = 1; s <= seatsPerRow; s++) {
      rowSeats.push({ seatIndex: s });
      if (s === halfSeats && seatsPerRow >= 6) {
        rowSeats.push({ seatIndex: 0, isAisle: true });
      }
    }
    rows.push({
      rowNumber: r,
      name: `Row ${r}`,
      seats: rowSeats,
    });
  }

  return rows;
}
