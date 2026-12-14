// Thin CLI orchestrator generating `reports/cz-t1d-overview.md` from processed JSON outputs
// via pure section renderers in `src/report-devices.ts` and `src/report-registers.ts` (#161).
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { DistrictClinicSummary, RegionClinicSummary } from "../src/clinics.ts";
import { formatForRepo } from "../src/format-output.ts";
import type {
  PrescribingRegionRow,
  PrescribingSiteTypeRow,
} from "../src/device-prescribing-tables.ts";
import { renderDevicesAndInsulinsSections } from "../src/report-devices.ts";
import { renderPregnancyO24ReportLines } from "../src/report-pregnancy.ts";
import { renderPrescribingSection } from "../src/report-prescribing.ts";
import { renderRegistersAndProvenanceSections } from "../src/report-registers.ts";
import { renderSpecialtyPatientsReportLines } from "../src/report-specialty-patients.ts";
import type { CdsRegionNetworkRow } from "../src/cds-networks.ts";
import { DATASET_SCHEMAS } from "../src/schemas.ts";
import { renderCdsNetworksReportLines } from "../src/report-cds-networks.ts";
import { formatSourceRowsMillions, totalSourceRowsFromCoverage } from "../src/summary-metrics.ts";
import type { DiabetesTypeOverviewRow } from "../src/uzis-diabetes-types.ts";
import type { HospE10SubcodeRow, HospPregnancyO24Row } from "../src/uzis-hosp-4char.ts";
import type { HospitalizationYearRow } from "../src/uzis-hospitalizations.ts";
import type { DeviceInsurerRow } from "../src/uzis-insurers.ts";
import type { NdrTransitionCohortRow } from "../src/uzis-ndr-cohort.ts";
import type { NdrOnsetByAgeRow, NdrPediatricAgeBandRow } from "../src/uzis-ndr-pediatric.ts";
import type {
  NdrAgeSexTechRow,
  NdrRegionYearRow,
  NdrTransitionRow,
  NdrYearRow,
  NdrYouthOnsetRow,
} from "../src/uzis-ndr.ts";
import type { ProcedureE10Row } from "../src/uzis-procedures.ts";
import type { E10PatientSpecialtyRow } from "../src/uzis-specialty-patients.ts";
import type {
  DeviceAgeRow,
  DeviceE10Row,
  DeviceQuarterlyRow,
  InsulinAgeRow,
  InsulinE10Row,
  InsulinProductAgeRow,
} from "../src/uzis-stream.ts";
import type { VzpDeviceRow } from "../src/vzp.ts";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "data", "processed");
const REPORT_PATH = path.join(ROOT, "reports", "cz-t1d-overview.md");

async function readJson<T>(name: string): Promise<T> {
  return JSON.parse(await readFile(path.join(OUT_DIR, name), "utf8")) as T;
}

async function readOptionalJson<T>(name: string): Promise<T | null> {
  try {
    return await readJson<T>(name);
  } catch (err) {
    // Only an absent file is optional; a corrupt one must stop the run, not drop a report section.
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
}

async function main() {
  await mkdir(path.dirname(REPORT_PATH), { recursive: true });
  const prov = await readJson<{
    generatedAt: string;
    coverage: {
      uzisDevicesMaxQuarterByYear: Record<string, number>;
      uzisInsulinsMaxQuarterByYear: Record<string, number>;
      [key: string]: unknown;
    };
    sources: Record<string, { finalUrl: string; sha256: string; lastModified: string | null }>;
  }>("provenance.json");
  // The same total as summary-metrics.json and the READMEs: every input-row counter, each
  // distinct raw file once.
  const rawRowsLabel = formatSourceRowsMillions(totalSourceRowsFromCoverage(prov.coverage), "cs");

  const [
    vzp,
    devE10,
    devAge,
    devQuarterly,
    devInsurer,
    insE10,
    insAge,
    insProductsAge,
    clinics,
    clinicsByDistrict,
    clinicsSites,
    ndrTrends,
    ndrRegions,
    ndrTransition,
    ndrTransitionCohort,
    ndrAgeSex,
    ndrOnset,
    ndrPedBands,
    ndrOnsetByAge,
    hosp,
    hospSubcodes,
    hospByAge,
    procs,
    diabetesTypes,
  ] = await Promise.all([
    readJson<{ rows: VzpDeviceRow[] }>("vzp-diabetes-devices.json"),
    readJson<{ rows: DeviceE10Row[] }>("t1d-devices-e10.json"),
    readJson<{ rows: DeviceAgeRow[] }>("t1d-devices-by-age.json"),
    readOptionalJson<{ rows: DeviceQuarterlyRow[] }>("t1d-devices-quarterly.json"),
    readOptionalJson<{ rows: DeviceInsurerRow[] }>("t1d-devices-by-insurer.json"),
    readJson<{ rows: InsulinE10Row[] }>("t1d-insulins-e10.json"),
    readJson<{ rows: InsulinAgeRow[] }>("t1d-insulins-by-age.json"),
    readOptionalJson<{ rows: InsulinProductAgeRow[] }>("t1d-insulins-products-by-age.json"),
    readJson<{
      totalSites: number;
      adultSites?: number;
      paediatricSites: number;
      bothSites?: number;
      rows: RegionClinicSummary[];
    }>("t1d-clinics-by-region.json"),
    readOptionalJson<{
      districtsWithPaediatricSpecialty: number;
      districtsWithoutPaediatricSpecialty: number;
      rows: DistrictClinicSummary[];
    }>("t1d-clinics-by-district.json"),
    readOptionalJson<{
      totalSitesAll: number;
      publishedLegalEntitySites: number;
      excludedNaturalPersonSites: number;
    }>("t1d-clinics-sites.json"),
    readOptionalJson<{ years: number[]; rows: NdrYearRow[] }>("t1d-ndr-trends.json"),
    readOptionalJson<{ years: number[]; rows: NdrRegionYearRow[] }>("t1d-ndr-by-region.json"),
    readOptionalJson<{ rows: NdrTransitionRow[] }>("t1d-ndr-transition.json"),
    readOptionalJson<{ rows: NdrTransitionCohortRow[] }>("t1d-ndr-transition-cohort.json"),
    readOptionalJson<{ rows: NdrAgeSexTechRow[] }>("t1d-ndr-age-sex-tech.json"),
    readOptionalJson<{ rows: NdrYouthOnsetRow[] }>("t1d-ndr-onset-adoption.json"),
    readOptionalJson<{ rows: NdrPediatricAgeBandRow[] }>("t1d-ndr-pediatric-age-bands.json"),
    readOptionalJson<{ rows: NdrOnsetByAgeRow[] }>("t1d-ndr-onset-by-age.json"),
    readOptionalJson<{ years: number[]; rows: HospitalizationYearRow[] }>(
      "t1d-hospitalizations-e10.json"
    ),
    readOptionalJson<{ years: number[]; rows: HospE10SubcodeRow[] }>(
      "t1d-hospitalizations-e10-subcodes.json"
    ),
    readOptionalJson<{
      rows: Array<{
        year: number;
        age_from: number;
        total_cases: number | null;
        urgent_cases: number | null;
        planned_cases: number | null;
        other_admission_cases: number | null;
      }>;
    }>("t1d-hospitalizations-by-age.json"),
    readOptionalJson<{ years: number[]; rows: ProcedureE10Row[] }>("t1d-procedures-e10.json"),
    readOptionalJson<{ rows: DiabetesTypeOverviewRow[] }>("t1d-diabetes-types-overview.json"),
  ]);

  const headerLines = [
    "# Diabetes 1. typu v Česku: přehled z otevřených dat",
    "",
    `Vygenerováno automaticky: **${prov.generatedAt.slice(0, 10)}** · Licence zpracování: **CC BY 4.0** (primární zdroje: ÚZIS ČR, ČSÚ, VZP ČR a SÚKL) · [Pro lékaře](../docs/pro-lekare.md) · [Metodika](../METHODOLOGY.md).`,
    "",
    `Nezávislé komunitní zpracování z ${rawRowsLabel} vstupních řádků veřejných dat ÚZIS ČR, ČSÚ, VZP ČR a SÚKL (${DATASET_SCHEMAS.length} tabulek, 1994–2026) bez záruky úplnosti a bezchybnosti; interpretace zatím neprošly formální odbornou recenzí klinického diabetologa ani epidemiologa a neslouží jako lékařská ani právní rada. Připomínky a opravy vítány v [GitHub Issues](https://github.com/SheVyY/t1d-cz-data/issues).`,
    "",
    "> **Metodická zásada ÚZIS (NRHZS):** Počty unikátních pacientů se nikdy nesčítají napříč různými kódy, podkódy `E100`–`E109`, léky, odbornostmi ani doklady. Na eReceptech (`doklad 10`, `NR-04-80`) diagnóza chybí zhruba u 84,5 % pacientů, zatímco na poukazech sk. 05 (`doklad 13`, `NR-04-82`) je vyplněna v 99,999 % záznamů; proto uvádíme odděleně celostátní věkové pohledy a explicitní řezy `E10`. Pouze šest tabulek agregovaných přímo v ÚZIS z `NR-04-82` a `NR-04-80` zachovává původní detail ÚZIS včetně malých buněk `1–4`; tabulky výkonů a odborností (`NR-04-77`, `NR-04-78`, `NR-04-79`), všechny vlastní agregace (`NR-18-01`, `NR-05-01`, `NR-04-40`, `NR-04-46`, `NR-04-68`, SÚKL) a přehled typů diabetu buňky `1–4` skrývají (`< 5` SDC), zatímco `NR-04-30` uvádí koruny a balení. Viz `METHODOLOGY.md`.",
    "",
  ];

  const {
    lines: deviceLines,
    fullDevYear,
    latestDevYear,
  } = renderDevicesAndInsulinsSections({
    vzpRows: vzp.rows,
    devE10Rows: devE10.rows,
    devAgeRows: devAge.rows,
    devQuarterlyRows: devQuarterly?.rows ?? [],
    devInsurerRows: devInsurer?.rows ?? [],
    insE10Rows: insE10.rows,
    insAgeRows: insAge.rows,
    insProductsAgeRows: insProductsAge?.rows ?? [],
    uzisDevicesMaxQuarterByYear: prov.coverage.uzisDevicesMaxQuarterByYear,
    uzisInsulinsMaxQuarterByYear: prov.coverage.uzisInsulinsMaxQuarterByYear,
  });

  const registerLines = renderRegistersAndProvenanceSections({
    clinics,
    clinicsByDistrict,
    clinicsSites,
    ndrTrends,
    ndrRegions,
    ndrTransition,
    ndrTransitionCohort,
    ndrAgeSex,
    ndrOnset,
    ndrPedBands,
    ndrOnsetByAge,
    hosp,
    hospSubcodes,
    hospByAge,
    procs,
    diabetesTypes,
    fullDevYear,
    latestDevYear,
    uzisDevicesMaxQuarterByYear: prov.coverage.uzisDevicesMaxQuarterByYear,
    sources: prov.sources,
  });

  // The prescribing and ČDS specialised networks subsections belong to section 5 (care sites), right before section 6.
  const [prescribingByRegion, prescribingBySite, cdsNetworks, pregnancyO24, specialtyPatients] =
    await Promise.all([
      readOptionalJson<{ rows: PrescribingRegionRow[] }>("t1d-device-prescribing-by-region.json"),
      readOptionalJson<{ rows: PrescribingSiteTypeRow[] }>(
        "t1d-device-prescribing-by-site-type.json"
      ),
      readOptionalJson<{ rows: CdsRegionNetworkRow[] }>("t1d-cds-networks-by-region.json"),
      readOptionalJson<{ rows: HospPregnancyO24Row[] }>("t1d-pregnancy-hospitalizations-o24.json"),
      readOptionalJson<{ rows: E10PatientSpecialtyRow[] }>("t1d-patients-by-specialty.json"),
    ]);
  const section5Extra = [
    ...renderPrescribingSection(prescribingByRegion?.rows ?? [], prescribingBySite?.rows ?? []),
    ...renderCdsNetworksReportLines(cdsNetworks?.rows ?? []),
  ];
  const section6 = registerLines.findIndex((l) => l.startsWith("## 6."));
  if (section6 >= 0) registerLines.splice(section6, 0, ...section5Extra);
  else registerLines.push(...section5Extra);

  const extraSection7Lines = renderPregnancyO24ReportLines(pregnancyO24?.rows ?? []);
  const section8 = registerLines.findIndex((l) => l.startsWith("## 8."));
  if (extraSection7Lines.length > 0) {
    if (section8 >= 0) registerLines.splice(section8, 0, ...extraSection7Lines);
    else registerLines.push(...extraSection7Lines);
  }
  const extraSection8Lines = renderSpecialtyPatientsReportLines(specialtyPatients?.rows ?? []);
  const section9 = registerLines.findIndex((l) => l.startsWith("## 9."));
  if (extraSection8Lines.length > 0) {
    if (section9 >= 0) registerLines.splice(section9, 0, ...extraSection8Lines);
    else registerLines.push(...extraSection8Lines);
  }
  const bodyLines = [...deviceLines, ...registerLines];
  const githubAnchorSlug = (heading: string) =>
    heading
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]/gu, "")
      .trim()
      .replace(/\s+/g, "-");
  const tocEntries = bodyLines
    .filter((l) => l.startsWith("## ") || l.startsWith("### "))
    .map((l) => {
      const isSub = l.startsWith("### ");
      const title = l.slice(isSub ? 4 : 3).trim();
      return `${isSub ? "  - " : "- "}[${title}](#${githubAnchorSlug(title)})`;
    });
  const tocLines = tocEntries.length > 0 ? ["## Obsah", "", ...tocEntries, ""] : [];

  const markdown = [...headerLines, ...tocLines, ...bodyLines].join("\n");
  await writeFile(REPORT_PATH, await formatForRepo(markdown, REPORT_PATH));
  console.log(`Report uložen: ${REPORT_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
