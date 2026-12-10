---
name: t1d-cz-legal-privacy
description: Enforces Czech health-data legal compliance, GDPR zero-PII rules, small-cell (under 5) statistical disclosure control (SDC), and dual MIT/CC-BY-4.0 licensing in t1d-cz-data. Use when adding data sources, modifying NR-18-01 or NR-05-01 aggregations, or editing LEGAL.md, DATA_CARD.md, SOURCES.md, or CITATION.cff.
---

# Legal Compliance, GDPR & Small-Cell Privacy (`t1d-cz-data`)

Non-negotiable legal and privacy boundaries for Czech public health data.

## 1. Statutory basis & exact source licenses

Only official Czech public open-data registers are permitted. Never blur source license types:

| Source                                              | Czech legal basis                                                                                                                                                                                                               | Exact source terms                                                              |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| UZIS `NR-04-82`, `NR-04-80`, `NR-04-77`, `NR-01-06` | Act 372/2011 Sb. (sec. 70, 73(8), 73a, 77a NRHZS, 74-75 NRPZS), Act 110/2019 Sb. (sec. 16), Act 106/1999 Sb. (sec. 3a(5), 4b, 4c, 5a)                                                                                           | **Volný přístup** (`https://data.gov.cz/podmínky-užití/volný-přístup/`)         |
| UZIS `NR-18-01` (NDR)                               | Act 372/2011 Sb. (sec. 72(1)(b) & Annex 1 item 11, 73(8), 77a); verified in NKOD (`data.gov.cz/zdroj/datové-sady/00024341/98c1c38794b5ca000b7724a730b593a0`) & NZIP 1768 under `CC BY 4.0` (Benešová K. et al., ISSN 2695-0340) | **CC BY 4.0 (NKOD / NZIP 1768)**                                                |
| UZIS `NR-05-01` (NRHOSP)                            | Act 372/2011 Sb. (sec. 72(1)(b) & Annex 1 item 2, 73(8), 77a); published on NZIP 2521 under CC BY 4.0 (cite Davidová H. et al., ISSN 2695-0340)                                                                                 | **CC BY 4.0**                                                                   |
| UZIS `NR-04-40` & `NR-04-30` (NRHZS)                | Act 372/2011 Sb. (sec. 70, 73(8), 73a, 77a); published in NKOD / NZIP 1952 (`NR-04-40`, Kyseľová A. et al.) & NZIP 2216 (`NR-04-30`, Vysoudil M. et al.) under CC BY 4.0                                                        | **CC BY 4.0 (NKOD / NZIP)**                                                     |
| UZIS `NR-23-01` (NRIP) & `NR-04-09` (NRHZS)         | Act 372/2011 Sb. (sec. 70, 73(8), 73a, 77a); published on NZIP 2225 (`NR-23-01`) & NZIP 1752 (`NR-04-09`), Kyseľová A. et al., under CC BY 4.0                                                                                  | **CC BY 4.0 (NKOD / NZIP)**                                                     |
| VZP CR `PZT` Group 05                               | Statutory Seznam ZP by SUKL (Act 48/1997 Sb. sec. 39t(1)) + standalone Act 288/2025 Sb.; VZP PZT public-institution catalog (Act 106/1999 sec. 2(1); Act 121/2000 sec. 3(a), 88-94)                                             | **Public operational catalog** (never claim DB copyright over raw tariff facts) |

Keep `sources.json`, `data/processed/provenance.json`, `LEGAL.md`, `DATA_CARD.md`, and `SOURCES.md` 100% consistent on these exact terms.

## 2. Dual repository licensing & provenance

- **Code (`src/`, `scripts/`, `tests/`, `examples/`, `docs/`):** MIT (`LICENSE`).
- **Authorial docs, reports, charts, schemas & added classifications (`reports/*`, `visualizations/*`, added layers in `data/*`):** CC BY 4.0 (`data/LICENSE.md`, `CITATION.cff` with `license: CC-BY-4.0`, `.zenodo.json` with lowercase `license: "cc-by-4.0"` and `upload_type: dataset`), while raw free-access UZIS statistics and official VZP/SUKL tariff facts remain free of extra copyright stacking (CSVW `dc:license`, Parquet `license`, and DCAT-AP-CZ align via `datasetLicenseUri`). Keep ONLY one root `LICENSE` file (pure MIT text) so GitHub renders a single clean `License` tab with exact MIT detection.
- Every published dataset JSON must carry `generatedAt` and a direct allowlisted HTTPS `source` URL matching `sources.json`.

## 3. Zero PII & `< 5` statistical disclosure control (SDC)

1. **Raw microdata boundary:** `NR-18-01` contains anonymized patient-year microdata. Raw files and SQLite belong strictly in `.local/` (gitignored), never committed to Git.
2. **Primary, complementary & nested suppression (`1–4`):** in all custom aggregations built from `NR-18-01`, `NR-05-01`, `NR-04-40`, `NR-23-01` and `NR-04-09` (`t1d-ndr-trends`, `t1d-ndr-by-region`, `t1d-ndr-by-district`, `t1d-ndr-transition`, `t1d-ndr-transition-cohort`, `t1d-ndr-age-sex-tech`, `t1d-ndr-pediatric-age-bands`, `t1d-ndr-onset-adoption`, `t1d-ndr-onset-by-age`, `t1d-ndr-trends-by-sex`, `t1d-ndr-by-region-sex`, `t1d-ndr-onset-adoption-by-sex`, `t1d-hospitalizations-e10`, `t1d-hospitalizations-by-region`, `t1d-hospitalizations-by-age`, `t1d-hospitalizations-e10-subcodes`, `t1d-hospitalizations-intensive-care`, `t1d-hospitalizations-length-of-stay`; in the last two also the bed days of groups with `1–4` cases), replace counts `1..4`, complements (`total - count` in `1..4`), implied `other = total - urgent - planned` and `unknown_sex = total - male - female`, nested-cohort differences `1..4`, and dual-sensor / AID overlaps `1..4` with `null`. In `t1d-ndr-transition`, null `care_gap_pct` whenever `deathsSmall || gapSmall` (blocks death back-solving) and enforce sibling-sex secondary suppression across `eligible_next_year`, `care_gap_next_year`, `care_gap_pct`, and `sensor_dropped_next_year_pct`.
3. **Opaque public suppression flags & cross-table sync (`src/sdc.ts`, `src/uzis-ndr-demographics.ts`, `src/uzis-ndr-onset.ts`):** keep public `suppression_flag` strictly opaque (`none` / `partial` / `primary`; NEVER distinguish primary vs. secondary cells publicly in tables OR prose), enforce within-row residuals (`any_sensor - cgm`, `any_sensor - fgm`, `any_sensor - pump_and_cgm`), keep secondary age-band suppression inside nested trend partitions (`{20-29, 30-39}`, `{40-49, 50-59, 60+}`, `{0-19..30-39}`, all 6), and run `syncDistrictSecondaryWithRegions`.
4. **GDPR metadata parity for `t1d-clinics-sites`:** keep `src/schemas-insulins-clinics.ts`, `data/dcat/t1d-clinics-sites.jsonld`, `LEGAL.md`, `DATA_CARD.md`, and Excel cover sheet 100% aligned on legal-entity filtering, mobile-phone normalization (`sanitizeInstitutionalPhone` strips all spacing/prefix variants), and transparent `obsahuje-osobni-udaje/` declaration under GDPR Art. 6(1)(f) & CJEU _Schecke_ (covering legal entities bearing founder names or historical `Dr.` titles).
5. **Human-readable suppression labels in reports & web UI:** in `reports/` and `docs/`, display opaque labels (`skryto (ochrana soukromí)` / `suppressed (privacy)`); NEVER print `(< 5)` on every suppressed cell because complementary and secondary suppression also hide high-adoption cells (`total - count` in `1..4`), and NEVER hardcode false bounds like `> 98 %` on small districts (`n = 34–134`). Never overclaim absolute zero re-identification risk (`GDPR Recital 26` risk-based wording).
6. **Pre-aggregated UZIS `NR-04-*` tables and the one exemption from `< 5`:** only six pass-through tables keep UZIS's own published granularity including cells of `1–4` (`t1d-devices-e10`, `t1d-devices-by-age`, `t1d-devices-quarterly`, `t1d-insulins-e10`, `t1d-insulins-by-age`, `t1d-insulins-products-by-age`, from `NR-04-82` / `NR-04-80`); whether that exemption stays is the owner's decision, so never widen it and never describe suppression as applied "always" or "everywhere". Every other table with person or case counts hides `1–4`: `t1d-procedures-e10` and `t1d-procedures-by-specialty` (since PR #220) and all columns of `t1d-diabetes-types-overview` (outpatient columns from `NR-04-77` and hospitalization columns from `NR-05-01`, since PR #223; do not call it a "mixed" table any more). `tests/sdc/sdc-all-tables.test.ts` names the exempt tables and fails on a `1–4` count anywhere else. Replace natural-person supplier names in VZP OHL (`ACADEMIC_TITLE_RE`) with their official `VYR` code so published tables remain free of natural-person names.
7. **Disclaimer, privacy wording & zero personal email:** always state clearly in user-facing entry points (`README.md`, `README.en.md`, `LEGAL.md`, `DATA_CARD.md`, `docs/index.html`, `reports/cz-t1d-overview.md`) that `t1d-cz-data` is an independent open project (not official ÚZIS/VZP output), provided as-is without a 100% accuracy guarantee, and never replaces medical or reimbursement advice. Use legally exact `"No directly identifiable personal data is published"` / `"Bez přímých osobních údajů"` (never absolutist `"Zero personal data"`). Never commit any personal email address or email links anywhere in the repository (route private reports to GitHub Security Advisories and public feedback to Issues/Discussions; enforced by `tests/quality/editorial-quality.test.ts`). Never publish clinic rankings, doctor ratings, or medical/dosing advice.
8. **Read-only MCP server privacy & safety boundaries (`src/mcp-*.ts`, `workers/mcp/index.ts`):** keep the MCP server stateless with zero authentication, zero query logging, and zero PII exposure. Preserve opaque public `suppression_flag` via `sanitizeSuppressionFlag` (masking legacy `"secondary"` to `"primary"`), exclude natural-person clinic records in `t1d_find_clinics` while reporting aggregate excluded counts separately, and enforce non-negotiable zero-fabrication, zero-medical/dosing-advice, and zero-product/clinic-ranking rules in `MCP_SERVER_INSTRUCTIONS` and per-tool `caveats`.

## Verification loop

Run before committing any data or legal change:

```bash
node --test tests/quality/data-quality.test.ts tests/quality/links-and-provenance.test.ts
```

## Related skills

- Register cohort and coding rules: load `t1d-cz-registers`.
- HTTPS allowlist and CI hardening: load `t1d-cz-pipeline-security`.
