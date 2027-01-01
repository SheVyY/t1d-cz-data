# Pro novináře: jak číst data o diabetu 1. typu v Česku

Stručný tahák na jednu obrazovku pro články, infografiky a rozhlasové či televizní reportáže nad daty [`t1d-cz-data`](../README.md).

## Šest chyb, kterým se vyhnout

1. **Nesčítejte unikátní pacienty přes řádky, kódy ani měsíce.** Jeden člověk během roku vystřídá senzor, kombinuje více inzulinů nebo navštíví více odborností. Součty napříč řádky v tabulkách pomůcek, inzulinů, výkonů a odborností (`t1d-patients-by-specialty`) nadhodnocují počet lidí; v tabulkách preskripce (`NR-04-68`) jsou měrkou **osoboměsíce**, ne počty osob. Sčítat lze korunové úhrady v `t1d-devices-by-insurer` a `t1d-insulins-by-insurer` (inzuliny pro všechny typy diabetu, ne jen pro 1. typ).
2. **Neberte kód `E10` (`50 666`) jako přesný počet lidí s cukrovkou 1. typu.** V českých administrativních datech má podle souhrnu `OIS-14-41` zveřejněného ÚZIS (`NZIP 2902`) **53,7 %** pacientů s `E10` u diabetologů vykázanou i diagnózu `E11`. Nejlépe podložený odhad pro celé Česko je kolem **35 tisíc lidí** (přísná kohorta NDR `t1d-ndr-strict-insulin-only` bez jiných antidiabetik od roku 2010: `34 294`, T1D Index `34 000`, čisté `E10` u diabetologů `38 612`; orientační pásmo zhruba 32 až 42 tisíc pokrývá citované odhady s rezervou pro dospělé mimo přísnou definici, nejde o statistický interval). Pro děti `0–19` let používejte čistě inzulinovou kohortu NDR (`youth_0_19_insulin_only`, v roce 2025 `5 193`, přísná kohorta `5 100`) a nikdy ji nepřičítejte k celostátnímu číslu (viz [`METHODOLOGY.md`](../METHODOLOGY.md)).
3. **Nečtěte „první záznam v registru“ jako den diagnózy.** Tabulky záchytu (`t1d-ndr-onset-adoption`, `t1d-ndr-onset-by-age`) měří první rok, kdy se pacient objeví v registru NDR po vstupním filtračním období (3 roky u dětí `0–19` let, 5 let u všech věků). Rok 2022 zahrnuje i nově registrované příchozí, registr ale neuvádí jejich podíl.
4. **Neřaďte malé okresy a kraje do žebříčků.** U malých okresů (`n < 30`) jsou 95% intervaly spolehlivosti u pump široké až ±21 procentních bodů (medián přes okresy ±12 p. b.; intervaly jsou přímo v `t1d-ndr-by-district`). Vždy uvádějte nejistotu a neoznačujte kraje za „nejlepší“ nebo „nejhorší“.
5. **Nečtěte rok 2020 jako klinický pokles.** Pokles hospitalizací a výkonů v roce 2020 souvisí s pandemií a změnami vykazování, u let 2019–2020 se zároveň výrazně rozšířila úhrada senzorů.
6. **Nepište „98,6 % dětí má senzor“ bez dovětku.** Správně: z 5 193 mladých do 19 let léčených jen inzulinem mělo v roce 2025 aspoň jeden hrazený senzor 98,6 %. Data neukazují HbA1c, čas v cílovém rozmezí, každodenní nošení ani senzory koupené za vlastní. Co který graf neukazuje, je napsané přímo v jeho obrázku; při převzetí tu větu prosím nechte.

## Kde vzít čerstvá čísla a citaci

- **Aktuální přehled bez programování:** [`reports/cz-t1d-overview.md`](../reports/cz-t1d-overview.md), Excel [`data/excel/t1d-cz-prehled.xlsx`](https://raw.githubusercontent.com/SheVyY/t1d-cz-data/main/data/excel/t1d-cz-prehled.xlsx) a hotové grafy ve [`visualizations/svg/`](../visualizations/svg/).
- **Dotazy přes AI asistenta:** [postup připojení](https://data.sjednickou.cz/docs/mcp.html) a strojový přehled [`docs/llms.txt`](./llms.txt) s metodickými pravidly. Asistent se může splést, proto každé číslo před vydáním ověřte v citovaném zdroji.
- **Veřejná data a datum poslední aktualizace:** přesné datum změny každého primárního zdroje ÚZIS ČR, ČSÚ, VZP ČR a SÚKL je v [`data/processed/provenance.json`](../data/processed/provenance.json).
- **Krátká citace pod graf nebo do textu (CC BY 4.0):**
  `Zdroj: ÚZIS ČR / ČSÚ / VZP ČR / SÚKL, zpracování t1d-cz-data (data.sjednickou.cz), CC BY 4.0. Registry vidí jen péči hrazenou pojišťovnou, ne výsledky léčby.`
- **Plná citace:** [`CITATION.cff`](../CITATION.cff).
- **Konzultace a upřesnění dat:** přes [GitHub Issues](https://github.com/SheVyY/t1d-cz-data/issues) nebo e-mailem na `data@sjednickou.cz` (k hodnocení léčby vždy oslovte dětského či dospělého diabetologa, např. ČDS ČLS JEP nebo síť ČENDA).
