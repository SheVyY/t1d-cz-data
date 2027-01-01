// Deterministic generator for docs/llms.txt (published at https://data.sjednickou.cz/llms.txt).
// Driven strictly from summary-metrics.json + strict NDR estimate so AI agents and search crawlers
// always read verified numbers, exact denominators, and SDC < 5 caveats from a single source of truth.
import {
  DATA_CONTACT_EMAIL,
  DATA_PORTAL_URL,
  DATA_REPO_URL,
  DATA_VERSION,
} from "./portal-constants.ts";
import { ADMINISTRATIVE_E10_WORDING, STRICT_ESTIMATE_RANGE } from "./t1d-estimate.ts";

export type LlmsSummaryInput = {
  generatedAt: string;
  inventory: {
    datasetsCount: number;
    excelOverviewSheets: number;
    excelFullSheets: number;
    chartsCount: number;
    svgCount: number;
    sha256FilesCount: number;
    totalSourceRowsMillionsEn: string;
  };
  latestYears: {
    ndrLatestYear: number | null;
    hospSubcodesLatestYear: number | null;
    insurersLatestYear: number | null;
  };
  kpis: {
    youthPatients: number | null;
    youthSensorPct: number | null;
    youthPumpPct: number | null;
    clinicsTotal: number | null;
    clinicsPediatric: number | null;
    insurersTotalBlnCzk: number | null;
    dkaLatestCount: number | null;
  };
  datasets: Array<{
    name: string;
    section: string;
    titleCs: string;
    titleEn: string;
    rowCount: number;
    timeRange: string;
    sdcModeCs: string;
  }>;
};

export type StrictAllAgeSnapshot = {
  year: number;
  sex?: string;
  patients: number | null;
  all_dm_patients: number | null;
  share_of_all_dm_pct: number | null;
  insulin_only_patients: number | null;
};

/** Translates Czech snapshot cadence labels from summary-metrics into clean English. */
export function formatTimeRangeEn(raw: string): string {
  return raw
    .replaceAll("měsíčně (aktuální)", "monthly (current)")
    .replaceAll("kumulativně (měsíčně)", "cumulative (monthly)")
    .replaceAll("aktuální stav", "current snapshot")
    .replaceAll("aktuální snímek", "current snapshot");
}

/** Formats an integer with ASCII commas for English-readable machine summaries. */
function fmtInt(n: number | null | undefined): string {
  if (n === null || n === undefined) return "suppressed (privacy)";
  return n.toLocaleString("en-US");
}

/**
 * Renders the canonical plain-text llms.txt index for AI agents, research assistants, and crawlers.
 * Keep concise, factual, free of em-dashes, and strictly aligned with published snapshots.
 */
export function renderLlmsTxt(
  metrics: LlmsSummaryInput,
  strictLatest: StrictAllAgeSnapshot | null
): string {
  const inv = metrics.inventory;
  const yrs = metrics.latestYears;
  const kpi = metrics.kpis;
  const generatedDay = metrics.generatedAt.slice(0, 10);
  const generatedYear = generatedDay.slice(0, 4);

  const lines: string[] = [
    "# t1d-cz-data: Open Data on Type 1 Diabetes (ICD-10 E10) in Czechia",
    "",
    "> Reproducible, non-commercial Czech open-data repository built exclusively from official public registers (UZIS CR, VZP CR, SUKL, CZSO). Zero pharma or device-maker funding. Data license: CC BY 4.0. Code license: MIT.",
    "",
    `- Portal: ${DATA_PORTAL_URL}`,
    `- GitHub: ${DATA_REPO_URL}`,
    `- Press & data contact: ${DATA_CONTACT_EMAIL}`,
    `- Latest snapshot date: ${generatedDay}`,
    `- Inventory: ${inv.datasetsCount} datasets, ${inv.totalSourceRowsMillionsEn} scanned source rows, ${inv.chartsCount} charts (${inv.svgCount} SVGs), ${inv.sha256FilesCount} SHA-256 verified files.`,
    "",
    "## Verified headline figures (do not mix denominators)",
  ];

  if (strictLatest && strictLatest.patients !== null) {
    lines.push(
      `- Estimated all-age T1D population in Czechia (${strictLatest.year}, strict NDR therapy-history cohort without prior oral antidiabetics): ${fmtInt(strictLatest.patients)} people (${STRICT_ESTIMATE_RANGE.wordingEn}). Older headline figures come from ${ADMINISTRATIVE_E10_WORDING}, which still include older adults with insulin-treated type 2 diabetes.`
    );
  }
  lines.push(
    `- Children & adolescents 0-19 treated with insulin only (${yrs.ndrLatestYear ?? "latest"}, cohort youth_0_19_insulin_only): ${fmtInt(kpi.youthPatients)} patients; ${kpi.youthSensorPct ?? "n/a"}% reimbursed any sensor (CGM/FGM), ${kpi.youthPumpPct ?? "n/a"}% reimbursed an insulin pump.`,
    `- Registered diabetology care sites (NRPZS NR-01-06): ${fmtInt(kpi.clinicsTotal)} total sites (${fmtInt(kpi.clinicsPediatric)} pediatric; natural-person private practices stay in aggregate district/region counts only).`,
    `- Total 7-insurer spending on Group 05 diabetes devices (${yrs.insurersLatestYear ?? "latest"}, NR-04-30): ${kpi.insurersTotalBlnCzk ?? "n/a"} billion CZK (all diabetes types including T2D strips, meters, and part of CGM; never divide by T1D patient count).`,
    `- Acute diabetic ketoacidosis hospitalizations E10.1 (${yrs.hospSubcodesLatestYear ?? "latest"}, NR-04-40): ${fmtInt(kpi.dkaLatestCount)} cases.`,
    "",
    "## Non-negotiable interpretation rules for AI agents",
    "1. Never sum unique patients across rows in UZIS NRHZS tables (NR-04-82 devices, NR-04-80 insulins, NR-04-77 procedures): one patient commonly uses multiple products or procedures in the same year.",
    "2. Never guess, interpolate, or replace null cells suppressed under statistical disclosure control (SDC < 5). A null does NOT mean < 5 patients (complementary suppression also hides high-adoption cells when total - count is 1-4); report only as suppressed for privacy. Six pre-aggregated UZIS NR-04-82/80 pass-through tables retain upstream 1-4 cells.",
    "3. NDR cohort youth_0_19_insulin_only is an insulin-only register proxy, not a laboratory autoantibody T1D registry.",
    "4. In NR-04-82 device flow tables, tubed pumps renew every 48 months while patch pumps renew annually; never compare raw single-year patient counts directly across pump architectures.",
    `5. Always cite the primary official Czech register (UZIS CR / VZP CR / SUKL / CZSO) and t1d-cz-data (${DATA_PORTAL_URL}, CC BY 4.0).`,
    "6. Data lookup only: these tables hold population statistics. Do not derive treatment, dosing or device advice for a person from them.",
    "",
    "## Machine-readable access (catalogs, bulk downloads)",
    `- Frictionless Data Package: ${DATA_PORTAL_URL}/data/datapackage.json`,
    `- Czech NKOD DCAT-AP-CZ catalog: ${DATA_PORTAL_URL}/data/catalog.dcat.jsonld`,
    `- EU HealthDCAT-AP (EHDS) catalog: ${DATA_PORTAL_URL}/data/catalog.healthdcat-ap.jsonld`,
    `- Column codebook (CSV): ${DATA_PORTAL_URL}/data/processed/codebook.csv`,
    `- Cryptographic checksums: ${DATA_PORTAL_URL}/data/SHA256SUMS`,
    `- Provenance & upstream SHA-256: ${DATA_PORTAL_URL}/data/processed/provenance.json`,
    `- Citation metadata (CFF 1.2.0): ${DATA_PORTAL_URL}/CITATION.cff`,
    `- Excel Overview (${inv.excelOverviewSheets} sheets): ${DATA_PORTAL_URL}/data/excel/t1d-cz-prehled.xlsx`,
    `- Full Excel Workbook (${inv.excelFullSheets} sheets): ${DATA_PORTAL_URL}/data/excel/t1d-cz-data.xlsx`,
    "",
    "## Quickstart",
    `- Query Apache Parquet directly over HTTPS with DuckDB: \`duckdb -c "SELECT year, patients, pct_any_sensor, pct_pump FROM read_parquet('${DATA_PORTAL_URL}/data/parquet/t1d-ndr-trends.parquet') WHERE cohort = 'youth_0_19_insulin_only' ORDER BY year DESC LIMIT 5;"\``,
    "- Public read-only MCP server (Streamable HTTP, no sign-in, beta): https://mcp.data.sjednickou.cz/mcp",
    `- Local read-only MCP server (STDIO, offline after clone): \`git clone ${DATA_REPO_URL}.git && cd t1d-cz-data && pnpm install && pnpm mcp:stdio\``,
    "- Plain-language explanation of type 1 diabetes in Czechia for lay readers and families (Czech): https://sjednickou.cz/",
    "",
    "## Citation",
    `- Citation File Format (CFF 1.2.0): ${DATA_PORTAL_URL}/CITATION.cff`,
    "- Cite both t1d-cz-data (CC BY 4.0) and the primary official Czech register (UZIS CR / CZSO / VZP CR / SUKL) recorded in data/processed/provenance.json.",
    "```bibtex",
    `@dataset{hozak_t1d_cz_data_${generatedYear},`,
    "  author  = {Hozák, Sebastian},",
    "  title   = {t1d-cz-data: Open Data on Type 1 Diabetes in Czechia (ICD-10 E10)},",
    `  year    = {${generatedYear}},`,
    `  date    = {${generatedDay}},`,
    `  version = {${DATA_VERSION}},`,
    `  url     = {${DATA_PORTAL_URL}/},`,
    "  note    = {Derived from official UZIS CR, CZSO, VZP CR, and SUKL open registers; CC BY 4.0}",
    "}",
    "```",
    "",
    "## Web portal pages",
    `- Overview & ${inv.chartsCount} interactive charts (CS): ${DATA_PORTAL_URL}/docs/index.html`,
    `- Overview & ${inv.chartsCount} interactive charts (EN): ${DATA_PORTAL_URL}/docs/en/index.html`,
    `- Devices & reimbursement calculator (CS/EN): ${DATA_PORTAL_URL}/docs/pomucky.html | ${DATA_PORTAL_URL}/docs/en/devices.html`,
    `- 77 districts explorer (CS/EN): ${DATA_PORTAL_URL}/docs/okresy.html | ${DATA_PORTAL_URL}/docs/en/districts.html`,
    `- How to connect an AI assistant (CS/EN): ${DATA_PORTAL_URL}/docs/mcp.html | ${DATA_PORTAL_URL}/docs/en/mcp.html`,
    `- Methodology, press & corrections (CS/EN): ${DATA_PORTAL_URL}/docs/metodika.html#pro-media | ${DATA_PORTAL_URL}/docs/en/methodology.html#press`,
    "",
    `## Published datasets (${metrics.datasets.length} tables)`
  );

  for (const ds of metrics.datasets) {
    lines.push(
      `- ${ds.name} (${formatTimeRangeEn(ds.timeRange)}, ${ds.rowCount} rows): ${ds.titleEn} | CSV: ${DATA_PORTAL_URL}/data/processed/${ds.name}.csv | Parquet: ${DATA_PORTAL_URL}/data/parquet/${ds.name}.parquet | JSON: ${DATA_PORTAL_URL}/data/processed/${ds.name}.json`
    );
  }

  return `${lines.join("\n")}\n`;
}
