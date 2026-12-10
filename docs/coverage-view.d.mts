import type { CoverageDeviceRow, CoverageLang } from "./coverage-logic.mjs";

export function renderCoverageSummary(
  root: ParentNode,
  rows: CoverageDeviceRow[],
  lang?: CoverageLang
): boolean;
