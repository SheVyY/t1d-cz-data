# For journalists: how to read Czech type 1 diabetes data

A single-screen reference sheet for articles, graphics, and broadcasts citing [`t1d-cz-data`](../../README.en.md).

## Six mistakes to avoid

1. **Never sum unique patients across rows, codes, or months.** One person routinely switches sensors, combines insulins, or visits multiple clinical specialties within a year. Summing across rows in device, insulin, procedure, or specialty (`t1d-patients-by-specialty`) tables inflates headcounts; prescribing tables (`NR-04-68`) report **person-months**, not unique people. CZK totals in `t1d-devices-by-insurer` and `t1d-insulins-by-insurer` (insulins for all types of diabetes, not only type 1) are additive.
2. **Do not treat ICD-10 `E10` (`50,666`) as an exact count of people with type 1 diabetes.** In Czech administrative claims, according to the summary `OIS-14-41` published by ÚZIS (`NZIP 2902`), **53.7%** of patients billed under `E10` at diabetology clinics also carry an `E11` diagnosis. The best-supported nationwide estimate is around **35,000 people** (strict NDR therapy-history cohort `t1d-ndr-strict-insulin-only` with no non-insulin diabetes drugs since 2010: `34,294`; T1D Index `34,000`; pure `E10` at diabetology clinics `38,612`; the orientational 32,000 to 42,000 range spans cited estimates with reserve for adults outside the strict definition and is not a statistical confidence interval). For children aged `0–19`, use the insulin-only NDR cohort (`youth_0_19_insulin_only`, `5,193` in 2025; strict cohort `5,100`) and never add it on top of the national figure (see [`METHODOLOGY.md`](../../METHODOLOGY.md)).
3. **Do not read "first register record" as the day of diagnosis.** Onset tables (`t1d-ndr-onset-adoption`, `t1d-ndr-onset-by-age`) count the first year a person appears in NDR after a washout window (3 years for youth `0–19`, 5 years across all ages). Year 2022 includes newly registered arrivals, though the register does not publish their share.
4. **Do not rank small districts or regions.** Small districts (`n < 30`) carry wide 95% confidence intervals for pump shares of up to ±21 percentage points (district median ±12 percentage points; included in `t1d-ndr-by-district`). Report uncertainty and avoid labeling regions as "best" or "worst".
5. **Do not read 2020 as a clinical decline.** Lower hospitalization and procedure counts in 2020 reflect pandemic disruption and reporting shifts, while 2019–2020 also brought major CGM reimbursement expansions.
6. **Do not write “98.6% of children have a sensor” on its own.** The full statement: of 5,193 people aged 0–19 treated with insulin only, 98.6% had at least one reimbursed sensor in 2025. The data do not show HbA1c, time in range, daily wear or sensors people buy themselves. Each chart image says what it does not show; please keep that sentence when you reuse it.

## Where to get current numbers and credit

- **Ready-made overviews (no code required):** [`reports/cz-t1d-overview.md`](../../reports/cz-t1d-overview.md), Excel [`data/excel/t1d-cz-prehled.xlsx`](https://raw.githubusercontent.com/SheVyY/t1d-cz-data/main/data/excel/t1d-cz-prehled.xlsx), and publication SVGs in [`visualizations/svg/en/`](../../visualizations/svg/en/).
- **Questions through an AI assistant:** [how to connect](https://data.sjednickou.cz/docs/en/mcp.html) and the machine-readable [`docs/llms.txt`](../llms.txt) with methodology rules. An assistant can be wrong, so check every figure in the cited source before publishing.
- **Snapshot dates and source hashes:** exact upstream modification dates for every ÚZIS ČR, CZSO, VZP ČR, and SÚKL file live in [`data/processed/provenance.json`](../../data/processed/provenance.json).
- **Short media credit (CC BY 4.0):**
  `Source: ÚZIS ČR / CZSO / VZP ČR / SÚKL, processed by t1d-cz-data (data.sjednickou.cz), CC BY 4.0. Registers see insurer-paid care only, not treatment results.`
- **Full citation:** [`CITATION.cff`](../../CITATION.cff).
- **Data questions and verification:** open a question in [GitHub Issues](https://github.com/SheVyY/t1d-cz-data/issues) or email `data@sjednickou.cz` (for clinical commentary, always contact a pediatric or adult diabetologist, e.g. Czech Diabetes Society ČDS or the ČENDA network).
