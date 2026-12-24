Creative Commons Uveďte původ 4.0 Mezinárodní (CC BY 4.0)

Autorská dokumentace, vygenerované přehledy (`reports/*`), vizualizace (`visualizations/*`),
schémata a přidané klasifikace či odvozené výpočty ve zpracovaných souborech (`data/*`) v tomto
repozitáři jsou šířeny pod licencí CC BY 4.0:
https://creativecommons.org/licenses/by/4.0/deed.cs
(plné právní znění: https://creativecommons.org/licenses/by/4.0/legalcode.cs)

Samotné primární statistické údaje ÚZIS ČR a ČSÚ publikované v režimu volného přístupu a úřední úhradové
údaje ze zákonného Seznamu ZP (SÚKL) / katalogu VZP ČR zůstávají nechráněnými veřejnými fakty dle
zák. č. 121/2000 Sb. (§ 2 odst. 6, § 3 písm. a), § 94) a nevztahují se na ně žádná dodatečná
autorskoprávní omezení (v DCAT-AP-CZ jsou označeny `není-autorskoprávně-chráněnou-databází`).

Zdrojový kód zpracování (`src/`, `scripts/`, `tests/`, `examples/`) a kód webového prohlížeče (`docs/`)
podléhají licenci MIT (viz `LICENSE`).

Při převzetí nebo citování dat prosím uveďte zpracování i primární zdroje:

1. Zpracování: Sebastian Hozák, „t1d-cz-data: Otevřená data o diabetu 1. typu v ČR“
   (https://github.com/SheVyY/t1d-cz-data).
2. Primární veřejné zdroje:
   - ÚZIS ČR (otevřená data, volný přístup dle § 3a odst. 5 a § 4b zák. č. 106/1999 Sb.,
     https://data.gov.cz/podmínky-užití/volný-přístup/):
     Národní registr hrazených zdravotních služeb (NRHZS NR-04-82, NR-04-80, NR-04-79, NR-04-78,
     NR-04-77, NR-04-68, NR-04-46, NR-04-38, NR-04-28; autorské kolektivy v NKOD: Vysoudil M. a kol., Kyseľová A. a kol.)
     a Národní registr
     poskytovatelů zdravotních služeb (NRPZS NR-01-06; Zelinková H. a kol.)
     (https://datanzis.uzis.gov.cz/).
   - ÚZIS ČR (NDR NR-18-01, v NKOD a na NZIP licencováno CC BY 4.0,
     https://creativecommons.org/licenses/by/4.0/):
     Benešová K., Jarkovský J., Klika P., Šanca O., Klimeš D., Mužík J., Komenda M., Dušek L.,
     „Epidemiologie diabetes mellitus“, ÚZIS ČR / NZIP, ISSN 2695-0340
     (https://www.nzip.cz/data/1768-diabetes-mellitus-epidemiologie-otevrena-data).
     Provedené úpravy: vymezení čistě inzulinových kohort (A10A bez A10B a A10AE5*),
     agregace podle let, krajů, 77 okresů, věku a pohlaví, výpočet 95% Wilsonových intervalů
     spolehlivosti a statistická ochrana malých buněk (< 5).
   - ÚZIS ČR (NRHOSP NR-05-01, na NZIP licencováno CC BY 4.0, https://creativecommons.org/licenses/by/4.0/):
     Davidová H. a kol., „Hospitalizační případy v ČR v dlouhodobé časové řadě od roku 1994“,
     ÚZIS ČR / NZIP, ISSN 2695-0340
     (https://www.nzip.cz/data/2521-hospitalizacni-pripady-dlouhodoba-casova-rada-otevrena-data).
     Provedené úpravy: filtrování hlavní diagnózy zdg = E10 (a všech 7 diabetických kategorií
     E10–E14, O24, P70 v kombinované tabulce t1d-diabetes-types-overview spojené s NR-04-77),
     agregace podle let, věku a krajů a statistická ochrana malých buněk (< 5).
   - ÚZIS ČR (NRHZS NR-04-40, v NKOD a na NZIP licencováno CC BY 4.0,
     https://creativecommons.org/licenses/by/4.0/):
     Kyseľová A., Menšíková K., Jarkovský J., Klika P., Šanca O., Benešová K., Klimeš D.,
     Mužík J., Komenda M., Dušek L., „Hrazené zdravotní služby: Hospitalizační případy akutní
     péče pro čtyřznakové diagnózy“, ÚZIS ČR / NZIP, ISSN 2695-0340
     (https://www.nzip.cz/data/1952-hospitalizacni-pripady-akutni-pece-ctyrznakove-diagnozy-otevrena-data).
     Provedené úpravy: filtrování hlavní 4znakové diagnózy E10.0–E10.9, agregace podle let,
     4 věkových pásem, pohlaví a operací a statistická ochrana malých buněk (< 5).
   - ÚZIS ČR (NRIP NR-23-01 a NRHZS NR-04-09, na NZIP licencováno CC BY 4.0,
     https://creativecommons.org/licenses/by/4.0/):
     Kyseľová A., Opatřilová K., Jarkovský J., Klika P., Šanca O., Benešová K., Klimeš D.,
     Mužík J., Komenda M., Dušek L.,
     „Hospitalizační případy akutní a intenzivní péče v ČR a jejich charakteristiky – vývoj v čase“
     (NR-23-01, https://www.nzip.cz/data/2225-hospitalizacni-pripady-akutni-intezivni-pece-otevrena-data)
     a „Charakteristika hospitalizačních případů akutní lůžkové péče dle typu zařízení“
     (NR-04-09, https://www.nzip.cz/data/1752-hospitalizacni-pripady-akutni-pece-typ-zz-otevrena-data),
     ÚZIS ČR / NZIP, ISSN 2695-0340.
     Provedené úpravy: filtrování hlavní diagnózy zdg = E10, agregace podle let, 4 věkových pásem
     a typu zařízení (fakultní nemocnice zvlášť, ostatní typy dohromady), výpočet průměrné délky
     pobytu a statistická ochrana malých buněk (< 5) u případů i ošetřovacích dnů.
   - ÚZIS ČR (NRHZS NR-04-30, na NZIP licencováno CC BY 4.0,
     https://creativecommons.org/licenses/by/4.0/):
     Vysoudil M., Jarkovský J., Klika P., Klimeš D., Mužík J., Komenda M., Dušek L.,
     „Zdravotnické prostředky – kód, měsíc, pojišťovna“, ÚZIS ČR / NZIP, ISSN 2695-0340
     (https://www.nzip.cz/data/2216-zdravotnicke-prostredky-kod-mesic-pojistovna-otevrena-data).
     Provedené úpravy: filtrování skupiny typ = 05 (bez neinzulinových infuzních pump a nulových
     signálních kódů), historická klasifikace kódů dle VZP PZT 2021–2026 a roční agregace
     balení a korunových úhrad (uhrada_ZP) napříč všemi 7 zdravotními pojišťovnami.
   - Všeobecná zdravotní pojišťovna ČR (VZP ČR): Úhradový katalog zdravotnických prostředků na poukaz,
     skupina 05 (vychází ze zákonného Seznamu ZP SÚKL dle § 39t odst. 1 zák. č. 48/1997 Sb. a ze zák.
     č. 288/2025 Sb., https://www.vzp.cz/poskytovatele/ciselniky/zdravotnicke-prostredky; licence
     CC BY 4.0 se vztahuje výhradně na přidanou klasifikaci, odvozené výpočty a dokumentaci).
   - Český statistický úřad (ČSÚ): DataStat OBY02D, střední stav obyvatel podle pohlaví a pětiletých
     věkových skupin (volný přístup, https://data.csu.gov.cz/opendata/sady/OBY02D/distribuce/csv).
     Provedené úpravy: jmenovatele pro míry na 100 000 obyvatel a věková standardizace podle
     European Standard Population 2013.
   - Český statistický úřad (ČSÚ): DataStat OBY04BCR, úmrtnostní tabulky za ČR podle věku a pohlaví
     (volný přístup, https://data.csu.gov.cz/opendata/sady/OBY04BCR/distribuce/csv). Provedené
     úpravy: očekávaná úmrtí z pravděpodobností úmrtí qx pro výpočet SMR, věk 85+ vážen populací Px.
   - Český statistický úřad (ČSÚ): DataStat OBY04PRIC05, zemřelí na nemoci endokrinní, výživy a přeměny
     látek podle pohlaví, věku a krajů (volný přístup,
     https://data.csu.gov.cz/opendata/sady/OBY04PRIC05/distribuce/csv). Provedené úpravy: výběr
     prvotních příčin E10 a E11–E14 za celou ČR, součty za pětiletá období a tři věková pásma.
   - Zdroj: Státní ústav pro kontrolu léčiv (SÚKL), otevřená data eRecept (výdej léčivých přípravků
     podle okresů) a Databáze léčivých přípravků (DLP), https://opendata.sukl.gov.cz/katalog-otevrenych-dat,
     podmínky užití: https://opendata.sukl.gov.cz/podminky-uziti-otevrenych-dat (uvést SÚKL jako zdroj,
     nezměnit význam dat). Provedené úpravy: výběr ATC skupin A10A (inzulin) a H04AA (glukagon) podle
     DLP, součty vydaných balení po krajích a měsících či letech a skrytí součtů 1 až 4 balení.
     SÚKL tento projekt nepodporuje ani neschvaluje.

Publikované výstupy neobsahují přímé osobní údaje pacientů.
