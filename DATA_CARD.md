**Čeština** · [English](./DATA_CARD.en.md)

# Data Card: `t1d-cz-data` (Datasheet for Datasets)

Strukturovaný informační list datové sady podle standardu _Datasheets for Datasets_ (Gebru et al.) a _Google Data Cards Playbook_ pro lékaře, výzkumníky a datové analytiky.

## 1. Identifikace a správa

- **Název:** `t1d-cz-data`: Otevřená data o diabetu 1. typu (MKN-10 `E10`) v České republice
- **Správce:** Sebastian Hozák (`@SheVyY`, kontakt pro NKOD/DIA, ÚZIS a média: `data@sjednickou.cz`)
- **Postavení projektu:** nezávislá otevřená iniciativa (nikoliv oficiální publikace ÚZIS ČR ani VZP ČR); data jsou poskytována bez záruky úplnosti a bezchybnosti a jsou otevřena připomínkám komunity (Issues, Discussions, PR)
- **Licence zpracovaných reportů, dokumentace, vizualizací a přidané klasifikace (`reports/*`, `visualizations/*`, vybrané prvky `data/*`):** CC BY 4.0 (`data/LICENSE.md`); primární nechráněné statistiky ÚZIS (`volný přístup`) a úřední úhradové údaje SÚKL/VZP bez autorskoprávního zamykání (viz `LEGAL.md`)
- **Licence kódu (`src/`, `scripts/`, `tests/`, `examples/`, `docs/`):** MIT (`LICENSE`)
- **Primární zdroje:** Ústav zdravotnických informací a statistiky ČR (ÚZIS ČR: 12 otevřených sad ze 4 registrů; volný přístup pro `NR-04-82/80/77/78/79/68/46` a `NR-01-06`; CC BY 4.0 pro `NR-18-01`, `NR-05-01`, `NR-04-40` a `NR-04-30`), Český statistický úřad (ČSÚ DataStat `OBY02D`: volný přístup), Všeobecná zdravotní pojišťovna ČR (VZP ČR: provozní katalog `PZT` vycházející ze zákonného Seznamu ZP SÚKL) a Státní ústav pro kontrolu léčiv (SÚKL: otevřená data o výdeji z eRecept a číselník DLP, 2018–2026; zdroj uveden podle podmínek užití SÚKL)
- **Aktualizace:** lehká automatická `HEAD` kontrola změn zdrojů ÚZIS, ČSÚ, VZP a SÚKL každý den, včetně nových souborů ve složkách ÚZIS (plné stažení jen při reálné změně a s respektováním kadence `immutable`, `yearly`, `quarterly`, `monthly`) + měsíční plná obnova živých zdrojů 1. dne v měsíci (uzavřené archivy s pevným SHA-256 se znovu nestahují) + měsíční kontrola platnosti citovaných zákonů a externích zdrojů 3. dne v měsíci (`verify-sources.yml`)

## 2. Vhodné a zakázané použití

### Doporučené použití

- Epidemiologické, veřejnozdravotní a novinářské analýzy vývoje technologií (CGM/FGM, inzulinové pumpy), hospitalizací `E10` a geografické dostupnosti péče v ČR.
- Sledování měsíčních změn v úhradách VZP ČR (skupina 05), limitů `ÚHS`, schvalování revizním lékařem (`LIM1 = Z`) a přepočtů maximálního zákonného doplatku za balení (`max_copay_czk`) i za měrnou jednotku (`unit_max_copay_czk`).
- Reprodukovatelná výuka datové analytiky ve zdravotnictví (DuckDB, Python, R, Excel, Vega-Lite).

### Zakázané nebo metodicky neplatné použití

- **Nikdy nesčítejte unikátní pacienty napříč řádky** v `t1d-devices-*`, `t1d-insulins-*`, `t1d-procedures-e10` a `t1d-patients-by-specialty` (jeden pacient může během roku čerpat více senzorů, podkódů `E100`–`E109`, inzulinů, výkonů i navštívit více lékařských odborností; metodika ÚZIS to výslovně zakazuje).
- **Nesrovnávejte přímo roční počty pacientů mezi hadičkovou pumpou (cyklus 48 měsíců) a náplasťovou pumpou (každoroční vykázání pod jedním kódem)** v `t1d-devices-by-age` bez korekce na 4× rozdílnou frekvenci fakturace.
- **Nepoužívejte kohorty `NR-18-01` (`youth_0_19_insulin_only`, `insulin_only_0_39`, `insulin_only_all`) jako laboratorně potvrzený registr T1D:** ÚZIS v `NR-18-01` neodděluje `E10` a `E11`. Kohorta `insulin_only_0_39` i ženská část `t1d-ndr-transition` obsahují podíl těhotenského diabetu (GDM) na inzulinu; `insulin_only_all` zahrnuje významný podíl starších pacientů s T2D léčených pouze inzulinem.
- **Nepoužívejte data pro hodnocení konkrétních ambulancí, lékařů nebo jako léčebné doporučení.**
- **Nepřevádějte pojištěnec-měsíce (`person_months`) z `t1d-device-prescribing-*` na počet lidí** a nesestavujte z nich žebříček krajů ani pracovišť: kraj je kraj předepisujícího (ne bydliště) a rozdíly odrážejí hlavně sídla center ČDS.

## 3. Ochrana soukromí a statistická důvěrnost (GDPR a SDC)

- Repozitář zpracovává výhradně již anonymizovaná otevřená data publikovaná ÚZIS ČR dle [zákona č. 372/2011 Sb. (§ 73 odst. 8)](https://www.e-sbirka.cz/sb/2011/372) za podmínek [§ 16 zákona č. 110/2019 Sb.](https://www.e-sbirka.cz/sb/2019/110) Zdroj `NR-18-01` jsou anonymizovaná mikrodata po paciento-rocích (zůstávají jen lokálně v `.local/raw/`), zatímco publikujeme pouze hromadné agregace.
- Neobsahuje žádné osobní údaje pacientů (rodná čísla, adresy bydliště ani zdravotní karty; jména dodavatelů zapsaných ve VZP jako fyzické osoby jsou nahrazena úředním kódem `VYR`). Doplňkový adresář `t1d-clinics-sites` z veřejného registru NRPZS uvádí pouze institucionální adresy a pevné linky právnických osob a nemocnic (bez OSVČ, bez `s.r.o.` s akademickým titulem lékaře a bez mobilních telefonů; případná občanská jména v obchodní firmě nebo historický název typu _Dr._ jsou transparentně kryta deklarací `obsahuje-osobní-údaje/` dle čl. 6 odst. 1 písm. f) GDPR). Nepřítomnost rodných čísel, e-mailů, titulů `MUDr.` a mobilních čísel ověřuje test `tests/data-quality.test.ts`.
- **Ochrana malých buněk (`< 5`):**
  - Ve všech vlastních agregacích z `NR-18-01`, `NR-05-01` a `NR-04-40` (`t1d-ndr-trends`, `t1d-ndr-strict-insulin-only`, `t1d-ndr-by-region`, `t1d-ndr-by-district`, `t1d-ndr-transition`, `t1d-ndr-transition-cohort`, `t1d-ndr-age-sex-tech`, `t1d-ndr-pediatric-age-bands`, `t1d-ndr-onset-adoption`, `t1d-ndr-onset-by-age`, `t1d-ndr-trends-by-sex`, `t1d-ndr-by-region-sex`, `t1d-ndr-onset-adoption-by-sex`, `t1d-regional-rates-esp2013`, `t1d-district-rates`, `t1d-hospitalizations-e10`, `t1d-hospitalizations-by-region`, `t1d-hospitalizations-by-age`, `t1d-hospitalizations-e10-subcodes`, `t1d-pregnancy-hospitalizations-o24`) nahrazujeme prázdnou hodnotou (`null`) počty `1–4`, doplňkové buňky (`total - count` v `1–4`), rozdíly `1–4` mezi vnořenými kohortami (včetně nesousedních párů), překryvy `CGM + FGM` a `pump + CGM`, zbytkové neznámé pohlaví (`1–4`), poměry umožňující zpětný dopočet úmrtí či malých rozdílů (`care_gap_pct`, `pct_pump_and_cgm_y1`) i sekundární buňky proti dopočtu. Dopočet se hlídá z rovností (součty a rozdíly) i z mezí: počet uživatelů pumpy s CGM nepřesáhne počet uživatelů pumpy a žádný počet není záporný. Veřejný sloupec `suppression_flag` používá pouze neprůhledné hodnoty `none`, `partial`, `primary` (bez rozlišování primárního vs. sekundárního potlačení).
  - Šest tabulek převzatých z předagregovaných sad ÚZIS `NR-04-82` a `NR-04-80` (`t1d-devices-e10`, `t1d-devices-by-age`, `t1d-devices-quarterly`, `t1d-insulins-e10`, `t1d-insulins-by-age`, `t1d-insulins-products-by-age`) zachovává původní počty ÚZIS včetně buněk `1–4`, které ÚZIS sám zveřejňuje na `datanzis.uzis.gov.cz`. Je to jediná výjimka z pravidla `< 5`.
  - Tabulky výkonů a odborností (`t1d-procedures-e10`, `t1d-procedures-by-specialty`, `t1d-patients-by-specialty`) počty pacientů `1–4` skrývají a žádnou takovou buňku neobsahují. Tabulka `t1d-devices-by-insurer` (`NR-04-30`) uvádí balení a koruny, ne počty osob. Tabulka `t1d-device-commuting-by-district` (`NR-04-46`) uvádí balení, ale počty `1–4` skrývá, protože malý počet balení znamená málo lidí.
  - Tabulky `t1d-device-prescribing-by-region` a `t1d-device-prescribing-by-site-type` (vlastní agregace z `NR-04-68`) zveřejní buňku jen tehdy, když má v nejsilnějším měsíci alespoň 5 pojištěnců u jednoho kódu (u pump u všech kódů dohromady) a stojí nejméně na 3 předepisujících poskytovatelích (různá IČO); doplňková ochrana pokrývá celostátní součet, který obě tabulky sdílejí. Neobsahují IČP, IČZ, IČO ani názvy pracovišť či lékařů.
  - Tabulka `t1d-diabetes-types-overview` uplatňuje plnou `< 5` SDC ochranu malých počtů (`null` + `suppression_flag`) shodně na ambulantních sloupcích z `NR-04-77` (`outpatient_*`, `pump_care_*`, `hba1c_*`, včetně vzácných diagnóz `E12` a `P70`) i na vlastních agregacích hospitalizací z `NR-05-01` (`hospitalizations_*`).
  - Tabulka `t1d-clinics-sites` (`NR-01-06`) publikuje jednotlivá místa poskytování pouze u institucionálních právnických osob a nemocnic bez akademických titulů lékařů a bez mobilních čísel; soukromé ordinace fyzických osob a pojmenovaná jednočlenná `s.r.o.` s lékařským titulem jsou zahrnuty pouze v krajských a okresních součtech (v `data/dcat/t1d-clinics-sites.jsonld` je proto transparentně uvedeno `obsahuje-osobní-údaje/` dle čl. 6 odst. 1 písm. f) GDPR). Doplňková krajská tabulka `t1d-cds-networks-by-region` uvádí pouze počty pracovišť pěti garantovaných sítí ČDS v 14 krajích a číselná `site_id` institucionálních právnických osob bez jakýchkoliv osobních údajů.

## 4. Reprezentativnost a známá omezení

- **Pouze veřejné zdravotní pojištění:** nezahrnuje samoplátce, fondy prevence pojišťoven ani pomůcky nakoupené mimo pojišťovnu.
- **Předběžnost a opravné dávky:** nejnovější neúplný rok v `NR-04-82` a `NR-04-80` (`2026 Q1–Q2`) je označen `provisional: true` (`max_quarter < 4`); i poslední uzavřený rok (`2025`) může podléhat dodatečným opravným dávkám pojišťoven.
- **Vyplňování diagnóz a kódování `E10`:** u léčiv (`doklad 10`, `NR-04-80`) chybí diagnóza u ~84,5 % pacientů, zatímco u poukazů sk. 05 (`doklad 13`, `NR-04-82`) je vyplněna v 99,999 % záznamů; oba zdroje však nesou dílčí zkreslení starším kódováním inzulinovaného T2D jako `E10`. Podrobně viz `METHODOLOGY.md` §2.
- **Kódování hospitalizací (`NR-05-01`):** postupný pokles celkových případů `E10` po roce 2010 odráží posun kódování u seniorů 60+; zlom v letech 2020–2021 souvisí s pandemií COVID-19 a zavedením CZ-DRG. Přijetí se dělí na tři kategorie (`urgent_cases`, `planned_cases`, `other_admission_cases`).
- **Klinické výsledky (HbA1c, TIR):** celostátní laboratorní hodnoty HbA1c a Time in Range (TIR) v otevřených registrech ČR chybí; v `NR-04-77` jsou zachyceny pouze hrubé signální pásmové kódy `13111`–`13114` z dobrovolného bonifikačního programu **VZP PLUS – Diabetes** (výběrový podvzorek pojištěnců VZP ČR, nikoliv celých ~57 % populace). Podrobně v [`GAPS.md`](./GAPS.md).
- **Statistická omezení pro výzkum a závěrečné práce:** okresní podíly u malých okresů (`n < 30`, nejmenší Jeseník `n = 18`) mají u pump široké 95% intervaly spolehlivosti (až ±21 p. b.; u Jeseníku ±20,5 p. b., medián přes okresy ±12,0 p. b.), agregovaná data nesou riziko ekologického klamu a paciento-roky v `t1d-ndr-transition` nejsou nezávislá pozorování (opakované sledování stejných osob). Populační přepočty a přímou věkovou standardizaci dle ČSÚ `OBY02D` a ESP 2013 publikujeme samostatně v `t1d-regional-rates-esp2013` a `t1d-district-rates`. Při spojování `t1d-ndr-by-region` / `t1d-hospitalizations-by-region` s `t1d-clinics-by-region` vždy vyřaďte 15. řádek `CZ099`. Podrobně v [`METHODOLOGY.md`](./METHODOLOGY.md) §6.

## 5. Ověřitelnost

1. Každý vstupní soubor má svůj kryptografický otisk v `data/processed/provenance.json`.
2. Všechny výstupní soubory v `data/` (CSV, JSON, CSVW, Parquet, Excel, `datapackage.json`, `catalog.dcat.jsonld`) mají kontrolní součet v `data/SHA256SUMS`, ověřitelný příkazem `(cd data && shasum -a 256 -c SHA256SUMS)`.
3. Všechna CSV, JSON, Apache Parquet a oba deterministické Excel sešity (18listý přehled i 44listý komplet) procházejí v CI kontrolou každé buňky proti deklarovaným schématům (`tests/standards.test.ts`, `tests/integrity-and-parity.test.ts`, `tests/sdc-adversarial.test.ts`, `tests/fresh-clone-onboarding.test.ts`) dle standardu DIA / `data.gov.cz`.
4. Všechny citované české zákony, vyhlášky, GDPR a klíčové externí zdroje jsou registrovány v `legal-and-facts.json` a ověřovány offline (`tests/legal-and-sources.test.ts`) i živě proti JSON API `e-sbirka.cz` a EUR-Lex (`pnpm verify:sources`, měsíční běh v `.github/workflows/verify-sources.yml`).
