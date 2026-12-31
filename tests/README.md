# Testy (`tests/`)

Sada automatických testů v nativním `node:test` (Node 26, bez externího testovacího frameworku). Testy běží čistě offline nad publikovanými daty v `data/` a syntetickými vstupy; nevyžadují `.local/`.

## Rozdělení do doménových složek

| Složka       | Co hlídá                                                                                                                                                                    | Rychlé spuštění                         |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `registers/` | Agregátory ÚZIS (NDR, NRHZS, NRHOSP, NRPZS), ČSÚ `OBY02D`, VZP `PZT`, SÚKL eRecept/DLP, statistiky CI a klasifikace                                                         | `node --test tests/registers/*.test.ts` |
| `sdc/`       | Ochrana soukromí `< 5` SDC, lineární/horní-dolní meze a plná celotabulková síť (`sdc-all-tables.test.ts` + pravidla) a přesný přepočet mezí řešičem HiGHS (`sdc-lp-net.ts`) | `node --test tests/sdc/*.test.ts`       |
| `contracts/` | Zod schémata a stabilní kontrakt `v1.x` pro externí odběratele (`contract-spec*.ts`, `contracts-website.test.ts`)                                                           | `node --test tests/contracts/*.test.ts` |
| `standards/` | Exporty DCAT-AP-CZ, HealthDCAT-AP, Frictionless v2, CSVW, Apache Parquet, Excel, reporty, formátování a skripty v `examples/`                                               | `node --test tests/standards/*.test.ts` |
| `mcp/`       | Lokální i Cloudflare Edge MCP server, JSON-RPC / Streamable HTTP protokol, bezpečnost, klinická upozornění a regrese                                                        | `node --test tests/mcp/*.test.ts`       |
| `pipeline/`  | E2E deterministický build, čistý klon bez `.local/`, HTTPS fetcher, navazování stažení (`Range`), `probe` a CI cron                                                         | `node --test tests/pipeline/*.test.ts`  |
| `quality/`   | Křížové součty, kontroly auditu, kvalita a čistota dat, odkazy, SLOC limity, acykličnost `src/`, právní a redakční pravidla                                                 | `node --test tests/quality/*.test.ts`   |
| `web/`       | Statický portál v `docs/`, Vega-Lite v6 specifikace a SVG grafy, logika kalkulačky, krajského průzkumníka a hashování aktiv                                                 | `node --test tests/web/*.test.ts`       |

## Spuštění celé sady a pravidla

- **Plná kontrola před commitem / PR:** `pnpm validate` (nebo tišší `pnpm validate:quiet`) spustí všechny testy s limity pokrytí (`>= 97 %` řádky, `>= 85 %` větve, `>= 93 %` funkce), typovou kontrolu včetně Edge workeru (`tsc`), `prettier --check .` a `knip` (nepoužité soubory, exporty a závislosti, nastavení v `knip.json`).
- **Kontroly mimo testy:** povinná CI kontrola navíc spouští `actionlint` se `shellcheck` a `zizmor` nad workflow (`pnpm lint:actions`) a `frictionless validate` nad `data/datapackage.json` (`pnpm check:datapackage`).
- **Plánované obnovy dat (`.github/workflows/refresh-data.yml`):** tvrdá brána spouští všechny testy kromě seznamu `PARITY_TESTS` v `src/ops-cz.ts` (testy čísel psaných ručně v textech); ty běží zvlášť, aby změna ručně psaných čísel v textech otevřela koncept PR místo pádu celého běhu.
- **Hygiena sady:** každý soubor v `tests/` musí zůstat do 550 logických řádků (SLOC) a nesmí obsahovat `test.skip()` ani `test.only()` (hlídá `tests/quality/links-and-provenance.test.ts`).

Viz také [`src/README.md`](../src/README.md), [`scripts/README.md`](../scripts/README.md) a [`CONTRIBUTING.md`](../CONTRIBUTING.md).
