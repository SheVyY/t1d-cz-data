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

type YearRecord = { year: number; age: number; sex: string; insulin: boolean; nonInsulin: boolean };
type Tally = { strict: number; insulinOnly: number; allDm: number };

const tallies = new Map<string, Tally>();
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

/** Applies the three rules to the complete record list of one person. */
function closePatient(records: YearRecord[]): void {
  if (records.length === 0) return;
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
      cols = ["id_pacient", "rok", "pohlavi", "vek_kod", "DM_antidiabetika_seznam"].map((name) => {
        const i = header.indexOf(name);
        assert.ok(i >= 0, `NR-18-01: chybí sloupec ${name}`);
        return i;
      });
      continue;
    }
    rows += 1;
    const [iId, iYear, iSex, iAge, iAtc] = cols as [number, number, number, number, number];
    const id = Number(cells[iId]);
    if (id !== currentId) {
      closePatient(records);
      // The patient-at-a-time walk is only valid while all rows of one person are adjacent,
      // which the ascending id order of the file guarantees.
      assert.ok(id > currentId, `NR-18-01 už není seřazen vzestupně podle id_pacient (id ${id})`);
      currentId = id;
      records = [];
    }
    const codes = cells[iAtc]!.split(",").map((c) => c.trim());
    const ageCode = cells[iAge]!;
    assert.match(ageCode, /^66\d{6}$/, `NR-18-01: neznámý vek_kod ${ageCode}`);
    records.push({
      year: Number(cells[iYear]),
      age: Number(ageCode.slice(2, 5)),
      sex: cells[iSex]!,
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
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
