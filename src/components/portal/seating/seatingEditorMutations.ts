import type { Singer, VoicePart } from "../../../types/portal";
import type { SeatingRow, SeatingSeat } from "../../../types/seating";
import { cloneRows, createDefaultRow, reindexRowSeats } from "./seatingLayoutUtils";

export interface SeatRef {
  seat: SeatingSeat;
  row: SeatingRow;
}

export interface SeatingDragPayload {
  type?: "pool" | "seat";
  email?: string;
  rowNumber?: number;
  seatIndex?: number;
}

export function parseSeatingDragPayload(raw: string): SeatingDragPayload | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SeatingDragPayload;
  } catch {
    return null;
  }
}

export function swapSeatPositions(rows: SeatingRow[], a: SeatRef, b: SeatRef): SeatingRow[] | null {
  const nextRows = cloneRows(rows);
  const rowA = nextRows.find((r) => r.rowNumber === a.row.rowNumber);
  const rowB = nextRows.find((r) => r.rowNumber === b.row.rowNumber);
  if (!rowA || !rowB) return null;

  const seatA = rowA.seats.find((s) => s.seatIndex === a.seat.seatIndex);
  const seatB = rowB.seats.find((s) => s.seatIndex === b.seat.seatIndex);
  if (!seatA || !seatB) return null;

  const tempEmail = seatA.singerEmail;
  const tempName = seatA.singerName;
  const tempVoicePart = seatA.voicePart;

  seatA.singerEmail = seatB.singerEmail;
  seatA.singerName = seatB.singerName;
  seatA.voicePart = seatB.voicePart;

  seatB.singerEmail = tempEmail;
  seatB.singerName = tempName;
  seatB.voicePart = tempVoicePart;

  return nextRows;
}

export function assignSingerToRowSeat(
  rows: SeatingRow[],
  singer: Singer,
  target: SeatRef
): { nextRows: SeatingRow[]; rowName: string; seatIndex: number } | null {
  const nextRows = cloneRows(rows);
  const row = nextRows.find((r) => r.rowNumber === target.row.rowNumber);
  if (!row) return null;

  const seat = row.seats.find((s) => s.seatIndex === target.seat.seatIndex);
  if (!seat) return null;

  seat.singerEmail = singer.email.toLowerCase();
  seat.singerName = singer.name;
  seat.voicePart = (singer.voicePart || undefined) as VoicePart | undefined;

  return { nextRows, rowName: row.name, seatIndex: seat.seatIndex };
}

export function clearRowSeat(
  rows: SeatingRow[],
  seat: SeatingSeat,
  row: SeatingRow
): { nextRows: SeatingRow[]; priorName: string } | null {
  const nextRows = cloneRows(rows);
  const targetRow = nextRows.find((r) => r.rowNumber === row.rowNumber);
  if (!targetRow) return null;

  const targetSeat = targetRow.seats.find((s) => s.seatIndex === seat.seatIndex);
  if (!targetSeat) return null;

  const priorName = targetSeat.singerName || "Singer";
  delete targetSeat.singerEmail;
  delete targetSeat.singerName;
  delete targetSeat.voicePart;

  return { nextRows, priorName };
}

export function deleteSpecificSeatFromRows(
  rows: SeatingRow[],
  seat: SeatingSeat,
  row: SeatingRow
): { nextRows: SeatingRow[]; rowName: string } | null {
  const nextRows = cloneRows(rows);
  const targetRow = nextRows.find((r) => r.rowNumber === row.rowNumber);
  if (!targetRow) return null;

  const seatPos = targetRow.seats.findIndex((s) => s.seatIndex === seat.seatIndex && !s.isAisle);
  if (seatPos === -1) return null;

  targetRow.seats.splice(seatPos, 1);
  reindexRowSeats(targetRow);
  return { nextRows, rowName: targetRow.name };
}

export function resizeRowList(rows: SeatingRow[], targetCount: number): SeatingRow[] {
  if (targetCount > rows.length) {
    const nextRows = cloneRows(rows);
    while (nextRows.length < targetCount) {
      nextRows.push(createDefaultRow(nextRows.length + 1, 17));
    }
    return nextRows;
  }

  return cloneRows(rows.slice(0, targetCount)).map((r, idx) => ({
    ...r,
    rowNumber: idx + 1,
    name: `Row ${idx + 1}`,
  }));
}

export function removeRowByNumber(rows: SeatingRow[], rowNumber: number): SeatingRow[] {
  return cloneRows(rows.filter((r) => r.rowNumber !== rowNumber)).map((r, idx) => ({
    ...r,
    rowNumber: idx + 1,
    name: `Row ${idx + 1}`,
  }));
}

export function addSeatToRowList(
  rows: SeatingRow[],
  rowNumber: number,
  position: "left" | "right" | "auto" = "auto"
): { nextRows: SeatingRow[]; rowName: string; seatCount: number } | { error: string } | null {
  const nextRows = cloneRows(rows);
  const row = nextRows.find((r) => r.rowNumber === rowNumber);
  if (!row) return null;

  const nonAisleSeats = row.seats.filter((s) => !s.isAisle);
  if (nonAisleSeats.length >= 25) {
    return { error: "Maximum 25 seats per row." };
  }

  const aisleIdx = row.seats.findIndex((s) => s.isAisle);
  const leftCount = aisleIdx !== -1 ? aisleIdx : Math.floor(nonAisleSeats.length / 2);
  const rightCount = nonAisleSeats.length - leftCount;
  const addToLeft = position === "left" || (position === "auto" && leftCount < rightCount);

  if (addToLeft) {
    row.seats.unshift({ seatIndex: 0 });
  } else {
    row.seats.push({ seatIndex: 0 });
  }

  reindexRowSeats(row);
  return { nextRows, rowName: row.name, seatCount: nonAisleSeats.length + 1 };
}

export function pickSeatRemovalCandidate(row: SeatingRow): {
  targetIndex: number;
  assignedSeatToConfirm?: SeatingSeat;
} {
  const nonAisleSeats = row.seats.filter((s) => !s.isAisle);
  const aisleIdx = row.seats.findIndex((s) => s.isAisle);
  const leftSeats =
    aisleIdx !== -1
      ? row.seats.slice(0, aisleIdx)
      : nonAisleSeats.slice(0, Math.floor(nonAisleSeats.length / 2));
  const rightSeats =
    aisleIdx !== -1
      ? row.seats.slice(aisleIdx + 1)
      : nonAisleSeats.slice(Math.floor(nonAisleSeats.length / 2));

  let targetIndex = -1;
  let assignedSeatToConfirm: SeatingSeat | undefined;
  const rightOuter = rightSeats[rightSeats.length - 1];
  const isRightOuterVacant = rightOuter && !rightOuter.singerEmail && !rightOuter.singerName;
  const leftOuter = leftSeats[0];
  const isLeftOuterVacant = leftOuter && !leftOuter.singerEmail && !leftOuter.singerName;

  if (rightSeats.length >= leftSeats.length && isRightOuterVacant) {
    targetIndex = row.seats.lastIndexOf(rightOuter);
  } else if (leftSeats.length > rightSeats.length && isLeftOuterVacant) {
    targetIndex = row.seats.indexOf(leftOuter);
  } else if (isRightOuterVacant) {
    targetIndex = row.seats.lastIndexOf(rightOuter);
  } else if (isLeftOuterVacant) {
    targetIndex = row.seats.indexOf(leftOuter);
  } else {
    const targetSeat = rightSeats.length >= leftSeats.length ? rightOuter : leftOuter;
    if (targetSeat) {
      targetIndex = row.seats.indexOf(targetSeat);
      assignedSeatToConfirm = targetSeat;
    }
  }

  if (targetIndex === -1) {
    for (let i = row.seats.length - 1; i >= 0; i--) {
      if (!row.seats[i]!.isAisle) {
        targetIndex = i;
        break;
      }
    }
  }

  return { targetIndex, assignedSeatToConfirm };
}

export function removeSeatAtIndex(
  rows: SeatingRow[],
  rowNumber: number,
  targetIndex: number
): { nextRows: SeatingRow[]; rowName: string; remainingCount: number } | null {
  const nextRows = cloneRows(rows);
  const row = nextRows.find((r) => r.rowNumber === rowNumber);
  if (!row || targetIndex < 0 || targetIndex >= row.seats.length) return null;

  row.seats.splice(targetIndex, 1);
  reindexRowSeats(row);
  return {
    nextRows,
    rowName: row.name,
    remainingCount: row.seats.filter((s) => !s.isAisle).length,
  };
}

export function placeSingerInRow(
  rows: SeatingRow[],
  targetRowNumber: number,
  singer: Singer,
  position: "left" | "right" | "auto"
): { nextRows: SeatingRow[]; message: string } | null {
  const nextRows = cloneRows(rows);
  const r = nextRows.find((row) => row.rowNumber === targetRowNumber);
  if (!r) return null;

  const emptySeat = r.seats.find((s) => !s.isAisle && !s.singerEmail && !s.singerName);
  if (emptySeat) {
    emptySeat.singerEmail = singer.email;
    emptySeat.singerName = singer.name;
    emptySeat.voicePart = (singer.voicePart || undefined) as VoicePart | undefined;
    return {
      nextRows,
      message: `Placed ${singer.name} into ${r.name}, Seat #${emptySeat.seatIndex}.`,
    };
  }

  const nonAisle = r.seats.filter((s) => !s.isAisle);
  const aisleIdx = r.seats.findIndex((s) => s.isAisle);
  const leftCount = aisleIdx !== -1 ? aisleIdx : Math.floor(nonAisle.length / 2);
  const rightCount = nonAisle.length - leftCount;
  const addToLeft = position === "left" || (position === "auto" && leftCount < rightCount);

  const newSeat: SeatingSeat = {
    seatIndex: 0,
    singerEmail: singer.email,
    singerName: singer.name,
    voicePart: (singer.voicePart || undefined) as VoicePart | undefined,
  };

  if (addToLeft) {
    r.seats.unshift(newSeat);
  } else {
    r.seats.push(newSeat);
  }
  reindexRowSeats(r);
  return {
    nextRows,
    message: `Added seat to ${r.name} and placed ${singer.name}! Midpoint updated.`,
  };
}

export function moveSeatToRow(
  rows: SeatingRow[],
  sourceRowNumber: number,
  sourceSeatIndex: number,
  targetRowNumber: number,
  position: "left" | "right" | "auto"
): { nextRows: SeatingRow[]; message: string } | null {
  const nextRows = cloneRows(rows);
  const sourceRow = nextRows.find((r) => r.rowNumber === sourceRowNumber);
  const destRow = nextRows.find((r) => r.rowNumber === targetRowNumber);
  if (!sourceRow || !destRow) return null;

  const sourceSeat = sourceRow.seats.find((s) => s.seatIndex === sourceSeatIndex);
  if (!sourceSeat) return null;

  const movingSingerEmail = sourceSeat.singerEmail;
  const movingSingerName = sourceSeat.singerName || "Singer";
  const movingVoicePart = sourceSeat.voicePart;

  const destEmptySeat = destRow.seats.find((s) => !s.isAisle && !s.singerEmail && !s.singerName);
  if (destEmptySeat) {
    destEmptySeat.singerEmail = movingSingerEmail;
    destEmptySeat.singerName = movingSingerName;
    destEmptySeat.voicePart = movingVoicePart;

    delete sourceSeat.singerEmail;
    delete sourceSeat.singerName;
    delete sourceSeat.voicePart;

    return {
      nextRows,
      message: `Moved ${movingSingerName} from ${sourceRow.name} to ${destRow.name}, Seat #${destEmptySeat.seatIndex}.`,
    };
  }

  const nonAisle = destRow.seats.filter((s) => !s.isAisle);
  const aisleIdx = destRow.seats.findIndex((s) => s.isAisle);
  const leftCount = aisleIdx !== -1 ? aisleIdx : Math.floor(nonAisle.length / 2);
  const rightCount = nonAisle.length - leftCount;
  const addToLeft = position === "left" || (position === "auto" && leftCount < rightCount);

  const newSeat: SeatingSeat = {
    seatIndex: 0,
    singerEmail: movingSingerEmail,
    singerName: movingSingerName,
    voicePart: movingVoicePart,
  };

  if (addToLeft) {
    destRow.seats.unshift(newSeat);
  } else {
    destRow.seats.push(newSeat);
  }
  reindexRowSeats(destRow);

  delete sourceSeat.singerEmail;
  delete sourceSeat.singerName;
  delete sourceSeat.voicePart;

  return {
    nextRows,
    message: `Added seat to ${destRow.name} and moved ${movingSingerName}! Midpoint updated.`,
  };
}
