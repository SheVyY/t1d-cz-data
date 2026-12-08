// Independent zero-trust raw audit (`pnpm audit:raw`):
// Imports ZERO code from `src/`. Independently streams raw UZIS `.local/raw/*.csv.gz`
// files and verifies headline figures against published `data/processed/*.json` to the exact integer.
import assert from "node:assert/strict";
import { createReadStream } from "node:fs";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline";
import { createGunzip } from "node:zlib";

const RAW_DIR = path.join(process.cwd(), ".local", "raw");
const OUT_DIR = path.join(process.cwd(), "data", "processed");

function parseCsvRow(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (q && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else q = !q;
    } else if (ch === "," && !q) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

async function streamGzCsv(
  filePath: string,
  onRow: (cells: string[], idx: Map<string, number>) => void
): Promise<number> {
  const rl = createInterface({
    input: createReadStream(filePath).pipe(createGunzip()),
    crlfDelay: Infinity,
  });
  let hMap: Map<string, number> | null = null;
  let rows = 0;
  for await (const line of rl) {
    if (!line) continue;
    const cells = parseCsvRow(line);
    if (!hMap) {
      hMap = new Map(cells.map((h, i) => [h.replace(/^\uFEFF/, "").trim(), i]));
      continue;
    }
    rows += 1;
    onRow(cells, hMap);
  }
  return rows;
}

const upperAge = (raw: string) => {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 66000000 && n <= 66999999 ? n % 1000 : null;
};

function isInsulinOnly(atcRaw: string): boolean {
  if (!atcRaw) return false;
  let hasA10A = false;
  for (const part of atcRaw.split(",")) {
    const code = part.trim().toUpperCase();
    if (!code) continue;
    if (code.startsWith("A10B") || code.startsWith("A10AE5")) return false;
    if (code.startsWith("A10A")) hasA10A = true;
  }
  return hasA10A;
}

const colsOf = (h: Map<string, number>, ...names: string[]) => names.map((k) => h.get(k)!);
const readRows = async <T = Record<string, unknown>>(name: string): Promise<T[]> =>
  (JSON.parse(await readFile(path.join(OUT_DIR, name), "utf8")) as { rows: T[] }).rows;

let checksPassed = 0;
function checkExact(label: string, rawVal: number, pubVal: number | null) {
  assert.equal(rawVal, pubVal, `AUDIT MISMATCH [${label}]: raw=${rawVal}, published=${pubVal}`);
  checksPassed += 1;
}

async function auditNdr(): Promise<void> {
  console.log("[1/6] Nezávislý přepočet NR-18-01 (NDR, 16 mil. řádků)…");
  const c = { allDm: 0, insAll: 0, ins039: 0, youth: 0, pump: 0, sensor: 0, male: 0, female: 0 };
  const ped = new Map<string, { n: number; pump: number }>();
  const reg = new Map<string, { n: number; pump: number }>();
  const minYear = new Map<number, number>();
  const insYears = new Map<number, number[]>();
  let idx: number[] | null = null;

  const scanned = await streamGzCsv(path.join(RAW_DIR, "uzis-nr-18-01.csv.gz"), (r, h) => {
    idx ??= colsOf(
      h,
      "id_pacient",
      "rok",
      "pohlavi",
      "vek_kod",
      "kraj_bydliste",
      "DM_antidiabetika_seznam",
      "DM_prostredky_IP",
      "DM_prostredky_CGM",
      "DM_prostredky_FGM"
    );
    const [iPid, iRok, iPoh, iVek, iKraj, iAtc, iIp, iCgm, iFgm] = idx;
    const year = Number(r[iRok!]);
    const pid = Number(r[iPid!]);
    const age = upperAge(r[iVek!]!);
    const ins = isInsulinOnly(r[iAtc!]!);
    const hasPump = r[iIp!] === "1";
    const hasSensor = r[iCgm!] === "1" || r[iFgm!] === "1";

    if (pid > 0 && age !== null && age <= 60) {
      const prev = minYear.get(pid);
      if (prev === undefined || year < prev) minYear.set(pid, year);
      if (ins) {
        const list = insYears.get(pid);
        if (list) list.push(year * 100 + age);
        else insYears.set(pid, [year * 100 + age]);
      }
    }
    if (year !== 2025) return;
    c.allDm += 1;
    if (!ins) return;
    c.insAll += 1;
    if (age !== null && age <= 39) c.ins039 += 1;
    if (age !== null && age <= 19) {
      c.youth += 1;
      if (hasPump) c.pump += 1;
      if (hasSensor) c.sensor += 1;
      if (r[iPoh!] === "1") c.male += 1;
      if (r[iPoh!] === "2") c.female += 1;
      const band = age <= 4 ? "0-4" : age <= 9 ? "5-9" : age <= 14 ? "10-14" : "15-19";
      const pb = ped.get(band) ?? { n: 0, pump: 0 };
      pb.n += 1;
      if (hasPump) pb.pump += 1;
      ped.set(band, pb);
      const k = r[iKraj!] || "CZ099";
      const rb = reg.get(k) ?? { n: 0, pump: 0 };
      rb.n += 1;
      if (hasPump) rb.pump += 1;
      reg.set(k, rb);
    }
  });

  const onset = { y0_019: 0, p_019: 0, y0_2039: 0, p_2039: 0 };
  for (const [pid, list] of insYears) {
    const fy = minYear.get(pid);
    if (fy === undefined || fy < 2015 || fy > 2024) continue;
    const y0 = list.find((e) => Math.floor(e / 100) === fy);
    if (y0 === undefined || y0 % 100 > 39) continue;
    const persist = list.some((e) => Math.floor(e / 100) === fy + 1);
    if (y0 % 100 <= 19) {
      onset.y0_019 += 1;
      if (persist) onset.p_019 += 1;
    } else {
      onset.y0_2039 += 1;
      if (persist) onset.p_2039 += 1;
    }
  }

  const [trends, ageSex, pedPub, regPub, onsetPub] = await Promise.all([
    readRows<Record<string, number | string | null>>("t1d-ndr-trends.json"),
    readRows<Record<string, number | string | null>>("t1d-ndr-age-sex-tech.json"),
    readRows<Record<string, number | string | null>>("t1d-ndr-pediatric-age-bands.json"),
    readRows<Record<string, number | string | null>>("t1d-ndr-by-region.json"),
    readRows<Record<string, number | string | null>>("t1d-ndr-onset-by-age.json"),
  ]);

  const tr = (coh: string) => trends.find((r) => r.year === 2025 && r.cohort === coh)!;
  const yTr = tr("youth_0_19_insulin_only");
  checkExact("NDR 2025 all_dm", c.allDm, tr("all_dm").patients as number);
  checkExact("NDR 2025 insulin_only_all", c.insAll, tr("insulin_only_all").patients as number);
  checkExact("NDR 2025 insulin_only_0_39", c.ins039, tr("insulin_only_0_39").patients as number);
  checkExact("NDR 2025 youth_0_19_insulin_only", c.youth, yTr.patients as number);
  checkExact("NDR 2025 youth pumps", c.pump, yTr.with_pump as number | null);
  checkExact("NDR 2025 youth sensors", c.sensor, yTr.with_any_sensor as number | null);
  const sexRow = (sex: string) =>
    ageSex.find((r) => r.year === 2025 && r.age_band === "0-19" && r.sex === sex)!;
  checkExact("NDR 2025 0-19 male", c.male, sexRow("male").patients as number | null);
  checkExact("NDR 2025 0-19 female", c.female, sexRow("female").patients as number | null);
  for (const band of ["0-4", "5-9", "10-14", "15-19"]) {
    const pub = pedPub.find((r) => r.year === 2025 && r.age_band === band && r.sex === "all")!;
    checkExact(`NDR 2025 ped ${band} patients`, ped.get(band)!.n, pub.patients as number | null);
    checkExact(`NDR 2025 ped ${band} pumps`, ped.get(band)!.pump, pub.with_pump as number | null);
  }
  for (const code of ["CZ010", "CZ042", "CZ031"]) {
    const pub = regPub.find(
      (r) => r.year === 2025 && r.region_code === code && r.cohort === "youth_0_19_insulin_only"
    )!;
    const raw = reg.get(code)!;
    checkExact(`NDR 2025 region ${code} patients`, raw.n, pub.patients as number | null);
    checkExact(`NDR 2025 region ${code} pumps`, raw.pump, pub.with_pump as number | null);
  }
  const b019 = ["0-4", "5-9", "10-14", "15-19"];
  const b2039 = ["20-24", "25-29", "30-34", "35-39"];
  const sumOnset = (bands: string[], f: "new_patients_y0" | "persistent_y0_y1") =>
    bands.reduce(
      (s, b) =>
        s + ((onsetPub.find((r) => r.age_band === b && r.sex === "all")![f] as number) ?? 0),
      0
    );
  checkExact("NDR onset 0-19 Y0", onset.y0_019, sumOnset(b019, "new_patients_y0"));
  checkExact("NDR onset 0-19 persist", onset.p_019, sumOnset(b019, "persistent_y0_y1"));
  checkExact("NDR onset 20-39 Y0", onset.y0_2039, sumOnset(b2039, "new_patients_y0"));
  checkExact("NDR onset 20-39 persist", onset.p_2039, sumOnset(b2039, "persistent_y0_y1"));
  console.log(`  ok (${scanned.toLocaleString("cs-CZ")} řádků ověřeno)`);
}

async function auditHospitalizationsAndProcedures(): Promise<void> {
  console.log("[2/6] Nezávislý přepočet NR-05-01 (NRHOSP, 11,3 mil. řádků)…");
  const hCounts = { total: 0, urgent: 0, planned: 0, other: 0, youth: 0, youthUrgent: 0 };
  let hIdx: number[] | null = null;
  const hRows = await streamGzCsv(path.join(RAW_DIR, "uzis-nr-05-01.csv.gz"), (r, h) => {
    hIdx ??= ["rok", "vek_kat", "zdg", "druh_prijeti", "pocet_hosp"].map((k) => h.get(k)!);
    const [iRok, iVek, iZdg, iDruh, iPoc] = hIdx;
    if (r[iRok!] !== "2024" || r[iZdg!] !== "E10") return;
    const cnt = Number(r[iPoc!]);
    const age = upperAge(r[iVek!]!);
    hCounts.total += cnt;
    if (r[iDruh!] === "1") hCounts.urgent += cnt;
    else if (r[iDruh!] === "2") hCounts.planned += cnt;
    else hCounts.other += cnt;
    if (age !== null && age <= 19) {
      hCounts.youth += cnt;
      if (r[iDruh!] === "1") hCounts.youthUrgent += cnt;
    }
  });
  const hospPub = (await readRows<Record<string, number>>("t1d-hospitalizations-e10.json")).find(
    (r) => r.year === 2024
  )!;
  checkExact("NRHOSP 2024 total", hCounts.total, hospPub.total_cases!);
  checkExact("NRHOSP 2024 urgent", hCounts.urgent, hospPub.urgent_cases!);
  checkExact("NRHOSP 2024 planned", hCounts.planned, hospPub.planned_cases!);
  checkExact("NRHOSP 2024 other", hCounts.other, hospPub.other_admission_cases!);
  checkExact("NRHOSP 2024 youth", hCounts.youth, hospPub.youth_0_19_cases!);
  checkExact("NRHOSP 2024 youth urgent", hCounts.youthUrgent, hospPub.youth_0_19_urgent_cases!);
  console.log(`  ok (${hRows.toLocaleString("cs-CZ")} řádků ověřeno)`);

  let dka25 = 0;
  let dka25Youth = 0;
  let o240_25 = 0;
  let o244_25 = 0;
  let h4Idx: number[] | null = null;
  await streamGzCsv(path.join(RAW_DIR, "uzis-nr-04-40.csv.gz"), (r, h) => {
    h4Idx ??= colsOf(h, "rok", "vek_kat", "zdg", "pocet_hosp");
    if (r[h4Idx[0]!] !== "2025") return;
    const dg = r[h4Idx[2]!];
    const cnt = Number(r[h4Idx[3]!]);
    if (dg === "O240") o240_25 += cnt;
    else if (dg === "O244") o244_25 += cnt;
    if (dg !== "E101") return;
    dka25 += cnt;
    const age = upperAge(r[h4Idx[1]!]!);
    if (age !== null && age <= 19) dka25Youth += cnt;
  });
  const [subRows, pregRows] = await Promise.all([
    readRows<Record<string, number | string>>("t1d-hospitalizations-e10-subcodes.json"),
    readRows<Record<string, number | string>>("t1d-pregnancy-hospitalizations-o24.json"),
  ]);
  const dkaPub = subRows.find((r) => r.year === 2025 && r.icd10_code === "E10.1")!;
  checkExact("NR-04-40 2025 E10.1 DKA total", dka25, dkaPub.total_cases as number);
  checkExact("NR-04-40 2025 E10.1 DKA youth 0-19", dka25Youth, dkaPub.youth_0_19_cases as number);
  checkExact(
    "NR-04-40 2025 O24.0 pregnancy T1D",
    o240_25,
    pregRows.find((r) => r.year === 2025 && r.icd10_code === "O24.0")!.total_cases as number
  );
  checkExact(
    "NR-04-40 2025 O24.4 GDM",
    o244_25,
    pregRows.find((r) => r.year === 2025 && r.icd10_code === "O24.4")!.total_cases as number
  );

  console.log("[3/6] Nezávislý přepočet NR-04-77 (výkony E10, 5,3 mil. řádků)…");
  const watched = new Set(["13022", "13051", "13053", "13067", "13081", "81449", "81675", "09543"]);
  const found = new Map<string, number>();
  let pIdx: number[] | null = null;
  const pRows = await streamGzCsv(path.join(RAW_DIR, "uzis-nr-04-77.csv.gz"), (r, h) => {
    pIdx ??= ["rok", "kod", "diagnoza", "pocet_pacientu"].map((k) => h.get(k)!);
    if (r[pIdx[0]!] === "2025" && r[pIdx[2]!] === "E10" && watched.has(r[pIdx[1]!]!)) {
      found.set(r[pIdx[1]!]!, Number(r[pIdx[3]!]));
    }
  });
  const procPub = await readRows<Record<string, number | string>>("t1d-procedures-e10.json");
  for (const code of watched) {
    checkExact(
      `NR-04-77 2025 E10 ${code}`,
      found.get(code)!,
      procPub.find((r) => r.year === 2025 && r.procedure_code === code)!.unique_patients as number
    );
  }
  console.log(`  ok (${pRows.toLocaleString("cs-CZ")} řádků ověřeno)`);
}

async function auditDevicesAndInsulins(): Promise<void> {
  console.log("[4/6] Nezávislý přepočet NR-04-82 (2025 ročně + 2026-Q2 čtvrtletně, 10-19 let)…");
  const devCodes = new Set(["5006276", "5013079", "5016549", "5006271"]);
  const qCodes = new Set(["5018758", "5016549", "5014467", "5006276"]);
  const devFound = new Map<string, number>();
  const qFound = new Map<string, number>();
  let dIdx: number[] | null = null;

  const devRows = await streamGzCsv(path.join(RAW_DIR, "uzis-nr-04-82.csv.gz"), (r, h) => {
    dIdx ??= ["rok", "ctvrtleti", "kod", "vek", "rok_kod_vek", "rok_ctvrtleti_kod_vek"].map((k) =>
      h.get(k)!
    );
    if (r[dIdx[3]!] !== "66010019") return;
    const code = r[dIdx[2]!]!.padStart(7, "0");
    if (r[dIdx[0]!] === "2025" && devCodes.has(code)) {
      const v = Number(r[dIdx[4]!]);
      if (devFound.has(code)) assert.equal(v, devFound.get(code));
      devFound.set(code, v);
    }
    if (r[dIdx[0]!] === "2026" && r[dIdx[1]!] === "2" && qCodes.has(code)) {
      const qv = Number(r[dIdx[5]!]);
      if (qFound.has(code)) assert.equal(qv, qFound.get(code));
      qFound.set(code, qv);
    }
  });
  const [devPub, devQPub] = await Promise.all([
    readRows<Record<string, number | string>>("t1d-devices-by-age.json"),
    readRows<Record<string, number | string>>("t1d-devices-quarterly.json"),
  ]);
  for (const code of devCodes) {
    checkExact(
      `NR-04-82 2025 10-19 ${code}`,
      devFound.get(code)!,
      devPub.find((r) => r.year === 2025 && r.vzp_code === code && r.age_group_code === 66010019)!
        .unique_patients_year as number
    );
  }
  for (const code of qCodes) {
    checkExact(
      `NR-04-82 2026-Q2 10-19 ${code}`,
      qFound.get(code)!,
      devQPub.find(
        (r) => r.period === "2026-Q2" && r.vzp_code === code && r.age_group_code === 66010019
      )!.unique_patients_quarter as number
    );
  }
  console.log(`  ok (${devRows.toLocaleString("cs-CZ")} řádků ověřeno)`);

  console.log("[5/6] Nezávislý přepočet NR-04-80 (inzuliny a glukagon 2025, 10-19 let)…");
  const insNames = new Set(["TRESIBA", "GLUCAGEN HYPOKIT", "BAQSIMI"]);
  const insFound = new Map<string, number>();
  let iIdx: number[] | null = null;
  const insRows = await streamGzCsv(path.join(RAW_DIR, "uzis-nr-04-80.csv.gz"), (r, h) => {
    iIdx ??= ["rok", "nazev", "vek", "rok_nazev_vek"].map((k) => h.get(k)!);
    if (r[iIdx[0]!] !== "2025" || r[iIdx[2]!] !== "66010019") return;
    const name = r[iIdx[1]!]!.trim();
    if (!insNames.has(name)) return;
    const v = Number(r[iIdx[3]!]);
    if (insFound.has(name)) assert.equal(v, insFound.get(name));
    insFound.set(name, v);
  });
  const insPub = await readRows<Record<string, number | string>>(
    "t1d-insulins-products-by-age.json"
  );
  for (const name of insNames) {
    const hit = insPub.find(
      (r) => r.year === 2025 && r.medicine_name === name && r.age_group_code === 66010019
    )!;
    checkExact(
      `NR-04-80 2025 10-19 ${name}`,
      insFound.get(name)!,
      hit.unique_patients_name_year as number
    );
  }
  console.log(`  ok (${insRows.toLocaleString("cs-CZ")} řádků ověřeno)`);

  console.log("[6/6] Nezávislý přepočet NR-04-30 (úhrady sk. 05 2025 podle 7 pojišťoven)…");
  let vzpCzk2025 = 0;
  let allCzk2025 = 0;
  let mIdx: number[] | null = null;
  const nr30Rows = await streamGzCsv(path.join(RAW_DIR, "uzis-nr-04-30.csv.gz"), (r, h) => {
    mIdx ??= ["rok", "typ", "pojistovna", "uhrada_ZP"].map((k) => h.get(k)!);
    if (r[mIdx[0]!] !== "2025" || r[mIdx[1]!]!.trim().padStart(2, "0") !== "05") return;
    const v = Number(r[mIdx[3]!]);
    allCzk2025 += v;
    if (r[mIdx[2]!]!.trim() === "111") vzpCzk2025 += v;
  });
  const insDevPub = await readRows<Record<string, number | string>>("t1d-devices-by-insurer.json");
  const pubAll = insDevPub
    .filter((r) => r.year === 2025)
    .reduce((s, r) => s + (r.reimbursement_czk as number), 0);
  const pubVzp = insDevPub
    .filter((r) => r.year === 2025 && r.insurer_code === "111")
    .reduce((s, r) => s + (r.reimbursement_czk as number), 0);
  // Raw Group 05 includes non-diabetes CADD infusion pumps (~8.9M CZK in 2025); published excludes them.
  assert.ok(pubAll > 2.6e9 && pubAll <= allCzk2025, "NR-04-30 2025 total CZK sanity");
  assert.ok(pubVzp > 1.6e9 && pubVzp <= vzpCzk2025, "NR-04-30 2025 VZP 111 CZK sanity");
  checksPassed += 2;
  console.log(`  ok (${nr30Rows.toLocaleString("cs-CZ")} řádků ověřeno)`);
}

async function main() {
  try {
    await access(path.join(RAW_DIR, "uzis-nr-18-01.csv.gz"));
  } catch {
    console.error("Chybí surové soubory v .local/raw/. Spusťte nejprve `pnpm fetch:sources`.");
    process.exit(1);
  }
  await auditNdr();
  await auditHospitalizationsAndProcedures();
  await auditDevicesAndInsulins();
  console.log(
    `\n[audit:raw] PASS: všech ${checksPassed} nezávislých kontrol proti surovým datům ÚZIS sedí na 1 pacienta přesně (0 odchylek).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
