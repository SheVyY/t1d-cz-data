// Contract entries for the procedures, hospital, device, clinic, VZP and SUKL files.
import {
  rowsOf,
  newest,
  firstMissing,
  years,
  atLeast,
  exactly,
  perGroup,
  edition,
  HOSPITAL_BANDS,
  SUPPRESSION_FLAG,
  GLUCAGON_FORMS,
  regionCodesProblem,
  suppressionValues,
  typeProblem,
  type Row,
  type FileContract,
} from "./contract-spec-types.ts";

export const CONTRACT_OTHER: readonly FileContract[] = [
  {
    file: "t1d-procedures-e10",
    fields: {
      year: "integer",
      procedure_code: "string",
      ...SUPPRESSION_FLAG,
      unique_patients: "integer?",
    },
    requires: [
      {
        cs: "v nejnovějším roce mají kódy `13022` a `09543` vyplněný `unique_patients` (aspoň 20 000 lidí)",
        problem: (file) => {
          const rows = rowsOf(file);
          const bad = ["13022", "09543"].find((code) => {
            const row = rows.find((r) => r.year === newest(rows) && r.procedure_code === code);
            return !(typeof row?.unique_patients === "number" && row.unique_patients >= 20_000);
          });
          return bad ? `procedure ${bad} has no usable count in the newest year` : null;
        },
      },
    ],
  },
  {
    file: "t1d-patients-by-specialty",
    header: { years: "array" },
    fields: {
      year: "integer",
      specialty_code: "string",
      specialty_name_cs: "string",
      specialty_name_en: "string",
      specialty_group: "string",
      ...SUPPRESSION_FLAG,
      unique_patients: "integer?",
    },
    requires: [
      {
        cs: "aspoň 16 let od roku 2010 a v nejnovějším roce má odbornosti `103`, `705`, `001`, `301`, `108`, `209`, `006`, `916` a `901`",
        problem: (file) => {
          const rows = rowsOf(file);
          const yrs = years(rows);
          if (yrs.length < 16 || yrs[0] !== 2010)
            return `years ${yrs.join(",")}, need >= 16 from 2010`;
          const last = newest(rows);
          return firstMissing(
            rows,
            ["103", "705", "001", "301", "108", "209", "006", "916", "901"].map(
              (specialty_code) => ({ year: last, specialty_code })
            )
          );
        },
      },
    ],
  },
  {
    file: "t1d-hospitalizations-e10",
    fields: {
      year: "integer",
      total_cases: "integer",
      urgent_cases: "integer",
      planned_cases: "integer",
      youth_0_19_cases: "integer",
      youth_0_19_urgent_cases: "integer",
    },
    requires: [atLeast(30, "aspoň 30 let")],
  },
  {
    file: "t1d-hospitalizations-by-age",
    fields: {
      year: "integer",
      age_band: "string",
      total_cases: "integer?",
      urgent_cases: "integer?",
    },
    requires: [
      {
        cs: "aspoň 5 let; každý rok má osm pětiletých pásem od `0-4` po `35-39` a je i v `t1d-hospitalizations-e10`",
        problem: (file, read) => {
          const all = years(rowsOf(file));
          if (all.length < 5) return `${all.length} years, need 5`;
          const yearly = rowsOf(read("t1d-hospitalizations-e10"));
          const orphan = all.find((year) => !yearly.some((r) => r.year === year));
          if (orphan !== undefined)
            return `year ${orphan} is missing from t1d-hospitalizations-e10`;
          return firstMissing(
            rowsOf(file),
            all.flatMap((year) => HOSPITAL_BANDS.map((age_band) => ({ year, age_band })))
          );
        },
      },
    ],
  },
  {
    file: "t1d-hospitalizations-e10-subcodes",
    header: { years: "array" },
    fields: {
      year: "integer",
      icd10_code: "string",
      ...SUPPRESSION_FLAG,
      total_cases: "integer?",
      youth_0_19_cases: "integer?",
      young_adult_20_39_cases: "integer?",
    },
    requires: [
      {
        cs: "aspoň 10 let a každý rok má kódy `E10.0` (kóma) i `E10.1` (ketoacidóza DKA)",
        problem: (file) => {
          const rows = rowsOf(file);
          const all = years(rows);
          if (all.length < 10) return `${all.length} years, need 10`;
          return firstMissing(
            rows,
            all.flatMap((year) => [
              { year, icd10_code: "E10.0" },
              { year, icd10_code: "E10.1" },
            ])
          );
        },
      },
    ],
  },
  {
    file: "t1d-devices-quarterly",
    header: { maxQuarterByYear: "object" },
    fields: { year: "integer", quarter: "integer", vzp_code: "string" },
    requires: [
      {
        cs: "`maxQuarterByYear` zná nejnovější rok a ten má aspoň 20 různých kódů",
        problem: (file) => {
          const rows = rowsOf(file);
          const last = newest(rows);
          const quarter = (file.maxQuarterByYear as Record<string, unknown> | undefined)?.[last];
          if (!(typeof quarter === "number" && quarter >= 1 && quarter <= 4))
            return `maxQuarterByYear has no quarter for ${last}`;
          const codes = new Set(rows.filter((r) => r.year === last).map((r) => r.vzp_code));
          return codes.size >= 20 ? null : `${codes.size} codes in ${last}, need 20`;
        },
      },
    ],
  },
  {
    file: "t1d-device-commuting-by-district",
    fields: {
      year: "integer",
      district_code: "string",
      category: "string",
      total_packages: "integer?",
      same_district_prescribed_packages: "integer?",
      out_of_district_prescribed_packages: "integer?",
      national_out_of_district_prescribing_pct: "number",
    },
    requires: [
      perGroup(
        77,
        "district_code",
        ["year", "category"],
        "přesně 77 okresů na každou kategorii a rok"
      ),
      {
        cs: "nejnovější rok má kategorie `cgm_sensor` a `insulin_pump` a na každém řádku bez skrytých počtů platí `same_district_prescribed_packages + out_of_district_prescribed_packages = total_packages`",
        problem: (file) => {
          const rows = rowsOf(file);
          const gap = firstMissing(
            rows,
            ["cgm_sensor", "insulin_pump"].map((category) => ({ year: newest(rows), category }))
          );
          if (gap) return gap;
          const off = rows.findIndex(
            (r) =>
              r.total_packages !== null &&
              r.same_district_prescribed_packages !== null &&
              r.out_of_district_prescribed_packages !== null &&
              Number(r.same_district_prescribed_packages) +
                Number(r.out_of_district_prescribed_packages) !==
                r.total_packages
          );
          return off < 0 ? null : `row ${off}: packages do not add up`;
        },
      },
    ],
  },
  {
    file: "t1d-clinics-by-region",
    header: {
      generatedAt: "timestamp",
      source: "url",
      totalSites: "integer",
      paediatricSites: "integer",
    },
    fields: {
      region_code: "string",
      region_name: "string",
      total_sites: "integer",
      adult_diabetology_sites: "integer",
      paediatric_diabetology_sites: "integer",
      both_diabetology_sites: "integer",
    },
    requires: [
      exactly(14, "14 krajů"),
      {
        cs: "`totalSites` je větší než 300",
        problem: (file) => (Number(file.totalSites) > 300 ? null : "totalSites is not above 300"),
      },
    ],
  },
  {
    file: "t1d-clinics-by-district",
    fields: {
      district_code: "string",
      district_name: "string",
      region_code: "string",
      total_sites: "integer",
      paediatric_diabetology_sites: "integer",
    },
    requires: [exactly(77, "77 okresů (LAU-1)")],
  },
  {
    file: "t1d-clinics-by-municipality",
    header: { totalSites: "integer", unlistedSites: "integer" },
    fields: {
      region_code: "string",
      district_code: "string",
      municipality: "string",
      total_sites: "integer",
      adult_diabetology_sites: "integer",
      paediatric_diabetology_sites: "integer",
      listed_sites: "integer",
      unlisted_sites: "integer",
    },
    requires: [
      {
        cs: "`listed_sites + unlisted_sites = total_sites` a součty odpovídají `t1d-clinics-sites`",
        problem: (file, read) => {
          const sum = (key: string) => rowsOf(file).reduce((n, row) => n + Number(row[key]), 0);
          const sites = read("t1d-clinics-sites");
          if (sum("listed_sites") !== sites.publishedLegalEntitySites) return "listed_sites differ";
          if (sum("unlisted_sites") !== sites.excludedNaturalPersonSites) return "unlisted differ";
          return sum("total_sites") === sites.totalSitesAll ? null : "total_sites differ";
        },
      },
    ],
  },
  {
    file: "t1d-cds-networks-by-region",
    header: {
      generatedAt: "timestamp",
      source: "url",
      verifiedAt: "string",
      cdsUrls: "object",
      institutionalSiteNetworks: "array",
    },
    fields: {
      region_code: "string",
      region_name: "string",
      adult_centres: "integer",
      paediatric_centres: "integer",
      total_centres: "integer",
      podiatry_sites: "integer",
      education_sites: "integer",
      psychology_sites: "integer",
      psychology_paediatric_sites: "integer",
      nutrition_sites: "integer",
    },
    requires: [exactly(14, "14 krajů")],
  },
  {
    file: "t1d-clinics-sites",
    header: {
      totalSitesAll: "integer",
      publishedLegalEntitySites: "integer",
      excludedNaturalPersonSites: "integer",
    },
    fields: {
      site_id: "string",
      name: "string",
      facility_type: "string",
      facility_kind: "string",
      adult: "boolean",
      paediatric: "boolean",
      region_code: "string",
      district_code: "string",
      municipality: "string",
      street: "string?",
      postcode: "string?",
      lat: "number?",
      lon: "number?",
      phone: "string?",
      web: "string?",
    },
    requires: [
      {
        cs: "aspoň 300 řádků; počet řádků je `publishedLegalEntitySites` a `publishedLegalEntitySites + excludedNaturalPersonSites = totalSitesAll`, což je `totalSites` v `t1d-clinics-by-region` (jen právnické osoby a nemocnice; soukromé ordinace fyzických osob zůstávají v součtech)",
        problem: (file, read) => {
          const rows = rowsOf(file).length;
          if (rows < 300) return `${rows} rows, need 300`;
          if (rows !== file.publishedLegalEntitySites) return "rows != publishedLegalEntitySites";
          const total =
            Number(file.publishedLegalEntitySites) + Number(file.excludedNaturalPersonSites);
          if (total !== file.totalSitesAll) return "published + excluded != totalSitesAll";
          return read("t1d-clinics-by-region").totalSites === file.totalSitesAll
            ? null
            : "totalSitesAll differs from t1d-clinics-by-region.totalSites";
        },
      },
    ],
  },
  {
    file: "vzp-diabetes-devices",
    header: { source: "url" },
    fields: {
      vzp_code: "string",
      group_code: "string",
      category: "string",
      reimbursement_group: "string?",
      name: "string",
      supplement: "string?",
      manufacturer: "string?",
      distributor: "string?",
      prescription_limit: "string?",
      approval_flag: "string?",
      reimbursement_czk: "number?",
      quantity_limit: "integer?",
      period_months: "integer?",
      effective_date: "date?",
      annual_uhs_limit_czk: "number?",
    },
    requires: [
      atLeast(400, "aspoň 400 kódů"),
      {
        cs: "`source` končí názvem souboru vydání číselníku (`pzt<číslo>p.xlsx`)",
        problem: (file) => (edition(file.source) > 0 ? null : "source names no codebook edition"),
      },
      {
        cs: 'aspoň 200 kódů má `group_code = "05"` a `DIA` v `prescription_limit`; hrazený kód (`reimbursement_czk > 0`) existuje pro kategorie `insulin_pump`, `glucometer` a `cgm_sensor` i pro skupiny `05.03.01.01` (pera) a `05.01.01.01` (odběrová pera)',
        problem: (file) => {
          const rows = rowsOf(file);
          const dia = rows.filter(
            (r) =>
              r.group_code === "05" &&
              String(r.prescription_limit ?? "")
                .split(/,\s*/)
                .includes("DIA")
          );
          if (dia.length < 200) return `${dia.length} DIA codes in group 05, need 200`;
          const paid = rows.filter((r) => Number(r.reimbursement_czk ?? 0) > 0);
          return firstMissing(paid, [
            { category: "insulin_pump" },
            { category: "glucometer" },
            { category: "cgm_sensor" },
            { reimbursement_group: "05.03.01.01" },
            { reimbursement_group: "05.01.01.01" },
          ]);
        },
      },
    ],
  },
  {
    file: "vzp-reimbursement-changelog",
    header: {
      generatedAt: "timestamp",
      source: "url",
      sources: "array",
      editions: "array",
      watchedCategories: "array",
    },
    fields: {
      previous_version: "integer",
      current_version: "integer",
      effective_date: "date",
      change_type: "string",
      vzp_code: "string",
      category: "string",
      reimbursement_group: "string?",
      name: "string",
      manufacturer_name: "string?",
      changed_field: "string",
      before_value: "string?",
      after_value: "string?",
      reimbursement_czk: "number?",
      max_copay_czk: "number?",
      supplement: "string?",
      prescription_limit: "string?",
      approval_flag: "string?",
      pack_size: "number?",
      unit: "string?",
      quantity_limit: "integer?",
      period_months: "integer?",
      annual_uhs_limit_czk: "number?",
    },
    requires: [
      atLeast(1, "aspoň 1 řádek"),
      {
        cs: "`change_type` je `added`, `removed` nebo `changed` a `previous_version` je menší než `current_version`",
        problem: (file) => {
          const off = rowsOf(file).findIndex(
            (r) =>
              !["added", "removed", "changed"].includes(String(r.change_type)) ||
              !(Number(r.previous_version) < Number(r.current_version))
          );
          return off < 0 ? null : `row ${off}: unknown change_type or versions out of order`;
        },
      },
      {
        cs: "`source` a obě položky `sources` (starší vydání první) končí názvem souboru vydání (`pzt<číslo>p.xlsx`)",
        problem: (file) => {
          const pair = (file.sources as unknown[]).map(edition);
          if (pair.length !== 2 || !(pair[0]! < pair[1]!)) return "sources is not [older, newer]";
          return edition(file.source) === pair[1] ? null : "source is not the newer of sources";
        },
      },
      {
        cs: "`editions` uvádí každé vydání jednou, nejnovější první, s poli `version: integer`, `effective_date: date` (první den platnosti), `compared: boolean` a `url` s názvem souboru téhož vydání; `current_version` každého řádku je vydání s `compared: true`",
        problem: (file) => {
          const list = file.editions as Row[];
          const types = {
            version: "integer",
            effective_date: "date",
            compared: "boolean",
          } as const;
          for (const [index, entry] of list.entries()) {
            for (const [name, type] of Object.entries(types)) {
              const problem = typeProblem(entry[name], type);
              if (problem) return `editions[${index}] ${name}: ${problem}`;
            }
            if (edition(entry.url) !== entry.version)
              return `editions[${index}]: url names another edition`;
            if (index > 0 && !(Number(list[index - 1]!.version) > Number(entry.version))) {
              return `editions[${index}]: repeated or not newest first`;
            }
          }
          const compared = new Set(list.filter((e) => e.compared === true).map((e) => e.version));
          const off = rowsOf(file).findIndex((r) => !compared.has(r.current_version));
          return off < 0 ? null : `row ${off}: current_version is not a compared edition`;
        },
      },
    ],
  },
  {
    file: "vzp-monthly-diff",
    header: {
      "previous.version": "integer",
      "current.version": "integer",
      counts: "object",
      added: "array",
      removed: "array",
      changed: "array",
    },
  },
  {
    file: "sukl-insulin-dispensing-by-region",
    header: { source: "url" },
    fields: {
      year: "integer",
      month: "integer",
      region_code: "string",
      packages: "integer?",
      pop_total: "integer?",
      ...SUPPRESSION_FLAG,
    },
    requires: [
      suppressionValues,
      {
        cs: "`region_code` je `CZ` a 14 krajů (NUTS 3)",
        problem: (file) => regionCodesProblem(rowsOf(file)),
      },
      {
        // /dodavky draws the newest 24 months per kraj and compares the newest 12 with the 12 before.
        cs: "aspoň 24 měsíců a každý kód má v každém z 24 nejnovějších měsíců zveřejněná balení (součet buněk bez `null` je větší než 0)",
        problem: (file) => {
          const key = (r: Row) => Number(r.year) * 100 + Number(r.month);
          const months = [...new Set(rowsOf(file).map(key))].sort((a, b) => a - b);
          if (months.length < 24) return `${months.length} months, need 24`;
          const shown = new Map<string, number>();
          for (const row of rowsOf(file)) {
            const cell = `${String(row.region_code)} ${key(row)}`;
            shown.set(cell, (shown.get(cell) ?? 0) + Number(row.packages ?? 0));
          }
          const codes = new Set(rowsOf(file).map((r) => String(r.region_code)));
          for (const month of months.slice(-24))
            for (const code of codes)
              if (!(shown.get(`${code} ${month}`)! > 0))
                return `no published packages for ${code} in ${month}`;
          return null;
        },
      },
    ],
  },
  {
    file: "sukl-glucagon-dispensing-by-region",
    fields: {
      year: "integer",
      form: "string",
      months_covered: "integer",
      region_code: "string",
      packages: "integer?",
      pop_total: "integer?",
      ...SUPPRESSION_FLAG,
    },
    requires: [
      suppressionValues,
      {
        cs: "`region_code` je `CZ` a 14 krajů (NUTS 3) a `form` je `injection` nebo `nasal`",
        problem: (file) => {
          const off = rowsOf(file).findIndex((r) => !GLUCAGON_FORMS.includes(String(r.form)));
          return off < 0 ? regionCodesProblem(rowsOf(file)) : `row ${off}: unknown form`;
        },
      },
      {
        cs: "v každém ze dvou nejnovějších let má každý kód řádek pro obě formy a všechny řádky roku mají stejné `months_covered` (1 až 12)",
        problem: (file) => {
          const rows = rowsOf(file);
          const codes = [...new Set(rows.map((r) => r.region_code))];
          for (const year of years(rows).slice(-2)) {
            const covered = new Set(
              rows.filter((r) => r.year === year).map((r) => r.months_covered)
            );
            const [months] = covered;
            if (covered.size !== 1 || !(Number(months) >= 1 && Number(months) <= 12))
              return `${year}: months_covered is not one value from 1 to 12`;
            const wanted = codes.flatMap((code) =>
              GLUCAGON_FORMS.map((form) => ({ year, region_code: code, form }))
            );
            const gap = firstMissing(rows, wanted);
            if (gap) return gap;
          }
          return null;
        },
      },
    ],
  },
];
