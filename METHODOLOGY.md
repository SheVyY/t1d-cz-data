# Metodika a známá omezení dat

Tento dokument popisuje pravidla zpracování dat o **diabetu 1. typu (MKN-10 `E10`) v České republice** v repozitáři `t1d-cz-data` v souladu s oficiálními metodickými listy ÚZIS ČR, [zákonem č. 288/2025 Sb.](https://www.e-sbirka.cz/sb/2025/288) a standardy otevřených dat DIA (`data.gov.cz`).

**Obsah:** [1. Oficiální metodiky](#1-primární-oficiální-metodiky-úzis-čr) · [2. Pravidla NRHZS](#2-klíčová-metodická-pravidla-nrhzs-proč-nelze-sčítat-řádky) · [3. Úhrady a limity VZP](#3-úhrady-zdravotních-pojišťoven-zákonný-seznam-zp-vzp-čr-pzt-a-rozdíly-zp-201213) · [4. Pracoviště a dojíždění](#4-pracoviště-diabetologie-nr-01-06-nrpzs) · [5. Dlouhodobé registry a odhad T1D](#5-dlouhodobé-registry-ndr-nr-18-01-hospitalizace-nr-05-01-a-výkony-nr-04-77) ([Kolik lidí má T1D?](#kolik-lidí-má-v-česku-cukrovku-1-typu-odhad-z-nr-04-77-vs-nr-18-01)) · [6. Statistická omezení](#6-statistická-omezení-pro-výzkum-a-závěrečné-práce) · [7. Kvalita a reprodukovatelnost](#7-kontrola-kvality-šetrné-stahování-a-reprodukovatelnost)

## 1. Primární oficiální metodiky ÚZIS ČR

Zpracování vychází přímo z oficiálních metodických popisů ÚZIS ČR (datum distribuce stažených souborů eviduje strojově `data/processed/provenance.json`):

- **`NR-04-82` (metodika `2026-01.01`, 28. 1. 2026; distribuce přes Q2 2026):** Vysoudil M., Jarkovský J., Klika P., Klimeš D., Mužík J., Komenda M., Dušek L. _Zdravotnické prostředky – unikátní pacienti dle věku a diagnózy._ NZIP / ÚZIS ČR.
- **`NR-04-80` (metodika `2026-03.01`, 2. 7. 2026; distribuce přes Q2 2026):** Vysoudil M. et al. _Hromadně vyráběné léčivé přípravky – unikátní pacienti dle věku a diagnózy._ NZIP / ÚZIS ČR.
- **`NR-18-01` (NDR, aktualizace 9. 7. 2026; 16 ročníků 2010–2025):** ÚZIS ČR. _Epidemiologie diabetes mellitus (Národní diabetologický registr, odvozen z dokladových vět AB/AC NRHZS)._ NZIP / ÚZIS ČR.
- **`NR-05-01` (NRHOSP, metodika 3. 11. 2025; distribuce 31. 10. 2025; 31 ročníků 1994–2024):** Davidová H. et al. _Hospitalizační případy v ČR v dlouhodobé časové řadě od roku 1994._ NZIP / ÚZIS ČR.
- **`NR-04-77` a `NR-04-78` (NRHZS, aktualizace 18. 11. 2026; 2021–2025):** ÚZIS ČR. _Výkony zdravotní péče dle hlavní diagnózy_ a _dle hlavní diagnózy a odbornosti._ NZIP / ÚZIS ČR.
- **`NR-04-79` (NRHZS, živá sada 2021–2025 + neměnné archivy 2020 a 2010–2019):** ÚZIS ČR. _Přehled vykázaných hlavních diagnóz dle odbornosti._ NZIP / ÚZIS ČR.

## 2. Klíčová metodická pravidla NRHZS (proč nelze sčítat řádky)

### Pravidlo A: Zákaz sčítání unikátních pacientů napříč řádky

Oficiální metodika ÚZIS (kap. 1.3) výslovně stanovuje:

> „Datová sada neumožňuje vytvářet další kategorie unikátního počtu pacientů, neboť jednotlivé řádky není možné žádným způsobem a v žádném případě sčítat.“

Jeden pacient může během roku změnit senzor, mít více podkódů komplikací (`E100`–`E109`, `E1074`) nebo užívat více inzulinů současně (např. bazální a bolusový). Automatizované zpracování proto nikdy nesčítá unikátní pacienty napříč kódy, podkódy MKN-10 ani doklady. Každý výstupní ukazatel čte výhradně nativní agregaci ÚZIS deduplikovanou podle klíče v názvu sloupce:

- `(rok, kod, vek) -> rok_kod_vek`
- `(rok, typ, vek) -> rok_typ_vek`
- `(rok, ATC, vek) -> rok_ATC_vek`
- `(rok, kod, doklad, diagnoza) -> rok_kod_doklad_diagnoza`
- `(rok, ATC, doklad, diagnoza) -> rok_ATC_doklad_diagnoza`

### Pravidlo B: Vyplňování diagnózy (`doklad 10` eRecept vs. `doklad 13` poukaz) a zkreslení `E10`

Oficiální metodika ÚZIS (kap. 1.4) upozorňuje, že diagnóza nemusí být součástí receptů (`doklad 10`) ani poukazů (`doklady 12–14`). Empirická kontrola nad surovými soubory ÚZIS (`2024–2026 Q2`) ukazuje zásadní rozdíl mezi léky a diabetologickými pomůckami:

- **Léčiva (`NR-04-80`, `doklad 10` eRecept):** diagnóza skutečně chybí u naprosté většiny pacientů (např. u inzulinu degludek `A10AE06` v roce 2025 chybí u **84,5 %** pacientů). Tabulka `t1d-insulins-e10.csv` proto zachycuje pouze výběrovou podmnožinu receptů s dobrovolně vyplněnou diagnózou.
- **Diabetologické pomůcky skupiny 05 (`NR-04-82`, `doklad 13` poukaz):** kvůli indikační kontrole pojišťoven je MKN-10 naopak vyplněna v **99,999 %** záznamů (`151 514 / 151 516`). Naopak v `t1d-devices-e10.csv` i `t1d-insulins-e10.csv` se projevuje **kódovací zkreslení `E10`** (část ambulancí historicky vykazuje inzulinovaný T2D nebo LADA jako `E10`, což vysvětluje např. výskyt T2D kombinací `A10AE54`/`A10AE56` pod diagnózou `E10`).

Proto oddělujeme dva pohledy:

1. **Pohled 1: Všichni pojištěnci v ČR podle věkových skupin (`*_by-age`).** Úplné celostátní počty pro skupinu 05 a ATC `A10A`/`H04AA01`. V dětských skupinách (`0–9`, `10–19`) dominuje T1D; u dospělých zahrnuje i pacienty s T2D na inzulinu či senzorech.
2. **Pohled 2: Explicitně vykázaná diagnóza `E10` (`*_e10`).** Řez podle MKN-10 `E10*` a typu dokladu. U `t1d-devices-e10.csv` doplňujeme názvy i pro položky mimo skupinu 05 (`non_group05_e10`, např. `4100037` výměna baterie k pumpě) z celého katalogu VZP PZT.

### Pravidlo C: Vykázaná vs. předepsaná péče, předběžnost a vyňaté záznamy

- **Vykázaná a uhrazená péče:** NRHZS eviduje pouze vydané a pojišťovnou zúčtované recepty a poukazy (`vykázaná péče`), nikoliv nevyzvednuté eRecepty/ePoukazy ani samoplátce.
- **Dohlašování a opravné dávky:** roky s `max_quarter < 4` jsou označeny `provisional: true` (aktuálně 2026 jen Q1–Q2, tedy 6 měsíců, což výrazně podhodnocuje méně často předepisované položky jako glukagon oproti plným 12 měsícům). I u posledního uzavřeného roku (`2025`) mohou následně proběhnout opravné vyúčtovací dávky a revize.
- **Vyňaté záznamy:** péče hrazená v paušálu při hospitalizaci, výjimečně hrazené léky (kódy SÚKL `V*`) a doklady se současnými citlivými diagnózami (pohlavní nemoci, žloutenky), které ÚZIS vyřazuje z důvodu ochrany soukromí.

## 3. Úhrady zdravotních pojišťoven: zákonný Seznam ZP, VZP ČR (`PZT`) a rozdíly ZP `201–213`

### Proč používáme VZP `PZT` a kde se 7 českých pojišťoven liší

Podle **[§ 39t odst. 1 zákona č. 48/1997 Sb.](https://www.e-sbirka.cz/sb/1997/48)** a samostatného **[zákona č. 288/2025 Sb.](https://www.e-sbirka.cz/sb/2025/288)** (účinnost od 1. 1. 2026) vydává závazný celostátní _Seznam ZP_ **SÚKL** a zákonný strom úhradových skupin platí jednotně pro všech **7 veřejných zdravotních pojišťoven v ČR** (VZP 111 i šest zaměstnaneckých pojišťoven sdružených v SZP ČR: VoZP 201, ČPZP 205, OZP 207, ZPŠ 209, ZPMV 211, RBP 213). Provozní katalog VZP `PZT` přejímá zákonné úhrady (`UHR1`/`UHR2`), maximální ceny (`MFC`), velikosti balení (`MJD`), užitné doby (`UDO`) a preskripční omezení (`OME1`/`OME2`/`LIM1`). Jednotlivé pojišťovny se však v praxi liší v oblastech, které v `PZT` nejsou zachyceny:

- **Fondy prevence:** nadstandardní roční příspěvky pojišťoven na pomůcky, příslušenství, pedikúru nebo doplatky se mezi 111 a 201–213 výrazně liší.
- **Revizní lékař (`LIM1 = Z`) a `§ 16`:** rychlost posouzení a schvalovací praxe u žádostí vyžadujících souhlas revizního lékaře (všechny inzulinové pumpy vč. `LIM2 = Z` u ročních obnov náplasťových pump, první preskripce dospělých s DM1 na `05.02.05.01`, pokračování po 8. měsíci u non-DM1/T2D, eskalace) se liší podle pojišťovny. _Technická poznámka k `vzp-diabetes-devices.csv`:_ samotné senzory mají v katalogu VZP `approval_flag = null`, zatímco příznak `Z` nesou jednorázové signální kódy CGM (9 kódů): u **3 kódů** (`0142942` první preskripce u dospělých DM1; `0201137` a `0201142` preskripce po 8. měsíci u ostatních DM/T2D) pole `supplement` uvádí schvalování RL (`SENZORY SCHVALOVÁNY`), zatímco u **6 kódů** (`0201138`–`0201141`, `0201363`–`0201364`) výslovně uvádí `SENZORY NESCHVALOVÁNY`; vždy proto čtěte `approval_flag` spolu s `category` a `supplement`.
- **Skutečný doplatek pacienta vs. `max_copay_czk` (`MFC - UHR1`):** `max_copay_czk` představuje **horní zákonnou mez za balení** (`pack_size` = `MJD`, přepočet na 1 kus je v `unit_max_copay_czk`). Výdejny mohou prodávat pod `MFC` a část výrobců poskytuje doplatkové vouchery nebo důvěrné smluvní slevy.
- **Rozpad unikátních pacientů podle pojišťovny chybí, úhrady v Kč a balení máme v `NR-04-30`:** sady unikátních pacientů (`NR-04-82`, `NR-04-80`, `NR-04-77` a `NR-18-01`) sčítají všech 7 pojišťoven dohromady bez sloupce `pojistovna`. Samostatnou sadu ÚZIS `NR-04-30` (`t1d-devices-by-insurer`, 2021–2025) nově zpracováváme pro všechny diabetologické prostředky skupiny 05 po všech 7 pojišťovnách (`111`, `201–213`) na úrovni celkových balení a korunových úhrad (`uhrada_ZP`, lze sčítat; zahrnuje všechny diagnózy vč. T2D bez rozlišení `E10` a bez `id_pacient`). Obdobné finanční sady pro léčiva (`NR-04-28`) a výkony (`NR-04-23`) zůstávají jako volitelné rozšíření.

### Roční limity ÚHS 2026, proužky při CGM a 4letý vs. roční cyklus pump

- **Sdružené kalendářní limity CGM/FGM ([zákon č. 288/2025 Sb.](https://www.e-sbirka.cz/sb/2025/288), příloha Tabulka č. 1; s 12 % DPH):**
  - `05.02.04.02` (základní CGM/FGM): `36 433,84 Kč` s DPH (`32 530,21 Kč` bez DPH).
  - `05.02.05.01` (plnohodnotné rtCGM): `53 144,00 Kč` s DPH (`47 450,00 Kč` bez DPH) pro standardní indikace **ř. 7–10** (osoby s DM1 včetně dětí a těhotných s DM1, a pacienti po transplantaci slinivky, ostrůvků nebo ledvin / pankreatektomii); nižší strop `38 959,84 Kč` s DPH (`34 785,57 Kč` bez DPH) platí dle přílohy [zákona č. 288/2025 Sb.](https://www.e-sbirka.cz/sb/2025/288) a metodiky VZP `PZT_1143` pro **ř. 11–14** (eskalace z omezeného CGM, non-DM1 děti/těhotné, dospělí s DM2). V tabulce `vzp-diabetes-devices.csv` uvádí sloupec `annual_uhs_limit_czk` standardní strop DM1 (`53 144 Kč`); oba stropy modeluje interaktivní kalkulačka v `docs/`.
  - Limity se čerpají **sdruženě** za senzory, vysílače a přijímače v kalendářním roce (paměťová pera typu NovoPen 6 / Echo Plus jsou samostatně ve skupině `05.03.01.01`, `2 ks / 36 měs.`, a z limitu CGM se neodečítají; v aktuálním katalogu VZP pod `05.02.*` žádné chytré pero hrazeno není), v 1. roce léčby poměrně; skupiny `05.02.04.02` a `05.02.05.01` nelze kombinovat současně. Krácení zákonného limitu glukometrových proužků (`05.02.02.01`) dle Tabulky č. 1 přílohy [zákona č. 288/2025 Sb.](https://www.e-sbirka.cz/sb/2025/288) platí u DM1 **pouze při souběhu se skupinou `05.02.04.02`** (FGM / omezené CGM: `100` ks/rok u dospělých 19+, `300` ks/rok u dětí do 18 let včetně); plnohodnotné `rtCGM` (`05.02.05.01`, ř. 7–10 pro DM1 a pacienty po transplantaci slinivky, ostrůvků nebo ledvin / pankreatektomii) roční limit proužků **nekrátí** (zůstává `1 500` ks/rok u dospělých a `2 500` ks/rok u dětí do 18 let), zatímco limit `400` ks/rok v `05.02.05.01` platí jen pro dospělé mimo DM1 (DM2, ř. 13–14).
- **48měsíční hadičkové pumpy vs. náplasťové pumpy s roční obnovou `UHR2` (zkreslení v `NR-04-82` i srovnání cen):** hadičkové pumpy (`05.03.03.01`–`.03`) mají užitnou dobu **48 měsíců** (`period_months = 48`) a úhrada pokrývá jen tělo pumpy (infuzní sety a zásobníky se vykazují zvlášť v `05.03.05.*`), takže roční počty pacientů v `NR-04-82` zachycují jen cca čtvrtinu aktivních uživatelů (nové starty + 4leté výměny). Náplasťové pumpy (`05.03.03.04`, např. Accu-Chek Solo, Medtrum A8 Nano, Wellion Micro-Pump) mají rovněž 48měsíční cyklus (`period_months = 48`), ale pod stejným kódem VZP vykazují 1. rok (`UHR1`) i každoroční obnovu spotřebního materiálu ve 2.–4. roce (`reimbursement_tier2_czk` = `UHR2`), takže zachycují téměř 100 % uživatelů každý rok (~4× vyšší roční průtok oproti hadičkovým pumpám) a jejich cena zahrnuje roční zásobníky/kanyly. Přímé srovnání ročních počtů pacientů i holých cen `UHR1` bez této korekce vede k metodickému zkreslení.
- **Aktivní vs. vyřazené položky v `vzp-diabetes-devices.csv`:** kód `0142754` (historická náhrada za pumpy Animas) má `reimbursement_czk = 0` (není aktivně hrazenou pumpou; aktivně hrazených pump je 11). Položky `05.03.04.*` a `05.03.05.08–12` (`non_diabetes_infusion`, 22 řádků CADD / imunoglobuliny a preventivní ochrana pro jehly a stříkačky k léčbě PAH dle [zákona č. 288/2025 Sb.](https://www.e-sbirka.cz/sb/2025/288)) jsou v tabulce zřetelně označeny, aby nevstupovaly do diabetologických součtů. Tabulky `t1d-devices-by-age`, `t1d-devices-quarterly` a `t1d-devices-by-insurer` tyto neinzulinové položky neobsahují, i když do skupiny 05 patří.
- **Zásobník `5012329` mezi sety, ne mezi pumpami:** historický zásobník k náplasťové pumpě nese v číselníku úhradovou skupinu pump (`05.03.03.04`). Podle názvu ho řadím do `pump_consumables`, aby se nepočítal jako pumpa.
- **Názvy položek:** název beru z aktuálního číselníku VZP a u vyřazených kódů z pěti archivních vydání (2021–2026, novější má přednost). Kód mimo skupinu 05, který není v žádném z nich, má v `t1d-devices-e10` místo názvu text „(kód VZP … mimo sk. 05, sk. …)“.

## 4. Pracoviště diabetologie (`NR-01-06` NRPZS)

Z měsíčního registru NRPZS (`NR-01-06`) filtrujeme výhradně pracoviště, jejichž jednotlivé položky oboru (`ZZ_obor_pece`) obsahují přesný obor **`endokrinologie a diabetologie`** nebo **`dětská endokrinologie a diabetologie`** (nikoliv podřetězec `detsk` z nesouvisejících oborů jako dětská neurologie či psychiatrie). Používáme přísný seznam 8 povolených klinických druhů zařízení dle `ZZ_druh_nazev` (samostatná ordinace specialisty, nemocnice, fakultní a specializovaná nemocnice, poskytovatel ambulantních služeb, sdružení ambulantních zařízení, zdravotnické středisko) a vylučujeme nediabetologická pracoviště dle názvu (pojmenovaná radiologická oddělení a kliniky, laboratoře, krevní centra, centra klinických studií, lázně, léčebny, gynekologie, urologie, stomatologie; zpřísněno v Issue #107). Dvě pravidla jsou záměrně úzká: název „léčebně preventivní zařízení“ je poliklinika, ne léčebna, a pracoviště nemocnice, které má v názvu jen štítek „radiologie“, ale registruje obor dětské diabetologie, v přehledu zůstává. Na rozdíl od mapových aplikací vyžadujících souřadnice dataset zachovává i 3 fakultní nemocnice bez GPS souřadnic (`814` pracovišť celkem, `806` dospělých, `28` dětských, `20` smíšených).

Platí přesná inkluzivně-exkluzivní identita: `adult_diabetology_sites + paediatric_diabetology_sites - both_diabetology_sites = total_sites`. Kromě krajského přehledu (`t1d-clinics-by-region`) publikujeme i kompletní 77okresní přehled (`t1d-clinics-by-district`, připojitelný 1:1 přes `district_code` na `t1d-ndr-by-district`).

**Důležitá omezení:**

- `NR-01-06` eviduje všechna **registrovaná** místa poskytování, nikoliv smluvní pracoviště pojišťoven (`NR-01-04`), úvazky lékařů (`FTE`) ani volnou kapacitu pro nové pacienty.
- Neodlišuje běžné terénní ambulance od smluvních a akreditovaných **Diabetologických center** ([seznam ČDS](https://www.diab.cz/diabetologicka-centra/): 21 dospělých center typu 1 a 2 a 6 pediatrických Center vysoce specializované péče dle Věstníku MZ č. 8/2019; 48 dětských pracovišť je zapojeno v registru ČENDA, z nichž řada regionálních dětských center se smlouvou s pojišťovnou pumpy rovněž indikuje). Samostatná krajská tabulka `t1d-cds-networks-by-region` (#242, `src/cds-networks.ts`) proto páruje všech pět garantovaných sítí ČDS na `diab.cz` (centra, 45 podiatrických ambulancí, 46 edukačních pracovišť, 29 psychologických pevných bodů a 11 rozšířených ambulancí s nutričním terapeutem) proti `NR-01-06` bez živého scrapingu a s automatickou kontrolou čerstvosti v `pnpm verify:sources`. Část reálných dětských diabetologických pracovišť je navíc v NRPZS vedena pod obecnou kombinací `dětské lékařství` + `endokrinologie a diabetologie`, proto přesný obor `dětská endokrinologie a diabetologie` (28 míst ve 22 ze 77 okresů; 3 kraje mají `0`: Vysočina, Jihočeský a Karlovarský) nezachycuje všechna dětská pracoviště.

### Preskripce pump a CGM podle kraje a typu pracoviště (`NR-04-68`)

Sada ÚZIS `NR-04-68` uvádí vykázané zdravotnické prostředky po měsících a po předepisujícím pracovišti (IČP, IČZ, IČO) za poslední dva roky. Z ní stavíme dvě tabulky: `t1d-device-prescribing-by-region` (rok × kraj předepisujícího × kategorie × věk `0-19` / `20+`) a `t1d-device-prescribing-by-site-type` (celostátně, rok × typ pracoviště × kategorie × věk).

- **Filtr:** diagnóza dokladu (`diagnoza_dokladu`) nebo diagnóza položky (`diagnoza_polozky`) začíná `E10`. V souboru z 22. 10. 2026 má každý řádek s `E10` na položce `E10` i na dokladu, takže rozhoduje diagnóza dokladu. Kategorie pomůcek (pumpy, sety a zásobníky, CGM/FGM senzory, vysílače a přijímače) přebíráme z klasifikace VZP `t1d-devices-*`.
- **Pojištěnec-měsíce:** `pocet_UOP` počítá unikátní pojištěnce v jednom řádku (jeden měsíc, jeden předepisující, jeden kód, jedno věkové pásmo). Součet přes měsíce a řádky proto **není počet lidí**, ale pojištěnec-měsíce (`person_months`). Pro srovnání let s různým pokrytím slouží `mean_monthly_persons` (pojištěnec-měsíce / `months_covered`); rok s `provisional = true` ještě není celý. Jeden člověk se v jednom měsíci může započítat i víckrát: za každý kód zvlášť (spotřební materiál k pumpě, vysílač a přijímač CGM) a za každého předepisujícího. `mean_monthly_persons` je proto horní odhad počtu lidí za měsíc. U samotných pump odpovídají pojištěnec-měsíce zhruba počtu vydaných pump.
- **Kraj předepisujícího:** IČO poskytovatele převádíme na kraj přes jeho pracoviště v NRPZS (`NR-01-06`). Poskytovatel se všemi pracovišti v jednom kraji dostane tento kraj. U poskytovatele s pracovišti ve více krajích rozhoduje kraj pracovišť registrovaných pro odbornost předpisu (103 diabetologie, 104 endokrinologie, 301 dětské lékařství, 101 vnitřní lékařství); pokud ani ty neleží v jednom kraji, řádek dostane `multi`. IČO, které v NRPZS chybí, dostane `unknown`. V souboru z 22. 10. 2026 připadá na `multi` 4 877 a na `unknown` 278 ze 182 531 řádků s pumpami a CGM (5 817 a 337 z 302 858 pojištěnec-měsíců, tedy 1,9 % a 0,1 %). Jde o kraj předepisujícího, ne o kraj bydliště pacienta (ten nese `t1d-device-commuting-by-district`).
- **Typ pracoviště:** `cds_centre` znamená pracoviště poskytovatele, který provozuje některé z 27 center ze [seznamu ČDS](https://www.diab.cz/diabetologicka-centra/) (21 dospělých a 6 dětských, ověřeno 2. 12. 2026). Centra jsme ručně spárovali s 21 IČO v NRPZS podle názvu poskytovatele a adresy pracoviště (`src/cds-centres.ts`). Jedno IČO může mít i další ambulance a nemocnice (např. Krajská zdravotní, a.s. provozuje pět nemocnic), takže nejde jen o samotné centrum. Ostatní řádky dělíme podle odbornosti předpisu: `diabetology` (103), `paediatrics` (301) a `other`.
- **Ochrana soukromí:** buňka se zveřejní, jen když má v nejsilnějším měsíci alespoň 5 pojištěnců u jednoho kódu a stojí nejméně na 3 předepisujících poskytovatelích (různá IČO). Počítám po kódech, protože spotřební materiál k pumpě i díly CGM má jeden člověk pod několika kódy: dva lidé se třemi kódy by v měsíčním součtu dali 6. U pump sčítám všechny kódy dohromady, protože člověk dostane jednu pumpu. Pravidlo „alespoň 5 pojištěnec-měsíců“ by nestačilo, protože 12 pojištěnec-měsíců může být jeden člověk po celý rok; pravidlo 3 poskytovatelů brání tomu, aby krajský řádek popisoval preskripci jednoho nebo dvou konkrétních poskytovatelů; počítá se IČO, ne IČZ, protože jeden poskytovatel (např. krajská nemocnice s několika pracovišti) má často více IČZ. Celostátní součet za rok, kategorii a věk sdílejí obě tabulky, proto doplňková ochrana skrývá v každé řadě krajů i typů pracoviště buď žádnou, nebo alespoň dvě buňky a hlídá, aby součet skrytých buněk neprozradil, že jsou všechny malé (`src/sdc-lines.ts`, test `tests/prescribing-sdc-adversarial.test.ts`). Skryté řádky mají `suppression_flag = primary` a prázdné všechny míry. Žádný publikovaný soubor neobsahuje IČP, IČZ, IČO ani název pracoviště či lékaře.
- **Bez pořadí:** tabulky ani report kraje neřadí podle hodnot (pořadí podle kódu NUTS-3). Rozdíly mezi kraji odrážejí hlavně to, kde sídlí centra, ne kolik pacientů v kraji žije.

### Předepsání v jiném okrese, než kde pacient bydlí (`NR-04-46`)

Tabulka `t1d-device-commuting-by-district` (2021–2025, 77 okresů) počítá **balení** senzorů CGM/FGM a inzulinových pump podle okresu bydliště pacienta a okresu, kde byl poukaz předepsán a vydán. Jednotkou je balení, ne člověk, a zdroj neuvádí diagnózu, takže jde o všechny diagnózy, nejen o cukrovku 1. typu.

- **Celostátní podíl je vážený baleními:** v roce 2025 bylo v jiném okrese, než kde pacient bydlí, předepsáno 40,3 % z 1 021 231 balení senzorů a 54,9 % z 3 627 balení pump. Průměr okresních procent by vyšel jinak. Sloupec `national_out_of_district_prescribing_pct` nese tento podíl na každém řádku; počítám ho ze všech okresů ještě před skrytím malých buněk.
- **Neznámý okres předepsání:** balení, u kterého zdroj okres předepsání neuvádí nebo ho uvádí neplatně, do tabulky nezapočítávám vůbec, ani do celku okresu bydliště. V každém roce a kategorii jde o méně než 0,2 % balení. Podíl mimo okres i podíl mimo kraj tak mají stejný jmenovatel.
- **Malé buňky (`< 5`):** každý pacient má aspoň jedno balení, takže počet balení 1 až 4 znamená nejvýš 4 lidi. Takové počty skrývám (`null`) i s podíly, ze kterých by šly dopočítat. Protože celostátní podíl prozrazuje součet sloupce, skrývám v každém roce a kategorii buď žádný, nebo aspoň dva řádky, a když by součet skrytých řádků ukázal, že jsou všechny malé, skryji doplňkově další. Sloupec `suppression_flag` říká `none`, `partial` (část sloupců skrytá) nebo `primary` (skrytý celý řádek). Graf 15 skryté podíly nekreslí ani nedopočítává.
- **Bez pořadí okresů:** velká města s centry mají podíl mimo okres nízký z povahy věci; rozdíl mezi okresy neříká nic o kvalitě péče.

### Vydaný inzulin a glukagon podle kraje (SÚKL eRecept, 2018–2026)

Tabulky `sukl-insulin-dispensing-by-region` (po měsících) a `sukl-glucagon-dispensing-by-region` (po letech) počítají **vydaná balení** podle kraje lékárny. Ukazují, kolik se vydalo, ne kolik lidí to používá.

- **Balení nejsou lidé.** Jeden člověk vyzvedává inzulin opakovaně a víc balení najednou. Počty nejde převést na počet pacientů ani na dávky.
- **Inzulin používají lidé s každým typem diabetu.** Tabulky popisují všechny uživatele inzulinu, ne jen cukrovku 1. typu. Glukagon se předepisuje i mimo diabetes.
- **Částečná balení.** Zdroj uvádí množství i jako desetinné číslo. Sčítám přesně a zaokrouhluji až při zveřejnění na celá balení.
- **Co je inzulin.** Určuje ho ATC skupina z číselníku léčiv DLP: `A10A` je inzulin, `H04AA` glukagon. Skupiny `fast_acting`, `intermediate`, `premixed`, `long_acting` a `basal_glp1_combo` vycházejí z ATC; obal (`pen`, `cartridge`, `vial`) z pole `OBAL`.
- **Chybějící kódy v DLP.** Číselník obsahuje jen aktuální stav, takže u starých kódů ATC chybí. Doplňuji ho jen tehdy, když všechny přípravky se stejným názvem mají stejné ATC. Jinak kód zůstane nepřiřazený a build ho vypíše jako upozornění.
- **Okres na kraj.** Zdroj uvádí okres výdeje (číselník ČSÚ). Převádím ho na kraj tabulkou 77 okresů. Řádky bez okresu jsou jen v celostátním součtu.
- **Neúplný rok.** U glukagonu sloupec `months_covered` říká, kolik měsíců rok obsahuje. Rok pod 12 měsíci nesrovnávejte s celým rokem.
- **Malé buňky (`< 5`).** Součty 1 až 4 balení skrývám (`null`). Protože celostátní řádek je součet krajů, skrývám doplňkově další buňku v téže řadě, aby se skrytá hodnota nedala dopočítat. Primární i doplňkové potlačení nesou shodně neprůhledný příznak `primary` (nikdy `secondary`), aby z příznaku nešlo určit, která buňka byla pod pěti.

## 5. Dlouhodobé registry: NDR (`NR-18-01`), hospitalizace (`NR-05-01`) a výkony (`NR-04-77`)

### Národní diabetologický registr (`NR-18-01`, 16 ročníků 2010–2025)

Každý řádek v `NR-18-01` představuje **jeden unikátní paciento-rok** (`id_pacient` + `rok`) odvozený ÚZIS z dokladů NRHZS (hlavičky AB + řádky AC). Pacient vstupuje do `NR-18-01` splněním alespoň jednoho ze 4 oficiálních kritérií dle [dokumentace ÚZIS k NR-18-01 (NZIP, kap. 1.2)](https://www.nzip.cz/data/1768-diabetes-mellitus-epidemiologie-otevrena-data):

- **`DM_diagnoza = 1`:** alespoň 1 vykázaná diagnóza MKN-10 `E10.0–9`, `E11.0–9`, `E12.0–9`, `E13.0–9`, `E14.0–9`, nebo diabetická komplikace / nežádoucí účinek `G59.0`, `G63.2`, `H28.0`, `H36.0`, `M14.2`, `N08.3`, `U69.74`, `Y42.3`.
- **`DM_vykon = 1`:** alespoň 1 ze **22 výkonů specifických pro diabetes mellitus** (`01201`, `01299` VZP, sesterské/edukační `06129`–`06131`, `06145`, `06335`, `06637`, diabetologické a podiatrické `13024`, `13026`, `13028`, `13051`, `13053`–`13055`, `13073`, `13075`, `13077`, `13081`–`13083` a DRG zavedení pumpy `91801`). **Pozor:** obecné vyšetřovací kódy diabetologa `13021`–`13023` v definici `DM_vykon` nejsou; vysoký podíl `DM_vykon = 1` u dětí a dospívajících (`4 620` z `5 193`, tj. `89,0 %` v roce 2025; `20–39` let `91,0 %`; `40–59` let `86,9 %`; `60+` `72,4 %`) tedy odráží vykázání specifických výkonů (edukace `13051`, CGM `13077`, pumpa `13081` aj.), nikoliv nutně vyšetření pod kódem `13022`.
- **`DM_antidiabetika = 1`:** alespoň 1 léčivo ATC skupiny `A10` s výjimkou dapagliflozinu (`A10BK01`) a empagliflozinu (`A10BK03`), které se indikují i mimo diabetes (srdeční selhání, CKD).
- **`DM_prostredky = 1`:** alespoň 1 zdravotnický prostředek úhradové skupiny `05` (do roku 2020 skupina `11`).

ÚZIS v `NR-18-01` záměrně neuvádí rozlišení `E10` / `E11` (kvůli nekonzistentnímu vykazování diagnóz mezi ambulancemi). Fixní kombinace bazálního inzulinu s GLP-1 RA (`A10AE54` Suliqua, `A10AE56` Xultophy) jsou z čistě inzulinových kohort vyřazeny.

**Co znamenají příznaky a známá zkreslení:**

- **Binární roční příznak ≠ 365denní nošení:** příznaky `DM_prostredky_CGM`, `DM_prostredky_FGM` a `DM_prostredky_IP` znamenají, že pacient měl v daném kalendářním roce vykázán **alespoň jeden hrazený poukaz** (periodická prevalence, nikoliv nepřetržité celoroční krytí). Pacienti, kteří během roku přejdou mezi CGM a FGM, jsou započteni v obou sloupcích (proto sledujeme `with_any_sensor`).
- **Pokles jmenovatele `insulin_only_all` (-23,1 % mezi 2014 a 2025):** moderní léčba T2D převedla přes 20 000 pacientů ze samotného inzulinu na kombinace s metforminem, SGLT2i nebo GLP-1 RA (`A10B*`, `A10AE5*`), čímž se kohorta `insulin_only_all` časem „vyčistila“ směrem k vyššímu podílu T1D. Nárůst procent v `insulin_only_all` je proto částečně ovlivněn zmenšujícím se jmenovatelem.
- **Prosincové záchyty a děti se senzorem bez ambulantního inzulinu:** dítě zachycené v prosinci, jehož první inzulin byl podán během hospitalizace (zahrnut v paušálu DRG bez ambulantního receptu `doklad 10` v daném kalendářním roce), v roce záchytu do `youth_0_19_insulin_only` nevstoupí.
- **Těhotenský diabetes (GDM) v `insulin_only_0_39`:** `NR-18-01` těhotenství přímo neeviduje, ale počty v datech odpovídají tomu, že ženy ve věku 20–39 let léčené během těhotenství pouze inzulinem vstupují do `insulin_only_0_39` i do ženské části `t1d-ndr-transition` (kde po porodu pravděpodobně přispívají ke zdánlivému „výpadku z NDR“).
- **Anomálie `youth_0_19` v Karlovarském kraji (2025):** v roce 2025 vyskočil počet neinzulinových dětí v `youth_0_19` v `CZ041` meziročně o +174 % (`100 -> 274`), zatímco primární kohorta `youth_0_19_insulin_only` mírně klesla (`142 -> 132`). Pro srovnání krajů proto vždy používejte `youth_0_19_insulin_only`.
- **Analýza přechodu 14–25 let (`t1d-ndr-transition`, okno `2020–2024` + `2021–2025`):** sloučení 5 kalendářních let spojuje věkový přechod s rychlým celostátním růstem senzorů mezi roky 2020 a 2024 a opakovaně započítává tytéž osoby v různých letech věku; `care_gap_next_year` neodděluje odchod ze zdravotní péče od studia v zahraničí, stěhování do ciziny a zpět, úmrtí na začátku roku `y+1` ani přenosu zásoby přes konec roku. Přítomnost v roce `y+1` ověřuji mezi všemi záznamy téhož `id_pacient` ve věku 14–26 let bez ohledu na léčbu, takže přidání metforminu není výpadek. Záznam téhož `id_pacient` s nesmyslným věkem nepočítám: surová data obsahují jedno `id`, které má v roce 2020 věk 25 a v roce 2021 věk 62. Beru to jako chybu zdroje a tohoto člověka v dalším roce za sledovaného nepovažuji (jde o 1 z 24 672 paciento-roků).
- **Věk, pohlaví, FGM vs. rtCGM a proxy uzavřených smyček (`t1d-ndr-age-sex-tech`, 2018–2025):** rozpadá čistě inzulinovou kohortu (`A10A` bez `A10B` a GLP-1 RA) do 6 věkových pásem (`0-19`, `20-29`, `30-39`, `40-49`, `50-59`, `60+`) a 3 pohlavních vrstev (`all`, `male`, `female`). Sloupec `with_pump_and_cgm` zachycuje současný výskyt pumpy a rtCGM v témže kalendářním roce (orientační proxy hybridní uzavřené smyčky / AID: na jedné straně zahrnuje nepropojené kombinace či přechod uprostřed roku, na druhé straně nezahrnuje smyčky využívající `FreeStyle Libre 2Plus`, které jsou v českém úhradovém stromu a v NDR vedeny pod `FGM`). Všechny malé buňky (`1–4`), doplňky, duální překryvy (`with_cgm + with_fgm - with_any_sensor`, `with_pump - with_pump_and_cgm`), zbytkové neznámé pohlaví i sourozenecké pohlaví jsou chráněny potlačením (`< 5` SDC).
- **Rychlost nasazení technologií v 1. roce záchytu (`t1d-ndr-onset-adoption`, 2013–2025):** sleduje první výskyt `id_pacient` v celém `NR-18-01` ve věku `0–19 let` čistě na inzulinu po 3letém washout okně (`2010–2012`), a to v kalendářním roce prvního záznamu (`Y0`, jmenovatel `new_patients`: pevný výchozí jmenovatel, tedy všichni nově zachycení, i ti, kdo z registru později vypadli; průměrně ~6 měsíců sledování kvůli neznámému měsíci diagnózy) i v bezprostředně následujícím roce (`Y+1`, jmenovatel `observed_y1`: jen ti, kdo byli v registru i další rok). Oficiální metodika ÚZIS (NZIP 1768) doporučuje pro obecnou incidenci diabetu všech věků 5leté okno (od roku `2015`), protože dospělí pacienti s T2D bez medikace mohou registr na několik let opustit; u dětí `0–19 let` na inzulinu je však každoroční preskripce inzulinu nezbytná a ročníky `2013` (`407`) i `2014` (`380`) nevykazují oproti roku `2015` (`471`) žádný reziduální přebytek prevalentních případů. V roce `2022` se v registru poprvé objevilo `754` dětí na inzulinu, o 148 víc než v roce 2021 a o 214 víc než v roce 2023. Registr neříká proč. Rok 2022 proto nečtěte jako skok v počtu nových onemocnění. Asi 20 dětí ročně (12 až 36, tedy 3–5 % ročníku), které dostaly první inzulin v nemocnici na konci roku, v tabulce nových případů chybí: jejich první záznam není čistě inzulinový a v dalším roce už nejsou nové. Malé buňky `1–4`, doplňky, překryvy i úbytek `new_patients - observed_y1` v `1–4` jsou potlačeny pod `< 5` SDC.
- **Ženy a muži v celostátních řadách, krajích a nových případech (`t1d-ndr-trends-by-sex`, `t1d-ndr-by-region-sex`, `t1d-ndr-onset-adoption-by-sex`, Issue #258):** tři tabulky rozdělují podle pohlaví (`sex`: `all`, `male`, `female`) celostátní řadu `t1d-ndr-trends` (2010–2025, 5 kohort, včetně `deaths_in_year`), krajskou tabulku `t1d-ndr-by-region` (2010–2025, 4 kohorty, 14 krajů a `CZ099`, tedy bydliště neuvedené nebo mimo ČR) a nové případy 0–19 let z `t1d-ndr-onset-adoption` (2013–2025). Řádky `all` jsou totožné s původními tabulkami, které se nemění. Ve zveřejněných číslech dávají ženy a muži dohromady přesně řádek `all`. Ochrana má tři kroky: (1) každé pohlaví dostane obvyklé skrytí `< 5` své tabulky; (2) hodnoty žen a mužů se skrývají vždy po dvojici, a to když je skrytá jedna z nich, když je skrytý počet za obě pohlaví, nebo když je tento počet 1 až 9. Pravidlo deseti se řídí jen zveřejněným součtem, takže samotné skrytí o malé hodnotě nic neprozradí; (3) audit napříč tabulkami (`src/uzis-ndr-sex-audit.ts`) skryje další buňky, dokud žádnou nejde dopočítat z řádku `all`, z věkových tabulek (`t1d-ndr-age-sex-tech`, `t1d-ndr-pediatric-age-bands`, `t1d-ndr-onset-by-age`), z přísné kohorty ani ze součtů krajů a okresů. Počítá přitom i s mezemi: počet uživatelů pumpy s CGM nepřesáhne počet uživatelů pumpy a žádný počet není záporný. Skrytou buňku, kterou meze určí přesně, bere jako zveřejněnou. Se skrytým počtem je skrytý i podíl, který by ho prozradil. U malých krajů a ročníků proto ženy a muži často chybí; to je záměr, ne chyba dat. Při srovnání žen a mužů platí tři omezení: kohorta je odhad z historie léčby, ne diagnóza; mezi ženami 20–39 let jsou i ženy s těhotenskou cukrovkou léčenou inzulinem; ve věku 60+ jsou i lidé s jiným typem diabetu, kteří začali rovnou inzulinem.
- **Bydliště vs. místo péče:** krajské a okresní agregace vycházejí z **bydliště pacienta** (`kraj_bydliste`, `okres_bydliste`), nikoliv ze sídla Diabetologického centra (např. dojíždění ze Středočeského kraje do Prahy).

### Hospitalizace (`NR-05-01`, 31 ročníků 1994–2024)

Sada `NR-05-01` obsahuje počty **hospitalizačních případů** (`pocet_hosp`, nikoliv unikátních osob; `rok` je dle oficiální metodiky ÚZIS **rok propuštění z nemocnice**) výhradně pro 3znakovou **hlavní diagnózu** `zdg = E10` (hospitalizace, kde je diabetes 1. typu jen vedlejší diagnózou, např. u porodů nebo kardiovaskulárních zákroků, zdroj neobsahuje). Překlad dítěte ze spádové nemocnice do fakultního centra vytváří **dva** hospitalizační případy (`other_admission_cases`).

- **Operace:** sloupec `with_surgery_cases` (v `t1d-hospitalizations-e10`, `t1d-hospitalizations-e10-subcodes` i `t1d-pregnancy-hospitalizations-o24`) počítá případy s `operace > 0`, tedy s jakoukoli operací (hodnoty 1 i 2 číselníku ÚZIS).
- **Tři kategorie přijetí a stratifikace pohlaví:** `urgent_cases` (neodkladná, `druh_prijeti = 1`), `planned_cases` (plánovaná, `2`) a `other_admission_cases` (ostatní včetně překladů, `3`). Neakutní přijetí jsou součtem plánovaných a ostatních (v roce 2024 u 0–19 let: 42,0 % neodkladných, 39,8 % plánovaných, 18,2 % ostatních/překladových). Roční přehled `t1d-hospitalizations-e10` uvádí také `male_cases` a `female_cases`; pokud počet případů s neuvedeným pohlavím (`total_cases - male_cases - female_cases`) v daném roce spadá do intervalu `1–4` (např. u fiktivního roku s 1–4 nevyplněnými záznamy pohlaví), jsou oba sloupce pohlaví z důvodu `< 5` SDC potlačeny na `null`.
- **Strukturální zlomy v řadě 1994–2024:** počet hospitalizací s hlavní diagnózou E10 klesl z 13 199 (2010) na 3 673 (2024). Nejspíš hlavně kvůli změně kódování u lidí nad 60 let a novým pravidlům vykazování od roku 2020, ne proto, že by nemocných ubylo. Registr důvod přijetí neuvádí.
  - `1994–2002`: 100 % záznamů má neuvedený kraj (`CZ099`); skutečné krajské rozlišení začíná rokem `2003` (krajská tabulka `t1d-hospitalizations-by-region.csv` pokrývá moderní řadu `2010–2024`).
  - `2010–2019`: postupný pokles hospitalizací `E10` u seniorů 60+ (`7 400 -> 2 360`), nejspíš hlavně kvůli odklonu od staršího kódování inzulinovaného T2D jako „IDDM/E10“.
  - `2020–2021`: skokový pokles celkových případů (-31,9 % v roce 2020 a dalších -16,1 % v roce 2021) i operací (dvouletý pokles -80,1 % mezi lety 2019 a 2021: `797 -> 159` případů, v roce 2020 bylo `442`) související s pandemií COVID-19 a zavedením úhradového systému **CZ-DRG** (v letech 2007–2019 platil IR-DRG; ÚZIS aplikuje pravidla skládání případů zpětně na celou řadu).

### Výkony (`NR-04-77`, 2021–2025)

Z `NR-04-77` vybíráme řádky s hlavní diagnózou `diagnoza = E10` (výkony vykázané pod vedlejší diagnózou `E10`, např. oční nebo nefrologická vyšetření s hlavní diagnózou komplikace, v sadě nejsou). Výstup `t1d-procedures-e10.csv` obsahuje:

1. **Klíčové diabetologické výkony odbornosti 103** (vč. `13026`, `13065`, `13073`, `13077`, `13081`–`13083`) a **sesterské výkony odbornosti 911** (_Všeobecná sestra_: `06130`, `06131`, `06145`) dle [vyhlášky č. 134/1998 Sb.](https://www.e-sbirka.cz/sb/1998/134).
2. **VZP-specifické diabetologické výkony (`13111`–`13114` pásma HbA1c VZP PLUS a `13117`–`13119` AI screening retinopatie):** zřetelně označené `(VZP)`. Pozor: signální pásma `13111`–`13114` pokrývají pouze ambulance zapojené do dobrovolného bonifikačního programu **VZP PLUS – Diabetes** (výběrový podvzorek pojištěnců VZP ČR, nikoliv všech jejích pojištěnců, kterých je asi 57 % populace; jeden pacient může spadat do více pásem za rok), zatímco bodované výkony `13117`–`13119` jsou vázány na smluvní dodatek VZP pro ordinace vybavené fundus kamerou a certifikovaným AI softwarem.
3. **20 rutinních laboratorních a klinických výkonů s nejvíce pacienty v každém roce** (např. `09119` odběr krve; mají `is_key_diabetology = false`). Čtyři kódy v tabulce zůstávají vždy, i když v některém roce do první dvacítky nepatří: `09543` (signální výkon klinického vyšetření), `81449` (laboratorní HbA1c), `81675` (UACR) a `01445` (HbA1c přímo v ordinaci). Dvacítka se počítá zvlášť pro každý rok, takže kód mimo tyto čtyři může v řadě některý rok chybět.

Bodové výkony nemají ve zdrojovém sloupci `KC` uvedenou částku, proto ukládáme **`total_czk = null`** (nikoliv `0`): skutečnou finanční úhradu nelze prostým násobením bodů dovodit, protože ambulantní úhrada podléhá roční úhradové vyhlášce (PURO, bonifikace, regulační omezení).

### Unikátní pacienti s hlavní diagnózou `E10` podle odbornosti (`NR-04-79`, 2010–2025)

Sada `NR-04-79` (_Přehled vykázaných hlavních diagnóz dle odbornosti_) poskytuje na straně ÚZIS ČR přímou deduplikaci na jednoho unikátního pacienta v kombinaci `(rok, smluvní odbornost, 3znaková hlavní diagnóza E10)`. Tabulka `t1d-patients-by-specialty` spojuje živý soubor (`2021–2025`, sloupec `diagnoza`) s neměnnými archivy `2020` a `2010–2019` (sloupec `zdg`) do souvislé 16leté řady pro 30 klinicky a diagnosticky relevantních odborností dle [vyhlášky č. 134/1998 Sb.](https://www.e-sbirka.cz/sb/1998/134) a číselníku VZP `ODBORN`.

- **Technická normalizace a zákaz sčítání:** v archivu `2010–2019` exportoval ÚZIS číselné kódy s úvodní nulou bez uvozovek jako celá čísla (`1` místo `001`, `2` místo `002`, `6` místo `006`); pipeline je sjednocuje na 3 znaky a při případném překryvu ročníků mezi soubory bere `Math.max` (nikdy součet). Počty `unique_patients` jsou **zcela neaditivní napříč odbornostmi** (tentýž pacient s T1D v jednom roce navštíví diabetologii `103` i oční `705`), proto z nich nikdy nepočítejte součty ani podíly vůči jedné odbornosti.
- **Rozdíl oproti výkonové sadě `NR-04-78` (`t1d-procedures-by-specialty`):** `NR-04-78` agreguje pacienty po jednotlivých kódech výkonů, zatímco `NR-04-79` deduplikuje všechny doklady dané vykazující odbornosti dohromady. U klinických oborů s více vyšetřovacími kódy proto `NR-04-79` zachytí více osob (v roce 2025 odb. `103` diabetologie `53 353` oproti `50 666` u samotného `13022`; `101` interna `10 539`; `001` všeobecní praktici `6 997`; `002` PLDD `563`). Naopak u laboratorních oborů (`801` klinická biochemie, `818` hematologie) a vyžádané péče zachycuje `NR-04-79` jen doklady vyúčtované přímo pod danou odborností s hlavní diagnózou `E10`, zatímco oční screening (`705` oftalmologie: `15 484` unikátních pacientů v roce 2025) nezahrnuje vyšetření vykázaná pod hlavní oční diagnózou (`H36.0`, `H35*`) s `E10` jen jako vedlejší diagnózou ani AI screening retinopatie přímo v diabetologické ambulanci (`13117`–`13119` pod odb. `103`).
- **Čtení 16letého vývoje (`2010–2025`) a kódovací kontext:** pokles počtu pacientů s `E10` u dospělé diabetologie (`103`: `86 033 -> 53 353`) a praktických lékařů (`001`: `12 861 -> 6 997`) odráží především postupné zpřesňování kódování inzulinem léčeného T2D u starších dospělých z `E10` na `E11` (viz `OIS-14-41` níže), nikoliv pokles nemocnosti. Naopak růst u klinické farmacie (`006`: `88` v roce 2020 -> `220` v roce 2025), nutričních terapeutů (`916`: `6` v roce 2011 -> `91` v roce 2025) a urgentních příjmů (`719`: `289` v roce 2021 -> `374` v roce 2025) ukazuje reálný rozvoj těchto smluvních odborností.
- **Konzervativní dolní mez u psychologie (`901`) a nutrice (`916`):** v roce 2025 mělo samostatný výkon klinického psychologa (`901`) s hlavní diagnózou `E10` vykázáno `26` pacientů a nutričního terapeuta (`916`) `91` pacientů. V klinické praxi se však psychologická péče u lidí s T1D běžně vykazuje pod hlavní diagnózou `F43*` nebo `F54` (s `E10` jako vedlejší diagnózou, která v `NR-04-79` není) nebo probíhá mimo zdravotní pojištění, a nutriční edukace v rozšířených diabetologických ambulancích bývá účtována pod odborností `103`. Čísla v `NR-04-79` proto představují spodní hranici péče hrazené přímo pod hlavní diagnózou `E10`. Malé buňky `1–4` jsou skryty na `null` (`suppression_flag = primary`).

### Pohlavní rozdíly v technologiích, ztrátě senzoru a hospitalizacích (`NR-18-01`, `NR-05-01`, `NR-04-40`)

Tato část ověřuje čtyři pozorování o rozdílech mezi ženami a muži a odpovídá na čtyři navazující otázky. Všechny hodnoty jdou přepočítat z tabulek v `data/processed/`. **Rozdíl** je vždy ženy minus muži v **procentních bodech (p. b.)**. Srovnání se zahraničními registry řeší Issue #51 a otázku ČENDA/DiaPanther Issue #191, zde se neopakují.

**Shrnutí:**

- **Pumpa a rtCGM (2025):** ženy mají vyšší podíl než muži v každém pásmu do 59 let, nejvíce ve 40–49 letech (+13,4 p. b.). Rozdíl roste každý rok od 2018. Přepočtem potvrzeno.
- **Jakýkoli senzor:** ve 20–29 letech téměř stejný (87,8 % muži, 87,5 % ženy). Liší se typ: muži častěji `FGM`, ženy `rtCGM`. Přepočtem potvrzeno.
- **Ztráta senzoru:** ve věku 19–25 let je u mužů přibližně dvojnásobná (4,2 % vs. 2,2 % ročně), ve věku 14–18 let je stejná. Přepočtem potvrzeno.
- **Hospitalizace `E10`:** muži tvoří 54,6–58,0 % případů v letech 2012–2022, kde zdroj pohlaví uvádí. V letech 1994–1996 to bylo 47 % a v roce 2004 51 %. Přepočtem potvrzeno.
- **Otevřené zůstává:** podíl těhotenství na rozdílu ve 20–39 letech, příčina rozdílu už u dětí a souvislost hospitalizací s technologiemi. Z otevřených agregátů je určit nelze (viz odpovědi na konci).

<details>
<summary><strong>Podrobné ověřovací tabulky a odpovědi na 4 výzkumné otázky k pohlavním rozdílům (1994–2025)</strong></summary>

**Kohorta a jmenovatel:** `NR-18-01`, čistě inzulinová kohorta (`A10A` bez `A10B` a GLP-1 RA), rok 2025, podíly ze všech pacientů dané věkové a pohlavní vrstvy (`t1d-ndr-age-sex-tech`, `t1d-ndr-pediatric-age-bands`). Ztrátu senzoru počítá `t1d-ndr-transition` (okno 2020–2024). Hospitalizace pocházejí ze dvou zdrojů, jejichž součty se liší, a proto je nemíchám: roční řadu `NR-05-01` (`t1d-hospitalizations-e10`, případy s hlavní diagnózou `E10`) a akutní případy `NR-04-40` po 4znakových podkódech (`t1d-hospitalizations-e10-subcodes`, 2010–2025). `NR-18-01` nerozlišuje `E10` a `E11` a nemá příznak těhotenství.

**1. Pumpa s rtCGM podle pohlaví (`t1d-ndr-age-sex-tech`, 2025):**

| Věkové pásmo | Pacientů muži / ženy | Pumpa + rtCGM muži (%) | Pumpa + rtCGM ženy (%) | Rozdíl (p. b.) |
| ------------ | -------------------- | ---------------------- | ---------------------- | -------------- |
| 0–19         | 2 828 / 2 365        | 51,4                   | 58,0                   | +6,6           |
| 20–29        | 2 556 / 2 089        | 33,4                   | 45,2                   | +11,8          |
| 30–39        | 3 409 / 2 733        | 25,3                   | 34,7                   | +9,5           |
| 40–49        | 4 446 / 2 856        | 17,0                   | 30,4                   | +13,4          |
| 50–59        | 5 201 / 3 158        | 10,4                   | 16,1                   | +5,7           |
| 60+          | 16 944 / 19 524      | 2,5                    | 2,1                    | -0,4           |

- **Vývoj:** rozdíl roste v každém pásmu do 59 let každý rok od 2018 (0–19 z +2,9 na +6,6 p. b.; 20–29 z +2,6 na +11,8; 30–39 z +1,9 na +9,5; 40–49 z +1,0 na +13,4; 50–59 z +0,3 na +5,7).
- **Jde hlavně o pumpu, ne o senzor:** mezi lidmi s pumpou má rtCGM 88–98 % v obou pohlavích (pásma do 59 let). Samotný podíl pacientů s pumpou se liší stejným směrem (ženy minus muži: +6,3 p. b. v 0–19, +11,0 ve 20–29, +8,6 ve 30–39, +15,5 ve 40–49, +6,5 v 50–59).
- **Proxy:** `with_pump_and_cgm` je jen orientační ukazatel hybridní uzavřené smyčky (viz výše); smyčky s `FreeStyle Libre 2Plus` v něm nejsou.

**2. Jakýkoli senzor a typ senzoru (`t1d-ndr-age-sex-tech`, 2025):**

| Ukazatel (%)               | Muži | Ženy |
| -------------------------- | ---- | ---- |
| Jakýkoli senzor, 0–19 let  | 98,5 | 98,8 |
| Jakýkoli senzor, 20–29 let | 87,8 | 87,5 |
| z toho `FGM`, 20–29 let    | 46,1 | 35,0 |
| z toho `rtCGM`, 20–29 let  | 44,7 | 56,6 |
| Jakýkoli senzor, 30–39 let | 79,1 | 74,7 |
| Jakýkoli senzor, 40–49 let | 69,4 | 76,4 |
| Jakýkoli senzor, 50–59 let | 51,4 | 63,1 |

Součet `FGM` a `rtCGM` přesahuje podíl s jakýmkoli senzorem, protože část lidí použila oba typy během téhož roku. Ve 20–39 letech tedy rozdíl není v dostupnosti senzorů jako takové, ale v jejich typu a v pumpě; od 40 let mají ženy i vyšší podíl s jakýmkoli senzorem.

**3. Roční ztráta senzoru po 18. roce (`t1d-ndr-transition`, 2020–2024):** podíl uživatelů senzoru, kteří jsou v `NR-18-01` i v následujícím roce a v něm už nemají hrazený senzor (`sensor_dropped_next_year_pct`).

| Věk | Muži (%) | Ženy (%) | Poměr muži : ženy |
| --- | -------- | -------- | ----------------- |
| 19  | 4,00     | 2,04     | 2,0               |
| 20  | 4,36     | 1,98     | 2,2               |
| 21  | 4,28     | 2,17     | 2,0               |
| 22  | 4,48     | 3,17     | 1,4               |
| 23  | 3,73     | 2,22     | 1,7               |
| 24  | 4,22     | 1,86     | 2,3               |
| 25  | 4,38     | 2,19     | 2,0               |

- **Souhrn 19–25 let:** přibližně 4,2 % u mužů (95% interval 3,7–4,7 %) a 2,2 % u žen (1,9–2,7 %), poměr asi 1,9. Ve 14–18 letech je 1,3 % u mužů a 1,4 % u žen, rozdíl tedy začíná až po 18. roce. Hodnota pro věk 16 je skrytá (malé buňky), věky 17 a 18 jsou v poměru 1,1 a 1,0.
- **Jak je souhrn spočítaný:** ve věku 19–25 let jsou `eligible_next_year` a `observed_next_year` skryté, proto jako přibližný jmenovatel používám `with_any_sensor` (6 091 paciento-roků mužů a 5 149 žen). Interval (Wilsonův) bere paciento-roky jako nezávislé, což nejsou (tentýž člověk se v okně opakuje), a nejistotu proto podhodnocuje.
- **Nezávislé potvrzení v uzavřené kohortě `cohort_2018_age14`** (pevný jmenovatel 174 mužů a 151 žen): v roce 2025, ve věku 21 let, má senzor 85,6 % mužů (149) a 94,7 % žen (143). Muži měli nejvíce senzorů ve věku 20 let (158, tj. 90,8 %).
- **Co to neříká:** „ztráta“ je chybějící hrazený poukaz v roce `y+1`, ne prokázané ukončení používání (samoplátci, přerušení, přechod na neuhrazený prostředek). Příčinu data neukazují. Srovnatelné publikované číslo jsem nenašel.

**4. Hospitalizace s diagnózou `E10` podle pohlaví.** Roční řada `NR-05-01` (hospitalizační případy, nikoliv osoby; pohlaví je v tabulce `t1d-hospitalizations-e10` uvedeno v letech 1994–1996, 2004, 2012–2018, 2020 a 2022; v ostatních letech jsou oba sloupce skryté pravidlem `< 5` pro případy s neuvedeným pohlavím, viz výše):

| Rok  | Muži  | Ženy  | Podíl mužů (%) |
| ---- | ----- | ----- | -------------- |
| 2012 | 6 210 | 5 134 | 54,7           |
| 2013 | 6 014 | 4 972 | 54,7           |
| 2014 | 5 542 | 4 519 | 55,1           |
| 2015 | 4 808 | 3 972 | 54,8           |
| 2016 | 4 301 | 3 571 | 54,6           |
| 2017 | 4 040 | 3 206 | 55,8           |
| 2018 | 3 726 | 2 830 | 56,8           |
| 2020 | 2 388 | 1 729 | 58,0           |
| 2022 | 2 114 | 1 683 | 55,7           |

Starší roky se známým pohlavím: 1994 (47,0 % mužů), 1995 (46,6 %), 1996 (47,6 %) a 2004 (51,0 %). Mužská většina je v řadě až od roku 2012; roky 2005–2011 jsou skryté, takže přesný začátek posunu neznáme.

Podíl mužů v akutních případech `NR-04-40` (`t1d-hospitalizations-e10-subcodes`, případy se známým pohlavím) je v každém roce 2010–2024 mezi 54,7 a 57,7 %. Po podkódech:

| Období    | Všechny podkódy (%) | Bez `E10.5` (%) | `E10.5` (%) | `E10.1` (DKA) (%) |
| --------- | ------------------- | --------------- | ----------- | ----------------- |
| 2010–2018 | 55,5                | 51,4            | 73,2        | 54,6              |
| 2019–2024 | 56,2                | 55,1            | 72,8        | 58,1              |

- **Před rokem 2019 táhne přebytek mužů `E10.5`** (periferní oběhové komplikace, 73 % mužů): 15 356 případů v letech 2010–2018, bez nich je podíl mužů 51,4 %. Případů `E10.5` pak rychle ubylo (979 v roce 2018, 466 v roce 2020, 12 v roce 2024), pravděpodobně změnou kódování.
- **Po roce 2019 je přebytek mužů v ostatních podkódech,** zejména u ketoacidózy `E10.1` (58 % mužů v letech 2019–2024, v roce 2022 jen 53,8 %).
- **Věkové rozdělení podle pohlaví** `NR-04-40` v otevřených datech neuvádí (pohlaví a věkové pásmo jsou samostatné sloupce), takže mužský přebytek nelze přiřadit konkrétní věkové skupině.

#### Odpovědi na výzkumné otázky

**Kolik rozdílu ve 20–39 letech tvoří plánování těhotenství nebo indikace?** Z otevřených dat to určit nelze, `NR-18-01` těhotenství neeviduje. Co data a literatura říkají:

- **Dolní mez z výkonů:** diabetes v těhotenství (`O24`) je v `t1d-diabetes-types-overview` u výkonu `13081` (péče o pumpu): 22 pacientek v roce 2021, 80 v 2022, 103 v 2023, 129 v 2024 a 81 v 2025. Žen ve věku 20–39 let s pumpou je v `NR-18-01` 2025 přibližně 1 945.
- **Těhotenská cukrovka působí opačně:** ženy léčené inzulinem jen v těhotenství vstupují do kohorty (viz `insulin_only_0_39` výše). V letech 2015–2024 přibylo ve 30–34 letech 2 162 nových žen a 692 mužů, do dalšího roku zůstalo 316 žen a 532 mužů. Senzor mělo v prvním roce 4,4 % nových žen a 21,7 % nových mužů, pumpu 0,46 % žen (`t1d-ndr-onset-by-age`). Tyto ženy podíl žen s pumpou snižují. Bez odhadovaných ~300–370 žen s jednorázovým GDM v roce 2025 by byl rozdíl ve 20–39 letech přibližně o 3 p. b. větší, pokud jsou všechny v tomto pásmu a bez pumpy.
- **Literatura:** v T1D Exchange (data 2010–2013) měly nedávno těhotné ženy pumpu v 74 % a CGM v 36 %, dříve těhotné v 60 % a 17 % a nikdy těhotné v 58 % a 12 % ([Polsky et al., 2018](https://doi.org/10.1089/dia.2018.0033)). V randomizované studii AiDAPT zlepšila hybridní uzavřená smyčka čas v cílovém rozmezí v těhotenství z 55,6 na 68,2 % ([Lee et al., 2023](https://doi.org/10.1056/NEJMoa2303911)). Obě ukazují důvod, proč mohou ženy v plodném věku pumpu volit častěji; velikost příspěvku v českých datech neznáme.
- **Co těhotenství nevysvětlí:** rozdíl u dětí a po 40. roce. Ve 40–59 letech rozdíl roste nejvíce.

**Proč je rozdíl +6,6 p. b. už v 0–19 letech?** Rozdíl je v pumpě, je přítomný ve všech pásmech a roste s věkem (`t1d-ndr-pediatric-age-bands`, 2025):

| Věkové pásmo | Pacientů muži / ženy | Pumpa muži (%) | Pumpa ženy (%) | Rozdíl (p. b.) | Pumpa + rtCGM muži (%) | Pumpa + rtCGM ženy (%) | Rozdíl (p. b.) |
| ------------ | -------------------- | -------------- | -------------- | -------------- | ---------------------- | ---------------------- | -------------- |
| 0–4          | 129 / 80             | 71,3           | 77,5           | +6,2           | neuvedeno              | neuvedeno              | neuvedeno      |
| 5–9          | 466 / 400            | 59,2           | 63,5           | +4,3           | neuvedeno              | neuvedeno              | neuvedeno      |
| 10–14        | 902 / 807            | 55,4           | 61,0           | +5,5           | 53,9                   | 59,4                   | +5,5           |
| 15–19        | 1 331 / 1 078        | 47,0           | 54,8           | +7,8           | 45,9                   | 53,8                   | +7,9           |

Ve věku 0–9 let tedy rozhodují rodiče, a rozdíl je přesto přítomný (souhrnně 0–9 let jen pumpa: 61,9 % chlapců a 65,8 % dívek, +4,0 p. b.; ze zveřejněných počtů `with_pump` 368 z 595 a 316 z 480). Pumpa s rtCGM se pro 0–4 a 5–9 let nezveřejňuje (`partial`, malé buňky), a proto ji zde záměrně neodvozuji z ostatních sloupců. Příčinu data neukazují. Zahraniční kohorty mají stejný směr u pumpy a žádný rozdíl u CGM: v německém registru DPV měly dívky do 26 let trvale vyšší šanci na pumpu (OR 1,25 v roce 2019, 95% interval 1,18–1,31) a pohlaví nerozhodovalo o CGM ([Auzanneau et al., 2021](https://doi.org/10.1177/19322968211028608)); ve věku 10–20 let používalo pumpu v roce 2018 45 % chlapců a 53 % dívek ([Boettcher et al., 2021](https://doi.org/10.1136/bmjdrc-2021-002494)). Stejný směr ukázalo srovnání registrů DPV, T1D Exchange a NPDA (2011–2012, n = 54 410): chlapci měli pumpu méně často než dívky ve všech třech ([Sherr et al., 2016](https://doi.org/10.1007/s00125-015-3790-6)).

**Kolik rozdílu ve 40–59 letech jde na vrub mužům s T2D nebo LADA na čistě inzulinu?** Čistě inzulinová kohorta obsahuje i tyto lidi, `NR-18-01` je od T1D neodlišuje a podíl mužů s věkem roste (poměr mužů k ženám: 0–19 let 1,20; 20–29 let 1,22; 30–39 let 1,25; 40–49 let 1,56; 50–59 let 1,65). Ilustrační scénář: přebytek mužů nad referenčním poměrem je T2D/LADA bez pumpy s rtCGM. Referenční poměr 1,25 je poměr v pásmu 30–39 let (3 409 : 2 733). Poměr 1,00 je krajní mez (každý muž navíc nad počtem žen). Scénář je horní odhad vlivu, nikoliv odhad skutečnosti:

| Pásmo | Poměr muži : ženy | Referenční poměr | Přebytek mužů | Pozorovaný rozdíl (p. b.) | Rozdíl po očištění (p. b.) | Vysvětleno (p. b.) | Vysvětleno (%) |
| ----- | ----------------- | ---------------- | ------------- | ------------------------- | -------------------------- | ------------------ | -------------- |
| 40–49 | 1,56              | 1,25             | 876           | 13,4                      | 9,2                        | 4,2                | 31             |
| 40–49 | 1,56              | 1,00             | 1 590         | 13,4                      | 3,9                        | 9,5                | 71             |
| 50–59 | 1,65              | 1,25             | 1 254         | 5,7                       | 2,4                        | 3,3                | 58             |
| 50–59 | 1,65              | 1,00             | 2 043         | 5,7                       | -1,0                       | 6,7                | více než celý  |

Ve 40–49 letech vysvětlí scénář nejvýše asi třetinu rozdílu (a ani za krajního předpokladu ne celý). V 50–59 letech je rozdíl menší a scénář ho při poměru 1,00 převáží. Ve skupinách 0–19, 20–29 a 30–39 let žádný přebytek mužů nad poměrem 1,25 není, takže tam T2D/LADA rozdíl nevysvětluje. Ani přebytek mužů po 40. roce nemusí být T2D/LADA: T1D vzniká po pubertě častěji u mužů (ve Švédsku ve věku 15–34 let v poměru 1,8, [Östman et al., 2008](https://doi.org/10.1111/j.1365-2796.2007.01896.x); v přehledu studií nad 15 let průměrně 1,47, [Diaz-Valencia et al., 2015](https://doi.org/10.1186/s12889-015-1591-y)). Poměr 1,56 může být i skutečný poměr T1D, a scénář je proto opravdu jen horní mez.

**Souvisí vyšší akutní hospitalizace mužů s nižším zavedením rtCGM/AID a vyšší ztrátou senzoru po 18. roce?** Z otevřených agregátů to nelze potvrdit ani vyvrátit. Chybí hospitalizace podle pohlaví a věku (`NR-04-40` je neuvádí společně) a osobní propojení hospitalizací s technologiemi. Dva popisné údaje: mužský podíl hospitalizací byl 54,7 % už v letech 2012 a 2013 (v letech 1994–1996 jen 47 %), kdy byl rozdíl v technologiích podle dostupné řady (od roku 2018) malý, a mezi lety 2018 a 2022 se rozdíl v technologiích zvětšoval, zatímco podíl mužů v `NR-05-01` klesl z 56,8 na 55,7 %. Jde o všechny věky a o případy (ne osoby), takže to souvislost neodmítá. V zahraničí je směr opačný: ve Švýcarsku měly při T1D nejvyšší incidenci hospitalizací s ketoacidózou dospívající dívky (v dospívání 17,67 u dívek a 13,87 u chlapců na 100 000 osoboroků, [Ebrahimi et al., 2022](https://doi.org/10.3389/fendo.2022.940990)) a v T1D Exchange měly dospělé ženy více ketoacidóz (5 % vs. 3 %, [Shah et al., 2018](https://doi.org/10.1016/j.jdiacomp.2018.08.009)).

**Další zdroje k rozdílům mezi pohlavími (ověřené v Europe PMC):**

- [Auzanneau et al., 2023](https://doi.org/10.3389/fendo.2023.1191138) (DPV, dospělí s T1D 2019–2021, n = 13 351): pumpu měly ženy v 39,2 % a muži v 27,6 %, CGM 61,9 % a 58,0 %. Všechna zařízení používaly častěji ženy.
- [Boettcher et al., 2021](https://doi.org/10.1136/bmjdrc-2021-002494) (DPV, 21–40 let, 2004–2018, n = 15 380): pumpa vzrostla v letech 2004–2018 z 18 na 30 % u mužů a z 28 na 49 % u žen (čísla z výsledků, abstrakt uvádí jiná).
- [de Vries et al., 2023](https://doi.org/10.1007/s00125-022-05866-4) (systematický přehled 90 studií o pediatrickém T1D): dívky používaly pumpu častěji ve většině ze šesti studií, které to sledovaly (n = 211 324). Dívky měly také častěji ketoacidózu při diagnóze a hospitalizace.
- [Sherr et al., 2016](https://doi.org/10.1007/s00125-015-3790-6) (DPV, T1D Exchange, NPDA, 2011–2012, n = 54 410): chlapci měli pumpu méně často ve všech třech registrech.
- **Nenalezeno:** rozdělení technologií podle pohlaví z ČENDA, DiaPanther ani SWEET v jejich publikacích není. Dotaz na registry řeší Issue #191.

**Co by otázky 1 a 4 zodpovědělo:** počty pacientů NDR s příznakem těhotenství a hospitalizace `NR-04-40` rozdělené podle pohlaví a věku najednou. Otevřená data ÚZIS to nenabízejí; pokud ÚZIS poskytne agregáty na žádost, patří sem. Do té doby tyto dvě otázky zůstávají otevřené.

</details>

### Kolik lidí má v Česku cukrovku 1. typu? (odhad z `NR-04-77` vs. `NR-18-01`)

České otevřené registry nepublikují jedno klinicky potvrzené celorepublikové číslo pro T1D všech věků (`NR-18-01` typ diabetu neuvádí, `NR-04-77` zase neuvádí věk a pod `E10` zůstává i část pacientů s T2D léčených inzulinem). Jako orientační celostátní rozmezí z `t1d-procedures-e10` (`NR-04-77`, hlavní diagnóza `E10`) slouží tři výkony s odlišným věkovým a klinickým záběrem:

| Výkon (`NR-04-77`, hlavní dg. `E10`)                                                 |     2021 |     2022 |     2023 |     2024 |         2025 | Kdo je v čísle zahrnut a jaká má omezení                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------ | -------: | -------: | -------: | -------: | -----------: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`13022`** Cílené vyšetření diabetologem (odb. `103`)                               | `53 697` | `50 956` | `50 309` | `50 367` | **`50 666`** | Tři roky stabilní kolem 50,5 tis. Zahrnuje dospělé i část dětí (viz níže), ale také část pacientů s T2D na inzulinu kódovaných pod `E10`. Nezachytí pacienty, kteří měli v roce jen komplexní (`13021`: `2 968`) či kontrolní (`13023`: `17 687`) vyšetření nebo pediatrický kód `31022`.                                                                                                                                                                                                                                                                                         |
| **`81449`** Glykovaný hemoglobin HbA1c v laboratoři (odb. `801`)                     | `64 576` | `62 494` | `58 557` | `55 235` | **`52 740`** | Všechny věky (bez věkového omezení). Pokles o `18,3 %` (`-11 836` osob od roku 2021) probíhá souběžně s čištěním kódování `E10` -> `E11`, stárnutím starších ročníků a jen z menší části s nárůstem POCT HbA1c přímo v ordinaci (`01445`, sdílený výkon `S3` vykazovaný praktickými lékaři i řadou diabetologických a dětských ambulancí: `9 077 -> 9 913`, tj. `+836` pod `E10`, u `E11` `+47 %`) a rutinním vyhodnocováním CGM profilů (`13077`: `11 946 -> 25 749`).                                                                                                           |
| **`09543`** Signální výkon klinického vyšetření (odb. `999`, ambulantní specialisté) | `80 333` | `75 852` | `71 464` | `68 083` | **`66 418`** | **Pouze dospělí od 18 let včetně!** Podle [číselníku VZP `VYKONY` (v. 01482)](https://www.vzp.cz/poskytovatele/ciselniky/zdravotni-vykony) se `09543` vykazuje výhradně pojištěncům ode dne dosažení 18 let při návštěvě ambulantního specialisty (historická náhrada regulačního poplatku; obdobou u praktických lékařů a PLDD je `01543`, ze surového `NR-04-77` pod `E10` `5 746` pacientů). Neobsahuje děti do 18 let, ale u dospělých slouží jako nadhodnocená horní mez (zahrnuje všechny odbornosti včetně interny či očního, kde část T2D na inzulinu nadále nese `E10`). |

**Zahrnuje `13022` i děti, a proč ho nelze sčítat s `5 193` dětmi z `NR-18-01`?**

- V českém Seznamu zdravotních výkonů ([vyhláška č. 134/1998 Sb.](https://www.e-sbirka.cz/sb/1998/134), číselník VZP `VYKONY` v. 01482) neexistuje samostatný kód pro cílené vyšetření dětským diabetologem.
- Část dětských diabetologických ambulancí proto vykazuje vyšetření pod odborností `103` (`13022`), zatímco část pracovišť při dětských klinikách vykazuje pediatrické cílené vyšetření **`31022`** (_Cílené vyšetření dětským lékařem_, odb. `301`), které mělo v roce 2025 přímo ve zdrojovém `NR-04-77` pod hlavní diagnózou `E10` přesně **`2 126`** unikátních pacientů (oproti pouze `43` pod `E11`, což potvrzuje, že pod `E10` jde převážně o pediatrické pacienty s T1D; kódy `31022`, `01445` a `01543` jsou kontextová čísla ze surového `NR-04-77` mimo publikovanou tabulku `t1d-procedures-e10.csv`).
- Protože část dětí už v `50 666` (`13022`) obsažena je a `NR-04-77` neuvádí věkové pásmo, **nelze k `50 666` přičítat `5 193` dětí a dospívajících (`0–19` let) z `NR-18-01` ani `2 126` z `31022`** (vedlo by to ke dvojímu započtení téže skupiny dětí).

**Proč `81449` a `09543` klesají, zatímco `13022` se ustálilo, a proč `50 666` nadhodnocuje skutečný T1D?** V datech `NR-04-77` mezi lety 2021 a 2025 klesají pod `E10` všechny obecné a laboratorní výkony (`09543` `-17,3 %`, `81449` `-18,3 %`, `13023` `-29,1 %`; z `61 533` v roce 2016 dle [PMID 31283582](https://pubmed.ncbi.nlm.nih.gov/31283582/)), zatímco pod `E11` tytéž kódy rostou (`81449` `+11,3 %`, `13022` `+8,0 %`). Čerstvý oficiální datový souhrn ÚZIS **[OIS-14-41 (`NZIP 2902`, 4. 11. 2026)](https://www.nzip.cz/data/2902-diabetes-mellitus-vykazovani-datovy-souhrn)** pokrývající 759 českých diabetologií (2023–2025) přímo ukazuje, že **53,7 % všech pacientů s `E10` u diabetologů má současně vykázanou i diagnózu `E11`** (`44 839 + 695` z `84 817`, smíšené kódování v `92,4 %` pracovišť) a součet čistě `E10` (`JENE10`) přes všechna pracoviště činí nejvýš **`38 612`** ještě před deduplikací návštěv více ambulancí.

#### Přísná kohorta jen na inzulinu (`t1d-ndr-strict-insulin-only`, 2010–2025) a citlivostní analýza

Aby bylo možné odhadnout celostátní počet lidí s T1D nezávisle na chybném kódování `E10`/`E11`, sestavujeme z `NR-18-01` přísnou kohortu **`t1d-ndr-strict-insulin-only`**: osoba se započte v roce `Y`, pokud (1) má v roce `Y` jen inzulin (`A10A` bez `A10B` a bez fixních kombinací `A10AE5*`), (2) nemá žádné neinzulinové antidiabetikum v žádném roce celého souboru (`2010–2025`) a (3) první inzulin dostala nejpozději rok po prvním záznamu v NDR (`firstInsulinYear - firstYear <= 1`).

- **Výsledek 2025:** **`34 294`** osob (`2,96 %` z `1 156 709` diabetiků; `0–19`: `5 100`, `20–39`: `9 030`, `40–59`: `9 779`, `60+`: `10 385`). Shoduje se s prezentací ÚZIS 12/2024 (`~33 400`), čistým `JENE10` z `OIS-14-41` (`≤ 38 612` před deduplikací ICP) i modelem T1D Index / IDF Atlas (`34 000 / 33 205`). U dětí `0–14` let (2020–2021) dává `953` vs. `956` v EURODIAB (`-0,3 %`), u dětí `0–18` let (2022) `4 430` vs. `4 427` v ČENDĚ (`+0,07 %`).
- **Artefakt délky historie (`prior_history_years`):** pokles přísné kohorty z `63 222` (2010) na `34 028` (2024) a mírný obrat na `34 294` (2025) **není pokles prevalence T1D**. V roce 2010 chybí léková historie před rokem 2010, takže pacienti s T2D převedení na čistý inzulin před rokem 2010 postupně z řady `60+` mizí (`41 563 -> 10 385`). Starší ročníky `2010–2022` nepoužívejte jako odhad prevalence.
- **Obousměrná citlivostní kontrola (změřeno přímo nad surovým `NR-18-01`):**
  - _Směr dolů (podhodnocení u dospělých, LADA a T1D + metformin/GLP-1):_ ze všech `11 402` uživatelů inzulinových pump s inzulinem v roce 2025 zachytí přísná definice `9 439` (**82,8 %**) a **vyřadí `1 963` (`17,2 %`)** (`1 170` mělo `A10B` v minulých letech, `694` má `A10B` v roce 2025, `99` odklad startu > 1 rok). Záchyt pump podle věku: `0–19`: **`97,2 %`**, `20–39`: **`84,2 %`**, `40–59`: **`74,6 %`**, `60+`: **`65,6 %`** (u `14 100` rtCGM obdobně `80,6 %` celkem, `71,0 %` ve `40–59`).
  - _Směr nahoru (nadhodnocení v `60+` a u jednorázového GDM 2025):_ z `578` nově zachycených žen 15–49 let v roce 2024 zmizelo v roce 2025 z inzulinu **`368` (`63,7 %`)** oproti `68` ze `458` mužů (`14,8 %`); v posledním roce 2025 je tedy v `34 294` odhadem **~300–370 žen s jednorázovým GDM**. Ve skupině `60+` (`10 385`) vstoupilo `7 626` osob už v roce 2010 (bez předchozí historie) a `2 759` od roku 2011 má jen **`1,7 %` pump** (`47` osob, převážně renální/3c/T2D nasazené rovnou na inzulin).
  - _Rozdíl proti oficiálnímu Excelu ÚZIS `NR-18-02` (`NZIP 1769`, 2025):_ ÚZIS v řádku `Pouze A10A` uvádí `70 398`, naše `insulin_only_all` má `68 109`. Přesný rozdíl **`2 289` osob** tvoří uživatelé fixních kombinací inzulinu s GLP-1 (`A10AE5*`, Xultophy/Suliqua pro T2D), které vyřazujeme z čistě inzulinové kohorty.

**Doporučená formulace pro média a veřejné přehledy:**

> Přesný klinický počet všech lidí s cukrovkou 1. typu v Česku otevřené registry ÚZIS neuvádějí. Nejlépe podložený odhad z nezávislých zdrojů se pohybuje kolem **35 tisíc lidí** (věrohodné rozpětí zhruba 32 až 42 tisíc): přísná kohorta z Národního diabetologického registru (`t1d-ndr-strict-insulin-only`, bez jiných antidiabetik od roku 2010) ukazuje v roce 2025 **`34 294`** osob, model T1D Index / IDF Atlas `34 000 / 33 205` a oficiální souhrn ÚZIS `OIS-14-41` dokládá, že u diabetologů má nadpoloviční většina pacientů s kódem `E10` (`53,7 %`) vykázané i `E11`. Samotné administrativní počty pod `E10` v `NR-04-77` jsou proto vyšší: cílené vyšetření u diabetologa (`13022`) mělo `50 666` lidí, laboratorní HbA1c (`81449`) `52 740` a ambulantní specialisté celkem 18+ (`09543`) `66 418`. Pro děti a dospívající `0–19` let uvádí `NR-18-01` `5 193` pojištěnců čistě na inzulinu (`5 100` v přísné kohortě); toto číslo nelze k celostátním číslům přičítat.

## 6. Statistická omezení pro výzkum a závěrečné práce

Pokud data používáte v odborné publikaci, bakalářské nebo diplomové práci, počítejte s těmito 9 biostatistickými a metodickými omezeními (na která se oponenti a recenzenti typicky ptají):

1. **Binomická nejistota u malých okresů (`t1d-ndr-by-district` a `t1d-ndr-by-region`):** v kohortě `youth_0_19_insulin_only` má 30 ze 77 okresů méně než 50 dětí a 6 okresů méně než 30 dětí (např. Jeseník `n = 18`, 7 s pumpou = `38,9 %` má 95% Wilsonův interval spolehlivosti `20,3–61,4 %`). Obě tabulky proto publikují předpočítané 95% Wilsonovy intervaly spolehlivosti (`pct_pump_ci_low` / `pct_pump_ci_high` a `cgm_share_ci_low` / `cgm_share_ci_high`, respektující `< 5` SDC). Bodové podíly malých okresů nikdy neřaďte jako přesný žebříček bez zohlednění šířky intervalu.
2. **Ekologický klam a hrubé sazby na 1 000 pacientů NDR (`clinics_per_1000_ndr`, `hosp_per_1000_ndr`):** korelace krajských agregací nevypovídá o individuální kauzalitě, protože pacienti dojíždějí do Diabetologických center napříč kraji a NRPZS neměří úvazky (FTE). Přepočty `clinics_per_1000_ndr` (v `t1d-clinics-by-region`, pracoviště 2026 obsluhující všechny `all_dm` dělené rezidenty `insulin_only_all` 2025) a `hosp_per_1000_ndr` (v `t1d-hospitalizations-by-region`, hospitalizace `E10` dělené `insulin_only_all`, kde u `CZ099` vzniká meziregistrový artefakt) jsou pouze hrubé orientační indexy a nenahrazují věkovou standardizaci podle populace ČSÚ.
3. **Počty nejsou míry na obyvatele:** absolutní počty pacientů a hospitalizací mezi kraji a okresy nelze přímo číst jako prevalenci či incidenci. Přepočet na 100 000 obyvatel podle středního stavu ČSÚ a přímou věkovou standardizaci ESP 2013 obsahují tabulky `t1d-regional-rates-esp2013` (kraje, 2010–2025) a `t1d-district-rates` (okresy, 2025). Interval spolehlivosti standardizované míry počítám gama metodou s Wilsonovou–Hilfertyho aproximací kvantilů chí-kvadrát. Standardizovaný krajský rozdíl u všech pacientů čistě na inzulinu tvoří hlavně dospělí s cukrovkou 2. typu na inzulinu; do sdělení o cukrovce 1. typu nepatří.
4. **Korelovaná pozorování v `t1d-ndr-transition` vs. uzavřená kohorta `t1d-ndr-transition-cohort`:** průřezově-longitudinální tabulka `t1d-ndr-transition` spojuje 5 kalendářních let (`2020–2024`), takže tentýž pacient přispívá více paciento-roky a spojuje efekt věku s růstem adopce. Doplňková tabulka `t1d-ndr-transition-cohort` proto sleduje dvě fixní uzavřené kohorty týchž jedinců po `id_pacient` od roku 2018 do roku 2025 (`cohort_2018_age14`, věk 14–21 let; `cohort_2018_age16`, věk 16–23 let) s pevným výchozím jmenovatelem `baseline_patients` (všichni zařazení na začátku, i ti, kdo z registru později vypadli; chrání 1–4 skrytých úmrtí či odchodů, ale nese silný vliv kalendářního rozmachu senzorů a pump v letech 2018–2025 a párovou závislost mezi ročníky). Sloupce `cgm_share_ci_low` / `cgm_share_ci_high` vyjadřují 95% Wilsonův CI pro `pct_any_sensor` (rtCGM + FGM dohromady; nad 100% populačním cenzem mají superpopulační interpretaci).
5. **Zaokrouhlení: nejdřív počty, pak jedno zaokrouhlení.** Podíly v tabulkách mají dvě desetinná místa a počítají se přímo z počtů. Kdo chce jedno desetinné místo, počítá ho znovu z počtů, ne z už zaokrouhleného procenta: pumpu mělo v roce 2021 1 320 ze 4 608 dětí, tedy 28,6 % (tabulka uvádí 28,65 %; dalším zaokrouhlením této hodnoty by vyšlo chybných 28,7 %). V textech cituji nejvýš jedno desetinné místo; dvě místa v tabulkách slouží ke kontrole, ne jako tvrzení o přesnosti.
6. **Nula a 100 % se zveřejňují záměrně.** Pravidlo `< 5` skrývá počty 1–4 a buňky, ze kterých by šly dopočítat. Nulový doplněk se neskrývá: v roce 2025 má 100% podíl senzorů u dětí 39 okresů a 2 kraje.
7. **Výdaje jsou v běžných cenách.** Tabulka `t1d-devices-by-insurer` (CSV/JSON/Parquet) uvádí výhradně nominální úhrady v běžných cenách daného roku bez očištění o inflaci. Částky za pomůcky jsou včetně DPH platné v daném roce (15 % do roku 2023, 12 % od roku 2024), částky za výkony jsou bez DPH (zdravotní výkony jsou od DPH osvobozeny). Graf 13 (`13-insurers-device-spend-5y`) doplňuje orientační přepočet do stálých cen roku 2025 podle roční inflace ČSÚ CPI (2022: 15,1 %, 2023: 10,7 %, 2024: 2,4 %, 2025: 2,5 %; bazický index 2025 = 100: 74,8 až 100,0).
8. **Zlom v roce 2026:** [zákon č. 288/2025 Sb.](https://www.e-sbirka.cz/sb/2025/288) od roku 2026 hradí senzory i dospělým s cukrovkou 2. typu. Počty lidí se senzorem i výdaje v roce 2026 skokově vzrostou a s rokem 2025 nepůjdou přímo srovnávat.
9. **Technické pasti při spojování tabulek:** (a) tabulky `t1d-ndr-by-region` a `t1d-hospitalizations-by-region` obsahují 15 regionů (včetně `CZ099`), zatímco `t1d-clinics-by-region` obsahuje 14 krajů bez `CZ099`; (b) sloupec `manufacturer` v `t1d-devices-*` obsahuje čitelný název značky (odpovídá `vzp-diabetes-devices.manufacturer_name`), nikoliv 3znakový kód `VYR` (`vzp-diabetes-devices.manufacturer`).

### Senzitivní analýza kohorty `A10A + A10B` (inzulin v kombinaci s neinzulinovými antidiabetiky, NDR 2015–2025)

Primární čistě inzulinové kohorty (`youth_0_19_insulin_only`, `insulin_only_0_39`) vyřazují pacienty s jakýmkoliv neinzulinovým antidiabetikem (`A10B`), aby oddělily T1D od T2D. Níže je empirická senzitivní kontrola ze surového `NR-18-01` (bez fixních kombinací bazálního inzulinu s GLP-1 RA `A10AE54`/`A10AE56`), kolik osob mělo souběh `A10A + A10B` a jak by jejich zahrnutí posunulo hlavní podíly:

<details>
<summary><strong>Zobrazit tabulku senzitivní analýzy A10A + A10B (NDR 2015–2025)</strong></summary>

| Věkové pásmo  | Rok  | Čistě na inzulinu (`A10A` bez `A10B`)      | Souběh `A10A + A10B` (vyřazeno)          | Sloučená kohorta (`A10A` bez fixních kombinací `A10AE5*`) | Posun senzorů (p. b.) | Posun pump (p. b.) |
| ------------- | ---- | ------------------------------------------ | ---------------------------------------- | --------------------------------------------------------- | --------------------: | -----------------: |
| **0–19 let**  | 2015 | `3 708` (senzor 11,6 %, pumpa 24,3 %)      | `60` (senzor 13,3 %, pumpa 16,7 %)       | `3 768` (senzor 11,7 %, pumpa 24,2 %)                     |               `+0,03` |            `-0,12` |
| **0–19 let**  | 2020 | `4 348` (senzor 87,0 %, pumpa 26,6 %)      | `79` (senzor 65,8 %, pumpa 21,5 %)       | `4 427` (senzor 86,7 %, pumpa 26,5 %)                     |               `-0,38` |            `-0,09` |
| **0–19 let**  | 2024 | `5 146` (senzor 98,2 %, pumpa 47,4 %)      | `98` (senzor 78,6 %, pumpa 28,6 %)       | `5 244` (senzor 97,8 %, pumpa 47,0 %)                     |               `-0,37` |            `-0,35` |
| **0–19 let**  | 2025 | **`5 193` (senzor 98,6 %, pumpa 55,7 %)**  | **`125` (senzor 80,0 %, pumpa 23,2 %)**  | **`5 318` (senzor 98,2 %, pumpa 54,9 %)**                 |           **`-0,44`** |        **`-0,76`** |
| **20–39 let** | 2020 | `10 401` (senzor 52,1 %, pumpa 23,5 %)     | `1 883` (senzor 11,6 %, pumpa 4,1 %)     | `12 284` (senzor 45,9 %, pumpa 20,5 %)                    |               `-6,20` |            `-2,97` |
| **20–39 let** | 2024 | `10 606` (senzor 78,5 %, pumpa 31,3 %)     | `2 420` (senzor 20,0 %, pumpa 6,2 %)     | `13 026` (senzor 67,7 %, pumpa 26,7 %)                    |              `-10,87` |            `-4,67` |
| **20–39 let** | 2025 | **`10 787` (senzor 81,7 %, pumpa 35,0 %)** | **`2 486` (senzor 20,6 %, pumpa 6,8 %)** | **`13 273` (senzor 70,2 %, pumpa 29,7 %)**                |          **`-11,43`** |        **`-5,29`** |

</details>

**Metodický závěr:** u mládeže `0–19` let tvoří skupina `A10A + A10B` pouze `2,4 %` (`n = 125` v roce 2025; nižší podíl senzorů `80,0 %` a pump `23,2 %` pravděpodobně odráží i příměs pediatrického T2D vedle adolescentů s T1D s přidaným metforminem) a její případné zahrnutí by hlavní podíly změnilo jen minimálně (`-0,44` p. b. u senzorů, `-0,76` p. b. u pump). U dospělých `20–39` let vykazuje skupina `A10A + A10B` (`n = 2 486`) velmi nízký podíl senzorů (`20,6 %`) i pump (`6,8 %`), což empiricky potvrzuje, že v ní převažuje časný diabetes 2. typu a vyloučení `A10B` z čistě inzulinové T1D kohorty je metodicky oprávněné.

### Speciální typy diabetu mimo T1D/T2D (`LADA`, `MODY`, `Typ 3c`, `CFRD`, `PTDM`, `O24`, `P70`)

Diabetes v praxi netvoří jen `E10` (T1D) a `E11` (T2D). České otevřené registry však používají 3znakovou až 4znakovou klasifikaci MKN-10, ve které řada vzácných a sekundárních typů nemá vlastní kód:

<details>
<summary><strong>Zobrazit přehled kódování speciálních typů diabetu v MKN-10 (LADA, MODY, Typ 3c, CFRD, PTDM, O24, P70)</strong></summary>

| Typ diabetu                                                    | Jak se kóduje v MKN-10 a v českých registrech ÚZIS                                                                                                                                                                                                                       | Co lze v otevřených datech dnes vyčíst (a co nelze)                                                                                                                                                                                                           |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **LADA** (pomalu progredující autoimunitní diabetes dospělých) | Nemá vlastní kód MKN-10; vykazuje se jako `E10`, v časné fázi často jako `E11` s `A10B`. Po přechodu na čistý inzulin vstupuje v NDR do `insulin_only_all` (zejména pásma `30–59` let).                                                                                  | Nelze oddělit od klasického dospělého T1D bez laboratorních autoprotilátek (anti-GAD) a C-peptidu, které otevřené registry neobsahují.                                                                                                                        |
| **MODY** (monogenní diabetes)                                  | Nemá vlastní 3znakový kód MKN-10; v praxi je rozptýlen mezi `E13`, `E10` a `E11`. Děti léčené dietou nebo sulfonylureou vstupují v NDR do `youth_0_19`, nikoliv do `youth_0_19_insulin_only`.                                                                            | Přesná epidemiologie vyžaduje genetické potvrzení (registr ČENDA u dětí / specializovaná centra); v `NR-18-01` není genetický příznak přítomen.                                                                                                               |
| **Typ 3c (pankreatogenní), CFRD, PTDM**                        | Sekundární formy diabetu (po pankreatitidě/resekci slinivky, při cystické fibróze nebo po transplantaci) se souhrnně vykazují pod kódem **`E13`** (_Jiný určený diabetes mellitus_).                                                                                     | V otevřených sadách `NR-04-77` (2025: `2 428` pacientů na kontrole `13022` u `E13`) a `NR-05-01` (2024: `234` hospitalizací `E13`) jsou `E13` vidět souhrnně, ale nelze v nich oddělit Typ 3c od CFRD, PTDM či MODY.                                          |
| **Diabetes v těhotenství (`O24`, vč. GDM)**                    | 3znakový kód `O24` v `NR-04-77` a `NR-05-01` zahrnuje kromě těhotenského diabetu (`O24.4` GDM) také pregestační T1D (`O24.0`) a T2D (`O24.1`), proto se pod `O24` objevují i pacientky na pumpě (`13081`).                                                               | V `NR-04-77` (2025: `8 994` pacientek u kontroly `13022` pod `O24`) a `NR-05-01` (2024: `225` hospitalizací `O24`); v `NR-18-01` izolujeme vliv GDM pohlavní stratifikací (`sex = male`).                                                                     |
| **Novorozenecké poruchy glykémie a neonatální DM (`P70`)**     | 3znakové `P70` v `NR-05-01` zahrnuje přechodné novorozenecké hypoglykémie dětí diabetických matek (`P70.0`–`P70.1`), iatrogenní a ostatní novorozenecké hypoglykémie včetně dětí nediabetických matek (`P70.3`–`P70.4`), vedle raritního neonatálního diabetu (`P70.2`). | V `NR-05-01` (2024: `66` hospitalizací pod `P70` souhrnně); nejde o samotnou incidenci neonatálního diabetu. Kód `E12` (podvýživový diabetes) WHO vyřadila z klinické klasifikace už v roce 1999 a v českých datech představuje reziduální kódovací artefakt. |

</details>

Samostatná srovnávací tabulka **`t1d-diabetes-types-overview`** (`data/processed/t1d-diabetes-types-overview.csv` / `.parquet`, 2021–2025) shrnuje všech 7 kategorií (`E10`, `E11`, `E12`, `E13`, `E14`, `O24`, `P70`) v ambulantních výkonech (`13022`, `13021`, `13081`, `81449` z `NR-04-77`) vedle ukončených hospitalizací (`NR-05-01`, s `< 5` SDC ochranou). Sloupce z `NR-04-77` nikdy nesčítejte mezi sebou.

## 7. Kontrola kvality, šetrné stahování a reprodukovatelnost

Každé spuštění zpracování:

1. Stahuje data pouze přes HTTPS z pevného allowlistu oficiálních domén (`datanzis.uzis.gov.cz`, `data.mzcr.cz`, `data.csu.gov.cz`, `www.vzp.cz`, `media.vzpstatic.cz`, `opendata.sukl.gov.cz`).
2. Respektuje kadenci zdrojů: uzavřené archivy (`immutable`) při shodě SHA-256 nevysílají žádný síťový požadavek; živé zdroje drží `TTL`, podmíněné hlavičky (`ETag` / `If-Modified-Since` → `304`), 1,5s prodlevu na doménu a `Retry-After`.
3. Počítá SHA-256 otisk každého staženého souboru a zapisuje jej spolu s `pipelineVersion` a `nodeVersion` do `data/processed/provenance.json`. Pro bitově deterministické sestavení nad shodnými lokálními vstupy podporuje `scripts/build-dataset.ts` proměnnou prostředí `SOURCE_DATE_EPOCH`.
4. **Reprodukovatelnost zmrazeného vydání vs. živých URL:** živé soubory na `datanzis.uzis.gov.cz` ÚZIS při nových vydáních přepisuje na téže adrese. Pro přesnou replikaci výsledků v odborném článku nebo diplomové práci proto vždy citujte konkrétní zmrazené vydání repozitáře (GitHub Release tag `v1.0.0` / archiv Zenodo DOI) a kontrolní součty z `data/SHA256SUMS`, nikoliv budoucí běh `pnpm refresh`.
5. Spouští automatické testy (`pnpm validate`), které brání publikaci poškozených, neúplných, metodicky chybných nebo osobních dat.

### Roční přechod archivů ÚZIS a limitů ÚHS (kontrolní seznam k 1. 1.)

Jednou ročně při přechodu kalendářního roku proveďte 3 kontroly:

1. **Archivy ÚZIS (`NR-04-82` a `NR-04-80`):** jakmile ÚZIS přesune uzavřený předchozí rok do složky `/Archiv/...-YYYY.csv.gz`, doplňte jej do `sources.json` s `fetchPolicy: "immutable"` a do `scripts/fetch-sources.ts` + `scripts/build-dataset.ts` (případný chybějící rok zachytí test souvislosti let v `tests/data-quality.test.ts`).
2. **Zákonné roční limity ÚHS (`src/vzp.ts`):** ověřte v aktuálním znění **[zákona č. 288/2025 Sb.](https://www.e-sbirka.cz/sb/2025/288)** (příloha Tabulka č. 1) a metodice VZP `PZT`, zda nedošlo ke změně ročních limitů skupin `05.02.04.02` a `05.02.05.01` nebo sazby DPH.
3. **Aktualizace ročníků v textech:** po vydání nového ročníku NDR (`NR-18-01`) nebo NRHOSP (`NR-05-01`) spusťte `pnpm validate`; test `tests/integrity-and-parity.test.ts` přesně označí každé číslo v `README.md`, `README.en.md` a `docs/index.html`, které je třeba aktualizovat.

Přehled dat, která v českých veřejných registrech dnes chybí, najdete v [`GAPS.md`](./GAPS.md). Kompletní mapa zdrojů je v [`SOURCES.md`](./SOURCES.md), vysvětlení pojmů v [`GLOSSARY.md`](./GLOSSARY.md).
