import type React from "react";
import { useState } from "react";
import type { Singer } from "../../../types/portal";
import type { SeatingRow, SeatingSeat } from "../../../types/seating";
import {
  moveSeatToRow,
  parseSeatingDragPayload,
  placeSingerInRow,
  type SeatRef,
} from "./seatingEditorMutations";

interface UseSeatingDragParams {
  editableRows: SeatingRow[];
  roster: Singer[];
  setEditableRows: (rows: SeatingRow[]) => void;
  setHasUnsavedChanges: (dirty: boolean) => void;
  setBanner: (banner: { type: "ok" | "err"; text: string } | null) => void;
  swapSeats: (a: SeatRef, b: SeatRef) => void;
  assignSingerToSeat: (singer: Singer, target: SeatRef) => void;
  handleClearSeat: (seat: SeatingSeat, row: SeatingRow) => void;
}

export function useSeatingDragAndDrop({
  editableRows,
  roster,
  setEditableRows,
  setHasUnsavedChanges,
  setBanner,
  swapSeats,
  assignSingerToSeat,
  handleClearSeat,
}: UseSeatingDragParams) {
  const [draggingSeat, setDraggingSeat] = useState<SeatRef | null>(null);
  const [draggingSinger, setDraggingSinger] = useState<Singer | null>(null);
  const [isPoolDragOver, setIsPoolDragOver] = useState(false);
  const [dragOverRowNumber, setDragOverRowNumber] = useState<number | null>(null);

  function handleDragStartSeat(seat: SeatingSeat, row: SeatingRow, e: React.DragEvent) {
    setDraggingSeat({ seat, row });
    setDraggingSinger(null);
    e.dataTransfer.setData(
      "application/json",
      JSON.stringify({ type: "seat", rowNumber: row.rowNumber, seatIndex: seat.seatIndex })
    );
    e.dataTransfer.effectAllowed = "move";
  }

  function handleDragEndSeat() {
    setDraggingSeat(null);
    setDraggingSinger(null);
  }

  function handleDragStartSinger(singer: Singer, e: React.DragEvent) {
    setDraggingSinger(singer);
    setDraggingSeat(null);
    e.dataTransfer.setData(
      "application/json",
      JSON.stringify({ type: "pool", email: singer.email })
    );
    e.dataTransfer.effectAllowed = "copyMove";
  }

  function handleDropOnSeat(targetSeat: SeatingSeat, targetRow: SeatingRow, e: React.DragEvent) {
    e.preventDefault();
    const data = parseSeatingDragPayload(e.dataTransfer.getData("application/json"));
    const isFromPool = data?.type === "pool" || Boolean(draggingSinger);
    const isFromSeat = data?.type === "seat" || Boolean(draggingSeat);

    if (isFromPool) {
      const singerEmail = data?.email || draggingSinger?.email || "";
      const singer = roster.find((s) => s.email.toLowerCase() === singerEmail.toLowerCase());
      if (singer) {
        assignSingerToSeat(singer, { seat: targetSeat, row: targetRow });
      }
      setDraggingSinger(null);
      return;
    }

    if (isFromSeat) {
      const sourceRowNumber = data?.rowNumber ?? draggingSeat?.row.rowNumber;
      const sourceSeatIndex = data?.seatIndex ?? draggingSeat?.seat.seatIndex;
      if (sourceRowNumber !== undefined && sourceSeatIndex !== undefined) {
        const sourceRow = editableRows.find((r) => r.rowNumber === sourceRowNumber);
        const sourceSeat = sourceRow?.seats.find((s) => s.seatIndex === sourceSeatIndex);
        if (
          sourceSeat &&
          sourceRow &&
          !(
            sourceSeat.seatIndex === targetSeat.seatIndex &&
            sourceRow.rowNumber === targetRow.rowNumber
          )
        ) {
          swapSeats({ seat: sourceSeat, row: sourceRow }, { seat: targetSeat, row: targetRow });
        }
      }
      setDraggingSeat(null);
    }
  }

  function handleDropOnPool(e: React.DragEvent) {
    e.preventDefault();
    setIsPoolDragOver(false);

    const data = parseSeatingDragPayload(e.dataTransfer.getData("application/json"));
    const sourceRowNumber = data?.rowNumber ?? draggingSeat?.row.rowNumber;
    const sourceSeatIndex = data?.seatIndex ?? draggingSeat?.seat.seatIndex;
    if (sourceRowNumber === undefined || sourceSeatIndex === undefined) return;

    const sourceRow = editableRows.find((r) => r.rowNumber === sourceRowNumber);
    const sourceSeat = sourceRow?.seats.find((s) => s.seatIndex === sourceSeatIndex);
    if (sourceSeat && sourceRow) {
      handleClearSeat(sourceSeat, sourceRow);
    }
    setDraggingSeat(null);
  }

  function handleDropOnRow(
    targetRow: SeatingRow,
    e: React.DragEvent,
    position: "left" | "right" | "auto" = "auto"
  ) {
    e.preventDefault();
    setDragOverRowNumber(null);

    const data = parseSeatingDragPayload(e.dataTransfer.getData("application/json"));
    const isFromPool = data?.type === "pool" || Boolean(draggingSinger);
    const isFromSeat = data?.type === "seat" || Boolean(draggingSeat);

    if (isFromPool) {
      const singerEmail = data?.email || draggingSinger?.email || "";
      const singer = roster.find((s) => s.email.toLowerCase() === singerEmail.toLowerCase());
      if (singer) {
        const result = placeSingerInRow(editableRows, targetRow.rowNumber, singer, position);
        if (result) {
          setEditableRows(result.nextRows);
          setHasUnsavedChanges(true);
          setBanner({ type: "ok", text: result.message });
        }
      }
      setDraggingSinger(null);
      return;
    }

    if (isFromSeat) {
      const sourceRowNumber = data?.rowNumber ?? draggingSeat?.row.rowNumber;
      const sourceSeatIndex = data?.seatIndex ?? draggingSeat?.seat.seatIndex;
      if (
        sourceRowNumber !== undefined &&
        sourceSeatIndex !== undefined &&
        sourceRowNumber !== targetRow.rowNumber
      ) {
        const result = moveSeatToRow(
          editableRows,
          sourceRowNumber,
          sourceSeatIndex,
          targetRow.rowNumber,
          position
        );
        if (result) {
          setEditableRows(result.nextRows);
          setHasUnsavedChanges(true);
          setBanner({ type: "ok", text: result.message });
        }
      }
      setDraggingSeat(null);
    }
  }

  return {
    draggingSeat,
    draggingSinger,
    setDraggingSinger,
    isPoolDragOver,
    setIsPoolDragOver,
    dragOverRowNumber,
    setDragOverRowNumber,
    handleDragStartSeat,
    handleDragEndSeat,
    handleDragStartSinger,
    handleDropOnSeat,
    handleDropOnPool,
    handleDropOnRow,
  };
}
