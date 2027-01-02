// Exports the few classification rules the Python audit cannot derive from raw files: which product
// code is which device category, which care sites count as clinics, and the hand-kept ČDS lists.
// Why shared: they are editorial decisions, not arithmetic. All counting is redone in Python.
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { CDS_CENTRES, CDS_PROVIDER_ICOS } from "../../src/cds-centres.ts";
import { CDS_CENTRE_SITE_MAP, CDS_SPECIALIZED_RECORDS } from "../../src/cds-networks-data.ts";
import { classifyDiabetesDevice } from "../../src/classify.ts";
import { REVIEWED_CLINICS, RUIAN_POSITIONS } from "../../src/clinics-reviewed.ts";
import { ALLOWED_FACILITY_TYPES, NOT_A_CLINIC_HARD } from "../../src/clinics.ts";
import { loadVzpCatalogueWithHistory } from "../../src/vzp.ts";

const [rawDir, outFile] = process.argv.slice(2);
if (!rawDir || !outFile) throw new Error("usage: shared-rules.ts <raw dir> <output file>");

const { vzpByCode, allVzpNames } = await loadVzpCatalogueWithHistory(path.resolve(rawDir));
const rules = {
  catalogue: Object.fromEntries([...vzpByCode].map(([code, row]) => [code, row.category])),
  byName: Object.fromEntries(
    [...allVzpNames].map(([code, row]) => [code, classifyDiabetesDevice(row.name)])
  ),
  unnamed: classifyDiabetesDevice(""),
  centreIcos: [...CDS_PROVIDER_ICOS],
  centres: CDS_CENTRES.map((c) => ({
    group: c.group,
    ico: c.providerIco,
    site: CDS_CENTRE_SITE_MAP[c.slug],
  })),
  networkRecords: CDS_SPECIALIZED_RECORDS,
  clinicTypes: [...ALLOWED_FACILITY_TYPES],
  notAClinic: NOT_A_CLINIC_HARD.source,
  reviewedClinics: [...REVIEWED_CLINICS.keys()],
  positions: Object.fromEntries(RUIAN_POSITIONS),
};
await writeFile(outFile, JSON.stringify(rules));
