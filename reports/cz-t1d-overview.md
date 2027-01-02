# Diabetes 1. typu v Česku: přehled z otevřených dat

Vygenerováno automaticky: **2027-01-01** · Licence zpracování: **CC BY 4.0** (primární zdroje: ÚZIS ČR, ČSÚ, VZP ČR a SÚKL) · [Pro lékaře](../docs/pro-lekare.md) · [Metodika](../METHODOLOGY.md).

Nezávislé komunitní zpracování z 143,10 mil. vstupních řádků veřejných dat ÚZIS ČR, ČSÚ, VZP ČR a SÚKL (52 tabulek, 1994–2026) bez záruky úplnosti a bezchybnosti; interpretace zatím neprošly formální odbornou recenzí klinického diabetologa ani epidemiologa a neslouží jako lékařská ani právní rada. Připomínky a opravy vítány v [GitHub Issues](https://github.com/SheVyY/t1d-cz-data/issues).

> **Metodická zásada ÚZIS (NRHZS):** Počty unikátních pacientů se nikdy nesčítají napříč různými kódy, podkódy `E100`–`E109`, léky, odbornostmi ani doklady. Na eReceptech (`doklad 10`, `NR-04-80`) diagnóza chybí zhruba u 84,5 % pacientů, zatímco na poukazech sk. 05 (`doklad 13`, `NR-04-82`) je vyplněna v 99,999 % záznamů; proto uvádíme odděleně celostátní věkové pohledy a explicitní řezy `E10`. Pouze šest tabulek agregovaných přímo v ÚZIS z `NR-04-82` a `NR-04-80` zachovává původní detail ÚZIS včetně malých buněk `1–4`; tabulky výkonů a odborností (`NR-04-77`, `NR-04-78`, `NR-04-79`), všechny vlastní agregace (`NR-18-01`, `NR-05-01`, `NR-04-40`, `NR-04-46`, `NR-04-68`, SÚKL) a přehled typů diabetu buňky `1–4` skrývají (`< 5` SDC), zatímco `NR-04-30` uvádí koruny a balení. Viz `METHODOLOGY.md`.

## Obsah

- [1. Hrazené diabetologické pomůcky v ČR (VZP ČR, skupina 05)](#1-hrazené-diabetologické-pomůcky-v-čr-vzp-čr-skupina-05)
  - [Přehled aktivně hrazených inzulinových pump a maximálních zákonných doplatků (VZP sk. 05)](#přehled-aktivně-hrazených-inzulinových-pump-a-maximálních-zákonných-doplatků-vzp-sk-05)
- [2. CGM senzory u dětí a dospívajících (2025, dle věku, bez ohledu na vyplnění diagnózy)](#2-cgm-senzory-u-dětí-a-dospívajících-2025-dle-věku-bez-ohledu-na-vyplnění-diagnózy)
  - [Víceletý vývoj CGM senzorů ve věkové skupině 10–19 let (2024–2026)](#víceletý-vývoj-cgm-senzorů-ve-věkové-skupině-1019-let-20242026)
  - [Modely inzulinových pump podle věkových skupin (2024–2026, NR-04-82)](#modely-inzulinových-pump-podle-věkových-skupin-20242026-nr-04-82)
- [3. Prostředky s explicitně vykázanou diagnózou E10 (2025, NR-04-82)](#3-prostředky-s-explicitně-vykázanou-diagnózou-e10-2025-nr-04-82)
  - [Roční úhrady zdravotních pojišťoven za pomůcky sk. 05 (ÚZIS NR-04-30, 2021–2025)](#roční-úhrady-zdravotních-pojišťoven-za-pomůcky-sk-05-úzis-nr-04-30-20212025)
- [4. Inzuliny (A10A) a glukagon (H04AA01) u dětí a u explicitní E10 (2025, NR-04-80)](#4-inzuliny-a10a-a-glukagon-h04aa01-u-dětí-a-u-explicitní-e10-2025-nr-04-80)
  - [ATC skupiny u dětí a dospívajících (0–19 let, bez omezení na vyplnění diagnózy)](#atc-skupiny-u-dětí-a-dospívajících-019-let-bez-omezení-na-vyplnění-diagnózy)
  - [Víceletý vývoj ATC skupin inzulinů a glukagonu ve věkové skupině 10–19 let (2024–2026)](#víceletý-vývoj-atc-skupin-inzulinů-a-glukagonu-ve-věkové-skupině-1019-let-20242026)
  - [Nejčastěji vykázané přípravky s explicitně uvedenou diagnózou E10 (2025)](#nejčastěji-vykázané-přípravky-s-explicitně-uvedenou-diagnózou-e10-2025)
  - [Záchranný glukagon podle formy podání a věku (2025, `t1d-insulins-products-by-age`)](#záchranný-glukagon-podle-formy-podání-a-věku-2025-t1d-insulins-products-by-age)
- [5. Diabetologická pracoviště v krajích ČR (ÚZIS NRPZS NR-01-06)](#5-diabetologická-pracoviště-v-krajích-čr-úzis-nrpzs-nr-01-06)
  - [Kde se předepisují pumpy a CGM u diagnózy E10 (2025, ÚZIS NR-04-68)](#kde-se-předepisují-pumpy-a-cgm-u-diagnózy-e10-2025-úzis-nr-04-68)
  - [Garantované specializované sítě ČDS ČLS JEP podle krajů ČR (`t1d-cds-networks-by-region`)](#garantované-specializované-sítě-čds-čls-jep-podle-krajů-čr-t1d-cds-networks-by-region)
- [6. Dlouhodobé využívání CGM/FGM a inzulinových pump (NDR NR-18-01, 2015–2025)](#6-dlouhodobé-využívání-cgmfgm-a-inzulinových-pump-ndr-nr-18-01-20152025)
  - [Děti a dospívající 0–19 let čistě na inzulinu (`youth_0_19_insulin_only`)](#děti-a-dospívající-019-let-čistě-na-inzulinu-youth_0_19_insulin_only)
  - [Dětská kohorta podle 5letých věkových pásem (2025, `t1d-ndr-pediatric-age-bands`)](#dětská-kohorta-podle-5letých-věkových-pásem-2025-t1d-ndr-pediatric-age-bands)
  - [Děti i mladší dospělí 0–39 let čistě na inzulinu (`insulin_only_0_39`)](#děti-i-mladší-dospělí-039-let-čistě-na-inzulinu-insulin_only_0_39)
  - [Krajské rozdíly u dětí a dospívajících 0–19 let čistě na inzulinu (2025, všech 14 krajů podle kódu NUTS-3)](#krajské-rozdíly-u-dětí-a-dospívajících-019-let-čistě-na-inzulinu-2025-všech-14-krajů-podle-kódu-nuts-3)
  - [Přechod z dětské do dospělé péče (14–25 let, ženy i muži čistě na inzulinu, 2020–2024)](#přechod-z-dětské-do-dospělé-péče-1425-let-ženy-i-muži-čistě-na-inzulinu-20202024)
  - [Uzavřená longitudinální kohorta přechodu 14→21 let (`cohort_2018_age14`, 2018–2025, `t1d-ndr-transition-cohort`)](#uzavřená-longitudinální-kohorta-přechodu-1421-let-cohort_2018_age14-20182025-t1d-ndr-transition-cohort)
  - [Technologie, FGM vs. rtCGM a zástupný odhad uzavřených smyček (AID) podle věku a pohlaví (2025)](#technologie-fgm-vs-rtcgm-a-zástupný-odhad-uzavřených-smyček-aid-podle-věku-a-pohlaví-2025)
  - [Rychlost nasazení senzoru a pumpy v 1. roce záchytu mládeže 0–19 let (2013–2025)](#rychlost-nasazení-senzoru-a-pumpy-v-1-roce-záchytu-mládeže-019-let-20132025)
  - [Věk při prvním záchytu diabetu léčeného čistě inzulinem (2015–2024, 0–59 let, `t1d-ndr-onset-by-age`)](#věk-při-prvním-záchytu-diabetu-léčeného-čistě-inzulinem-20152024-059-let-t1d-ndr-onset-by-age)
- [7. Hospitalizace s hlavní diagnózou E10 (NRHOSP NR-05-01, 2010–2024)](#7-hospitalizace-s-hlavní-diagnózou-e10-nrhosp-nr-05-01-20102024)
  - [4znakové akutní hospitalizace podle podkódu MKN-10 E10.0–E10.9 (2025, NRHZS NR-04-40, pokrytí 2010–2025)](#4znakové-akutní-hospitalizace-podle-podkódu-mkn-10-e100e109-2025-nrhzs-nr-04-40-pokrytí-20102025)
  - [Těhotenství s diabetem podle 4znakové diagnózy O24.0–O24.9 (2025, NRHZS NR-04-40, pokrytí 2010–2025)](#těhotenství-s-diabetem-podle-4znakové-diagnózy-o240o249-2025-nrhzs-nr-04-40-pokrytí-20102025)
- [8. Klíčové diabetologické výkony u diagnózy E10 (2025, NR-04-77, pokrytí 2021–2025)](#8-klíčové-diabetologické-výkony-u-diagnózy-e10-2025-nr-04-77-pokrytí-20212025)
  - [4letý vývoj preventivní a edukační péče u diagnózy E10 (2021–2025, 5 ročníků, NR-04-77)](#4letý-vývoj-preventivní-a-edukační-péče-u-diagnózy-e10-20212025-5-ročníků-nr-04-77)
  - [Srovnání všech typů diabetu v MKN-10 (E10–E14, O24, P70; výkony 2025 a hospitalizace 2024)](#srovnání-všech-typů-diabetu-v-mkn-10-e10e14-o24-p70-výkony-2025-a-hospitalizace-2024)
  - [Unikátní pacienti s hlavní diagnózou E10 podle klinických odborností (ÚZIS NR-04-79, 2010–2025)](#unikátní-pacienti-s-hlavní-diagnózou-e10-podle-klinických-odborností-úzis-nr-04-79-20102025)
- [9. Ověření původu dat (SHA-256)](#9-ověření-původu-dat-sha-256)

## 1. Hrazené diabetologické pomůcky v ČR (VZP ČR, skupina 05)

Aktuální Úhradový katalog VZP ČR eviduje **464** položek ve skupině 05 (z toho **442** diabetologických včetně **11** aktivně hrazených inzulinových pump s úhradou > 0 Kč a 9 signálních kódů, a **22** neinzulinových infuzních pomůcek CADD/IgG):

| Kategorie                                                 | Počet položek v číselníku VZP |
| --------------------------------------------------------- | ----------------------------: |
| Infuzní sety, kanyly a zásobníky k inzulinovým pumpám     |                           149 |
| Inzulinová pera, jehly, stříkačky a lancety               |                           133 |
| Diagnostické proužky (glukóza / ketony)                   |                            53 |
| Glukometry                                                |                            46 |
| CGM / FGM senzory glukózy                                 |                            28 |
| Neinzulinové infuzní pumpy a sety (CADD / imunoglobuliny) |                            22 |
| Inzulinové pumpy (včetně náplasťových)                    |                            12 |
| Vysílače a přijímače CGM                                  |                            12 |
| Signální kódy schválení CGM / FGM                         |                             9 |

### Přehled aktivně hrazených inzulinových pump a maximálních zákonných doplatků (VZP sk. 05)

_Poznámka: Všechny inzulinové pumpy vyžadují schválení revizním lékařem (`LIM1 = Z`) a indikaci v Diabetologickém centru. Hadičkové pumpy (`05.03.03.01`–`.03`) mají užitnou dobu 48 měsíců a cena v tabulce pokrývá pouze tělo pumpy bez samostatně účtovaných infuzních setů a zásobníků (`05.03.05.*`); náplasťové pumpy (`05.03.03.04`, rovněž 48měsíční úhradový cyklus) zahrnují v 1. roce (`UHR1`) i v letech 2–4 (`UHR2`) roční spotřební materiál (zásobníky/kanyly). Skutečný doplatek může být nižší než horní zákonná mez `MFC - UHR1` (a pro `UHR2` platí vlastní doplatek v letech 2–4)._

| Kód VZP   | Název pumpy                                                           | Výrobce              | ÚHS           | Úhrada VZP (1. rok / kus) | Max. doplatek | 2.–4. rok (`UHR2`) / cyklus |
| --------- | --------------------------------------------------------------------- | -------------------- | ------------- | ------------------------: | ------------: | --------------------------- |
| `5014469` | Inzulínová náplasťová pumpa A8 Nano TouchCare + veškeré příslušenství | Medtrum              | `05.03.03.04` |              79 860,21 Kč |          0 Kč | 73 043,04 Kč                |
| `5014413` | MiniMed 720G Insulin pump                                             | Medtronic            | `05.03.03.01` |              78 886,94 Kč |          0 Kč | 1× / 48 měs.                |
| `5015413` | MiniMed 740G Insulin Pump                                             | Medtronic            | `05.03.03.02` |              81 808,16 Kč |          0 Kč | 1× / 48 měs.                |
| `5013079` | MINIMED 780G INZULÍNOVÁ PUMPA                                         | Medtronic            | `05.03.03.03` |               88 625,6 Kč |          0 Kč | 1× / 48 měs.                |
| `5015109` | mylife Loop-CamAPS FX                                                 | Ypsomed              | `05.03.03.03` |               88 625,6 Kč |          0 Kč | 1× / 48 měs.                |
| `5014746` | WELLION MICRO-PUMP                                                    | ELEKTA, s.r.o.       | `05.03.03.04` |              79 860,48 Kč |          0 Kč | 73 042,99 Kč                |
| `5020098` | Ypsopump - smyčka s algoritmem CamAPS Fx                              | Ypsomed              | `05.03.03.03` |               88 625,6 Kč |          0 Kč | 1× / 48 měs.                |
| `5008064` | SYSTÉM MIKROPUMPY ACCU-CHEK SOLO                                      | Roche (Accu-Chek)    | `05.03.03.04` |               79 859,5 Kč |       0,98 Kč | 73 043,04 Kč                |
| `5019891` | PUMPA INZULÍNOVÁ TANDEM MOBI                                          | Tandem Diabetes Care | `05.03.03.03` |               88 625,6 Kč |   5 681,11 Kč | 1× / 48 měs.                |
| `5014079` | Inzulínová pumpa Diabecare DANA-i                                     | SOOIL (DANA)         | `05.03.03.01` |               78 887,2 Kč |  10 647,39 Kč | 1× / 48 měs.                |
| `5006276` | PUMPA INZULÍNOVÁ TANDEM T:SLIM X2                                     | Tandem Diabetes Care | `05.03.03.03` |               88 625,6 Kč |   18 474,4 Kč | 1× / 48 měs.                |

## 2. CGM senzory u dětí a dospívajících (2025, dle věku, bez ohledu na vyplnění diagnózy)

Pokrytí let v NR-04-82: 2026 (Q1–Q2, předběžné), 2025 (Q1–Q4), 2024 (Q1–Q4). Níže jsou nejčastější kódy CGM senzorů v dětských věkových skupinách (0–9 a 10–19 let, kde diabetes tvoří z drtivé většiny T1D):

| Kód VZP   | Prostředek                                                      | Výrobce   | Stav ve VZP | Věková skupina | Unikátní pacienti |
| --------- | --------------------------------------------------------------- | --------- | ----------- | -------------- | ----------------: |
| `5015875` | SENZOR PRO OKAMŽITOU MONITORACI GLUKÓZY FGM, FREE STYLE LIBRE 2 | Abbott    | vyřazeno    | 10-19 let      |             1 680 |
| `5016549` | Senzor Dexcom G7                                                | Dexcom    | aktivní     | 10-19 let      |             1 258 |
| `5006657` | SENZOR PRO KONTINUÁLNÍ MONITORACI GLYKÉMIE DEXCOM G6            | Dexcom    | aktivní     | 10-19 let      |               909 |
| `5014171` | Guardian 4 Sensor                                               | Medtronic | aktivní     | 10-19 let      |               650 |
| `5016549` | Senzor Dexcom G7                                                | Dexcom    | aktivní     | 0-9 let        |               393 |
| `5015875` | SENZOR PRO OKAMŽITOU MONITORACI GLUKÓZY FGM, FREE STYLE LIBRE 2 | Abbott    | vyřazeno    | 0-9 let        |               392 |
| `5006657` | SENZOR PRO KONTINUÁLNÍ MONITORACI GLYKÉMIE DEXCOM G6            | Dexcom    | aktivní     | 0-9 let        |               325 |
| `5014467` | Senzor pro kontinuální monitoraci glykémie A8 Nano TouchCare    | Medtrum   | aktivní     | 10-19 let      |               137 |
| `5014171` | Guardian 4 Sensor                                               | Medtronic | aktivní     | 0-9 let        |               116 |
| `5014467` | Senzor pro kontinuální monitoraci glykémie A8 Nano TouchCare    | Medtrum   | aktivní     | 0-9 let        |                46 |
| `5014173` | Guardian 4 Sensor                                               | Medtronic | aktivní     | 10-19 let      |                38 |
| `5017248` | Simplera senzor                                                 | Medtronic | aktivní     | 10-19 let      |                 7 |

### Víceletý vývoj CGM senzorů ve věkové skupině 10–19 let (2024–2026)

Každý řádek ukazuje počet unikátních pojištěnců ve věku 10–19 let pro daný kód VZP (překlad vyřazených kódů z archivních číselníků VZP 2024–2025; neúplný rok je označen `předběžně`):

| Kód VZP   | Prostředek                                                             | Stav ve VZP |  2024 |  2025 | 2026 (Q1–Q2 předb.) |
| --------- | ---------------------------------------------------------------------- | ----------- | ----: | ----: | ------------------: |
| `5015875` | SENZOR PRO OKAMŽITOU MONITORACI GLUKÓZY FGM, FREE STYLE LIBRE 2        | vyřazeno    | 1 787 | 1 680 |                 465 |
| `5006657` | SENZOR PRO KONTINUÁLNÍ MONITORACI GLYKÉMIE DEXCOM G6                   | aktivní     | 1 441 |   909 |                 712 |
| `5018758` | Systém pro okamžité monitorování glukózy FreeStyle Libre 2Plus         | aktivní     |     - |     - |               1 341 |
| `5016549` | Senzor Dexcom G7                                                       | aktivní     | 1 113 | 1 258 |               1 241 |
| `5014171` | Guardian 4 Sensor                                                      | aktivní     |   628 |   650 |                 613 |
| `5018789` | Systém pro kontinuální monitoring glukózy FreeStyle Libre 3Plus senzor | aktivní     |     - |     - |                 270 |
| `5014467` | Senzor pro kontinuální monitoraci glykémie A8 Nano TouchCare           | aktivní     |    26 |   137 |                 238 |
| `5014173` | Guardian 4 Sensor                                                      | aktivní     |    56 |    38 |                  16 |
| `5017754` | Systém pro kontinuální monitorování hladiny glukózy Syai               | aktivní     |     - |     3 |                  20 |
| `5019576` | Systém pro kontinuální monitorování glukózy Syai (CGMS)                | aktivní     |     - |     - |                  11 |
| `5008665` | GUARDIAN SENSOR (3)                                                    | aktivní     |     8 |     4 |                   2 |
| `5017248` | Simplera senzor                                                        | aktivní     |     3 |     7 |                   4 |

#### Meziroční srovnání stejných čtvrtletí u CGM senzorů (10–19 let, 2025-Q2 vs. 2026-Q2, `t1d-devices-quarterly`)

_Srovnává přesně srovnatelná 3měsíční období (`rok_ctvrtleti_kod_vek`) bez zkreslení neúplným kalendářním rokem. Čtvrtletní počty nikdy nesčítejte do ročních ani napříč kódy._

| Kód VZP   | Prostředek                                                             | Stav ve VZP | 2025-Q2 | 2026-Q2 |
| --------- | ---------------------------------------------------------------------- | ----------- | ------: | ------: |
| `5018758` | Systém pro okamžité monitorování glukózy FreeStyle Libre 2Plus         | aktivní     |       - |   1 137 |
| `5016549` | Senzor Dexcom G7                                                       | aktivní     |   1 073 |   1 077 |
| `5006657` | SENZOR PRO KONTINUÁLNÍ MONITORACI GLYKÉMIE DEXCOM G6                   | aktivní     |     756 |     538 |
| `5014171` | Guardian 4 Sensor                                                      | aktivní     |     524 |     495 |
| `5018789` | Systém pro kontinuální monitoring glukózy FreeStyle Libre 3Plus senzor | aktivní     |       - |     244 |
| `5014467` | Senzor pro kontinuální monitoraci glykémie A8 Nano TouchCare           | aktivní     |      59 |     210 |
| `5014173` | Guardian 4 Sensor                                                      | aktivní     |      29 |      12 |
| `5015875` | SENZOR PRO OKAMŽITOU MONITORACI GLUKÓZY FGM, FREE STYLE LIBRE 2        | vyřazeno    |   1 259 |       - |

### Modely inzulinových pump podle věkových skupin (2024–2026, NR-04-82)

_Metodika ÚZIS + VZP: každý sloupec uvádí unikátní pojištěnce v jednom 10letém věkovém pásmu a jednom kódu VZP; hodnoty nikdy nesčítejte napříč kódy ani věkovými pásmy. **Hadičkové pumpy** (`05.03.03.01`–`.03`) se vykazují jednou za 48 měsíců (roční počet tedy zachycuje pouze nově vydané a obnovené kusy, nikoliv všechny aktivní uživatele). **Náplasťové pumpy** (`05.03.03.04`, např. `Medtrum A8 Nano TouchCare`) mají pod týmž kódem roční úhradu `UHR1` (1. rok) i `UHR2` (2.–4. rok), takže roční počet zachycuje nové i pokračující uživatele a nelze jej srovnávat 1:1 s ročním výdejem hadičkových pump._

#### Rozdělení aktivních modelů podle věku v roce 2025 (poslední uzavřený rok)

| Kód VZP   | Model pumpy                                                           | Typ úhrady                       | 0-9 let | 10-19 let | 20-29 let | 30-39 let | 40-49 let | 50-59 let |
| --------- | --------------------------------------------------------------------- | -------------------------------- | ------: | --------: | --------: | --------: | --------: | --------: |
| `5006276` | PUMPA INZULÍNOVÁ TANDEM T:SLIM X2                                     | hadičková (1×/48 měs.)           |     114 |       284 |       241 |       224 |       164 |       101 |
| `5013079` | MINIMED 780G INZULÍNOVÁ PUMPA                                         | hadičková (1×/48 měs.)           |      38 |       180 |       188 |       199 |       205 |       162 |
| `5014469` | Inzulínová náplasťová pumpa A8 Nano TouchCare + veškeré příslušenství | náplasťová (roční `UHR1`/`UHR2`) |      70 |       158 |       122 |       146 |       100 |        73 |
| `5015109` | mylife Loop-CamAPS FX                                                 | hadičková (1×/48 měs.)           |      66 |       110 |        66 |        58 |        50 |        42 |
| `5014079` | Inzulínová pumpa Diabecare DANA-i                                     | hadičková (1×/48 měs.)           |       6 |        17 |         7 |        11 |         8 |         6 |
| `5014413` | MiniMed 720G Insulin pump                                             | hadičková (1×/48 měs.)           |       - |         - |         1 |         2 |         1 |         9 |
| `5008064` | SYSTÉM MIKROPUMPY ACCU-CHEK SOLO                                      | náplasťová (roční `UHR1`/`UHR2`) |       - |         2 |         6 |         6 |         6 |         3 |
| `5014746` | WELLION MICRO-PUMP                                                    | náplasťová (roční `UHR1`/`UHR2`) |       2 |         6 |         5 |         1 |         4 |         2 |

#### Víceletý vývoj modelů pump u dospívajících (10–19 let) a dospělých (40–49 let)

| Kód VZP   | Model pumpy                                                           | Věkové pásmo | 2024 | 2025 | 2026 (Q1–Q2 předb.) |
| --------- | --------------------------------------------------------------------- | ------------ | ---: | ---: | ------------------: |
| `5006276` | PUMPA INZULÍNOVÁ TANDEM T:SLIM X2                                     | 10–19 let    |  268 |  284 |                 136 |
| `5006276` | PUMPA INZULÍNOVÁ TANDEM T:SLIM X2                                     | 40–49 let    |  178 |  164 |                  63 |
| `5013079` | MINIMED 780G INZULÍNOVÁ PUMPA                                         | 10–19 let    |  166 |  180 |                  58 |
| `5013079` | MINIMED 780G INZULÍNOVÁ PUMPA                                         | 40–49 let    |  196 |  205 |                  92 |
| `5014469` | Inzulínová náplasťová pumpa A8 Nano TouchCare + veškeré příslušenství | 10–19 let    |   35 |  158 |                 157 |
| `5014469` | Inzulínová náplasťová pumpa A8 Nano TouchCare + veškeré příslušenství | 40–49 let    |   34 |  100 |                 113 |
| `5015109` | mylife Loop-CamAPS FX                                                 | 10–19 let    |  105 |  110 |                  64 |
| `5015109` | mylife Loop-CamAPS FX                                                 | 40–49 let    |   61 |   50 |                  43 |
| `5014079` | Inzulínová pumpa Diabecare DANA-i                                     | 10–19 let    |   13 |   17 |                   6 |
| `5014079` | Inzulínová pumpa Diabecare DANA-i                                     | 40–49 let    |   10 |    8 |                   4 |

#### Ročně vykazované zásobníky hadičkových pump v roce 2025 (doplňkový odhad aktivních uživatelů, `05.03.05.04`–`.05`)

_Protože těla hadičkových pump se vykazují jen jednou za 48 měsíců, lépe odrážejí celkový počet aktivních uživatelů každoročně vykazované modelově specifické zásobníky inzulinu. **Pozor:** (1) zásobníky Medtronic `3,0 ml` (`5009083`) a `1,76 ml` (`5007958`) nikdy nesčítejte (část pacientů během roku mění velikost); (2) uživatelé pumpy YpsoPump s předplněnými zásobníky `NovoRapid PumpCart` na eRecept se pod prázdným skleněným zásobníkem `5003414` neobjevují, takže řádek `5003414` je dolní mezí aktivních uživatelů YpsoPump._

| Kód VZP   | Zásobník k pumpě                                | 0-9 let | 10-19 let | 20-29 let | 30-39 let | 40-49 let | 50-59 let |
| --------- | ----------------------------------------------- | ------: | --------: | --------: | --------: | --------: | --------: |
| `5006271` | Tandem t:slim X2 (zásobník 3 ml)                |     311 |       969 |       785 |       731 |       605 |       351 |
| `5009083` | Medtronic MiniMed / Paradigm (zásobník 3,0 ml)  |      23 |       557 |       647 |       579 |       541 |       436 |
| `5007958` | Medtronic MiniMed / Paradigm (zásobník 1,76 ml) |      98 |       103 |       126 |       235 |       322 |       248 |
| `5003414` | mylife YpsoPump (skleněný zásobník 1,6 ml)      |     101 |       195 |       171 |       178 |       156 |        84 |
| `5002973` | DANA (zásobníková stříkačka 3 ml)               |      19 |        77 |        19 |        38 |        32 |        20 |
| `5008132` | Accu-Chek Spirit / Combo (zásobník 3,15 ml)     |       - |         - |         4 |        18 |        23 |        24 |

## 3. Prostředky s explicitně vykázanou diagnózou E10 (2025, NR-04-82)

_Metodika ÚZIS: stejný prostředek se může vyskytovat na více řádcích podle podkódu MKN-10 (`E109` bez komplikací, `E108` blíže neurčené komplikace, `E107` mnohočetné komplikace) nebo typu dokladu (`13` = poukaz, `03` = ZUM); řádky nikdy nesčítejte._

| Kód VZP   | Prostředek                                                      | Kategorie                                             | Doklad | MKN-10 | Unikátní pacienti |
| --------- | --------------------------------------------------------------- | ----------------------------------------------------- | ------ | ------ | ----------------: |
| `5015875` | SENZOR PRO OKAMŽITOU MONITORACI GLUKÓZY FGM, FREE STYLE LIBRE 2 | CGM / FGM senzory glukózy                             | 13     | `E109` |             9 776 |
| `5015875` | SENZOR PRO OKAMŽITOU MONITORACI GLUKÓZY FGM, FREE STYLE LIBRE 2 | CGM / FGM senzory glukózy                             | 13     | `E108` |             4 337 |
| `5010286` | PROUŽKY DIAGNOSTICKÉ CONTOUR PLUS(PRO ZP KÓD 0169666;0142409)   | Diagnostické proužky (glukóza / ketony)               | 13     | `E109` |             3 715 |
| `5002620` | WELLION VIVALDI CALLA GLUKÓZOVÉ DIAGNOSTICKÉ PROUŽKY            | Diagnostické proužky (glukóza / ketony)               | 13     | `E107` |             3 516 |
| `5016549` | Senzor Dexcom G7                                                | CGM / FGM senzory glukózy                             | 13     | `E109` |             3 410 |
| `5015875` | SENZOR PRO OKAMŽITOU MONITORACI GLUKÓZY FGM, FREE STYLE LIBRE 2 | CGM / FGM senzory glukózy                             | 13     | `E107` |             3 187 |
| `5009545` | FREESTYLE OPTIUM - TESTOVACÍ PROUŽKY PRO MĚŘENÍ GLYKÉMIE        | Diagnostické proužky (glukóza / ketony)               | 13     | `E109` |             3 172 |
| `5008753` | JEHLY NOVOFINE                                                  | Inzulinová pera, jehly, stříkačky a lancety           | 13     | `E109` |             2 341 |
| `5006271` | PUMPA INZULÍNOVÁ TANDEM T:SLIM X2 - PŘÍSLUŠENSTVÍ               | Infuzní sety, kanyly a zásobníky k inzulinovým pumpám | 13     | `E109` |             2 335 |
| `5014171` | Guardian 4 Sensor                                               | CGM / FGM senzory glukózy                             | 13     | `E109` |             2 262 |
| `5006657` | SENZOR PRO KONTINUÁLNÍ MONITORACI GLYKÉMIE DEXCOM G6            | CGM / FGM senzory glukózy                             | 13     | `E109` |             2 256 |
| `5006667` | VYSÍLAČ DEXCOM G6                                               | Vysílače a přijímače CGM                              | 13     | `E109` |             2 227 |

### Roční úhrady zdravotních pojišťoven za pomůcky sk. 05 (ÚZIS NR-04-30, 2021–2025)

_Celkové úhrady veřejného zdravotního pojištění za diabetologické prostředky skupiny 05 (bez neinzulinových infuzních pump a signálních kódů s nulovou úhradou) vzrostly z **1 809,6 mil. Kč** (2021) na **2 683,4 mil. Kč** (2025), z toho samotné CGM/FGM senzory činily v roce 2025 **1 475,5 mil. Kč** (55,0 %). Zahrnuje všechny diagnózy (i T2D); finanční objemy i balení lze sčítat._

| Kód   | Pojišťovna |   Celkem sk. 05 |  Podíl |   CGM senzory |         Inzulinové pumpy |
| ----- | ---------- | --------------: | -----: | ------------: | -----------------------: |
| `111` | VZP ČR     | 1 682,8 mil. Kč | 62,7 % | 917,3 mil. Kč | 203,7 mil. Kč (2 369 ks) |
| `211` | ZPMV ČR    |   302,1 mil. Kč | 11,3 % | 169,5 mil. Kč |    31,8 mil. Kč (370 ks) |
| `205` | ČPZP       |   262,2 mil. Kč |  9,8 % | 145,9 mil. Kč |    27,8 mil. Kč (322 ks) |
| `207` | OZP        |   163,8 mil. Kč |  6,1 % |  92,7 mil. Kč |    20,3 mil. Kč (237 ks) |
| `201` | VoZP       |   152,6 mil. Kč |  5,7 % |  82,9 mil. Kč |    18,2 mil. Kč (210 ks) |
| `213` | RBP        |    82,5 mil. Kč |  3,1 % |  45,9 mil. Kč |      6,9 mil. Kč (80 ks) |
| `209` | ZPŠ        |    37,4 mil. Kč |  1,4 % |  21,3 mil. Kč |      4,6 mil. Kč (55 ks) |

## 4. Inzuliny (A10A) a glukagon (H04AA01) u dětí a u explicitní E10 (2025, NR-04-80)

### ATC skupiny u dětí a dospívajících (0–19 let, bez omezení na vyplnění diagnózy)

| ATC       | Účinná látka                                  | Skupina                                                            | 0–9 let (unik. pac.) | 10–19 let (unik. pac.) |
| --------- | --------------------------------------------- | ------------------------------------------------------------------ | -------------------: | ---------------------: |
| `A10AB05` | inzulin aspart                                | Rychle působící inzuliny (A10AB)                                   |                  964 |                  3 492 |
| `H04AA01` | glukagon                                      | Glukagon (H04AA01)                                                 |                  568 |                  1 473 |
| `A10AE06` | inzulin degludek                              | Dlouhodobě působící / bazální inzuliny (A10AE)                     |                  297 |                  1 687 |
| `A10AB04` | inzulin lispro                                | Rychle působící inzuliny (A10AB)                                   |                  230 |                  1 077 |
| `A10AE04` | inzulin glargin                               | Dlouhodobě působící / bazální inzuliny (A10AE)                     |                  241 |                    940 |
| `A10AB01` | inzulin humánní (rychle působící)             | Rychle působící inzuliny (A10AB)                                   |                  212 |                    648 |
| `A10AE05` | inzulin detemir                               | Dlouhodobě působící / bazální inzuliny (A10AE)                     |                   69 |                     66 |
| `A10AB06` | inzulin glulisin                              | Rychle působící inzuliny (A10AB)                                   |                    1 |                     19 |
| `A10AC01` | inzulin humánní (střednědobý NPH)             | Střednědobě působící inzuliny (A10AC)                              |                    0 |                      3 |
| `A10AD05` | inzulin aspart (kombinovaný / premix)         | Kombinované / premixované inzuliny (A10AD)                         |                    0 |                      2 |
| `A10AE56` | inzulin degludek + liraglutid (T2D kombinace) | Fixní kombinace bazální inzulin + GLP-1 RA (A10AE5*, primárně T2D) |                    0 |                      2 |
| `A10AD06` | inzulin degludek + aspart                     | Kombinované / premixované inzuliny (A10AD)                         |                    0 |                      1 |

### Víceletý vývoj ATC skupin inzulinů a glukagonu ve věkové skupině 10–19 let (2024–2026)

_Pozor na srovnání s předběžným rokem 2026 (jen Q1–Q2): zejména u glukagonu (`H04AA01`), který se předepisuje přibližně jednou za 1–2 roky, je neúplný roční počet unikátních pacientů přirozeně nižší než celoroční a neznamená výpadek._

| ATC       | Účinná látka                          | Skupina                                        |  2024 |  2025 | 2026 (Q1–Q2 předb.) |
| --------- | ------------------------------------- | ---------------------------------------------- | ----: | ----: | ------------------: |
| `A10AB05` | inzulin aspart                        | Rychle působící inzuliny (A10AB)               | 3 439 | 3 492 |               3 235 |
| `A10AE06` | inzulin degludek                      | Dlouhodobě působící / bazální inzuliny (A10AE) | 1 696 | 1 687 |               1 245 |
| `H04AA01` | glukagon                              | Glukagon (H04AA01)                             | 1 551 | 1 473 |                 947 |
| `A10AB04` | inzulin lispro                        | Rychle působící inzuliny (A10AB)               | 1 053 | 1 077 |                 968 |
| `A10AE04` | inzulin glargin                       | Dlouhodobě působící / bazální inzuliny (A10AE) | 1 075 |   940 |                 642 |
| `A10AB01` | inzulin humánní (rychle působící)     | Rychle působící inzuliny (A10AB)               |   882 |   648 |                 287 |
| `A10AE05` | inzulin detemir                       | Dlouhodobě působící / bazální inzuliny (A10AE) |   101 |    66 |                  41 |
| `A10AB06` | inzulin glulisin                      | Rychle působící inzuliny (A10AB)               |    37 |    19 |                  13 |
| `A10AC01` | inzulin humánní (střednědobý NPH)     | Střednědobě působící inzuliny (A10AC)          |     4 |     3 |                   - |
| `A10AD05` | inzulin aspart (kombinovaný / premix) | Kombinované / premixované inzuliny (A10AD)     |     4 |     2 |                   - |

### Nejčastěji vykázané přípravky s explicitně uvedenou diagnózou E10 (2025)

_Metodika ÚZIS: stejný přípravek se může vyskytovat na více řádcích podle podkódu diagnózy (`E109`, `E108`, `E107`) nebo typu dokladu; řádky nikdy nesčítejte._

| Přípravek         | ATC       | Doklad | MKN-10 | Unikátní pacienti |
| ----------------- | --------- | ------ | ------ | ----------------: |
| TRESIBA           | `A10AE06` | 10     | `E109` |             2 027 |
| FIASP FLEXTOUCH   | `A10AB05` | 10     | `E109` |             1 045 |
| TOUJEO            | `A10AE04` | 10     | `E109` |               997 |
| NOVORAPID PENFILL | `A10AB05` | 10     | `E109` |               925 |
| GLUCAGEN HYPOKIT  | `H04AA01` | 10     | `E109` |               853 |
| FIASP PENFILL     | `A10AB05` | 10     | `E109` |               695 |
| NOVORAPID         | `A10AB05` | 10     | `E109` |               671 |
| LYUMJEV           | `A10AB04` | 10     | `E109` |               659 |
| TOUJEO            | `A10AE04` | 10     | `E108` |               627 |
| TRESIBA           | `A10AE06` | 10     | `E108` |               613 |
| NOVORAPID FLEXPEN | `A10AB05` | 10     | `E109` |               564 |
| FIASP FLEXTOUCH   | `A10AB05` | 10     | `E108` |               543 |

### Záchranný glukagon podle formy podání a věku (2025, `t1d-insulins-products-by-age`)

_Pohled bez zkreslení 84,5 % chybějících diagnóz na eReceptech (`rok_nazev_vek`, `NR-04-80`), ale **pouze za výdeje hrazené ze zdravotního pojištění**. Pozor na 3 zásadní omezení při srovnání nosního (`BAQSIMI`) vs. injekčního (`GLUCAGEN`): (1) pojišťovna hradí u `Baqsimi` v každém věku jen 486,61 Kč a pacient doplácí až 2 674,94 Kč (seznam SÚKL k 1. 1. 2027), recepty placené celé pacientem v datech nejsou, (2) dle SPC je `Baqsimi` registrován až od 4 let věku (v pásmu 0–9 let má menší cílovou populaci), (3) v pásmech 60+ odráží `GlucaGen` z velké části T2D. Řádky nikdy nesčítejte (pacient může mít oba přípravky v témže roce):_

| Věková skupina | Forma podání         | Přípravek        | Unikátní pacienti |
| -------------- | -------------------- | ---------------- | ----------------: |
| 0-9 let        | injekční             | GLUCAGEN HYPOKIT |               509 |
| 0-9 let        | nosní (intranazální) | BAQSIMI          |               108 |
| 10-19 let      | injekční             | GLUCAGEN HYPOKIT |             1 387 |
| 10-19 let      | nosní (intranazální) | BAQSIMI          |               138 |
| 20-29 let      | injekční             | GLUCAGEN HYPOKIT |               701 |
| 20-29 let      | nosní (intranazální) | BAQSIMI          |                17 |
| 30-39 let      | injekční             | GLUCAGEN HYPOKIT |               616 |
| 30-39 let      | nosní (intranazální) | BAQSIMI          |                10 |
| 40-49 let      | injekční             | GLUCAGEN HYPOKIT |               562 |
| 40-49 let      | nosní (intranazální) | BAQSIMI          |                 8 |
| 50-59 let      | injekční             | GLUCAGEN HYPOKIT |               446 |
| 50-59 let      | nosní (intranazální) | BAQSIMI          |                 3 |
| 60-69 let      | injekční             | GLUCAGEN HYPOKIT |               323 |
| 60-69 let      | nosní (intranazální) | BAQSIMI          |                 4 |
| 70-79 let      | injekční             | GLUCAGEN HYPOKIT |               314 |
| 70-79 let      | nosní (intranazální) | BAQSIMI          |                 6 |
| 80-89 let      | injekční             | GLUCAGEN HYPOKIT |               128 |
| 80-89 let      | nosní (intranazální) | BAQSIMI          |                 1 |
| 90+ let        | injekční             | GLUCAGEN HYPOKIT |                27 |

## 5. Diabetologická pracoviště v krajích ČR (ÚZIS NRPZS NR-01-06)

Celkem **832** registrovaných diabetologických pracovišť (z toho **824** s oborem endokrinologie a diabetologie pro dospělé, **28** s přesným oborem dětská endokrinologie a diabetologie a **20** smíšených pracovišť s oběma obory současně; po přísném vyřazení praktiků, následné péče, lékáren, laboratoří, radiologií, lázní a center klinických studií, kromě pracovišť ručně ověřených na jejich webu). V okresním pohledu (`t1d-clinics-by-district.csv`, 77 okresů LAU-1 připojitelných 1:1 k `t1d-ndr-by-district.csv`) má přesný obor dětské diabetologie zapsán **22 okresů** a **55 okresů** vykazuje 0. Samostatný adresář `t1d-clinics-sites.csv` publikuje **615** pracovišť právnických osob a nemocnic (217 ordinací fyzických osob a pojmenovaných `s.r.o.` s lékařským titulem zůstává z důvodu minimalizace osobních údajů jen v součtech). Nejde o přepočtené úvazky (FTE) ani o seznam akreditovaných Diabetologických center oprávněných k indikaci inzulinových pump (dle seznamu ČDS 20 dospělých center typu 1 a 2 a 6 pediatrických Center vysoce specializované péče; v [registru ČENDA](https://www.detskydiabetes.cz/registr-detskeho-diabetu-cenda) je zapojeno 48 dětských pracovišť, stav 12/2026, z nichž část je v NRPZS vedena pod obecným dětským lékařstvím + diabetologií):

| Kraj                 | Celkem unikátních pracovišť | Dospělá diabetologie | Dětská diabetologie | Smíšená (oba obory) |
| -------------------- | --------------------------: | -------------------: | ------------------: | ------------------: |
| Hlavní město Praha   |                         162 |                  162 |                   4 |                   4 |
| Moravskoslezský kraj |                          96 |                   96 |                   3 |                   3 |
| Středočeský kraj     |                          94 |                   91 |                   3 |                   0 |
| Jihomoravský kraj    |                          77 |                   75 |                   4 |                   2 |
| Ústecký kraj         |                          65 |                   65 |                   2 |                   2 |
| Zlínský kraj         |                          58 |                   58 |                   2 |                   2 |
| Olomoucký kraj       |                          46 |                   45 |                   3 |                   2 |
| Plzeňský kraj        |                          41 |                   41 |                   1 |                   1 |
| Královéhradecký kraj |                          41 |                   40 |                   2 |                   1 |
| Pardubický kraj      |                          38 |                   38 |                   1 |                   1 |
| Kraj Vysočina        |                          36 |                   36 |                   0 |                   0 |
| Jihočeský kraj       |                          35 |                   35 |                   0 |                   0 |
| Liberecký kraj       |                          23 |                   22 |                   3 |                   2 |
| Karlovarský kraj     |                          20 |                   20 |                   0 |                   0 |

### Kde se předepisují pumpy a CGM u diagnózy E10 (2025, ÚZIS NR-04-68)

Tabulky `t1d-device-prescribing-by-region` a `t1d-device-prescribing-by-site-type` sčítají poukazy s diagnózou E10 podle kraje předepisujícího poskytovatele a podle typu pracoviště. Hodnoty níže jsou **průměrný počet pojištěnců za měsíc** v roce 2025 (osoboměsíce / 12); jeden člověk se počítá v každém měsíci, kdy dostal prostředek, a s více kódy v jednom měsíci i víckrát, takže nejde o počet lidí za rok. Kraj je kraj předepisujícího, ne bydliště pacienta. Řádky pod 5 pojištěnci u jednoho kódu v nejsilnějším měsíci nebo pod 3 předepisujícími poskytovateli jsou skryty spolu s doplňkovou ochranou. Kraje jsou seřazeny podle kódu NUTS-3.

| Kraj předepisujícího                      | CGM/FGM senzory 0–19 | CGM/FGM senzory 20+ | Sety a zásobníky 0–19 | Sety a zásobníky 20+ |
| ----------------------------------------- | -------------------: | ------------------: | --------------------: | -------------------: |
| Hlavní město Praha                        |                466,2 |             1 991,4 |                 412,5 |              1 065,9 |
| Středočeský kraj                          |                 48,7 |               424,6 |                  32,7 |                 74,6 |
| Jihočeský kraj                            |                 86,4 |               382,2 |                  45,2 |                146,3 |
| Plzeňský kraj                             |                 95,2 |               493,4 |                  78,8 |                201,5 |
| Karlovarský kraj                          |                 44,0 |               210,7 |                skryto |                 89,8 |
| Ústecký kraj                              |                 95,4 |               450,3 |                skryto |                155,3 |
| Liberecký kraj                            |                 64,2 |               260,1 |                  55,3 |                 71,8 |
| Královéhradecký kraj                      |                 92,9 |               527,8 |                  57,3 |                164,1 |
| Pardubický kraj                           |                 67,2 |               335,2 |                skryto |               skryto |
| Kraj Vysočina                             |                 76,8 |               317,8 |                  36,5 |                 66,5 |
| Jihomoravský kraj                         |                197,0 |             1 011,8 |                 165,9 |                307,3 |
| Olomoucký kraj                            |                 92,2 |               527,2 |                  61,8 |                320,3 |
| Zlínský kraj                              |                 69,3 |               370,5 |                  43,1 |                 72,5 |
| Moravskoslezský kraj                      |                183,8 |               822,9 |                 162,3 |                346,8 |
| Poskytovatel s pracovišti ve více krajích |               skryto |               217,0 |                skryto |                 63,4 |
| Poskytovatel nenalezen v NRPZS            |               skryto |                11,7 |                skryto |               skryto |

Celostátně podle typu pracoviště (`cds_centre` = pracoviště poskytovatele, který provozuje centrum ČDS; jedno IČO může mít i další ambulance). Poslední dva sloupce jsou osoboměsíce u samotných inzulinových pump, tedy přibližně počet vydaných pump za rok:

| Typ pracoviště                                                 | CGM/FGM senzory 0–19 | CGM/FGM senzory 20+ | Sety a zásobníky 0–19 | Sety a zásobníky 20+ | Pumpy 0–19 | Pumpy 20+ |
| -------------------------------------------------------------- | -------------------: | ------------------: | --------------------: | -------------------: | ---------: | --------: |
| Pracoviště poskytovatele, který provozuje centrum ČDS          |              1 342,6 |             3 450,2 |               1 162,3 |              2 449,3 |        939 |     1 759 |
| Diabetologie (odbornost 103) mimo poskytovatele center ČDS     |                148,5 |             4 814,2 |                  64,8 |               skryto |         38 |    skryto |
| Dětské lékařství (odbornost 301) mimo poskytovatele center ČDS |                121,1 |              skryto |                  23,5 |                    0 |         22 |         0 |
| Ostatní odbornosti mimo poskytovatele center ČDS               |                 69,1 |              skryto |                  49,1 |               skryto |         38 |    skryto |

### Garantované specializované sítě ČDS ČLS JEP podle krajů ČR (`t1d-cds-networks-by-region`)

Párování pěti veřejných seznamů České diabetologické společnosti ČLS JEP na `diab.cz` s registrem `NR-01-06` (NRPZS) ukazuje rozložení multidisciplinární týmové péče (dospělá centra **20**, dětská VSPC centra **6**, podiatrie **45**, edukace **46**, psychologové v síti ČDS, tzv. „pevné body“, **29**, diabetologické ambulance s nutričním terapeutem **11**):

- **Psychologové v síti ČDS (tzv. „pevné body“):** chybí ve **3 ze 14 krajů** (Jihočeský kraj, Karlovarský kraj, Pardubický kraj).
- **Diabetologické ambulance s nutričním terapeutem (ČDS a VZP ČR):** zatím působí jen v **6 ze 14 krajů** (8 krajů má `0` pracovišť).
- **Dětská centra VSPC ČDS:** sídlí v **6 ze 14 krajů** (rodiny z ostatních 8 krajů využívají regionální dětské ambulance v síti ČENDA nebo dojíždějí do sousedního kraje).

| Kód     | Kraj                 | Centra dospělá | Centra dětská | Podiatrie | Edukace | Psychologie (z toho děti) | Nutriční terapie | Institucionální místa NRPZS |
| :------ | :------------------- | -------------: | ------------: | --------: | ------: | ------------------------: | ---------------: | --------------------------: |
| `CZ010` | Hlavní město Praha   |              5 |             1 |         9 |      11 |                     6 (2) |                5 |                          17 |
| `CZ020` | Středočeský kraj     |              1 |             0 |         4 |       1 |                     2 (0) |                1 |                           5 |
| `CZ031` | Jihočeský kraj       |              1 |             0 |         4 |       3 |                     0 (0) |                1 |                           4 |
| `CZ032` | Plzeňský kraj        |              1 |             1 |         3 |       2 |                     3 (2) |                0 |                           4 |
| `CZ041` | Karlovarský kraj     |              1 |             0 |         1 |       1 |                     0 (0) |                0 |                           1 |
| `CZ042` | Ústecký kraj         |              1 |             1 |         1 |       1 |                     1 (1) |                0 |                           1 |
| `CZ051` | Liberecký kraj       |              1 |             0 |         2 |       1 |                     1 (0) |                0 |                           3 |
| `CZ052` | Královéhradecký kraj |              1 |             1 |         2 |       3 |                     4 (0) |                2 |                           6 |
| `CZ053` | Pardubický kraj      |              1 |             0 |         2 |       3 |                     0 (0) |                1 |                           4 |
| `CZ063` | Kraj Vysočina        |              1 |             0 |         3 |       4 |                     2 (0) |                1 |                           5 |
| `CZ064` | Jihomoravský kraj    |              2 |             1 |         4 |       5 |                     3 (0) |                0 |                           7 |
| `CZ071` | Olomoucký kraj       |              1 |             1 |         1 |       4 |                     3 (1) |                0 |                           4 |
| `CZ072` | Zlínský kraj         |              1 |             0 |         2 |       1 |                     1 (0) |                0 |                           1 |
| `CZ080` | Moravskoslezský kraj |              2 |             0 |         7 |       6 |                     3 (1) |                0 |                           7 |

## 6. Dlouhodobé využívání CGM/FGM a inzulinových pump (NDR NR-18-01, 2015–2025)

Národní diabetologický registr (`NR-18-01`, 16 mil. osoboroků, 16 ročníků 2010–2025) neodděluje `E10`/`E11`. Příznak senzoru či pumpy znamená **alespoň jeden hrazený poukaz za kalendářní rok** (nejde o potvrzení nepřetržitého 365denního nošení). Níže uvádíme nejprve **primární dětskou inzulinovou kohortu `youth_0_19_insulin_only`** (`0–19 let`, `ATC A10A` bez `A10B` a `A10AE5*`) a hned poté širší kohortu **`insulin_only_0_39`** (děti i mladší dospělí s T1D do 39 let); všechny kohorty od roku 2010 jsou v `data/processed/t1d-ndr-trends.csv`.

### Děti a dospívající 0–19 let čistě na inzulinu (`youth_0_19_insulin_only`)

| Rok  | Děti 0–19 let čistě na inzulinu | S inzulinovou pumpou | Podíl pump | Se senzorem (CGM/FGM) | Podíl senzorů |
| ---- | ------------------------------: | -------------------: | ---------: | --------------------: | ------------: |
| 2015 |                           3 708 |                  902 |    24,33 % |                   431 |       11,62 % |
| 2016 |                           3 779 |                  951 |    25,17 % |                   652 |       17,25 % |
| 2017 |                           3 931 |                  995 |    25,31 % |                   954 |       24,27 % |
| 2018 |                           4 000 |                1 035 |    25,88 % |                 1 728 |        43,2 % |
| 2019 |                           4 111 |                1 098 |    26,71 % |                 3 095 |       75,29 % |
| 2020 |                           4 348 |                1 158 |    26,63 % |                 3 784 |       87,03 % |
| 2021 |                           4 608 |                1 320 |    28,65 % |                 4 310 |       93,53 % |
| 2022 |                           4 967 |                1 602 |    32,25 % |                 4 716 |       94,95 % |
| 2023 |                           5 081 |                2 094 |    41,21 % |                 4 934 |       97,11 % |
| 2024 |                           5 146 |                2 439 |     47,4 % |                 5 051 |       98,15 % |
| 2025 |                           5 193 |                2 893 |    55,71 % |                 5 122 |       98,63 % |

### Dětská kohorta podle 5letých věkových pásem (2025, `t1d-ndr-pediatric-age-bands`)

Podrobné členění dětské čistě inzulinové kohorty `0–19 let` v `t1d-ndr-pediatric-age-bands.csv` (celá řada 2015–2025 včetně chlapců a dívek). Podíl inzulinových pump klesá s věkem z předškolních dětí (`0–4` let) směrem k dospívajícím (`15–19` let); v pásmech `0–4` a `5–9` let je souběh `Pumpa + rtCGM` v roce 2025 skrytý z důvodu ochrany soukromí (`< 5` SDC včetně sekundární ochrany):

| Věkové pásmo | Děti celkem | Senzory celkem (%) | Pumpa celkem (%) |         Pumpa + rtCGM (%) | Pumpa dívky (%) | Pumpa chlapci (%) |
| ------------ | ----------: | -----------------: | ---------------: | ------------------------: | --------------: | ----------------: |
| 0-4 let      |         209 |            96,65 % |          73,68 % | skryto (ochrana soukromí) |          77,5 % |           71,32 % |
| 5-9 let      |         866 |            99,31 % |           61,2 % | skryto (ochrana soukromí) |          63,5 % |           59,23 % |
| 10-14 let    |       1 709 |            99,24 % |          58,05 % |                   56,47 % |         60,97 % |           55,43 % |
| 15-19 let    |       2 409 |            98,13 % |          50,52 % |                   49,44 % |         54,82 % |           47,03 % |

### Děti i mladší dospělí 0–39 let čistě na inzulinu (`insulin_only_0_39`)

_Zahrnuje většinu mladších dospělých s T1D (ve věku 20–39 let s příměsí těhotenského diabetu GDM na inzulinu)._

| Rok  | Osoby 0–39 let čistě na inzulinu | S inzulinovou pumpou | Podíl pump | Se senzorem (CGM/FGM) | Podíl senzorů |
| ---- | -------------------------------: | -------------------: | ---------: | --------------------: | ------------: |
| 2015 |                           13 696 |                3 435 |    25,08 % |                   450 |        3,29 % |
| 2016 |                           13 804 |                3 488 |    25,27 % |                   770 |        5,58 % |
| 2017 |                           14 029 |                3 533 |    25,18 % |                 1 287 |        9,17 % |
| 2018 |                           14 164 |                3 557 |    25,11 % |                 2 937 |       20,74 % |
| 2019 |                           14 295 |                3 618 |    25,31 % |                 6 470 |       45,26 % |
| 2020 |                           14 749 |                3 598 |    24,39 % |                 9 201 |       62,38 % |
| 2021 |                           15 032 |                3 834 |    25,51 % |                10 761 |       71,59 % |
| 2022 |                           15 604 |                4 358 |    27,93 % |                11 864 |       76,03 % |
| 2023 |                           15 560 |                5 100 |    32,78 % |                12 736 |       81,85 % |
| 2024 |                           15 752 |                5 763 |    36,59 % |                13 381 |       84,95 % |
| 2025 |                           15 980 |                6 666 |    41,71 % |                13 933 |       87,19 % |

### Krajské rozdíly u dětí a dospívajících 0–19 let čistě na inzulinu (2025, všech 14 krajů podle kódu NUTS-3)

| Kód     | Kraj                 | Děti 0–19 let čistě na inzulinu |   Podíl senzorů (CGM/FGM) |   Podíl inzulinových pump | 95% Wilsonův CI (pumpy)   |
| ------- | -------------------- | ------------------------------: | ------------------------: | ------------------------: | ------------------------- |
| `CZ010` | Hlavní město Praha   |                             593 |                   99,16 % |                   66,78 % | 62,89–70,45 %             |
| `CZ020` | Středočeský kraj     |                             781 |                   98,85 % |                   62,36 % | 58,91–65,69 %             |
| `CZ031` | Jihočeský kraj       |                             305 | skryto (ochrana soukromí) |                      40 % | 34,66–45,59 %             |
| `CZ032` | Plzeňský kraj        |                             272 | skryto (ochrana soukromí) |                   54,04 % | 48,11–59,87 %             |
| `CZ041` | Karlovarský kraj     |                             132 |                     100 % | skryto (ochrana soukromí) | skryto (ochrana soukromí) |
| `CZ042` | Ústecký kraj         |                             348 |                   97,99 % |                   69,83 % | 64,81–74,41 %             |
| `CZ051` | Liberecký kraj       |                             238 |                     100 % |                   60,92 % | 54,6–66,9 %               |
| `CZ052` | Královéhradecký kraj |                             277 | skryto (ochrana soukromí) |                   46,93 % | 41,14–52,81 %             |
| `CZ053` | Pardubický kraj      |                             251 | skryto (ochrana soukromí) |                   43,82 % | 37,83–50,01 %             |
| `CZ063` | Kraj Vysočina        |                             255 | skryto (ochrana soukromí) |                    54,9 % | 48,77–60,89 %             |
| `CZ064` | Jihomoravský kraj    |                             620 |                   97,58 % |                   53,06 % | 49,13–56,96 %             |
| `CZ071` | Olomoucký kraj       |                             292 | skryto (ochrana soukromí) |                    47,6 % | 41,94–53,32 %             |
| `CZ072` | Zlínský kraj         |                             275 |                   97,45 % |                   45,82 % | 40,03–51,72 %             |
| `CZ080` | Moravskoslezský kraj |                             544 |                   97,43 % |                   54,41 % | 50,21–58,55 %             |

_Poznámka k ochraně soukromí (SDC): Skryté buňky v krajích (včetně sekundárního potlačení proti zpětnému dopočtu) chrání počty 1–4 osob i doplňky 1–4 osob bez senzoru; veřejné tabulky záměrně nerozlišují primární a sekundární potlačení._

### Přechod z dětské do dospělé péče (14–25 let, ženy i muži čistě na inzulinu, 2020–2024)

Průřezové podíly senzorů a pump podle věku (odrážejí jak přechod, tak efekt ročníku narození) vedle ročních longitudinálních ukazatelů sledovaných po `id_pacient` (`výpadek z NDR` a `rok bez hrazeného senzoru`, podmíněný setrváním v NDR; výpadek z NDR zahrnuje i odchod do zahraničí). Setrvání v roce `y+1` ověřujeme vůči **celému NDR** (přidání metforminu není započteno jako výpadek). Zobrazujeme **obě pohlaví vedle sebe**: u žen ve věku 14–25 let se podíl pump pohybuje mezi 34,2 % a 40,2 % (u mužů 26,4–32,2 %), v dospělosti (19–25 let) mají ženy nižší podíl roku bez hrazeného senzoru (1,86–3,17 % vs. 3,73–4,48 % u mužů); u vybraných věků je `výpadek z NDR` nebo `rok bez hrazeného senzoru` skryt pod ochranou `< 5` (včetně ochrany proti zpětnému dopočtu 1–4 úmrtí):

|    Věk | Osoboroky (celkem) | Senzory muži | Senzory ženy | Pumpy muži | Pumpy ženy |          Výpadek NDR muži |          Výpadek NDR ženy | Rok bez hrazeného senzoru muži | Rok bez hrazeného senzoru ženy |
| -----: | -----------------: | -----------: | -----------: | ---------: | ---------: | ------------------------: | ------------------------: | -----------------------------: | -----------------------------: |
| 14 let |              2 050 |      95,09 % |         96 % |    30,64 % |    38,11 % |                    1,18 % |                    0,84 % |                         0,58 % |                         0,88 % |
| 15 let |              2 122 |      94,43 % |      95,07 % |     32,2 % |    39,77 % | skryto (ochrana soukromí) | skryto (ochrana soukromí) |                         0,65 % |                         0,98 % |
| 16 let |              2 116 |      94,87 % |      94,19 % |    31,91 % |    40,23 % | skryto (ochrana soukromí) | skryto (ochrana soukromí) |      skryto (ochrana soukromí) |      skryto (ochrana soukromí) |
| 17 let |              2 066 |       91,6 % |      93,52 % |    30,48 % |    39,08 % |                    0,69 % |                    0,66 % |                         1,42 % |                          1,3 % |
| 18 let |              2 029 |      88,68 % |      90,92 % |    31,01 % |    38,82 % | skryto (ochrana soukromí) | skryto (ochrana soukromí) |                         2,57 % |                         2,63 % |
| 19 let |              1 976 |      84,32 % |      88,23 % |    29,52 % |     37,1 % | skryto (ochrana soukromí) | skryto (ochrana soukromí) |                            4 % |                         2,04 % |
| 20 let |              1 960 |      79,04 % |      86,59 % |    27,81 % |    35,49 % | skryto (ochrana soukromí) | skryto (ochrana soukromí) |                         4,36 % |                         1,98 % |
| 21 let |              1 988 |      77,66 % |       82,3 % |    26,96 % |    35,04 % | skryto (ochrana soukromí) | skryto (ochrana soukromí) |                         4,28 % |                         2,17 % |
| 22 let |              2 066 |      76,78 % |      80,95 % |    27,77 % |    34,22 % | skryto (ochrana soukromí) | skryto (ochrana soukromí) |                         4,48 % |                         3,17 % |
| 23 let |              2 050 |      72,67 % |      81,02 % |    27,15 % |    37,29 % | skryto (ochrana soukromí) | skryto (ochrana soukromí) |                         3,73 % |                         2,22 % |
| 24 let |              2 112 |      71,74 % |      77,42 % |     26,4 % |    36,72 % | skryto (ochrana soukromí) | skryto (ochrana soukromí) |                         4,22 % |                         1,86 % |
| 25 let |              2 137 |      71,88 % |      76,89 % |    26,88 % |    37,36 % | skryto (ochrana soukromí) | skryto (ochrana soukromí) |                         4,38 % |                         2,19 % |

### Uzavřená longitudinální kohorta přechodu 14→21 let (`cohort_2018_age14`, 2018–2025, `t1d-ndr-transition-cohort`)

Sleduje tutéž uzavřenou skupinu 14letých pojištěnců čistě na inzulinu z roku 2018 po anonymním `id_pacient` napříč 8 lety bez vlivu nově zachycených dospělých. Podíly senzorů a pump používají pevný **intention-to-treat (ITT)** jmenovatel `baseline_patients` a 95% Wilsonův interval spolehlivosti (`cgm_share_ci_*` platí pro všechny senzory rtCGM+FGM; úbytky 1–4 osob v `observed_in_ndr` jsou chráněny pod `< 5` SDC). **Pozor na Age-Period-Cohort (APC) efekt:** kohorta 2018 stárne současně s celostátním rozmachem úhrad CGM/pump 2018–2025, takže růst v tabulce odráží i kalendářní trend a je nutné ji číst vedle průřezově-longitudinální tabulky výše (druhá kohorta `cohort_2018_age16` 16→23 let a členění podle pohlaví jsou v `t1d-ndr-transition-cohort.csv`):

| Rok  |    Věk | Výchozí kohorta (ITT) |           Zachyceno v NDR | Podíl senzorů (ITT) | 95% Wilsonův CI (senzor) | Podíl pump (ITT) |
| ---- | -----: | --------------------: | ------------------------: | ------------------: | ------------------------ | ---------------: |
| 2018 | 14 let |                   325 |                       325 |             42,77 % | 37,51–48,2 %             |          26,15 % |
| 2019 | 15 let |                   325 |                       325 |                72 % | 66,88–76,6 %             |          27,38 % |
| 2020 | 16 let |                   325 |                       325 |             86,46 % | 82,31–89,76 %            |          29,23 % |
| 2021 | 17 let |                   325 |                       325 |             90,46 % | 86,78–93,2 %             |          31,69 % |
| 2022 | 18 let |                   325 |                       325 |             90,77 % | 87,13–93,46 %            |          33,54 % |
| 2023 | 19 let |                   325 | skryto (ochrana soukromí) |             92,31 % | 88,89–94,74 %            |          37,85 % |
| 2024 | 20 let |                   325 | skryto (ochrana soukromí) |             93,23 % | 89,96–95,49 %            |          41,85 % |
| 2025 | 21 let |                   325 | skryto (ochrana soukromí) |             89,85 % | 86,08–92,68 %            |          47,38 % |

### Technologie, FGM vs. rtCGM a zástupný odhad uzavřených smyček (AID) podle věku a pohlaví (2025)

Členění čistě inzulinové kohorty NDR (`A10A` bez `A10B` a fixních kombinací `A10AE5*`) v `t1d-ndr-age-sex-tech.csv` (řada 2018–2025). Souběh pumpy a rtCGM v témže roce (`pct_pump_and_cgm`) slouží jako orientační zástupný odhad hybridních uzavřených smyček (AID, se zkreslením oběma směry: zahrnuje i nepropojené kombinace, na druhé straně nezahrnuje případné kombinace pumpy se senzorem vedeným v úhradové skupině `FGM` (`05.02.04.02`, např. komunitní otevřené smyčky typu AAPS; samotnou skupinu `05.02.04.02` zákon č. 288/2025 Sb. definuje bez komerčního napojení na pumpu, zatímco schválené komerční smyčky v ČR používají senzory ze skupiny `05.02.05.01`, např. `FreeStyle Libre 3 Plus` či `Dexcom`)); u dětí a mladých dospělých do 29 let už rtCGM překonalo FGM, zatímco od 30 let výše převažuje FGM (30–39 let: 40,9 % vs. 38,7 %; u žen v tomto pásmu ještě vede rtCGM):

| Věkové pásmo | Pacienti celkem | rtCGM (%) | FGM (%) | Pumpa + rtCGM (%) | rtCGM mezi uživateli pump (%) | Pumpa + rtCGM ženy (%) | Pumpa + rtCGM muži (%) |
| ------------ | --------------: | --------: | ------: | ----------------: | ----------------------------: | ---------------------: | ---------------------: |
| 0-19 let     |           5 193 |   68,21 % | 37,45 % |           54,42 % |                       97,68 % |                58,01 % |                51,41 % |
| 20-29 let    |           4 645 |   50,05 % | 41,12 % |           38,71 % |                       96,67 % |                45,19 % |                33,41 % |
| 30-39 let    |           6 142 |   38,75 % | 40,92 % |           29,47 % |                       94,62 % |                34,72 % |                25,26 % |
| 40-49 let    |           7 302 |   29,95 % | 43,85 % |           22,27 % |                       93,07 % |                30,43 % |                17,03 % |
| 50-59 let    |           8 359 |   17,19 % | 40,03 % |           12,53 % |                       88,21 % |                16,05 % |                10,38 % |
| 60+ let      |          36 468 |    3,37 % | 15,87 % |            2,32 % |                       76,35 % |                 2,13 % |                 2,54 % |

#### Poměr mužů a žen podle věkových pásem (2025, čistě inzulinová kohorta `NR-18-01`)

_Výkony `NR-04-77` sloupec pohlaví neuvádějí; pro poměr mužů a žen je proto nejpřesnějším veřejným zdrojem `t1d-ndr-age-sex-tech.csv`. V pásmech `0–39 let` převažují muži a chlapci stabilně zhruba 55 % ku 45 % (v `20–39` letech je mezi ženami navíc podíl GDM na inzulinu); od 40 let roste podíl T2D a v pásmu `60+` se poměr obrací v důsledku vyššího dožití žen._

| Věkové pásmo | Celkem | Muži / chlapci | Podíl mužů | Ženy / dívky | Podíl žen |
| ------------ | -----: | -------------: | ---------: | -----------: | --------: |
| 0-19 let     |  5 193 |          2 828 |     54,5 % |        2 365 |    45,5 % |
| 20-29 let    |  4 645 |          2 556 |     55,0 % |        2 089 |    45,0 % |
| 30-39 let    |  6 142 |          3 409 |     55,5 % |        2 733 |    44,5 % |
| 40-49 let    |  7 302 |          4 446 |     60,9 % |        2 856 |    39,1 % |
| 50-59 let    |  8 359 |          5 201 |     62,2 % |        3 158 |    37,8 % |
| 60+ let      | 36 468 |         16 944 |     46,5 % |       19 524 |    53,5 % |

### Rychlost nasazení senzoru a pumpy v 1. roce záchytu mládeže 0–19 let (2013–2025)

První výskyt `id_pacient` v NDR (čistě inzulinová kohorta `0–19 let` po 3letém vstupním filtračním období `2010–2012`, soubor `t1d-ndr-onset-adoption.csv`). Rychlý nárůst podílu senzorů po roce 2019 odráží rozšíření jejich úhrad ze zdravotního pojištění; v roce `2022` (`n = 754`) se v registru poprvé objevilo o 148 dětí více než v roce 2021 a o 214 více než v roce 2023 (registr neuvádí důvod ani státní příslušnost, rok 2022 proto nečtěte jako skok v počtu nových onemocnění); rok `2025` nemá uzavřené `Y+1`:

| Rok záchytu | Nově zachycené děti |               Senzor v Y0 | Pumpa v Y0 |        Pumpa + rtCGM v Y0 |              Senzor v Y+1 | Pumpa v Y+1 |
| ----------- | ------------------: | ------------------------: | ---------: | ------------------------: | ------------------------: | ----------: |
| 2013        |                 407 |                       0 % |     1,23 % |                       0 % | skryto (ochrana soukromí) |      4,64 % |
| 2014        |                 380 | skryto (ochrana soukromí) |     1,84 % | skryto (ochrana soukromí) |                    6,65 % |      9,97 % |
| 2015        |                 471 |                     1,7 % |     2,12 % | skryto (ochrana soukromí) |                   14,22 % |     10,38 % |
| 2016        |                 450 |                    6,22 % |        4 % |                    2,22 % |                    23,6 % |     11,21 % |
| 2017        |                 456 |                    9,21 % |     1,54 % | skryto (ochrana soukromí) |                   45,41 % |      7,57 % |
| 2018        |                 437 |                   39,13 % |     3,66 % |                    1,83 % |                   78,37 % |     11,63 % |
| 2019        |                 474 |                   72,78 % |     5,49 % | skryto (ochrana soukromí) |                   90,67 % |     14,75 % |
| 2020        |                 576 |                   84,38 % |     5,38 % | skryto (ochrana soukromí) |                   95,58 % |     16,46 % |
| 2021        |                 606 |                    93,4 % |     7,76 % | skryto (ochrana soukromí) |                   97,15 % |     20,27 % |
| 2022        |                 754 |                   89,52 % |     8,89 % |                     6,9 % |                   96,65 % |     27,95 % |
| 2023        |                 540 |                   92,22 % |    13,89 % | skryto (ochrana soukromí) |                   98,09 % |     30,02 % |
| 2024        |                 532 |                   93,61 % |    16,73 % |                   15,79 % |                   98,47 % |     41,57 % |
| 2025        |                 525 |                   95,05 % |     25,9 % |                   24,38 % |                neuzavřeno |  neuzavřeno |

### Věk při prvním záchytu diabetu léčeného čistě inzulinem (2015–2024, 0–59 let, `t1d-ndr-onset-by-age`)

Rozdělení nově zachycených pojištěnců čistě na inzulinu (`A10A` bez `A10B` a fixních kombinací `A10AE5*`) podle věku při 1. výskytu v NDR po 5letém vstupním filtračním období `2010–2014` (doporučení NZIP 1768 proti falešné incidenci). Sloupec `trvale na inzulinu (Y0 + Y+1)` vyžaduje čistě inzulinovou léčbu i v následujícím roce, čímž odfiltruje zhruba 80 % nových ženských záznamů ve věku 20–39 let (převážně přechodného těhotenského diabetu GDM). V pásmu 0–39 let připadá zhruba **60,0 %** trvalých nových záchytů na dětství a dospívání (`0–19` let) a **40,0 %** na mladou dospělost (`20–39` let; od 40 let výše roste v datech příměs diabetu 2. typu nasazeného přímo na inzulin a pozdního autoimunitního diabetu LADA; v roce 2022 se v registru objevilo skokově více nových záznamů, registr ale důvod ani státní příslušnost neeviduje):

| Věk při záchytu | Nově zachyceno (Y0, 10 let) | Trvale na inzulinu (Y0 + Y+1) | Roční průměr (Y0 + Y+1) | Podíl na 0–39 let | Muži (Y0 + Y+1) | Ženy (Y0 + Y+1) |
| --------------- | --------------------------: | ----------------------------: | ----------------------: | ----------------: | --------------: | --------------: |
| 0-4 let         |                         801 |                           778 |                    77,8 |            9,34 % |             428 |             350 |
| 5-9 let         |                       1 567 |                         1 518 |                   151,8 |           18,23 % |             765 |             753 |
| 10-14 let       |                       1 859 |                         1 769 |                   176,9 |           21,24 % |           1 022 |             747 |
| 15-19 let       |                       1 069 |                           933 |                    93,3 |            11,2 % |             614 |             319 |
| 20-24 let       |                       1 172 |                           728 |                    72,8 |            8,74 % |             429 |             299 |
| 25-29 let       |                       2 129 |                           878 |                    87,8 |           10,54 % |             541 |             337 |
| 30-34 let       |                       2 854 |                           848 |                    84,8 |           10,18 % |             532 |             316 |
| 35-39 let       |                       2 684 |                           876 |                    87,6 |           10,52 % |             585 |             291 |
| 40-44 let       |                       1 788 |                           857 |                    85,7 |                 - |             602 |             255 |
| 45-49 let       |                       1 451 |                           865 |                    86,5 |                 - |             604 |             261 |
| 50-54 let       |                       1 323 |                           786 |                    78,6 |                 - |             549 |             237 |
| 55-59 let       |                       1 381 |                           807 |                    80,7 |                 - |             516 |             291 |

## 7. Hospitalizace s hlavní diagnózou E10 (NRHOSP NR-05-01, 2010–2024)

Kompletní řada 31 kalendářních let od roku 1994 je v `data/processed/t1d-hospitalizations-e10.csv`. Uvádí počty hospitalizačních případů s hlavní diagnózou E10 (nikoliv unikátních osob; hospitalizace, kde je E10 jen vedlejší diagnózou, registr NR-05-01 neobsahuje). **Pozor na interpretaci:** postupný pokles po roce 2010 se týká hlavně seniorů 60+ a nejspíš odráží odklon od staršího kódování inzulinovaného T2D jako E10. Skokový zlom v letech 2020–2021 přišel v době pandemie COVID-19 a nástupu úhradového systému CZ-DRG; skládání případů ÚZIS sjednocuje zpětně, takže zlom nevzniká ze skládání, a jeho příčinu otevřená data neukazují; v roce 2024 šlo u dětí 0–19 let o 42 % neodkladných, 39,8 % plánovaných a 18,2 % ostatních či překladových přijetí (důvod přijetí registr NR-05-01 neuvádí):

| Rok  | Hospitalizace E10 celkem | Neodkladné (akutní) | Podíl akutních | Z toho 0–19 let | Akutní 0–19 let |
| ---- | -----------------------: | ------------------: | -------------: | --------------: | --------------: |
| 2010 |                   13 199 |               5 063 |        38,36 % |           1 350 |             617 |
| 2011 |                   12 106 |               4 611 |        38,09 % |           1 312 |             566 |
| 2012 |                   11 344 |               4 415 |        38,92 % |           1 269 |             522 |
| 2013 |                   10 986 |               4 572 |        41,62 % |           1 249 |             548 |
| 2014 |                   10 061 |               3 985 |        39,61 % |           1 230 |             500 |
| 2015 |                    8 780 |               3 494 |        39,79 % |           1 371 |             622 |
| 2016 |                    7 872 |               3 127 |        39,72 % |           1 338 |             605 |
| 2017 |                    7 246 |               3 103 |        42,82 % |           1 279 |             589 |
| 2018 |                    6 556 |               2 841 |        43,33 % |           1 296 |             581 |
| 2019 |                    6 045 |               2 615 |        43,26 % |           1 391 |             614 |
| 2020 |                    4 117 |               1 936 |        47,02 % |           1 272 |             586 |
| 2021 |                    3 456 |               1 615 |        46,73 % |           1 420 |             619 |
| 2022 |                    3 802 |               1 802 |         47,4 % |           1 519 |             660 |
| 2023 |                    3 879 |               1 782 |        45,94 % |           1 673 |             701 |
| 2024 |                    3 673 |               1 725 |        46,96 % |           1 575 |             661 |

### 4znakové akutní hospitalizace podle podkódu MKN-10 E10.0–E10.9 (2025, NRHZS NR-04-40, pokrytí 2010–2025)

_Akutní hospitalizační případy z NRHZS (metodika CZ-DRG; nezahrnuje následnou/dlouhodobou péči ani samoplátce). Bez `id_pacient` neoddělí DKA při prvním záchytu (manifestaci) od opakované DKA u již známého T1D. Celá 16letá řada je v `data/processed/t1d-hospitalizations-e10-subcodes.csv` (`< 5` SDC):_

| MKN-10  | Podkód                     | Celkem | Podíl z roku |                  0–19 let |                 20–39 let |                 40–59 let |                   60+ let |                      Muži |                      Ženy |
| ------- | -------------------------- | -----: | -----------: | ------------------------: | ------------------------: | ------------------------: | ------------------------: | ------------------------: | ------------------------: |
| `E10.0` | Kóma                       |    118 |       3,38 % |                        17 |                        33 |                        31 |                        37 |                        69 |                        49 |
| `E10.1` | Ketoacidóza (DKA)          |    971 |      27,79 % |                       395 |                       348 |                       160 |                        68 |                       557 |                       414 |
| `E10.2` | Ledvinné komplikace        |     15 |       0,43 % |                         0 | skryto (ochrana soukromí) | skryto (ochrana soukromí) |                         9 |                         5 |                        10 |
| `E10.3` | Oční komplikace            |     24 |       0,69 % | skryto (ochrana soukromí) |                        13 | skryto (ochrana soukromí) | skryto (ochrana soukromí) |                        10 |                        14 |
| `E10.4` | Neurologické komplikace    |     84 |        2,4 % | skryto (ochrana soukromí) | skryto (ochrana soukromí) |                        30 |                        38 |                        42 |                        42 |
| `E10.5` | Komplikace periferních cév |     18 |       0,52 % |                         0 | skryto (ochrana soukromí) | skryto (ochrana soukromí) |                        10 | skryto (ochrana soukromí) | skryto (ochrana soukromí) |
| `E10.6` | Jiné určené komplikace     |    381 |       10,9 % |                       265 |                        64 |                        28 |                        24 |                       217 |                       164 |
| `E10.7` | Mnohočetné komplikace      |    280 |       8,01 % | skryto (ochrana soukromí) | skryto (ochrana soukromí) |                        94 |                       100 |                       156 |                       124 |
| `E10.8` | Neurčené komplikace        |    374 |       10,7 % |                        80 |                       140 |                        80 |                        74 |                       216 |                       158 |
| `E10.9` | Bez komplikací             |  1 229 |      35,17 % |                       926 |                       153 |                        91 |                        59 |                       616 |                       613 |

### Těhotenství s diabetem podle 4znakové diagnózy O24.0–O24.9 (2025, NRHZS NR-04-40, pokrytí 2010–2025)

_Otevřený Národní registr rodiček (`NR-12-16`) uvádí pouze binární příznak diabetu bez rozlišení typu. Ze 4znakových akutních hospitalizací `NR-04-40` (`t1d-pregnancy-hospitalizations-o24.csv`) lze oddělit pregestační diabetes léčený inzulinem (`O24.0`, zahrnuje DM1 i část inzulinem léčeného DM2) od gestačního diabetu (`O24.4`). Jde o hospitalizační případy s hlavní diagnózou `O24` (nikoliv o všechny porody žen s DM1, protože při samotném porodu bývá na pozici hlavní diagnózy často vykázána porodnická diagnóza `O80–O84`). Sloupec `with_surgery_cases` zachycuje jen obecný příznak operace bez kódu výkonu. Výrazný pokles akutních hospitalizací pro `O24.4` od roku 2010 může souviset s přesunem diagnostiky a nastavení léčby gestačního diabetu do ambulantní péče; registr to neměří:_

| MKN-10  | Podkód                                                  |                    Celkem |                 Do 29 let |                   30+ let |                 S operací |           Podíl s operací |
| ------- | ------------------------------------------------------- | ------------------------: | ------------------------: | ------------------------: | ------------------------: | ------------------------: |
| `O24.0` | Existující diabetes mellitus 1. typu (pregestační T1D)  |                        19 |                         8 |                        11 |                         8 |                   42,11 % |
| `O24.1` | Existující diabetes mellitus 2. typu (pregestační T2D)  | skryto (ochrana soukromí) | skryto (ochrana soukromí) | skryto (ochrana soukromí) | skryto (ochrana soukromí) | skryto (ochrana soukromí) |
| `O24.2` | Existující diabetes mellitus spojený s podvýživou       |                         0 |                         0 |                         0 |                         0 |                         - |
| `O24.3` | Existující diabetes mellitus neurčený                   | skryto (ochrana soukromí) | skryto (ochrana soukromí) | skryto (ochrana soukromí) | skryto (ochrana soukromí) | skryto (ochrana soukromí) |
| `O24.4` | Diabetes mellitus vzniklý v těhotenství (gestační, GDM) |                       223 |                        80 |                       143 |                        49 |                   21,97 % |
| `O24.9` | Diabetes mellitus v těhotenství neurčený                | skryto (ochrana soukromí) | skryto (ochrana soukromí) | skryto (ochrana soukromí) | skryto (ochrana soukromí) | skryto (ochrana soukromí) |

## 8. Klíčové diabetologické výkony u diagnózy E10 (2025, NR-04-77, pokrytí 2021–2025)

Výkony odbornosti 103 (diabetologie), sesterské výkony odbornosti 911 (`06130`, `06131`, `06145`) a VZP-specifické kódy: signální pásma HbA1c (`13111`–`13114`, pouze ambulance v dobrovolném bonifikačním programu VZP PLUS – Diabetes) a AI screening retinopatie (`13117`–`13119`, ambulance se zvláštním smluvním dodatkem VZP pro fundus kameru s AI). Bodové výkony mají `total_czk = null`. Počty unikátních pacientů se nikdy nesčítají napříč různými kódy výkonů:

| Kód výkonu | Název výkonu                                                                             |         Unikátní pacienti |            Počet kontaktů |             Vykázané body |
| ---------- | ---------------------------------------------------------------------------------------- | ------------------------: | ------------------------: | ------------------------: |
| `13022`    | Cílené vyšetření diabetologem                                                            |                    50 666 |                   124 688 |                68 831 640 |
| `13051`    | Cílená edukace diabetika                                                                 |                    43 733 |                    99 056 |                58 257 864 |
| `13077`    | Opakované kontinuální monitorování glykémie pomocí senzoru                               |                    25 749 |                    65 460 |                53 286 068 |
| `13023`    | Kontrolní vyšetření diabetologem                                                         |                    17 687 |                    36 857 |                10 172 532 |
| `13083`    | Nastavení bolusového kalkulátoru pro flexibilní dávkování inzulínu                       |                     8 904 |                    18 692 |                 6 771 934 |
| `13024`    | Vyšetření rizika syndromu diabetické nohy                                                |                     7 527 |                     7 531 |                 2 733 753 |
| `13026`    | Vyhodnocení glykemických profilů z glukometru pomocí počítače                            |                     7 177 |                    13 293 |                 2 631 016 |
| `13082`    | Vyšetření pacienta s rizikem poruchy rozpoznávání hypoglykémie                           |                     6 820 |                    13 799 |                 3 761 488 |
| `13081`    | Optimalizace nastavení inzulinové pumpy                                                  |                     6 601 |                    14 404 |                 3 925 504 |
| `13114`    | (VZP) Signální výkon pro hodnotu HbA1c od 60 mmol/mol                                    |                     4 537 |                     7 250 |                         0 |
| `13111`    | (VZP) Signální výkon pro hodnotu HbA1c nižší než 53 mmol/mol                             |                     4 293 |                     6 784 |                         0 |
| `13118`    | (VZP) Vyšetření diabetické retinopatie pomocí AI analýzy snímků sítnice – negativní      |                     4 148 |                     4 157 |                 2 154 339 |
| `06145`    | Reedukace pacienta s diabetem mellitem a jemu blízkých osob (odb. 911)                   |                     4 014 |                     7 649 |                 3 370 444 |
| `13021`    | Komplexní vyšetření diabetologem                                                         |                     2 968 |                     3 114 |                 3 409 830 |
| `13075`    | Profesionální kontinuální monitorace pomocí glukózového senzoru                          |                     2 540 |                     3 563 |                11 941 762 |
| `13112`    | (VZP) Signální výkon pro hodnotu HbA1c od 53 do 56 mmol/mol                              |                     1 905 |                     2 446 |                         0 |
| `13113`    | (VZP) Signální výkon pro hodnotu HbA1c od 56 do 60 mmol/mol                              |                     1 676 |                     2 006 |                         0 |
| `13055`    | Ošetření pacienta se syndromem diabetické nohy lékařem                                   |                       732 |                     2 797 |                 1 383 200 |
| `13117`    | (VZP) Vyšetření diabetické retinopatie pomocí AI analýzy snímků sítnice – pozitivní      |                       605 |                       605 |                   313 302 |
| `06130`    | Ošetření hyperkeratóz a preulcerativních lézí u diabetiků (odb. 911)                     |                       339 |                       729 |                   248 200 |
| `13065`    | Měření transkutánního tlaku kyslíku (TcPO2, na jedné končetině)                          |                       339 |                       418 |                   564 686 |
| `13119`    | (VZP) Vyšetření diabetické retinopatie pomocí AI analýzy snímků sítnice – nehodnotitelný |                       147 |                       147 |                    75 999 |
| `13053`    | Týmová strukturovaná skupinová edukace diabetiků                                         |                       146 |                       234 |                   164 034 |
| `06131`    | Speciální ošetření diabetické ulcerace (odb. 911)                                        |                        63 |                       127 |                    41 448 |
| `13073`    | Zhotovení speciálních kontaktních fixací a dlah u syndromu diabetické nohy               |                        13 |                        17 |                    25 959 |
| `13067`    | Ošetření a převaz rány s aplikací amniové membrány                                       |                        10 |                        12 |                    10 524 |
| `13025`    | Transplantace Langerhansových ostrůvků                                                   |                         6 |                         6 |                 1 119 474 |
| `13078`    | Implantace podkožního glukózového senzoru                                                | skryto (ochrana soukromí) | skryto (ochrana soukromí) | skryto (ochrana soukromí) |

### 4letý vývoj preventivní a edukační péče u diagnózy E10 (2021–2025, 5 ročníků, NR-04-77)

_Každý řádek uvádí unikátní pacienty s vykázaným výkonem a hlavní diagnózou `E10` v daném kalendářním roce; **řádky nikdy nesčítejte mezi sebou** (jeden pacient má typicky více výkonů ročně). Kódy `13117`–`13119` (AI screening retinopatie) platí pouze u pojištěnců VZP ČR v ambulancích se smluvním dodatkem VZP pro fundus kameru s AI (ne celá ČR):_

| Kód     | Výkon                                                                                    |   2021 |   2022 |   2023 |   2024 |   2025 |
| ------- | ---------------------------------------------------------------------------------------- | -----: | -----: | -----: | -----: | -----: |
| `13022` | Cílené vyšetření diabetologem                                                            | 53 697 | 50 956 | 50 309 | 50 367 | 50 666 |
| `13051` | Cílená edukace diabetika                                                                 | 45 652 | 43 368 | 43 442 | 43 389 | 43 733 |
| `13053` | Týmová strukturovaná skupinová edukace diabetiků                                         |     85 |    145 |    126 |    211 |    146 |
| `13024` | Vyšetření rizika syndromu diabetické nohy                                                |  5 535 |  5 884 |  6 409 |  6 938 |  7 527 |
| `13055` | Ošetření pacienta se syndromem diabetické nohy lékařem                                   |  1 107 |    960 |    902 |    808 |    732 |
| `06130` | Ošetření hyperkeratóz a preulcerativních lézí u diabetiků (odb. 911)                     |    252 |    367 |    377 |    372 |    339 |
| `06131` | Speciální ošetření diabetické ulcerace (odb. 911)                                        |     95 |    123 |    101 |     72 |     63 |
| `81675` | UACR (poměr albumin/kreatinin v moči)                                                    | 27 490 | 28 214 | 28 694 | 29 864 | 32 408 |
| `81449` | Glykovaný hemoglobin (HbA1c)                                                             | 64 576 | 62 494 | 58 557 | 55 235 | 52 740 |
| `13117` | (VZP) Vyšetření diabetické retinopatie pomocí AI analýzy snímků sítnice – pozitivní      |      - |      - |    298 |    749 |    605 |
| `13118` | (VZP) Vyšetření diabetické retinopatie pomocí AI analýzy snímků sítnice – negativní      |      - |      - |  1 117 |  3 335 |  4 148 |
| `13119` | (VZP) Vyšetření diabetické retinopatie pomocí AI analýzy snímků sítnice – nehodnotitelný |      - |      - |     60 |    113 |    147 |

### Srovnání všech typů diabetu v MKN-10 (E10–E14, O24, P70; výkony 2025 a hospitalizace 2024)

Celá víceletá řada `2021–2025` je v `data/processed/t1d-diabetes-types-overview.csv`. Sloupce z `NR-04-77` jsou unikátní pacienti u jednoho výkonu (nikdy je nesčítejte mezi sebou); `13081` podhodnocuje reálný počet uživatelů pump (část péče se vykazuje pod jiným výkonem či pediatrií), `E11` nezahrnuje pacienty léčené jen u praktika (`odb. 001`), `O24` zahrnuje kromě GDM i pregestační T1D/T2D (`O24.0`/`O24.1`), `E12` je v ČR reziduální kódovací artefakt a `P70` tvoří novorozenecké hypoglykémie (`P70.0`–`P70.1`, `P70.3`–`P70.4`) vedle raritního neonatálního diabetu (`P70.2`). `LADA` a `MODY` nemají vlastní 3znakový kód MKN-10:

| MKN-10 | Typ diabetu                                                             |     Kontrola 13022 (2025) |        Pumpa 13081 (2025) | HbA1c 81449 (2025) | Hospitalizace (2024) | Z toho akutní (%) |
| ------ | ----------------------------------------------------------------------- | ------------------------: | ------------------------: | -----------------: | -------------------: | ----------------: |
| `E10`  | Diabetes 1. typu (T1D; zahrnuje i část LADA)                            |                    50 666 |                     6 601 |             52 740 |                3 673 |           46,96 % |
| `E11`  | Diabetes 2. typu (T2D; v časné fázi někdy i LADA / MODY)                |                   411 624 |                       238 |            648 154 |                7 503 |           48,81 % |
| `E12`  | Diabetes mellitus spojený s podvýživou                                  |                       101 | skryto (ochrana soukromí) |                199 |                   16 |           68,75 % |
| `E13`  | Jiný určený diabetes (Typ 3c / pankreatogenní, CFRD, PTDM, část MODY)   |                     2 428 |                        33 |              2 639 |                  234 |           54,27 % |
| `E14`  | Neurčený diabetes mellitus                                              |                       736 |                         0 |              2 220 |                  146 |           64,38 % |
| `O24`  | Diabetes v těhotenství (GDM O24.4 + pregestační T1D/T2D)                |                     8 994 |                        81 |              9 341 |                  225 |           14,67 % |
| `P70`  | Přechodné poruchy glykémie novorozence (vč. neonatálního diabetu P70.2) | skryto (ochrana soukromí) |                         0 |                  5 |                   66 |           24,24 % |

### Unikátní pacienti s hlavní diagnózou E10 podle klinických odborností (ÚZIS NR-04-79, 2010–2025)

Na rozdíl od výkonové sady `NR-04-78` je tabulka `t1d-patients-by-specialty` (`NR-04-79`) na straně ÚZIS ČR přímo očištěna o duplicity na jednoho unikátního pacienta v kombinaci `(rok, odbornost, hlavní diagnóza E10)`. Počty pacientů se nikdy nesmějí sčítat napříč odbornostmi (tentýž pacient v jednom roce navštíví diabetologa i očního lékaře) a u dospělých odrážejí také známý historický překryv kódování `E10` u části inzulinem léčeného diabetu 2. typu.

| Kód   | Klinická odbornost                          | Skupina péče                                                              |   2010 |       2025 |
| ----- | ------------------------------------------- | ------------------------------------------------------------------------- | -----: | ---------: |
| `103` | Diabetologie                                | Diabetologie, endokrinologie, interna a ambulantní pediatrie              | 86 033 | **53 353** |
| `705` | Oftalmologie (oční)                         | Screening a léčba orgánových komplikací (oční, cévní, ledviny, nervy)     | 27 974 | **15 484** |
| `101` | Vnitřní lékařství                           | Diabetologie, endokrinologie, interna a ambulantní pediatrie              | 19 876 | **10 539** |
| `001` | Všeobecné praktické lékařství               | Primární péče (všeobecní praktici a PLDD)                                 | 12 861 |  **6 997** |
| `501` | Chirurgie                                   | Screening a léčba orgánových komplikací (oční, cévní, ledviny, nervy)     |  4 961 |  **1 900** |
| `209` | Neurologie                                  | Screening a léčba orgánových komplikací (oční, cévní, ledviny, nervy)     |  4 480 |  **1 572** |
| `301` | Dětské lékařství (ambulantní)               | Diabetologie, endokrinologie, interna a ambulantní pediatrie              |  1 229 |  **1 234** |
| `104` | Endokrinologie                              | Diabetologie, endokrinologie, interna a ambulantní pediatrie              |    784 |    **749** |
| `102` | Angiologie                                  | Screening a léčba orgánových komplikací (oční, cévní, ledviny, nervy)     |    614 |    **611** |
| `002` | Praktické lékařství pro děti a dorost       | Primární péče (všeobecní praktici a PLDD)                                 |    362 |    **563** |
| `1H1` | Vnitřní lékařství (lůžková péče H typu)     | Urgentní příjem a lůžková oddělení nemocnic                               |  3 259 |    **487** |
| `108` | Nefrologie                                  | Screening a léčba orgánových komplikací (oční, cévní, ledviny, nervy)     |  1 192 |    **418** |
| `719` | Urgentní příjem                             | Urgentní příjem a lůžková oddělení nemocnic                               |      - |    **374** |
| `107` | Kardiologie                                 | Screening a léčba orgánových komplikací (oční, cévní, ledviny, nervy)     |    507 |    **273** |
| `1F1` | Vnitřní lékařství (standardní lůžka F typu) | Urgentní příjem a lůžková oddělení nemocnic                               |  1 086 |    **259** |
| `006` | Klinická farmacie                           | Psychologie, nutriční péče, gynekologie, klinická farmacie a fyzioterapie |      - |    **220** |
| `3F1` | Dětské lékařství (lůžková péče)             | Urgentní příjem a lůžková oddělení nemocnic                               |    202 |    **174** |
| `3H1` | Dětské lékařství (lůžková péče H typu)      | Urgentní příjem a lůžková oddělení nemocnic                               |    169 |    **141** |

## 9. Ověření původu dat (SHA-256)

Poznámka: data za rok **2026** jsou zatím předběžná (uzavřeno po Q2).

| Zdroj                     | Poslední změna                | SHA-256 (začátek)  |
| ------------------------- | ----------------------------- | ------------------ |
| `uzis-nr-04-82`           | Thu, 22 Oct 2026 06:28:48 GMT | `27c90d74417c5221` |
| `uzis-nr-04-82-2024`      | Fri, 10 Jul 2026 05:54:04 GMT | `b0eb67df1f835c9e` |
| `uzis-nr-04-80`           | Tue, 24 Nov 2026 14:15:08 GMT | `a52809b819eaa03c` |
| `uzis-nr-04-80-2024`      | Thu, 09 Jul 2026 22:22:38 GMT | `275cc6681278777c` |
| `uzis-nr-18-01`           | Thu, 09 Jul 2026 07:13:58 GMT | `aeda6a52a44a98f1` |
| `uzis-nr-05-01`           | Fri, 31 Oct 2025 09:56:59 GMT | `ebdc02ebe5fc0ee0` |
| `uzis-nr-04-40`           | Wed, 04 Nov 2026 09:00:23 GMT | `b5547f8b77ad26cf` |
| `uzis-nr-23-01`           | Wed, 04 Nov 2026 10:01:37 GMT | `258e455c4f9b101b` |
| `uzis-nr-04-09`           | Mon, 09 Nov 2026 12:37:52 GMT | `ac43f8b242d91508` |
| `uzis-nr-04-28`           | Wed, 18 Nov 2026 06:57:50 GMT | `36aae130c9090dad` |
| `uzis-nr-04-30`           | Wed, 18 Nov 2026 06:59:46 GMT | `ab0ee4f92ae15a1c` |
| `uzis-nr-04-77`           | Wed, 18 Nov 2026 07:06:16 GMT | `1595dcc656abab83` |
| `uzis-nr-04-78`           | Wed, 18 Nov 2026 07:06:41 GMT | `6097d5524fc4a2ce` |
| `uzis-nr-04-79`           | Wed, 18 Nov 2026 07:07:03 GMT | `52fcabde23cb06fb` |
| `uzis-nr-04-79-2020`      | Mon, 16 Nov 2026 18:19:12 GMT | `7abea3e97525111a` |
| `uzis-nr-04-79-2010-2019` | Tue, 11 Aug 2026 07:16:33 GMT | `c438c844fb5f7e02` |
| `uzis-nr-04-38`           | Thu, 17 Dec 2026 14:55:39 GMT | `86cc0b235eaf0e2a` |
| `uzis-nr-04-46`           | Wed, 18 Nov 2026 07:01:57 GMT | `e6c9b34b1821421b` |
| `uzis-nr-04-68`           | Thu, 22 Oct 2026 06:24:09 GMT | `4cf63cb9f72896b3` |
| `uzis-nr-01-06`           | Fri, 01 Jan 2027 06:06:20 GMT | `6103d21bd894b861` |
| `uzis-nr-01-06-2025`      | Mon, 03 Nov 2025 06:46:11 GMT | `6430b3a969814288` |
| `uzis-nr-01-06-2026`      | Tue, 01 Dec 2026 06:05:59 GMT | `e13480083557c99a` |
| `csu-oby02d`              | Wed, 16 Sep 2026 04:01:44 GMT | `882200b3273c913e` |
| `csu-oby04bcr`            | Tue, 27 Oct 2026 05:01:03 GMT | `b9534272718a1b02` |
| `csu-oby04pric05`         | Fri, 09 Oct 2026 04:02:50 GMT | `a5a31584f43e746b` |
| `vzp-pzt-poukaz`          | Thu, 31 Dec 2026 11:18:07 GMT | `60a604cdba0af6e2` |
| `vzp-pzt-prev`            | Mon, 30 Nov 2026 11:12:09 GMT | `f77958f2a41f4076` |
| `vzp-pzt-2026`            | Mon, 30 Nov 2026 11:12:09 GMT | `f77958f2a41f4076` |
| `vzp-pzt-2025`            | Wed, 22 Jan 2025 12:18:07 GMT | `c726d74cc6bae68a` |
| `vzp-pzt-2024`            | Mon, 15 Jan 2024 09:57:45 GMT | `695d618448579804` |
| `vzp-pzt-2023`            | Tue, 31 Jan 2023 10:05:44 GMT | `1c4a463c9d673f77` |
| `vzp-pzt-2021`            | Tue, 30 Nov 2021 10:47:45 GMT | `d429a322d00d0ae8` |
| `sukl-erecept-vydej-2018` | Tue, 25 Aug 2026 10:56:30 GMT | `0f0661fa5acab2f3` |
| `sukl-erecept-vydej-2019` | Tue, 25 Aug 2026 10:56:29 GMT | `5bc01978639145fa` |
| `sukl-erecept-vydej-2020` | Tue, 25 Aug 2026 10:56:29 GMT | `06aaa3be912bc5ab` |
| `sukl-erecept-vydej-2021` | Tue, 25 Aug 2026 10:56:29 GMT | `37e04467e4c97c24` |
| `sukl-erecept-vydej-2022` | Tue, 25 Aug 2026 10:56:32 GMT | `7d1233adedda1391` |
| `sukl-erecept-vydej-2023` | Tue, 25 Aug 2026 10:56:33 GMT | `3f890b92907e864b` |
| `sukl-erecept-vydej-2024` | Tue, 25 Aug 2026 10:56:34 GMT | `83368e86783ebf15` |
| `sukl-erecept-vydej-2025` | Tue, 25 Aug 2026 10:56:34 GMT | `67e520b122373b8b` |
| `sukl-erecept-vydej-2026` | Wed, 09 Dec 2026 18:32:34 GMT | `3ee7891021460e06` |
| `sukl-dlp`                | Wed, 23 Dec 2026 14:18:21 GMT | `8b4c1a6f2e031d87` |
