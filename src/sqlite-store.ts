// Local SQLite persistence via Node 26 built-in node:sqlite driven directly by DATASET_SCHEMAS
// (for ad-hoc SQL exploration; gitignored under .local/).
import { rename, unlink } from "node:fs/promises";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { DATASET_SCHEMAS, type FieldSpec } from "./schemas.ts";

function sqliteType(f: FieldSpec): string {
  if (f.type === "integer" || f.type === "boolean") return "INTEGER";
  if (f.type === "number") return "REAL";
  return "TEXT";
}

function toSqliteValue(f: FieldSpec, raw: unknown): SQLInputValue {
  if (raw === null || raw === undefined) return null;
  if (f.type === "boolean") return raw ? 1 : 0;
  if (f.type === "integer") return Math.trunc(Number(raw));
  if (f.type === "number") return Number(raw);
  return String(raw);
}

/**
 * Atomically writes all registered datasets from `DATASET_SCHEMAS` into a local SQLite database
 * using schema-driven DDL and prepared plain `INSERT` statements: a duplicate key throws (#233).
 */
export async function writeLocalSqlite(
  sqlitePath: string,
  tablesByDatasetName: Readonly<Record<string, readonly Record<string, unknown>[]>>
): Promise<void> {
  const tmpPath = `${sqlitePath}.${process.pid}.tmp`;
  await unlink(tmpPath).catch(() => {});
  const db = new DatabaseSync(tmpPath);
  let committed = false;
  try {
    db.exec("BEGIN");
    for (const spec of DATASET_SCHEMAS) {
      const tableName = spec.name.replaceAll("-", "_");
      const colDefs = spec.fields.map(
        (f) => `"${f.name}" ${sqliteType(f)}${f.nullable ? "" : " NOT NULL"}`
      );
      const pk = spec.primaryKey.map((c) => `"${c}"`).join(", ");
      db.exec(`CREATE TABLE "${tableName}" (${colDefs.join(", ")}, PRIMARY KEY (${pk}));`);

      const rows = tablesByDatasetName[spec.name] ?? [];
      if (rows.length === 0) continue;
      const placeholders = spec.fields.map(() => "?").join(",");
      const stmt = db.prepare(`INSERT INTO "${tableName}" VALUES (${placeholders})`);
      for (const row of rows) {
        stmt.run(...spec.fields.map((f) => toSqliteValue(f, row[f.name])));
      }
    }
    db.exec("COMMIT");
    committed = true;
  } finally {
    if (!committed) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // Ignore rollback failure when transaction has not started.
      }
    }
    db.close();
  }
  await rename(tmpPath, sqlitePath);
}
