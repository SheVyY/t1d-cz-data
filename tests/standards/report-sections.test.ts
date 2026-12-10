// Direct tests of the Markdown report renderers: tiny fixtures, and withheld cells must never
// print a number.
import assert from "node:assert/strict";
import test from "node:test";
import type { CdsRegionNetworkRow } from "../../src/cds-networks.ts";
import type {
  PrescribingRegionRow,
  PrescribingSiteTypeRow,
} from "../../src/device-prescribing-tables.ts";
import { renderCdsNetworksReportLines } from "../../src/report-cds-networks.ts";
import { renderPregnancyO24ReportLines } from "../../src/report-pregnancy.ts";
import { renderPrescribingSection } from "../../src/report-prescribing.ts";
import { SITE_TYPE_LABELS_CS } from "../../src/uzis-device-prescribing.ts";
import type { HospPregnancyO24Row } from "../../src/uzis-hosp-pregnancy.ts";

const cds = (code: string, name: string, over: Partial<CdsRegionNetworkRow>) => ({
  region_code: code,
  region_name: name,
  adult_centres: 0,
  paediatric_centres: 0,
  total_centres: 0,
  podiatry_sites: 0,
  education_sites: 0,
  psychology_sites: 0,
  psychology_paediatric_sites: 0,
  nutrition_sites: 0,
  institutional_network_sites: 0,
  ...over,
});

test("renderCdsNetworksReportLines: empty input renders nothing; totals and zero regions are counted", () => {
  assert.deepEqual(renderCdsNetworksReportLines([]), []);
  const text = renderCdsNetworksReportLines([
    cds("CZ010", "Praha", { adult_centres: 2, paediatric_centres: 1, nutrition_sites: 1 }),
    cds("CZ020", "Středočeský kraj", { adult_centres: 3 }),
  ]).join("\n");
  assert.match(text, /dospělá centra \*\*5\*\*/);
  assert.match(text, /dětská VSPC centra \*\*1\*\*/);
  // Both regions lack a psychology point; one of them lacks paediatric centres.
  assert.match(text, /chybí ve \*\*2 ze 14 krajů\*\* \(Praha, Středočeský kraj\)/);
  assert.match(text, /sídlí v \*\*13 ze 14 krajů\*\*/);
  assert.match(text, /\| `CZ010` \| Praha \| 2 \| 1 \| 0 \| 0 \| 0 \(0\) \| 1 \| 0 \|/);
});

const o24 = (year: number, code: string, over: Partial<HospPregnancyO24Row>) => ({
  year,
  icd10_code: code,
  subcode_label_cs: `Popis ${code}`,
  subcode_label_en: code,
  suppression_flag: "none" as const,
  total_cases: 120,
  share_of_year_pct: 50,
  under_30_cases: 40,
  age_30_plus_cases: 80,
  with_surgery_cases: 30,
  pct_surgery: 25,
  ...over,
});

test("renderPregnancyO24ReportLines: latest year only, hidden cells print no number, zero total has no share", () => {
  assert.deepEqual(renderPregnancyO24ReportLines([]), []);
  const lines = renderPregnancyO24ReportLines([
    o24(2023, "O24.0", { total_cases: 999 }),
    o24(2024, "O24.0", {}),
    o24(2024, "O24.4", {
      total_cases: null,
      under_30_cases: null,
      age_30_plus_cases: null,
      with_surgery_cases: null,
      pct_surgery: null,
    }),
    o24(2024, "O24.9", { total_cases: 0, with_surgery_cases: 0, pct_surgery: null }),
  ]);
  assert.match(lines[0]!, /\(2024, NRHZS NR-04-40, pokrytí 2023–2024\)/);
  const rowOf = (code: string) => lines.find((l) => l.startsWith(`| \`${code}\``))!;
  assert.ok(!lines.join("\n").includes("999"), "an older year must not be listed");
  assert.equal(rowOf("O24.0"), "| `O24.0` | Popis O24.0 | 120 | 40 | 80 | 30 | 25 % |");
  assert.equal(
    rowOf("O24.4"),
    "| `O24.4` | Popis O24.4 | skryto (ochrana soukromí) | skryto (ochrana soukromí) | skryto (ochrana soukromí) | skryto (ochrana soukromí) | skryto (ochrana soukromí) |"
  );
  assert.equal(rowOf("O24.9"), "| `O24.9` | Popis O24.9 | 0 | 40 | 80 | 0 | - |");
});

const measures = (over: Record<string, unknown> = {}) => ({
  year: 2024,
  provisional: false,
  months_covered: 12,
  device_category: "cgm_sensor",
  age_group: "0-19",
  suppression_flag: "none" as const,
  prescribing_sites: 10,
  person_months: 150,
  mean_monthly_persons: 12.5,
  quantity: 300,
  reimbursement_czk: 1000,
  ...over,
});

test("renderPrescribingSection: latest full year, hidden cells say skryto, missing cells are 0", () => {
  assert.deepEqual(renderPrescribingSection([], []), []);
  const provisionalOnly = [
    { ...measures({ provisional: true }), region_code: "CZ010", region_name: "Praha" },
  ] as PrescribingRegionRow[];
  assert.deepEqual(renderPrescribingSection(provisionalOnly, []), []);

  const regions = [
    { ...measures(), region_code: "CZ010", region_name: "Praha" },
    // Hidden cell: the value must not leak even though the fixture still holds a number.
    {
      ...measures({
        age_group: "20+",
        suppression_flag: "primary",
        mean_monthly_persons: null,
        person_months: null,
        quantity: 777,
      }),
      region_code: "CZ010",
      region_name: "Praha",
    },
    {
      ...measures({ year: 2023, mean_monthly_persons: 99 }),
      region_code: "CZ010",
      region_name: "Praha",
    },
  ] as PrescribingRegionRow[];
  const sites = [
    {
      ...measures({ device_category: "insulin_pump", person_months: 1234 }),
      site_type: "cds_centre",
    },
    {
      ...measures({ device_category: "insulin_pump", age_group: "20+", person_months: null }),
      site_type: "cds_centre",
    },
  ] as PrescribingSiteTypeRow[];

  const text = renderPrescribingSection(regions, sites).join("\n");
  assert.match(text, /\(2024, ÚZIS NR-04-68\)/);
  assert.ok(!text.includes("99"), "an older year must not be printed");
  assert.ok(!text.includes("777"), "a hidden cell must not print a number");
  // Praha: CGM 0-19 = 12,5; CGM 20+ hidden; pump consumables missing = 0.
  assert.match(text, /\| Praha \| 12,5 \| skryto \| 0 \| 0 \|/);
  // cds_centre row: its pump person-months 1 234 (0-19) and a hidden 20+ cell.
  const cdsRow = text.split("\n").find((l) => l.startsWith(`| ${SITE_TYPE_LABELS_CS.cds_centre}`))!;
  assert.match(cdsRow, /\| 1\s234 \| skryto \|$/);
});
