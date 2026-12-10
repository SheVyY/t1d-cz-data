// Independent zero-trust raw audit of `t1d-ndr-strict-insulin-only` (second half of `pnpm audit:raw`).
// Imports ZERO code from `src/`. The build indexes typed arrays by patient id; this script instead
// walks the raw file one patient at a time, so both must agree without sharing a single line.
import assert from "node:assert/strict";
import { createReadStream } from "node:fs";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline";
import { createGunzip } from "node:zlib";

const RAW_FILE = path.join(process.cwd(), ".local", "raw", "uzis-nr-18-01.csv.gz");
const PUBLISHED = path.join(process.cwd(), "data", "processed", "t1d-ndr-strict-insulin-only.json");
const BANDS = ["0-19", "20-39", "40-59", "60+"] as const;

type PublishedRow = {
  year: number;
  age_band: string;
  sex: string;
  patients: number | null;
  all_dm_patients: number | null;
  share_of_all_dm_pct: number | null;
  insulin_only_patients: number | null;
};

type YearRecord = {
  year: number;
  age: number;
  ageHigh: number;
  sex: string;
  insulin: boolean;
  nonInsulin: boolean;
};
type Tally = { strict: number; insulinOnly: number; allDm: number };
type UnknownYear = {
  total: number;
  unknownSex: number;
  unknownRegion: number;
  unknownDistrict: number;
};

const MAX_LONGITUDINAL_ANOMALIES = 100;
const tallies = new Map<string, Tally>();
const unknownByYear = new Map<number, UnknownYear>();
let totalPatients = 0;
let sexFlipPatients = 0;
let sexFlipTransitions = 0;
let ageJumpPatients = 0;
let ageJumpTransitions = 0;
function bump(year: number, band: string, sex: string, field: keyof Tally): void {
  for (const key of [
    `${year}|all|all`,
    `${year}|${band}|all`,
    `${year}|all|${sex}`,
    `${year}|${band}|${sex}`,
  ]) {
    let t = tallies.get(key);
    if (!t) {
      t = { strict: 0, insulinOnly: 0, allDm: 0 };
      tallies.set(key, t);
    }
    t[field] += 1;
  }
}

/** Minimal quote-aware CSV splitter (NR-18-01 quotes the region, district and drug-list cells). */
function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (ch === "," && !quoted) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

const bandOf = (age: number): string =>
  age < 20 ? BANDS[0] : age < 40 ? BANDS[1] : age < 60 ? BANDS[2] : BANDS[3];

/** Applies the three rules and longitudinal consistency checks to one person's complete history. */
function closePatient(records: YearRecord[]): void {
  if (records.length === 0) return;
  totalPatients += 1;
  const firstYear = Math.min(...records.map((r) => r.year));
  const insulinYears = records.filter((r) => r.insulin).map((r) => r.year);
  const everNonInsulin = records.some((r) => r.nonInsulin);
  const strictHistory =
    !everNonInsulin && insulinYears.length > 0 && Math.min(...insulinYears) - firstYear <= 1;
  for (const r of records) {
    const band = bandOf(r.age);
    const sex = r.sex === "1" ? "male" : r.sex === "2" ? "female" : "unknown";
    bump(r.year, band, sex, "allDm");
    if (!r.insulin || r.nonInsulin) continue;
    bump(r.year, band, sex, "insulinOnly");
    if (strictHistory) bump(r.year, band, sex, "strict");
  }
  if (records.length > 1) {
    const ordered = [...records].sort((a, b) => a.year - b.year);
    let prevKnownSex = "";
    let hasSexFlip = false;
    let hasAgeJump = false;
    for (let i = 0; i < ordered.length; i++) {
      const r = ordered[i]!;
      if (r.sex === "1" || r.sex === "2") {
        if (prevKnownSex && prevKnownSex !== r.sex) {
          hasSexFlip = true;
          sexFlipTransitions += 1;
        }
        prevKnownSex = r.sex;
      }
      if (i > 0) {
        const p = ordered[i - 1]!;
        const yDiff = r.year - p.year;
        // Exact single-year codes reduce to |age_diff - year_diff| <= 1; open-ended 66085999 (85+)
        // stays consistent whenever the shifted age interval overlaps [85, 999].
        const ageOk = p.age + yDiff - 1 <= r.ageHigh && r.age <= p.ageHigh + yDiff + 1;
        if (!ageOk) {
          hasAgeJump = true;
          ageJumpTransitions += 1;
        }
      }
    }
    if (hasSexFlip) sexFlipPatients += 1;
    if (hasAgeJump) ageJumpPatients += 1;
  }
}

async function scanRaw(): Promise<number> {
  const rl = createInterface({
    input: createReadStream(RAW_FILE).pipe(createGunzip()),
    crlfDelay: Infinity,
  });
  let cols: number[] | null = null;
  let rows = 0;
  let currentId = 0;
  let records: YearRecord[] = [];
  for await (const line of rl) {
    if (!line) continue;
    const cells = splitCsvLine(line);
    if (!cols) {
      const header = cells.map((c) => c.replace(/^﻿/, "").trim());
      cols = [
        "id_pacient",
        "rok",
        "pohlavi",
        "vek_kod",
        "DM_antidiabetika_seznam",
        "kraj_bydliste",
        "okres_bydliste",
      ].map((name) => {
        const i = header.indexOf(name);
        assert.ok(i >= 0, `NR-18-01: chybí sloupec ${name}`);
        return i;
      });
      continue;
    }
    rows += 1;
    const [iId, iYear, iSex, iAge, iAtc, iRegion, iDistrict] = cols as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    const id = Number(cells[iId]);
    if (id !== currentId) {
      closePatient(records);
      // The patient-at-a-time walk is only valid while all rows of one person are adjacent,
      // which the ascending id order of the file guarantees.
      assert.ok(id > currentId, `NR-18-01 už není seřazen vzestupně podle id_pacient (id ${id})`);
      currentId = id;
      records = [];
    }
    const year = Number(cells[iYear]);
    const sex = cells[iSex]!;
    const region = cells[iRegion]!.trim();
    const district = cells[iDistrict]!.trim();
    let uy = unknownByYear.get(year);
    if (!uy) {
      uy = { total: 0, unknownSex: 0, unknownRegion: 0, unknownDistrict: 0 };
      unknownByYear.set(year, uy);
    }
    uy.total += 1;
    if (sex !== "1" && sex !== "2") uy.unknownSex += 1;
    if (region === "CZ099" || region === "") uy.unknownRegion += 1;
    if (district === "CZ0999" || district === "") uy.unknownDistrict += 1;
    const codes = cells[iAtc]!.split(",").map((c) => c.trim());
    const ageCode = cells[iAge]!;
    assert.match(ageCode, /^66\d{6}$/, `NR-18-01: neznámý vek_kod ${ageCode}`);
    records.push({
      year,
      age: Number(ageCode.slice(2, 5)),
      ageHigh: Number(ageCode.slice(5, 8)),
      sex,
      insulin: codes.some((c) => c.startsWith("A10A")),
      nonInsulin: codes.some((c) => c.startsWith("A10B") || c.startsWith("A10AE5")),
    });
  }
  closePatient(records);
  return rows;
}

async function main() {
  try {
    await access(RAW_FILE);
  } catch {
    console.error("Chybí surové soubory v .local/raw/. Spusťte nejprve `pnpm fetch:sources`.");
    process.exit(1);
  }
  console.log("[strict] Nezávislý přepočet přísné kohorty jen na inzulinu z NR-18-01…");
  const scanned = await scanRaw();
  const published = (JSON.parse(await readFile(PUBLISHED, "utf8")) as { rows: PublishedRow[] })
    .rows;
  const years = [...new Set(published.map((r) => r.year))].sort((a, b) => a - b);
  const latest = years[years.length - 1]!;
  const rawYears = [...new Set([...tallies.keys()].map((k) => Number(k.split("|")[0])))];
  assert.deepEqual(
    years,
    rawYears.sort((a, b) => a - b),
    "published years must equal the years in the raw file"
  );

  let checks = 0;
  let hidden = 0;
  // A hidden (null) cell cannot be compared and its raw value is never printed.
  const check = (label: string, raw: number, pub: number | null) => {
    if (pub === null) {
      hidden += 1;
      return;
    }
    assert.equal(raw, pub, `AUDIT MISMATCH [${label}]: raw=${raw}, published=${pub}`);
    checks += 1;
  };
  for (const row of published) {
    // Every year is checked on its `all`/`all` row; the newest year on every published row.
    if (row.year !== latest && !(row.age_band === "all" && row.sex === "all")) continue;
    const tag = `${row.year} ${row.age_band} ${row.sex}`;
    const raw = tallies.get(`${row.year}|${row.age_band}|${row.sex}`);
    assert.ok(raw, `no raw records for published row ${tag}`);
    check(`strict ${tag}`, raw.strict, row.patients);
    check(`insulin-only ${tag}`, raw.insulinOnly, row.insulin_only_patients);
    check(`all DM ${tag}`, raw.allDm, row.all_dm_patients);
    if (row.share_of_all_dm_pct !== null) {
      const share = Math.round((raw.strict * 10000) / raw.allDm) / 100;
      check(`share ${tag}`, share, row.share_of_all_dm_pct);
    }
  }
  const latestRows = published.filter((r) => r.year === latest && r.sex === "all");
  for (const band of ["all", ...BANDS]) {
    assert.ok(
      latestRows.some((r) => r.age_band === band),
      `published table misses ${latest} ${band} all`
    );
  }
  assert.ok(checks >= years.length * 4, `too few comparisons ran (${checks})`);
  console.log(
    `  ok (${scanned.toLocaleString("cs-CZ")} řádků; ${checks} porovnání sedí na 1 pacienta přesně, ${hidden} skrytých buněk přeskočeno)`
  );

  // Unknown-category shares by year (pohlavi unknown, kraj_bydliste=CZ099, okres_bydliste=CZ0999).
  console.log("[strict] Podíl neznámých kategorií v NR-18-01 podle roku:");
  assert.equal(unknownByYear.size, years.length, "unknown-category coverage must span every year");
  for (const y of years) {
    const u = unknownByYear.get(y)!;
    const sexPct = (u.unknownSex * 100) / u.total;
    const regPct = (u.unknownRegion * 100) / u.total;
    const distPct = (u.unknownDistrict * 100) / u.total;
    assert.ok(sexPct <= 1, `NR-18-01 ${y}: unknown pohlavi share ${sexPct.toFixed(3)}% > 1%`);
    assert.ok(regPct <= 5, `NR-18-01 ${y}: CZ099 share ${regPct.toFixed(3)}% > 5%`);
    assert.ok(distPct <= 5, `NR-18-01 ${y}: CZ0999 share ${distPct.toFixed(3)}% > 5%`);
    console.log(
      `  ${y}: pohlavi=${sexPct.toFixed(3)}% (${u.unknownSex}), CZ099=${regPct.toFixed(2)}% (${u.unknownRegion}), CZ0999=${distPct.toFixed(2)}% (${u.unknownDistrict})`
    );
  }

  // Longitudinal id_pacient checks: cross-year sex-flips and anomalous age jumps.
  console.log(
    `[strict] Podélná konzistence id_pacient (${totalPatients.toLocaleString("cs-CZ")} osob / ${scanned.toLocaleString("cs-CZ")} osoboroků): ` +
      `sex-flips=${sexFlipPatients} osob (${sexFlipTransitions} přechodů), ` +
      `age-jumps=${ageJumpPatients} osob (${ageJumpTransitions} přechodů)`
  );
  assert.ok(
    sexFlipPatients <= MAX_LONGITUDINAL_ANOMALIES &&
      sexFlipTransitions <= MAX_LONGITUDINAL_ANOMALIES,
    `NR-18-01 sex-flips překročily mez ${MAX_LONGITUDINAL_ANOMALIES}: ${sexFlipPatients}/${sexFlipTransitions}`
  );
  assert.ok(
    ageJumpPatients <= MAX_LONGITUDINAL_ANOMALIES &&
      ageJumpTransitions <= MAX_LONGITUDINAL_ANOMALIES,
    `NR-18-01 age-jumps překročily mez ${MAX_LONGITUDINAL_ANOMALIES}: ${ageJumpPatients}/${ageJumpTransitions}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
