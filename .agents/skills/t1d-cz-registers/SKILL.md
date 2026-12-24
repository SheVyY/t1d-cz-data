---
name: t1d-cz-registers
description: Analyzes official Czech diabetes registers (UZIS NDR NR-18-01, NRHZS NR-04-82/80/77/40/30, NRHOSP NR-05-01, NRPZS NR-01-06) and VZP Group 05 reimbursement catalogs in t1d-cz-data. Use when editing aggregation logic, cohort definitions, VZP device classification, UHS limits, or SZV procedure labels.
---

# Czech T1D Register Analytics (`t1d-cz-data`)

Domain rules verified against official UZIS CR methodology sheets and Czech diabetology peer review. For exact SZV code names, VZP UHS prefixes, and historical archive versions, read [references/uzis-vzp-codebooks.md](references/uzis-vzp-codebooks.md).

## 1. Non-negotiable UZIS NRHZS deduplication rules

1. **Never sum unique patients across rows** (UZIS NRHZS methodology, sec. 1.3): do not sum `rok_kod_vek`, `rok_kod_doklad_diagnoza`, `rok_ATC_vek`, `rok_nazev_doklad_diagnoza`, or `pocet_pacientu` (`NR-04-77`) across codes, drugs, or procedures. When merging overlapping annual NRHZS files, deduplicate identical keys with `Math.max`, never addition.
2. **Never compute fake diagnosis-completeness ratios** by counting OLAP CSV rows.
3. **Keep View 1 (all insured by age, `*_vek`) separate from View 2 (explicit `E10`, `*_doklad_diagnoza`)**: empirically, `doklad 10` eRecept (`NR-04-80`) omits diagnosis on ~84.5% of insulin patients, whereas `doklad 13` Group 05 vouchers (`NR-04-82`) populate ICD-10 on 99.999% of rows (with legacy `E10` coding bias on insulin-treated T2D).
4. **Mark incomplete years provisional**: whenever `max_quarter < 4` in `NR-04-82` or `NR-04-80`, set `provisional: true` and explicitly warn readers not to compare half-year counts (especially glucagon `H04AA01`) directly against full years.
5. **48-month tubed pumps vs. annual patch-pump renewals (`NR-04-82`):** tubed pumps (`05.03.03.01`–`.03`, `period_months = 48`) appear in `NR-04-82` only once every 4 years, while patch pumps (`05.03.03.04`) re-bill annually under the same VZP code via `UHR2` (~4× annual flow distortion). Never compare raw annual patient counts directly across both pump architectures.

## 2. National Diabetes Register (`NR-18-01`, 2010–2025)

1. **Primary paediatric cohort & verified NZIP 1768 rules:**
   - Use `youth_0_19_insulin_only` (`age <= 19 && A10A && !A10B && !A10AE5*`), never raw `youth_0_19` (includes non-insulin children and regional artifacts). Exclude fixed basal+GLP-1 combos (`A10AE54` Suliqua, `A10AE56` Xultophy) and tirzepatide (`A10BX16`) from insulin-only cohorts.
   - `rok_umrti` is populated on **every earlier year** of a deceased patient (4.13M future-year rows in `NR-18-01`): always test `rok_umrti === rok` (never `> 0`).
   - Official NZIP 1768 guidance recommends a 5-year washout (`2015+`) for all-DM incidence; our 3-year washout (`2013+`) holds specifically for `0-19` insulin-only youth (verified: `2013` has `407` and `2014` has `380` vs. `2015` `471`, zero prevalent bulge).
2. **Paediatric-to-adult transition (`t1d-ndr-transition`, ages 14–25):**
   - Check year `y+1` presence against the **entire NDR** so adding metformin (`A10B`) is not misclassified as a care gap.
   - Stratify by sex (`all`, `male`, `female`); use `male` for primary headlines to eliminate gestational diabetes (GDM) confounding at ages 23–25.
   - Always distinguish cross-sectional sensor share by age (which also reflects birth-cohort effects and adult-onset diagnoses; e.g., `95.1%` at 14 vs `71.9%` at 25, minimum `71.7%` at 24) from the 1-year longitudinal `sensor_dropped_next_year_pct` (conditioned on staying in NDR; `0.58%` -> `4.38%`, `7.6×` / `+3.8 p.b.`), and clarify that insurers do not cancel sensors at age 18.
3. **Czech LAU-1 district codes (`src/districts.ts`):** Stredocesky kraj codes end in letters (`CZ020A`, `CZ020B`, `CZ020C`). Always validate with `/^CZ\d{3}[0-9A-Z]$/` and resolve all 77 official Czech districts + `CZ0999` via `districtName()` (`CZ_DISTRICTS`) into `t1d-ndr-by-district.district_name`.
4. **Insulin ATC7 active substances (`src/classify.ts`):** map every insulin/glucagon ATC7 code (`A10A*`, `H04AA01`) to its official Czech WHO/SUKL active substance via `insulinSubstanceName()` (`ATC_SUBSTANCE_LABELS_CS`) in `t1d-insulins-e10`, `t1d-insulins-by-age`, and `reports/cz-t1d-overview.md`.
5. **Regional interpretations:** `NR-18-01` regions represent patient residence (not clinic location); families often commute to Diabetes Centres in neighbouring regions. Always include all 14 regions in overview tables (never filter out partial-suppression regions).

## 3. VZP Group 05 & NRHOSP / NR-04-77 specifics

1. **VZP classification (`src/classify.ts` & `src/vzp.ts`):**
   - Normalize NBSP (`\u00A0`) and repeated whitespace in VZP text fields (`src/vzp.ts`) so CSV/Parquet/Markdown exports stay clean.
   - Classify primarily from the 4-level `UHS` code; exclude non-diabetes infusion pumps and accessories (`05.03.04.*`, `05.03.05.08–12`, including PAH infusion preparation needles/syringes under Act No. `288/2025 Sb.`) as `non_diabetes_infusion`, and label non-Group-05 E10 items clearly as `non_group05_e10`.
   - For sensors, classify primarily from `name` so supplements mentioning "pro prijimac / pro vysilac" do not misclassify sensors as transmitters.
   - In text fallback without `UHS` (retired codes like `0142754` MiniMed 640G), test pump/MiniMed patterns **before** CGM patterns.
   - Parse pack size (`MJD`), pack type (`TBAL`), unit prices (`UHR1 / MJD`, `max_copay_czk / MJD`), tier-2 reimbursement (`UHR2` / `OME2`), RL approval (`LIM1 = Z`), quantity/warranty limits (`UDOKS` / `UDO`), `DAT`, `PKOD`, and readable `manufacturer_name`. Check reservoir/cannula keywords on `name` before mapping `05.03.03*` -> `insulin_pump` (keeps historical `5012329` in `pump_consumables`).
   - **Verified VZP `VYR` manufacturer mapping (`src/classify.ts`):** `SDI` is **SD Biosensor** (never `SOOIL (DANA)`, which is `SOO`); map opaque CGM/pen codes (`NOO` Novo Nordisk, `A10` Infinovo/Glunovo, `A51` POCTech, `B34` Sibionics, `B36` Sinocare, `B43`/`B91` Syai Health, `B62` i-SENS/CareSens, `ACE` Ascensia/Contour, `C04` Instara, `FCS` ForaCare, `TDC` TaiDoc) and strip placeholder `"999"` from BOTH `manufacturer` and `distributor` (`vzpManufacturerName` + `src/uzis-stream.ts`).
   - Report 2026 UHS annual limits **including 12% VAT** under standalone Act No. 288/2025 Sb. (`36 433.84` / standard rtCGM `53 144` rows 7–10 / rows 11–14 `38 959.84` CZK) to match PZT `MFC`/`UHR1` prices. Return `null` for limit and `max_copay_czk` on `cgm_signal_code` and whenever `reimbursement_czk === 0`. Clarify in user-facing copy that statutory caps apply across all 7 Czech health insurers (111–213) combined for sensors + transmitter/receiver, so `0 Kč` per pack does not guarantee `0 Kč` per year.
   - **Verified Act No. `288/2025 Sb.` test-strip rule (`05.02.02.01`):** the `100` (adults 19+) / `300` (children <= 18) annual strip reduction applies ONLY to `05.02.04.02` FGM/basic CGM; full `rtCGM` (`05.02.05.01`, rows 7–10 for T1D and pancreas/islet/kidney transplant) does NOT reduce strips (keeps `1,500`/`2,500`), while `400` strips/year applies only to adult non-T1D indications (rows 13–14).
2. **Hospitalizations (`NR-05-01`, 31 years 1994–2024, NZIP 2521):** rows are disjoint hospitalization cases (`pocet_hosp`), not unique patients, and `rok` is **discharge year** (not admission year). Official domain codes: `pohlavi` (`0` unknown, `1` male, `2` female), `druh_prijeti` (`1` urgent, `2` planned, `3` other/transfer), `operace` (`0` none, `1` urgent surgery, `2` planned/other surgery -> `> 0` = any surgery), `umrti` (`0`/`1`). Filter strictly to primary diagnosis `zdg === "E10"`. Never describe `100% - urgent%` as "planned"; verify exact splits from `t1d-hospitalizations-by-age` (e.g., youth 0–19 in 2024: `42.0%` urgent, `39.8%` planned, `18.2%` other/transfers). Note both structural breaks accurately: the post-2010 decline is concentrated in `60+` (likely a coding shift; under-60s fell too), and the 2020–2021 break coincides with COVID-19 and the **CZ-DRG** transition (not 2010); open data do not show its cause, and ÚZIS applies case linking backwards, so the break is not a linking artifact.
3. **Procedures (`NR-04-77`, 2021–2025):** real CSV headers are `body` and `KC` (not `suma_body`/`suma_kc`). Empty `KC` on point-valued procedures MUST be `null` (never `0`). Keep VZP-specific codes (`13111`–`13114` HbA1c bands, `13117`–`13119` AI retinopathy) clearly prefixed `(VZP)` (~60% CZ population only), and resolve all top-20 routine codes against official VZP `vykony` labels.
4. **Outpatient Clinics (`NR-01-06` NRPZS, `src/clinics.ts`):** match exact comma-separated specialty tokens (`endokrinologie a diabetologie` vs. `dětská endokrinologie a diabetologie`), NEVER substring `includes("detsk")`. Collapse internal repeated whitespace (`replace(/\s+/g, " ").trim()`) in `cellStr`, exclude non-clinic `ZZ_druh_nazev` types (pharmacies, standalone labs, spas, psych hospitals, LDN, standalone physiotherapists), and preserve the inclusion-exclusion identity `adult + paediatric - both === total_sites`.
5. **4-character acute hospitalizations (`NR-04-40`, 2010–2025, NZIP 1952):** counts acute inpatient episodes for `E10.0`–`E10.9` (not unique people; no `id_pacient`, so onset vs. recurrent DKA cannot be separated). In 2025: `E10.1` DKA = `971` episodes (`395` in youth `0–19`, `348` in `20–39`); `E10.0` coma (includes hypoglycemic coma) fell `7.3×` (`867 -> 118`) and `E10.7` multiple complications fell `2 757 -> 280` (note `60+` recoding from `E10` to `E11` since 2010: seniors were `46.5%` of `E10.0` and `63.2%` of `E10.7` in 2010). Apply full `< 5` SDC.
6. **7-insurer nominal CZK reimbursements (`NR-04-30`, 2021–2025, NZIP 2216):** covers Group 05 across all 7 insurers (`111`, `201`, `205`, `207`, `209`, `211`, `213`) including T2D (strips, meters, part of CGM; non-insulin pumps and 0-CZK signal codes excluded). Classify historical codes with archived `vzp-pzt-2023` & `vzp-pzt-2021` (100% coverage in 2022–2025; 96.7% in 2021). Unlike unique patients, CZK totals (`2.68B CZK` in 2025) and packages are additive.
7. **Intensive care (`NR-23-01` NRIP, 2010–2025, NZIP 2225) and length of stay (`NR-04-09` NRHZS, 2010–2025, NZIP 1752):** acute `E10` episodes, not people. `intensive_days` = ICU (JIP) + resuscitation (ARO); `pediatric_unit_days` is a subset, never add it. `total_bed_days` = standard + ICU days, `mean_length_of_stay_days` = days / cases; `faculty` is `typ_ICZ 1`, `other` is `2`+`3`. ICU days in `NR-04-09` must equal `intensive_days` in `NR-23-01` every year (the build fails otherwise). `NR-04-09` totals differ from `NR-05-01` (3 590 vs 3 673 cases in 2024): different register, never mix the series. Apply `< 5` SDC to cases and bed days; 2010 age bands are fully withheld (a small number, < 5, of cases with unknown age). Commuting (`NR-04-38`, `t1d-hospitalizations-commuting-by-region`): same episodes by region of residence and of hospital, in 5-year periods; yearly totals must equal `NR-04-09`; no stated residence (`CZ099`) is left out; never rank regions by the share. Insulin spending by insurer (`NR-04-28`, `t1d-insulins-by-insurer`, 2021–2025): packages and CZK of `A10A` + `H04AA01`, ALL diabetes types because the source has no diagnosis; never divide by T1D patients, never rank insurers; the build stops when an insurer is missing in any month.

## Verification loop

After any aggregation or classification change, run:

```bash
pnpm test
```

## Related skills

- Changing small-cell `< 5` suppression, licensing, or source legality: load `t1d-cz-legal-privacy`.
- Adding a CSV parser, Zod contract, or fetch URL: load `t1d-cz-pipeline-security`.
- Adding a new output table or chart: load `t1d-cz-open-standards`.
