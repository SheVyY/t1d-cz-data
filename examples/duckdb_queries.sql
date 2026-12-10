-- Hotové DuckDB dotazy nad Apache Parquet soubory z t1d-cz-data
-- Spuštění lokálně: duckdb < examples/duckdb_queries.sql
-- Nebo přímo přes HTTPS:
--   SELECT * FROM read_parquet('https://raw.githubusercontent.com/SheVyY/t1d-cz-data/main/data/parquet/t1d-ndr-transition.parquet');

-- 1. Přechod 14-25 let u mužů čistě na inzulinu (bez konfoundingu GDM; věk 16 je u ztráty senzoru NULL kvůli SDC < 5)
SELECT age, patient_years, pct_any_sensor, pct_pump, sensor_dropped_next_year_pct
FROM read_parquet('data/parquet/t1d-ndr-transition.parquet')
WHERE sex = 'male'
ORDER BY age;

-- 2. Krajské přehledy u dětí a dospívajících 0-19 let čistě na inzulinu v nejnovějším uzavřeném roce (řazeno podle kraje, s 95% Wilsonovým CI bez žebříčků)
SELECT region_name, suppression_flag, patients, pct_pump, pct_pump_ci_low, pct_pump_ci_high, pct_any_sensor
FROM read_parquet('data/parquet/t1d-ndr-by-region.parquet')
WHERE year = (SELECT MAX(year) FROM read_parquet('data/parquet/t1d-ndr-by-region.parquet'))
  AND cohort = 'youth_0_19_insulin_only'
  AND region_code <> 'CZ099'
ORDER BY region_name;

-- 3. Hrazené CGM senzory s přepočtem na 1 kus (pack_size = MJD) a sdruženým ročním limitem ÚHS pro aktuální rok (s 12% DPH)
SELECT vzp_code, name, manufacturer_name, reimbursement_group, pack_size, unit_reimbursement_czk, unit_max_copay_czk, annual_uhs_limit_czk
FROM read_parquet('data/parquet/vzp-diabetes-devices.parquet')
WHERE category = 'cgm_sensor' AND reimbursement_czk > 0
ORDER BY reimbursement_group, unit_max_copay_czk NULLS LAST, unit_reimbursement_czk NULLS LAST;

-- 4. Aktivně hrazené inzulinové pumpy s doplatkem, 2. pásmem (UHR2) a příznakem revizního lékaře (LIM1 = Z)
SELECT vzp_code, name, manufacturer_name, reimbursement_group, reimbursement_czk, max_copay_czk, reimbursement_tier2_czk, period_months, approval_flag
FROM read_parquet('data/parquet/vzp-diabetes-devices.parquet')
WHERE category = 'insulin_pump' AND reimbursement_czk > 0
ORDER BY max_copay_czk NULLS LAST, name;

-- 5. Uzavřená longitudinální kohorta přechodu 14-21 let sledovaná podle anonymního id_pacient (ITT jmenovatel)
SELECT cohort_id, year, age, baseline_patients, observed_in_ndr, pct_any_sensor, pct_pump, cgm_share_ci_low, cgm_share_ci_high
FROM read_parquet('data/parquet/t1d-ndr-transition-cohort.parquet')
WHERE cohort_id = 'cohort_2018_age14' AND sex = 'all'
ORDER BY year;

-- 6. Záchranný glukagon (nosní Baqsimi vs. injekční GlucaGen) podle věkových skupin v nejnovějším uzavřeném roce (NR-04-80; nesčítat přes přípravky!)
SELECT year, product_class, medicine_name, age_group, unique_patients_name_year
FROM read_parquet('data/parquet/t1d-insulins-products-by-age.parquet')
WHERE year = (SELECT MAX(year) FROM read_parquet('data/parquet/t1d-insulins-products-by-age.parquet') WHERE NOT provisional)
  AND product_class IN ('glucagon_nasal', 'glucagon_injectable')
ORDER BY product_class, age_group_code;

-- 7. Čtvrtletní nástup moderních CGM senzorů u dospívajících 10-19 let: nejnovější čtvrtletí proti stejnému čtvrtletí o rok dřív (NR-04-82; nikdy nesčítat čtvrtletí do ročních!)
SELECT period, vzp_code, vzp_name, unique_patients_quarter
FROM read_parquet('data/parquet/t1d-devices-quarterly.parquet')
WHERE category = 'cgm_sensor' AND age_group = '10-19'
  AND period IN (
    (SELECT MAX(period) FROM read_parquet('data/parquet/t1d-devices-quarterly.parquet')),
    (SELECT CAST(CAST(SUBSTR(MAX(period), 1, 4) AS INTEGER) - 1 AS VARCHAR) || SUBSTR(MAX(period), 5) FROM read_parquet('data/parquet/t1d-devices-quarterly.parquet'))
  )
ORDER BY period, unique_patients_quarter DESC;

-- 8. Věk při prvním záchytu čistě na inzulinu (po 5letém washout okně, sledované období ve sloupci `window`; trvalí Y0+Y+1 bez přechodného GDM)
SELECT age_band, new_patients_y0, persistent_y0_y1, annual_avg_persistent, share_of_0_39_persistent_pct
FROM read_parquet('data/parquet/t1d-ndr-onset-by-age.parquet')
WHERE sex = 'all'
ORDER BY age_band;

-- 9. Akutní hospitalizace pro diabetickou ketoacidózu (E10.1 DKA) a kóma (E10.0) podle věku od roku 2020 (NR-04-40)
SELECT year, icd10_code, subcode_label_cs, total_cases, share_of_year_pct, youth_0_19_cases, young_adult_20_39_cases
FROM read_parquet('data/parquet/t1d-hospitalizations-e10-subcodes.parquet')
WHERE icd10_code IN ('E10.0', 'E10.1') AND year >= 2020
ORDER BY year, icd10_code;

-- 10. Roční úhrady všech 7 českých zdravotních pojišťoven za CGM senzory a pomůcky sk. 05 v nejnovějším uzavřeném roce (NR-04-30; Kč lze sčítat)
SELECT year, insurer_code, insurer_name, category, packages, reimbursement_czk, insurer_share_of_category_czk_pct
FROM read_parquet('data/parquet/t1d-devices-by-insurer.parquet')
WHERE year = (SELECT MAX(year) FROM read_parquet('data/parquet/t1d-devices-by-insurer.parquet') WHERE NOT provisional)
  AND category IN ('cgm_sensor', 'insulin_pump')
ORDER BY category, reimbursement_czk DESC;
