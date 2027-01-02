# Datový changelog (`DATA_CHANGELOG.md`)

Tento soubor odděluje změny ve zveřejněných číslech, zdrojích a schématech od technických změn v kódu (`CHANGELOG.md`), po vzoru _Our World in Data_ a _RKI Diabetes-Surveillance_. Horní přehled a tabulku historie snímků automaticky aktualizuje `pnpm sync:docs` (včetně plánovaného běhu `refresh-data.yml`).

<!-- AUTO:LATEST_SNAPSHOT:START -->

## Aktuální datový snímek (automaticky aktualizováno: 2027-01-01, otisk `1c7b75ec`)

- **Rozsah dat:** **53 tabulek** (přehled v [`data/CATALOG.md`](./data/CATALOG.md)), **143,10 mil. vstupních řádků**, **56 listů** v kompletním Excelu (`t1d-cz-data.xlsx`, přehled 20 listů), **35 vektorových SVG grafů** (35 CZ + 35 EN) a **280 souborů** v `data/SHA256SUMS`.
- **Časové pokrytí registrů:** NDR `NR-18-01` 2010–2025, ČSÚ `OBY02D` 2010–2025, NRHOSP `NR-05-01` 1994–2024, 4znakové akutní `NR-04-40` 2010–2025, úhrady 7 pojišťoven `NR-04-30` 2021–2025, pomůcky `NR-04-82` 2024–2026.
- **Poslední měsíční změna VZP sk. 05:** `v1152 → v1153` (+2 / -3 / ~1) (detail v [`reports/vzp-monthly-diff.md`](./reports/vzp-monthly-diff.md) a [`data/processed/vzp-reimbursement-changelog.csv`](./data/processed/vzp-reimbursement-changelog.csv)).

<!-- AUTO:LATEST_SNAPSHOT:END -->

### Historie publikovaných snímků (automatický log)

<!-- AUTO:SNAPSHOT_LOG:START -->

| Datum      | VZP sk. 05       | Tabulek | Vstupních řádků | Otisk zdrojů | Výstupy                      |
| ---------- | ---------------- | ------: | --------------: | ------------ | ---------------------------- |
| 2027-01-01 | v1153 (+2/-3/~1) |      53 |     143,10 mil. | `1c7b75ec`   | 35 grafů, 280 SHA256 souborů |
| 2027-01-01 | v1153 (+2/-3/~1) |      52 |     143,10 mil. | `b54bc8f7`   | 35 grafů, 275 SHA256 souborů |
| 2027-01-01 | v1153 (+2/-3/~1) |      52 |     143,10 mil. | `805a3ac4`   | 35 grafů, 275 SHA256 souborů |
| 2026-12-17 | v1152 (+7/-1/~1) |      52 |     143,10 mil. | `001f5dbe`   | 35 grafů, 275 SHA256 souborů |
| 2026-12-17 | v1152 (+7/-1/~1) |      51 |     140,66 mil. | `215d1961`   | 30 grafů, 270 SHA256 souborů |
| 2026-12-17 | v1152 (+7/-1/~1) |      50 |     139,31 mil. | `08c1ecdb`   | 30 grafů, 265 SHA256 souborů |
| 2026-12-15 | v1152 (+7/-1/~1) |      49 |     118,63 mil. | `a1fc2029`   | 30 grafů, 260 SHA256 souborů |
| 2026-12-15 | v1152 (+7/-1/~1) |      48 |     118,63 mil. | `a06e23eb`   | 30 grafů, 255 SHA256 souborů |
| 2026-12-09 | v1152 (+7/-1/~1) |      48 |     118,63 mil. | `0d10cea5`   | 28 grafů, 255 SHA256 souborů |
| 2026-12-01 | v1152 (+7/-1/~1) |      48 |     118,30 mil. | `be3b9146`   | 28 grafů, 255 SHA256 souborů |
| 2026-12-01 | v1152 (+7/-1/~1) |      46 |     118,30 mil. | `bfba86f9`   | 25 grafů, 245 SHA256 souborů |
| 2026-12-01 | v1152 (+7/-1/~1) |      45 |     118,30 mil. | `e72867a6`   | 25 grafů, 240 SHA256 souborů |
| 2026-12-01 | v1152 (+7/-1/~1) |      43 |     118,30 mil. | `83ee202a`   | 25 grafů, 230 SHA256 souborů |
| 2026-12-01 | v1152 (+7/-1/~1) |      43 |      82,83 mil. | `db0e5938`   | 25 grafů, 230 SHA256 souborů |
| 2026-12-01 | v1152 (+7/-1/~1) |      42 |     118,30 mil. | `d23a5fa7`   | 25 grafů, 225 SHA256 souborů |
| 2026-12-01 | v1152 (+7/-1/~1) |      39 |     118,30 mil. | `62d6f52a`   | 24 grafů, 208 SHA256 souborů |
| 2026-12-01 | v1152 (+7/-1/~1) |      38 |     116,84 mil. | `e45c6877`   | 22 grafů, 203 SHA256 souborů |
| 2026-12-01 | v1152 (+7/-1/~1) |      36 |      82,83 mil. | `a33d0575`   | 22 grafů, 193 SHA256 souborů |
| 2026-12-01 | v1152 (+7/-1/~1) |      35 |      82,83 mil. | `2448a55c`   | 21 grafů, 187 SHA256 souborů |
| 2026-12-01 | v1152 (+7/-1/~1) |      34 |      82,83 mil. | `4af3e60a`   | 16 grafů, 182 SHA256 souborů |
| 2026-12-01 | v1152 (+7/-0/~0) |      33 |      82,83 mil. | `19a002cd`   | 16 grafů, 177 SHA256 souborů |
| 2026-12-01 | v1152 (+7/-0/~0) |      33 |      82,83 mil. | `ebc36ce0`   | 15 grafů, 177 SHA256 souborů |
| 2026-12-01 | v1152 (+7/-0/~0) |      31 |      72,63 mil. | `513adf5a`   | 15 grafů, 167 SHA256 souborů |
| 2026-12-01 | v1152 (+7/-0/~0) |      29 |      60,12 mil. | `87e0cbb0`   | 14 grafů, 157 SHA256 souborů |
| 2026-11-30 | v1152 (+7/-0/~0) |      27 |      58,83 mil. | `pre-1.0.0`  | 13 grafů, 145 SHA256 souborů |

<!-- AUTO:SNAPSHOT_LOG:END -->

---

## 2027-01-02: Pracoviště ověřená na vlastním webu

- **Změněná čísla v `t1d-clinics-by-region` a `t1d-clinics-by-district`:** 832 pracovišť místo 815 (824 dospělých místo 807, dětských 28 a smíšených 20 beze změny). Přibylo 17 pracovišť, která filtr podle druhu a názvu vyřazoval, ačkoli diabetologii uvádí jejich web. Zdroj je stejný snímek `NR-01-06`, síť ordinací se nezměnila. Seznam je v `src/clinics-reviewed.ts`, postup v `METHODOLOGY.md`.
- **Nová tabulka `t1d-clinics-by-municipality`:** počty těchto 832 pracovišť podle obcí. 217 ordinací vedených pod jménem lékaře je v ní jen v počtu (`unlisted_sites`), bez jména a adresy.
- **Změněná čísla v `t1d-clinics-sites`:** 615 řádků místo 598. Ústřední vojenská nemocnice, Všeobecná fakultní nemocnice a Fakultní nemocnice Hradec Králové mají `lat` a `lon` podle RÚIAN, dřív `null`.
- **Přepočtené míry:** `clinics_per_1000_ndr` a sloupce s počtem pracovišť v `t1d-district-rates` a `t1d-regional-rates-esp2013`.

## 2026-12-10: Nadúmrtnost, intenzivní péče a délka pobytu

- **Nová tabulka `t1d-ndr-mortality-smr` (2015–2025):** standardizovaný poměr úmrtnosti (SMR) přísné kohorty z `NR-18-01` vůči úmrtnostním tabulkám ČSÚ `OBY04BCR`, s 95% CI. Postup je v `METHODOLOGY.md`.
- **Nová tabulka `t1d-hospitalizations-intensive-care` (`NR-23-01`, 2010–2025):** akutní případy s hlavní dg. `E10` a dny na JIP a ARO, celkem a po věkových pásmech. V roce 2025: 1 216 případů, 3 416 dnů.
- **Nová tabulka `t1d-hospitalizations-length-of-stay` (`NR-04-09`, 2010–2025):** ošetřovací dny a průměrná délka pobytu, celkem, ve fakultních a v ostatních nemocnicích. V roce 2025: 3 494 případů, průměrně 4,7 dne.
- **Ochrana malých buněk:** u obou nemocničních tabulek jsou skryté i dny skupin s `1–4` případy. V roce 2010 je věkové členění skryté celé.
- **Hodnoty ostatních tabulek se nemění.** Čísla z `NR-04-09` nejsou totožná s `t1d-hospitalizations-e10` (`NR-05-01`), jde o jiný registr.

## 2026-12-09: Opravy z auditu dat a metodiky

- **Změněná čísla v `t1d-devices-e10`:** `active_in_current_vzp` je nově `false` u 348 řádků, jejichž kód není v aktuálním vydání číselníku VZP. Ostatní sloupce včetně `unique_patients_year` se nemění. Důvod je v `CHANGELOG.md` (Opraveno).
- **Změněná čísla v `t1d-cds-networks-by-region`:** u `CZ064` (Jihomoravský kraj) klesá `adult_centres` ze 3 na 2 a `total_centres` ze 4 na 3. Seznam ČDS ověřený 9. 12. 2026 má 20 center pro dospělé a 6 dětských. Důvod je v `CHANGELOG.md` (Opraveno).
- **Jiné pořadí řádků v `sukl-insulin-dispensing-by-region`:** měsíce jsou seřazené číselně, hodnoty se nemění.
- **Číselník `nzis_age_group` (`codelists.csv`):** kódy neuvedeného věku `70001000` a `70002000` nahrazují kód `99`, který se ve zdrojích nevyskytuje.
- **Jen popisy:** `deaths_in_year`, `region_code` u tabulek SÚKL, neznámý kraj a okres a další sloupce v `codebook.csv`, CSVW metadatech, DCAT, `datapackage.json`, Parquet a Excelu. Hodnoty ostatních tabulek se nemění.

## 2026-12-08: Ženy a muži v NDR (příprava verze 1.0.0)

- **Nové tabulky:** `t1d-ndr-trends-by-sex`, `t1d-ndr-by-region-sex` a `t1d-ndr-onset-adoption-by-sex` se sloupcem `sex` (`all`, `male`, `female`). Řádky `all` se shodují s `t1d-ndr-trends`, `t1d-ndr-by-region` a `t1d-ndr-onset-adoption`; tyto tabulky se nemění.
- **Změněná čísla v `t1d-ndr-pediatric-age-bands`, rok 2023:** `with_pump_and_cgm` a `pct_pump_and_cgm` pro ženy a muže ve věku 0–4 let jsou nově vyplněné, ve věku 10–14 let nově skryté (`null`, `suppression_flag` `partial`). Ostatní roky a sloupce se nemění. Důvod je v `CHANGELOG.md` (Opraveno).

### Původní základ připravované verze 1.0.0 (2026-11-30: 58,83 mil. řádků ÚZIS + VZP 2021–2026)

- **Zpracované datové sady (27 tabulek + doplňkový měsíční přehled změn VZP `vzp-monthly-diff.json`):**
  - `t1d-ndr-trends` a `t1d-ndr-by-region`: 16 ročníků Národního diabetologického registru (`NR-18-01`, 2010–2025, 16,03 mil. paciento-roků), včetně primární dětské kohorty `youth_0_19_insulin_only`.
  - `t1d-ndr-transition` a `t1d-ndr-transition-cohort`: přechod 14–25 let (okno `2020–2024` s návazným sledováním `2021–2025` + dvě uzavřené kohorty `cohort_2018_age14` 14→21 let a `cohort_2018_age16` 16→23 let sledované 2018–2025 s ITT jmenovatelem a 95% Wilsonovými CI).
  - `t1d-ndr-by-district`: 77 okresů ČR (`LAU-1`) za rok 2025 s 95% Wilsonovými CI a primární, doplňkovou, sekundární a křížovou ochranou malých buněk `< 5`.
  - `t1d-ndr-age-sex-tech`: věková pásma (`0-19` až `60+`) × pohlaví (`all` / `male` / `female`) pro roky `2018–2025`, srovnávající `rtCGM` vs. `FGM` a souběh `pumpa + rtCGM` (proxy AID) s úplnou `< 5` SDC ochranou.
  - `t1d-ndr-onset-adoption` a `t1d-ndr-onset-by-age`: rychlost nasazení senzoru, pumpy a proxy AID v 1. roce záchytu dětí `0–19 let` (`2013–2025`, 3letý washout `2010–2012`) a věkové rozdělení prvního záchytu čistě na inzulinu `0–59` let (`2015–2024`, 5letý washout `2010–2014`, `Y0+Y+1` filtr GDM, `< 5` SDC).
  - `t1d-ndr-pediatric-age-bands`: podrobný 5letý pediatrický rozpad (`0-4`, `5-9`, `10-14`, `15-19` let) × pohlaví (`all`/`male`/`female`, `2015–2025`) s plnou `< 5` primární, komplementární, sourozeneckou a křížovou SDC ochranou.
  - `t1d-devices-e10`, `t1d-devices-by-age` a `t1d-devices-quarterly`: víceleté i čtvrtletní řady `2024 Q1–2026 Q2` (`NR-04-82`, 5,01 mil. řádků) s historickým překladem vyřazených kódů VZP 2021–2025, celokatalogovými názvy PZT (14 517 kódů) a čistým srovnáním stejných čtvrtletí (`rok_ctvrtleti_kod_vek`).
  - `t1d-devices-by-insurer`: 5letý finanční a objemový rozpad úhrad diabetologických pomůcek sk. 05 napříč všemi 7 českými zdravotními pojišťovnami (`NR-04-30`, 2021–2025, 2,63 mil. řádků; celkové roční úhrady vzrostly z `1,81` na `2,68 mld. Kč`, z toho `1,48 mld. Kč` za CGM senzory v roce 2025; #179).
  - `t1d-insulins-e10`, `t1d-insulins-by-age` a `t1d-insulins-products-by-age`: víceleté řady `2024–2026 Q2` inzulinů `A10A` a záchranného glukagonu `H04AA01` (`NR-04-80`, 11,67 mil. řádků) včetně celopopulačního rozpadu podle názvu přípravku a 10letého věku (`rok_nazev_vek`: nosní `Baqsimi` vs. injekční `GlucaGen`, ultra-rychlé `Fiasp`/`Lyumjev` a 2. generace bazálů).
  - `t1d-hospitalizations-e10`, `t1d-hospitalizations-by-region`, `t1d-hospitalizations-by-age`: 31 ročníků hospitalizací s hlavní dg. `E10` (`NR-05-01`, 1994–2024, 11,28 mil. řádků).
  - `t1d-hospitalizations-e10-subcodes`: 16 ročníků 4znakových akutních hospitalizací `E10.0–E10.9` (`NR-04-40`, 2010–2025, 6,90 mil. řádků): diabetická ketoacidóza `E10.1` DKA (`971` případů v 2025, z toho `395` u `0–19`), kóma `E10.0`, ledvinné/oční/neurologické/cévní komplikace `E10.2–E10.5` i nekomplikovaná `E10.9` po 4 věkových pásmech, pohlaví a operacích (`< 5` SDC, #178).
  - `t1d-procedures-e10`: klíčové diabetologické výkony odb. 103, sesterské 911 (`06130`, `06131`, `06145`), VZP kódy HbA1c a AI screeningu retinopatie (`13111`–`13119`, jen VZP ČR) a 20 nejčastějších laboratorních/klinických výkonů u `E10` (`NR-04-77`, 2021–2025, 5,28 mil. řádků).
  - `t1d-diabetes-types-overview`: srovnání všech 7 diabetických kategorií MKN-10 (`E10`–`E14`, `O24` GDM, `P70` novorozenecký; vč. `E13` pro typ 3c / CFRD / PTDM / část MODY) napříč `NR-04-77` a `NR-05-01` (`2021–2025`, `< 5` SDC).
  - `t1d-clinics-by-region`, `t1d-clinics-by-district` a `t1d-clinics-sites`: 811 registrovaných diabetologických pracovišť (803 dospělých, 27 s přesným oborem dětské endokrinologie a diabetologie, 19 smíšených) z `NR-01-06` (41 136 řádků) po 14 krajích i všech 77 okresech (`21` s dětským oborem, `56` bez něj) a institucionální seznam 591 pracovišť právnických osob a nemocnic bez lékařských titulů a mobilních čísel (220 soukromých ordinací fyzických osob a pojmenovaných lékařských `s.r.o.` zůstává pouze v součtech; #107, #86, #108).
  - `vzp-diabetes-devices` a `vzp-reimbursement-changelog` (a doplňkový přehled `vzp-monthly-diff.json`): Úhradový katalog VZP skupina 05 včetně `pack_size` (`MJD`), `unit_reimbursement_czk`, `unit_max_copay_czk`, `reimbursement_tier2_czk` (`UHR2`), `approval_flag` (`LIM1 = Z`), `quantity_limit` (`UDOKS`), `period_months` (`UDO`), čitelného výrobce (`manufacturer_name`), ročních limitů ÚHS 2026 s 12% DPH (`36 433,84 Kč`; `05.02.05.01` standardní `53 144 Kč` ř. 7–10, ř. 11–14 `38 959,84 Kč`) a idempotentní kumulativní historie měsíčních změn úhrad (`vzp-reimbursement-changelog.csv`).
- **Klinická a metodická zpřesnění v základu vydání 1.0.0:**
  - Přepnutí primární dětské kohorty z `youth_0_19` na `youth_0_19_insulin_only`, stratifikace přechodu 14–25 podle pohlaví (oddělení GDM) a uzavření všech SDC `< 5` úniků včetně inverze poměrů a vnořených kohort.
  - Přesné tokenové párování oborů v NRPZS (`NR-01-06`), oprava zařazení zásobníku `5012329` na `pump_consumables` a bodových výkonů `NR-04-77` na `total_czk = null`.
  - Sjednocení ročních limitů ÚHS 2026 ([zákon č. 288/2025 Sb.](https://e-sbirka.gov.cz/sb/2025/288)) na hodnoty včetně 12% DPH a sjednocení podmínek užití v DCAT-AP-CZ dle metodiky DIA.
- **Měsíční přehled změn VZP (`v1151 → v1152`, listopad → prosinec 2026):** +7 nových položek ve sledovaných kategoriích (včetně `5020261` Medtronic `Instinct Sensor`, úhrada 2 214,80 Kč, 0 Kč max. doplatek; `5020197` `GS3-R CGM SENSOR KIT`; a 5 infuzních setů `myOrbit Soft`).
- **Publikované standardy:** `data/datapackage.json` (Frictionless v2), `data/catalog.dcat.jsonld` (`DCAT-AP-CZ 2024-05-28`), `data/processed/*.csv-metadata.json` (W3C CSVW), `codebook.csv`, `codelists.csv`, `data/SHA256SUMS`, `data/parquet/*.parquet`, dva tematicky uspořádané Excel sešity s klikacím obsahem (`data/excel/t1d-cz-prehled.xlsx` 14 listů + `data/excel/t1d-cz-data.xlsx` 29 listů, oba se slovníčkem sloupců) a 13 vektorových SVG grafů ve `visualizations/svg/`.
