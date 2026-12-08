// The v1.x contract with downstream readers (#218), written once: every file, header key and
// field the website Život s jedničkou reads (its scripts/sync-open-data*.ts and
// src/lib/devices/dataset-vzp.ts), with the type and nullability it relies on, plus the row sets
// it looks up by value. tests/contracts-website.test.ts checks every row against this spec and
// holds the list in CONTRIBUTING.md to it, so the document cannot drift from the test.
import { CONTRACT_NDR } from "./contract-spec-ndr.ts";
import { CONTRACT_OTHER } from "./contract-spec-other.ts";
import {
  isRow,
  typeProblem,
  type FileContract,
  type HeaderType,
  type Published,
  type Row,
} from "./contract-spec-types.ts";

export type {
  Field,
  FieldType,
  FileContract,
  HeaderType,
  Published,
  Requirement,
  Row,
} from "./contract-spec-types.ts";

export const CONTRACT: readonly FileContract[] = [...CONTRACT_NDR, ...CONTRACT_OTHER];

/** The clinic rule is code, not a table: the website reads it out of src/clinics.ts by regex. */
export const CLINICS_SOURCE_CS =
  "`src/clinics.ts`: exportované konstanty `ALLOWED_FACILITY_TYPES` (zápis `new Set([...])` s řetězci v uvozovkách) a `NOT_A_CLINIC_HARD` (regulární výraz na jednom řádku, bez příznaků a bez `|` uvnitř závorek, protože web pravidlo čte ze zdrojového kódu a dělí je podle `|`). Změnu filtru vždy provádějte nejdřív zde a poznamenejte ji v changelogu.";

function headerProblem(value: unknown, type: HeaderType): string | null {
  if (value === undefined || value === null) return "is missing";
  const ok =
    type === "array"
      ? Array.isArray(value)
      : type === "object"
        ? typeof value === "object" && !Array.isArray(value)
        : type === "integer"
          ? Number.isInteger(value)
          : type === "timestamp"
            ? typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value)
            : type === "url"
              ? typeof value === "string" && value.startsWith("https://")
              : typeof value === "string" && value !== "";
  return ok ? null : `is not ${type}`;
}

/** Every way one published file breaks its contract: "<file> row <n> field <name>: <what>". */
export function contractProblems(
  contract: FileContract,
  file: Published,
  read: (name: string) => Published
): string[] {
  const problems: string[] = [];
  for (const [key, type] of Object.entries(contract.header ?? {})) {
    const value = key
      .split(".")
      .reduce<unknown>((at, part) => (at as Row | undefined)?.[part], file);
    const problem = headerProblem(value, type);
    if (problem) problems.push(`${contract.file} header ${key}: ${problem}`);
  }
  if (!contract.fields) return problems;
  if (!Array.isArray(file.rows)) return [...problems, `${contract.file}: rows is missing`];
  file.rows.forEach((row, index) => {
    const picked = contract.subset && isRow(row, contract.subset.where);
    const fields = { ...contract.fields, ...(picked ? contract.subset!.fields : {}) };
    for (const [name, field] of Object.entries(fields)) {
      const problem = typeProblem(row[name], field);
      if (problem) problems.push(`${contract.file} row ${index} field ${name}: ${problem}`);
    }
  });
  for (const rule of contract.requires ?? []) {
    let problem: string | null;
    try {
      problem = rule.problem(file, read);
    } catch (error) {
      problem = `rule could not be evaluated (${(error as Error).message})`;
    }
    if (problem) problems.push(`${contract.file}: ${problem} [${rule.cs}]`);
  }
  return problems;
}

/** The contract as the bullet list of CONTRIBUTING.md, one bullet per file. */
export function renderContractListCs(): string {
  const code = (text: string) => `\`${text}\``;
  const bullets = CONTRACT.map((contract) => {
    const parts: string[] = [];
    const header = Object.keys(contract.header ?? {});
    if (header.length > 0) parts.push(`záhlaví ${header.map(code).join(", ")}`);
    const fields = Object.entries(contract.fields ?? {});
    if (fields.length > 0)
      parts.push(`pole ${fields.map(([name, type]) => code(`${name}: ${type}`)).join(", ")}`);
    for (const rule of contract.requires ?? []) parts.push(rule.cs);
    return `- \`data/processed/${contract.file}.json\`: ${parts.join("; ")}.`;
  });
  return [...bullets, `- ${CLINICS_SOURCE_CS}`].join("\n");
}
