import * as XLSX from "xlsx";
import type { ExtractionResult, Zone } from "./types";

export function exportToExcel(results: ExtractionResult[], zones: Zone[]): void {
  const headers = ["Archivo", ...zones.map((z) => z.label)];
  const rows = results.map((r) => [
    r.fileName,
    ...zones.map((z) => r.data[z.label] ?? ""),
  ]);

  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Extracción");
  XLSX.writeFile(wb, "extraccion.xlsx");
}
