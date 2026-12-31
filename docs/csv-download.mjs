// CSV export of the rows a table currently shows.
import { downloadBlob } from "./browser-actions.mjs";
import { serializeSafeCsv } from "./explorer-logic.mjs";

export function downloadCsv(filename, columns, rows) {
  const csv = serializeSafeCsv(columns, rows);
  downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), filename);
}
