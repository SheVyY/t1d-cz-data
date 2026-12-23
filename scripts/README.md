# CLI skripty (`scripts/`)

Tenké spouštěcí skripty (každý do 400 logických řádků), které propojují moduly ze [`src/`](../src/README.md). Obchodní a agregující logika patří vždy do `src/`, nikoli sem.

## Přehled příkazů

### Stahování a pravidelná kontrola zdrojů

| Skript              | Příkaz `pnpm`         | Co dělá                                                                                           |
| ------------------- | --------------------- | ------------------------------------------------------------------------------------------------- |
| `probe-sources.ts`  | `pnpm probe:sources`  | Lehká `HEAD` kontrola hlaviček proti `provenance.json` + hlídač nových souborů na ÚZIS (~10 KB)   |
| `fetch-sources.ts`  | `pnpm fetch:sources`  | Stažení změněných/chybějících registrů do `.local/raw/` přes doménové fronty a `SHA-256` manifest |
| `verify-sources.ts` | `pnpm verify:sources` | Živé ověření zákonů na `e-sbirka.gov.cz`, externích odkazů, sítí ČDS a stránek fondů prevence     |
| `check-links.ts`    | `pnpm check:links`    | Kontrola dostupnosti odkazů citovaných v dokumentaci                                              |

### Zpracování dat, exporty a dokumentace

| Skript                | Příkaz `pnpm`           | Co dělá                                                                                                    |
| --------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------- |
| `build-dataset.ts`    | `pnpm build:data`       | Jednoprůchodová agregace všech surových souborů z `.local/raw/` do `data/processed/` a lokální SQLite      |
| `generate-report.ts`  | `pnpm report`           | Vygenerování souhrnného analytického reportu [`reports/cz-t1d-overview.md`](../reports/cz-t1d-overview.md) |
| `diff-vzp.ts`         | `pnpm diff:vzp`         | Měsíční porovnání číselníku VZP sk. 05, aktualizace changelogu a RSS feedu `docs/vzp-feed.xml`             |
| `export-standards.ts` | `pnpm export:standards` | Export Parquet, CSVW, Frictionless v2, DCAT-AP-CZ, HealthDCAT-AP, obou Excel sešitů a `SHA256SUMS`         |
| `render-charts.ts`    | `pnpm render:charts`    | Vykreslí CZ/EN SVG grafy a CSV „Data k tomuto grafu“; skončí chybou, když číslo z popisku v CSV chybí      |
| `render-og.ts`        | `pnpm render:og`        | Vygenerování náhledových OpenGraph karet `docs/og.png` a `docs/en/og.png`                                  |
| `sync-docs.ts`        | `pnpm sync:docs`        | Synchronizace inventárních počtů napříč dokumentací, `DATA_CHANGELOG.md` a `docs/llms.txt`                 |
| `refresh-summary.ts`  | _(volá CI)_             | Sestaví popis automatického refresh PR a vyhodnotí varování pro koncept (Draft)                            |
| `check-reuse.ts`      | _(volá CI)_             | Při výpadku serveru ověří bez sítě, jestli jeho poslední soubory sedí s `main`; jinak obnova počká         |

### Audity, GitHub Pages a lokální MCP

| Skript                 | Příkaz `pnpm`                      | Co dělá                                                                                                                                                                                   |
| ---------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `audit-cells/`         | `pnpm audit:cells`                 | Přepočet každého publikovaného čísla v Pythonu a DuckDB ze surových souborů v `.local/raw/`; `--self-test` pokazí hodnotu v každém sloupci a ověří, že to kontrola pozná (potřebuje `uv`) |
| `audit-raw.ts`         | `pnpm audit:raw`                   | Nezávislá kontrola publikovaných čísel přímo proti surovým souborům v `.local/raw/` (čtení CSV v `raw-audit/`, bez kódu ze `src/`)                                                        |
| `audit-raw-strict.ts`  | `pnpm audit:raw`                   | Nezávislý přepočet přísné kohorty `NR-18-01`, podílů neznámých kategorií a podélné konzistence osob                                                                                       |
| `audit-web.ts`         | `pnpm audit:web`                   | Playwright (Chromium + WebKit) a `axe-core` audit všech stránek v `docs/` (pomocné moduly v `web-audit/`)                                                                                 |
| `fingerprint-pages.ts` | _(volá `pages.yml`)_               | Obsahové hashování CSS/JS aktiv v `_site/` pro GitHub Pages bez cache-skew                                                                                                                |
| `mcp-server.ts`        | `pnpm mcp:stdio` / `pnpm mcp:http` | Spuštění lokálního read-only MCP serveru nad `data/processed/`                                                                                                                            |

Plnou sekvenci obnovy spojuje `pnpm refresh` v [`package.json`](../package.json).
