// Dataset schemas: NDR adjunct therapy, device persistence, mortality SMR and the strict insulin-only cohort.
// Part of DATASET_SCHEMAS in schemas.ts; file order there is the published table order.
import type { DatasetSpec } from "./schema-types.ts";

export const NDR_THERAPY_SCHEMAS: readonly DatasetSpec[] = [
  {
    name: "t1d-ndr-adjunct-therapy",
    excelSheetName: "1.17 Přídatná léčba",
    titleCs:
      "ÚZIS NDR NR-18-01: Přídatná neinzulinová léčba (metformin, SGLT2i, GLP-1 RA) u původně čistě inzulinových pacientů (2015–2025)",
    titleEn:
      "UZIS NDR NR-18-01: Add-on Non-Insulin Therapy (Metformin, SGLT2i, GLP-1 RA) Among Initially Insulin-Only Patients (2015–2025)",
    descriptionCs:
      "Longitudinální roční přehled pacientů aktivně léčených inzulinem v letech 2015–2025, kteří do registru vstoupili čistě na inzulinu (inzulin do 1 roku od prvního záznamu a bez neinzulinových antidiabetik v roce zahájení inzulinu ani dříve), a v daném roce k inzulinu užívají přídatné neinzulinové antidiabetikum: metformin, SGLT2i, GLP-1 RA nebo jiná A10B podle věkového pásma (all, 0-19, 20-39, 40-59, 60+).",
    descriptionEn:
      "Annual share of insulin-treated NDR patients who entered on insulin monotherapy and receive add-on non-insulin antidiabetics (metformin, SGLT2 inhibitors, GLP-1 RA or dual GIP/GLP-1 agonists, or other A10B classes) by age band from UZIS CR NR-18-01 (2015 to 2025). Drug classes can overlap; the cleanest type 1 diabetes signal is in ages 0 to 19 and 20 to 39 while older bands include insulin-initiated type 2 diabetes; protected under < 5 SDC.",
    methodologyNoteCs:
      "Výchozí kohorta (baseline_insulin_only_patients) v roce Y zahrnuje pacienty v NR-18-01 na inzulinu v roce Y, kteří zahájili léčbu čistě inzulinem do 1 roku od prvního záznamu v registru bez předchozí či souběžné neinzulinové léčby v roce zahájení. Klasifikace přídatných lékových tříd zahrnuje i starší kódy WHO ATC před rokem 2017 (SGLT2i: A10BK* a A10BX09/11/12; GLP-1 RA: A10BJ*, fixní kombinace A10AE5*, A10BX04/07/10 a duální GIP/GLP-1 A10BX16; metformin: A10BA* a metforminové fixní kombinace A10BD* včetně A10BD15/16/20/23 počítaných do metforminu i SGLT2i). Třídy se mohou překrývat (pacient může mít současně metformin i SGLT2i), takže jejich součet může převýšit with_any_adjunct. KLÍČOVÉ OMEZENÍ: registr nerozlišuje T1D a T2D; ve věkových pásmech 40–59 a 60+ zahrnuje kohorta i pacienty s T2D zahájeným inzulinem (nejčistší signál přídatné léčby u T1D je v pásmech 0–19 a 20–39 let). OCHRANA SOUKROMÍ (< 5 SDC): skrývá buňky 1–4, rozdíly 1–4 a provádí doplňkovou sekundární ochranu přes věková pásma proti součtu all.",
    sourceIds: ["uzis-nr-18-01"],
    primaryKey: ["year", "age_band"],
    fields: [
      {
        name: "year",
        type: "integer",
        unit: "calendar_year",
        descriptionCs: "Kalendářní rok sledování (2015–2025)",
      },
      {
        name: "age_band",
        type: "string",
        descriptionCs:
          "Věkové pásmo pacienta v daném roce k 31. 12. (all, 0-19, 20-39, 40-59, 60+)",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs: "Příznak ochrany malých buněk (< 5 SDC: none, partial, primary, secondary)",
      },
      {
        name: "baseline_insulin_only_patients",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Unikátní pacienti na inzulinu v roce Y, kteří v NDR začali čistě na inzulinu bez předchozích neinzulinových antidiabetik",
      },
      {
        name: "with_any_adjunct",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Počet pacientů z výchozí kohorty s alespoň jedním přídatným neinzulinovým antidiabetikem (A10B* nebo A10AE5*) v roce Y",
      },
      {
        name: "with_metformin",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Pacienti s přídatným metforminem (A10BA* nebo metforminová fixní kombinace A10BD*)",
      },
      {
        name: "with_sglt2",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Pacienti s přídatným inhibitorem SGLT2 (A10BK*, A10BD15/16/20/23 nebo kódy před rokem 2017 A10BX09/11/12)",
      },
      {
        name: "with_glp1",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Pacienti s přídatným GLP-1 RA či duálním GIP/GLP-1 (A10BJ*, A10AE5*, kódy před rokem 2017 A10BX04/07/10, A10BX16)",
      },
      {
        name: "with_other_non_insulin",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Pacienti s jiným neinzulinovým antidiabetikem (např. sulfonylurea A10BB*, DPP-4i A10BH*, pioglitazon A10BG*)",
      },
      {
        name: "pct_any_adjunct",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Podíl výchozí kohorty s jakoukoli přídatnou neinzulinovou léčbou (%)",
      },
      {
        name: "pct_metformin",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Podíl výchozí kohorty s přídatným metforminem (%)",
      },
      {
        name: "pct_sglt2",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Podíl výchozí kohorty s přídatným inhibitorem SGLT2 (%)",
      },
      {
        name: "pct_glp1",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Podíl výchozí kohorty s přídatným GLP-1 RA / GIP-GLP-1 (%)",
      },
    ],
  },
  {
    name: "t1d-ndr-mortality-smr",
    excelSheetName: "1.18 Nadúmrtnost SMR",
    titleCs:
      "ÚZIS NDR + ČSÚ OBY04BCR: Poměr úmrtnosti (SMR) standardizovaný podle věku a pohlaví u přísné kohorty jen na inzulinu (2015–2025)",
    titleEn:
      "UZIS NDR + CZSO OBY04BCR: Age- & Sex-Standardized Mortality Ratio (SMR) of the Strict Insulin-Only Cohort (2015–2025)",
    descriptionCs:
      "Roční celková úmrtnost přísné kohorty jen na inzulinu v NR-18-01 (bez neinzulinových antidiabetik od roku 2010, start inzulinu do 1 roku, prior_history_years >= 5) porovnaná s očekávanými úmrtími podle oficiálních úmrtnostních tabulek ČSÚ OBY04BCR (roční pravděpodobnost úmrtí qx pro jednoleté věky 0–84 let a Px-vážený průměr 85+ podle pohlaví) jako poměr SMR = O/E s 95% Byarovými Poissonovými CI pro pásma all, 0-39, 40-59 a 60+ a pohlaví.",
    descriptionEn:
      "Annual all-cause mortality of the strict insulin-only NDR cohort compared against expected deaths from official CZSO OBY04BCR Czech life tables (indirect age- and sex-standardized mortality ratio SMR = O/E with 95% Byar Poisson CIs across all, 0-39, 40-59, and 60+ by sex, 2015 to 2025). Subject to two opposing biases (NR-18-01 death-year under-capture vs. immortal-time exclusion of later non-insulin users), so do not read years as a direct trend; protected under < 5 SDC.",
    methodologyNoteCs:
      "Nepřímá standardizace (SMR = observed_deaths / expected_deaths): pro každou osobu v přísné kohortě jen na inzulinu (se známým jednoletým věkem či 85+ a pohlavím 1/2) se přičítá roční pravděpodobnost úmrtí qx (IndicatorType 5500UT) z úmrtnostních tabulek ČSÚ OBY04BCR pro týž rok, věk a pohlaví (u 85+ váženo populací Px 9379UT). DVĚ ZKRESLENÍ OPAČNÝM SMĚREM: observed_deaths vychází z příznaku rok_umrti === rok v NR-18-01, který zachycuje jen zemřelé se záznamem v registru v samotném roce úmrtí (o 4,3–7,0 % méně než celková úmrtnost NR-18-02), což SMR snižuje. Přísná kohorta se ale vymezuje za celé období 2010–2025: kdo zemřel, už nemůže být později vyřazen kvůli neinzulinovému antidiabetiku, kdežto přeživší ano, což SMR zvyšuje, nejvíc v prvních letech. Roky proto nesrovnávejte jako trend. Na rozdíl od prvotní příčiny smrti E10 (NR-06-34) jde o celkovou úmrtnost ze všech příčin (vč. kardiovaskulárních). Ve věku 60+ kohorta obsahuje i starší pacienty s inzulinovaným T2D (čistší odhad T1D poskytuje pásmo 0–39 a 40–59 let). OCHRANA SOUKROMÍ (< 5 SDC): skrývá buňky 1–4 u observed_deaths i patients, rozdíly 1–4, obě pohlaví společně i sekundární věkové pásmo proti součtu all.",
    sourceIds: ["uzis-nr-18-01", "csu-oby04bcr"],
    primaryKey: ["year", "age_band", "sex"],
    fields: [
      {
        name: "year",
        type: "integer",
        unit: "calendar_year",
        descriptionCs: "Kalendářní rok sledování (2015–2025)",
      },
      {
        name: "age_band",
        type: "string",
        descriptionCs: "Věkové pásmo k 31. 12. (all, 0-39, 40-59, 60+)",
      },
      { name: "sex", type: "string", descriptionCs: "Pohlaví (all, male, female)" },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs: "Příznak ochrany malých buněk (< 5 SDC: none, partial, primary)",
      },
      {
        name: "prior_history_years",
        type: "integer",
        unit: "years",
        descriptionCs:
          "Počet předchozích let lékové historie v NR-18-01 před rokem Y (>= 5 od roku 2015)",
      },
      {
        name: "patients",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Počet osob v přísné kohortě jen na inzulinu se známým věkem a pohlavím spárovaným s ČSÚ OBY04BCR",
      },
      {
        name: "observed_deaths",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Pozorovaný počet úmrtí ze všech příčin v daném roce (rok_umrti === rok v NR-18-01; o 4,3–7,0 % méně než NR-18-02)",
      },
      {
        name: "expected_deaths",
        type: "number",
        nullable: true,
        unit: "expected_deaths",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Očekávaný počet úmrtí při úmrtnosti obecné populace ČR stejného věku, pohlaví a roku (součet qx z ČSÚ OBY04BCR)",
      },
      {
        name: "smr",
        type: "number",
        nullable: true,
        unit: "ratio",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Standardizovaný poměr úmrtnosti SMR = observed_deaths / expected_deaths (1,00 = úroveň obecné populace ČR)",
      },
      {
        name: "smr_ci_low",
        type: "number",
        nullable: true,
        unit: "ratio",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Dolní mez 95% Byarova Poissonova intervalu spolehlivosti pro SMR",
      },
      {
        name: "smr_ci_high",
        type: "number",
        nullable: true,
        unit: "ratio",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Horní mez 95% Byarova Poissonova intervalu spolehlivosti pro SMR",
      },
    ],
  },
  {
    name: "t1d-ndr-device-persistence",
    excelSheetName: "1.19 Roky bez úhrady",
    titleCs:
      "ÚZIS NDR NR-18-01: Lidé bez hrazené pumpy nebo senzoru 1 až 3 roky po první úhradě, podle věku a pohlaví (začátek 2013–2022)",
    titleEn:
      "UZIS NDR NR-18-01: People Without a Reimbursed Pump or Sensor 1 to 3 Years After the First One, by Age and Sex (Start 2013–2022)",
    descriptionCs:
      "Kolik lidí z přísné kohorty jen na inzulinu nemělo 1, 2 a 3 kalendářní roky po první hrazené inzulinové pumpě nebo senzoru (CGM či FGM) v daném roce vykázanou žádnou úhradu téhož zařízení. Členění podle věku v roce první úhrady (0–19, 20–39, 40+) a pohlaví, s 95% Wilsonovým intervalem.",
    descriptionEn:
      "Share of the strict insulin-only NDR cohort with no reimbursement of the same device 1, 2 and 3 calendar years after the first reimbursed insulin pump or glucose sensor (CGM or FGM), by age in the first year (0-19, 20-39, 40+) and sex, with 95% Wilson intervals. A year without reimbursement is a gap, not proof of stopping, because some people return; protected under < 5 SDC.",
    methodologyNoteCs:
      "Registr zná jen to, zda pojišťovna v kalendářním roce zařízení nebo příslušenství zaplatila. ROK BEZ ÚHRADY NENÍ DŮKAZ UKONČENÍ: část lidí má v dalším roce úhradu znovu, někdo si zařízení platí sám nebo používá zásoby. Důvod registr neuvádí. První úhrada je první rok s příznakem od roku 2010; u pump se proto počítá až začátek od roku 2013, u senzorů od roku 2019, protože dřív byly hrazené jen výjimečně. CGM a FGM se počítají jako jeden senzor, přechod mezi nimi není mezera. Do jmenovatele followed_patients patří jen lidé se známým věkem a pohlavím, v roce první úhrady jen na inzulinu, s celou historií podle přísné kohorty a se záznamem v registru ve všech třech následujících letech. Zemřelí a lidé, kteří z registru zmizeli, v tabulce nejsou, takže jmenovatel je pro všechny tři roky stejný. Období u pump nesrovnávejte jako důkaz účinku jedné příčiny: mezi nimi se změnila zařízení i podmínky úhrady. Ve věku 40+ kohorta zahrnuje i část lidí s diabetem 2. typu. OCHRANA SOUKROMÍ (< 5 SDC): skrývá počty 1–4 lidí bez zařízení i se zařízením a buňky, ze kterých by šly dopočítat.",
    sourceIds: ["uzis-nr-18-01"],
    primaryKey: ["device", "start_years", "years_since_start", "age_band", "sex"],
    fields: [
      {
        name: "device",
        type: "string",
        descriptionCs: "Zařízení (pump = inzulinová pumpa nebo sety, sensor = CGM nebo FGM)",
      },
      {
        name: "start_years",
        type: "string",
        descriptionCs: "Roky první úhrady zařízení (např. 2019-2022)",
      },
      {
        name: "years_since_start",
        type: "integer",
        unit: "years",
        descriptionCs: "Kolikátý kalendářní rok po roce první úhrady (1, 2 nebo 3)",
      },
      {
        name: "age_band",
        type: "string",
        descriptionCs: "Věkové pásmo v roce první úhrady, věk k 31. 12. (all, 0-19, 20-39, 40+)",
      },
      { name: "sex", type: "string", descriptionCs: "Pohlaví (all, male, female)" },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs: "Příznak ochrany malých buněk (< 5 SDC: none, partial)",
      },
      {
        name: "followed_patients",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Lidé s první úhradou v daných letech, kteří mají záznam v registru ve všech třech následujících letech",
      },
      {
        name: "without_device",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Z nich lidé bez úhrady téhož zařízení v daném roce",
      },
      {
        name: "pct_without_device",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Podíl lidí bez úhrady zařízení (%, jmenovatel followed_patients)",
      },
      {
        name: "pct_without_device_ci_low",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Dolní mez 95% Wilsonova intervalu podílu (%)",
      },
      {
        name: "pct_without_device_ci_high",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Horní mez 95% Wilsonova intervalu podílu (%)",
      },
    ],
  },
  {
    name: "t1d-ndr-strict-insulin-only",
    excelSheetName: "1.12 Přísná kohorta inzulin",
    titleCs:
      "ÚZIS NDR NR-18-01: Přísná kohorta jen na inzulinu podle věku a pohlaví (odhad diabetu 1. typu z historie léčby, 2010–2025)",
    titleEn:
      "UZIS NDR NR-18-01: Strict Insulin-Only Cohort by Age Band & Sex (Type 1 Diabetes Estimate from Therapy History, 2010–2025)",
    descriptionCs:
      "Počet osob v Národním diabetologickém registru, které mají v daném roce vykázaný jen inzulin (ATC A10A bez A10B a bez fixních kombinací A10AE5*), v žádném roce souboru nemají vykázané neinzulinové antidiabetikum a inzulin dostaly nejpozději rok po prvním záznamu. Členění na 4 věková pásma (0–19, 20–39, 40–59, 60+) a pohlaví, vždy se součtovým řádkem all. Pro srovnání obsahuje i širší kohortu jen na inzulinu (insulin_only_patients) a všechny osoby s diabetem v daném roce (all_dm_patients).",
    descriptionEn:
      "All-age strict therapy-history estimate of type 1 diabetes in Czechia from UZIS CR NR-18-01 (2010 to 2025) by age band and sex: patients on insulin monotherapy in year Y with zero non-insulin antidiabetics in any register year and insulin initiated within 1 year of first NDR record. Includes broader insulin_only_patients and all_dm_patients for comparison; early years near 2010 are inflated by shorter medication history (prior_history_years); protected under < 5 SDC.",
    methodologyNoteCs:
      "Registr nerozlišuje diabetes 1. a 2. typu, proto jde o odhad z historie léčby, ne o diagnózu. Podmínky pro rok Y: (1) v roce Y jen inzulin, tedy aspoň jeden kód A10A a žádný kód A10B ani A10AE5* (fixní kombinace inzulinu s GLP-1, léčba diabetu 2. typu); (2) žádné neinzulinové antidiabetikum v žádném roce od 2010 do posledního roku souboru, takže se s každým vydáním přepočítávají i starší roky; (3) první rok s inzulinem je nejvýše o 1 rok později než první záznam v registru. Věk je věk k 31. 12. daného roku, pohlaví je pohlaví uvedené v záznamu daného roku. Kohorta nezachytí lidi s diabetem 1. typu, kteří k inzulinu brali nebo berou další lék (LADA, metformin, SGLT2, GLP-1): v roce 2025 mimo ni zůstává 17,2 % lidí s inzulinovou pumpou a inzulinem (1 963 z 11 402; u 0–19 jen 2,8 %, u 20–39 15,8 %, u 40–59 25,4 %, u 60+ 34,4 %). Naopak zahrnuje jednorázový těhotenský diabetes na inzulinu v posledním roce (odhadem 300 až 370 žen v roce 2025; z ročníku 2024 zmizelo v dalším roce 63,7 % nově zachycených žen 15–49 let oproti 14,8 % mužů) a část případů 60+, u kterých nebyla dříve vykázána neinzulinová léčba (2 759 osob s prvním záznamem od roku 2011 má jen 1,7 % pump; 7 626 osob vstoupilo už v roce 2010 bez předchozí lékové historie). Obě chyby působí opačným směrem a celostátně se částečně vyrovnávají. Roky blízko roku 2010 jsou nadsazené (sloupec prior_history_years): pokles 2010–2023 je artefakt délky historie, ne úbytek prevalence. Hodnoty 1–4, rozdíly 1–4 mezi vnořenými počty a buňky, které by šly dopočítat z věkových pásem nebo pohlaví, jsou skryté (< 5 SDC).",
    sourceIds: ["uzis-nr-18-01"],
    primaryKey: ["year", "age_band", "sex"],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Kalendářní rok (2010–2025)" },
      {
        name: "age_band",
        type: "string",
        descriptionCs:
          "Věkové pásmo podle věku k 31. 12. (all = všechny věky, 0-19, 20-39, 40-59, 60+)",
      },
      {
        name: "sex",
        type: "string",
        descriptionCs: "Pohlaví (all = celkem, male = muži, female = ženy)",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs:
          "Příznak ochrany malých buněk (< 5): none = bez potlačení, partial = skrytý srovnávací počet nebo podíl, primary = skrytý počet přísné kohorty",
      },
      {
        name: "patients",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        descriptionCs:
          "Osoby v přísné kohortě: v daném roce jen inzulin, v žádném roce souboru neinzulinové antidiabetikum a inzulin nejpozději rok po prvním záznamu",
      },
      {
        name: "all_dm_patients",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        descriptionCs:
          "Všechny osoby se záznamem v NDR v daném roce, věkovém pásmu a pohlaví (jmenovatel podílu)",
      },
      {
        name: "share_of_all_dm_pct",
        type: "number",
        nullable: true,
        unit: "%",
        descriptionCs:
          "Podíl přísné kohorty ze všech osob se záznamem v NDR ve stejném roce, věkovém pásmu a pohlaví (%, patients / all_dm_patients)",
      },
      {
        name: "insulin_only_patients",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        descriptionCs:
          "Širší kohorta pro srovnání: osoby, které mají v daném roce jen inzulin, bez ohledu na ostatní roky (pro all/all shodné s kohortou insulin_only_all v t1d-ndr-trends)",
      },
      {
        name: "prior_history_years",
        type: "integer",
        unit: "years",
        descriptionCs:
          "Počet let registru před daným rokem (2010 = 0). Při krátké historii projde podmínkami i část lidí, kteří neinzulinový lék brali před rokem 2010, proto jsou první roky nadsazené",
      },
    ],
  },
];
