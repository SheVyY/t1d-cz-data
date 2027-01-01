[Čeština](./README.md) · **English**

# Type 1 Diabetes in Czechia: Open Data

An open, reproducible dataset on **type 1 diabetes (T1D / ICD-10 `E10`) in Czechia**, compiled from four public authorities (**ÚZIS ČR**, **CZSO**, **VZP ČR**, and **SÚKL**) into **52 processed tables** (1994-2026; **275 checksummed output files**). No patient-level personal data is published, and every figure traces back to its primary file via `SHA-256`.

| Estimated T1D in Czechia    | Reimbursed sensor, ages 0–19 on insulin only | Published scope                | Source volume                                             |
| --------------------------- | -------------------------------------------- | ------------------------------ | --------------------------------------------------------- |
| **~35,000 people**          | **98.6%** _(2025)_                           | **52 tables · 35 charts**      | **143.10 million source rows**                            |
| Strict NDR cohort: `34,294` | Reimbursed pump: `55.7%` (`n = 5,193`)       | CSV, Parquet, JSON, Excel, SVG | ÚZIS (16 open datasets from 5 registers), CZSO, VZP, SÚKL |

_Snapshot: December 2026 · Automated ÚZIS, CZSO, VZP & SÚKL change monitoring · Data & charts: [CC BY 4.0](./data/LICENSE.md) · Code: [MIT](./LICENSE)_

[Web explorer](https://data.sjednickou.cz/docs/en/) · [Excel](https://raw.githubusercontent.com/SheVyY/t1d-cz-data/main/data/excel/t1d-cz-prehled.xlsx) · [52 tables](./data/CATALOG.md) · [AI](#ai-assistants) · [Methodology](./METHODOLOGY.md) · [Citation](#license-and-citation)

## Start by role

| Role                                 | Where to start                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Journalist, clinician, or reader** | **[Web explorer (EN)](https://data.sjednickou.cz/docs/en/)** ([what insurance covers](https://data.sjednickou.cz/docs/en/devices.html#coverage), [devices & annual caps](https://data.sjednickou.cz/docs/en/devices.html), [77 districts](https://data.sjednickou.cz/docs/en/districts.html)) · **[Excel overview (20 sheets, ~284 KB)](https://raw.githubusercontent.com/SheVyY/t1d-cz-data/main/data/excel/t1d-cz-prehled.xlsx)** and [full workbook (55 sheets)](https://raw.githubusercontent.com/SheVyY/t1d-cz-data/main/data/excel/t1d-cz-data.xlsx) · one-page guides ([clinicians](./docs/en/for-clinicians.md), [journalists](./docs/en/for-journalists.md)) · [overview report (CZ)](./reports/cz-t1d-overview.md) and [monthly VZP diff](./reports/vzp-monthly-diff.md) |
| **Data analyst or researcher**       | All **52 tables** in typed Apache Parquet, CSV, and JSON with no Node.js required: [catalog (`data/CATALOG.md`)](./data/CATALOG.md) · [`data/` guide](./data/README.md) · [DuckDB, Python, and R starter scripts (`examples/`)](./examples/README.md)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **AI assistant or developer**        | [`docs/llms.txt`](./docs/llms.txt) ([AI assistants](#ai-assistants)) · machine-readable [DCAT-AP-CZ](./data/catalog.dcat.jsonld) and [Frictionless v2](./data/datapackage.json) catalogs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Health project or data reuser**    | [`data/SHA256SUMS`](./data/SHA256SUMS) checksums (275 files) and the [stable consumer contract (`v1.x`)](./CONTRIBUTING.en.md#stable-contract-for-data-reusers) pinning file, cohort, and field names                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

Run your first **DuckDB** query directly against the published Parquet file (no repository download, no Node.js):

```bash
duckdb -c "SELECT year, patients, pct_any_sensor, pct_pump
FROM 'https://data.sjednickou.cz/data/parquet/t1d-ndr-trends.parquet'
WHERE cohort = 'youth_0_19_insulin_only' ORDER BY year DESC LIMIT 5;"
```

## Key findings

> **Before citing:** Open Czech registers capture reimbursed care and claims (not `HbA1c`, `TIR`, or out-of-pocket purchases), and in the National Diabetes Register (`NR-18-01`) T1D is isolated via an insulin-only monotherapy cohort.

<details>
<summary>Five methodological caveats to know before citing</summary>

1. **Claims do not equal full clinical reality:** open registers omit `HbA1c`, `TIR`, insurer prevention grants, and self-paid prescriptions.
2. **The National Diabetes Register (`NR-18-01`) does not separate T1D from T2D:** the dataset anchors on insulin-only monotherapy (`ATC A10A` without `A10B` or fixed combinations `A10AE5*`). Ages 0–19 serve as a close T1D proxy, ages 20–39 in women include gestational diabetes (GDM), and ages 40+ increasingly include insulin-only T2D.
3. **Two views of the pediatric-to-adult transition (ages 14–25):** the cross-section (2020–2024) compares different birth cohorts, while the closed cohort (2018–2025) follows the same people during rapid reimbursement expansion. Both carry distinct biases (the register does not record citizenship or migration reasons), so read them side by side.
4. **Registered care sites (814 total / 28 with a dedicated pediatric diabetology specialty) are not staffing capacity (FTE):** `NRPZS` registers many of the 48 Czech pediatric T1D centers in the [ČENDA pediatric registry](https://www.detskydiabetes.cz/registr-detskeho-diabetu-cenda) (figure from the registry's undated web page) under general pediatrics, so 0 in a district does not imply absent pediatric care.
5. **Never sum unique patients across rows** in device, insulin, procedure, or specialty (`t1d-patients-by-specialty`) tables (patients routinely switch sensors, combine basal and bolus insulins, or visit multiple clinical specialties within a year). CZK totals in `t1d-devices-by-insurer` and `t1d-insulins-by-insurer` are additive. Full rules and `< 5` privacy suppression live in [`METHODOLOGY.md`](./METHODOLOGY.md) and [`DATA_CARD.en.md`](./DATA_CARD.en.md).

</details>

### How many people live with type 1 diabetes in Czechia?

Czech open registers do not publish a single clinically confirmed all-age T1D prevalence figure. Four separate sources converge around **35,000 people**:

- the strict therapy-history cohort in NDR at **34,294**,
- pure `E10` counts at diabetology clinics in ÚZIS `OIS-14-41` at **38,612**,
- ÚZIS presentation 12/2024, and the T1D Index / IDF Atlas at **34,000 / 33,205**.

An orientational range of roughly **32,000 to 42,000** spans the cited point estimates with reserve for adults outside the strict therapy-history definition. It is not a statistical confidence interval.

Higher administrative counts under `E10` (`50,666` for code `13022`) also capture adults with insulin-treated type 2 diabetes coded under `E10`:

| Indicator (2025 unless noted)                                          |   Patients | What it measures                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------------------------------- | ---------: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Strict insulin-only cohort (`NR-18-01`, `t1d-ndr-strict-insulin-only`) | **34,294** | Therapy-history T1D estimate (2.96% of 1,156,709 NDR patients): insulin-only in 2025, no `A10B`/`A10AE5*` in any year since 2010, insulin started within 1 year of first record. Misses LADA and T1D with add-on drugs (17.2% of pump users), while slightly overcounting `60+` and single-year 2025 GDM. |
| Pure `E10` at diabetology clinics (`OIS-14-41`, 2023–2025)             | **38,612** | Summary published by ÚZIS (`NZIP 2902`, 759 clinics, specialty `103`): unique patients with `E10` only, each counted once (at their last clinic); **53.7%** of all `E10` patients at clinics also carry `E11`.                                                                                            |
| Targeted diabetologist visit (`13022`, `E10`)                          | **50,666** | Stable over 3 years (50,309 in 2023; 50,367 in 2024); covers adults, pediatric clinics billing specialty `103` (beside 2,126 under pediatric `31022`), and insulin-treated T2D coded as `E10`.                                                                                                            |
| Laboratory HbA1c under `E10` (`81449`)                                 | **52,740** | All ages (down from 64,576 in 2021 alongside `E10`/`E11` coding cleanup and point-of-care `01445`).                                                                                                                                                                                                       |
| Any adult specialist visit signal (`09543`, `E10`)                     | **66,418** | Strictly age 18+ per VZP rules; upper bound inflated by insulin-treated T2D coded under `E10`.                                                                                                                                                                                                            |
| Insulin-only youth aged 0–19 (`NR-18-01`)                              |  **5,193** | Close pediatric T1D proxy in NDR (**5,100** in the strict cohort; ages `0–18` match ČENDA within 0.07%). **Do not add to 50,666 or 34,294** (children are already included in both).                                                                                                                      |

Full definitions, sensitivity checks (including comparison with `NR-18-02` and `OIS-14-41`), and 16-source cross-validation live in [`METHODOLOGY.md`](./METHODOLOGY.md#kolik-lidí-má-v-česku-cukrovku-1-typu-odhad-z-nr-04-77-vs-nr-18-01) and [`GAPS.md`](./GAPS.md).

![66k or 34k? Why Czech type 1 diabetes counts differ nearly twofold (2025)](./visualizations/svg/en/25-t1d-prevalence-definitions-2025.svg)

### Glucose sensors and insulin pumps (ages 0–19 and 0–39)

Broad sensor reimbursement started in 2017, with the sharpest jump in 2018 and 2019. Today nearly every child on insulin has a reimbursed sensor:

- **Youth aged 0–19 (`NR-18-01`, n = 5,193 in 2025):** **98.6%** had at least one reimbursed sensor in the year (**11.6%** in 2015) and **55.7%** had an insulin pump (24.3% in 2015).
- **Broader cohort aged 0–39 (n = 15,980 in 2025):** **87.2%** had a reimbursed sensor and **41.7%** had an insulin pump.

_Denominator note:_ An NDR flag means at least one reimbursed voucher in the calendar year (not 365-day continuous wear). Ages 0–39 include insulin-only GDM and early T2D without non-insulin drugs (`ATC A10B`), while excluding T1D with add-on metformin.

![CGM/FGM and insulin pump use in insulin-only youth 0–19 (2010–2025)](./visualizations/svg/en/01-ndr-tech-adoption-15y.svg)

### More findings and charts (expandable)

<details>
<summary><strong>1. Pediatric-to-adult transition (ages 14–25):</strong> next year without a reimbursed sensor in men after 18 and closed 2018–2025 cohort</summary>

In the insulin-only NDR cohort (`NR-18-01`, 2020–2024 window with 2021–2025 follow-up), the share of sensor users who remain in the register but have a next year without a reimbursed sensor is higher in young men after age 18; the data do not show the cause and do not capture self-paid sensors. **Insurers do not terminate sensor coverage at age 18.**

- **Men (ages 14–25):** averaged over 2020–2024, **95.1%** of 14-year-old and **71.9%** of 25-year-old men had a reimbursed sensor (in 2025 alone **87.8%** of men aged 20–29 had one). The lower share at 25 mainly reflects older birth cohorts that started without sensors.
  - **A year without a reimbursed sensor:** the share of sensor users remaining in the NDR who spend the next year without a reimbursed sensor rises from **0.6%** at age 14 through **2.6%** at 18 to **4.4%** at 25 (self-paid sensors are outside the data and the cause cannot be inferred from the register).
- **Women (ages 14–25):** pump use is higher (**34.2–40.2%** vs. 26.4–32.2% in men), sensor share is higher (96.0% at age 14; 76.9% at age 25), and the share with a next year without a reimbursed sensor is lower (**1.9–3.2%** at ages 19–25). Higher overall NDR exit around ages 23–25 likely reflects post-delivery resolution of gestational diabetes (see `METHODOLOGY.md`).
- **Closed longitudinal cohort of the same individuals (2018–2025):** tracking 14-year-olds from 2018 (`cohort_2018_age14`, n = 325) by anonymized `id_pacient` with a fixed starting denominator in `t1d-ndr-transition-cohort`, pump share climbs from **26.2%** to **47.4%** by age 21. Sensors reach **93.2%** at age 20 and **89.8%** at age 21 (men 85.6%, women 94.7%).
- **16-year-old cohort (`cohort_2018_age16`, n = 338):** by age 23, sensors reach **90.8%** and pumps **49.7%**. The rise reflects widening reimbursement in 2018–2025, while the 2020–2024 cross-section mixes older birth years and children first recorded in 2022; read both views together.

![Pediatric-to-adult transition ages 14–25 (women and men, insulin-only)](./visualizations/svg/en/06-transition-14-25.svg)

</details>

<details>
<summary><strong>2. Regional differences in pediatric pumps (40 to 70%) and 14-region Czechia map (CZSO / ESP 2013)</strong></summary>

In 2025 the share of insulin-only youth aged 0–19 with a pump ranged roughly from **40 to 70%** across the 13 published regions (Czechia 55.7%; Karlovy Vary is suppressed under `< 5` SDC). The registers do not explain why. Do not rank regions with overlapping 95% Wilson confidence intervals.

![Regional differences in insulin pump share, youth 0–19 (2025)](./visualizations/svg/en/02-ndr-regional-equity-2025.svg)

Normalized to **CZSO mid-year population (`OBY02D`, July 1, 2025)**, insulin-only youth aged 0–19 per 100,000 inhabitants is similar across all 14 regions (**204–251 per 100,000**).

Wider spread among all insulin-only patients (**441** to **755** per 100,000 even after direct **European Standard Population 2013** age standardization) comes mainly from adults over 40 with insulin-treated T2D and says nothing about T1D.

![Czechia 14-region map: youth 0–19 (T1D) vs. ESP 2013 ASR (2025)](./visualizations/svg/en/14-cz-map-youth-prevalence.svg)

</details>

<details>
<summary><strong>3. Technology by age and sex (2025):</strong> rtCGM vs. FGM, age-30 crossover, and pump + rtCGM estimate</summary>

- **Sex split and higher uptake in women:** boys and men account for **54.5%** of insulin-only youth aged 0–19 (2,828 vs. 2,365 girls, **45.5%**) and 55.0% of ages 0–39. Yet women use pumps and rtCGM more often than men in every age band under 60 (ages 20–29 `pump + rtCGM`: **45.2%** vs. **33.4%**).
- **Pump and real-time sensor (`rtCGM`) in the same year:** **54.4%** of insulin-only youth aged 0–19 (97.7% of children with a pump) and **38.7%** of adults aged 20–29. Read this as a rough proxy rather than an exact count of automated insulin delivery (AID).
  - **What skews the figure:** some paired users do not run a closed loop. On the other hand, any pump pairings with sensors reimbursed under `FGM` (`05.02.04.02`, e.g., community open-source loops such as AAPS) are excluded.
  - **Reimbursement groups:** [Act No. 288/2025 Sb.](https://e-sbirka.gov.cz/sb/2025/288) defines `05.02.04.02` without commercial pump integration. Approved commercial closed-loop systems in Czechia use `05.02.05.01` sensors such as FreeStyle Libre 3 Plus or Dexcom.
- **Generational crossover at age 30:** `rtCGM` leads `FGM` in youth (68.2% vs. 37.5%) and ages 20–29 (50.1% vs. 41.1%), whereas `FGM` leads from age 30 upward (30–39: 40.9% vs. **38.7%** `rtCGM`).
  - **Overlap and older ages:** youth `rtCGM` + `FGM` exceeds 100% due to mid-year sensor switches; at ages 40+ and especially 60+ (n = 36,468), insulin-only T2D increasingly enters the cohort.

![Technology adoption (rtCGM, FGM, Pump + rtCGM AID proxy) by age band and sex in 2025](./visualizations/svg/en/07-ndr-age-sex-aid-2025.svg)

**Women and men in the T1D estimate:** the strict insulin-only cohort (`n = 34,294` in 2025) holds **19,363 men (56%)** and **14,931 women (44%)**. Men outnumber women in every age band, most markedly at ages 40–59.

![Women and men with type 1 diabetes by age (estimate, 2025)](./visualizations/svg/en/24-ndr-women-men-by-age-2025.svg)

</details>

<details>
<summary><strong>4. First-year uptake after onset (2013–2025) and age at first record (ages 0–39)</strong></summary>

Tracking insulin-only youth (0–19) at their first-ever record in `NR-18-01` (after a 2010–2012 washout):

- **Sensor in year of first record (`Y0`):** rose from 1.7% (2015) to **95.0%** in 2025, reaching **98.5%** in the next calendar year (`Y+1`, 2024 cohort).
- **Pump onboarding:** rose from 2.1% (2015) to **25.9%** in `Y0` (24.4% paired with `rtCGM`) and **41.6%** by `Y+1` (2024 cohort).
- **2022 (n = 754):** 754 children on insulin appeared in the register for the first time, 148 more than in 2021 (606) and 214 more than in 2023 (540). Do not read this as a jump in true incidence.
  - **Possible explanation:** 2022 likely includes children newly entering Czech public health insurance that year. The register records neither reason nor nationality, so this cannot be verified from the data.

![Speed of sensor and pump adoption in calendar year of first record in youth 0–19 (2013–2025)](./visualizations/svg/en/08-ndr-onset-speed-13y.svg)

- **First NDR record: children vs. adults (`t1d-ndr-onset-by-age`, 2015–2024):** once transient GDM is filtered out, **60.0%** of persistent first records under age 40 occur in ages 0–19 (peak 10–14 at **177**/year) and **40.0%** in ages 20–39 (**88**/year at 25–29; adult records are not T1D only).
  - **How the filter works:** it requires persistent insulin-only therapy in `Y0` and `Y+1`. This removes ~80% of new female records in ages 20–39, chiefly transient GDM.
- **5-year pediatric bands (`t1d-ndr-pediatric-age-bands`, 2025):** pump share steps down from **73.7%** in ages 0–4 through 61.2% (5–9) and 58.0% (10–14) to **50.5%** in ages 15–19.

![Age at first insulin-only NDR record: children and adults (2015–2024)](./visualizations/svg/en/10-onset-age-distribution.svg)

</details>

<details>
<summary><strong>5. Diabetic ketoacidosis (E10.1), 7-insurer device spend (2.68B CZK), and clinical specialties (NR-04-79)</strong></summary>

- **4-character acute hospitalizations (`NR-04-40`, 2010–2025):**
  - **Coma and complications fell:** admissions with diabetic coma (`E10.0`, including hypoglycemic coma) fell from 867 to **118** and multiple complications (`E10.7`) from 2,757 to **280** (part of the drop likely reflects cleaner `E10`/`E11` coding over age 60; in 2010, 46.5% of `E10.0` episodes were age 60+).
  - **Ketoacidosis rose:** admissions with diabetic ketoacidosis (`E10.1`, DKA) rose from 771 to **971** in 2025 (including **395** in youth 0–19); their share of acute `E10` admissions rose from 6.3% to 27.8% mainly as other categories shrank.
  - **Reading both trends:** ketoacidosis with coma is coded `E10.0`, so `E10.1` does not include all DKA and the two trends are best read together.
- **Annual reimbursements across all 7 insurers (`NR-04-30`, 2021–2025):** nominal Group 05 diabetes device spend (all diagnoses including T2D for strips, meters, and part of CGM) grew **48.3%** over four years from 1.81B CZK to **2.68B CZK** in current prices (unadjusted for inflation).
  - **What it consists of:** CGM/FGM sensors account for **1.48B CZK** (55.0%), pump consumables 372.6M CZK (+43.7% against 2022), and pumps 313.4M CZK (3,643 billed tubed and annually billed patch pumps), while test strips fell 12.3% against 2021.
- **Consumables baseline:** pump-set growth is quoted from 2022 because flat-rate codes (60.2M CZK in `other_diabetes`) ended after 2021.
- **Insurer shares of spending (2025):** VZP ČR 62.7%, ZPMV ČR 11.3%, ČPZP 9.8%, OZP 6.1%, VoZP 5.7%, RBP 3.1%, ZPŠ 1.4%.
  - **The VZP share:** VZP accounts for a larger share of 2025 spending (62.7%) than of 2024 average insured members (56.7% per the [Ministry of Health evaluation](https://mzd.gov.cz/wp-content/uploads/2024/06/vz2024_hodnoceni.pdf)). The data do not show the cause, as Group 05 also includes people with type 2 diabetes (test strips, meters, part of CGM) and member demographics differ across insurers.
- **2026 reimbursement break:** from 2026, [Act No. 288/2025 Sb.](https://e-sbirka.gov.cz/sb/2025/288) expands sensor reimbursement to adults with T2D (per its annex), so 2026 patient counts and totals will not be directly comparable with 2025.

![Annual CZK reimbursements across all 7 Czech health insurers for Group 05 diabetes devices (2021–2025)](./visualizations/svg/en/13-insurers-device-spend-5y.svg)

- **Patients with primary `E10` by clinical specialty (`NR-04-79`, 2010–2025):** 16-year deduplicated series across 30 specialties (`t1d-patients-by-specialty`, non-additive across rows).
  - **Most patients:** in 2025, diabetology (`103`) recorded **53,353** unique patients, ophthalmology (`705`) **15,484**, internal medicine (`101`) **10,539**, general practice (`001`) **6,997**, neurology (`209`) **1,572**, outpatient pediatrics (`301`) **1,234**, and nephrology (`108`) **418**.
  - **Other professions:** billed directly under primary `E10`, clinical pharmacy (`006`) recorded **220**, dietitians (`916`) **91**, and clinical psychology (`901`) **26** patients (lower bound: psychological and eye care are often billed under another primary diagnosis).
  - **Names and gaps:** specialty names follow [Decree No. 134/1998 Sb.](https://e-sbirka.gov.cz/sb/1998/134) / the VZP `ODBORN` codelist; the short groups used in charts are assigned by this repository. A missing year and specialty pair means 0 patients under primary `E10` or a code inactive in `ODBORN` that year.

![Deduplicated unique patients with primary E10 by clinical specialty and 16-year trend (2010–2025)](./visualizations/svg/en/23-e10-patients-by-specialty.svg)

</details>

All **35 vector SVGs** ([`visualizations/README.md`](./visualizations/README.md)) and Vega-Lite specs are live on the [web explorer](https://data.sjednickou.cz/docs/en/) with one-click PNG export.

## AI assistants

Language models get a machine-readable summary, **`llms.txt`** ([`docs/llms.txt`](./docs/llms.txt), published at `https://data.sjednickou.cz/llms.txt`): all 52 tables, verified headline counts, methodology rules, and direct links to Parquet, JSON, DCAT, and `SHA256SUMS`.

AI assistants (Claude, ChatGPT and others) read these tables through the MCP server at `https://mcp.data.sjednickou.cz/mcp`. It is a beta, read-only, needs no sign-in and gives no treatment advice. [How to connect it](https://data.sjednickou.cz/docs/en/mcp.html).

## Repository map, 52 tables, and documentation

| Folder                                                                                      | Contents                                                                                                                                                                                                | Audience                          |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| [`data/excel/`](./data/README.md)                                                           | 2 ready-to-open Excel workbooks with column glossary: **Overview (20 sheets)** + **Full (55 sheets)**; the overview opens with a printable “Co hradí pojišťovna” (what insurance covers) sheet in Czech | Clinicians, journalists, families |
| [`reports/`](./reports/README.md)                                                           | Generated Markdown summaries (`cz-t1d-overview.md` + monthly VZP diff)                                                                                                                                  | Readers & media                   |
| [`visualizations/`](./visualizations/README.md)                                             | All 35 publication-ready `.svg` charts and Vega-Lite specs                                                                                                                                              | Articles, talks, reports          |
| [`data/parquet/`](./data/README.md) & [`examples/`](./examples/README.md)                   | 52 typed Apache Parquet/CSV tables + DuckDB, Python, and R scripts                                                                                                                                      | Data analysts & researchers       |
| [`docs/`](./docs/README.md)                                                                 | Static bilingual [web explorer](https://data.sjednickou.cz/docs/en/) and [`llms.txt`](./docs/llms.txt)                                                                                                  | Web contributors & AI agents      |
| [`src/`](./src/README.md), [`scripts/`](./scripts/README.md), [`tests/`](./tests/README.md) | Node 26 streaming pipeline and domain-organized automated test suite                                                                                                                                    | Software developers               |

_CSV tip:_ prefer Apache Parquet (`data/parquet/`) to preserve column types and leading zeros (`vzp_code`, `document_type`, `procedure_code`), or import those CSV columns as text.

**Documentation:** [`docs/en/for-clinicians.md`](./docs/en/for-clinicians.md) (clinician orientation) · [`docs/en/for-journalists.md`](./docs/en/for-journalists.md) (journalist sheet) · [`GLOSSARY.en.md`](./GLOSSARY.en.md) (glossary) · [`DATA_CARD.en.md`](./DATA_CARD.en.md) (intended vs. prohibited uses, `< 5` SDC) · [`METHODOLOGY.md`](./METHODOLOGY.md) (Czech, deduplication & cohorts) · [`SOURCES.md`](./SOURCES.md) (Czech, register map) · [`GAPS.md`](./GAPS.md) (Czech, missing indicators & cross-validation) · [`LEGAL.en.md`](./LEGAL.en.md) (Acts [372/2011](https://e-sbirka.gov.cz/sb/2011/372), [110/2019](https://e-sbirka.gov.cz/sb/2019/110), [106/1999](https://e-sbirka.gov.cz/sb/1999/106), [48/1997](https://e-sbirka.gov.cz/sb/1997/48), [288/2025](https://e-sbirka.gov.cz/sb/2025/288) Sb., [GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/oj)) · [`DATA_CHANGELOG.md`](./DATA_CHANGELOG.md) · [`CHANGELOG.md`](./CHANGELOG.md) · [`CONTRIBUTING.en.md`](./CONTRIBUTING.en.md) · [`SECURITY.md`](./SECURITY.md).

<details>
<summary><strong>What the 52 tables cover, open-data standards, and local Node 26 setup</strong></summary>

### Published datasets (`data/processed/`, `data/parquet/`, `data/excel/`)

- **List:** [`data/CATALOG.md`](./data/CATALOG.md) (in Czech) gives the period, row count, small-number protection, and download links for every table.
- **Descriptions and row previews:** the [interactive catalog on the website](https://data.sjednickou.cz/docs/en/methodology.html#katalog-dat) or [`data/datapackage.json`](./data/datapackage.json).
- **Column meanings:** [`codebook.csv`](./data/processed/codebook.csv). **Data origin:** [`SOURCES.md`](./SOURCES.md) (in Czech).

| Topic                                        | What it covers                                                                                                                                          |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sensors, pumps, and transition to adult care | Czechia, 14 regions, and 77 districts by age and sex, new cases, adjunct therapy, and mortality (`t1d-ndr-*`)                                           |
| Population rates                             | 14 regions and 77 districts, ESP 2013 standardization (`t1d-regional-rates-esp2013`, `t1d-district-rates`)                                              |
| Devices and medicines                        | People with `E10`, spending by 7 insurers, insulins and glucagon, pharmacy dispensing by region                                                         |
| Hospitalizations                             | Series since 1994, ketoacidosis and complications, intensive care, length of stay, pregnancy admissions `O24`                                           |
| Procedures and specialties                   | Diabetologist visits, laboratory codes, patients across 30 specialties                                                                                  |
| Care sites                                   | 814 registered sites (806 adult, 28 with a dedicated pediatric specialty, 20 both) and ČDS networks (20 adult & 6 pediatric centers)                    |
| Travel for devices                           | In 2025, 40.3% of sensor packages and 54.9% of pumps were prescribed outside the patient's home district (share of packages, not people, all diagnoses) |
| VZP reimbursement                            | Current reimbursement, copayments, and limits for Group 05 devices, with a monthly change history                                                       |

### Open-data standards and checksums

- **Frictionless Data Package v2:** [`data/datapackage.json`](./data/datapackage.json)
- **Czech National Open Data Catalog (`NKOD`) / `DIA` (`DCAT-AP-CZ 2026-09-23`):** [`data/catalog.dcat.jsonld`](./data/catalog.dcat.jsonld) + `data/dcat/*.jsonld`
- **W3C `CSVW`, codebook, and codelists:** `data/processed/*.csv-metadata.json`, [`codebook.csv`](./data/processed/codebook.csv), [`codelists.csv`](./data/processed/codelists.csv)
- **Output checksums:** [`data/SHA256SUMS`](./data/SHA256SUMS) (275 files verified by `(cd data && shasum -a 256 -c SHA256SUMS)`)

### Local pipeline (Node 26 LTS)

To run or edit the ingestion pipeline itself, the repository pins **Node 26.x** (`.nvmrc` / `.node-version`, or `.devcontainer/` for VS Code / GitHub Codespaces) for native TypeScript execution, `node:sqlite`, and `node:test` with no bundler or native C++ build. Raw downloads stay locally in `.local/`.

```bash
pnpm install
pnpm validate          # full automated test suite + coverage floor + tsc + prettier
pnpm probe:sources     # lightweight HEAD + VZP version check (~10 KB, 0 MB downloaded)
pnpm verify:sources    # live content check of cited Czech laws (e-sbirka.cz API) & GDPR
pnpm refresh           # polite cadence-aware fetch -> SQLite -> CSV/JSON/Parquet/Excel/DCAT/SVG + reports
pnpm diff:vzp          # compare current vs. previous monthly VZP Group 05 catalog
pnpm export:standards  # regenerate Frictionless, CSVW, DCAT-AP-CZ, Parquet, Excel & SHA256SUMS
pnpm render:charts     # regenerate 35 accessible SVG charts from Vega-Lite specs
```

</details>

## For clinicians, journalists, and data reusers

- **One-page clinician & researcher guide:** [`docs/en/for-clinicians.md`](./docs/en/for-clinicians.md) (clinical question -> Excel sheet & SVG map, 6 clinical/biostatistical caveats, and Vancouver/BibTeX citations).
- **One-page journalist sheet:** [`docs/en/for-journalists.md`](./docs/en/for-journalists.md) (5 common pitfalls, short media credit, and verification contacts).
- **Downstream consumers:** the website **[Život s jedničkou (Life with T1D)](https://sjednickou.cz/en)** reads a `SHA256SUMS`-verified snapshot covering NDR trends, T1D estimates, pediatric-to-adult transition, hospitalizations, procedures and clinical specialties, care-site and ČDS network maps, commuting, and VZP reimbursements (machine-checked file and field list in the [stable consumer contract](./CONTRIBUTING.en.md#stable-contract-for-data-reusers)). Using this dataset in a story, thesis, or tool? Let us know in [Issues](https://github.com/SheVyY/t1d-cz-data/issues).

## How the sources are monitored

Sources change data without notice. The repository notices on its own, but changes nothing without a person.

| When                  | What happens on its own                                                                                                                         |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Every 6 hours         | A short check asks whether CZSO, VZP or SÚKL changed anything. It skips ÚZIS, which answers only from a Czech network.                          |
| Every Monday          | The cited laws and insurer pages are read again. New wording opens an issue.                                                                    |
| Every day             | A watchdog confirms the checks and the monthly full refresh really run. If they stop, it opens an issue.                                        |
| When something is off | A new file, an unreachable source, an error or a run that did not finish opens an issue. The issue closes itself once everything matches again. |

**What needs a person:** running `pnpm ops:cz` on a computer in Czechia at least once a month (it downloads ÚZIS too, rebuilds the tables and opens a pull request), approving a pull request, deciding about a new file from a source, and rewriting the prevention fund overview of the 7 insurers each January ([steps, in Czech](./data/README.md#lednová-revize)).

**If nobody looks after it:** nothing is published on its own. The data stays as of the last check (each source's date is in [`provenance.json`](./data/processed/provenance.json)) and open issues show what is waiting.

The sources are public and the code and data carry open licenses, so anyone can take the repository over and run `pnpm refresh`. Details (in Czech) in [`SOURCES.md`, section 4](./SOURCES.md#4-co-se-stane-když-zdroj-změní-data).

## About this project and disclaimer

This project started because public data from ÚZIS ČR, CZSO, VZP ČR, and SÚKL are spread across separate registers, each with its own methodology. It is an **independent community project**, not an official publication of any Czech authority. Calculations and statutory citations are checked automatically, **but the interpretations have not yet undergone formal clinical peer review**.

- **Primary sources govern:** official ÚZIS ČR, CZSO, VZP ČR, and SÚKL registers always take precedence; datasets and code are shared "as is" under CC BY 4.0 and MIT.
- **Not medical or reimbursement advice:** always verify treatment decisions and coverage rules with a diabetologist and your health insurer.
- **Contributions:** corrections, questions, and pull requests are welcome in [Issues](https://github.com/SheVyY/t1d-cz-data/issues), [Discussions](https://github.com/SheVyY/t1d-cz-data/discussions), and per [`CONTRIBUTING.en.md`](./CONTRIBUTING.en.md).

## Funding and independence

This is an independent community project. It accepts no money, sponsorship, or commissioned work from manufacturers or distributors of insulin, sensors, or pumps, pharmaceutical companies, pharmacies, medical-device retailers, or health insurers (the data compares insurers). **For now it accepts no other financial contributions either.** Running the website costs only the domain.

If the project ever starts accepting contributions, these rules apply:

- **Individuals only, maintenance only:** through a public channel listed in this section, and solely for data updates and checks, bug fixes, and responses to feedback.
- **Nothing in return:** contributors have no say over content, data selection, or priorities, and receive nothing in return. A contribution from an excluded party is refunded.
- **Public accounts:** once a year the project publishes how much came in, what it paid for, how the money was shared among the people who maintain the project, and what was refunded. It does not name contributors.

You can contribute right now, without money: a correction, a comment, a checked calculation, or a tip on a new source. See [`CONTRIBUTING.en.md`](./CONTRIBUTING.en.md).

## Accessibility

The website [`data.sjednickou.cz`](https://data.sjednickou.cz/docs/en/) aims for WCAG 2.2 AA: contrast in both themes, keyboard navigation, and text alternatives and CSV/Excel tables for each of the 35 charts. Interactive Vega-Lite charts fall back to static SVG with a direct data download. If you run into an accessibility barrier, please write to `data@sjednickou.cz` or open an [Issue](https://github.com/SheVyY/t1d-cz-data/issues).

## License and citation

Original documentation, reports, charts, and added classifications in `data/*` are licensed under **[CC BY 4.0](./data/LICENSE.md)**; code (`src/`, `scripts/`, `tests/`, `examples/`, `docs/`) under **[MIT](./LICENSE)**. Raw public statistics from ÚZIS ČR and VZP ČR / State Institute for Drug Control (`SÚKL`) remain public facts (details in [`LEGAL.en.md`](./LEGAL.en.md)). Machine-readable citation files: [`CITATION.cff`](./CITATION.cff) and [`.zenodo.json`](./.zenodo.json).

- **Short media credit:** `Source: ÚZIS ČR / CZSO / VZP ČR / SÚKL, processed by t1d-cz-data (data.sjednickou.cz), CC BY 4.0. Registers see insurer-paid care only, not treatment results.`

<details>
<summary>Academic citations (APA 7, Vancouver, ČSN ISO 690, BibTeX)</summary>

- **APA 7:** Hozák, S. (2026). _t1d-cz-data: Open Data on Type 1 Diabetes in Czechia_ (Snapshot: December 2026) [Data set]. https://data.sjednickou.cz/ (derived from official ÚZIS ČR, CZSO, VZP ČR, and SÚKL open registers; CC BY 4.0).
- **Vancouver / ICMJE:** Hozák S. t1d-cz-data: Open Data on Type 1 Diabetes in Czechia [dataset]. Snapshot: December 2026. 2026 [cited YYYY Mon DD]. Available from: https://data.sjednickou.cz/ (derived from official ÚZIS ČR, CZSO, VZP ČR, and SÚKL open registers; CC BY 4.0).
- **Czech ČSN ISO 690:** HOZÁK, Sebastian. _t1d-cz-data: Otevřená data o diabetu 1. typu v Česku_ [datová sada]. Stav dat: prosinec 2026. 2026 [cit. RRRR-MM-DD]. Portál: https://data.sjednickou.cz/ (repozitář: https://github.com/SheVyY/t1d-cz-data). Zpracováno z otevřených dat ÚZIS ČR, ČSÚ, VZP ČR a SÚKL.

_For academic publications, also cite the primary ÚZIS ČR, CZSO, VZP ČR, or SÚKL source dataset(s) and their `lastModified` / `sha256` recorded in `data/processed/provenance.json`._

```bibtex
@misc{hozak_t1d_cz_data_2026,
  author       = {Hozák, Sebastian},
  title        = {{t1d-cz-data}: Open Data on Type 1 Diabetes in Czechia},
  year         = {2026},
  howpublished = {Data portal: \url{https://data.sjednickou.cz/}, repository: \url{https://github.com/SheVyY/t1d-cz-data}},
  note         = {Snapshot: December 2026; derived from official public registers of ÚZIS ČR (NR-18-01, NR-04-82, NR-04-80, NR-04-79, NR-04-77, NR-04-78, NR-04-68, NR-04-46, NR-04-40, NR-04-38, NR-04-30, NR-04-28, NR-04-09, NR-05-01, NR-23-01, NR-01-06), CZSO (OBY02D, OBY04BCR, OBY04PRIC05), VZP ČR (PZT Group 05), and SÚKL (eRecept/DLP). CC BY 4.0.}
}

@dataset{hozak_t1d_cz_data_2026_biblatex,
  author       = {Hozák, Sebastian},
  title        = {t1d-cz-data: Open Data on Type 1 Diabetes in Czechia},
  version      = {snapshot: December 2026},
  date         = {2026},
  publisher    = {GitHub},
  url          = {https://data.sjednickou.cz/},
  note         = {Source repository: https://github.com/SheVyY/t1d-cz-data. Derived from official open registers of ÚZIS ČR (NR-18-01, NR-04-82, NR-04-80, NR-04-79, NR-04-77, NR-04-78, NR-04-68, NR-04-46, NR-04-40, NR-04-38, NR-04-30, NR-04-28, NR-04-09, NR-05-01, NR-23-01, NR-01-06), CZSO (OBY02D, OBY04BCR, OBY04PRIC05), VZP ČR (PZT Group 05), and SÚKL (eRecept/DLP). CC BY 4.0.}
}
```

</details>
