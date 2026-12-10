// Pins how `t1d-ndr-transition` decides that a person is still in the register next year:
// any record of the same id aged 14–26 counts, whatever the therapy. A record of the same id at
// an implausible age does not (the raw file has one id aged 25 in 2020 and 62 in 2021).
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import zlib from "node:zlib";
import { aggregateUzisNdr } from "../../src/uzis-ndr.ts";

const HEADER =
  '"id_pacient","rok","pohlavi","vek_kod","kraj_bydliste","okres_bydliste","rok_umrti","DM_diagnoza","DM_vykon","DM_antidiabetika","DM_prostredky","DM_antidiabetika_seznam","DM_prostredky_IP","DM_prostredky_CGM","DM_prostredky_FGM"';

const row = (id: number, year: number, age: number, drugs: string) =>
  `${id},${year},1,660${String(age).padStart(2, "0")}0${String(age).padStart(2, "0")},"CZ010","CZ0100",,1,1,1,1,"${drugs}",0,1,0`;

test("next-year presence counts any therapy at ages 14–26 and rejects an id that jumps to age 62", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-presence-"));
  try {
    const lines = [HEADER];
    // Six men aged 20 in 2023 who add metformin at 21: still in the register, not a care gap.
    for (let id = 1; id <= 6; id++) {
      lines.push(row(id, 2023, 20, "A10AB05"), row(id, 2024, 21, "A10AB05,A10BA02"));
    }
    // Six ids aged 20 in 2023 whose 2024 record says age 62: not accepted as the same person.
    for (let id = 11; id <= 16; id++) {
      lines.push(row(id, 2023, 20, "A10AB05"), row(id, 2024, 62, "A10AB05"));
    }
    const gz = path.join(dir, "ndr.csv.gz");
    await writeFile(gz, zlib.gzipSync(lines.join("\n")));
    const res = await aggregateUzisNdr(gz);
    const age20 = res.transitionByAge.find((r) => r.age === 20 && r.sex === "all");
    assert.ok(age20, "no transition row for age 20");
    assert.equal(age20.patient_years, 12);
    assert.equal(age20.eligible_next_year, 12);
    assert.equal(age20.observed_next_year, 6, "metformin add-on stays observed, age 62 does not");
    assert.equal(age20.care_gap_next_year, 6);
    assert.equal(age20.care_gap_pct, 50);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
