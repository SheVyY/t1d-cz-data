import type { CoverageDeviceRow, CoverageLang } from "./coverage-logic.mjs";
import type { VzpDeviceRow } from "./explorer-logic.mjs";

export function renderCoverageSummary(
  root: ParentNode,
  rows: CoverageDeviceRow[],
  lang?: CoverageLang
): boolean;

export function renderCgmCopayAnswer(
  target: Element | null,
  rows: VzpDeviceRow[],
  lang?: CoverageLang
): boolean;
