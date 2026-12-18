import type React from "react";
import { useEffect, useRef, useState } from "react";
import type { Singer } from "../../../types/portal";
import type { SeatingChart, SeatingRow, SeatingSeat } from "../../../types/seating";
import {
  type CreateSeatingChartInput,
  createSeatingChartApi,
  deleteSeatingChartApi,
  saveSeatingChartApi,
} from "./seatingApi";
import {
  addSeatToRowList,
  assignSingerToRowSeat,
  clearRowSeat,
  deleteSpecificSeatFromRows,
  pickSeatRemovalCandidate,
  removeRowByNumber,
  removeSeatAtIndex,
  resizeRowList,
  type SeatRef,
  swapSeatPositions,
} from "./seatingEditorMutations";
import { cloneRows } from "./seatingLayoutUtils";
import type { SeatingMode } from "./types";
import { useSeatingDragAndDrop } from "./useSeatingDragAndDrop";

interface UseSeatingEditorParams {
  activeChart: SeatingChart | null;
  charts: SeatingChart[];
  setCharts: React.Dispatch<React.SetStateAction<SeatingChart[]>>;
  setActiveChartId: (id: string) => void;
  setMode: (mode: SeatingMode) => void;
  roster: Singer[];
  setBanner: (banner: { type: "ok" | "err"; text: string } | null) => void;
}

export function useSeatingEditor({
  activeChart,
  charts,
  setCharts,
  setActiveChartId,
  setMode,
  roster,
  setBanner,
}: UseSeatingEditorParams) {
  const [editableRows, setEditableRows] = useState<SeatingRow[]>([]);
  const [selectedSeatForSwap, setSelectedSeatForSwap] = useState<SeatRef | null>(null);
  const [singerPickerTarget, setSingerPickerTarget] = useState<SeatRef | null>(null);
  const [savingChart, setSavingChart] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const syncedChartIdRef = useRef<string | null>(null);

  // Sync editableRows whenever activeChart changes to a different chart ID
  useEffect(() => {
    if (!activeChart) {
      syncedChartIdRef.current = null;
      return;
    }
    if (syncedChartIdRef.current === activeChart.id) return;
    syncedChartIdRef.current = activeChart.id;
    setEditableRows(cloneRows(activeChart.rows));
    setSelectedSeatForSwap(null);
    setSingerPickerTarget(null);
    setHasUnsavedChanges(false);
  }, [activeChart]);

  function swapSeats(a: SeatRef, b: SeatRef) {
    const nextRows = swapSeatPositions(editableRows, a, b);
    if (!nextRows) return;
    setEditableRows(nextRows);
    setHasUnsavedChanges(true);
    setBanner({ type: "ok", text: "Swapped seat positions." });
  }

  function assignSingerToSeat(singer: Singer, target: SeatRef) {
    const result = assignSingerToRowSeat(editableRows, singer, target);
    if (!result) return;
    setEditableRows(result.nextRows);
    setHasUnsavedChanges(true);
    setSingerPickerTarget(null);
    setBanner({
      type: "ok",
      text: `Assigned ${singer.name} to ${result.rowName}, Seat #${result.seatIndex}.`,
    });
  }

  function handleClearSeat(seat: SeatingSeat, row: SeatingRow) {
    const result = clearRowSeat(editableRows, seat, row);
    if (!result) return;
    setEditableRows(result.nextRows);
    setHasUnsavedChanges(true);
    if (
      selectedSeatForSwap?.seat.seatIndex === seat.seatIndex &&
      selectedSeatForSwap?.row.rowNumber === row.rowNumber
    ) {
      setSelectedSeatForSwap(null);
    }
    setBanner({ type: "ok", text: `Unassigned ${result.priorName}.` });
  }

  function handleDeleteSpecificSeat(seat: SeatingSeat, row: SeatingRow) {
    const targetRow = editableRows.find((r) => r.rowNumber === row.rowNumber);
    if (!targetRow) return;

    if (targetRow.seats.filter((s) => !s.isAisle).length <= 1) {
      setBanner({ type: "err", text: "A row must have at least one seat." });
      return;
    }

    const targetSeat = targetRow.seats.find((s) => s.seatIndex === seat.seatIndex && !s.isAisle);
    if (!targetSeat) return;

    if (targetSeat.singerEmail || targetSeat.singerName) {
      const singerName = targetSeat.singerName || "Singer";
      if (
        !window.confirm(
          `Seat #${seat.seatIndex} is assigned to ${singerName}. Remove this seat and return them to the unassigned pool?`
        )
      ) {
        return;
      }
    }

    const result = deleteSpecificSeatFromRows(editableRows, seat, row);
    if (!result) return;
    setEditableRows(result.nextRows);
    setHasUnsavedChanges(true);
    setBanner({ type: "ok", text: `Removed Seat #${seat.seatIndex} from ${result.rowName}.` });
  }

  function handleSetRowCount(targetCount: number) {
    if (targetCount < 1 || targetCount > 12 || targetCount === editableRows.length) return;

    if (targetCount < editableRows.length) {
      const assignedInRemoved = editableRows
        .slice(targetCount)
        .flatMap((r) => r.seats.filter((s) => s.singerEmail || s.singerName));

      if (assignedInRemoved.length > 0) {
        const confirmMsg = `Reducing from ${editableRows.length} to ${targetCount} row${
          targetCount === 1 ? "" : "s"
        } will remove ${assignedInRemoved.length} assigned singer${
          assignedInRemoved.length === 1 ? "" : "s"
        } and return them to the unassigned pool. Continue?`;
        if (!window.confirm(confirmMsg)) return;
      }
    }

    setEditableRows(resizeRowList(editableRows, targetCount));
    setHasUnsavedChanges(true);
    setBanner({ type: "ok", text: `Updated chart to ${targetCount} rows.` });
  }

  function handleAddRow() {
    handleSetRowCount(editableRows.length + 1);
  }

  function handleRemoveRow(rowNumber: number) {
    if (editableRows.length <= 1) {
      setBanner({ type: "err", text: "Seating chart must have at least one row." });
      return;
    }

    const targetRow = editableRows.find((r) => r.rowNumber === rowNumber);
    const assignedInRow = targetRow?.seats.filter((s) => s.singerEmail || s.singerName) || [];
    if (assignedInRow.length > 0) {
      if (
        !window.confirm(
          `Row ${rowNumber} has ${assignedInRow.length} assigned singer${
            assignedInRow.length === 1 ? "" : "s"
          }. Removing this row will return them to the unassigned pool. Continue?`
        )
      ) {
        return;
      }
    }

    const nextRows = removeRowByNumber(editableRows, rowNumber);
    setEditableRows(nextRows);
    setHasUnsavedChanges(true);
    setBanner({
      type: "ok",
      text: `Removed Row ${rowNumber}. Chart now has ${nextRows.length} rows.`,
    });
  }

  function handleAddSeatToRow(rowNumber: number, position: "left" | "right" | "auto" = "auto") {
    const result = addSeatToRowList(editableRows, rowNumber, position);
    if (!result) return;
    if ("error" in result) {
      setBanner({ type: "err", text: result.error });
      return;
    }
    setEditableRows(result.nextRows);
    setHasUnsavedChanges(true);
    setBanner({
      type: "ok",
      text: `Added seat to ${result.rowName}. Row now has ${result.seatCount} seats with updated midpoint.`,
    });
  }

  function handleRemoveSeatFromRow(rowNumber: number) {
    const row = editableRows.find((r) => r.rowNumber === rowNumber);
    if (!row) return;

    if (row.seats.filter((s) => !s.isAisle).length <= 1) {
      setBanner({ type: "err", text: "A row must have at least one seat." });
      return;
    }

    const { targetIndex, assignedSeatToConfirm } = pickSeatRemovalCandidate(row);
    if (targetIndex === -1) return;

    if (assignedSeatToConfirm) {
      const singerName = assignedSeatToConfirm.singerName || "Singer";
      if (
        !window.confirm(
          `Seat #${assignedSeatToConfirm.seatIndex} is assigned to ${singerName}. Remove this seat and return them to the unassigned pool?`
        )
      ) {
        return;
      }
    }

    const result = removeSeatAtIndex(editableRows, rowNumber, targetIndex);
    if (!result) return;
    setEditableRows(result.nextRows);
    setHasUnsavedChanges(true);
    setBanner({
      type: "ok",
      text: `Removed seat from ${result.rowName}. Row now has ${result.remainingCount} seats with updated midpoint.`,
    });
  }

  const dragHandlers = useSeatingDragAndDrop({
    editableRows,
    roster,
    setEditableRows,
    setHasUnsavedChanges,
    setBanner,
    swapSeats,
    assignSingerToSeat,
    handleClearSeat,
  });

  async function handleSaveChart(publishStatus?: "Draft" | "Published") {
    if (!activeChart) return;
    setSavingChart(true);
    setBanner(null);

    try {
      const savedChart = await saveSeatingChartApi({
        ...activeChart,
        status: publishStatus || activeChart.status,
        rows: editableRows,
        updatedAt: new Date().toISOString(),
      });

      setCharts((prev) => prev.map((c) => (c.id === savedChart.id ? savedChart : c)));
      setHasUnsavedChanges(false);
      setBanner({
        type: "ok",
        text: publishStatus
          ? `Seating chart ${publishStatus === "Published" ? "published to all singers" : "saved as draft"}!`
          : "Seating chart changes saved!",
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error saving chart.";
      setBanner({ type: "err", text: message });
    } finally {
      setSavingChart(false);
    }
  }

  async function handleDeleteChart() {
    if (!activeChart) return;
    if (!window.confirm(`Are you sure you want to permanently delete "${activeChart.title}"?`))
      return;

    try {
      await deleteSeatingChartApi(activeChart.id);
      const remaining = charts.filter((c) => c.id !== activeChart.id);
      setCharts(remaining);
      setActiveChartId(remaining[0]?.id || "");
      setMode("view");
      setBanner({ type: "ok", text: `Deleted "${activeChart.title}".` });
    } catch {
      setBanner({ type: "err", text: "Error deleting seating chart." });
    }
  }

  async function handleCreateChart(chartData: CreateSeatingChartInput) {
    const created = await createSeatingChartApi(chartData);
    syncedChartIdRef.current = created.id;
    setCharts((prev) => [created, ...prev]);
    setActiveChartId(created.id);
    setEditableRows(cloneRows(created.rows));
    setMode("edit");
    setBanner({ type: "ok", text: `Created "${created.title}"!` });
  }

  return {
    editableRows,
    setEditableRows,
    selectedSeatForSwap,
    setSelectedSeatForSwap,
    singerPickerTarget,
    setSingerPickerTarget,
    savingChart,
    hasUnsavedChanges,
    ...dragHandlers,
    swapSeats,
    assignSingerToSeat,
    handleClearSeat,
    handleDeleteSpecificSeat,
    handleSetRowCount,
    handleAddRow,
    handleRemoveRow,
    handleAddSeatToRow,
    handleRemoveSeatFromRow,
    handleSaveChart,
    handleDeleteChart,
    handleCreateChart,
  };
}
