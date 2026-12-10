---
name: t1d-cz-interpretation-audit
description: Audits clinical, epidemiological, and lay-reader interpretation across all charts, README narratives, reports, and open datasets in t1d-cz-data, verifying denominators, cohort boundaries, overlapping series, registry artifacts, and logging anomalies into GitHub verification issues. Use when reviewing charts, adding a new dataset or visualization, auditing README clarity, or investigating surprising trends in UZIS or VZP data.
---

# Clinical Interpretation & Verification Audit (`t1d-cz-data`)

This skill prevents technically valid charts or tables from misleading clinicians, parents, patients, or journalists. Every statistic in `t1d-cz-data` must survive both a **biostatistician review** and a **5-second lay-reader scan**.

## 1. Mandatory 7-Point Interpretation Checklist (Every Chart, Table & README Claim)

Before publishing or editing any chart (`visualizations/*.vl.json`), `README.md`, `README.en.md`, `docs/*.html`, `docs/en/*.html`, or `reports/*.md`, verify all 7 points:

1. **Exact denominator & cohort purity:**
   - Never write "Czech T1D patients" when the denominator is an NDR insulin-only proxy (`A10A` without `A10B` / GLP-1 RA).
   - Explicitly flag **T2D dilution in `40+` and especially `60+`** (`n = 36 468` in 2025): a low pump/AID share in `60+` (`2.3%`) reflects older insulin-only T2D patients in the denominator, not solely T1D.
   - Explicitly flag **GDM (`O24`) dilution in females aged `20–39`** and use `sex = male` alongside `female` when interpreting adult transition exits.
2. **Overlapping series & sums over 100%:**
   - Whenever two bars or lines can overlap in the same calendar year (`rtCGM` + `FGM` switchers in `07-ndr-age-sex-aid-2025`, e.g., `68.2% + 37.5% = 105.7%`, or `urgent` + `youth` subsets in `04-hospitalizations-e10-30y`), state that overlap directly in the chart subtitle and README prose so readers never mistake it for a calculation error.
   - In `NR-04-82`, `NR-04-80`, and `NR-04-77`, always repeat the UZIS rule: never sum unique patients across rows/codes.
   - **All-age T1D prevalence (`NR-04-77` vs. `NR-18-01`):** never add `NR-18-01` youth (`5 193`) to `NR-04-77` `13022` (`50 666`, adults + part of children; other pediatric clinics bill `31022`), always note that `09543` (`66 418`) is legally restricted to **ages 18+ only** (VZP `VYKONY`), and never treat `DM_vykon = 1` as proof of `13022` (UZIS defines `DM_vykon` via 22 specific codes excluding `13021`-`13023`).
   - **CGM reimbursement & calculator rules:** distinguish the 3 `LIM1 = Z` signal codes requiring RL approval (`0142942`, `0201137`, `0201142`) from the 6 codes marked `SENZORY NESCHVALOVANY`; never allow cross-UHS sensor + transmitter combinations (`05.02.04.02` vs. `05.02.05.01`); distinguish `VZP PLUS` (`13111`-`13114`) as a voluntary bonus subsample rather than all ~60% VZP insurees; and never call `pump + rtCGM` an "upper bound" for AID (bidirectional bias due to `Libre 2Plus` under `FGM`).
   - **Opaque SDC in prose:** never explain a suppressed region/district cell by revealing which hidden sibling cell triggered secondary suppression (e.g., do not reveal `CZ099` when explaining why Karlovarsky kraj is suppressed).
   - **MCP caveat & data-gap parity (`src/mcp-clinical-caveats.ts`):** whenever adding or updating a clinical caveat in `METHODOLOGY.md`, `GAPS.md`, or chart subtitles (provisional years, 48-month vs. 12-month pump distortion, ITT vs. repeated measures, Byar vs. Wilson CIs, 6 pass-through `NR-04-*` tables, O24 pregnancy, `person_months`, VZP PLUS `13111-13114`, `prior_history_years` lookback, complementary SDC `null` meaning, or unavailable Czech register metrics), mirror it in `buildClinicalCaveats()` and `KNOWN_DATA_GAPS` with matching assertions in `tests/mcp/mcp-clinical-audit.test.ts`.
3. **Period prevalence vs. continuous wear & calendar-year truncation:**
   - In NDR (`NR-18-01`), state that a sensor/pump flag means **at least 1 reimbursed voucher in the calendar year**, not 365-day continuous wear.
   - In `t1d-ndr-onset-adoption`, explain that late-year diagnoses (Oct–Dec) naturally start their pump in calendar year `Y+1`, not `Y0`, and that `2025` has no closed `Y+1` yet.
   - In `NR-04-82` / `NR-04-80`, always label incomplete years (`2026 Q1–Q2 předb., 6 měs.`) directly on the bar/legend and warn against comparing 6 months directly to 12 months.
4. **Known Czech structural breaks & external shocks (never present as pure clinical trends):**
   - **2019:** expansion of Czech CGM/FGM reimbursement (drives the steep sensor curve in Charts 01 & 08).
   - **2010–2019 (`NR-05-01` & `NR-04-40`):** coding shift away from labeling insulin-treated T2D seniors (`60+`) as `E10` (in `NR-04-40`, seniors `60+` were `46.5%` of `E10.0` coma and `63.2%` of `E10.7` in 2010, so the `7.3×` coma drop reflects both coding shift and modern technology). Also clarify that `NR-04-40` lacks `id_pacient` (cannot separate onset vs. recurrent DKA) and `NR-04-30` (`2.68B CZK`) includes T2D strips, meters, and sensors.
   - **2020–2021 (`NR-05-01`):** COVID-19 + **CZ-DRG** rollout caused a structural drop in total `E10` hospitalizations and surgeries.
   - **2022 (`t1d-ndr-onset-adoption`, `n = 754`):** likely includes children newly entering Czech public health insurance that year (NDR records neither reason nor nationality, so this cannot be verified from register data; see PMID 38309536 for clinical context); never frame `2022` as a pure +40% Czech incidence spike.
   - **2025 Karlovy Vary (`CZ041`):** non-insulin youth in `youth_0_19` jumped +174% (`100 -> 274`) while `youth_0_19_insulin_only` stayed stable (`142 -> 132`); always use `youth_0_19_insulin_only` for regional comparisons.
5. **Residence vs. site of care & registry coding quirks:**
   - Regional/district NDR charts reflect **patient residence**, not the location of the treating Diabetes Centre (commuting across regional borders is common, e.g., Stredocesky -> Prague).
   - In `05-clinics-by-region` (`NRPZS`), **`dětská: 0`** in Vysocina, Jihocesky, and Karlovarsky does **not** mean zero paediatric diabetes care exists there; those hospital clinics are registered under general paediatrics + diabetology rather than the exact NRPZS string _detska endokrinologie a diabetologie_. Always state this directly on the chart subtitle and text.
6. **Plain-language Czech for non-specialists (`README.md` & `docs/index.html`):**
   - Avoid unexplained epidemiological jargon in headline sections: when using terms like _průřezový_, _longitudinální_, _washout_, _proxy AID_, or _SDC_, add a 3–6 word plain-Czech explanation inline and link `GLOSSARY.md`.
   - Keep tone calm, factual, and non-sensational; never imply causality (e.g. "insurers cancel sensors at 18" or "region X denies pumps") from descriptive observational tables.
7. **Visual sanity check (mandatory on every chart edit):**
   - Render via `pnpm render:charts`, convert to PNG with `rsvg-convert -b white -z 2 visualizations/svg/<file>.svg -o .local/preview.png`, and inspect visually: check axis-tick padding, centered labels, zero overlaps, zero `...` truncation, merged legends, and Okabe-Ito colorblind-safe contrast.

## 2. Anomaly Triage & Verification Issue Workflow

Whenever data exploration or a monthly refresh reveals an unexpected jump (> 15% YoY), coding artifact, unexplained sex/regional disparity, or clinical hypothesis that cannot be verified from open UZIS/VZP files alone:

1. **Reproduce & quantify from raw `.local/raw/` files** (never guess; record exact counts, years, and subcodes).
2. **Classify the finding:**
   - **Fixable data/copy bug:** fix immediately in code/docs on a feature branch with a regression test.
   - **Verified registry caveat:** document in `METHODOLOGY.md`, `DATA_CARD.md`, and the relevant chart subtitle.
   - **Needs external clinical / institutional verification** (e.g. CENDA, DiaPanther, CDS CLS JEP, UZIS helpdesk, or VZP): open or update a Czech GitHub Issue with label `research` or `data-quality`, exact numbers, specific verification questions, and the appropriate milestone (`v1.1`, `v1.2`, or `Research`) + assignee (`SheVyY`).
3. **Never ship an unverified hypothesis as fact:** clearly distinguish measured registry facts from hypotheses pending clinical verification.
4. **Downstream consumer contract stability:** whenever an audit uncovers a clinic filter change (`src/clinics.ts`) or cohort/schema change affecting files contracted in `CONTRIBUTING.md` and `tests/contracts/contracts.test.ts`, keep `v1.x` backwards-compatible and document any filter adjustment clearly in `CHANGELOG.md` and `DATA_CHANGELOG.md`.
