**Čeština** · [English](./README.en.md)

# Diabetes 1. typu v Česku: otevřená data

Otevřený, reprodukovatelný přehled péče o **diabetes 1. typu (T1D)** v Česku ze čtyř veřejných institucí (**ÚZIS ČR**, **ČSÚ**, **VZP ČR**, **SÚKL**) ve **48 tabulkách** (1994-2026; **255 kontrolovaných souborů**). Bez osobních údajů pacientů, s kryptografickou vazbou na primární zdroje přes `SHA-256`.

| Odhad T1D v ČR               | Mládež 0–19 se senzorem       | Rozsah publikace               | Zdrojová data                              |
| ---------------------------- | ----------------------------- | ------------------------------ | ------------------------------------------ |
| **~35 000 osob**             | **98,6 %** _(2025)_           | **48 tabulek · 28 grafů**      | **118,63 mil. vstupních řádků**            |
| Přísná kohorta NDR: `34 294` | Pumpa: `55,7 %` (`n = 5 193`) | CSV, Parquet, JSON, Excel, SVG | ÚZIS (14 sad z 5 registrů), ČSÚ, VZP, SÚKL |

_Stav dat: prosinec 2026 · Automatická kontrola změn ÚZIS, ČSÚ, VZP a SÚKL · Data a grafy: [CC BY 4.0](./data/LICENSE.md) · Kód: [MIT](./LICENSE)_

[Webový portál](https://data.sjednickou.cz/) · [Excel](https://raw.githubusercontent.com/SheVyY/t1d-cz-data/main/data/excel/t1d-cz-prehled.xlsx) · [48 tabulek](./data/CATALOG.md) · [AI](#ai-asistenti) · [Metodika](./METHODOLOGY.md) · [Citace](#licence-a-citace)

## Začněte podle toho, kdo jste

| Role                                    | Kam jít rovnou                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Novinář, lékař nebo veřejnost**       | **[Webový portál](https://data.sjednickou.cz/)** ([co hradí pojišťovna](https://data.sjednickou.cz/docs/pomucky.html#co-hradi), [pomůcky a kalkulačka limitů](https://data.sjednickou.cz/docs/pomucky.html), [77 okresů](https://data.sjednickou.cz/docs/okresy.html)) · **[Excel přehled (20 listů, ~283 KB)](https://raw.githubusercontent.com/SheVyY/t1d-cz-data/main/data/excel/t1d-cz-prehled.xlsx)** a [komplet (51 listů)](https://raw.githubusercontent.com/SheVyY/t1d-cz-data/main/data/excel/t1d-cz-data.xlsx) · 1stránkový tahák ([pro lékaře](./docs/pro-lekare.md), [pro novináře](./docs/pro-novinare.md)) · [textový souhrn](./reports/cz-t1d-overview.md) a [změny VZP](./reports/vzp-monthly-diff.md) |
| **Datový analytik nebo výzkumník**      | Všech **48 tabulek** v Apache Parquet, CSV a JSON bez Node.js: [katalog (`data/CATALOG.md`)](./data/CATALOG.md) · [složka `data/`](./data/README.md) · [skripty pro DuckDB, Python a R (`examples/`)](./examples/README.md)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **AI asistent nebo vývojář**            | [`docs/llms.txt`](./docs/llms.txt) ([AI asistenti](#ai-asistenti)) · strojová metadata [DCAT-AP-CZ](./data/catalog.dcat.jsonld) a [Frictionless v2](./data/datapackage.json)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Zdravotnický projekt nebo odběratel** | Kontrolní součty [`data/SHA256SUMS`](./data/SHA256SUMS) (255 souborů) a [stabilní kontrakt (`v1.x`)](./CONTRIBUTING.md#stabilní-kontrakt-pro-externí-odběratele-dat) se zaručenými názvy souborů, kohort a polí                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

První dotaz v **DuckDB** přímo nad předpočítaným Parquetem (bez Node.js a bez instalace závislostí):

```bash
duckdb -c "SELECT year, patients, pct_any_sensor, pct_pump
FROM 'data/parquet/t1d-ndr-trends.parquet'
WHERE cohort = 'youth_0_19_insulin_only' ORDER BY year DESC LIMIT 5;"
```

## Co data ukazují

> **Před citováním:** Otevřené registry sledují vykázanou péči a úhrady (ne `HbA1c`, `TIR` ani soukromé doplatky) a v Národním diabetologickém registru (`NR-18-01`) se T1D odděluje přes kohortu léčenou čistě inzulinem.

<details>
<summary>5 metodických omezení, která je dobré znát před citováním</summary>

1. **Úhrady nejsou celá klinická realita:** chybí `HbA1c`, `TIR`, příspěvky z fondů prevence i recepty „hradí pacient“ (úhrada SÚKL u nosního glukagonu Baqsimi je v ČR omezena věkem **4–18 let**, takže dospělí 18+ jej kromě výjimek dle `§ 16` hradí sami).
2. **Diabetologický registr (`NR-18-01`) neodděluje typ 1 od typu 2:** pracuje se proto s lidmi léčenými **čistě inzulinem bez neinzulinových antidiabetik** (`ATC A10A` bez `A10B` vč. tablet a injekčních GLP-1 RA a bez `A10AE5*`). U dětí 0–19 let jde o těsný odhad T1D, u žen 20–39 let obsahuje část těhotenského diabetu (GDM) a od 40+ roste podíl T2D na inzulinu.
3. **Dva pohledy na přechod do dospělosti (14–25 let):** průřez (2020–2024) srovnává různé ročníky, uzavřená kohorta (2018–2025) sleduje tytéž lidi v období rychlého rozmachu úhrad. Obojí má své zkreslení (registr neuvádí státní příslušnost ani důvody migrace), proto jsou uvedené vedle sebe.
4. **Počet registrovaných pracovišť (814 celkem / 28 s dětskou diabetologií) není volná kapacita:** registr NRPZS vede část ze 48 dětských center [registru ČENDA](https://www.detskydiabetes.cz/registr-detskeho-diabetu-cenda) (stav 12/2026) pod obecnou pediatrií (0 v okrese neznamená chybějící péči).
5. **Unikátní pacienty v tabulkách pomůcek, inzulinů, výkonů a odborností (`t1d-patients-by-specialty`) nikdy nesčítejte přes řádky** (jeden člověk během roku běžně změní senzor, kombinuje bazální a bolusový inzulin nebo navštíví více lékařských oborů). Naopak korunové úhrady v `t1d-devices-by-insurer` sčítat lze. Plná pravidla a ochrana malých skupin (`< 5`) jsou v [`METHODOLOGY.md`](./METHODOLOGY.md) a [`DATA_CARD.md`](./DATA_CARD.md).

</details>

### Kolik lidí má v Česku cukrovku 1. typu?

Veřejné registry ÚZIS neuvádějí jedno klinicky potvrzené celostátní číslo pro T1D všech věků. Čtyři různé zdroje (přísná kohorta NDR `34 294`, čisté `E10` u diabetologů v ÚZIS `OIS-14-41` `38 612`, prezentace ÚZIS 12/2024 a T1D Index / IDF Atlas `34 000 / 33 205`) se shodují kolem **35 tisíc lidí** (orientační pásmo **32 až 42 tisíc** pokrývá rozsah citovaných odhadů s rezervou pro dospělé mimo přísnou lékovou definici; nejde o statistický interval).

Vyšší administrativní čísla pod diagnózou `E10` (`50 666` u výkonu `13022`) zahrnují i část dospělých s cukrovkou 2. typu na inzulinu:

| Ukazatel (2025, není-li uvedeno jinak)                                     | Počet osob | Co přesně měří                                                                                                                                                                                                                                                                               |
| -------------------------------------------------------------------------- | ---------: | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Přísná kohorta jen na inzulinu (`NR-18-01`, `t1d-ndr-strict-insulin-only`) | **34 294** | Odhad z historie léčby (2,96 % z 1 156 709 diabetiků): v roce 2025 jen inzulin, od roku 2010 žádné `A10B`/`A10AE5*`, start inzulinu do 1 roku od prvního záznamu. Nezachytí LADA/T1D s přidaným lékem (17,2 % uživatelů pump), naopak v `60+` a u jednorázového GDM 2025 mírně nadhodnocuje. |
| Čistě `E10` u diabetologů (`OIS-14-41`, 2023–2025)                         | **38 612** | Oficiální datový souhrn ÚZIS (`NZIP 2902`, 759 pracovišť odb. 103): unikátní pacienti jen s `E10`, každý započten jednou (u posledního pracoviště); **53,7 %** všech `E10` pacientů u diabetologů má současně i `E11`.                                                                       |
| Cílené vyšetření u diabetologa (`13022`, `E10`)                            | **50 666** | Tři roky stabilní (50 309 v roce 2023, 50 367 v roce 2024); zahrnuje dospělé, část dětí pod odb. `103` (vedle 2 126 pod pediatrickým `31022`) i část T2D na inzulinu kódovaných pod `E10`.                                                                                                   |
| Laboratorní HbA1c pod `E10` (`81449`)                                      | **52 740** | Všechny věky (klesá ze 64 576 v roce 2021 díky přesnějšímu kódování `E10`/`E11` a kapilárnímu měření POCT v ordinacích `01445`).                                                                                                                                                             |
| Jakékoliv ambulantní vyšetření 18+ (`09543`, `E10`)                        | **66 418** | Dle číselníku VZP jen od 18 let; nadhodnocená horní mez zatížená starším kódováním T2D na inzulinu pod `E10`.                                                                                                                                                                                |
| Mládež 0–19 let čistě na inzulinu (`NR-18-01`)                             |  **5 193** | Těsný odhad dětského T1D v NDR (v přísné kohortě **5 100**; v `0–18` sedí na ČENDU s odchylkou 0,07 %). **Nepřičítejte k 50 666 ani k 34 294** (děti jsou v obou číslech již zahrnuty).                                                                                                      |

Podrobný rozbor (citlivostní analýza, srovnání s `NR-18-02` a `OIS-14-41`) je v [`METHODOLOGY.md`](./METHODOLOGY.md#kolik-lidí-má-v-česku-cukrovku-1-typu-odhad-z-nr-04-77-vs-nr-18-01) a v 16zdrojové křížové validaci v [`GAPS.md`](./GAPS.md).

![66 tisíc nebo 34 tisíc? Proč se odhady T1D v Česku liší téměř dvojnásobně (2025)](./visualizations/svg/25-t1d-prevalence-definitions-2025.svg)

### Senzory a pumpy u dětí (0–19 let) a mladých dospělých (0–39 let)

Plošná úhrada senzorů začala v roce 2017, nejrychlejší nárůst přišel v letech 2018 a 2019. Dnes má vykázaný senzor téměř každé dítě léčené inzulinem:

- **Mládež 0–19 let (`NR-18-01`, n = 5 193 v roce 2025):** alespoň jeden hrazený senzor v roce mělo **98,6 %** dětí (v roce 2015 jen **11,6 %**) a inzulinovou pumpu **55,7 %** (2015: 24,3 %).
- **Širší kohorta 0–39 let (n = 15 980 v roce 2025):** senzor mělo **87,2 %** a pumpu **41,7 %** osob čistě na inzulinu.

_Jmenovatel:_ Příznak v NDR znamená alespoň jeden hrazený poukaz za kalendářní rok (ne nutně 365 dní nošení). Kohorta 0–39 let zahrnuje i část GDM a časného T2D bez tablet (`ATC A10B`), naopak nezahrnuje T1D s přidaným metforminem.

![Využívání CGM/FGM senzorů a inzulinových pump u mládeže 0–19 let (2010–2025)](./visualizations/svg/01-ndr-tech-adoption-15y.svg)

### Další zjištění a grafy (na rozkliknutí)

<details>
<summary><strong>1. Přechod z dětské do dospělé péče (14–25 let):</strong> rok bez hrazeného senzoru u mužů po 18. roce a uzavřená kohorta 2018–2025</summary>

Předání k dospělému diabetologovi kolem 18.–19. roku ukazuje v datech NDR (čistě inzulinová kohorta `NR-18-01`, průřez 2020–2024 + sledování 2021–2025) rozdíl mezi pohlavími v podílu uživatelů senzoru, kteří v dalším roce zůstávají v registru bez hrazeného senzoru; příčina z dat nevyplývá (senzory koupené za vlastní peníze registr neeviduje). **Pojišťovny přitom úhradu v 18 letech neukončují.**

- **Muži (14–25 let):** v průměru 2020–2024 mělo senzor **95,1 %** čtrnáctiletých a **71,9 %** pětadvacetiletých (v samotném roce 2025 už **87,8 %** mužů ve věku 20–29 let). Nižší podíl u 25letých odráží starší ročníky, které bez senzoru začínaly; podíl uživatelů senzoru zůstávajících v registru, kteří mají následující rok bez hrazeného senzoru, roste u mužů z **0,6 %** ve 14 letech přes **2,6 %** v 18 letech na **4,4 %** ve 25 letech (samoplátci v datech nejsou a příčina z dat nevyplývá).
- **Ženy (14–25 let):** častěji používají pumpu (**34,2–40,2 %** vs. 26,4–32,2 % u mužů) i senzor (96,0 % ve 14 letech, 76,9 % ve 25 letech) a v 19–25 letech mají nižší podíl roku bez hrazeného senzoru (**1,9–3,2 %**). Vyšší odchod žen z NDR ve 23–25 letech pravděpodobně odráží odeznění těhotenského diabetu po porodu (viz `METHODOLOGY.md`).
- **Uzavřená kohorta týchž osob (2018–2025):** v `t1d-ndr-transition-cohort` (sledování po `id_pacient` s pevným výchozím jmenovatelem) roste u 14letých z roku 2018 (`cohort_2018_age14`, n = 325) podíl pump z **26,2 %** na **47,4 %** ve 21 letech. Senzory dosahují **93,2 %** ve 20 letech a **89,8 %** ve 21 letech (muži 85,6 %, ženy 94,7 %).
- **Kohorta 16letých (`cohort_2018_age16`, n = 338):** do 23 let rostou senzory na **90,8 %** a pumpy na **49,7 %**. Růst odráží rozšiřování úhrad v letech 2018–2025, zatímco průřez 2020–2024 míchá starší ročníky i děti poprvé evidované v roce 2022; oba pohledy čtěte společně.

![Přechod z dětské do dospělé péče (14–25 let, ženy a muži čistě na inzulinu)](./visualizations/svg/06-transition-14-25.svg)

</details>

<details>
<summary><strong>2. Krajské rozdíly u dětských pump (40 až 70 %) a mapa 14 krajů podle ČSÚ / ESP 2013</strong></summary>

Podíl dětí 0–19 let s inzulinovou pumpou se v roce 2025 mezi 13 zveřejněnými kraji pohybuje zhruba od **40 do 70 %** (celá ČR 55,7 %; Karlovarský kraj je skrytý pod pravidlem `< 5`). Proč, data neříkají. Kraje s překrývajícími se 95% Wilsonovými intervaly spolehlivosti neřaďte do žebříčku.

![Krajské rozdíly v podílu inzulinových pump u mládeže 0–19 let (2025)](./visualizations/svg/02-ndr-regional-equity-2025.svg)

Po přepočtu na střední stav obyvatel **ČSÚ (`OBY02D`, 1. 7. 2025)** je podíl mládeže 0–19 let čistě na inzulinu ve všech 14 krajích vyrovnaný (**204–251 / 100 tis.**). Širší rozptyl u všech pacientů čistě na inzulinu (**441** až **755** na 100 tis. i po standardizaci **European Standard Population 2013**) tvoří hlavně dospělí nad 40 let s T2D na inzulinu a o T1D nevypovídá.

![Mapa 14 krajů ČR: mládež 0–19 let vs. standardizace ESP 2013 (2025)](./visualizations/svg/14-cz-map-youth-prevalence.svg)

</details>

<details>
<summary><strong>3. Technologie podle věku a pohlaví (2025):</strong> rtCGM vs. FGM, zlom ve 30 letech a pumpa se senzorem</summary>

- **Pohlaví a technologie:** chlapci a muži tvoří **54,5 %** mládeže 0–19 let (2 828 vs. 2 365 dívek, **45,5 %**) a 55,0 % pásma 0–39 let. Přesto ve všech pásmech do 60 let používají pumpy i rtCGM častěji ženy (u 20–29 let pumpa s rtCGM **45,2 %** vs. **33,4 %**).
- **Pumpa i průběžný senzor (`rtCGM`) ve stejném roce:** mělo je **54,4 %** mládeže 0–19 let (97,7 % dětí s pumpou) a **38,7 %** dvacátníků. Jde o hrubý odhad, ne přesný počet uzavřených smyček: část kombinací smyčku nepoužívá, na druhé straně v čísle chybí případné kombinace pumpy se senzorem vedeným v úhradové skupině `FGM` (`05.02.04.02`, např. komunitní otevřené smyčky typu AAPS; samotnou skupinu `05.02.04.02` [zákon č. 288/2025 Sb.](https://e-sbirka.gov.cz/sb/2025/288) definuje bez komerčního napojení na pumpu, zatímco schválené komerční smyčky v ČR používají senzory ze skupiny `05.02.05.01`, např. FreeStyle Libre 3 Plus či Dexcom).
- **Zlom ve 30 letech:** u dětí (68,2 % vs. 37,5 %) i dvacátníků (50,1 % vs. 41,1 %) převažuje `rtCGM`, od 30 let výše převažuje `FGM` (30–39 let: 40,9 % vs. **38,7 %** `rtCGM`). Součet `rtCGM` + `FGM` u dětí přesahuje 100 % kvůli přechodům mezi senzory během roku; od 40+ a zejména 60+ (n = 36 468) přibývá T2D na inzulinu.

![Technologie (rtCGM, FGM, pumpa + rtCGM, odhad AID) podle věkových pásem a pohlaví v roce 2025](./visualizations/svg/07-ndr-age-sex-aid-2025.svg)

**Ženy a muži v odhadu T1D:** v přísné kohortě jen na inzulinu (`n = 34 294`, rok 2025) je **19 363 mužů (56 %)** a **14 931 žen (44 %)**. Mužů je více ve všech věkových pásmech, nejvíce ve 40–59 letech.

![Ženy a muži s diabetem 1. typu podle věku (odhad, 2025)](./visualizations/svg/24-ndr-women-men-by-age-2025.svg)

</details>

<details>
<summary><strong>4. Rychlost nasazení po záchytu (2013–2025) a věk při prvním záznamu (0–39 let)</strong></summary>

U dětí 0–19 let při prvním výskytu v `NR-18-01` (po vstupním filtračním období 2010–2012) se nasazení technologií po roce 2019 zrychlilo:

- **Senzor v roce záchytu (`Y0`):** v roce 2025 ho dostalo **95,0 %** dětí (2015: 1,7 %) a v roce po záchytu (`Y+1`) už **98,5 %** (ročník 2024).
- **Pumpa:** v roce `Y0` vzrostla ze 2,1 % (2015) na **25,9 %** v roce 2025 (24,4 % rovnou s `rtCGM`) a v roce `Y+1` na **41,6 %** (ročník 2024).
- **Rok 2022 (n = 754):** v registru se poprvé objevilo o 148 dětí více než v roce 2021 (606) a o 214 více než v roce 2023 (540). Rok 2022 pravděpodobně zahrnuje i děti, které v tom roce nově vstoupily do českého veřejného zdravotního pojištění; registr důvod ani státní příslušnost neuvádí, z dat to ověřit nejde a rok 2022 proto nečtěte jako skok v nových onemocněních.

![Rychlost nasazení senzoru a pumpy v 1. roce záchytu mládeže 0–19 let (2013–2025)](./visualizations/svg/08-ndr-onset-speed-13y.svg)

- **Děti vs. dospělí (`t1d-ndr-onset-by-age`, 2015–2024):** po odfiltrování přechodného GDM (čistě inzulinová léčba v `Y0` i `Y+1`, což vyřadí ~80 % nových záznamů žen ve věku 20–39 let, převážně přechodný GDM) připadá do 40 let **60,0 %** prvních přetrvávajících záznamů v NDR na 0–19 let (vrchol 10–14 let: **177** dětí/rok) a **40,0 %** na 20–39 let (**88** případů/rok ve 25–29 letech; u dospělých nejde jen o T1D).
- **5leté dětské skupiny (`t1d-ndr-pediatric-age-bands`, 2025):** podíl pump klesá ze **73,7 %** u předškoláků (0–4 let) přes 61,2 % (5–9) a 58,0 % (10–14) na **50,5 %** u dospívajících (15–19 let).

![Věk při prvním záznamu v NDR čistě na inzulinu: děti i dospělí (2015–2024)](./visualizations/svg/10-onset-age-distribution.svg)

</details>

<details>
<summary><strong>5. Diabetická ketoacidóza (E10.1), úhrady 7 pojišťoven (2,68 mld. Kč) a odbornosti péče (NR-04-79)</strong></summary>

- **4znakové akutní hospitalizace (`NR-04-40`, 2010–2025):** hospitalizací s kómatem `E10.0` ubylo z 867 na **118** a s mnohočetnými komplikacemi `E10.7` ze 2 757 na **280** (část poklesu nejspíš vysvětluje přesnější kódování nad 60 let; v roce 2010 připadalo 46,5 % případů `E10.0` na 60+). Hospitalizací s ketoacidózou (`E10.1`, DKA) naopak přibylo ze 771 na **971** v roce 2025 (z toho **395** u 0–19 let); jejich podíl na akutních `E10` vzrostl z 6,3 % na 27,8 % hlavně poklesem ostatních kategorií. Ketoacidóza s kómatem se kóduje jako `E10.0`, takže `E10.1` nezahrnuje všechny DKA a oba trendy je lepší číst spolu.
- **Roční úhrady 7 pojišťoven (`NR-04-30`, 2021–2025):** nominální výdaje na pomůcky skupiny 05 (včetně T2D u proužků, glukometrů a části senzorů) vzrostly za čtyři roky o **48,3 %** z 1,81 na **2,68 mld. Kč** v běžných cenách (bez očištění o inflaci). Senzory CGM/FGM tvoří **1,48 mld. Kč** (55,0 %), sety k pumpám 372,6 mil. Kč (+43,7 % proti roku 2022), pumpy 313,4 mil. Kč (3 643 vykázaných hadičkových i ročně účtovaných náplasťových pump) a proužky klesly proti roku 2021 o 12,3 %.
- **Srovnatelnost setů a podíly pojišťoven (2025):** růst setů je uvedený až od roku 2022, protože v roce 2021 se část setů vykazovala paušály (60,2 mil. Kč v `other_diabetes`). Podíly úhrad: VZP ČR 62,7 %, ZPMV ČR 11,3 %, ČPZP 9,8 %, OZP 6,1 %, VoZP 5,7 %, RBP 3,1 %, ZPŠ 1,4 %. VZP má na úhradách za rok 2025 vyšší podíl (62,7 %) než na průměrném počtu pojištěnců za rok 2024 (56,7 % dle [hodnocení Ministerstva zdravotnictví](https://mzd.gov.cz/wp-content/uploads/2024/06/vz2024_hodnoceni.pdf)); příčina z dat nevyplývá, protože skupina 05 zahrnuje i lidi s cukrovkou 2. typu (proužky, glukometry, část senzorů) a složení pojištěnců se mezi pojišťovnami liší.
- **Zlom v roce 2026:** [zákon č. 288/2025 Sb.](https://e-sbirka.gov.cz/sb/2025/288) od roku 2026 rozšiřuje úhrady senzorů i na dospělé s T2D (za podmínek své přílohy), takže rok 2026 nepůjde s rokem 2025 srovnávat 1:1.

![Roční úhrady 7 pojišťoven za diabetologické pomůcky sk. 05 (2021–2025)](./visualizations/svg/13-insurers-device-spend-5y.svg)

- **Pacienti s hlavní diagnózou `E10` podle smluvní odbornosti (`NR-04-79`, 2010–2025):** řada 30 odborností očištěná o duplicity (`t1d-patients-by-specialty`, názvy dle [vyhl. č. 134/1998 Sb.](https://e-sbirka.gov.cz/sb/1998/134) / číselníku VZP `ODBORN` se zkráceným skupinovým členěním pro grafy přiřazeným repozitářem; napříč obory nesčítat; chybějící kombinace rok–odbornost znamená 0 pacientů pod hlavní `E10` nebo neaktivní kód v `ODBORN` v daném roce). V roce 2025 vykázala diabetologie (`103`) **53 353** pacientů, oční (`705`) **15 484**, interna (`101`) **10 539**, všeobecní praktici (`001`) **6 997**, neurologie (`209`) **1 572**, ambulantní pediatrie (`301`) **1 234** a nefrologie (`108`) **418**; přímo pod hlavní dg. `E10` vykázali kliničtí farmaceuti (`006`) **220**, nutriční terapeuti (`916`) **91** a kliničtí psychologové (`901`) **26** osob (dolní mez: psychologická a oční péče se často vykazuje pod jinou hlavní diagnózou).

![Unikátní pacienti s hlavní diagnózou E10 podle odbornosti a 16letý vývoj (2010–2025)](./visualizations/svg/23-e10-patients-by-specialty.svg)

</details>

Všech **28 vektorových grafů** (`.svg` + Vega-Lite `.vl.json`) najdete v [`visualizations/README.md`](./visualizations/README.md) a interaktivně na [webovém portálu](https://data.sjednickou.cz/) s exportem PNG na jedno kliknutí.

## AI asistenti

Pro jazykové modely je připravený strojový souhrn **`llms.txt`** ([`docs/llms.txt`](./docs/llms.txt), publikovaný na `https://data.sjednickou.cz/llms.txt`): všech 48 tabulek, ověřená hlavní čísla, metodická pravidla a přímé odkazy na Parquet, JSON, DCAT a `SHA256SUMS`.

Veřejný MCP server pro AI asistenty vznikne, pokud o něj bude zájem. Stačí se ozvat v [#17](https://github.com/SheVyY/t1d-cz-data/issues/17).

## Repozitář, 48 tabulek a dokumentace

| Složka                                                                                      | Obsah                                                                                                                                             | Pro koho                  |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| [`data/excel/`](./data/README.md)                                                           | 2 hotové Excel sešity se slovníčkem sloupců: **Přehled (20 listů)** a **Komplet (51 listů)**; přehled začíná listem „Co hradí pojišťovna“ k tisku | Lékaři, novináři, rodiny  |
| [`reports/`](./reports/README.md)                                                           | Textový souhrn (`cz-t1d-overview.md`) a měsíční změny VZP                                                                                         | Čtenáři bez programování  |
| [`visualizations/`](./visualizations/README.md)                                             | Všech 28 vektorových grafů `.svg` a specifikací Vega-Lite                                                                                         | Články, prezentace, tisk  |
| [`data/parquet/`](./data/README.md) a [`examples/`](./examples/README.md)                   | 48 tabulek v Apache Parquet / CSV + skripty pro DuckDB, Python a R                                                                                | Datoví analytici a výzkum |
| [`docs/`](./docs/README.md)                                                                 | Zdrojové soubory 4stránkového [webového portálu](https://data.sjednickou.cz/) a [`llms.txt`](./docs/llms.txt)                                     | Úpravy webu a AI agenti   |
| [`src/`](./src/README.md), [`scripts/`](./scripts/README.md), [`tests/`](./tests/README.md) | Streamovací zpracování v Node 26 a sada automatických testů rozdělená podle oblastí                                                               | Vývojáři                  |

_Tip k CSV:_ pro zachování datových typů a úvodních nul (`vzp_code`, `document_type`, `procedure_code`) použijte výchozí formát Apache Parquet, nebo tyto sloupce v CSV načtěte jako text.

**Dokumentace:** [`docs/pro-lekare.md`](./docs/pro-lekare.md) (klinický rozcestník) · [`docs/pro-novinare.md`](./docs/pro-novinare.md) (tahák pro média) · [`GLOSSARY.md`](./GLOSSARY.md) (slovníček) · [`DATA_CARD.md`](./DATA_CARD.md) (vhodné a zakázané použití, `< 5` SDC) · [`METHODOLOGY.md`](./METHODOLOGY.md) (pravidla a kohorty) · [`SOURCES.md`](./SOURCES.md) (mapa zdrojů) · [`GAPS.md`](./GAPS.md) (co v datech chybí a křížová validace) · [`LEGAL.md`](./LEGAL.md) (zákony č. [372/2011](https://e-sbirka.gov.cz/sb/2011/372), [110/2019](https://e-sbirka.gov.cz/sb/2019/110), [106/1999](https://e-sbirka.gov.cz/sb/1999/106), [48/1997](https://e-sbirka.gov.cz/sb/1997/48), [288/2025](https://e-sbirka.gov.cz/sb/2025/288) Sb. a [GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/oj)) · [`DATA_CHANGELOG.md`](./DATA_CHANGELOG.md) · [`CHANGELOG.md`](./CHANGELOG.md) · [`CONTRIBUTING.md`](./CONTRIBUTING.md) · [`SECURITY.md`](./SECURITY.md).

<details>
<summary><strong>Kompletní seznam 48 datových sad, otevřené standardy a lokální spuštění (Node 26)</strong></summary>

### Zpracované tabulky (`data/processed/`, `data/parquet/`, `data/excel/`)

| Datová sada                                                                       | Pokrytí               | Zdroj                                                                                                                                                                           | Obsah                                                                                                                                                                                                                                                                                                                                 |
| --------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `t1d-ndr-trends`                                                                  | 2010–2025             | [ÚZIS NR-18-01](https://www.nzip.cz/data/1768-diabetes-mellitus-epidemiologie-otevrena-data) (16 mil. osoboroků)                                                                | 16 ročníků celostátního vývoje využívání CGM/FGM a pump (`youth_0_19_insulin_only`, `youth_0_19`, `insulin_only_0_39`, `insulin_only_all`, `all_dm`).                                                                                                                                                                                 |
| `t1d-ndr-strict-insulin-only`                                                     | 2010–2025             | ÚZIS NR-18-01                                                                                                                                                                   | Přísná kohorta jen na inzulinu (odhad T1D z historie léčby bez `A10B`/`A10AE5*` od roku 2010, start inzulinu do 1 roku) v pásmech `all`, `0-19`, `20-39`, `40-59`, `60+` × pohlaví (`< 5` SDC, sloupec `prior_history_years`).                                                                                                        |
| `t1d-ndr-adjunct-therapy`                                                         | 2015–2025             | ÚZIS NR-18-01                                                                                                                                                                   | Longitudinální přídatná léčba (metformin, SGLT2i, GLP-1 RA, ostatní `A10B`) u původně čistě inzulinových pacientů podle věkového pásma (`all`, `0-19` až `60+`, vč. kódů ATC před rokem 2017 `A10BX*` a fixních kombinací `A10BD*`/`A10AE5*`, `< 5` SDC).                                                                             |
| `t1d-ndr-mortality-smr`                                                           | 2015–2025             | ÚZIS NR-18-01 + [ČSÚ OBY04BCR](https://data.csu.gov.cz/opendata/sady/OBY04BCR/distribuce/csv)                                                                                   | Poměr celkové úmrtnosti standardizovaný podle věku a pohlaví (`SMR = O/E`, 95% Byar CI) přísné kohorty jen na inzulinu vůči úmrtnostním tabulkám ČSÚ (`all`, `0-39`, `40-59`, `60+` × pohlaví, `< 5` SDC).                                                                                                                            |
| `t1d-ndr-by-region`                                                               | 2010–2025             | ÚZIS NR-18-01                                                                                                                                                                   | Krajský vývoj po 14 krajích + `CZ099` pro 4 T1D/inzulinové kohorty bez `all_dm`, s ochranou `< 5`.                                                                                                                                                                                                                                    |
| `t1d-ndr-transition`, `-transition-cohort`                                        | 2020–2024 / 2018–2025 | ÚZIS NR-18-01                                                                                                                                                                   | Přechod 14–25 let (průřez i dvě uzavřené kohorty 14→21 a 16→23 let po `id_pacient` s pevným výchozím jmenovatelem a 95% Wilsonovými CI).                                                                                                                                                                                              |
| `t1d-ndr-by-district`                                                             | 2025                  | ÚZIS NR-18-01                                                                                                                                                                   | Využívání technologií po 77 okresech ČR (`LAU-1`) s 95% Wilsonovými CI a plnou `< 5` ochranou soukromí.                                                                                                                                                                                                                               |
| `t1d-ndr-age-sex-tech`                                                            | 2018–2025             | ÚZIS NR-18-01                                                                                                                                                                   | Věková pásma (`0-19` až `60+`) × pohlaví v čistě inzulinové kohortě: `rtCGM`, `FGM`, pumpa a odhad AID (`< 5` SDC).                                                                                                                                                                                                                   |
| `t1d-ndr-onset-adoption`, `t1d-ndr-onset-by-age`                                  | 2013–2025 / 2015–2024 | ÚZIS NR-18-01                                                                                                                                                                   | Rychlost nasazení senzoru a pumpy v 1. roce záchytu dětí 0–19 let a věkové rozdělení počtů nových případů 0–59 let (`Y0+Y+1` filtr GDM).                                                                                                                                                                                              |
| `t1d-ndr-onset-rates-by-age-sex`                                                  | 2015–2024             | ÚZIS NR-18-01 + [ČSÚ OBY02D](https://data.csu.gov.cz/opendata/sady/OBY02D/distribuce/csv)                                                                                       | Roční počty nových případů čistě na inzulinu a zástupná míra na 100 000 obyvatel ČR (95% Byar CI) podle 5letých věkových pásem `0-4` až `55-59` a pohlaví (`< 5` SDC).                                                                                                                                                                |
| `t1d-ndr-pediatric-age-bands`                                                     | 2015–2025             | ÚZIS NR-18-01                                                                                                                                                                   | Dětské členění 0–19 let po 5letých pásmech (`0-4`, `5-9`, `10-14`, `15-19`) × pohlaví (`< 5` SDC).                                                                                                                                                                                                                                    |
| `t1d-ndr-trends-by-sex`, `t1d-ndr-by-region-sex`, `t1d-ndr-onset-adoption-by-sex` | 2010–2025 / 2013–2025 | ÚZIS NR-18-01                                                                                                                                                                   | Celostátní řada (včetně úmrtí), kraje a nové případy 0–19 let rozdělené na ženy a muže (`sex`: `all`, `male`, `female`). Řádky `all` jsou totožné s původními tabulkami; ženy a muži se skrývají po dvojici, mimo jiné když je počet za obě pohlaví 1 až 9 (`< 5` SDC napříč tabulkami, viz `METHODOLOGY.md`).                        |
| `t1d-devices-e10`, `-by-age`, `-quarterly`                                        | 2024–2026             | [ÚZIS NR-04-82](https://datanzis.uzis.gov.cz/data/NR-04-NRHZS/NR-04-82/) + VZP 2024–2026                                                                                        | Unikátní pojištěnci podle 7místného kódu VZP, věku, čtvrtletí (`2024 Q1–2026 Q2`) i explicitní `E10`.                                                                                                                                                                                                                                 |
| `t1d-devices-by-insurer`                                                          | 2021–2025             | [ÚZIS NR-04-30](https://www.nzip.cz/data/2216-zdravotnicke-prostredky-kod-mesic-pojistovna-otevrena-data) (2,63 mil. řádků)                                                     | Roční úhrady v Kč (`uhrada_ZP`) a balení pomůcek sk. 05 napříč všemi 7 pojišťovnami (`111`, `201–213`): 1,81 → 2,68 mld. Kč.                                                                                                                                                                                                          |
| `t1d-devices-monthly`                                                             | 2021–2026             | [ÚZIS NR-04-30](https://www.nzip.cz/data/2216-zdravotnicke-prostredky-kod-mesic-pojistovna-otevrena-data) + [NR-04-68](https://datanzis.uzis.gov.cz/data/NR-04-NRHZS/NR-04-68/) | Měsíční sezónnost a legislativní zlomy objemů balení a úhrad pomůcek sk. 05 odděleně pro všechny diagnózy (`all_diagnoses_nr0430`, 2021–2025) a explicitní `E10` pumpy/CGM (`e10_nr0468`, 2025–2026, `< 5` SDC).                                                                                                                      |
| `t1d-insulins-e10`, `-by-age`, `-products-by-age`                                 | 2024–2026             | [ÚZIS NR-04-80](https://datanzis.uzis.gov.cz/data/NR-04-NRHZS/NR-04-80/)                                                                                                        | Unikátní pojištěnci pro inzuliny (`ATC A10A`) a glukagon (`H04AA01`) včetně Baqsimi vs. GlucaGen a ultrarychlých inzulinů podle věku.                                                                                                                                                                                                 |
| `t1d-hospitalizations-e10`                                                        | 1994–2024             | [ÚZIS NR-05-01](https://www.nzip.cz/data/2521-hospitalizacni-pripady-dlouhodoba-casova-rada-otevrena-data) (11,3 mil. řádků)                                                    | 31 ročníků hospitalizačních případů pro hlavní diagnózu `E10` (pohlaví s `< 5` SDC, neodkladná/plánovaná přijetí, operace, úmrtí).                                                                                                                                                                                                    |
| `t1d-hospitalizations-by-region`, `-by-age`                                       | 2010–2024 / 2015–2024 | ÚZIS NR-05-01                                                                                                                                                                   | Krajský přehled hospitalizací `E10` po 14 krajích + `CZ099` a 5letá věková pásma.                                                                                                                                                                                                                                                     |
| `t1d-hospitalizations-e10-subcodes`, `t1d-pregnancy-hospitalizations-o24`         | 2010–2025             | [ÚZIS NR-04-40](https://www.nzip.cz/data/1952-hospitalizacni-pripady-akutni-pece-ctyrznakove-diagnozy-otevrena-data) (6,9 mil. řádků)                                           | 16 ročníků 4znakových akutních hospitalizací `E10.0–E10.9` (DKA `E10.1`, kóma `E10.0`, komplikace `E10.2–E10.8`, bez komplikací `E10.9`) a těhotenských hospitalizací `O24.0–O24.9` (pregestační diabetes léčený inzulinem `O24.0` vs. GDM `O24.4`, `< 5` SDC).                                                                       |
| `t1d-hospitalizations-intensive-care`                                             | 2010–2025             | [ÚZIS NR-23-01](https://www.nzip.cz/data/2225-hospitalizacni-pripady-akutni-intezivni-pece-otevrena-data)                                                                       | Hospitalizační případy s hlavní diagnózou `E10` s alespoň 1 dnem na JIP nebo ARO, ošetřovací dny (JIP, ARO, dětská pracoviště) a průměrný pobyt podle 4 věkových pásem (`< 5` SDC).                                                                                                                                                   |
| `t1d-hospitalizations-length-of-stay`                                             | 2010–2025             | [ÚZIS NR-04-09](https://www.nzip.cz/data/1752-hospitalizacni-pripady-akutni-pece-typ-zz-otevrena-data) (fakultní a ostatní nemocnice)                                           | Akutní hospitalizační případy `E10`, ošetřovací dny na standardním lůžku a na JIP a průměrná délka pobytu podle typu nemocnice (všechna, fakultní, ostatní zařízení) a 4 věkových pásem (`< 5` SDC).                                                                                                                                  |
| `t1d-procedures-e10`, `t1d-procedures-by-specialty`                               | 2021–2025             | [ÚZIS NR-04-77](https://datanzis.uzis.gov.cz/data/NR-04-NRHZS/NR-04-77/) + [NR-04-78](https://datanzis.uzis.gov.cz/data/NR-04-NRHZS/NR-04-78/)                                  | Hlavní výkony odb. 103, sesterské 911 (`06130`, `06131`, `06145`), VZP kódy `13111`–`13114`, `13117`–`13119`, top 20 laboratorních kódů a členění `E10` podle 14 odborností dle [vyhl. č. 134/1998 Sb.](https://e-sbirka.gov.cz/sb/1998/134).                                                                                         |
| `t1d-patients-by-specialty`                                                       | 2010–2025             | [ÚZIS NR-04-79](https://datanzis.uzis.gov.cz/data/NR-04-NRHZS/NR-04-79/) (živá sada + archivy 2010–2020)                                                                        | 16 ročníků unikátních pacientů očištěných o duplicity s hlavní diagnózou `E10` napříč 30 odbornostmi dle [vyhl. č. 134/1998 Sb.](https://e-sbirka.gov.cz/sb/1998/134) / VZP `ODBORN` (skupinové štítky přiřazuje repozitář; chybějící kombinace rok–odbornost znamená 0 pacientů pod `E10` nebo neaktivní kód v `ODBORN`; `< 5` SDC). |
| `t1d-diabetes-types-overview`                                                     | 2021–2025             | ÚZIS NR-04-77 + NR-05-01                                                                                                                                                        | Srovnání všech 7 kategorií diabetu v MKN-10 (`E10`–`E14`, `O24`, `P70`) ve výkonech i hospitalizacích (`< 5` SDC).                                                                                                                                                                                                                    |
| `t1d-clinics-by-region`, `-by-district`, `-sites`                                 | měsíčně               | [ÚZIS NR-01-06](https://datanzis.uzis.gov.cz/data/NR-01-NRPZS/NR-01-06/)                                                                                                        | 814 registrovaných pracovišť (806 dospělých, 28 s dětskou diabetologií, 20 smíšených) po 14 krajích i 77 okresech a 593 pracovišť právnických osob a nemocnic (`t1d-clinics-sites`).                                                                                                                                                  |
| `t1d-cds-networks-by-region`                                                      | měsíčně               | [ÚZIS NR-01-06](https://datanzis.uzis.gov.cz/data/NR-01-NRPZS/NR-01-06/) + seznamy ČDS ČLS JEP (`diab.cz`)                                                                      | Krajské pokrytí 5 garantovaných sítí ČDS (20 dospělých a 6 dětských VSPC center, 45 podiatrických ambulancí, 46 edukačních pracovišť, 29 psychologů v síti ČDS, tzv. „pevných bodů“, a 11 diabetologických ambulancí s nutričním terapeutem) spárovaných s NRPZS bez osobních údajů.                                                  |
| `t1d-regional-rates-esp2013`, `t1d-district-rates`                                | 2010–2025             | [ČSÚ OBY02D](https://data.csu.gov.cz/opendata/sady/OBY02D/distribuce/csv) + ÚZIS NDR                                                                                            | Hrubé míry na 100 000 obyvatel (95% Byar CI) a přímá věková standardizace **ESP 2013** (18 pásem, 95% Fay-Feuer CI) pro 14 krajů (2010–2025) a 77 okresů (nejnovější ročník, `< 5` SDC).                                                                                                                                              |
| `t1d-device-commuting-by-district`                                                | 2021–2025             | [ÚZIS NR-04-46](https://datanzis.uzis.gov.cz/data/NR-04-NRHZS/NR-04-46/) + VZP PZT                                                                                              | Předepsání CGM senzorů a inzulinových pump mimo okres nebo kraj bydliště pacienta napříč všemi 77 okresy ČR (v roce 2025 bylo 40,3 % balení senzorů a 54,9 % pump předepsáno v jiném okrese, než kde pacient bydlí; jde o podíl balení, ne lidí, a týká se všech diagnóz).                                                            |
| `t1d-device-prescribing-by-region`, `-by-site-type`                               | 2025–2026             | [ÚZIS NR-04-68](https://datanzis.uzis.gov.cz/data/NR-04-NRHZS/NR-04-68/) + NRPZS + seznam center ČDS                                                                            | Osoboměsíce, množství a úhrada pump a CGM u `E10` podle kraje předepisujícího a podle typu pracoviště (centra ČDS, diabetologie, pediatrie, ostatní), s ochranou `< 5`.                                                                                                                                                               |
| `sukl-insulin-dispensing-by-region`, `sukl-glucagon-dispensing-by-region`         | 2018–2026             | [SÚKL eRecept výdej](https://opendata.sukl.gov.cz/katalog-otevrenych-dat) + číselník DLP                                                                                        | Vydaná balení inzulinu (podle skupiny a obalu, po měsících) a glukagonu (podle formy, po letech) ve 14 krajích. Počítají se balení, ne lidé, a inzulin používají lidé s každým typem diabetu. Součty `1–4` jsou skryté.                                                                                                               |
| `vzp-diabetes-devices`, `vzp-reimbursement-changelog`                             | měsíčně               | [VZP ČR PZT](https://www.vzp.cz/poskytovatele/ciselniky/zdravotnicke-prostredky) (skupina 05)                                                                                   | Aktuální úhrady (`UHR1`/`UHR2`), doplatky, RL (`LIM1 = Z`), užitná doba (`UDO`), roční limity ÚHS 2026 a měsíční historie změn.                                                                                                                                                                                                       |

### Strojové standardy a ověření integrity

- **Frictionless Data Package v2:** [`data/datapackage.json`](./data/datapackage.json)
- **Český NKOD / DIA (`DCAT-AP-CZ 2026-09-23` LKOD):** [`data/catalog.dcat.jsonld`](./data/catalog.dcat.jsonld) + `data/dcat/*.jsonld`
- **W3C CSVW, Codebook a číselníky:** `data/processed/*.csv-metadata.json`, [`codebook.csv`](./data/processed/codebook.csv), [`codelists.csv`](./data/processed/codelists.csv)
- **Kontrolní součty (`SHA-256`):** [`data/SHA256SUMS`](./data/SHA256SUMS) (255 souborů, ověření: `(cd data && shasum -a 256 -c SHA256SUMS)`)

### Lokální spuštění (Node 26 LTS)

Pro samotné automatizované zpracování vyžaduje repozitář **Node 26.x** (`.nvmrc` / `.node-version` nebo `.devcontainer/` pro VS Code / GitHub Codespaces), který nativně spouští TypeScript a obsahuje `node:sqlite` i `node:test` bez bundleru a bez nativní C++ kompilace. Surová stažená data zůstávají lokálně ve složce `.local/`.

```bash
pnpm install
pnpm validate          # automatické testy + spodní hranice pokrytí + tsc + prettier
pnpm probe:sources     # lehká HEAD kontrola změn zdrojů ÚZIS a VZP (~10 KB, 0 MB stažených dat)
pnpm verify:sources    # živé obsahové ověření citovaných českých zákonů (e-sbirka.cz API) a GDPR
pnpm refresh           # šetrné stažení změněných zdrojů, sestavení SQLite/CSV/Parquet/Excel/DCAT/SVG + reporty
pnpm diff:vzp          # porovnání aktuální a předchozí měsíční verze číselníku VZP (skupina 05)
pnpm export:standards  # přegenerování Frictionless, CSVW, DCAT-AP-CZ, Parquet, Excel a SHA256SUMS
pnpm render:charts     # přegenerování 28 přístupných SVG grafů z Vega-Lite specifikací
```

</details>

## Pro lékaře, novináře a odběratele dat

- **Pro lékaře a výzkumníky na jednu stránku:** [`docs/pro-lekare.md`](./docs/pro-lekare.md) (mapa klinických otázek na Excel listy a grafy, 6 biostatistických omezení a citace do přednášek či publikací).
- **Pro novináře na jednu stránku:** [`docs/pro-novinare.md`](./docs/pro-novinare.md) (5 nejčastějších chyb při čtení českých dat, krátká citace do médií a ověřené kontakty).
- **Kdo data používá:** web **[Život s jedničkou](https://sjednickou.cz)** z tohoto repozitáře s kontrolou `SHA256SUMS` přebírá trendy NDR, odhady T1D, přechod 14–25 let, hospitalizace, výkony a odbornosti, mapu pracovišť a sítí ČDS, dojíždění i úhrady VZP (strojově hlídaný seznam souborů a polí je ve [stabilním kontraktu v `CONTRIBUTING.md`](./CONTRIBUTING.md#stabilní-kontrakt-pro-externí-odběratele-dat)). Používáte data v článku, diplomové práci nebo aplikaci? Dejte vědět v [Issues](https://github.com/SheVyY/t1d-cz-data/issues).

## Jak se data hlídají

Zdroje mění data bez ohlášení. Repozitář to pozná sám, ale bez člověka nic nezmění.

| Kdy              | Co se stane samo                                                                                                                               |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Každých 6 hodin  | Krátká kontrola zjistí, jestli ÚZIS, ČSÚ, VZP nebo SÚKL něco změnily. Když ano, přepočítá tabulky a otevře návrh změn se souhrnem, co se liší. |
| 1. den v měsíci  | Všechny živé zdroje se stáhnou znovu, kdyby zdroj opravil soubor tak, že to běžná kontrola nepozná.                                            |
| Každé pondělí    | Znovu se přečtou citované zákony a stránky pojišťoven. Nové znění otevře úkol.                                                                 |
| Každý den        | Hlídání ověří, že kontroly i měsíční plná obnova opravdu běží. Když se zastaví, otevře úkol.                                                   |
| Když něco nesedí | Nový soubor, nedostupný zdroj, chyba nebo nedokončený běh otevře úkol. Úkol se sám zavře, až zase všechno odpovídá.                            |

**Co potřebuje člověka:** schválit návrh změn, rozhodnout o novém souboru ze zdroje a v lednu přepsat přehled fondů prevence 7 pojišťoven ([postup](./data/README.md#lednová-revize)).

**Když se nikdo nestará:** nic se samo nezveřejní. Data zůstanou ve stavu poslední kontroly (datum u každého zdroje je v [`provenance.json`](./data/processed/provenance.json)) a otevřené úkoly ukazují, co čeká. Zdroje jsou veřejné a kód i data mají otevřenou licenci, takže repozitář může převzít kdokoli a spustit `pnpm refresh`. Podrobně v [`SOURCES.md`, část 4](./SOURCES.md#4-co-se-stane-když-zdroj-změní-data).

## O projektu a upozornění

Projekt vznikl, protože veřejná data ÚZIS ČR, ČSÚ, VZP ČR a SÚKL jsou rozptýlená v různých registrech s vlastní metodikou. Jde o **nezávislou komunitní iniciativu**, nikoli oficiální výstup ÚZIS ČR, ČSÚ, VZP ČR ani SÚKL. Výpočty i citace zákonů jsou automaticky ověřené, **interpretace však zatím neprošly formální odbornou recenzí**.

- **Závazné zdroje:** přednost mají vždy primární registry ÚZIS ČR, ČSÚ, VZP ČR a SÚKL; data i skripty jsou poskytovány bez záruky bezchybnosti (CC BY 4.0 / MIT).
- **Nejde o lékařskou ani úhradovou radu:** léčbu, výběr pomůcek i nárok na úhradu vždy řešte se svým diabetologem a zdravotní pojišťovnou.
- **Spolupráce:** opravy, připomínky a návrhy vítáme v [Issues](https://github.com/SheVyY/t1d-cz-data/issues), [Diskusích](https://github.com/SheVyY/t1d-cz-data/discussions) a podle [`CONTRIBUTING.md`](./CONTRIBUTING.md).

## Financování a nezávislost

Projekt je komunitní a nezávislý. Nepřijímá peníze, sponzoring ani zadání od výrobců a distributorů inzulinu, senzorů a pump, farmaceutických firem, lékáren, prodejců zdravotnických prostředků ani zdravotních pojišťoven (tato data pojišťovny mezi sebou srovnávají). **Jiné finanční příspěvky zatím také nepřijímá.** Provoz webu stojí jen doménu.

Kdyby je projekt někdy přijímat začal, platí tato pravidla:

- **Jen od jednotlivců a jen na údržbu:** přes veřejný kanál uvedený v této sekci, výhradně na aktualizaci a kontrolu dat, opravy chyb a odpovědi na připomínky.
- **Bez protislužby:** přispěvatelé nemají vliv na obsah, výběr dat ani pořadí práce a nedostávají nic na oplátku. Příspěvek od vyloučené strany se vrací.
- **Veřejné vyúčtování:** jednou ročně projekt zveřejní, kolik přišlo, na co to šlo, jak se peníze rozdělily mezi lidi, kteří se na údržbě podílejí, a co se vrátilo. Jména přispěvatelů neuvádí.

Přispět jde už teď, a bez peněz: oprava, připomínka, kontrola výpočtu nebo tip na nový zdroj. Jak na to, popisuje [`CONTRIBUTING.md`](./CONTRIBUTING.md).

## Přístupnost

Webový přehled [`data.sjednickou.cz`](https://data.sjednickou.cz/) cílí na WCAG 2.2 AA (kontrast v obou motivech, klávesnicová navigace, textové alternativy a tabulky v CSV/Excelu ke každému z 28 grafů; interaktivní grafy Vega-Lite mají jako záložní vrstvu statické SVG a přímé stažení dat). Narazíte-li na bariéru přístupnosti, napište prosím na `data@sjednickou.cz` nebo otevřete [Issue](https://github.com/SheVyY/t1d-cz-data/issues).

## Licence a citace

Autorská dokumentace, reporty, grafy a přidané klasifikace v `data/*` jsou pod **[CC BY 4.0](./data/LICENSE.md)** (po vydání `v1.0.0` v Issue #19 zrcadlené v archivu Zenodo s trvalým DOI); kód (`src/`, `scripts/`, `tests/`, `examples/`, `docs/`) pod **[MIT](./LICENSE)**. Primární statistiky ÚZIS ČR a úhradové údaje VZP/SÚKL zůstávají veřejnými fakty (podrobnosti v [`LEGAL.md`](./LEGAL.md)). Strojová citace je v [`CITATION.cff`](./CITATION.cff) a [`.zenodo.json`](./.zenodo.json).

- **Krátký zdroj pod graf do médií:** `Zdroj: ÚZIS ČR / ČSÚ / VZP ČR / SÚKL, zpracování t1d-cz-data (data.sjednickou.cz), CC BY 4.0.`

<details>
<summary>Akademické citace (ČSN ISO 690, APA 7, Vancouver, BibTeX)</summary>

- **ČSN ISO 690:** HOZÁK, Sebastian. _t1d-cz-data: Otevřená data o diabetu 1. typu v Česku_ [datová sada]. Verze 1.0.0. 2026 [cit. RRRR-MM-DD]. Portál: https://data.sjednickou.cz/ (repozitář: https://github.com/SheVyY/t1d-cz-data). Zpracováno z otevřených dat ÚZIS ČR (NDR NR-18-01, NRHZS NR-04-82/80/79/77/78/68/46/40/30/09, NRHOSP NR-05-01, NRIP NR-23-01, NRPZS NR-01-06), ČSÚ (OBY02D, OBY04BCR), VZP ČR (PZT sk. 05) a SÚKL (eRecept výdej, DLP).
- **APA 7:** Hozák, S. (2026). _t1d-cz-data: Otevřená data o diabetu 1. typu v Česku_ (verze 1.0.0) [datová sada]. https://data.sjednickou.cz/ (zpracováno z otevřených registrů ÚZIS ČR, ČSÚ, VZP ČR a SÚKL; CC BY 4.0).
- **Vancouver / ICMJE:** Hozák S. t1d-cz-data: Otevřená data o diabetu 1. typu v Česku [datová sada]. Verze 1.0.0. 2026 [cit. RRRR-MM-DD]. Dostupné z: https://data.sjednickou.cz/ (zpracováno z otevřených registrů ÚZIS ČR, ČSÚ, VZP ČR a SÚKL; CC BY 4.0).

_V odborné práci vždy uveďte také konkrétní primární sadu ÚZIS ČR, ČSÚ, VZP ČR nebo SÚKL včetně data změny z `data/processed/provenance.json`._

```bibtex
@misc{hozak_t1d_cz_data_2026,
  author       = {Hozák, Sebastian},
  title        = {{t1d-cz-data}: Otevřená data o diabetu 1. typu v Česku},
  year         = {2026},
  howpublished = {Datový portál: \url{https://data.sjednickou.cz/}, repozitář: \url{https://github.com/SheVyY/t1d-cz-data}},
  note         = {Verze 1.0.0; zpracováno z otevřených dat ÚZIS ČR (NR-18-01, NR-04-82, NR-04-80, NR-04-79, NR-04-77, NR-04-78, NR-04-68, NR-04-46, NR-04-40, NR-04-30, NR-04-09, NR-05-01, NR-23-01, NR-01-06), ČSÚ (OBY02D, OBY04BCR), VZP ČR (PZT sk. 05) a SÚKL (eRecept/DLP). CC BY 4.0.}
}

@dataset{hozak_t1d_cz_data_2026_biblatex,
  author       = {Hozák, Sebastian},
  title        = {t1d-cz-data: Otevřená data o diabetu 1. typu v Česku},
  version      = {1.0.0},
  date         = {2026-12-08},
  publisher    = {GitHub},
  url          = {https://data.sjednickou.cz/},
  note         = {Zdrojový repozitář: https://github.com/SheVyY/t1d-cz-data. Zpracováno z otevřených dat ÚZIS ČR (NR-18-01, NR-04-82, NR-04-80, NR-04-79, NR-04-77, NR-04-78, NR-04-68, NR-04-46, NR-04-40, NR-04-30, NR-04-09, NR-05-01, NR-23-01, NR-01-06), ČSÚ (OBY02D, OBY04BCR), VZP ČR (PZT sk. 05) a SÚKL (eRecept/DLP). CC BY 4.0.}
}
```

</details>
