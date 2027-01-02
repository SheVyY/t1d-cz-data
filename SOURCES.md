# Mapa českých datových zdrojů o diabetu 1. typu a architektura zpracování dat

Tento dokument popisuje kompletní ekosystém veřejných dat o diabetu 1. typu (T1D) v České republice, které zdroje automaticky stahujeme, jak s nimi pracujeme šetrně vůči veřejným serverům a jaké další zdroje existují. Pro dotazy správců registrů (ÚZIS ČR, VZP ČR, SÚKL, DIA/NKOD) nebo redakcí slouží kontakt `data@sjednickou.cz`.

## 1. Architektura zpracování dat

```mermaid
flowchart TD
    subgraph CZ["Oficiální české veřejné zdroje (HTTPS allowlist)"]
        NDR["ÚZIS NDR NR-18-01\nEpidemiologie DM 2010–2025\n(16 mil. osoboroků, kraje, CGM/pumpy)"]
        NR82["ÚZIS NRHZS NR-04-82\nZdravotnické prostředky 2024–2026\n(kódy VZP, věk, E10)"]
        NR80["ÚZIS NRHZS NR-04-80\nLéčiva A10A + glukagon 2024–2026\n(ATC, věk, E10)"]
        NRHOSP["ÚZIS NRHOSP NR-05-01\nHospitalizace 1994–2024\n(zdg E10, akutní vs. plánované)"]
        NR77["ÚZIS NRHZS NR-04-77\nVýkony dle diagnózy 2021–2025\n(E10, body odbornosti 103)"]
        NR78["ÚZIS NRHZS NR-04-78\nVýkony dle odbornosti 2021–2025\n(E10 napříč 14 odbornostmi)"]
        NR79["ÚZIS NRHZS NR-04-79\nPacienti dle odbornosti 2010–2025\n(jedinečné E10 ve 30 oborech)"]
        NR46["ÚZIS NRHZS NR-04-46\nDojíždění za ZP 2021–2025\n(okres bydliště vs. předepsání)"]
        NR68["ÚZIS NRHZS NR-04-68\nPreskripce pump a CGM 2025–2026\n(kraj a typ pracoviště, osoboměsíce)"]
        NR40["ÚZIS NRHZS NR-04-40\n4znakové akutní hosp. 2010–2025\n(DKA E10.1, kóma E10.0, 6,9 mil. ř.)"]
        NR2301["ÚZIS NRIP NR-23-01\nIntenzivní péče 2010–2025\n(dny JIP a ARO u E10)"]
        NR0409["ÚZIS NRHZS NR-04-09\nDélka pobytu 2010–2025\n(fakultní a ostatní nemocnice)"]
        NR38["ÚZIS NRHZS NR-04-38\nHospitalizace mimo kraj 2010–2025\n(kraj bydliště a kraj nemocnice)"]
        NR30["ÚZIS NRHZS NR-04-30\nÚhrady 7 pojišťoven 2021–2025\n(sk. 05 v Kč, 2,63 mil. ř.)"]
        NR28["ÚZIS NRHZS NR-04-28\nInzuliny a glukagon, 7 pojišťoven 2021–2025\n(balení a Kč, všechny typy diabetu)"]
        NRPZS["ÚZIS NRPZS NR-01-06\nPracoviště diabetologie\n(832 míst, 28 dětských)"]
        CSU["ČSÚ DataStat OBY02D + OBY04BCR + OBY04PRIC05\nDemografie, úmrtnostní tabulky a příčiny smrti 2001–2025\n(ESP 2013, míry na 100 000, SMR)"]
        VZP["VZP ČR PZT skupina 05\nAktuální + předchozí + 2021–2025\n(úhrady, UHS, historický překlad)"]
        SUKL["SÚKL eRecept + DLP\nVýdej inzulinu a glukagonu 2018–2026\n(balení po krajích, ATC A10A/H04AA)"]
    end

    subgraph FETCH["1. Šetrné a bezpečné stahování (src/safe-fetch.ts)"]
        POL["Respektování kadence a TTL\n• immutable archivy: 0 síť. požadavků\n• ETag / If-Modified-Since (304)\n• 1,5 s prodleva na doménu + Retry-After\n• SHA-256 otisk + kontrola magic bytes"]
    end

    subgraph PROCESS["2. Streamované zpracování a kontrola (Node 26)"]
        DEDUP["Přesná deduplikace podle klíče ÚZIS\n(žádné sčítání unikátních pacientů napříč kódy)\n+ UHS klasifikace VZP (bez neinzulinových CADD/IgG)"]
        SQLITE[("Lokální SQLite\n.local/t1d-cz.sqlite\n(pro SQL analýzy)")]
        QA["Automatické testy a ochrana soukromí\n(node --test, Zod, tsc, gitleaks, CodeQL)"]
    end

    subgraph OUT["3. Standardizované otevřené výstupy (CC BY 4.0)"]
        STD["Formáty pro organizace a vědce\n• UTF-8 CSV + JSON\n• Apache Parquet (.parquet)\n• Excel sešit s metodikou (.xlsx)\n• Frictionless datapackage.json\n• W3C CSVW (*.csv-metadata.json)\n• NKOD DCAT-AP-CZ (catalog.dcat.jsonld)"]
        VIS["Veřejné výstupy a hlídač\n• reports/cz-t1d-overview.md\n• reports/vzp-monthly-diff.md\n• visualizations/*.vl.json + en/ + svg/ (35 CZ + 35 EN)\n• 4stránkový dvojjazyčný web (docs/ + docs/en/)"]
    end

    NDR --> POL
    NR82 --> POL
    NR80 --> POL
    NRHOSP --> POL
    NR77 --> POL
    NR78 --> POL
    NR79 --> POL
    NR46 --> POL
    NR68 --> POL
    NR40 --> POL
    NR2301 --> POL
    NR0409 --> POL
    NR38 --> POL
    NR30 --> POL
    NR28 --> POL
    NRPZS --> POL
    CSU --> POL
    VZP --> POL
    SUKL --> POL

    POL --> DEDUP
    DEDUP --> SQLITE
    DEDUP --> QA
    QA --> STD
    QA --> VIS
```

## 2. Katalog veřejných zdrojů v ČR

### A) Zdroje automaticky zpracovávané v `t1d-cz-data`

| ID v `sources.json`                        | Správce          | Pokrytí          | Kadence             | Politika stahování        | Podmínky užití zdroje                                                                                                                                                                                    | Co přináší pro T1D                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------ | ---------------- | ---------------- | ------------------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `uzis-nr-18-01`                            | ÚZIS ČR (NDR)    | 2010–2025        | ročně               | `yearly` (TTL 30 dní)     | CC BY 4.0 (NKOD / NZIP)                                                                                                                                                                                  | 16 ročníků vývoje využívání CGM/FGM a pump po 14 krajích a 77 okresech, primární dětská kohorta `youth_0_19_insulin_only`, čistě inzulinové kohorty (`A10A` bez `A10B`) a přechod 14–25 let.                                                                                                                                     |
| `uzis-nr-04-82` + `2024`                   | ÚZIS ČR (NRHZS)  | 2024–2026        | čtvrtletně / archiv | `quarterly` / `immutable` | Volný přístup (`data.gov.cz`)                                                                                                                                                                            | Unikátní pacienti podle přesného 7místného kódu VZP (Dexcom G6/G7, Libre 2/2+/3+, Guardian 4, A8 Nano, pumpy).                                                                                                                                                                                                                   |
| `uzis-nr-04-80` + `2024`                   | ÚZIS ČR (NRHZS)  | 2024–2026        | čtvrtletně / archiv | `quarterly` / `immutable` | Volný přístup (`data.gov.cz`)                                                                                                                                                                            | Unikátní pacienti podle inzulinů (`ATC A10A`) a glukagonu (`H04AA01`).                                                                                                                                                                                                                                                           |
| `uzis-nr-05-01`                            | ÚZIS ČR (NRHOSP) | 1994–2024        | ročně               | `yearly` (TTL 30 dní)     | CC BY 4.0                                                                                                                                                                                                | 31 ročníků hospitalizací s hlavní diagnózou `E10` (akutní, plánovaná i ostatní/překladová přijetí, věk, kraje, operace, úmrtí).                                                                                                                                                                                                  |
| `uzis-nr-04-40`                            | ÚZIS ČR (NRHZS)  | 2010–2025        | ročně               | `yearly` (TTL 30 dní)     | CC BY 4.0 (NKOD / NZIP)                                                                                                                                                                                  | 16 ročníků 4znakových akutních hospitalizací `E10.0–E10.9` (DKA `E10.1`, kóma `E10.0`, komplikace `E10.2–E10.8`, bez komplikací `E10.9`) a těhotenských hospitalizací `O24.0–O24.9` (pregestační diabetes léčený inzulinem `O24.0` vs. GDM `O24.4`).                                                                             |
| `uzis-nr-04-30`                            | ÚZIS ČR (NRHZS)  | 2021–2025        | ročně               | `yearly` (TTL 30 dní)     | CC BY 4.0 (NKOD / NZIP)                                                                                                                                                                                  | Roční úhrady v Kč (`uhrada_ZP`) a objemy balení (`mnozstvi`) zdravotnických prostředků sk. 05 napříč všemi 7 českými zdravotními pojišťovnami (`111`, `201–213`).                                                                                                                                                                |
| `uzis-nr-04-77`                            | ÚZIS ČR (NRHZS)  | 2021–2025        | čtvrtletně          | `quarterly` (TTL 7 dní)   | Volný přístup (`data.gov.cz`)                                                                                                                                                                            | Vykázané výkony odb. 103, sesterské 911 (`06130`/`06131`/`06145`), VZP kódy `13111`–`13114`, `13117`–`13119` a top-20 laboratorních/klinických kódů u hlavní dg. `E10`.                                                                                                                                                          |
| `uzis-nr-04-78`                            | ÚZIS ČR (NRHZS)  | 2021–2025        | ročně               | `yearly` (TTL 30 dní)     | Volný přístup (`data.gov.cz`)                                                                                                                                                                            | Výkony u hlavní diagnózy `E10` rozdělené podle 14 lékařských odborností (`103` diabetologie, `104` endokrinologie, `301`/`3F1` pediatrie, `705` oční, `801` biochemie aj.; #180).                                                                                                                                                |
| `uzis-nr-04-79` + `2020` + `2010-2019`     | ÚZIS ČR (NRHZS)  | 2010–2025        | ročně / archiv      | `yearly` / `immutable`    | Volný přístup (`data.gov.cz`)                                                                                                                                                                            | Přesně deduplikované počty unikátních pacientů s hlavní diagnózou `E10` podle smluvní lékařské odbornosti a roku napříč 30 ověřenými obory (`103`, `301`, `705`, `102`, `107`, `108`, `209`, `501`, `006`, `901`, `916`, `719` aj., `< 5` SDC; #240).                                                                            |
| `uzis-nr-04-46`                            | ÚZIS ČR (NRHZS)  | 2021–2025        | ročně               | `yearly` (TTL 30 dní)     | Volný přístup (`data.gov.cz`)                                                                                                                                                                            | Poukazy ZP podle okresu bydliště (`okres_pacient`), okresu předepsání (`okres_predepsani`) a výdeje: podíl balení CGM senzorů a pump předepsaných mimo okres bydliště ve všech 77 okresech ČR (#180).                                                                                                                            |
| `uzis-nr-04-38`                            | ÚZIS ČR (NRHZS)  | 2010–2025        | ročně               | `yearly` (TTL 30 dní)     | Volný přístup (`data.gov.cz`)                                                                                                                                                                            | Akutní hospitalizace podle kraje bydliště a kraje nemocnice (`kraj_pacient`, `kraj_ICZ`), hlavní diagnóza `E10`, 13,67 mil. řádků. Tabulka `t1d-hospitalizations-commuting-by-region`                                                                                                                                            |
| `uzis-nr-04-28`                            | ÚZIS ČR (NRHZS)  | 2021–2025        | ročně               | `yearly` (TTL 30 dní)     | Volný přístup (`data.gov.cz`)                                                                                                                                                                            | Balení a úhrady léčiv v Kč podle kódu SÚKL, měsíce a 7 pojišťoven, 2,44 mil. řádků. Z nich inzuliny `A10A` a glukagon `H04AA01` v tabulce `t1d-insulins-by-insurer`. Bez diagnózy, platí pro všechny typy diabetu                                                                                                                |
| `uzis-nr-04-68` (+ lokální archivy `YYYY`) | ÚZIS ČR (NRHZS)  | 2025–2026        | čtvrtletně          | `quarterly` (TTL 7 dní)   | Volný přístup (`data.gov.cz`)                                                                                                                                                                            | Pumpy a CGM u `E10` po měsících a předepisujících pracovištích (137 MB `.gz`, klouzavých 24 měsíců); rok, který ÚZIS ze živého souboru vyřadí, doplní volitelný lokální archiv `uzis-nr-04-68-YYYY.csv.gz` (najde se podle názvu) bez dvojího sčítání (#222); publikováno jen po krajích a typech pracoviště, bez IČP, IČZ a IČO |
| `uzis-nr-01-06`                            | ÚZIS ČR (NRPZS)  | aktuální         | měsíčně             | `monthly` (TTL 24 h)      | Volný přístup (`data.gov.cz`)                                                                                                                                                                            | Mapa 832 diabetologických pracovišť (824 dospělých, 28 s přesným oborem dětské endokrinologie a diabetologie, 20 smíšených) po 14 krajích i 77 okresech ČR + párování 5 garantovaných sítí ČDS ČLS JEP (`t1d-cds-networks-by-region`).                                                                                           |
| `uzis-nr-01-06-2025`, `uzis-nr-01-06-2026` | ÚZIS ČR (NRPZS)  | 11/2025, 12/2026 | archiv              | `immutable`               | Volný přístup (`data.gov.cz`)                                                                                                                                                                            | Starší registry. Slouží jen k určení kraje poskytovatelů, kteří předepsali pumpu nebo CGM a v aktuálním registru už nejsou (`t1d-device-prescribing-by-region`).                                                                                                                                                                 |
| `csu-oby02d`                               | ČSÚ (DataStat)   | 2010–2025        | ročně               | `yearly` (TTL 30 dní)     | Volný přístup (`data.gov.cz` / [zák. č. 89/1995 Sb.](https://e-sbirka.gov.cz/sb/1995/89))                                                                                                                | Střední stav obyvatel k 1. 7. podle pětiletých věkových skupin pro ČR, 14 krajů (`NUTS-3`) a 77 okresů (`LAU-1`); jmenovatel pro přepočty na 100 000 obyvatel a přímou standardizaci ESP 2013.                                                                                                                                   |
| `csu-oby04bcr`                             | ČSÚ (DataStat)   | 2010–2025        | ročně               | `yearly` (TTL 30 dní)     | Volný přístup (`data.gov.cz` / [zák. č. 89/1995 Sb.](https://e-sbirka.gov.cz/sb/1995/89))                                                                                                                | Národní úmrtnostní tabulky za ČR podle jednoletého věku (`0–105+`) a pohlaví (`qx` `5500UT`, `Px` `9379UT`): srovnávací pravděpodobnosti úmrtí pro výpočet standardizovaného poměru úmrtnosti (`SMR`) přísné kohorty NDR.                                                                                                        |
| `csu-oby04pric05`                          | ČSÚ (DataStat)   | 2001–2025        | ročně               | `yearly` (TTL 30 dní)     | Volný přístup (`data.gov.cz` / [zák. č. 89/1995 Sb.](https://e-sbirka.gov.cz/sb/1995/89))                                                                                                                | Zemřelí podle prvotní příčiny smrti, věku, pohlaví a kraje. Používáme `E10` a `E11–E14` za celou ČR po pětiletých obdobích; kraje jen pro kontrolu součtu.                                                                                                                                                                       |
| `vzp-pzt-poukaz` + `prev` + `2025`–`2021`  | VZP ČR           | 2021–2026        | měsíčně (k 1.)      | `monthly` / `immutable`   | Provozní katalog (§ 2 odst. 1 a § 14c [zák. 106/1999 Sb.](https://e-sbirka.gov.cz/sb/1999/106), [48/1997 Sb.](https://e-sbirka.gov.cz/sb/1997/48) a [288/2025 Sb.](https://e-sbirka.gov.cz/sb/2025/288)) | Aktuální úhrady sk. 05 (`UHR1`/`UHR2`, `MJD`, `LIM1`, `UDO`), roční limity ÚHS s DPH, historický překlad 2021–2025 a měsíční přehled změn (Seed URL v `sources.json`, aktuální verze v `provenance.json`).                                                                                                                       |
| `sukl-erecept-vydej` + `sukl-dlp`          | SÚKL             | 2018–2026        | měsíčně             | `monthly` (ETag)          | Uvést SÚKL jako zdroj, nezměnit význam dat ([podmínky](https://opendata.sukl.gov.cz/podminky-uziti-otevrenych-dat))                                                                                      | Vydaná balení inzulinu a glukagonu v lékárnách podle kraje. Roční soubory eRecept se spojují s číselníkem léčiv DLP, který určuje ATC skupinu (`A10A` inzulin, `H04AA` glukagon).                                                                                                                                                |

Geometrické hranice 14 krajů (`visualizations/geo/cz-regions-nuts3.geo.json`) pocházejí z veřejné sady **Eurostat GISCO NUTS 2024** (`1:3M`, EPSG:4326, CC BY 4.0).

Polohu 3 nemocnic, u kterých ji NRPZS nemá, doplňujeme podle jejich adresy v **RÚIAN** ([ČÚZK](https://nahlizenidokn.cuzk.gov.cz/StahniAdresniMistaRUIAN.aspx), CC BY 4.0, čteno 2. 1. 2027). Weby pracovišť zařazených po ruční kontrole jsou v `src/clinics-reviewed.ts`.

Názvy surových vstupních sloupců citované v dokumentaci a kódu (`rok`, `diagnoza`, `zdg`, `uhrada_ZP`, `MJD`, `UHR1`, `OBAL` apod.) přebírá repozitář doslovně (verbatim) ze zdrojových souborů ÚZIS ČR, ČSÚ, VZP ČR a SÚKL; na anglické standardizované názvy sloupců (`year`, `icd10`, `reimbursement_czk`, `pack_size` aj.) se převádějí až ve zpracovaných tabulkách (`data/processed/`).

### B) Další významné české zdroje (mimo aktuální zpracování)

| Zdroj                                                      | Správce                                                         | Stav dostupnosti                                                                                                                             | Proč není přímo ve zpracování                                                                                                                                                                                                                                                               |
| ---------------------------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Registr dětského diabetu ČENDA** (`detskydiabetes.cz`)   | Česká pediatrická společnost / FN Motol a spolupracující centra | Klinický registr >90 % českých dětí s T1D (HbA1c, TIR, DKA); publikován v recenzovaných článcích a výročních zprávách, ne jako otevřené CSV. | Není veřejně distribuován jako surová strojově čitelná sada; slouží jako klinická reference v `GAPS.md`.                                                                                                                                                                                    |
| **Otevřená data SÚKL (`opendata.sukl.gov.cz`)**            | Státní ústav pro kontrolu léčiv                                 | Hlášené výpadky dodávek léků a ceny/úhrady.                                                                                                  | Denní sledování hlášených výpadků SÚKL běží živě na [sjednickou.cz/dodavky](https://sjednickou.cz/dodavky); v `t1d-cz-data` (Issue #10) zůstává integrace archivní časové řady a detekce tichých výpadků pro inzuliny a glukagon; číselník DLP a výdej eRecept se už zpracovávají (část A). |
| **ÚZIS NRHZS `NR-04-86`** (`datanzis.uzis.gov.cz`)         | ÚZIS ČR                                                         | Veřejné CSV (1,92 GB v `.gz`, >10 GB rozbaleně): výkony dle IČZ okresu a diagnózy.                                                           | Záměrně nahrazeno šetrnou sadou `NR-04-46` (18 MB `.gz`) pro dojíždění za CGM a pumpami (#180); dojíždění do nemocnice s hlavní diagnózou `E10` popisuje `NR-04-38`.                                                                                                                        |
| **Koordinační středisko transplantací (`kst.cz`)**         | Koordinační středisko transplantací (KST)                       | Roční PDF přehledy a čekací listiny pro orgánové transplantace slinivky břišní / SPK v IKEM (2006–2026).                                     | Publikováno jen jako PDF souhrny mimo CSV registry ÚZIS; slouží jako kontext k výkonu `13025` (ostrůvky) v `GAPS.md`.                                                                                                                                                                       |
| **ČSSZ (`data.cssz.cz`, invalidita a DPN)**                | Česká správa sociálního zabezpečení                             | Otevřené CSV invalidity (top 5 diagnóz v kraji a věku), ostatní sady jen na úrovni celé kapitoly `E00–E90`.                                  | Ořez na top 5 vyřazuje `E10` po roce 2016 (artefakt žebříčku); viz `GAPS.md` a podnět v Issue #6.                                                                                                                                                                                           |
| **ÚZIS `NR-12-16`, `NR-04-90`, `NR-02-PKZ`, `NR-32-PRAC`** | ÚZIS ČR                                                         | Rodičky (`bool` diabetes bez oddělení T1D/GDM), lázně (římská skupina `XXIV` společně s obezitou), kapacity/PN zatím bez CSV.                | Neumožňují spolehlivě vyčlenit T1D nebo dosud nemají publikovaná data; metodické limity jsou zdokumentovány v `GAPS.md`.                                                                                                                                                                    |

### C) Ručně ověřovaný přehled fondů prevence

Co platí 7 pojišťoven lidem s diabetem z fondu prevence, je v [`data/prevention-funds/2026.json`](./data/prevention-funds/2026.json) (revize 2027 v Issue #8). Jde o podmínky pro rok 2026. Podmínky pro rok 2027 si ověřte přímo u své pojišťovny. Pojišťovny tyto příspěvky zveřejňují jen jako webové stránky, proto je přehled psaný ručně a ověřený ke dni v poli `verified_at`.

- **Měsíční kontrola:** `pnpm verify:sources` znovu čte každou stránku, ze které přehled cituje (`legal-and-facts.json`). Když ze stránky zmizí částka nebo rok, kontrola selže a přehled je potřeba projít.
- **Lednová revize:** pojišťovny mění nabídku k 1. lednu. Postup je v [`data/README.md`](./data/README.md).
- **Rozpočet:** příspěvek je dobrovolný a pojišťovna ho platí, dokud má ve fondu na daný rok peníze. Platí vždy stránka pojišťovny.

## 3. Zásady šetrného stahování

Automatizované stahování je navrženo tak, aby nezatěžovalo servery ÚZIS, MZČR, ČSÚ, SÚKL ani VZP:

- **Lehká `HEAD` kontrola před stažením (`pnpm probe:sources`):** plánovaný běh nejprve ověří jen HTTP hlavičky (`ETag`, `Last-Modified`, `Content-Length`) a číslo verze katalogu VZP (~10 KB přenosu); plné stažení a přepočet se spustí jen při reálné změně zdroje a jednou měsíčně jako pojistka.

1. **Pevný HTTPS allowlist:** `datanzis.uzis.gov.cz`, `data.mzcr.cz`, `data.csu.gov.cz`, `www.vzp.cz`, `media.vzpstatic.cz`, `opendata.sukl.gov.cz`.
2. **Nulové zbytečné stahování (`immutable` + `TTL` + čtvrtletní pojistka SÚKL):** uzavřené roční archivy minulých let s pevným `SHA-256` po lokálním ověření nevysílají žádný síťový požadavek; živé sady používají `If-None-Match` / `If-Modified-Since` (`304 Not Modified`) a v GitHub Actions jsou uložené v mezipaměti (`actions/cache`). U ročních souborů eReceptu SÚKL starších než aktuální a předchozí rok (`2018–2024`) denní `HEAD` kontrola sleduje hlavičky každý den, ale plánovaná měsíční pojistka (`FETCH_FORCE=monthly`) je nuceně přetahuje jen jednou za čtvrtletí (leden, duben, červenec, říjen; `pnpm ops:cz --full` stahuje vše).
3. **Doménová fronta, prodleva a limit opakování:** samostatné úřední domény (ÚZIS, ČSÚ, VZP, SÚKL) běží paralelně v oddělených frontách (`src/host-queue.ts`), zatímco v rámci jedné domény zůstávají požadavky striktně sekvenční s minimálně 1,5s prodlevou. Opakování řeší `RetryAgent` z knihovny undici: nejvýš 6 dalších pokusů s rostoucím odstupem od 2 s, respektování `Retry-After` u `429` a `5xx`, a přerušené stahování navazuje od posledního přijatého bajtu (`Range` s kontrolou `ETag`).
4. **Dohledatelnost (`provenance.json`):** každý publikovaný výstup odkazuje na finální URL, datum poslední změny a plný SHA-256 otisk staženého souboru.

## 4. Co se stane, když zdroj změní data

ÚZIS od 11. 12. 2026 odpovídá jen v české síti, proto se práce dělí. GitHub každých 6 hodin (0:17, 6:17, 12:17 a 18:17 UTC) zkontroluje ČSÚ, VZP a SÚKL. ÚZIS kontroluje `pnpm ops:cz` na počítači v Česku, stejný běh přepočítá všechny tabulky a otevře pull request. Změna, která na něj čeká déle než 7 dní, otevře issue. První běh `pnpm ops:cz` v měsíci navíc stáhne živé zdroje znovu (`FETCH_FORCE=monthly`) a vše se přepočítá, i když kontrola žádnou změnu nehlásí. Uzavřené roční soubory eReceptu SÚKL starší než aktuální a předchozí rok se touto pojistkou přetahují jen čtvrtletně (leden, duben, červenec, říjen), zatímco jakákoli změna hlaviček v běžné kontrole je stáhne okamžitě. To zachytí opravu souboru, u které zdroj nezmění hlavičky ani velikost, bez zbytečného opakovaného stahování stovek MB každý měsíc. Uzavřené archivy s pevným otiskem SHA-256 se znovu nestahují.

| Co se u zdroje stalo                                                                                                    | Reakce                                                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Nový obsah souboru, nový měsíc nebo rok v živé sadě                                                                     | `pnpm ops:cz` stáhne jen změněný zdroj, přepočítá vše a otevře se pull request se seznamem změněných zdrojů a tabulek                        |
| Tabulka ztratí řádky nebo první či poslední rok, texty mají starý rok                                                   | Pull request zůstane jako koncept (draft) s oddílem „Před sloučením zkontrolovat“                                                            |
| Přejmenovaný sloupec, nový kód, chybějící rok, rok, který navazující tabulka ještě nemá, rozbitý soubor                 | Kontroly zastaví sestavení a otevře se issue, které jmenuje krok, jenž selhal                                                                |
| Nový soubor ve složce ÚZIS (třeba archiv dalšího roku)                                                                  | Issue „Kontrola zdrojů našla nové soubory…“; soubor buď přidat do `sources.json`, nebo s důvodem do `.github/archive-watch.json` (`notUsed`) |
| Uzavřený roční archiv má u zdroje jiný obsah                                                                            | Stejné issue; schválení = nový otisk `sha256` v `sources.json`, další běh archiv stáhne znovu                                                |
| V lednu chybí závěrečný číselník VZP za minulý rok                                                                      | Stejné issue s návodem přidat zdroj `vzp-pzt-RRRR`                                                                                           |
| Zdroj je nedostupný nebo se přesunul                                                                                    | Stejné issue; když zdroj znovu odpovídá a nic jiného nezbývá, issue se samo zavře                                                            |
| Zákon nebo citovaná stránka má nové znění                                                                               | Týdenní kontrola v pondělí (`verify-sources.yml`) otevře issue „[verify]: …“                                                                 |
| Obnova selže nebo nestihne časový limit                                                                                 | Issue „[refresh]: …“ jmenuje krok i hlášenou změnu; stažené soubory zůstanou v cache a issue se zavře, až obnova znovu projde                |
| Nová data čekají na obnovu déle než 7 dní, protože jiný zdroj neodpovídá                                                | Issue o kontrole zdrojů dostane oddíl „Nová data čekají déle než 7 dní“ s datem souboru u zdroje a v datech (`src/refresh-lag.ts`)           |
| Plánované kontroly přestanou běžet (GitHub je vypne nebo vynechá), nebo měsíční plná obnova do 4. dne v měsíci neprojde | Denní hlídání (`watchdog.yml`) otevře issue „[watchdog]: …“ a zavře ho, až kontroly i plná obnova zase běží                                  |

Kód nemá v sobě napevno žádný rok: nové roky, měsíce a soubory se poznají samy. Počty řádků jednotlivých registrů v README a na webu dopočítává `pnpm sync:docs`; nový registr v takovém textu je potřeba přidat do `REGISTER_ROW_COUNTERS` v `src/inventory-sync.ts` (test na to upozorní).

## 5. Kdy zdroje obvykle vycházejí

Zjištěno 10. 12. 2026 z hlaviček `Last-Modified` a výpisů složek, nic se nestahovalo. Časy jsou v UTC. Kde je jen jedno nebo dvě pozorování, je to odhad, ne pravidlo.

| Zdroj                                | Obvykle vychází                                                         | Pozorováno                                                                     |
| ------------------------------------ | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `uzis-nr-01-06`                      | 1. den v měsíci v 6:06, i o víkendu                                     | každý měsíc od února 2026; dříve 6:46 až 10:28, dvakrát o 1 až 2 dny později   |
| `vzp-pzt-poukaz`                     | 27. až 31. den nebo 1. až 2. den měsíce, mezi 9:00 a 12:30              | 2022 až 2026; 1 až 3 opravy ročně uprostřed měsíce; čísla verzí občas přeskočí |
| `sukl-erecept-vydej`                 | kolem 9. dne v měsíci večer (17:56, 18:32)                              | odhad ze 2 pozorování; staré roky SÚKL 25. 8. 2026 přepsal všechny najednou    |
| `sukl-dlp`                           | 25. až 27. den v měsíci odpoledne, každý měsíc pod novou adresou        | 2026; v červnu a červenci navíc opravy; za prosinec 2025 soubor nenalezen      |
| `uzis-nr-04-82`, `-68`, `-80`, `-77` | nepravidelně: konec ledna až začátek února, červenec, říjen až listopad | data končí asi 4 měsíce před vydáním; jarní vydání nenalezeno                  |
| `uzis-nr-18-01`                      | červenec                                                                | 9. 7. 2026, data za předchozí rok                                              |
| nemocniční a výkonové sady `NR-04-*` | listopad                                                                | 4. až 18. 11. 2026; archivy 2010 až 2019 přepsané 11. 8. 2026                  |
| `uzis-nr-05-01`                      | podle loňska konec října                                                | poslední soubor 31. 10. 2025, do 10. 12. 2026 nový nevyšel                     |
| `csu-oby02d`, `csu-oby04bcr`         | podzim, v 6:01 pražského času                                           | odhad z 1 pozorování: 16. 9. a 27. 10. 2026                                    |
| `csu-oby04pric05`                    | podzim, v 6:02 pražského času                                           | odhad z 1 pozorování: 9. 10. 2026                                              |

Kontrola každých 6 hodin tomu u ČSÚ, VZP a SÚKL stačí. Nový soubor ÚZIS zachytí až další běh `pnpm ops:cz` v Česku. Hustší kontroly by u měsíčních a ročních dat nic nezměnily.

U čtyř měsíčních zdrojů (první čtyři řádky tabulky) denní kontrola hlídá i opak: když nový soubor nevyjde do 35 dní u `uzis-nr-01-06` nebo do 40 dní u ostatních, otevře úkol. Když zdroj zrovna neodpovídá, lhůta se počítá od posledního staženého souboru, takže výpadek zdroje alarm neschová. Lhůty jsou v `src/source-overdue.ts`.
