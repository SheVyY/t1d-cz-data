**Čeština** · [English](./CONTRIBUTING.en.md)

# Jak se zapojit

Tento projekt nevznikl jako sólo aktivita. Pomůže každá věcná připomínka, oprava dat, zpřesnění metodiky, nová vizualizace nebo návrh dalšího oficiálního českého zdroje, ať už jste lékař, sestra, datový analytik, novinář, vývojář, pacient nebo rodič.

## 1. Jak začít podle toho, co chcete změnit

### Cesta A: Bez instalace čehokoliv (1 minuta, pro lékaře, novináře, rodiče i čtenáře)

- **Dotaz, nápad nebo diskuse k interpretaci:** napište do [GitHub Discussions](https://github.com/SheVyY/t1d-cz-data/discussions).
- **Chyba v čísle, kódu VZP/ÚZIS nebo návrh nového zdroje:** otevřete [GitHub Issue](https://github.com/SheVyY/t1d-cz-data/issues/new/choose) přes připravenou šablonu.
- **Oprava překlepu nebo formulace v textu:** klikněte přímo na GitHubu na ikonu tužky (_Edit this file_) u jakéhokoliv `.md` souboru (`README.md`, `METHODOLOGY.md`, `GAPS.md` aj.). GitHub za vás automaticky vytvoří fork, větev i Pull Request.
- **Jazyk příspěvků:** Issues a Pull Requesty jsou vítány v češtině i angličtině. Výchozí šablony, poznámky k vydáním a správcovské commity/PR vedeme v češtině (s anglickým prefixem Conventional Commits), zatímco kód, testy, datové sloupce a `AGENTS.md` jsou v angličtině.

### Cesta B: Analýza dat bez Node.js (datoví analytici a novináři)

Všech 53 tabulek je už předpočítaných v `data/parquet/`, `data/processed/` (UTF-8 CSV) a v Excelu (`data/excel/t1d-cz-prehled.xlsx` 20 listů + `data/excel/t1d-cz-data.xlsx` 56 listů, oba s listem `Slovníček sloupců`). Pro rychlý start stačí zkopírovat dotazy z [`examples/duckdb_queries.sql`](./examples/duckdb_queries.sql), [`examples/analyze_python.py`](./examples/analyze_python.py) nebo [`examples/analyze_r.R`](./examples/analyze_r.R).

### Cesta C: Lokální vývoj za 2 minuty (vývojáři)

Potřebujete jen **Node `26.x`** (verze je uložená v `.nvmrc` i `.node-version`, takže stačí `nvm use` nebo `fnm use`) a `pnpm`. Node 26 LTS spouští TypeScript nativně a má vestavěný `node:sqlite` i `node:test`, takže repozitář nepotřebuje žádný transpiler, bundler ani C++ kompilaci SQLite. Pokud máte lokálně starší Node, můžete repozitář na jedno kliknutí otevřít v připraveném [`.devcontainer/`](./.devcontainer/devcontainer.json) (VS Code Dev Containers nebo GitHub Codespaces s předinstalovaným Node 26 a Pythonem 3.12).

```bash
git clone https://github.com/SheVyY/t1d-cz-data.git
cd t1d-cz-data
npm install -g pnpm@12.18.0
pnpm install        # nainstaluje závislosti a automaticky zapne lokální .githooks
pnpm validate       # testy + spodní hranice pokrytí + TypeScript + Prettier + knip (~15 s bez stahování surových dat)
```

- **K úpravě kódu, testů, dokumentace, webu (`docs/`) nebo grafů nepotřebujete stahovat surová data ÚZIS.** Zpracované tabulky jsou v repozitáři, takže `pnpm validate` i `pnpm render:charts` běží okamžitě offline.
- **Jen když měníte parsování surových registrů ÚZIS/VZP/SÚKL:** spusťte `pnpm refresh` (šetrně stáhne asi 1,5 GB oficiálních souborů do `.local/raw/`, z toho asi 750 MB jen pro ÚZIS a VZP, a přepočítá všech 53 tabulek, standardy, reporty i SVG grafy). Pro rychlou kontrolu změn zdrojů bez stahování použijte `pnpm probe:sources`.
- **Když upravíte schéma v `src/schemas-*.ts`:** spusťte `pnpm export:standards` (přegeneruje CSVW, `datapackage.json`, `catalog.dcat.jsonld`, Parquet, Excel a `data/SHA256SUMS`).
- **Když upravíte graf v `visualizations/*.vl.json`:** spusťte `pnpm render:charts`.
- **Když graf přidáváte nebo přesouváte:** zapište ho do `visualizations/charts.json` (téma, forma grafu a proč) a spusťte `pnpm sync:docs`. Tabulka v `visualizations/README.md` a počty v záložkách webu se vygenerují samy. Nový graf dostane další volné číslo.
- **Živá kontrola zákonů a externích faktů:** spusťte `pnpm verify:sources` (ověřuje platné znění a citované paragrafy na `e-sbirka.gov.cz` a EUR-Lex i obsah klíčových externích stránek).
- **Kontrola tajemství:** pokud máte lokálně `gitleaks`, můžete spustit `pnpm scan:secrets` (volitelné; v CI běží vždy automaticky).
- **Kontrola workflow, datového balíčku a citace:** pokud máte lokálně `actionlint`, `shellcheck`, `zizmor`, `frictionless` a `cffconvert`, spusťte `pnpm lint:actions`, `pnpm check:datapackage` a `pnpm check:citation` (volitelné; hook před pushem je spustí sám, v CI běží vždy). Nainstalujete je třeba přes `brew install actionlint shellcheck`, `uv tool install zizmor`, `uv tool install frictionless` a `uv tool install cffconvert`.

> **Poznámka k historii odkazů:** čísla Issue a Pull Requestů do `#29` uváděná ve starších záznamech `CHANGELOG.md`, `DATA_CHANGELOG.md` a dokumentaci patří do soukromé vývojové historie před veřejným vydáním `v1.0.0`.

## Stabilní kontrakt pro externí odběratele dat

Externí weby, datové analýzy a aplikace mohou číst vybrané soubory přímo s ověřením kontrolního součtu proti `data/SHA256SUMS`. Soubory, pole, kohorty a konstanty v seznamu níže jsou v rámci verze `v1.x` stabilní (Issue #218). Přejmenování vyžaduje novou hlavní verzi `v2.0`. Změna typu nebo nově povolená hodnota `null` je zlomová změna: uvádí se v `CHANGELOG.md` v části Změněno (zlomové / schéma) a mění se s ní i specifikace `tests/contracts/contract-spec.ts`. Odebraný sloupec dostává před odstraněním alespoň jedno minor vydání označené jako zastaralé a každá věcná oprava publikovaného čísla se oznamuje samostatnou položkou v `DATA_CHANGELOG.md` i v poznámkách k vydání. Seznam odpovídá tomu, co čte web Život s jedničkou, a hlídají ho testy `tests/contracts/contracts-website.test.ts` a `tests/contracts/contracts.test.ts`.

U každého pole je datový typ. Otazník za typem znamená, že hodnota může být `null` (skrytá buňka menší než 5 nebo údaj, který ve zdroji chybí). Typy a `null` se ověřují na každém řádku. Seznam mezi značkami se generuje ze specifikace `tests/contracts/contract-spec.ts`; když se od ní liší, test selže a vypíše správné znění.

<details>
<summary><strong>Zobrazit kompletní technický kontrakt (28 smluvních položek a polí)</strong></summary>

<!-- CONTRACT:START -->

- `data/processed/t1d-ndr-trends.json`: záhlaví `generatedAt`, `source`, `years`; pole `year: integer`, `cohort: string`, `patients: integer`, `with_pump: integer?`, `with_any_sensor: integer?`, `pct_pump: number?`, `pct_any_sensor: number?`; kohorta `youth_0_19_insulin_only` má aspoň 10 let včetně roku o deset let staršího než nejnovější a oba její podíly (`pct_pump`, `pct_any_sensor`) jsou vždy vyplněné.
- `data/processed/t1d-ndr-strict-insulin-only.json`: pole `year: integer`, `age_band: string`, `sex: string`, `suppression_flag: string`, `patients: integer?`, `all_dm_patients: integer?`, `share_of_all_dm_pct: number?`, `insulin_only_patients: integer?`, `prior_history_years: integer`; aspoň 10 let a nejnovější rok má pro `age_band = "all"`, `sex = "all"` vyplněné `patients`, `all_dm_patients` i `prior_history_years >= 10` a řádky `female`/`male` pro `all`, `0-19`, `20-39`, `40-59` a `60+`.
- `data/processed/t1d-ndr-onset-adoption.json`: pole `year: integer`, `suppression_flag: string`, `new_patients: integer`, `with_sensor_y0: integer?`, `with_pump_y0: integer?`, `with_pump_and_cgm_y0: integer?`; aspoň 10 let.
- `data/processed/t1d-ndr-age-sex-tech.json`: pole `year: integer`, `age_band: string`, `sex: string`, `suppression_flag: string`, `patients: integer`, `with_any_sensor: integer?`, `with_pump: integer?`, `with_pump_and_cgm: integer?`; řada začíná nejpozději rokem 2018 a každý rok má řádek `sex = "all"` pro pásma `0-19`, `20-29` a `30-39`; řádky `female` a `male` jsou pro pásmo `0-19` v každém roce a pro pásma `20-29` a `30-39` v nejnovějším roce; v nejnovějším roce má `sex = "all"` aspoň 5 pásem a v pásmech do 39 let vyplněné `with_any_sensor`, `with_pump` i `with_pump_and_cgm`.
- `data/processed/t1d-ndr-pediatric-age-bands.json`: pole `year: integer`, `age_band: string`, `sex: string`, `suppression_flag: string`, `patients: integer?`, `with_pump: integer?`, `with_any_sensor: integer?`; nejnovější rok i rok o deset let starší mají pro `sex = "all"` pásma `0-4`, `5-9`, `10-14` a `15-19`.
- `data/processed/t1d-ndr-onset-by-age.json`: pole `window: string`, `age_band: string`, `sex: string`, `suppression_flag: string`, `new_patients_y0: integer?`, `persistent_y0_y1: integer?`; `window` má tvar `RRRR-RRRR` a nejnovější okno má pro `sex` `"all"`, `"female"` i `"male"` pásma `0-4`, `5-9`, `10-14` a `15-19` a pro `"all"` i pásma `20-24` až `35-39`.
- `data/processed/t1d-ndr-by-district.json`: pole `year: integer`, `district_code: string`, `cohort: string`, `suppression_flag: string`, `patients: integer?`, `pct_any_sensor: number?`, `pct_pump: number?`, `cgm_share_ci_low: number?`, `cgm_share_ci_high: number?`; 77 okresů (LAU-1) na každou kohortu a rok.
- `data/processed/t1d-ndr-transition-cohort.json`: pole `cohort_id: string`, `entry_year: integer`, `entry_age: integer`, `year: integer`, `age: integer`, `sex: string`, `suppression_flag: string`, `baseline_patients: integer`, `observed_in_ndr: integer?`, `with_any_sensor: integer?`, `with_pump: integer?`, `pct_any_sensor: number?`, `pct_pump: number?`; uzavřené kohorty `cohort_2018_age14` a `cohort_2018_age16`; `cohort_2018_age16` má pro `sex = "all"` aspoň 5 let a ve všech stejné `baseline_patients`.
- `data/processed/t1d-ndr-trends-by-sex.json`: pole `year: integer`, `cohort: string`, `sex: string`, `suppression_flag: string`, `patients: integer?`, `with_pump: integer?`, `with_any_sensor: integer?`, `deaths_in_year: integer?`, `pct_pump: number?`, `pct_any_sensor: number?`; ženy, muži i celkem v každé kohortě a roce.
- `data/processed/t1d-ndr-by-region-sex.json`: pole `year: integer`, `region_code: string`, `region_name: string`, `cohort: string`, `sex: string`, `suppression_flag: string`, `patients: integer?`, `with_pump: integer?`, `with_any_sensor: integer?`, `pct_pump: number?`, `pct_any_sensor: number?`; ženy, muži i celkem v každém kraji; 14 krajů a neuvedený kraj na každou kohortu, rok a pohlaví.
- `data/processed/t1d-ndr-onset-adoption-by-sex.json`: pole `year: integer`, `sex: string`, `suppression_flag: string`, `new_patients: integer?`, `with_sensor_y0: integer?`, `with_pump_y0: integer?`, `with_pump_and_cgm_y0: integer?`; aspoň 10 let po třech řádcích; dívky, chlapci i celkem v každém roce.
- `data/processed/t1d-procedures-e10.json`: pole `year: integer`, `procedure_code: string`, `suppression_flag: string`, `unique_patients: integer?`; v nejnovějším roce mají kódy `13022` a `09543` vyplněný `unique_patients` (aspoň 20 000 lidí).
- `data/processed/t1d-patients-by-specialty.json`: záhlaví `years`; pole `year: integer`, `specialty_code: string`, `specialty_name_cs: string`, `specialty_name_en: string`, `specialty_group: string`, `suppression_flag: string`, `unique_patients: integer?`; aspoň 16 let od roku 2010 a v nejnovějším roce má odbornosti `103`, `705`, `001`, `301`, `108`, `209`, `006`, `916` a `901`.
- `data/processed/t1d-hospitalizations-e10.json`: pole `year: integer`, `total_cases: integer`, `urgent_cases: integer`, `planned_cases: integer`, `youth_0_19_cases: integer`, `youth_0_19_urgent_cases: integer`; aspoň 30 let.
- `data/processed/t1d-hospitalizations-by-age.json`: pole `year: integer`, `age_band: string`, `total_cases: integer?`, `urgent_cases: integer?`; aspoň 5 let; každý rok má osm pětiletých pásem od `0-4` po `35-39` a je i v `t1d-hospitalizations-e10`.
- `data/processed/t1d-hospitalizations-e10-subcodes.json`: záhlaví `years`; pole `year: integer`, `icd10_code: string`, `suppression_flag: string`, `total_cases: integer?`, `youth_0_19_cases: integer?`, `young_adult_20_39_cases: integer?`; aspoň 10 let a každý rok má kódy `E10.0` (kóma) i `E10.1` (ketoacidóza DKA).
- `data/processed/t1d-devices-quarterly.json`: záhlaví `maxQuarterByYear`; pole `year: integer`, `quarter: integer`, `vzp_code: string`; `maxQuarterByYear` zná nejnovější rok a ten má aspoň 20 různých kódů.
- `data/processed/t1d-device-commuting-by-district.json`: pole `year: integer`, `district_code: string`, `category: string`, `total_packages: integer?`, `same_district_prescribed_packages: integer?`, `out_of_district_prescribed_packages: integer?`, `national_out_of_district_prescribing_pct: number`; přesně 77 okresů na každou kategorii a rok; nejnovější rok má kategorie `cgm_sensor` a `insulin_pump` a na každém řádku bez skrytých počtů platí `same_district_prescribed_packages + out_of_district_prescribed_packages = total_packages`.
- `data/processed/t1d-clinics-by-region.json`: záhlaví `generatedAt`, `source`, `totalSites`, `paediatricSites`; pole `region_code: string`, `region_name: string`, `total_sites: integer`, `adult_diabetology_sites: integer`, `paediatric_diabetology_sites: integer`, `both_diabetology_sites: integer`; 14 krajů; `totalSites` je větší než 300.
- `data/processed/t1d-clinics-by-district.json`: pole `district_code: string`, `district_name: string`, `region_code: string`, `total_sites: integer`, `paediatric_diabetology_sites: integer`; 77 okresů (LAU-1).
- `data/processed/t1d-clinics-by-municipality.json`: záhlaví `totalSites`, `unlistedSites`; pole `region_code: string`, `district_code: string`, `municipality: string`, `total_sites: integer`, `adult_diabetology_sites: integer`, `paediatric_diabetology_sites: integer`, `listed_sites: integer`, `unlisted_sites: integer`; `listed_sites + unlisted_sites = total_sites` a součty odpovídají `t1d-clinics-sites`.
- `data/processed/t1d-cds-networks-by-region.json`: záhlaví `generatedAt`, `source`, `verifiedAt`, `cdsUrls`, `institutionalSiteNetworks`; pole `region_code: string`, `region_name: string`, `adult_centres: integer`, `paediatric_centres: integer`, `total_centres: integer`, `podiatry_sites: integer`, `education_sites: integer`, `psychology_sites: integer`, `psychology_paediatric_sites: integer`, `nutrition_sites: integer`; 14 krajů.
- `data/processed/t1d-clinics-sites.json`: záhlaví `totalSitesAll`, `publishedLegalEntitySites`, `excludedNaturalPersonSites`; pole `site_id: string`, `name: string`, `facility_type: string`, `facility_kind: string`, `adult: boolean`, `paediatric: boolean`, `region_code: string`, `district_code: string`, `municipality: string`, `street: string?`, `postcode: string?`, `lat: number?`, `lon: number?`, `phone: string?`, `web: string?`; aspoň 300 řádků; počet řádků je `publishedLegalEntitySites` a `publishedLegalEntitySites + excludedNaturalPersonSites = totalSitesAll`, což je `totalSites` v `t1d-clinics-by-region` (jen právnické osoby a nemocnice; soukromé ordinace fyzických osob zůstávají v součtech).
- `data/processed/vzp-diabetes-devices.json`: záhlaví `source`; pole `vzp_code: string`, `group_code: string`, `category: string`, `reimbursement_group: string?`, `name: string`, `supplement: string?`, `manufacturer: string?`, `distributor: string?`, `prescription_limit: string?`, `approval_flag: string?`, `reimbursement_czk: number?`, `quantity_limit: integer?`, `period_months: integer?`, `effective_date: date?`, `annual_uhs_limit_czk: number?`; aspoň 400 kódů; `source` končí názvem souboru vydání číselníku (`pzt<číslo>p.xlsx`); aspoň 200 kódů má `group_code = "05"` a `DIA` v `prescription_limit`; hrazený kód (`reimbursement_czk > 0`) existuje pro kategorie `insulin_pump`, `glucometer` a `cgm_sensor` i pro skupiny `05.03.01.01` (pera) a `05.01.01.01` (odběrová pera).
- `data/processed/vzp-reimbursement-changelog.json`: záhlaví `generatedAt`, `source`, `sources`, `editions`, `watchedCategories`; pole `previous_version: integer`, `current_version: integer`, `effective_date: date`, `change_type: string`, `vzp_code: string`, `category: string`, `reimbursement_group: string?`, `name: string`, `manufacturer_name: string?`, `changed_field: string`, `before_value: string?`, `after_value: string?`, `reimbursement_czk: number?`, `max_copay_czk: number?`, `supplement: string?`, `prescription_limit: string?`, `approval_flag: string?`, `pack_size: number?`, `unit: string?`, `quantity_limit: integer?`, `period_months: integer?`, `annual_uhs_limit_czk: number?`; aspoň 1 řádek; `change_type` je `added`, `removed` nebo `changed` a `previous_version` je menší než `current_version`; `source` a obě položky `sources` (starší vydání první) končí názvem souboru vydání (`pzt<číslo>p.xlsx`); `editions` uvádí každé vydání jednou, nejnovější první, s poli `version: integer`, `effective_date: date` (první den platnosti), `compared: boolean` a `url` s názvem souboru téhož vydání; `current_version` každého řádku je vydání s `compared: true`.
- `data/processed/vzp-monthly-diff.json`: záhlaví `previous.version`, `current.version`, `counts`, `added`, `removed`, `changed`.
- `data/processed/sukl-insulin-dispensing-by-region.json`: záhlaví `source`; pole `year: integer`, `month: integer`, `region_code: string`, `packages: integer?`, `pop_total: integer?`, `suppression_flag: string`; `suppression_flag` je neprůhledně `none` nebo `primary` (nikdy `secondary`) a `packages` je `null` právě u skrytých buněk; `region_code` je `CZ` a 14 krajů (NUTS 3); aspoň 24 měsíců a každý kód má v každém z 24 nejnovějších měsíců zveřejněná balení (součet buněk bez `null` je větší než 0).
- `data/processed/sukl-glucagon-dispensing-by-region.json`: pole `year: integer`, `form: string`, `months_covered: integer`, `region_code: string`, `packages: integer?`, `pop_total: integer?`, `suppression_flag: string`; `suppression_flag` je neprůhledně `none` nebo `primary` (nikdy `secondary`) a `packages` je `null` právě u skrytých buněk; `region_code` je `CZ` a 14 krajů (NUTS 3) a `form` je `injection` nebo `nasal`; v každém ze dvou nejnovějších let má každý kód řádek pro obě formy a všechny řádky roku mají stejné `months_covered` (1 až 12).
- `src/clinics.ts`: exportované konstanty `ALLOWED_FACILITY_TYPES` (zápis `new Set([...])` s řetězci v uvozovkách) a `NOT_A_CLINIC_HARD` (regulární výraz na jednom řádku, bez příznaků a bez `|` uvnitř závorek, protože web pravidlo čte ze zdrojového kódu a dělí je podle `|`). Změnu filtru vždy provádějte nejdřív zde a poznamenejte ji v changelogu.

<!-- CONTRACT:END -->

</details>

**Doporučená krátká citace pro weby a články (CC BY 4.0):**

- **Česky:** `Zdroj: t1d-cz-data (zpracováno z otevřených dat ÚZIS ČR, ČSÚ, VZP ČR a SÚKL), licence CC BY 4.0, https://github.com/SheVyY/t1d-cz-data`
- **English:** `Source: t1d-cz-data (processed from official Czech ÚZIS ČR, CZSO, VZP ČR, and SÚKL open registers), CC BY 4.0, https://github.com/SheVyY/t1d-cz-data`

## 2. Kde najít první úkol

Podívejte se na [otevřené Issues](https://github.com/SheVyY/t1d-cz-data/issues) (včetně plánu pro `v1.2`: hlídač výpadků SÚKL `#1` nebo 4znaková úmrtnost `NR-06-34` `#5`). Pomůže ale i jakákoli drobná oprava nejasné věty, doplnění anglického překladu nebo praktický příklad analýzy do `examples/`.

## 3. Pravidla pro Pull Requesty a ochranu repozitáře

Všechny příspěvky procházejí automatickou kontrolou v CI a ručním schválením správce (`CODEOWNERS`), aby data zůstala spolehlivá a bezpečná:

1. **Vždy přes vlastní větev a Pull Request:** přímé pushe do `main` blokuje lokální hook `.githooks/pre-push` i pravidla větve na GitHubu. Používejte názvy větví `feat/...`, `fix/...`, `docs/...` nebo `data/...`.
2. **Bezpečný běh pro forky:** automatizované testy pro externí PR běží pouze s oprávněním `read`, bez přístupu k tajemstvím a s povinným zamčením GitHub Actions na 40znakové SHA.
3. **Pouze oficiální české veřejné zdroje:** do `sources.json` a seznamu povolených HTTPS domén v `src/safe-fetch.ts` patří výhradně oficiální domény českých orgánů a pojišťoven (`datanzis.uzis.gov.cz`, `data.mzcr.cz`, `data.csu.gov.cz`, `www.vzp.cz`, `media.vzpstatic.cz`, `opendata.sukl.gov.cz`).
4. **Šetrné stahování:** každý nový zdroj musí mít definovanou `fetchPolicy` (`immutable`, `yearly`, `quarterly`, nebo `monthly`), podporovat podmíněné hlavičky (`ETag` / `If-Modified-Since`) a držet prodlevu mezi požadavky.
5. **Žádná surová data ani osobní údaje v Gitu:** stažené `.csv.gz`, `.xlsx` a lokální SQLite patří výhradně do `.local/` (v `.gitignore`). CI při každém PR spouští `gitleaks`, `actionlint`, `zizmor`, `frictionless`, CodeQL SAST i `tests/quality/data-quality.test.ts` (kontrola ochrany soukromí a `< 5` SDC). Přehled rozdělení sady najdete v [`tests/README.md`](./tests/README.md).
6. **Metodická a ediční pravidla:**
   - Nikdy nesčítejte unikátní pacienty (`rok_kod_vek`, `rok_kod_doklad_diagnoza`, `pocet_pacientu`) napříč různými kódy, léky ani výkony.
   - Nikdy nepřidávejte žebříčky konkrétních ambulancí ani léčebná doporučení.
   - Každou novou výstupní tabulku zaregistrujte v odpovídajícím `src/schemas-<oblast>.ts` (nový soubor přidejte do `src/schemas.ts`) a spusťte `pnpm export:standards`.
   - Pište věcně a čitelně bez umělých frází (kontroluje `tests/quality/editorial-quality.test.ts`).

## 4. Standard commitů, komentářů a testů

Aby repozitář zůstal jednotný a dlouhodobě udržitelný i s více přispěvateli, držíme automaticky hlídaný standard:

- **Conventional Commits (lokálně i v CI):** všechny commity i názvy Pull Requestů používají formát `<typ>(<oblast>): <stručný popis>`, např. `fix(sdc): doplnit křížovou ochranu okresů`, `feat(data): přidat názvy okresů`, `docs: zpřesnit metodiku hospitalizací`. Povolené typy: `feat`, `fix`, `docs`, `data`, `chore`, `refactor`, `test`, `ci`, `security`, `perf`, `style`. Formát automaticky hlídá lokální hook `.githooks/commit-msg` (zapnutý po `pnpm install`) i CI u názvu PR.
- **Testy u každé změny logiky:** každá oprava chyby nebo nová funkce v `src/` musí obsahovat odpovídající unit test v `tests/` (`node --test`).
- **Komentáře podle principu „proč“, ne „co“:** nepište komentáře, které jen opakují kód. Používejte stručné TSDoc komentáře (`/** ... */`) u exportovaných funkcí a krátké komentáře vysvětlující neintuitivní metodická, právní, bezpečnostní nebo výkonnostní pravidla (např. proč se nepočítá doplatek při `reimbursement_czk === 0` nebo proč se používají pojmenované bitové konstanty). Moduly v `src/` držíme do 580 logických řádků, skripty v `scripts/` do 400 (bez prázdných a komentářových řádků, hlídá test).
- **Aktuální a věcný popis PR:** pokud do otevřeného PR přidáte další commity, upravte i jeho popis tak, aby veřejná historie zůstala přesná a srozumitelná.
