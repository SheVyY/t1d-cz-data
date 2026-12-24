// Verifies 100% English metadata across all 48 schemas, codebook.csv, codelists.csv,
// Frictionless datapackage.json, W3C CSVW sidecars, and summary-metrics.json (#100).
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { codelistLabelEn } from "../../src/codelists-en.ts";
import { splitCsvLine } from "../../src/csv.ts";
import { resolveFieldDescriptionEn } from "../../src/schema-en-columns.ts";
import { DATASET_SCHEMAS } from "../../src/schemas.ts";
import type { SummaryMetrics } from "../../src/summary-metrics.ts";

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, "data");
const OUT_DIR = path.join(DATA_DIR, "processed");

const CZECH_DIACRITICS_RE = /[áčďéěíňóřšťúůýžÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]/;
const CZECH_PROSE_WORDS_RE =
  /(?<![\p{L}_])(aktuální|měsíčně|kumulativně|snímek|prázdné při|počet|podíl|hodnocený|kalendářní|roční|kraje|okresu|skryto|pacienti|balení|úhrada|výkonů|případů|neuvedeno|všechny|dospělí|děti|muži|ženy|vyžaduje)(?![\p{L}_])/iu;
const UK_PROSE_RE = /\b(paediatric|catalogue|centres?|programmes?|analogues?|grey)\b/i;

function stripCodeIdentifiers(text: string): string {
  return text.replace(/\b[a-z0-9]+_[a-z0-9_]+\b/g, "");
}

test("all 52 DATASET_SCHEMAS carry clean US English titleEn and descriptionEn", () => {
  assert.equal(DATASET_SCHEMAS.length, 52);
  for (const spec of DATASET_SCHEMAS) {
    assert.ok(spec.titleEn.trim().length > 10, spec.name + ": missing titleEn");
    assert.ok(spec.descriptionEn.trim().length > 40, spec.name + ": missing descriptionEn");
    for (const [field, val] of [
      ["titleEn", spec.titleEn],
      ["descriptionEn", spec.descriptionEn],
    ] as const) {
      assert.equal(
        CZECH_DIACRITICS_RE.test(val),
        false,
        spec.name + "." + field + " has Czech diacritics"
      );
      assert.equal(
        CZECH_PROSE_WORDS_RE.test(val),
        false,
        spec.name + "." + field + " has Czech prose"
      );
      assert.equal(val.includes("\u2014"), false, spec.name + "." + field + " has em-dash");
      assert.equal(
        UK_PROSE_RE.test(stripCodeIdentifiers(val)),
        false,
        spec.name + "." + field + " uses British spelling"
      );
    }
  }
});

test("resolveFieldDescriptionEn and codelistLabelEn cover explicit, override, common, and error paths", () => {
  assert.equal(
    resolveFieldDescriptionEn("t1d-ndr-trends", {
      name: "year",
      descriptionEn: "Custom override.",
    }),
    "Custom override."
  );
  assert.match(resolveFieldDescriptionEn("vzp-diabetes-devices", { name: "manufacturer" }), /VYR/);
  assert.match(
    resolveFieldDescriptionEn("t1d-ndr-trends", { name: "with_insulin" }),
    /WHO ATC A10A/
  );
  assert.throws(
    () => resolveFieldDescriptionEn("unknown-table", { name: "nonexistent_col" }),
    /Missing English column description/
  );

  assert.equal(codelistLabelEn("district_lau1", "CZ0100"), "Prague");
  assert.equal(codelistLabelEn("district_lau1", "CZ0201"), "Benešov");
  assert.equal(codelistLabelEn("nzis_age_group", "66000009"), "0-9");
  assert.equal(codelistLabelEn("nzis_age_group", "70001000"), "unknown");
  assert.equal(
    codelistLabelEn("age_band_hosp", "0-4"),
    "5-year NRHOSP hospitalization age band (0-4 years)"
  );
  assert.throws(
    () => codelistLabelEn("district_lau1", "INVALID"),
    /Missing English codelist label/
  );
  assert.throws(() => codelistLabelEn("nzis_age_group", "999"), /Missing English codelist label/);
  assert.throws(() => codelistLabelEn("unknown_list", "x"), /Missing English codelist label/);
});

test("codebook.csv carries non-empty, Czech-free description_en right after description_cs for all columns", async () => {
  const raw = (await readFile(path.join(OUT_DIR, "codebook.csv"), "utf8")).trim().split(/\r?\n/);
  const header = splitCsvLine(raw[0]!, ",");
  const idxCs = header.indexOf("description_cs");
  const idxEn = header.indexOf("description_en");
  assert.ok(idxCs >= 0, "codebook.csv missing description_cs");
  assert.equal(idxEn, idxCs + 1, "description_en must sit immediately after description_cs");

  const expectedCount = DATASET_SCHEMAS.reduce((sum, s) => sum + s.fields.length, 0);
  assert.equal(
    raw.length - 1,
    expectedCount,
    "codebook.csv row count must match total schema fields"
  );

  for (let i = 1; i < raw.length; i++) {
    const cells = splitCsvLine(raw[i]!, ",");
    const ds = cells[0]!;
    const col = cells[1]!;
    const descEn = cells[idxEn] ?? "";
    assert.ok(
      descEn.trim().length > 5,
      "codebook.csv row " + i + " (" + ds + "." + col + ") empty description_en"
    );
    assert.equal(
      CZECH_DIACRITICS_RE.test(descEn),
      false,
      "codebook.csv " + ds + "." + col + " description_en has Czech diacritics: " + descEn
    );
    assert.equal(
      CZECH_PROSE_WORDS_RE.test(descEn),
      false,
      "codebook.csv " + ds + "." + col + " description_en has Czech word: " + descEn
    );
    assert.equal(
      UK_PROSE_RE.test(stripCodeIdentifiers(descEn)),
      false,
      "codebook.csv " + ds + "." + col + " description_en uses British spelling: " + descEn
    );
  }
});

test("codelists.csv carries non-empty label_en right after label_cs for every row", async () => {
  const raw = (await readFile(path.join(OUT_DIR, "codelists.csv"), "utf8")).trim().split(/\r?\n/);
  const header = splitCsvLine(raw[0]!, ",");
  assert.deepEqual(header, ["codelist", "code", "label_cs", "label_en"]);
  assert.ok(raw.length >= 270, "expected >= 270 codelist entries");

  for (let i = 1; i < raw.length; i++) {
    const [codelist, code, , labelEn = ""] = splitCsvLine(raw[i]!, ",");
    assert.ok(
      labelEn.trim().length > 0,
      "codelists.csv empty label_en for " + codelist + "." + code
    );
    assert.equal(
      CZECH_PROSE_WORDS_RE.test(labelEn),
      false,
      "codelists.csv " + codelist + "." + code + " label_en has Czech word: " + labelEn
    );
    assert.equal(
      UK_PROSE_RE.test(stripCodeIdentifiers(labelEn)),
      false,
      "codelists.csv " + codelist + "." + code + " label_en uses British spelling: " + labelEn
    );
  }
});

test("datapackage.json, W3C CSVW sidecars, and summary-metrics.json emit complete English metadata", async () => {
  const pkg = JSON.parse(await readFile(path.join(DATA_DIR, "datapackage.json"), "utf8")) as {
    title_en?: string;
    description_en?: string;
    resources: Array<{
      name: string;
      title_en?: string;
      description_en?: string;
      schema: { fields: Array<{ name: string; description_en?: string }> };
    }>;
  };
  assert.ok((pkg.title_en ?? "").length > 10);
  assert.ok((pkg.description_en ?? "").length > 40);
  assert.equal(pkg.resources.length, DATASET_SCHEMAS.length);
  for (const res of pkg.resources) {
    assert.ok((res.title_en ?? "").trim().length > 5, res.name + ": missing title_en");
    assert.ok((res.description_en ?? "").trim().length > 30, res.name + ": missing description_en");
    assert.equal(
      CZECH_DIACRITICS_RE.test(res.description_en!),
      false,
      res.name + ": Czech diacritics"
    );
    for (const f of res.schema.fields) {
      assert.ok(
        (f.description_en ?? "").trim().length > 5,
        res.name + "." + f.name + ": missing description_en"
      );
      assert.equal(
        CZECH_DIACRITICS_RE.test(f.description_en!),
        false,
        res.name + "." + f.name + ": Czech diacritics"
      );
    }
  }

  type LangValue = { "@value": string; "@language": string };
  for (const spec of DATASET_SCHEMAS) {
    const csvw = JSON.parse(
      await readFile(path.join(OUT_DIR, spec.name + ".csv-metadata.json"), "utf8")
    ) as {
      "dc:title": LangValue[];
      "dc:description": LangValue[];
      tableSchema: { columns: Array<{ name: string; "dc:description": LangValue[] }> };
    };
    for (const [key, list] of [
      ["dc:title", csvw["dc:title"]],
      ["dc:description", csvw["dc:description"]],
    ] as const) {
      assert.ok(Array.isArray(list), spec.name + " CSVW " + key + " must be a language array");
      const cs = list.find((v) => v["@language"] === "cs");
      const en = list.find((v) => v["@language"] === "en");
      assert.ok(cs && cs["@value"].trim().length > 0, spec.name + " CSVW missing cs " + key);
      assert.ok(en && en["@value"].trim().length > 0, spec.name + " CSVW missing en " + key);
      assert.equal(CZECH_DIACRITICS_RE.test(en["@value"]), false, spec.name + " CSVW en " + key);
    }
    assert.equal(csvw.tableSchema.columns.length, spec.fields.length);
    for (const col of csvw.tableSchema.columns) {
      const en = col["dc:description"].find((v) => v["@language"] === "en");
      const cs = col["dc:description"].find((v) => v["@language"] === "cs");
      assert.ok(
        cs && cs["@value"].trim().length > 0,
        spec.name + "." + col.name + " CSVW missing cs"
      );
      assert.ok(
        en && en["@value"].trim().length > 0,
        spec.name + "." + col.name + " CSVW missing en"
      );
      assert.equal(
        CZECH_DIACRITICS_RE.test(en["@value"]),
        false,
        spec.name + "." + col.name + " CSVW en"
      );
    }
  }

  const summary = JSON.parse(
    await readFile(path.join(OUT_DIR, "summary-metrics.json"), "utf8")
  ) as SummaryMetrics;
  assert.equal(summary.datasets.length, DATASET_SCHEMAS.length);
  for (const ds of summary.datasets) {
    assert.ok(ds.timeRangeEn.trim().length > 0, ds.name + ": missing timeRangeEn");
    assert.equal(
      CZECH_DIACRITICS_RE.test(ds.timeRangeEn),
      false,
      ds.name + ": Czech diacritics in timeRangeEn"
    );
    assert.equal(
      CZECH_PROSE_WORDS_RE.test(ds.timeRangeEn),
      false,
      ds.name + ": Czech word in timeRangeEn"
    );
    assert.ok(ds.descriptionEn.trim().length > 40, ds.name + ": missing descriptionEn");
    assert.equal(
      CZECH_DIACRITICS_RE.test(ds.descriptionEn),
      false,
      ds.name + ": Czech diacritics in descriptionEn"
    );
  }
});
