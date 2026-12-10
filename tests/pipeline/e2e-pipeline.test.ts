// End-to-end offline integration test (#62):
// Generates tiny synthetic raw UZIS + VZP fixtures in an isolated temp directory, runs the real
// `scripts/build-dataset.ts` -> `scripts/export-standards.ts` -> `scripts/generate-report.ts`
// scripts with a fixed SOURCE_DATE_EPOCH, validates all 21 outputs + SQLite + Excel + Parquet +
// DCAT-AP-CZ + SHA256SUMS, and verifies bit-for-bit deterministic reproducibility on a second run.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { access, cp, mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { gzipSync } from "node:zlib";
import writeXlsxFile, { type Row } from "write-excel-file/node";
import { formatForRepo } from "../../src/format-output.ts";
import { sha256File } from "../../src/safe-fetch.ts";
import { DATASET_SCHEMAS } from "../../src/standards.ts";
import { writeHospitalCareFixtures } from "./hospital-care-e2e-fixture.ts";
import { writeSuklFixtures } from "./sukl-e2e-fixture.ts";

const execFileAsync = promisify(execFile);
const ROOT = path.resolve(import.meta.dirname, "..", "..");

async function createSyntheticRawFixtures(tmpRoot: string) {
  const rawDir = path.join(tmpRoot, ".local", "raw");
  await mkdir(rawDir, { recursive: true });

  // 1. Synthetic VZP PZT Group 05 XLSX (>= 100 items to satisfy assertMinimumRows(100))
  const vzpHeaders: Row = [
    "KOD",
    "SKUP",
    "UHS",
    "NAZ",
    "DOP",
    "VYR",
    "DIS",
    "OME1",
    "OME2",
    "LIM1",
    "MJ",
    "MJD",
    "TBAL",
    "MFC",
    "UHR1",
    "UHR2",
    "UDOKS",
    "UDO",
    "DAT",
    "PKOD",
  ].map((v) => ({ type: String, value: v }));

  const vzpDataRows: Row[] = [
    [
      "5016549",
      "05",
      "05.02.05.01",
      "Senzor Dexcom G7",
      "10denní",
      "DEX",
      "A.IMPORT.CZ s.r.o.",
      "DIA",
      "",
      "",
      "KS",
      1,
      "ks",
      1476.21,
      1476.21,
      "",
      "",
      "",
      "01012026",
      "",
    ],
    [
      "5016577",
      "05",
      "05.02.05.01",
      "PŘIJÍMAČ DEXCOM G7",
      "pro CGM G7",
      "DEX",
      "A.IMPORT.CZ s.r.o.",
      "DIA",
      "",
      "",
      "KS",
      1,
      "ks",
      4869.56,
      4869.56,
      "",
      1,
      48,
      "01012026",
      "",
    ],
    [
      "5020098",
      "05",
      "05.03.03.03",
      "Ypsopump - smyčka s algoritmem CamAPS Fx",
      "uzavřená smyčka",
      "YPS",
      "Ypsomed s.r.o.",
      "DIA",
      "",
      "Z",
      "KS",
      1,
      "ks",
      88625.6,
      88625.6,
      "",
      1,
      48,
      "01112026",
      "",
    ],
  ].map((cells) =>
    cells.map((v) =>
      typeof v === "number" ? { type: Number, value: v } : { type: String, value: String(v) }
    )
  );

  for (let i = 0; i < 102; i++) {
    const code = String(5090000 + i);
    vzpDataRows.push(
      [
        code,
        "05",
        "05.02.02.01",
        `Syntetické proužky ${i}`,
        "50 ks",
        "TEST",
        "Test Dist s.r.o.",
        "DIA",
        "",
        "",
        "BAL",
        50,
        "bal",
        300,
        300,
        "",
        "",
        "",
        "01012026",
        "",
      ].map((v) =>
        typeof v === "number" ? { type: Number, value: v } : { type: String, value: String(v) }
      )
    );
  }
  const vzpPath = path.join(rawDir, "vzp-pzt-poukaz.xlsx");
  await writeXlsxFile([vzpHeaders, ...vzpDataRows]).toFile(vzpPath);
  // Omit the newly added Ypsopump row (index 2) from the previous month so diff-vzp exercises real
  // additions and cumulative changelog idempotency across repeated runs (#36, #141).
  const vzpPrevPath = path.join(rawDir, "vzp-pzt-prev.xlsx");
  await writeXlsxFile([vzpHeaders, ...vzpDataRows.filter((_, idx) => idx !== 2)]).toFile(
    vzpPrevPath
  );

  // 2. Synthetic UZIS NR-04-82 (devices)
  const nr82Lines = [
    '"rok","ctvrtleti","kod","typ","vek","doklad","diagnoza","rok_kod_vek","rok_typ_vek","rok_ctvrtleti_kod_vek","rok_ctvrtleti_typ_vek","rok_kod_doklad_diagnoza","rok_typ_doklad_diagnoza","rok_ctvrtleti_kod_doklad_diagnoza","rok_ctvrtleti_typ_doklad_diagnoza"',
    '2025,4,"5016549","05",66010019,"13","E109",1200,1500,900,1100,1100,1400,850,1000',
    '2026,2,"5016549","05",66010019,"13","E109",1250,1550,920,1120,1150,1450,870,1020',
  ];
  await writeFile(path.join(rawDir, "uzis-nr-04-82.csv.gz"), gzipSync(nr82Lines.join("\n")));

  // 3. Synthetic UZIS NR-04-80 (insulins)
  const nr80Lines = [
    '"rok","ctvrtleti","kod","nazev","ATC","vek","doklad","diagnoza","rok_kod_vek","rok_nazev_vek","rok_ATC_vek","rok_ctvrtleti_kod_vek","rok_ctvrtleti_nazev_vek","rok_ctvrtleti_ATC_vek","rok_kod_doklad_diagnoza","rok_nazev_doklad_diagnoza","rok_ATC_doklad_diagnoza","rok_ctvrtleti_kod_doklad_diagnoza","rok_ctvrtleti_nazev_doklad_diagnoza","rok_ctvrtleti_ATC_doklad_diagnoza"',
    '2025,4,"0210001","FIASP","A10AB05",66010019,"10","E109",500,500,1500,400,400,1200,200,200,400,150,150,300',
    '2025,4,"0210002","BAQSIMI","H04AA01",66010019,"10","E109",140,140,900,100,100,700,85,85,300,60,60,200',
  ];
  await writeFile(path.join(rawDir, "uzis-nr-04-80.csv.gz"), gzipSync(nr80Lines.join("\n")));

  // 4. Synthetic UZIS NR-01-06 (NRPZS clinics: legal entities + natural-person excluded from sites)
  const nr06Lines = [
    '"poskytovatel_ICO","ZZ_ID","ZZ_misto_poskytovani_ID","ZZ_nazev","ZZ_druh_nazev","ZZ_kraj_kod","ZZ_kraj_nazev","ZZ_okres_kod","ZZ_obec","ZZ_ulice","ZZ_cislo_domovni_orientacni","ZZ_PSC","ZZ_GPS","ZZ_obor_pece","poskytovatel_osoba_typ","poskytovatel_telefon","poskytovatel_web"',
    '11111111,1,101,"Diabetologie Praha s.r.o.","Samostatná ordinace lékaře specialisty","CZ010","Hlavní město Praha","CZ0100","Praha","Karlova","12/4","11000","POINT(50.0865 14.4165)","endokrinologie a diabetologie, dětská endokrinologie a diabetologie","právnická osoba","+420222111000","https://example.cz"',
    '22222222,2,102,"Nemocnice Brno","Nemocnice","CZ064","Jihomoravský kraj","CZ0642","Brno","Jihlavská","20","62500","","endokrinologie a diabetologie","právnická osoba","",""',
    '33333333,3,103,"Soukromá ordinace","Samostatná ordinace lékaře specialisty","CZ064","Jihomoravský kraj","CZ0642","Brno","Nová","1","60200","","endokrinologie a diabetologie","fyzická osoba","",""',
  ];
  await writeFile(path.join(rawDir, "uzis-nr-01-06.csv"), nr06Lines.join("\n"));

  // 5. Synthetic UZIS NR-18-01 (NDR: 4 years x 5 cohorts >= 20 rows, clean >= 10 counts)
  const ndrLines = [
    '"id_pacient","rok","pohlavi","vek_kod","kraj_bydliste","okres_bydliste","rok_umrti","DM_diagnoza","DM_vykon","DM_antidiabetika","DM_prostredky","DM_antidiabetika_seznam","DM_prostredky_IP","DM_prostredky_CGM","DM_prostredky_FGM"',
  ];
  let pid = 1;
  for (const yr of [2018, 2019, 2022, 2023, 2024, 2025]) {
    // 12 youth 0-19 insulin-only across CZ010 + CZ064 (6 each -> zero < 5 cells)
    for (let i = 0; i < 12; i++) {
      const reg = i < 6 ? "CZ010" : "CZ064";
      const dist = i < 6 ? "CZ0100" : "CZ0642";
      const sex = i % 2 === 0 ? 1 : 2;
      const age = 14 + (yr - 2018);
      const vk = `660${String(age).padStart(2, "0")}0${String(age).padStart(2, "0")}`;
      ndrLines.push(`${1000 + i},${yr},${sex},${vk},"${reg}","${dist}",,1,1,1,1,"A10A",1,1,0`);
    }
    // 20 adult 20-39 insulin-only + 20 adult 60+ T2D (A10B); with fewer, the older tables already
    // fix small female and male counts and the sex split audit stops the build, as it should.
    for (let i = 0; i < 20; i++) {
      ndrLines.push(
        `${2000 + i},${yr},${(i % 2) + 1},66025025,"CZ010","CZ0100",,1,1,1,1,"A10A",0,1,0`
      );
      ndrLines.push(
        `${3000 + i},${yr},${(i % 2) + 1},66065065,"CZ064","CZ0642",,1,1,1,0,"A10B",0,0,0`
      );
      pid++;
    }
    // 10 genuinely newly-incident youth first appearing in 2024 (after 3-year washout 2018-2020)
    if (yr >= 2024) {
      for (let i = 0; i < 10; i++) {
        const reg = i < 5 ? "CZ010" : "CZ064";
        const dist = i < 5 ? "CZ0100" : "CZ0642";
        const sex = i % 2 === 0 ? 1 : 2;
        const age = 10 + (yr - 2024);
        const vk = `660${String(age).padStart(2, "0")}0${String(age).padStart(2, "0")}`;
        ndrLines.push(`${4000 + i},${yr},${sex},${vk},"${reg}","${dist}",,1,1,1,1,"A10A",1,1,0`);
      }
    }
  }
  void pid;
  await writeFile(path.join(rawDir, "uzis-nr-18-01.csv.gz"), gzipSync(ndrLines.join("\n")));

  // 6. Synthetic UZIS NR-05-01 (hospitalizations E10)
  const nr05Lines = [
    '"rok","pohlavi","vek_kat","kraj_pacient","zdg","druh_prijeti","operace","umrti","pocet_hosp"',
    "2023,1,66010014,CZ010,E10,1,0,0,15",
    "2023,2,66010014,CZ064,E10,2,0,0,12",
    "2024,1,66010014,CZ010,E10,1,0,0,16",
    "2024,2,66010014,CZ064,E10,2,0,0,14",
    "2024,1,66020024,CZ010,E10,3,0,0,10",
  ];
  await writeFile(path.join(rawDir, "uzis-nr-05-01.csv.gz"), gzipSync(nr05Lines.join("\n")));

  // 7. Synthetic UZIS NR-04-77 (procedures E10)
  const nr77Lines = [
    '"rok","kod","diagnoza","body","KC","mnozstvi","pocet_pacientu","pocet_kontaktu"',
    '2025,"13051","E10",50000,"",200,180,200',
    '2025,"13053","E10",12000,"",50,45,50',
  ];
  await writeFile(path.join(rawDir, "uzis-nr-04-77.csv.gz"), gzipSync(nr77Lines.join("\n")));

  // 7b. Synthetic UZIS NR-04-40 (4-char acute hospitalizations E10.0-E10.9, 5 years -> 50 output rows)
  const nr40Lines = ['"rok","pohlavi","vek_kat","kraj_pacient","zdg","operace","pocet_hosp"'];
  for (let yr = 2021; yr <= 2025; yr++) {
    nr40Lines.push(`${yr},1,66010014,"CZ010","E101",0,12`);
    nr40Lines.push(`${yr},2,66025029,"CZ064","E101",0,10`);
    nr40Lines.push(`${yr},1,66010014,"CZ010","E109",0,15`);
    nr40Lines.push(`${yr},2,66045049,"CZ064","E109",0,9`);
    nr40Lines.push(`${yr},2,66025029,"CZ010","O240",1,6`);
    nr40Lines.push(`${yr},2,66030034,"CZ064","O240",0,8`);
    nr40Lines.push(`${yr},2,66025029,"CZ010","O244",1,12`);
    nr40Lines.push(`${yr},2,66035039,"CZ064","O244",0,20`);
  }
  await writeFile(path.join(rawDir, "uzis-nr-04-40.csv.gz"), gzipSync(nr40Lines.join("\n")));

  // 7c. Synthetic UZIS NR-04-30 (device reimbursements by insurer, 5 years x 7 insurers x 2 cats = 70 rows)
  const nr30Lines = ['"rok","mesic","kod","typ","pojistovna","mnozstvi","uhrada_ZP"'];
  for (const yr of [2021, 2022, 2023, 2024, 2025]) {
    for (const ins of ["111", "201", "205", "207", "209", "211", "213"]) {
      const weight = ins === "111" ? 6 : 1;
      nr30Lines.push(
        `${yr},12,"5016549","05",${ins},${10 * weight}.000,${(12000 * weight).toFixed(2)}`
      );
      nr30Lines.push(`${yr},12,"5020098","05",${ins},${weight}.000,${(70000 * weight).toFixed(2)}`);
    }
  }
  await writeFile(path.join(rawDir, "uzis-nr-04-30.csv.gz"), gzipSync(nr30Lines.join("\n")));

  // 7d. Synthetic CSU DataStat OBY02D (mid-year July 1 population across 18 ESP bands for CZ010, CZ064, CZ0642)
  const csuBands = [
    "400001600005000",
    "400005610010000",
    "410010610015000",
    "410015610020000",
    "410020610025000",
    "410025610030000",
    "410030610035000",
    "410035610040000",
    "410040610045000",
    "410045610050000",
    "410050610055000",
    "410055610060000",
    "410060610065000",
    "410065610070000",
    "410070610075000",
    "410075610080000",
    "410080610085000",
    "410085610090000",
  ];
  const csuLines = ['"IndicatorType","POHL2","VEK5C","UZ01234596D","CASRB","HODNOTA"'];
  for (let yr = 2018; yr <= 2025; yr++) {
    for (const area of ["CZ", "CZ010", "CZ064", "CZ0642"]) {
      const sexes = area === "CZ" ? (["0", "1", "2"] as const) : (["0"] as const);
      for (const pohl of sexes) {
        const tot = pohl === "0" ? "180000" : "90000";
        const perBand = pohl === "0" ? "10000" : "5000";
        csuLines.push(`"9379","${pohl}","VEKC","${area}","${yr}","${tot}"`);
        for (const band of csuBands) {
          csuLines.push(`"9379","${pohl}","${band}","${area}","${yr}","${perBand}"`);
        }
      }
    }
  }
  await writeFile(path.join(rawDir, "csu-oby02d.csv"), `${csuLines.join("\n")}\n`);

  // 7d2. Synthetic CSU DataStat OBY04BCR (national life tables qx & Px for 2018-2025)
  const lifeLines = [
    '"Ukazatel","IndicatorType","Věk (roky)","VEK1UT","Pohlaví","POHZM","Roky","CasRC","Stát","Uz0A","Hodnota","MJ_TEXT","MJ_SYMBOL"',
  ];
  for (let yr = 2018; yr <= 2025; yr++) {
    for (const [pohl, pohlLabel] of [
      ["1", "muži"],
      ["2", "ženy"],
    ] as const) {
      for (const age of [10, 11, 14, 15, 16, 17, 18, 19, 20, 21, 25, 65, 85]) {
        const vek1 = `410${String(age).padStart(3, "0")}610${String(age + 1).padStart(3, "0")}000`;
        const qx = age >= 85 ? "0.10" : age >= 60 ? "0.02" : "0.001";
        lifeLines.push(
          `"Pravděpodobnost úmrtí (qx)","5500UT","${age}","${vek1}","${pohlLabel}","${pohl}","${yr}","${yr}","Česko","CZ","${qx}","bez","bez"`
        );
        if (age >= 85) {
          lifeLines.push(
            `"Počet obyvatel (Px)","9379UT","${age}","${vek1}","${pohlLabel}","${pohl}","${yr}","${yr}","Česko","CZ","10000","osoba","os."`
          );
        }
      }
    }
  }
  await writeFile(path.join(rawDir, "csu-oby04bcr.csv"), `${lifeLines.join("\n")}\n`);

  // 7e. Synthetic UZIS NR-04-78 (procedures by specialty for E10)
  const nr78Lines = [
    '"rok","kod","diagnoza","odbornost","body","KC","mnozstvi","pocet_pacientu","pocet_kontaktu"',
    '2025,"13022","E10","103",50000,"",200,180,200',
    '2025,"75161","E10","705",12000,"",90,75,90',
    '2025,"31022","E10","301",8000,"",40,30,40',
  ];
  await writeFile(path.join(rawDir, "uzis-nr-04-78.csv.gz"), gzipSync(nr78Lines.join("\n")));

  // 7e2. Synthetic UZIS NR-04-79 (deduplicated E10 unique patients by specialty)
  const nr79Lines = [
    '"rok","odbornost","diagnoza","pocet_pacientu"',
    '2025,"103","E10",220',
    '2025,"705","E10",80',
    '2025,"301","E10",35',
    '2025,"901","E10",3',
  ];
  await writeFile(path.join(rawDir, "uzis-nr-04-79.csv"), `${nr79Lines.join("\n")}\n`);

  // 7f. Synthetic UZIS NR-04-46 (device commuting by district)
  const nr46Lines = [
    '"rok","kod","okres_pacient","okres_predepsani","okres_vydeje","pocet_UOP","mnozstvi"',
    '2025,"5016549","CZ0100","CZ0100","CZ0100",100,1000.000',
    '2025,"5016549","CZ0642","CZ0100","CZ0642",20,200.000',
    '2025,"5020098","CZ0642","CZ0100","CZ0100",5,5.000',
  ];
  await writeFile(path.join(rawDir, "uzis-nr-04-46.csv.gz"), gzipSync(nr46Lines.join("\n")));

  // 7g. Synthetic UZIS NR-04-68 (E10 prescribing by provider; 99999999 is missing from NRPZS)
  const nr68Lines = [
    '"rok","mesic","kod","doklad","vek","diagnoza_polozky","diagnoza_dokladu","ZVLU","ICP_predpis","ICZ_predpis","ICO_predpis","ICZ_vydej","ICO_vydej","odbornost","pocet_UOP","mnozstvi","uhrada_ZP"',
  ];
  for (const [yr, months] of [
    [2025, 12],
    [2026, 6],
  ] as const) {
    for (let m = 1; m <= months; m++) {
      for (const ico of ["11111111", "22222222", "99999999"]) {
        for (const kod of ["5016549", "5020098"]) {
          for (const vek of ["66010019", "66030039"]) {
            for (const icz of ["1", "2", "3"]) {
              nr68Lines.push(
                `${yr},${m},"${kod}","13",${vek},"","E109","","${ico}${icz}","${ico.slice(0, 7)}${icz}","${ico}","05990025","25780131","103",6,6.000,9000.00`
              );
            }
          }
        }
      }
    }
  }
  await writeFile(path.join(rawDir, "uzis-nr-04-68.csv.gz"), gzipSync(nr68Lines.join("\n")));

  // 8. Manifest matching RawManifestSchema
  const sourceEntries: Record<
    string,
    { file: string; url: string; publisher: string; license: string }
  > = {
    "vzp-pzt-poukaz": {
      file: "vzp-pzt-poukaz.xlsx",
      url: "https://media.vzpstatic.cz/media/Default/dokumenty/ciselniky/zp/pzt1151p.xlsx",
      publisher: "VZP ČR",
      license: "Veřejný provozní úhradový katalog",
    },
    "vzp-pzt-prev": {
      file: "vzp-pzt-prev.xlsx",
      url: "https://media.vzpstatic.cz/media/Default/dokumenty/ciselniky/zp/pzt1150p.xlsx",
      publisher: "VZP ČR",
      license: "Veřejný provozní úhradový katalog",
    },
    "uzis-nr-04-82": {
      file: "uzis-nr-04-82.csv.gz",
      url: "https://datanzis.uzis.gov.cz/data/NR-04-NRHZS/NR-04-82/test.csv.gz",
      publisher: "ÚZIS ČR",
      license: "Volný přístup",
    },
    "uzis-nr-04-80": {
      file: "uzis-nr-04-80.csv.gz",
      url: "https://datanzis.uzis.gov.cz/data/NR-04-NRHZS/NR-04-80/test.csv.gz",
      publisher: "ÚZIS ČR",
      license: "Volný přístup",
    },
    "uzis-nr-01-06": {
      file: "uzis-nr-01-06.csv",
      url: "https://datanzis.uzis.gov.cz/data/NR-01-NRPZS/NR-01-06/test.csv",
      publisher: "ÚZIS ČR",
      license: "Volný přístup",
    },
    "uzis-nr-18-01": {
      file: "uzis-nr-18-01.csv.gz",
      url: "https://datanzis.uzis.gov.cz/data/NR-18-NDR/NR-18-01/test.csv.gz",
      publisher: "ÚZIS ČR",
      license: "Volný přístup",
    },
    "uzis-nr-05-01": {
      file: "uzis-nr-05-01.csv.gz",
      url: "https://data.mzcr.cz/data/distribuce/469/test.csv.gz",
      publisher: "ÚZIS ČR",
      license: "CC BY 4.0",
    },
    "uzis-nr-04-40": {
      file: "uzis-nr-04-40.csv.gz",
      url: "https://datanzis.uzis.gov.cz/data/NR-04-NRHZS/NR-04-40/test.csv.gz",
      publisher: "ÚZIS ČR",
      license: "CC BY 4.0",
    },
    "uzis-nr-04-30": {
      file: "uzis-nr-04-30.csv.gz",
      url: "https://datanzis.uzis.gov.cz/data/NR-04-NRHZS/NR-04-30/test.csv.gz",
      publisher: "ÚZIS ČR",
      license: "CC BY 4.0",
    },
    "uzis-nr-04-77": {
      file: "uzis-nr-04-77.csv.gz",
      url: "https://datanzis.uzis.gov.cz/data/NR-04-NRHZS/NR-04-77/test.csv.gz",
      publisher: "ÚZIS ČR",
      license: "Volný přístup",
    },
    "uzis-nr-04-78": {
      file: "uzis-nr-04-78.csv.gz",
      url: "https://datanzis.uzis.gov.cz/data/NR-04-NRHZS/NR-04-78/test.csv.gz",
      publisher: "ÚZIS ČR",
      license: "Volný přístup",
    },
    "uzis-nr-04-79": {
      file: "uzis-nr-04-79.csv",
      url: "https://datanzis.uzis.gov.cz/data/NR-04-NRHZS/NR-04-79/test.csv",
      publisher: "ÚZIS ČR",
      license: "Volný přístup",
    },
    "uzis-nr-04-68": {
      file: "uzis-nr-04-68.csv.gz",
      url: "https://datanzis.uzis.gov.cz/data/NR-04-NRHZS/NR-04-68/test.csv.gz",
      publisher: "ÚZIS ČR",
      license: "Volný přístup",
    },
    "uzis-nr-04-46": {
      file: "uzis-nr-04-46.csv.gz",
      url: "https://datanzis.uzis.gov.cz/data/NR-04-NRHZS/NR-04-46/test.csv.gz",
      publisher: "ÚZIS ČR",
      license: "Volný přístup",
    },
    "csu-oby02d": {
      file: "csu-oby02d.csv",
      url: "https://data.csu.gov.cz/opendata/sady/OBY02D/distribuce/csv",
      publisher: "ČSÚ",
      license: "Volný přístup",
    },
    "csu-oby04bcr": {
      file: "csu-oby04bcr.csv",
      url: "https://data.csu.gov.cz/opendata/sady/OBY04BCR/distribuce/csv",
      publisher: "ČSÚ",
      license: "Volný přístup",
    },
  };

  Object.assign(sourceEntries, await writeSuklFixtures(rawDir));
  Object.assign(sourceEntries, await writeHospitalCareFixtures(rawDir));
  const files: Record<string, unknown> = {};
  for (const [id, info] of Object.entries(sourceEntries)) {
    const full = path.join(rawDir, info.file);
    const buf = await readFile(full);
    files[id] = {
      sourceId: id,
      name: `Synthetic ${id}`,
      publisher: info.publisher,
      license: info.license,
      filename: info.file,
      url: info.url,
      finalUrl: info.url,
      bytes: buf.byteLength,
      sha256: await sha256File(full),
      lastModified: "Thu, 26 Nov 2026 06:00:00 GMT",
      etag: `"synth-${id}"`,
      fetchedAt: "2026-11-26T06:00:00.000Z",
    };
  }
  await writeFile(
    path.join(rawDir, "manifest.json"),
    `${JSON.stringify({ updatedAt: "2026-11-26T06:00:00.000Z", files }, null, 2)}\n`
  );
}

test("end-to-end build + export-standards + generate-report runs cleanly on synthetic fixtures and is bit-deterministic with SOURCE_DATE_EPOCH", async () => {
  const [tmpRootA, tmpRootB] = await Promise.all([
    mkdtemp(path.join(os.tmpdir(), "t1d-e2e-a-")),
    mkdtemp(path.join(os.tmpdir(), "t1d-e2e-b-")),
  ]);
  const env = { ...process.env, SOURCE_DATE_EPOCH: "1764115200" };
  try {
    // Generate synthetic raw fixtures once and copy to tmpRootB so raw ZIP mtimes are identical
    // and the test measures pipeline determinism rather than fixture-writer clock ticks.
    await createSyntheticRawFixtures(tmpRootA);
    await cp(path.join(tmpRootA, ".local"), path.join(tmpRootB, ".local"), { recursive: true });

    const buildScript = path.join(ROOT, "scripts", "build-dataset.ts");
    const diffVzpScript = path.join(ROOT, "scripts", "diff-vzp.ts");
    const exportScript = path.join(ROOT, "scripts", "export-standards.ts");
    const reportScript = path.join(ROOT, "scripts", "generate-report.ts");

    const runPipeline = async (cwd: string) => {
      await execFileAsync(process.execPath, [buildScript], { cwd, env });
      await execFileAsync(process.execPath, [diffVzpScript], { cwd, env });
      await execFileAsync(process.execPath, [exportScript], { cwd, env });
      await execFileAsync(process.execPath, [reportScript], { cwd, env });
    };

    // Start the second run > 2s later (exceeds ZIP DOS 2-second timestamp granularity) in parallel
    // in a separate directory: every entry in data/SHA256SUMS (incl. .xlsx and vzp-monthly-diff.json)
    // and docs/vzp-feed.xml must remain bit-for-bit identical (#141, #266).
    await Promise.all([
      runPipeline(tmpRootA),
      new Promise((r) => setTimeout(r, 2100)).then(() => runPipeline(tmpRootB)),
    ]);

    // Verify every registered dataset across CSV, JSON, CSVW, Parquet, and DCAT-AP-CZ
    for (const spec of DATASET_SCHEMAS) {
      await access(path.join(tmpRootA, "data", "processed", `${spec.name}.csv`));
      await access(path.join(tmpRootA, "data", "processed", `${spec.name}.json`));
      await access(path.join(tmpRootA, "data", "processed", `${spec.name}.csv-metadata.json`));
      await access(path.join(tmpRootA, "data", "parquet", `${spec.name}.parquet`));
      await access(path.join(tmpRootA, "data", "dcat", `${spec.name}.jsonld`));
    }
    await access(path.join(tmpRootA, ".local", "t1d-cz.sqlite"));
    await access(path.join(tmpRootA, "data", "excel", "t1d-cz-data.xlsx"));
    await access(path.join(tmpRootA, "data", "excel", "t1d-cz-prehled.xlsx"));
    await access(path.join(tmpRootA, "data", "datapackage.json"));
    await access(path.join(tmpRootA, "data", "catalog.dcat.jsonld"));
    await access(path.join(tmpRootA, "reports", "cz-t1d-overview.md"));
    await access(path.join(tmpRootA, "docs", "vzp-feed.xml"));

    // The report must come out of the generator already Prettier-formatted (a later
    // `pnpm format` used to be needed, so a plain refresh left formatting-only diffs).
    const reportPath = path.join(tmpRootA, "reports", "cz-t1d-overview.md");
    const reportMd = await readFile(reportPath, "utf8");
    assert.equal(await formatForRepo(reportMd, reportPath), reportMd, "report is not formatted");

    // Verify every single SHA256SUMS entry in the temp build matches disk
    const firstSha256Sums = await readFile(path.join(tmpRootA, "data", "SHA256SUMS"), "utf8");
    const firstAtomFeed = await readFile(path.join(tmpRootA, "docs", "vzp-feed.xml"), "utf8");
    const sums = firstSha256Sums.trim().split(/\r?\n/);
    assert.ok(sums.length >= 70, `expected >= 70 SHA256SUMS entries, got ${sums.length}`);
    for (const line of sums) {
      const [expected, rel] = line.split("  ");
      const actual = await sha256File(path.join(tmpRootA, "data", rel!));
      assert.equal(actual, expected, `E2E SHA256SUMS mismatch on ${rel}`);
    }

    const secondSha256Sums = await readFile(path.join(tmpRootB, "data", "SHA256SUMS"), "utf8");
    const secondAtomFeed = await readFile(path.join(tmpRootB, "docs", "vzp-feed.xml"), "utf8");
    assert.equal(
      secondSha256Sums,
      firstSha256Sums,
      "entire data/SHA256SUMS (including Excel .xlsx and vzp-monthly-diff.json) must be bit-deterministic under SOURCE_DATE_EPOCH"
    );
    assert.equal(
      secondAtomFeed,
      firstAtomFeed,
      "docs/vzp-feed.xml must be bit-deterministic under SOURCE_DATE_EPOCH"
    );

    // Tampering with a raw file without updating manifest.json must fail build-dataset.ts (#140).
    const nr06Path = path.join(tmpRootA, ".local", "raw", "uzis-nr-01-06.csv");
    await writeFile(nr06Path, `${await readFile(nr06Path, "utf8")}\n`);
    await assert.rejects(
      () => execFileAsync(process.execPath, [buildScript], { cwd: tmpRootA, env }),
      /SHA-256 neshoda/i
    );
  } finally {
    await Promise.all([
      rm(tmpRootA, { recursive: true, force: true }),
      rm(tmpRootB, { recursive: true, force: true }),
    ]);
  }
});
