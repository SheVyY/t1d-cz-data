// Types and shared constants of the dataset schema registry.
// A leaf module, so the domain schema files and schemas.ts import it without cycles.

export type FieldType = "string" | "integer" | "number" | "boolean" | "date";

export type MissingValueSemantics =
  | "none"
  | "sdc_under_5"
  | "not_applicable"
  | "upstream_missing"
  | "not_yet_observable"
  | "sdc_under_5_or_not_yet_observable"
  | "sdc_under_5_or_not_applicable";

export type FieldSpec = {
  name: string;
  type: FieldType;
  descriptionCs: string;
  descriptionEn?: string;
  nullable?: boolean;
  unit?: string;
  missingSemantics?: MissingValueSemantics;
};

export type ForeignKeySpec = {
  fields: string[];
  reference: {
    resource: string;
    fields: string[];
  };
};

export type DatasetSpec = {
  name: string;
  excelSheetName: string; // max 31 chars for Excel compatibility
  titleCs: string;
  titleEn: string;
  descriptionCs: string;
  descriptionEn: string;
  methodologyNoteCs: string;
  sourceIds: string[];
  primaryKey: string[];
  foreignKeys?: ForeignKeySpec[];
  fields: FieldSpec[];
};

export const REPO_URL = "https://github.com/SheVyY/t1d-cz-data";
export const LICENSE_CC_BY_4 = "https://creativecommons.org/licenses/by/4.0/";
