# Složka `data/`: jaký formát si stáhnout

Všechny tabulky v této složce jsou předpočítané z veřejných registrů ÚZIS ČR, ČSÚ, VZP ČR a SÚKL bez osobních údajů pacientů. Vyberte si formát podle toho, v čem pracujete:

| Co chcete dělat                            | Kde to najdete                                                                                                                                                               | Pro koho                           |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| **Otevřít v Excelu (rychlý přehled)**      | [`excel/t1d-cz-prehled.xlsx`](./excel/t1d-cz-prehled.xlsx) (20 listů, ~284 KB, klikací obsah + slovníček sloupců)                                                            | Lékaři, novináři, pacienti, rodiče |
| **Otevřít v Excelu (všech 52 tabulek)**    | [`excel/t1d-cz-data.xlsx`](./excel/t1d-cz-data.xlsx) (55 listů v 6 sekcích `1.1–6.2` + slovníček sloupců)                                                                    | Analytici v Excelu / Power BI      |
| **Analyzovat v DuckDB, Pythonu nebo R**    | [`parquet/`](./parquet/) (52 souborů `.parquet`, zachovává typy a úvodní nuly)                                                                                               | Datoví analytici a výzkumníci      |
| **Otevřít jako prostý text / CSV / JSON**  | [`CATALOG.md`](./CATALOG.md) (tematický rozcestník) · [`processed/`](./processed/) (52 tabulek + `codebook.csv`, `codelists.csv`, `summary-metrics.json`, `provenance.json`) | Skripty, prohlížeče, importy       |
| **Napojit na datový katalog (NKOD / DIA)** | [`datapackage.json`](./datapackage.json), [`catalog.dcat.jsonld`](./catalog.dcat.jsonld) a [`dcat/`](./dcat/)                                                                | Portály otevřených dat             |

## Důležité před prvním použitím

- **Prázdná buňka (`null`) není nula:** v tabulkách NDR (`t1d-ndr-*`) a hospitalizací (`t1d-hospitalizations-*`) znamená ochranu malých skupin (`< 5` osob) nebo ještě neuzavřený rok (`2025 Y+1`).
- **Unikátní pacienty nikdy nesčítejte přes řádky** v tabulkách `t1d-devices-e10`, `t1d-devices-by-age`, `t1d-devices-quarterly`, `t1d-insulins-e10`, `t1d-insulins-by-age`, `t1d-insulins-products-by-age`, `t1d-procedures-e10`, `t1d-procedures-by-specialty` ani `t1d-patients-by-specialty`. Naopak korunové úhrady a balení v `t1d-devices-by-insurer` (`NR-04-30`) a `t1d-insulins-by-insurer` (`NR-04-28`) lze sčítat.
- **Popisy všech sloupců a číselníků:** [`processed/codebook.csv`](./processed/codebook.csv) a [`processed/codelists.csv`](./processed/codelists.csv).
- **Licence a citace primárních dat:** [`LICENSE.md`](./LICENSE.md) (CC BY 4.0 pro odvozenou kompilaci a CC BY sady ÚZIS `NR-18-01`, `NR-05-01`, `NR-04-40`, `NR-04-30`, `NR-23-01`, `NR-04-09`).
- **Ověření neporušenosti všech 275 souborů:** spustit v této složce `shasum -a 256 -c SHA256SUMS`.

## Přehled fondů prevence (ručně ověřovaný)

[`prevention-funds/2026.json`](./prevention-funds/2026.json) shrnuje příspěvky všech 7 pojišťoven pro lidi s diabetem v roce 2026: na co jsou, do jaké částky, pro jaký věk a do kdy o ně požádat. Každý řádek odkazuje na stránku pojišťovny.

**Jde o podmínky pro rok 2026. Podmínky pro rok 2027 si ověřte přímo u své pojišťovny.** Přehled pro rok 2027 vznikne, až je zveřejní všech 7 pojišťoven.

- **Co v něm je:** jen příspěvky, které pojišťovna výslovně váže na diabetes nebo ho jmenuje v seznamu toho, na co příspěvek jde. Obecné příspěvky pro všechny pojištěnce v něm nejsou.
- **Nárok není jistý:** pojišťovna platí z fondu prevence, dokud má na daný rok peníze, a nabídku může změnit i během roku. Rozhoduje vždy její stránka.
- **Není tabulka:** proto ho nepopisuje `datapackage.json`. Kontrolní součet má v `SHA256SUMS` jako ostatní soubory, tvar hlídá schéma v [`src/prevention-funds.ts`](../src/prevention-funds.ts) a test `tests/registers/prevention-funds.test.ts`.

### Lednová revize

1. Projít stránky všech 7 pojišťoven (`overview_url`) a založit `prevention-funds/<rok>.json`.
2. Přepsat částky, věk, podmínky a termíny. Nastavit `verified_at` a v `src/prevention-funds.ts` konstanty `PREVENTION_FUNDS_YEAR` a `PREVENTION_FUNDS_VERIFIED_AT`.
3. Převést vzory stránek v `legal-and-facts.json` na nový rok a spustit `pnpm verify:sources`.
4. Spustit `node --test tests/prevention-funds.test.ts` a zapsat změnu do `CHANGELOG.md`.
