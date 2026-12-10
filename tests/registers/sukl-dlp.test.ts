import assert from "node:assert/strict";
import test from "node:test";
import {
  buildAtcIndex,
  classifyErecept,
  containerOf,
  firstWord,
  glucagonForm,
  insulinGroup,
  normalizeSuklCode,
  parseDlpCsv,
  resolveDlpUrl,
  unmatchedLookalikes,
  type DlpRow,
} from "../../src/sukl-dlp.ts";

const INDEX = "https://opendata.sukl.gov.cz/katalog-otevrenych-dat/databaze-lecivych-pripravku-dlp";

test("resolveDlpUrl picks the newest DLP link, absolute or relative", () => {
  const html = `<a href="https://opendata.sukl.gov.cz/soubory/SOD20261127/DLP20261127.zip">x</a>
    <a href="/soubory/SOD20261001/DLP20261001.zip">old</a>`;
  assert.deepEqual(resolveDlpUrl(html, INDEX), {
    url: "https://opendata.sukl.gov.cz/soubory/SOD20261127/DLP20261127.zip",
    date: "20261127",
  });
  assert.throws(() => resolveDlpUrl("<html></html>", INDEX), /nebyl nalezen/);
});

test("parseDlpCsv reads cp1250 by header name and rejects ragged rows", () => {
  const csv = "KOD_SUKL;NAZEV;FORMA;OBAL;CESTA;ATC_WHO;EXTRA\n9;LÉK ŽLUŤ;INJ;PEP;SC;A10AB01;x\n";
  // `É` (0xC9) is identical in latin1 and cp1250; `Ž` (0x8E) and `Ť` (0x8D) differ and are mapped explicitly.
  const buf = Buffer.from(csv.replace("Ž", "\u008e").replace("Ť", "\u008d"), "latin1");
  const rows = parseDlpCsv(buf);
  assert.equal(rows[0]!.code, "0000009");
  assert.equal(rows[0]!.name, "LÉK ŽLUŤ");
  assert.equal(rows[0]!.atc, "A10AB01");
  assert.throws(() => parseDlpCsv(Buffer.from("KOD_SUKL;NAZEV\n1;a\n")), /chybí sloupec/);
  assert.throws(
    () => parseDlpCsv(Buffer.from("KOD_SUKL;NAZEV;FORMA;OBAL;CESTA;ATC_WHO\n1;a;b\n")),
    /sloupců/
  );
});

const row = (code: string, name: string, atc: string, obal = "", cesta = ""): DlpRow => ({
  code: normalizeSuklCode(code),
  name,
  forma: "",
  obal,
  cesta,
  atc,
});

test("ATC index: exact code first, then a name whose rows all agree", () => {
  const index = buildAtcIndex([
    row("1", "HUMULIN R CARTRIDGE", "A10AB01", "ZVL"),
    row("2", "HUMULIN R CARTRIDGE", "A10AB01", "ZVL"),
    row("3", "MIXED NAME", "A10AB01", "PEP"),
    row("4", "MIXED NAME", "A10AC01", "PEP"),
    row("5", "GLUCAGEN", "H04AA01", "VIA"),
    row("6", "BAQSIMI", "H04AA01", "MDC", "NAS"),
  ]);
  const hit = classifyErecept(index, "999", "HUMULIN R CARTRIDGE", "INJ SOL ZVL");
  assert.deepEqual(hit, { kind: "insulin", group: "fast_acting", container: "cartridge" });
  assert.equal(classifyErecept(index, "999", "MIXED NAME", "INJ"), "unmatched");
  assert.equal(classifyErecept(index, "999", "UNKNOWN", "INJ"), "unmatched");
  assert.deepEqual(classifyErecept(index, "6", "BAQSIMI", ""), { kind: "glucagon", form: "nasal" });
  assert.deepEqual(classifyErecept(index, "5", "GLUCAGEN", ""), {
    kind: "glucagon",
    form: "injection",
  });
});

test("a known non-insulin code is ignored, not reported as unmatched", () => {
  const index = buildAtcIndex([row("7", "PARACETAMOL", "N02BE01")]);
  assert.equal(classifyErecept(index, "7", "PARACETAMOL", ""), null);
});

test("name fallback uses the FORMA suffix when OBAL is not shared", () => {
  const index = buildAtcIndex([row("1", "X", "A10AB01", "PEP"), row("2", "X", "A10AB01", "VIA")]);
  assert.deepEqual(classifyErecept(index, "9", "X", "INJ SOL VIA"), {
    kind: "insulin",
    group: "fast_acting",
    container: "vial",
  });
});

test("insulinGroup follows the ATC table incl. the GLP-1 combinations", () => {
  assert.equal(insulinGroup("A10AB05"), "fast_acting");
  assert.equal(insulinGroup("A10AC01"), "intermediate");
  assert.equal(insulinGroup("A10AD05"), "premixed");
  assert.equal(insulinGroup("A10AE04"), "long_acting");
  assert.equal(insulinGroup("A10AE54"), "basal_glp1_combo");
  assert.equal(insulinGroup("A10AE56"), "basal_glp1_combo");
  assert.equal(insulinGroup("A10AF01"), "other");
  assert.equal(insulinGroup("A10BA02"), null);
  assert.equal(insulinGroup(""), null);
});

test("container and glucagon form", () => {
  assert.equal(containerOf("PEP", ""), "pen");
  assert.equal(containerOf("ZVL", ""), "cartridge");
  assert.equal(containerOf("VIA", ""), "vial");
  assert.equal(containerOf("AMP", ""), "other");
  assert.equal(containerOf(null, "INJ SOL PEP"), "pen");
  assert.equal(containerOf(null, ""), "other");
  assert.equal(glucagonForm("NAS"), "nasal");
  assert.equal(glucagonForm("SC"), "injection");
  assert.equal(glucagonForm(null), "injection");
});

test("unmatched lookalikes share the first word of a matched product", () => {
  assert.equal(firstWord("Humulin R (cartridge)"), "HUMULIN");
  const out = unmatchedLookalikes(
    new Map([
      ["0000002", "HUMULIN N CARTRIDGE"],
      ["0000001", "ASPIRIN"],
    ]),
    new Set(["HUMULIN"])
  );
  assert.deepEqual(out, [{ code: "0000002", name: "HUMULIN N CARTRIDGE" }]);
});
