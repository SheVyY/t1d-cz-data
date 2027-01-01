# Webový průzkumník (`docs/`)

Statický česko-anglický web publikovaný na GitHub Pages (`https://data.sjednickou.cz/`), bez build kroku pro frontend, bez sledování a bez inline spustitelného JavaScriptu.

## Struktura stránek

| Česká stránka     | Anglická verze          | Obsah                                                                           |
| ----------------- | ----------------------- | ------------------------------------------------------------------------------- |
| `index.html`      | `en/index.html`         | Hlavní přehled, interaktivní Vega-Lite v6 grafy, klíčová čísla a katalog sad    |
| `pomucky.html`    | `en/devices.html`       | Průzkumník katalogu VZP sk. 05, doplatky a kalkulačka ročního limitu ÚHS        |
| `okresy.html`     | `en/districts.html`     | Mapa a přehled všech 77 okresů ČR s 95% Wilsonovými CI a předepsáním mimo okres |
| `mcp.html`        | `en/mcp.html`           | Postup připojení AI asistenta, příklady otázek a přehled nástrojů MCP serveru   |
| `metodika.html`   | `en/methodology.html`   | Metodika registrů, `< 5` SDC, právní rámec a citace                             |
| `pro-lekare.md`   | `en/for-clinicians.md`  | Jednostránkový tahák pro diabetology a pediatry                                 |
| `pro-novinare.md` | `en/for-journalists.md` | Jednostránkový tahák a metodická varování pro novináře                          |

## Skripty, styly a strojové výstupy

- **Styly a skripty:** `styles.css`, `app.js` a modulární ES moduly `*.mjs` (`explorer-logic.mjs`, `region-explorer*.mjs`, `districts-detail*.mjs`, `catalog-*.mjs`, `chart-*.mjs`, `mobile-*.mjs`, `cite-modal.mjs`, `picker-sheet.mjs`, `sheet-close-icon.mjs`, `district-*.mjs`, `vzp-*.mjs`, `cgm-*.mjs`, `print-*.mjs`). `app.js` jen spouští části stránky; co platí pro celou stránku (jazyk, cesty, hlášení pro čtečku), je v `page-env.mjs`.
- **Knihovny grafů (`vendor/`):** vlastní kopie Vega, Vega-Lite a Vega-Embed (nese v sobě i interpret výrazů) z `node_modules` s licencemi v `vendor/LICENSES.txt`. Po změně verze v `package.json` spusťte `pnpm vendor:charts` (přepíše i SRI ve stránkách); shodu hlídá `tests/web/vendor-charts.test.ts`.
- **Strojové soubory:** `llms.txt` (generuje `pnpm sync:docs`), `vzp-feed.xml` (generuje `pnpm diff:vzp`), `robots.txt`, `sitemap.xml`, `og.png` / `en/og.png`.
- **Nasazení (`.github/workflows/pages.yml`):** při nasazení na GitHub Pages přejmenuje `scripts/fingerprint-pages.ts` soubory `styles.css`, `theme-init.js`, `app.js` a `*.mjs` na obsahové hashe a zkopíruje datové výstupy i dokumentaci do `_site/`.

## Ověření změn v `docs/`

- Unit a paritní testy: `node --test tests/web/*.test.ts`
- Plný vizuální a přístupnostní audit (Chromium + WebKit + `axe-core` WCAG 2.2 AA): `REQUIRE_AXE=1 pnpm audit:web` (zdroj v [`scripts/audit-web.ts`](../scripts/audit-web.ts) a `scripts/web-audit/`).
  - Jen část: `pnpm audit:web --pages cs/okresy --browsers chromium --widths 375` (přepínače `--pages`, `--browsers`, `--widths`, `--schemes`, hodnoty oddělené čárkou; chybná hodnota skončí chybou).
  - Rychlá sada z pull requestů: `pnpm audit:web --preset pr` (Chromium všechny šířky, WebKit 375 a 820, tmavý režim jen 375). Plná matice běží ručně (Actions, Web QA, `suite: full`) a před každým vydáním z `release.yml`.
