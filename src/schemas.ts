// Canonical open-data schema registry & metadata builders for:
// - Frictionless Data Package (`data/datapackage.json`)
// - W3C CSV on the Web (`data/processed/*.csv-metadata.json`)
// - Czech NKOD / DIA DCAT-AP-CZ JSON-LD (`data/catalog.dcat.jsonld`)
// - Apache Parquet column specs + Excel workbook sheet specs
//
// The specs live in src/schemas-<domain>.ts; this file joins them in the published table order.

import type { DatasetSpec } from "./schema-types.ts";
import { VZP_CATALOGUE_SCHEMAS } from "./schemas-vzp-catalogue.ts";
import { DEVICE_SCHEMAS } from "./schemas-devices.ts";
import { INSULIN_CLINIC_SCHEMAS } from "./schemas-insulins-clinics.ts";
import { INSULIN_INSURER_SCHEMAS } from "./schemas-insulin-insurers.ts";
import { NDR_PREVALENCE_SCHEMAS } from "./schemas-ndr-prevalence.ts";
import { NDR_COHORT_AGE_SCHEMAS } from "./schemas-ndr-cohort-age.ts";
import { NDR_ONSET_SCHEMAS } from "./schemas-ndr-onset.ts";
import { NDR_THERAPY_SCHEMAS } from "./schemas-ndr-therapy.ts";
import { NDR_BY_SEX_SCHEMAS } from "./schemas-ndr-by-sex.ts";
import { HOSPITALIZATION_SCHEMAS } from "./schemas-hospitalizations.ts";
import { HOSPITAL_CARE_SCHEMAS } from "./schemas-hospital-care.ts";
import { PROCEDURES_OVERVIEW_SCHEMAS } from "./schemas-procedures-overview.ts";
import { STANDARDIZED_RATE_SCHEMAS } from "./schemas-standardized-rates.ts";
import { DEATHS_SCHEMAS } from "./schemas-deaths.ts";
import { SPECIALTY_SCHEMAS } from "./schemas-specialties.ts";
import { DEVICE_PRESCRIBING_SCHEMAS } from "./schemas-device-prescribing.ts";
import { CDS_SUKL_SCHEMAS } from "./schemas-cds-sukl.ts";

export type { DatasetSpec, FieldSpec, FieldType } from "./schema-types.ts";
export { LICENSE_CC_BY_4, REPO_URL } from "./schema-types.ts";

export const DATASET_SCHEMAS: readonly DatasetSpec[] = [
  ...VZP_CATALOGUE_SCHEMAS,
  ...DEVICE_SCHEMAS,
  ...INSULIN_CLINIC_SCHEMAS,
  ...INSULIN_INSURER_SCHEMAS,
  ...NDR_PREVALENCE_SCHEMAS,
  ...NDR_COHORT_AGE_SCHEMAS,
  ...NDR_ONSET_SCHEMAS,
  ...NDR_THERAPY_SCHEMAS,
  ...NDR_BY_SEX_SCHEMAS,
  ...HOSPITALIZATION_SCHEMAS,
  ...HOSPITAL_CARE_SCHEMAS,
  ...PROCEDURES_OVERVIEW_SCHEMAS,
  ...STANDARDIZED_RATE_SCHEMAS,
  ...DEATHS_SCHEMAS,
  ...SPECIALTY_SCHEMAS,
  ...DEVICE_PRESCRIBING_SCHEMAS,
  ...CDS_SUKL_SCHEMAS,
];
