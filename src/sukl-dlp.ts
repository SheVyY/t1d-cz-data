// SÚKL DLP codebook: finds the current file, reads it and classifies products by ATC (#236).
// Only the current DLP exists online, so old eRecept codes missing from it fall back to an exact
// product name whose rows all agree on one ATC; anything else stays unmatched and is reported.
import { compareCodeUnits } from "./text-format.ts";
import { readZipEntryBuffer } from "./zip-entry.ts";

export type DlpRow = {
  code: string;
  name: string;
  forma: string;
  obal: string;
  cesta: string;
  atc: string;
};
export type SuklInsulinGroup =
  "fast_acting" | "intermediate" | "premixed" | "long_acting" | "basal_glp1_combo" | "other";
export type SuklContainer = "pen" | "cartridge" | "vial" | "other";
export type SuklGlucagonForm = "injection" | "nasal";
export type SuklProduct =
  | { kind: "insulin"; group: SuklInsulinGroup; container: SuklContainer }
  | { kind: "glucagon"; form: SuklGlucagonForm };

type NameEntry = { atc: string | null; obal: string | null; cesta: string | null };
export type DlpIndex = {
  byCode: Map<string, { atc: string; obal: string; cesta: string }>;
  byName: Map<string, NameEntry>;
};

const DLP_LINK = /(?:https?:\/\/[^"'\s<>]*?\/)?soubory\/SOD(\d{8})\/DLP(\d{8})\.zip/g;
const REQUIRED = ["KOD_SUKL", "NAZEV", "FORMA", "OBAL", "CESTA", "ATC_WHO"] as const;

/** Newest `SODyyyymmdd/DLPyyyymmdd.zip` link on the catalog page (older ones 404). */
export function resolveDlpUrl(html: string, indexUrl: string): { url: string; date: string } {
  let best: { url: string; date: string } | null = null;
  for (const m of html.matchAll(DLP_LINK)) {
    if (m[1] !== m[2]) continue;
    const url = new URL(`/soubory/SOD${m[1]}/DLP${m[2]}.zip`, indexUrl).toString();
    if (!best || m[1]! > best.date) best = { url, date: m[1]! };
  }
  if (!best) throw new Error(`Na stránce SÚKL (${indexUrl}) nebyl nalezen odkaz na DLP*.zip.`);
  return best;
}

/** 7-digit SÚKL code, so "9" and "0000009" meet. */
export function normalizeSuklCode(code: string): string {
  return code.trim().padStart(7, "0");
}

/** cp1250, `;` separated, parsed by header name; throws if any row has another column count. */
export function parseDlpCsv(buf: Buffer): DlpRow[] {
  const lines = new TextDecoder("windows-1250").decode(buf).split(/\r?\n/);
  const header = (lines[0] ?? "").replace(/^﻿/, "").split(";");
  const idx = new Map(header.map((h, i) => [h.trim(), i]));
  for (const h of REQUIRED) if (!idx.has(h)) throw new Error(`DLP: chybí sloupec ${h}`);
  const at = (c: string[], h: string) => (c[idx.get(h)!] ?? "").trim();
  const rows: DlpRow[] = [];
  let expected = 0;
  for (const line of lines.slice(1)) {
    if (!line) continue;
    expected += 1;
    const c = line.split(";");
    if (c.length !== header.length) {
      throw new Error(`DLP: řádek ${expected + 1} má ${c.length} sloupců místo ${header.length}.`);
    }
    rows.push({
      code: normalizeSuklCode(at(c, "KOD_SUKL")),
      name: at(c, "NAZEV"),
      forma: at(c, "FORMA"),
      obal: at(c, "OBAL"),
      cesta: at(c, "CESTA"),
      atc: at(c, "ATC_WHO"),
    });
  }
  if (rows.length !== expected || rows.length === 0) throw new Error("DLP: počet řádků nesedí.");
  return rows;
}

export async function loadDlp(zipPath: string): Promise<DlpRow[]> {
  return parseDlpCsv(await readZipEntryBuffer(zipPath, "dlp_lecivepripravky.csv"));
}

function onlyValue(values: ReadonlySet<string>): string | null {
  return values.size === 1 ? [...values][0]! : null;
}

export function buildAtcIndex(rows: readonly DlpRow[]): DlpIndex {
  const byCode: DlpIndex["byCode"] = new Map();
  const seen = new Map<string, { atc: Set<string>; obal: Set<string>; cesta: Set<string> }>();
  for (const r of rows) {
    byCode.set(r.code, { atc: r.atc, obal: r.obal, cesta: r.cesta });
    if (!r.name) continue;
    const e = seen.get(r.name) ?? { atc: new Set(), obal: new Set(), cesta: new Set() };
    // An empty value carries no classification, so it does not veto the name.
    if (r.atc) e.atc.add(r.atc);
    if (r.obal) e.obal.add(r.obal);
    if (r.cesta) e.cesta.add(r.cesta);
    seen.set(r.name, e);
  }
  const byName: DlpIndex["byName"] = new Map();
  for (const [name, e] of seen) {
    byName.set(name, { atc: onlyValue(e.atc), obal: onlyValue(e.obal), cesta: onlyValue(e.cesta) });
  }
  return { byCode, byName };
}

export function insulinGroup(atc: string): SuklInsulinGroup | null {
  const a = atc.toUpperCase();
  if (!a.startsWith("A10A")) return null;
  if (a.startsWith("A10AB")) return "fast_acting";
  if (a.startsWith("A10AC")) return "intermediate";
  if (a.startsWith("A10AD")) return "premixed";
  if (a.startsWith("A10AE5")) return "basal_glp1_combo";
  if (a.startsWith("A10AE")) return "long_acting";
  return "other";
}

/** DLP `OBAL` of the code (for name-fallback codes, of the same-name product); the eRecept `FORMA` suffix (… PEP, ZVL, VIA) only when `OBAL` is empty. */
export function containerOf(obal: string | null, forma: string): SuklContainer {
  const code = obal || forma.trim().split(/\s+/).pop() || "";
  if (code === "PEP") return "pen";
  if (code === "ZVL") return "cartridge";
  if (code === "VIA") return "vial";
  return "other";
}

export function glucagonForm(cesta: string | null): SuklGlucagonForm {
  return cesta === "NAS" ? "nasal" : "injection";
}

/**
 * Insulin / glucagon classification of one eRecept row. `null` means not relevant, `"unmatched"`
 * means neither the code nor the exact name resolves to a single ATC.
 */
export function classifyErecept(
  index: DlpIndex,
  code: string,
  name: string,
  forma: string
): SuklProduct | null | "unmatched" {
  const direct = index.byCode.get(normalizeSuklCode(code));
  const viaName = direct ? undefined : index.byName.get(name.trim());
  const atc = direct ? direct.atc : viaName?.atc;
  if (!atc) return direct ? null : "unmatched";
  const group = insulinGroup(atc);
  if (group) {
    return {
      kind: "insulin",
      group,
      container: containerOf(direct ? direct.obal : viaName!.obal, forma),
    };
  }
  if (atc.toUpperCase().startsWith("H04AA")) {
    return { kind: "glucagon", form: glucagonForm(direct ? direct.cesta : viaName!.cesta) };
  }
  return null;
}

export function firstWord(name: string): string {
  return (
    name
      .trim()
      .toUpperCase()
      .split(/[\s,/()-]+/)[0] ?? ""
  );
}

/** Unmatched codes that look like a matched insulin or glucagon product (same first word). */
export function unmatchedLookalikes(
  unmatched: ReadonlyMap<string, string>,
  matchedFirstWords: ReadonlySet<string>
): { code: string; name: string }[] {
  const out: { code: string; name: string }[] = [];
  for (const [code, name] of unmatched) {
    if (matchedFirstWords.has(firstWord(name))) out.push({ code, name });
  }
  return out.sort((a, b) => compareCodeUnits(a.code, b.code));
}
