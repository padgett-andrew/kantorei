import type { SeatingChart, SeatingRow } from "../../../types/seating";

export interface CreateSeatingChartInput {
  title: string;
  season: string;
  concertSlug?: string;
  concertTitle?: string;
  description?: string;
  status: "Draft" | "Published";
  rows: SeatingRow[];
}

export async function saveSeatingChartApi(updatedChart: SeatingChart): Promise<SeatingChart> {
  const res = await fetch("/api/seating", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(updatedChart),
  });

  const data = (await res.json()) as { ok?: boolean; chart?: SeatingChart; error?: string };
  if (!res.ok || !data.chart) {
    throw new Error(data.error || "Failed to save chart.");
  }
  return data.chart;
}

export async function deleteSeatingChartApi(chartId: string): Promise<void> {
  const res = await fetch("/api/seating", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chartId }),
  });

  if (!res.ok) {
    throw new Error("Failed to delete chart.");
  }
}

export async function createSeatingChartApi(
  chartData: CreateSeatingChartInput
): Promise<SeatingChart> {
  const res = await fetch("/api/seating", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(chartData),
  });

  const data = (await res.json()) as { ok?: boolean; chart?: SeatingChart; error?: string };
  if (!res.ok || !data.chart) {
    throw new Error(data.error || "Failed to create seating chart.");
  }
  return data.chart;
}
