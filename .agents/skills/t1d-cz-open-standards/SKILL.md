---
name: t1d-cz-open-standards
description: Exports Czech DIA/NKOD DCAT-AP-CZ, EU HealthDCAT-AP/EHDS, Frictionless v2, W3C CSVW, Apache Parquet, Excel workbooks, Vega-Lite v6 and SVG charts, docs/llms.txt, MCP schema parity, and human-readable documentation in t1d-cz-data. Use when registering dataset schemas, editing visualizations/*.vl.json, rendering SVGs, updating src/llms-txt.ts or MCP tool schemas, or editing README, reports, or docs copy.
---

# Open-Data Standards, Charts & Editorial Quality (`t1d-cz-data`)

Schema export workflow, Vega-Lite visualization hygiene, and editorial guardrails.

## 1. Registering a new dataset table

Follow this exact sequence whenever adding or changing a published CSV/JSON table:

1. Register the table schema, primary key, Czech/English titles, Excel sheet name (`<= 31` chars), and source IDs in the matching `src/schemas-<domain>.ts` (a new domain file must be added to the `src/schemas.ts` barrel; `tests/standards/schema-registry.test.ts` checks it). `titleCs` must read `<zdroj>: <název>`, because the Excel sheet shows the source on its own line.
   - **Excel for people:** give every new column a short Czech header in `src/xlsx-labels.ts` and every new code a Czech display value in `src/xlsx-values.ts`. CSV and Parquet keep the codes. `tests/standards/xlsx-sheet.test.ts` fails on a missing label, an unmapped code or two codes shown the same way.
2. Run the export pipeline:
   ```bash
   pnpm export:standards
   ```
   This regenerates W3C CSVW (`data/processed/*.csv-metadata.json`), Frictionless v2 (`data/datapackage.json` with `"type": "table"`, `rowCount`, `snapshot_date`, and referentially intact `foreignKeys`), Czech NKOD `DCAT-AP-CZ 2024-05-28` (`data/catalog.dcat.jsonld`, `data/dcat/*.jsonld`, and dereferenceable `data/publisher.jsonld` `foaf:Agent` with canonical `https://data.sjednickou.cz/data/...` IRIs, exact per-dataset `časové_pokrytí`, accurate `periodicita_aktualizace`, `typ_média`, `poskytovatel`, `prvek_rúian`, `iri`, `přístupové_url`, and DIA-compliant `není-autorskoprávně-chráněnou-databází`), companion EU `DCAT-AP 3.0` + `HealthDCAT-AP` / EHDS (`2025/327` ELI) catalog (`src/standards-healthdcat.ts` -> `data/catalog.healthdcat-ap.jsonld` with official HealthData@EU `healthCategory`, `numberOfRecords`, W3C DPV terms, `byteSize`, and `SHA-256` checksums), Frictionless v2 `datapackage.json` (`sources` + 96 Parquet/JSON `distributions`), `codebook.csv`, `codelists.csv`, Apache Parquet (`data/parquet/*.parquet`, preserving true SQL `NULL` and `snapshot_date` in `kvMetadata`), two deterministic Excel workbooks (`data/excel/t1d-cz-prehled.xlsx` with 20 sheets and `data/excel/t1d-cz-data.xlsx` with 55 sheets, both including an auto-generated `Slovníček sloupců` sheet), and `data/SHA256SUMS` (275 files).
   - **DCAT-AP-CZ, CSVW, CC BY 4.0 & Pages guardrails:** `publisherSummary()` must cover `sukl-` -> `SÚKL` with `SUKL_TERMS_URL`; multi-source ÚZIS tables (`t1d-regional-rates-esp2013`) must credit all CC BY 4.0 authors via `findAllCcByUzisSources()` (never stop at the first match); partial-year SÚKL datasets must compute `konec` from the actual latest month (`latestMonthEnd()`), never hardcode `YYYY-12-31`; `src/inventory-sync.ts` must match singular `-sheet` alongside plural `sheets`; `.github/workflows/pages.yml` must copy EN root Markdown docs (`DATA_CARD.en.md`, `LEGAL.en.md`, `GLOSSARY.en.md`, `CONTRIBUTING*.md`) removes duplicate `_site/docs/sitemap.xml`, generates `_site/en/index.html` with `no-referrer` + CSP meta, fingerprints `theme-init.js` alongside `styles.css`/`app.js`/`*.mjs`, and ships `docs/.well-known/security.txt` (`Expires <= 365` days per RFC 9116) alongside CZ docs; NKOD harvest URL on GitHub Pages is `https://data.sjednickou.cz/data/catalog.dcat.jsonld` and the EU HealthDCAT-AP companion catalog is `https://data.sjednickou.cz/data/catalog.healthdcat-ap.jsonld`.
3. **Downstream consumer contract (`#109`):** never rename or break contracted `v1.x` files, cohorts, or exported constants (`t1d-ndr-trends.json`, `t1d-ndr-onset-adoption.json`, `t1d-ndr-age-sex-tech.json`, `t1d-ndr-by-district.json`, `t1d-ndr-transition-cohort.json`, `t1d-procedures-e10.json`, `t1d-hospitalizations-e10.json`, `t1d-clinics-by-region.json`, `t1d-clinics-by-district.json`, `t1d-clinics-sites.json`, `vzp-diabetes-devices.json`, `vzp-monthly-diff.json`, `vzp-reimbursement-changelog.json`, and `src/clinics.ts` `ALLOWED_FACILITY_TYPES` / `NOT_A_CLINIC_HARD`) without a major version bump (`tests/contracts/contracts.test.ts` and `CONTRIBUTING.md`).
4. Verify cell-level schema compliance, Parquet roundtrip via `hyparquet`, and checksums:
   ```bash
   node --test tests/standards/standards.test.ts
   (cd data && shasum -a 256 -c SHA256SUMS)
   ```

## 2. Publication-grade Vega-Lite v6 & SVG charts

Every chart in `visualizations/*.vl.json` must pin `$schema: "https://vega.github.io/schema/vega-lite/v6.json"` (matching `vega-lite@6.5.0` in `docs/vendor/` with zero console warnings) and meet scientific publication and WCAG AA standards:

1. **Data integrity & schemas:**
   - Declare explicit `data.format.parse` types for every numeric/string column (prevents string sorting like `"84" > "175"`).
   - Declare explicit `encoding.color.scale.domain` matching its `range` (prevents color swaps on refresh) and explicit `type` on every tooltip field. For sex-stratified charts (`06`, `07`), use **men = `#0072B2` (Okabe-Ito blue)** and **women = `#B8336A` (deep berry/rose, 5.9:1 on `#faf9f6`, colorblind-safe)**; never assign blue to women.
   - Never reuse an all-population percentage inside a subset's tooltip (e.g. youth `0-19` must compute `youth_0_19_urgent_cases / youth_0_19_cases`); disclose overlapping subsets explicitly.
   - Start bar charts and count lines at zero (`scale.zero: true`), and drive provisional-year labels dynamically from `max_quarter`.
2. **Accessibility, colorblind safety & print legibility:**
   - Use Okabe-Ito / CVD-safe high-contrast palettes (`>= 4.5:1` text, `>= 3:1` graphical marks); never fade provisional bars with low opacity (use distinct hue or pattern).
   - Pair color with a second channel (`strokeDash`, point `shape`, or direct end-of-bar value labels) so charts remain legible in greyscale and print.
3. **SDC `< 5` gaps & multi-panel alignment:**
   - On any ordinal/age/year axis where `< 5` suppression can drop a row (especially stacked `vconcat` panels like `06`), pin explicit `scale.domain` on every panel and mark the gap in-plot (`"SDC < 5"`).
4. **Metadata, SVG rendering & GitHub `<img>` fallback guard (`scripts/render-charts.ts`):**
   - Include official source (`ÚZIS`/`VZP`), reference period, exact cohort/denominator (`n = ...`), and `CC BY 4.0` in the subtitle.
   - Keep rendered SVG width `<= 880 px`, zero truncated `…` ellipses (use `labelLimit: 300-320` on merged `color` + `strokeDash` legends), and zero Vega-Lite compile warnings (use `resolve.legend` instead of conflicting `legend: null` on shared scales).
   - Vega outputs `<rect width="..." height="..." fill="#faf9f6"/>` without `class="background"`, so `injectEditorialFrame()` must extend the paper fill rect without relying on `class="background"`.
   - Never rely on `"labelOverlap": "parity"` on ordinal X-axes with `> 10` ticks (headless `renderer: "none"` renders all ticks and collides them); specify explicit `"values": [...]`.
   - Always verify all 50 CS/EN SVGs in Chromium under system Arial/Helvetica fallback fonts (matching GitHub README `<img>` rendering, which strips external webfonts) with `>= 3 px` label separation, `>= 3:1` WCAG graphical contrast, and deuteranopia-safe color pairs.
5. **Regeneration & verification:**
   ```bash
   pnpm render:charts && node --test tests/web/visualizations.test.ts
   ```
   Every `.vl.json` spec must be mounted in `docs/index.html` and `docs/en/index.html` (`docs/chart-embed.mjs` reads the list from the page). `pnpm render:charts` generates Czech SVGs (`visualizations/svg/*.svg`) AND deterministic US English specs (`visualizations/en/*.vl.json` via `src/chart-i18n.ts`) + English SVGs (`visualizations/svg/en/*.svg`); `README.md` embeds `visualizations/svg/*.svg` and `README.en.md` embeds `visualizations/svg/en/*.svg`. Remember `refresh-data.yml` commits `data/`, `reports/`, `visualizations/svg/`, and `visualizations/en/`.

## 3. Cross-domain change-impact propagation

When editing one layer, always regenerate and verify its coupled downstream layers before committing:

| Changed area                                                  | Must regenerate / sync                                                                                                                                               | Guarded automatically by                                                                             |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `src/uzis-*.ts`, `src/vzp.ts`, `src/clinics.ts`, `src/sdc.ts` | `pnpm build:data && pnpm export:standards && pnpm render:charts && pnpm report`; update headline figures in `README*`, `docs/index.html`, `visualizations/*.vl.json` | `data-quality`, `sdc-adversarial`, `integrity-and-parity`, `standards`, `visualizations`, `examples` |
| `src/schemas*.ts`                                             | `pnpm export:standards`; update `examples/*`, `visualizations/*.vl.json`, and `src/mcp-tool-defs.ts` if columns or tables changed                                    | `standards`, `examples`, `visualizations`, `mcp-regressions`                                         |
| `src/llms-txt.ts`, `src/mcp-*.ts`, `workers/mcp/index.ts`     | `pnpm sync:docs` (regenerates `docs/llms.txt`); keep `MCP_TOOLS` `outputSchema` in 1:1 parity with `structuredContent` and `KNOWN_DATA_GAPS` synced with `GAPS.md`   | `mcp-tools`, `mcp-protocol`, `mcp-worker`, `mcp-clinical-audit`, `mcp-regressions`                   |
| `visualizations/*.vl.json`, `scripts/render-charts.ts`        | `pnpm render:charts`; check `docs/index.html`, `docs/en/index.html`, `README*`                                                                                       | `visualizations`, `links-and-provenance`                                                             |
| `sources.json`, `LEGAL.md`, `data/LICENSE.md`                 | Check `src/standards.ts`, `SOURCES.md`, `DATA_CARD.md`, `README*`                                                                                                    | `sources`, `standards`, `links-and-provenance`                                                       |
| `.agents/skills/*`                                            | Mirror identically to `~/.agents/skills/*`                                                                                                                           | `editorial-quality`                                                                                  |

## 4. Human-readable documentation & editorial guardrail

Write Czech and English docs (`README.md`, `README.en.md`, `METHODOLOGY.md`, `DATA_CARD.md`, `SOURCES.md`, `GAPS.md`, `GLOSSARY.md`, `LEGAL.md`, `CONTRIBUTING.md`, `docs/index.html`, reports) and GitHub repo metadata (`About`, `Homepage`, `Discussions`) in an **objective, calm, emotion-free, scientific/data-journalistic voice**:

- **Objective, emotion-free & explicit denominator:** avoid dramatic headings, emotional adjectives, or vague shorthand ("přes polovina", "téměř všichni") without naming the exact cohort, group, and year (e.g., `děti a dospívající 0–19 let léčení pouze inzulinem, n = 5 193 v roce 2025`). Keep paragraphs short (2–4 lines), scannable, and free of unexplained anglicisms (define domain terms in `GLOSSARY.md`).
- **Human-first, respectful & open to collaboration:** keep the GitHub `About` description plain and jargon-free (no format-acronym soup), link every cited Czech statute/decree directly to `e-sbirka.gov.cz` (and GDPR to `eur-lex.europa.eu`), acknowledge primary public institutions (ÚZIS ČR, VZP ČR) neutrally, tuck technical catalogs/CLI commands behind `<details>` where appropriate, and invite readers to contribute via Issues, Discussions, and Pull Requests.
- **Natural Czech terminology (zero Czenglish):** in Czech reader-facing docs (`README.md`, `METHODOLOGY.md`, `SOURCES.md`, `LEGAL.md`, `CONTRIBUTING.md`, `docs/index.html`), avoid lazy English borrowings (`pipeline`, `build`, `kešované`, `pinování`, `zero-PII guard`, `adversarial`); use clear Czech (`automatizované zpracování`, `sestavení`, `mezipaměť`, `zamčení`, `ochrana soukromí`). Keep established standard/tool names (`Parquet`, `CSVW`, `SHA-256`, `GitHub Actions`, `Issue`, `Pull Request`) intact.
- **Minimal README chrome & pure Czech UI:** never add a badge/pill soup; once public, allow at most 2 live functional badges (GitHub Actions CI status + Zenodo DOI). Never use GitHub Alert syntax (`> [!IMPORTANT]`) in Czech Markdown (GitHub hardcodes English titles); use plain Czech blockquotes (`> **Důležité:**`) and keep `.github/ISSUE_TEMPLATE/*` + `.github/PULL_REQUEST_TEMPLATE.md` in pure Czech without duplicating GitHub's built-in `SECURITY.md` row. Refresh `docs/og.png` whenever annual headline NDR figures change.
- **Direct working links:** link the Excel workbook directly via `raw.githubusercontent.com` in READMEs so non-technical users get a 1-click download instead of GitHub's binary viewer (enforced by `tests/quality/links-and-provenance.test.ts`).
- **Zero em-dashes (Unicode `U+2014` or HTML entity):** use colons, commas, parentheses, or two clean sentences; use `-` for empty table cells.
- **Zero AI buzzwords or hype emojis:** avoid promotional filler, empty superlatives, marketing claims, or decorative emojis.
- **Bilingual scientific web observatory (`docs/*.html` & `docs/en/*.html`, 5 pages in 2 languages) paired with GitHub:** keep `index.html` (asymmetric 2-column masthead + National Snapshot Plate with exact 2010–2025 SVG sparkline, 35 charts numbered `Obr. 1–28` / `Fig. 1–28` with `Hlavní příběhy (6)` / `Highlights (6)` as default tab, single-line `.chart-tabs` at 1280px, and per-chart `PNG 2×` + GitHub spec link), `pomucky.html` (`en/devices.html` with `docs/devices-compare.mjs` side-by-side comparison of up to 3 VZP devices and `?kod=`/`?srovnat=` deep-links), `okresy.html` (`en/districts.html` with tablet/desktop Master-Detail, commuting, and `docs/print-profile.mjs` single-page A4 print profiles for districts and regions), `mcp.html` (`en/mcp.html`, guide to connecting an AI assistant to the MCP server, no AI chat on the site), and `metodika.html` (`en/methodology.html` with 1-row 7-tab 48-dataset catalog, Schema.org `DataCatalog` JSON-LD via `src/datacatalog-ld.ts`, FAIR Signposting `<link>` tags, 4-audience Web-to-GitHub Archive directory, `#soukromi-a-pristupnost` / `#privacy-and-accessibility` GDPR Art. 13 + EU Accessibility Statement, and default-collapsed `#opravy`/`#slovnicek-details`/`#puvod` auto-opened on `#hash`) in calm editorial newsprint style (zero card slop, left-anchored `.top-bar` with flush 56px active underline, 4-column scientific colophon `<footer>` with `padding-bottom: 64px` clearing `.back-to-top`, sister dark mode with zero passive `localStorage`, `@media (prefers-contrast: more)` / `forced-colors`, and one-click `docs/cite-modal.mjs` offering APA 7 / Vancouver / native UTF-8 Czech BibTeX / Press hydrated dynamically from `provenance.json` with zero hardcoded dates or versions, `#meta-date` labeled `Data k:` / `Data snapshot:`, and `DATA_VERSION` / `DATA_PORTAL_URL` / `DATA_REPO_URL` centralized in `src/portal-constants.ts`). Standardize all headline findings and `.chart-stats` to `Topic label -> Figure -> Short context`. Write all GitHub PRs and Issues in Czech (`--assignee SheVyY`, `--milestone`, matching `--label`s), and never mention private repositories in public PRs, Issues, or docs.
- **Exact factual parity:** verify every headline number in READMEs, reports, charts, `docs/llms.txt`, and every `docs/` page directly against `data/processed/*.csv` / `*.json`, and keep Czech and English docs synchronized with `sources.json`, `src/schemas-*.ts`, and `t1d-cz-registers/references/uzis-vzp-codebooks.md`.
- **AI-readable discovery (`docs/llms.txt` & MCP resources):** keep `docs/llms.txt` deterministically generated by `src/llms-txt.ts` via `pnpm sync:docs` (published at `https://data.sjednickou.cz/llms.txt` by `.github/workflows/pages.yml`), with zero em-dashes and verified `34,294` / `5,193` figures. Never advertise an undeployed MCP Worker URL in `docs/llms.txt` or public docs until the endpoint is live.

Verify with:

```bash
node --test tests/quality/editorial-quality.test.ts tests/quality/links-and-provenance.test.ts
```

## Related skills

- Register cohort rules and SZV/VZP codebooks: load `t1d-cz-registers`.
- Legal/licensing wording and `< 5` privacy disclosures: load `t1d-cz-legal-privacy`.
