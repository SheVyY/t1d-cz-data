// Dataset schemas: NDR new-onset counts, rates and technology adoption.
// Part of DATASET_SCHEMAS in schemas.ts; file order there is the published table order.
import type { DatasetSpec } from "./schema-types.ts";

export const NDR_ONSET_SCHEMAS: readonly DatasetSpec[] = [
  {
    name: "t1d-ndr-onset-by-age",
    excelSheetName: "1.8 Záchyt podle věku",
    titleCs:
      "ÚZIS NDR NR-18-01: Věkový profil při prvním záznamu čistě na inzulinu 0–59 let (okno 2015–2024, 1. rok vs. na inzulinu i další rok)",
    titleEn:
      "UZIS NDR NR-18-01: Age Profile at First Insulin-Only Record Ages 0–59 (2015–2024 Window, Y0 vs. Persistent Y0+Y+1)",
    descriptionCs:
      "Sloučené 10leté okno (2015–2024 po 5letém vstupním filtračním období 2010–2014 dle NZIP 1768) zachycující věkové rozdělení nově evidovaných osob čistě na inzulinu v 5letých pásmech 0–4 až 55–59 let podle pohlaví. Odděluje první výskyt (new_patients_y0) od trvale čistě inzulinových pacientů setrvávajících i v následujícím roce (persistent_y0_y1), čímž u žen 25–39 let odpadne 82,9 % nových záznamů (5 505 → 944), převážně přechodný těhotenský diabetes.",
    descriptionEn:
      "Pooled 10-year first-record window (2015 to 2024 after a 5-year washout 2010 to 2014 per NZIP 1768) showing age distribution at first insulin-only NDR record across twelve 5-year bands (0-4 through 55-59) by sex from UZIS CR NR-18-01. Separates initial Y0 entries from persistent Y0+Y+1 insulin-only patients to filter out transient gestational diabetes among women aged 25 to 39 under < 5 SDC.",
    methodologyNoteCs:
      "Podíl share_of_0_39_persistent_pct je počítán jen pro pásma 0–39 let (od 40 let roste příměs T2D a LADA na inzulinu, proto je pro 40–59 null). Všechny buňky 1–4, doplňky i druhé pohlaví ve dvojici jsou chráněny pod < 5 SDC.",
    sourceIds: ["uzis-nr-18-01"],
    primaryKey: ["window", "age_band", "sex"],
    fields: [
      {
        name: "window",
        type: "string",
        descriptionCs: "Sloučené okno prvního záznamu (např. 2015-2024)",
      },
      {
        name: "age_band",
        type: "string",
        descriptionCs: "5leté věkové pásmo při prvním záznamu (0-4 až 55-59)",
      },
      {
        name: "sex",
        type: "string",
        descriptionCs: "Pohlaví (all = celkem, male = muži, female = ženy)",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs: "Jednotný příznak ochrany malých buněk (< 5): none, partial, primary",
      },
      {
        name: "new_patients_y0",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        descriptionCs:
          "Nově zachycené osoby čistě na inzulinu v roce Y0 (u žen 20–39 zahrnuje i přechodný GDM); první záznam v registru nejdřív v roce 2015, po 5letém vstupním filtračním období 2010–2014 (NZIP 1768). Dětská tabulka t1d-ndr-onset-adoption začíná už rokem 2013, protože dítě na inzulinu z registru na roky nevypadává",
      },
      {
        name: "persistent_y0_y1",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        descriptionCs:
          "Osoby, které zůstaly čistě na inzulinu i v roce Y+1 (čistší odhad trvalého T1D bez přechodného GDM)",
      },
      {
        name: "annual_avg_persistent",
        type: "number",
        nullable: true,
        unit: "patients_per_year",
        descriptionCs: "Průměrný roční počet trvale čistě inzulinových nových záchytů v okně",
      },
      {
        name: "share_of_0_39_persistent_pct",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "not_applicable",
        descriptionCs:
          "Podíl věkového pásma ze všech trvalých čistě inzulinových záchytů 0–39 let (%; null pro 40+)",
      },
      {
        name: "with_sensor_y0",
        type: "integer",
        nullable: true,
        descriptionCs: "Osoby se senzorem už v roce prvního záznamu Y0",
      },
      {
        name: "with_pump_y0",
        type: "integer",
        nullable: true,
        descriptionCs: "Osoby s pumpou už v roce prvního záznamu Y0",
      },
      {
        name: "pct_sensor_y0",
        type: "number",
        nullable: true,
        descriptionCs: "Podíl se senzorem v roce Y0 (%)",
      },
      {
        name: "pct_pump_y0",
        type: "number",
        nullable: true,
        descriptionCs: "Podíl s pumpou v roce Y0 (%)",
      },
    ],
  },
  {
    name: "t1d-ndr-onset-adoption",
    excelSheetName: "1.9 První rok záchytu",
    titleCs:
      "ÚZIS NDR NR-18-01: Rychlost nasazení senzoru, pumpy a orientačního odhadu AID v kalendářním roce prvního záznamu dětí 0–19 let (2013–2025)",
    titleEn:
      "UZIS NDR NR-18-01: Sensor, Pump & AID-Proxy Adoption in Calendar Year of First NDR Record (Youth 0–19, 2013–2025)",
    descriptionCs:
      "Nově zachycené děti a dospívající (0–19 let, čistě na inzulinu) při prvním výskytu v NDR po 3letém vstupním filtračním období (washout, 2010–2012): podíl nasazení senzoru, rtCGM, pumpy a kombinace pumpa + rtCGM (orientační odhad AID) v kalendářním roce prvního záznamu (Y0, ITT jmenovatel new_patients) a v následujícím roce (Y+1, podmíněný per-protocol jmenovatel observed_y1).",
    descriptionEn:
      "First-year (Y0) and next-year (Y+1) sensor, rtCGM, insulin pump, and pump + rtCGM (AID proxy) adoption among newly recorded insulin-only children and adolescents aged 0 to 19 years from UZIS CR NR-18-01 (2013 to 2025 after a 3-year washout 2010 to 2012). Y+1 columns are empty for 2025 (not yet observable), 2022 likely includes newly insured children entering Czech statutory coverage, and small cells are protected under < 5 SDC.",
    methodologyNoteCs:
      "Rok 2022 (n = 754) pravděpodobně zahrnuje i děti, které v tom roce nově vstoupily do českého veřejného zdravotního pojištění. Registr důvod ani státní příslušnost neuvádí, z dat to ověřit nejde. Pro poslední uzavřený rok (2025) jsou sloupce Y+1 prázdné (rok 2026 ještě není uzavřen). Veškeré malé buňky (1–4), doplňky, duální překryvy i úbytek new_patients - observed_y1 v intervalu 1–4 jsou potlačeny (< 5 SDC).",
    sourceIds: ["uzis-nr-18-01"],
    primaryKey: ["year"],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Rok prvního výskytu v NDR (2013–2025)" },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs:
          "Příznak ochrany malých buněk (< 5): none = bez potlačení, partial = potlačena metrika, primary = potlačen celý řádek",
      },
      {
        name: "new_patients",
        type: "integer",
        nullable: true,
        descriptionCs:
          "Počet nově zachycených dětí 0–19 let čistě na inzulinu v roce Y0; první záznam v registru nejdřív v roce 2013, po 3letém vstupním filtračním období 2010–2012, protože dítě na inzulinu z registru na roky nevypadává. Tabulka t1d-ndr-onset-by-age pro všechny věky začíná rokem 2015 (5leté filtrační období, NZIP 1768)",
      },
      {
        name: "with_sensor_y0",
        type: "integer",
        nullable: true,
        descriptionCs: "Nově zachycené děti s jakýmkoliv senzorem (rtCGM/FGM) už v roce záchytu Y0",
      },
      {
        name: "with_cgm_y0",
        type: "integer",
        nullable: true,
        descriptionCs: "Nově zachycené děti s rtCGM už v roce záchytu Y0",
      },
      {
        name: "with_fgm_y0",
        type: "integer",
        nullable: true,
        descriptionCs: "Nově zachycené děti s FGM už v roce záchytu Y0",
      },
      {
        name: "with_pump_y0",
        type: "integer",
        nullable: true,
        descriptionCs: "Nově zachycené děti s inzulinovou pumpou už v roce záchytu Y0",
      },
      {
        name: "with_pump_and_cgm_y0",
        type: "integer",
        nullable: true,
        descriptionCs:
          "Nově zachycené děti s pumpou + rtCGM (orientační odhad AID) už v roce záchytu Y0",
      },
      {
        name: "pct_sensor_y0",
        type: "number",
        nullable: true,
        descriptionCs: "Podíl se senzorem v roce prvního záznamu Y0 (%, jmenovatel new_patients)",
      },
      {
        name: "pct_cgm_y0",
        type: "number",
        nullable: true,
        descriptionCs: "Podíl s rtCGM v roce prvního záznamu Y0 (%, jmenovatel new_patients)",
      },
      {
        name: "pct_pump_y0",
        type: "number",
        nullable: true,
        descriptionCs: "Podíl s pumpou v roce prvního záznamu Y0 (%, jmenovatel new_patients)",
      },
      {
        name: "pct_pump_and_cgm_y0",
        type: "number",
        nullable: true,
        descriptionCs:
          "Podíl s pumpou + rtCGM (orientační odhad AID) v roce Y0 (%, jmenovatel new_patients)",
      },
      {
        name: "observed_y1",
        type: "integer",
        nullable: true,
        missingSemantics: "sdc_under_5_or_not_yet_observable",
        descriptionCs: "Počet dětí z daného ročníku sledovaných v NDR v následujícím roce Y+1",
      },
      {
        name: "pct_sensor_y1",
        type: "number",
        nullable: true,
        missingSemantics: "sdc_under_5_or_not_yet_observable",
        descriptionCs:
          "Podíl se senzorem v následujícím roce Y+1 (%, podmíněný jmenovatel observed_y1)",
      },
      {
        name: "pct_pump_y1",
        type: "number",
        nullable: true,
        missingSemantics: "sdc_under_5_or_not_yet_observable",
        descriptionCs:
          "Podíl s pumpou v následujícím roce Y+1 (%, podmíněný jmenovatel observed_y1)",
      },
      {
        name: "pct_pump_and_cgm_y1",
        type: "number",
        nullable: true,
        missingSemantics: "sdc_under_5_or_not_yet_observable",
        descriptionCs:
          "Podíl s pumpou + rtCGM (orientační odhad AID) v následujícím roce Y+1 (%, podmíněný jmenovatel observed_y1)",
      },
    ],
  },
  {
    name: "t1d-ndr-onset-rates-by-age-sex",
    excelSheetName: "1.16 Nové případy na 100 tis.",
    titleCs:
      "ÚZIS NDR + ČSÚ OBY02D: Roční počty nových případů čistě na inzulinu a zástupná míra na 100 000 obyvatel podle věku a pohlaví (2015–2024)",
    titleEn:
      "UZIS NDR + CZSO OBY02D: Annual Newly Recorded Insulin-Only Cases & Proxy Rates per 100,000 Inhabitants by Age Band and Sex (2015–2024)",
    descriptionCs:
      "Roční celostátní počty nově zachycených osob čistě na inzulinu (po 5letém vstupním filtračním období 2010–2014) a zástupné míry incidence na 100 000 obyvatel ČR s 95% Byarovými intervaly spolehlivosti pro 12 pětiletých věkových pásem (0–4 až 55–59 let) a pohlaví (all, male, female) v letech 2015–2024.",
    descriptionEn:
      "Annual nationwide newly recorded insulin-only counts (after a 5-year washout 2010 to 2014) and proxy incidence rates per 100,000 Czech inhabitants with 95% Byar Poisson confidence intervals across twelve 5-year age bands (0-4 to 55-59) and sex from UZIS CR NR-18-01 and CZSO OBY02D (2015 to 2024). Distinguishes Y0 entries from persistent Y0+Y+1 cases under < 5 SDC; reflects therapy-history proxy incidence rather than a laboratory autoantibody registry.",
    methodologyNoteCs:
      "Čitatel pochází z ÚZIS NDR (NR-18-01, věk k 31. 12. v roce prvního záznamu Y0 po 5letém vstupním filtračním období 2010–2014); jmenovatel je střední stav obyvatel ČR k 1. 7. daného roku z ČSÚ DataStat OBY02D (IndicatorType 9379, území CZ) pro shodný rok, pětileté věkové pásmo a pohlaví (od roku 2021 navazuje ČSÚ na sčítání lidu 2021). Sloupec new_patients_y0 uvádí počet nových případů v roce Y0 (u žen 20–39 let zahrnuje přechodný těhotenský diabetes); persistent_y0_y1 vyžaduje čistě inzulinovou léčbu i v roce Y+1. Jde o zástupnou míru incidence podle léčby (srov. klinický registr PMC9538386), nikoliv laboratorně potvrzený registr T1D. OCHRANA SOUKROMÍ (< 5 SDC): skrývá počty 1–4, rozdíly y0 - persistent v 1–4, zbytkové neznámé pohlaví v 1–4, obě pohlaví společně i doplňkovou sekundární ochranu přes 10leté okno proti dopočtu z t1d-ndr-onset-by-age.",
    sourceIds: ["uzis-nr-18-01", "csu-oby02d"],
    primaryKey: ["year", "age_band", "sex"],
    fields: [
      {
        name: "year",
        type: "integer",
        unit: "calendar_year",
        descriptionCs:
          "Kalendářní rok prvního záznamu v NDR i rok jmenovatele ČSÚ OBY02D (2015–2024)",
      },
      {
        name: "age_band",
        type: "string",
        descriptionCs:
          "5leté věkové pásmo (0-4 až 55-59 let; věk k 31. 12. v NDR, k 1. 7. v ČSÚ OBY02D)",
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
          "Jednotný příznak ochrany malých buněk (< 5): none = bez potlačení, partial = skryto persistent_y0_y1 a odvozená míra, primary = skryty oba počty i míry",
      },
      {
        name: "csu_pop_midyear",
        type: "integer",
        unit: "inhabitants",
        descriptionCs:
          "Jmenovatel: střední stav obyvatel ČR k 1. 7. daného roku (year) pro dané věkové pásmo a pohlaví podle ČSÚ OBY02D (IndicatorType 9379)",
      },
      {
        name: "new_patients_y0",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Počet nových případů čistě na inzulinu v roce Y0 (po 5letém vstupním filtračním období 2010–2014; u žen 20–39 let vč. GDM; prázdné při < 5 SDC)",
      },
      {
        name: "rate_y0_per_100k",
        type: "number",
        nullable: true,
        unit: "per_100k_inhabitants",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Zástupná míra nových případů Y0 na 100 000 obyvatel ČR téhož roku, věkového pásma a pohlaví (jmenovatel csu_pop_midyear z ČSÚ OBY02D k 1. 7.)",
      },
      {
        name: "rate_y0_ci_low",
        type: "number",
        nullable: true,
        unit: "per_100k_inhabitants",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Dolní mez 95% Byarova Poissonova CI míry Y0 na 100 000 obyvatel",
      },
      {
        name: "rate_y0_ci_high",
        type: "number",
        nullable: true,
        unit: "per_100k_inhabitants",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Horní mez 95% Byarova Poissonova CI míry Y0 na 100 000 obyvatel",
      },
      {
        name: "persistent_y0_y1",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Počet přetrvávajících nových případů čistě na inzulinu v Y0 i Y+1 (filtruje přechodný GDM; prázdné při < 5 SDC nebo doplňkové ochraně)",
      },
      {
        name: "rate_persistent_per_100k",
        type: "number",
        nullable: true,
        unit: "per_100k_inhabitants",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Zástupná míra přetrvávajících nových případů (Y0 + Y+1) na 100 000 obyvatel ČR téhož roku, věkového pásma a pohlaví (jmenovatel csu_pop_midyear z ČSÚ OBY02D k 1. 7.)",
      },
      {
        name: "rate_persistent_ci_low",
        type: "number",
        nullable: true,
        unit: "per_100k_inhabitants",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Dolní mez 95% Byarova Poissonova CI přetrvávající míry na 100 000 obyvatel",
      },
      {
        name: "rate_persistent_ci_high",
        type: "number",
        nullable: true,
        unit: "per_100k_inhabitants",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Horní mez 95% Byarova Poissonova CI přetrvávající míry na 100 000 obyvatel",
      },
    ],
  },
];
