// Rare procedures reach 1-4 people a year; a published count that small, next to a news story,
// can point at a person. These tests hold that every count of such a row stays hidden.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { SMALL_CELL_THRESHOLD } from "../../src/regions.ts";
import {
  KEY_DIABETOLOGY_PROCEDURES,
  type ProcedureE10Row,
  suppressSmallProcedure,
} from "../../src/uzis-procedures.ts";

const row = (patients: number): ProcedureE10Row => ({
  year: 2025,
  procedure_code: "13025",
  procedure_label: "Transplantace Langerhansových ostrůvků",
  is_key_diabetology: true,
  suppression_flag: "none",
  total_points: 181708,
  total_czk: null,
  quantity: patients + 1,
  unique_patients: patients,
  contacts: patients,
});

test("a procedure with 1 to 4 patients hides every count of its row", () => {
  for (let n = 1; n < SMALL_CELL_THRESHOLD; n++) {
    const hidden = suppressSmallProcedure(row(n));
    assert.equal(hidden.suppression_flag, "primary");
    for (const k of [
      "unique_patients",
      "quantity",
      "contacts",
      "total_points",
      "total_czk",
    ] as const)
      assert.equal(hidden[k], null, `${k} leaks ${n}`);
    assert.equal(hidden.procedure_code, "13025");
  }
});

test("a procedure with 5 or more patients keeps its counts", () => {
  const kept = suppressSmallProcedure(row(SMALL_CELL_THRESHOLD));
  assert.equal(kept.suppression_flag, "none");
  assert.equal(kept.unique_patients, SMALL_CELL_THRESHOLD);
});

test("the published procedures table has no count of 1 to 4 people", () => {
  const data = JSON.parse(
    readFileSync(new URL("../../data/processed/t1d-procedures-e10.json", import.meta.url), "utf8")
  ) as { rows: ProcedureE10Row[] };
  for (const r of data.rows) {
    if (r.suppression_flag === "primary") {
      assert.equal(r.unique_patients, null);
      assert.equal(r.quantity, null);
      continue;
    }
    assert.ok(
      r.unique_patients === null ||
        r.unique_patients === 0 ||
        r.unique_patients >= SMALL_CELL_THRESHOLD,
      `${r.year} ${r.procedure_code} publishes ${r.unique_patients} patients`
    );
  }
});

test("podiatric amniotic-membrane procedure 13067 is retained as key diabetology and honours <5 SDC (#15)", () => {
  assert.match(KEY_DIABETOLOGY_PROCEDURES["13067"] ?? "", /amniov/i);
  const hidden = suppressSmallProcedure({
    ...row(3),
    procedure_code: "13067",
    procedure_label: KEY_DIABETOLOGY_PROCEDURES["13067"]!,
  });
  assert.equal(hidden.suppression_flag, "primary");
  assert.equal(hidden.unique_patients, null);

  const data = JSON.parse(
    readFileSync(new URL("../../data/processed/t1d-procedures-e10.json", import.meta.url), "utf8")
  ) as { rows: ProcedureE10Row[] };
  const rows13067 = data.rows.filter((r) => r.procedure_code === "13067");
  assert.ok(rows13067.length >= 5, `expected 13067 across >= 5 years, got ${rows13067.length}`);
  for (const r of rows13067) {
    assert.equal(r.is_key_diabetology, true);
  }
});
