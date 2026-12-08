// Contract entries for the NDR (diabetes register) files.
import {
  rowsOf,
  newest,
  firstMissing,
  years,
  atLeast,
  perGroup,
  CHILD_BANDS,
  SITE_BANDS,
  YOUTH,
  SUPPRESSION_FLAG,
  type FileContract,
} from "./contract-spec-types.ts";

export const CONTRACT_NDR: readonly FileContract[] = [
  {
    file: "t1d-ndr-trends",
    header: { generatedAt: "timestamp", source: "url", years: "array" },
    fields: {
      year: "integer",
      cohort: "string",
      patients: "integer",
      with_pump: "integer?",
      with_any_sensor: "integer?",
      pct_pump: "number?",
      pct_any_sensor: "number?",
    },
    subset: { where: { cohort: YOUTH }, fields: { pct_pump: "number", pct_any_sensor: "number" } },
    requires: [
      {
        cs: `kohorta \`${YOUTH}\` má aspoň 10 let včetně roku o deset let staršího než nejnovější a oba její podíly (\`pct_pump\`, \`pct_any_sensor\`) jsou vždy vyplněné`,
        problem: (file) => {
          const youth = rowsOf(file).filter((r) => r.cohort === YOUTH);
          if (youth.length < 10) return `${youth.length} years of ${YOUTH}, need 10`;
          return firstMissing(youth, [{ year: newest(youth) - 10 }]);
        },
      },
    ],
  },
  {
    file: "t1d-ndr-strict-insulin-only",
    fields: {
      year: "integer",
      age_band: "string",
      sex: "string",
      ...SUPPRESSION_FLAG,
      patients: "integer?",
      all_dm_patients: "integer?",
      share_of_all_dm_pct: "number?",
      insulin_only_patients: "integer?",
      prior_history_years: "integer",
    },
    requires: [
      {
        cs: 'aspoň 10 let a nejnovější rok má pro `age_band = "all"`, `sex = "all"` vyplněné `patients`, `all_dm_patients` i `prior_history_years >= 10` a řádky `female`/`male` pro `all`, `0-19`, `20-39`, `40-59` a `60+`',
        problem: (file) => {
          const rows = rowsOf(file);
          const allYears = years(rows);
          if (allYears.length < 10) return `${allYears.length} years, need 10`;
          const last = allYears.at(-1)!;
          const top = rows.find((r) => r.year === last && r.age_band === "all" && r.sex === "all");
          if (!top) return `missing ${last} all/all row`;
          if (typeof top.patients !== "number" || top.patients < 20_000) {
            return `unexpected strict patients in ${last}: ${String(top.patients)}`;
          }
          if (typeof top.all_dm_patients !== "number" || top.all_dm_patients < 500_000) {
            return `unexpected all_dm_patients in ${last}: ${String(top.all_dm_patients)}`;
          }
          if (!(Number(top.prior_history_years) >= 10)) {
            return `prior_history_years=${String(top.prior_history_years)}, need >= 10`;
          }
          return firstMissing(
            rows,
            ["all", "0-19", "20-39", "40-59", "60+"].flatMap((age_band) =>
              ["female", "male"].map((sex) => ({ year: last, age_band, sex }))
            )
          );
        },
      },
    ],
  },
  {
    file: "t1d-ndr-onset-adoption",
    fields: {
      year: "integer",
      ...SUPPRESSION_FLAG,
      new_patients: "integer",
      with_sensor_y0: "integer?",
      with_pump_y0: "integer?",
      with_pump_and_cgm_y0: "integer?",
    },
    requires: [atLeast(10, "aspoň 10 let")],
  },
  {
    file: "t1d-ndr-age-sex-tech",
    fields: {
      year: "integer",
      age_band: "string",
      sex: "string",
      ...SUPPRESSION_FLAG,
      patients: "integer",
      with_any_sensor: "integer?",
      with_pump: "integer?",
      with_pump_and_cgm: "integer?",
    },
    requires: [
      {
        cs: 'řada začíná nejpozději rokem 2018 a každý rok má řádek `sex = "all"` pro pásma `0-19`, `20-29` a `30-39`',
        problem: (file) => {
          const all = years(rowsOf(file));
          if (!(all[0]! <= 2018)) return `first year is ${all[0]}, need 2018 or earlier`;
          return firstMissing(
            rowsOf(file),
            all.flatMap((year) => SITE_BANDS.map((age_band) => ({ year, age_band, sex: "all" })))
          );
        },
      },
      {
        cs: "řádky `female` a `male` jsou pro pásmo `0-19` v každém roce a pro pásma `20-29` a `30-39` v nejnovějším roce",
        problem: (file) => {
          const rows = rowsOf(file);
          const last = newest(rows);
          const wanted = ["female", "male"].flatMap((sex) => [
            ...years(rows).map((year) => ({ year, age_band: "0-19", sex })),
            ...SITE_BANDS.map((age_band) => ({ year: last, age_band, sex })),
          ]);
          return firstMissing(rows, wanted);
        },
      },
      {
        cs: 'v nejnovějším roce má `sex = "all"` aspoň 5 pásem a v pásmech do 39 let vyplněné `with_any_sensor`, `with_pump` i `with_pump_and_cgm`',
        problem: (file) => {
          const rows = rowsOf(file);
          const latest = rows.filter((r) => r.year === newest(rows) && r.sex === "all");
          if (latest.length < 5) return `${latest.length} bands for sex=all in the newest year`;
          const hidden = latest.find(
            (r) =>
              SITE_BANDS.includes(String(r.age_band)) &&
              ["with_any_sensor", "with_pump", "with_pump_and_cgm"].some((c) => r[c] === null)
          );
          return hidden ? `a count is null in band ${String(hidden.age_band)}` : null;
        },
      },
    ],
  },
  {
    file: "t1d-ndr-pediatric-age-bands",
    fields: {
      year: "integer",
      age_band: "string",
      sex: "string",
      ...SUPPRESSION_FLAG,
      patients: "integer?",
      with_pump: "integer?",
      with_any_sensor: "integer?",
    },
    requires: [
      {
        cs: 'nejnovější rok i rok o deset let starší mají pro `sex = "all"` pásma `0-4`, `5-9`, `10-14` a `15-19`',
        problem: (file) => {
          const last = newest(rowsOf(file));
          return firstMissing(
            rowsOf(file),
            [last - 10, last].flatMap((year) =>
              CHILD_BANDS.map((age_band) => ({ year, age_band, sex: "all" }))
            )
          );
        },
      },
    ],
  },
  {
    file: "t1d-ndr-onset-by-age",
    fields: {
      window: "string",
      age_band: "string",
      sex: "string",
      ...SUPPRESSION_FLAG,
      new_patients_y0: "integer?",
      persistent_y0_y1: "integer?",
    },
    requires: [
      {
        cs: '`window` má tvar `RRRR-RRRR` a nejnovější okno má pro `sex` `"all"`, `"female"` i `"male"` pásma `0-4`, `5-9`, `10-14` a `15-19` a pro `"all"` i pásma `20-24` až `35-39`',
        problem: (file) => {
          const rows = rowsOf(file);
          const bad = rows.find((r) => {
            const m = /^(\d{4})-(\d{4})$/.exec(String(r.window));
            return !m || Number(m[1]) > Number(m[2]);
          });
          if (bad) return `window "${String(bad.window)}" is not YYYY-YYYY`;
          const end = (w: unknown) => Number(String(w).split("-").at(-1));
          const window = rows
            .map((r) => r.window)
            .sort((a, b) => end(a) - end(b))
            .at(-1);
          return firstMissing(rows, [
            ...["all", "female", "male"].flatMap((sex) =>
              CHILD_BANDS.map((age_band) => ({ window, age_band, sex }))
            ),
            ...["20-24", "25-29", "30-34", "35-39"].map((age_band) => ({
              window,
              age_band,
              sex: "all",
            })),
          ]);
        },
      },
    ],
  },
  {
    file: "t1d-ndr-by-district",
    fields: {
      year: "integer",
      district_code: "string",
      cohort: "string",
      ...SUPPRESSION_FLAG,
      patients: "integer?",
      pct_any_sensor: "number?",
      pct_pump: "number?",
      cgm_share_ci_low: "number?",
      cgm_share_ci_high: "number?",
    },
    requires: [
      perGroup(
        77,
        "district_code",
        ["year", "cohort"],
        "77 okresů (LAU-1) na každou kohortu a rok"
      ),
    ],
  },
  {
    file: "t1d-ndr-transition-cohort",
    fields: {
      cohort_id: "string",
      entry_year: "integer",
      entry_age: "integer",
      year: "integer",
      age: "integer",
      sex: "string",
      ...SUPPRESSION_FLAG,
      baseline_patients: "integer",
      observed_in_ndr: "integer?",
      with_any_sensor: "integer?",
      with_pump: "integer?",
      pct_any_sensor: "number?",
      pct_pump: "number?",
    },
    requires: [
      {
        cs: 'uzavřené kohorty `cohort_2018_age14` a `cohort_2018_age16`; `cohort_2018_age16` má pro `sex = "all"` aspoň 5 let a ve všech stejné `baseline_patients`',
        problem: (file) => {
          const rows = rowsOf(file);
          const gap = firstMissing(rows, [
            { cohort_id: "cohort_2018_age14" },
            { cohort_id: "cohort_2018_age16" },
          ]);
          if (gap) return gap;
          const followed = rows.filter(
            (r) => r.cohort_id === "cohort_2018_age16" && r.sex === "all"
          );
          if (followed.length < 5) return `${followed.length} years of cohort_2018_age16`;
          return new Set(followed.map((r) => r.baseline_patients)).size === 1
            ? null
            : "cohort_2018_age16 changes its baseline";
        },
      },
    ],
  },
  // Split by sex (#258): every key has its all, female and male row, and the all row is never hidden.
  {
    file: "t1d-ndr-trends-by-sex",
    fields: {
      year: "integer",
      cohort: "string",
      sex: "string",
      ...SUPPRESSION_FLAG,
      patients: "integer?",
      with_pump: "integer?",
      with_any_sensor: "integer?",
      deaths_in_year: "integer?",
      pct_pump: "number?",
      pct_any_sensor: "number?",
    },
    subset: { where: { sex: "all" }, fields: { patients: "integer" } },
    requires: [
      perGroup(3, "sex", ["year", "cohort"], "ženy, muži i celkem v každé kohortě a roce"),
    ],
  },
  {
    file: "t1d-ndr-by-region-sex",
    fields: {
      year: "integer",
      region_code: "string",
      region_name: "string",
      cohort: "string",
      sex: "string",
      ...SUPPRESSION_FLAG,
      patients: "integer?",
      with_pump: "integer?",
      with_any_sensor: "integer?",
      pct_pump: "number?",
      pct_any_sensor: "number?",
    },
    requires: [
      perGroup(3, "sex", ["year", "region_code", "cohort"], "ženy, muži i celkem v každém kraji"),
      // 14 regions plus CZ099 (residence unknown or abroad), as in `t1d-ndr-by-region`.
      perGroup(
        15,
        "region_code",
        ["year", "cohort", "sex"],
        "14 krajů a neuvedený kraj na každou kohortu, rok a pohlaví"
      ),
    ],
  },
  {
    file: "t1d-ndr-onset-adoption-by-sex",
    fields: {
      year: "integer",
      sex: "string",
      ...SUPPRESSION_FLAG,
      new_patients: "integer?",
      with_sensor_y0: "integer?",
      with_pump_y0: "integer?",
      with_pump_and_cgm_y0: "integer?",
    },
    subset: { where: { sex: "all" }, fields: { new_patients: "integer" } },
    requires: [
      atLeast(30, "aspoň 10 let po třech řádcích"),
      perGroup(3, "sex", ["year"], "dívky, chlapci i celkem v každém roce"),
    ],
  },
];
