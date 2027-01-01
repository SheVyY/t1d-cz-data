// Sentences in the docs that quote a figure from a published table are checked here against the
// table, so a rebuild that moves the number fails until the sentence is updated.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "data", "processed");

const text = async (rel: string) =>
  (await readFile(path.join(ROOT, rel), "utf8")).replace(/\s+/g, " ");

const plainText = async (rel: string) =>
  (await text(rel)).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

async function table<T = Record<string, unknown>>(name: string): Promise<T[]> {
  const parsed = JSON.parse(await readFile(path.join(OUT_DIR, `${name}.json`), "utf8")) as {
    rows: T[];
  };
  return parsed.rows;
}

test("clinic counts quoted in METHODOLOGY, SOURCES, the web and both chart 05 languages match the tables", async () => {
  const regions = await table<{
    region_name: string;
    total_sites: number;
    adult_diabetology_sites: number;
    paediatric_diabetology_sites: number;
    both_diabetology_sites: number;
  }>("t1d-clinics-by-region");
  const districts = await table<{ paediatric_diabetology_sites: number }>(
    "t1d-clinics-by-district"
  );
  const sum = (key: keyof (typeof regions)[number]) =>
    regions.reduce((acc, r) => acc + Number(r[key]), 0);
  const total = sum("total_sites");
  const adult = sum("adult_diabetology_sites");
  const paed = sum("paediatric_diabetology_sites");
  const both = sum("both_diabetology_sites");
  assert.equal(adult + paed - both, total, "inclusion-exclusion identity");
  const regionsWithout = regions
    .filter((r) => r.paediatric_diabetology_sites === 0)
    .map((r) => r.region_name);
  const districtsWith = districts.filter((d) => d.paediatric_diabetology_sites > 0).length;

  const methodology = await text("METHODOLOGY.md");
  assert.ok(
    methodology.includes(
      `(\`${total}\` pracovišť celkem, \`${adult}\` dospělých, \`${paed}\` dětských, \`${both}\` smíšených)`
    ),
    "METHODOLOGY.md clinic totals drifted from t1d-clinics-by-region"
  );
  assert.ok(
    methodology.includes(
      `(${paed} míst ve ${districtsWith} ze 77 okresů; ${regionsWithout.length} kraje mají \`0\``
    ),
    "METHODOLOGY.md paediatric district and region counts drifted"
  );
  for (const [file, expected] of [
    ["SOURCES.md", `(${total} míst, ${paed} dětských)`],
    [
      "SOURCES.md",
      `Mapa ${total} diabetologických pracovišť (${adult} dospělých, ${paed} s přesným`,
    ],
    ["README.md", `${total} registrovaných pracovišť (${adult} dospělých, ${paed} s dětskou`],
    ["README.en.md", `${total} registered sites (${adult} adult, ${paed} with a dedicated`],
    ["GAPS.md", `pracovišť (${adult} dospělých, ${paed} s přesným`],
    ["docs/metodika.html", `${total} pracovišť diabetologie (${paed} dětských, ${both} smíšených)`],
    ["docs/index.html", `${adult} / ${paed}`],
    ["docs/en/index.html", `${adult} / ${paed}`],
    ["docs/index.html", `z toho ${both} smíšených`],
    ["docs/en/index.html", `including ${both} hospital sites serving both`],
    [
      "GAPS.md",
      `**\`${total}\`** registrovaných míst (\`${adult}\` dospělých, \`${paed}\` s přesným`,
    ],
  ] as const) {
    const content = file.endsWith(".html") ? await plainText(file) : await text(file);
    assert.ok(content.includes(expected), `${file} should say "${expected}"`);
  }

  // Chart 05: the Czech spec names the regions with no paediatric site; the English spec is
  // generated from src/chart-i18n.ts and must carry the same counts.
  const cs = await text("visualizations/05-clinics-by-region.vl.json");
  const en = await text("visualizations/en/05-clinics-by-region.vl.json");
  const shortName = (name: string) => name.replace(/^Kraj /, "").replace(/ kraj$/, "");
  for (const name of regionsWithout) {
    assert.ok(cs.includes(shortName(name)), `chart 05 does not name ${name} among regions with 0`);
  }
  for (const r of regions.filter((x) => x.paediatric_diabetology_sites > 0)) {
    const zeroList = /včetně 0 v krajích ([^)]*)\)/.exec(cs)?.[1] ?? "";
    assert.ok(
      !zeroList.includes(shortName(r.region_name)),
      `chart 05 lists ${r.region_name} as a region with 0 paediatric sites`
    );
  }
  assert.ok(cs.includes(`n = ${total})`), "chart 05 (cs) title total");
  assert.ok(en.includes(`n = ${total})`), "chart 05 (en) title total");
  assert.ok(
    en.includes(`${adult - both} adult-only, ${both} mixed, ${paed - both} pediatric-only`),
    "chart 05 (en) subtitle drifted from t1d-clinics-by-region"
  );
});

test("commuting shares quoted in METHODOLOGY, both READMEs and the web match t1d-device-commuting-by-district", async () => {
  const rows = await table<{
    year: number;
    district_name: string;
    category: string;
    total_packages: number | null;
    out_of_district_prescribed_packages: number | null;
    out_of_district_prescribing_pct: number | null;
    national_out_of_district_prescribing_pct: number;
  }>("t1d-device-commuting-by-district");
  const year = Math.max(...rows.map((r) => r.year));
  const latest = rows.filter((r) => r.year === year);
  const of = (category: string) => latest.filter((r) => r.category === category);
  const national = (category: string) => {
    const values = new Set(of(category).map((r) => r.national_out_of_district_prescribing_pct));
    assert.equal(values.size, 1, `${category}: one national share per year`);
    return [...values][0]!;
  };
  // The sentence quotes the total, so it only holds while no total in the year is hidden.
  const total = (category: string) => {
    assert.ok(
      of(category).every((r) => r.total_packages !== null),
      `${category}: hidden total`
    );
    return of(category).reduce((s, r) => s + r.total_packages!, 0);
  };
  const cs = (v: number) => v.toFixed(1).replace(".", ",");
  const en = (v: number) => v.toFixed(1);
  const thousands = (v: number) => v.toLocaleString("en-US").replaceAll(",", " ");
  const cgmShare = (name: string) => {
    const row = of("cgm_sensor").find((r) => r.district_name === name);
    assert.ok(
      row?.out_of_district_prescribed_packages != null && row.total_packages != null,
      `${name}: visible CGM counts`
    );
    return (row.out_of_district_prescribed_packages / row.total_packages) * 100;
  };
  const cgm = national("cgm_sensor");
  const pump = national("insulin_pump");

  const methodology = await text("METHODOLOGY.md");
  assert.ok(
    methodology.includes(
      `předepsáno ${cs(cgm)} % z ${thousands(total("cgm_sensor"))} balení senzorů a ${cs(pump)} % z ${thousands(total("insulin_pump"))} balení pump`
    ),
    "METHODOLOGY"
  );
  assert.ok(
    (await text("README.md")).includes(`bylo ${cs(cgm)} % balení senzorů a ${cs(pump)} % pump`)
  );
  assert.ok(
    (await text("README.en.md")).includes(
      `${en(cgm)}% of sensor packages and ${en(pump)}% of pumps`
    )
  );

  const webCs = await plainText("docs/index.html");
  const webEn = await plainText("docs/en/index.html");
  assert.ok(webCs.includes(`${cs(cgm)} % balení CGM/FGM senzorů`), "web cs CGM");
  assert.ok(webCs.includes(`${cs(pump)} % inzulinových pump`), "web cs pumps");
  assert.ok(webEn.includes(`${en(cgm)}% of reimbursed CGM/FGM`), "web en CGM");
  assert.ok(webEn.includes(`${en(pump)}% of insulin pumps`), "web en pumps");
  const districts: [cs: string, en: string][] = [
    ["Praha-západ", "Prague-West"],
    ["Rokycany", "Rokycany"],
    ["Plzeň-sever", "Plzeň-North"],
    ["Praha-východ", "Prague-East"],
    ["Brno-venkov", "Brno-venkov"],
  ];
  for (const [nameCs, nameEn] of districts) {
    const v = cgmShare(nameCs);
    assert.ok(webCs.includes(`${nameCs} ${cs(v)} %`), `web cs ${nameCs}`);
    assert.ok(webEn.includes(`${nameEn} ${en(v)}%`), `web en ${nameEn}`);
  }
  const praha = cgmShare("Hlavní město Praha");
  const olomouc = cgmShare("Olomouc");
  assert.ok(webCs.includes(`jen ${cs(praha)} % / ${cs(olomouc)} % CGM mimo okres`), "web cs hubs");
  assert.ok(webEn.includes(`${en(praha)}% / ${en(olomouc)}%`), "web en hubs");
  // "až 100 %" for pumps needs at least one visible district at 100 %.
  assert.ok(of("insulin_pump").some((r) => r.out_of_district_prescribing_pct === 100));
});

test("press, independence policy, and corrections log are linked in CS and EN portal pages (#274)", async () => {
  const [metodikaCs, metodikaEn, indexCs, indexEn] = await Promise.all([
    text("docs/metodika.html"),
    text("docs/en/methodology.html"),
    text("docs/index.html"),
    text("docs/en/index.html"),
  ]);

  for (const snippet of [
    'id="pro-media"',
    'id="opravy"',
    "mailto:data@sjednickou.cz",
    'data-copy-target="#press-cite-text"',
    "DATA_CHANGELOG.md",
  ]) {
    assert.ok(metodikaCs.includes(snippet), `docs/metodika.html missing ${snippet}`);
  }

  for (const snippet of [
    'id="press"',
    'id="corrections"',
    "mailto:data@sjednickou.cz",
    'data-copy-target="#press-cite-text"',
    "DATA_CHANGELOG.md",
  ]) {
    assert.ok(metodikaEn.includes(snippet), `docs/en/methodology.html missing ${snippet}`);
  }

  assert.ok(
    indexCs.includes("./metodika.html#pro-media"),
    "docs/index.html missing press footer link"
  );
  assert.ok(
    indexEn.includes("./methodology.html#press"),
    "docs/en/index.html missing press footer link"
  );
});

test("glossary term counts match the terms, and every local #link lands on an existing id", async () => {
  // Source codes in the page text link into the glossary, so a renamed id would strand them silently.
  const html = async (rel: string) => readFile(path.join(ROOT, rel), "utf8");
  for (const [rel, phrases] of [
    ["docs/metodika.html", [/Stručné vysvětlení (\d+) lékařských/, /Zobrazit (\d+) pojmů/]],
    ["docs/en/methodology.html", [/definitions of (\d+) clinical/, /Show all (\d+) terms/]],
  ] as const) {
    const page = (await html(rel)).replace(/\s+/g, " ");
    const terms = (page.match(/class="glossary-item"/g) ?? []).length;
    assert.ok(terms >= 10, `${rel}: expected >= 10 glossary terms, found ${terms}`);
    for (const phrase of phrases) {
      const shown = Number(phrase.exec(page)?.[1]);
      assert.equal(shown, terms, `${rel}: "${phrase.source}" says ${shown}, glossary has ${terms}`);
    }
  }

  const pages = (
    await Promise.all(
      ["docs", "docs/en"].map(async (dir) =>
        (await readdir(path.join(ROOT, dir)))
          .filter((f) => f.endsWith(".html"))
          .map((f) => `${dir}/${f}`)
      )
    )
  ).flat();
  assert.ok(pages.length >= 8, `expected >= 8 docs pages, found ${pages.length}`);
  const ids = new Map<string, Set<string>>();
  const idsOf = async (rel: string) => {
    if (!ids.has(rel))
      ids.set(rel, new Set([...(await html(rel)).matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]!)));
    return ids.get(rel)!;
  };
  const dead: string[] = [];
  for (const rel of pages) {
    for (const [, target, frag] of (await html(rel)).matchAll(/href="([^"#:?]*)#([^"]+)"/g)) {
      const file = target ? path.posix.join(path.posix.dirname(rel), target) : rel;
      if (!file.endsWith(".html")) continue;
      if (!(await idsOf(file)).has(frag!))
        dead.push(`${rel} -> ${target || "(same page)"}#${frag}`);
    }
  }
  assert.deepEqual(dead, [], `local links to missing ids:\n${dead.join("\n")}`);
});

test("chart tab counts, JSON-LD table count, and SUKL provenance allowlist match live markup", async () => {
  const { isSafeOfficialUrl, translateProvenanceField, formatVzpChangelogEntry } =
    await import("../../docs/explorer-logic.mjs");
  const { DATASET_SCHEMAS } = await import("../../src/schemas.ts");

  // 1. Every .chart-tab[data-chart-group] (N) label in CS & EN must match actual DOM section counts.
  for (const rel of ["docs/index.html", "docs/en/index.html"]) {
    const html = await readFile(path.join(ROOT, rel), "utf8");
    const sections = [...html.matchAll(/<section\b[^>]*class="chart-section"[^>]*>/g)].map((m) => ({
      group: /data-chart-group="([^"]+)"/.exec(m[0])?.[1] ?? "",
      featured: /\bdata-featured="true"/.test(m[0]),
    }));
    const tabs = [
      ...html.matchAll(
        /<button\b[^>]*class="chart-tab"[^>]*data-chart-group="([^"]+)"[^>]*>([\s\S]*?)<\/button>/g
      ),
    ];
    assert.ok(tabs.length >= 6, `${rel}: expected >= 6 chart tabs`);
    for (const [, grp, rawLabel] of tabs) {
      const countMatch = /\((\d+)\)/.exec(rawLabel!);
      assert.ok(countMatch, `${rel}: tab "${grp}" missing (N) count`);
      const shown = Number(countMatch[1]);
      const actual =
        grp === "all"
          ? sections.length
          : grp === "featured"
            ? sections.filter((s) => s.featured).length
            : sections.filter((s) => s.group === grp).length;
      assert.equal(shown, actual, `${rel}: tab "${grp}" shows (${shown}), DOM has ${actual}`);
    }
  }

  // 2. JSON-LD non-PII table count in docs/index.html matches DATASET_SCHEMAS.length - 1.
  const csIndex = await text("docs/index.html");
  assert.ok(
    csIndex.includes(`${DATASET_SCHEMAS.length - 1} agregovaných/katalogových tabulek`),
    `docs/index.html JSON-LD should list ${DATASET_SCHEMAS.length - 1} aggregated/catalog tables`
  );

  // 3. Every URL in provenance.json passes isSafeOfficialUrl (including SUKL opendata.sukl.gov.cz)
  //    and SUKL publisher translates cleanly to English; all VZP changelog categories map cleanly.
  const provenance = JSON.parse(await readFile(path.join(OUT_DIR, "provenance.json"), "utf8")) as {
    sources: Record<string, { sourceId: string; url: string; publisher: string }>;
  };
  const provEntries = Object.values(provenance.sources);
  assert.ok(
    provEntries.length >= 20,
    `expected >= 20 provenance sources, got ${provEntries.length}`
  );
  for (const src of provEntries) {
    assert.equal(
      isSafeOfficialUrl(src.url),
      true,
      `provenance ${src.sourceId} URL rejected by docs/explorer-logic.mjs: ${src.url}`
    );
  }
  assert.equal(
    translateProvenanceField("Státní ústav pro kontrolu léčiv (SÚKL)", "en"),
    "State Institute for Drug Control (SÚKL)"
  );
  const changelog = JSON.parse(
    await readFile(path.join(OUT_DIR, "vzp-reimbursement-changelog.json"), "utf8")
  ) as { rows: Parameters<typeof formatVzpChangelogEntry>[0][] };
  const stripRow = changelog.rows.find((r) => r.category === "test_strips");
  assert.ok(stripRow, "expected test_strips entry in vzp-reimbursement-changelog.json");
  assert.equal(formatVzpChangelogEntry(stripRow, "en").categoryLabel, "Test strips");
  assert.equal(formatVzpChangelogEntry(stripRow, "cs").categoryLabel, "Testovací proužky");
});

test("devices page names the year its VZP catalogue is valid for", async () => {
  // A failure in January means: check the annual caps in the law first, then move the year.
  const changelog = JSON.parse(
    await readFile(path.join(OUT_DIR, "vzp-reimbursement-changelog.json"), "utf8")
  ) as { rows: { effective_date: string }[] };
  const year = changelog.rows
    .map((r) => r.effective_date)
    .sort()
    .at(-1)!
    .slice(0, 4);
  for (const page of ["docs/pomucky.html", "docs/en/devices.html"]) {
    const html = await readFile(path.join(ROOT, page), "utf8");
    for (const tag of ["title", "h1"]) {
      const text = new RegExp(`<${tag}>([^<]+)</${tag}>`).exec(html)?.[1] ?? "";
      assert.ok(text.includes(`(${year})`), `${page} <${tag}> must name ${year}: ${text}`);
    }
  }
});
