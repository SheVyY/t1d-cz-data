# UZIS SZV & VZP Group 05 Codebooks Reference

## Contents

- Official SZV diabetology & podiatry procedure codes (Decree 134/1998 Sb.)
- VZP Group 05 UHS classification & 2026 annual limits
- Historical VZP PZT archives for retired codes

## Official SZV procedure codes (`NR-04-77`, specialty 103 & 911)

Shortened display labels aligned to Decree No. 134/1998 Sb. (Seznam zdravotních výkonů):

| Code    | Czech label                                                     | Specialty | Scope in `t1d-procedures-e10`        |
| ------- | --------------------------------------------------------------- | --------- | ------------------------------------ |
| `13024` | Vyšetření rizika syndromu diabetické nohy                       | 103       | Diabetic foot risk screening         |
| `13025` | Transplantace Langerhansových ostrůvků                          | 103       | Islet transplantation care           |
| `13051` | Cílená edukace diabetika                                        | 103       | Targeted individual education        |
| `13053` | Týmová strukturovaná skupinová edukace diabetiků                | 103       | Structured group education           |
| `13075` | Profesionální kontinuální monitorace pomocí glukózového senzoru | 103       | Professional blinded CGM             |
| `13077` | Opakované kontinuální monitorování glykémie pomocí senzoru      | 103       | Repeat real-time CGM management      |
| `13081` | Optimalizace nastavení inzulinové pumpy                         | 103       | Insulin pump optimization            |
| `13083` | Nastavení a optimalizace bolusového kalkulátoru                 | 103       | Bolus calculator configuration       |
| `06130` | Ošetření hyperkeratóz a preulcerativních lézí u diabetiků       | 911       | Podiatry nursing hyperkeratosis care |
| `06131` | Speciální ošetření diabetické ulcerace                          | 911       | Podiatry nursing ulceration care     |

## All-age T1D procedure reference codes (`NR-04-77`) & NDR `DM_vykon` (`NR-18-01`)

- **`13022` (specialty 103, targeted diabetologist visit):** billed for adults and the share of pediatric patients under specialty 103. Pediatric diabetology has no dedicated exam code in Decree 134/1998 Sb.; other pediatric hospital clinics bill **`31022`** (specialty 301, _Cilena vysetreni detskym lekarem_; `2 126` unique patients under `E10` vs. `43` under `E11` in 2025). Never add `NR-18-01` youth (`5 193`) to `13022` (`50 666`).
- **`09543` (specialty 999, outpatient specialist clinical-visit signal code):** per official VZP `VYKONY` (v. 01482), billed **strictly from age 18 onward** (historical replacement of the abolished regulatory fee; primary-care counterpart is `01543`). Excludes children under 18; acts as an adult-only upper bound inflated by insulin-treated T2D coded under `E10`.
- **`81449` (lab HbA1c, specialty 801) vs. `01445` (POCT HbA1c in GP offices, specialty 001):** all-age lab HbA1c under `E10`; note `01441` is fingerstick glucometer glucose, NOT HbA1c.
- **`DM_vykon` in `NR-18-01` (NZIP 1768, section 1.2b):** defined by **22 specific diabetes/nursing/podiatry/CGM/pump codes** (`01201`, `01299`, `06129`-`06131`, `06145`, `06335`, `06637`, `13024`, `13026`, `13028`, `13051`, `13053`-`13055`, `13073`, `13075`, `13077`, `13081`-`13083`, `91801`) and **does NOT include** general visit codes `13021`-`13023`.
- **VZP `LIM1 = Z` CGM signal codes (9 codes):** 3 codes (`0142942`, `0201137`, `0201142`) require RL approval (`SENZORY SCHVALOVANY`), while 6 codes (`0201138`-`0201141`, `0201363`-`0201364`) carry `SENZORY NESCHVALOVANY`.

## VZP Group 05 UHS classification & 2026 annual limits

- **Excluded non-diabetes infusion hardware (`non_diabetes_infusion`):** `05.03.04.*` and `05.03.05.08–09` (CADD, IgG, pain/oncology infusion pumps). Always exclude from T1D pump totals.
- **Items outside Group 05 appearing in `NR-04-82` with `E10`:** e.g. diabetic orthopaedic footwear (`4100037`). Classify as `non_group05_e10`.
- **2026 UHS annual limits (Act No. 288/2025 Sb., VAT-inclusive with 12% VAT to match PZT `MFC`/`UHR1`):**
  - `05.02.04.02` (FGM / flash sensors): `36 433.84` CZK/year (`32 530.21` excl. VAT).
  - `05.02.05.01` (rtCGM sensors): `53 144` CZK/year (`47 450.00` excl. VAT) for standard DM1/paediatric/pregnant/post-transplant indications (rows 7–10); escalation row 11 carries `38 959.84` CZK/year (`34 785.57` excl. VAT).
  - Signal codes (`cgm_signal_code`) and zero-reimbursement rows (`reimbursement_czk === 0`): set both `annual_uhs_limit_czk` and `max_copay_czk` to `null`.
- **Known edge-case codes covered by `tests/registers/classify.test.ts`:**
  - `5015875` (FreeStyle Libre 2), `5014467` (Medtrum A8 Nano), `5018753` (S9 CGM), `5017592` (iCan i3): must classify as `cgm_sensor` despite supplement text referencing receivers/transmitters.
  - `0142754` (MiniMed 640G): retired code without `UHS`, must classify as `insulin_pump`.
  - `A10AE54` (Suliqua) and `A10AE56` (Xultophy): classify as `basal_glp1_combo` and exclude from insulin-only T1D cohorts.

## Historical VZP PZT archives

When aggregating multi-year `NR-04-82`, merge historical PZT snapshots from `sources.json` (`vzp-pzt-2025`, `vzp-pzt-2024`) so retired codes resolve with `active_in_current_vzp: false`.
