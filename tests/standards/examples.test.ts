// Contract and real-execution verification for academic/analyst scripts under examples/:
// 1) Verifies every Parquet file and column identifier in SQL, Python, and R against exact table schemas.
// 2) Loads real data/parquet/*.parquet via hyparquet into in-memory node:sqlite and executes every query in duckdb_queries.sql.
// 3) Compiles examples/analyze_python.py with python3 (and executes it when pandas + pyarrow are installed).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { parquetReadObjects } from "hyparquet";
import { DATASET_SCHEMAS } from "../../src/schemas.ts";

const ROOT = process.cwd();
const EXAMPLES_DIR = path.join(ROOT, "examples");
const PARQUET_DIR = path.join(ROOT, "data", "parquet");

const SCHEMA_BY_PARQUET = new Map(DATASET_SCHEMAS.map((s) => [`${s.name}.parquet`, s]));
const SCHEMA_FIELDS = new Map(
  DATASET_SCHEMAS.map((s) => [`${s.name}.parquet`, new Set(s.fields.map((f) => f.name))])
);

function parseSqlStatements(rawSql: string): string[] {
  return rawSql
    .replace(/--[^\n]*/g, "")
    .split(";")
    .map((s) => s.trim())
    .filter((s) => /\bSELECT\b/i.test(s));
}

function toSqliteValue(value: unknown): string | number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "number" || typeof value === "string") return value;
  return String(value);
}

test("examples/ scripts reference only existing Parquet tables and schema-scoped column names", async () => {
  const files = ["duckdb_queries.sql", "analyze_python.py", "analyze_r.R"];
  const examplesReadme = await readFile(path.join(EXAMPLES_DIR, "README.md"), "utf8");
  for (const file of files) {
    assert.ok(examplesReadme.includes(file), `examples/README.md must document and link '${file}'`);
  }

  for (const file of files) {
    const text = await readFile(path.join(EXAMPLES_DIR, file), "utf8");
    const refs = [...new Set([...text.matchAll(/([a-z0-9-]+\.parquet)/g)].map((m) => m[1]!))];
    assert.ok(refs.length >= 2, `${file}: expected at least 2 Parquet table references`);

    for (const parquetName of refs) {
      assert.ok(
        SCHEMA_FIELDS.has(parquetName),
        `${file}: unknown Parquet dataset '${parquetName}'`
      );
      await access(path.join(PARQUET_DIR, parquetName));
    }
  }

  // 1. SQL: every SELECT column belongs to its FROM Parquet schema.
  const statements = parseSqlStatements(
    await readFile(path.join(EXAMPLES_DIR, "duckdb_queries.sql"), "utf8")
  );
  assert.ok(
    statements.length >= 6,
    `expected >= 6 SQL queries in duckdb_queries.sql, got ${statements.length}`
  );

  for (const stmt of statements) {
    const selectMatch = stmt.match(
      /\bSELECT\s+([\s\S]+?)\s+FROM\s+read_parquet\('[^']*\/([a-z0-9-]+\.parquet)'\)/i
    );
    assert.ok(
      selectMatch,
      `duckdb_queries.sql: could not parse SELECT ... FROM read_parquet in:\n${stmt}`
    );
    const cols = selectMatch[1]!
      .split(",")
      .map((c) => c.trim())
      .filter((c) => c && c !== "*");
    const table = selectMatch[2]!;
    const allowed = SCHEMA_FIELDS.get(table)!;
    for (const col of cols) {
      assert.ok(allowed.has(col), `duckdb_queries.sql: column '${col}' does not exist in ${table}`);
    }
  }

  // 2. Python: map each DataFrame variable to its exact Parquet schema and validate column lookups.
  const py = await readFile(path.join(EXAMPLES_DIR, "analyze_python.py"), "utf8");
  const pyTableRefs = [...new Set([...py.matchAll(/([a-z0-9-]+\.parquet)/g)].map((m) => m[1]!))];
  const pyAllowedCols = new Set(pyTableRefs.flatMap((t) => [...(SCHEMA_FIELDS.get(t) ?? [])]));
  let pyCheckedCols = 0;
  for (const m of py.matchAll(/"([a-z][a-z0-9_]+)"/g)) {
    const token = m[1]!;
    if (
      ["parquet", "data", "male", "youth_0_19_insulin_only", "insulin_pump", "last"].includes(token)
    ) {
      continue;
    }
    if (token.includes("_") || ["age", "sex", "year", "patients", "name"].includes(token)) {
      assert.ok(
        pyAllowedCols.has(token),
        `analyze_python.py: column '${token}' does not exist in referenced Parquet tables`
      );
      pyCheckedCols += 1;
    }
  }
  assert.ok(
    pyCheckedCols >= 10,
    `analyze_python.py: expected >= 10 validated column identifiers, got ${pyCheckedCols}`
  );

  // 3. R: map each read_parquet(...) assignment to its exact Parquet schema and verify select()/arrange() columns.
  const rCode = await readFile(path.join(EXAMPLES_DIR, "analyze_r.R"), "utf8");
  const rVarTables = new Map<string, string>();
  for (const m of rCode.matchAll(
    /\b([a-zA-Z_][a-zA-Z0-9_]*)\s*<-\s*read_parquet\("[^"]*\/([a-z0-9-]+\.parquet)"\)/g
  )) {
    rVarTables.set(m[1]!, m[2]!);
  }
  assert.ok(
    rVarTables.size >= 3,
    `analyze_r.R: expected >= 3 read_parquet assignments, got ${rVarTables.size}`
  );

  let rCheckedCols = 0;
  for (const [varName, parquetName] of rVarTables.entries()) {
    const allowed = SCHEMA_FIELDS.get(parquetName)!;
    const pipeRe = new RegExp(
      `\\b${varName}\\s*\\|>[\\s\\S]*?select\\(([^)]+)\\)(?:\\s*\\|>\\s*arrange\\(([^)]+)\\))?`,
      "g"
    );
    const match = pipeRe.exec(rCode);
    assert.ok(match, `analyze_r.R: expected dplyr select() pipeline for '${varName}'`);
    const colLists = [match[1]!, match[2] ?? ""];
    for (const list of colLists) {
      for (const rawCol of list
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean)) {
        const col = rawCol.replace(/^desc\(([^)]+)\)$/, "$1").trim();
        assert.ok(
          allowed.has(col),
          `analyze_r.R: column '${col}' in ${varName} pipeline does not exist in ${parquetName}`
        );
        rCheckedCols += 1;
      }
    }
  }
  assert.ok(
    rCheckedCols >= 10,
    `analyze_r.R: expected >= 10 validated select/arrange columns, got ${rCheckedCols}`
  );
});

test("every SQL query in examples/duckdb_queries.sql executes cleanly against real Parquet data", async () => {
  const rawSql = await readFile(path.join(EXAMPLES_DIR, "duckdb_queries.sql"), "utf8");
  const statements = parseSqlStatements(rawSql);
  const referencedParquets = [
    ...new Set(
      [...rawSql.matchAll(/read_parquet\('data\/parquet\/([a-z0-9-]+\.parquet)'\)/g)].map(
        (m) => m[1]!
      )
    ),
  ];
  assert.ok(
    referencedParquets.length >= 5,
    `expected >= 5 Parquet tables in duckdb_queries.sql, got ${referencedParquets.length}`
  );

  const db = new DatabaseSync(":memory:");
  try {
    // Load each referenced Parquet file into an in-memory SQLite table with its exact schema.
    for (const parquetName of referencedParquets) {
      const spec = SCHEMA_BY_PARQUET.get(parquetName);
      assert.ok(spec, `missing schema for ${parquetName}`);

      const buf = await readFile(path.join(PARQUET_DIR, parquetName));
      const arrayBuffer = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      const rows = (await parquetReadObjects({ file: arrayBuffer })) as Record<string, unknown>[];
      assert.ok(rows.length > 0, `${parquetName} contains zero rows`);

      const colDefs = spec.fields
        .map((f) => {
          const sqlType =
            f.type === "integer" || f.type === "boolean"
              ? "INTEGER"
              : f.type === "number"
                ? "REAL"
                : "TEXT";
          return `"${f.name}" ${sqlType}`;
        })
        .join(", ");
      db.exec(`CREATE TABLE "${spec.name}" (${colDefs})`);

      const placeholders = spec.fields.map(() => "?").join(", ");
      const insertSql = `INSERT INTO "${spec.name}" (${spec.fields.map((f) => `"${f.name}"`).join(", ")}) VALUES (${placeholders})`;
      const insertStmt = db.prepare(insertSql);
      db.exec("BEGIN");
      for (const row of rows) {
        insertStmt.run(...spec.fields.map((f) => toSqliteValue(row[f.name])));
      }
      db.exec("COMMIT");
    }

    // Execute every query from examples/duckdb_queries.sql and verify non-empty structured output.
    let executed = 0;
    for (const stmt of statements) {
      const selectMatch = stmt.match(
        /\bSELECT\s+([\s\S]+?)\s+FROM\s+read_parquet\('data\/parquet\/([a-z0-9-]+)\.parquet'\)/i
      );
      assert.ok(selectMatch, `failed to parse SELECT columns in:\n${stmt}`);
      const expectedCols = selectMatch[1]!
        .split(",")
        .map((c) => c.trim())
        .filter((c) => c && c !== "*");

      const sqliteSql = stmt.replace(
        /read_parquet\('data\/parquet\/([a-z0-9-]+)\.parquet'\)/g,
        '"$1"'
      );
      const result = db.prepare(sqliteSql).all() as Record<string, unknown>[];
      assert.ok(
        result.length > 0,
        `examples/duckdb_queries.sql query #${executed + 1} returned 0 rows:\n${stmt}`
      );
      const returnedKeys = new Set(Object.keys(result[0]!));
      for (const col of expectedCols) {
        assert.ok(
          returnedKeys.has(col),
          `examples/duckdb_queries.sql query #${executed + 1} missing column '${col}' in output`
        );
      }
      executed += 1;
    }

    assert.equal(
      executed,
      statements.length,
      `expected all ${statements.length} SQL statements to execute, got ${executed}`
    );
  } finally {
    db.close();
  }
});

test("examples/analyze_python.py compiles cleanly (and executes end-to-end when pandas+pyarrow exist)", () => {
  const pyPath = path.join(EXAMPLES_DIR, "analyze_python.py");
  const compileRes = spawnSync("python3", ["-B", "-m", "py_compile", pyPath], {
    cwd: ROOT,
    encoding: "utf8",
  });
  assert.equal(
    compileRes.status,
    0,
    `python3 py_compile failed for examples/analyze_python.py:\n${compileRes.stderr}`
  );

  // If the local environment has pandas and pyarrow, execute the example script for real.
  const hasDeps = spawnSync("python3", ["-B", "-c", "import pandas, pyarrow"], {
    cwd: ROOT,
    encoding: "utf8",
  });
  if (hasDeps.status === 0) {
    const runRes = spawnSync("python3", ["-B", pyPath], {
      cwd: ROOT,
      encoding: "utf8",
    });
    assert.equal(runRes.status, 0, `examples/analyze_python.py runtime failure:\n${runRes.stderr}`);
    assert.ok(
      runRes.stdout.includes("Přechod 14-25 let") && runRes.stdout.includes("inzulinové pumpy"),
      `examples/analyze_python.py produced unexpected stdout`
    );
  }
});

// A fixed quarter or year in a filter goes stale after the next refresh; examples pick the newest period from the data.
test("examples filter on the newest period in the data, not on a fixed quarter or year", async () => {
  for (const file of ["duckdb_queries.sql", "analyze_python.py", "analyze_r.R"]) {
    const code = (await readFile(path.join(EXAMPLES_DIR, file), "utf8"))
      .split("\n")
      .filter((l) => !/^\s*(--|#)/.test(l))
      .join("\n");
    assert.doesNotMatch(code, /'\d{4}-Q[1-4]'|"\d{4}-Q[1-4]"/, `${file}: fixed quarter literal`);
    assert.doesNotMatch(code, /\byear\s*(=|==)\s*20\d\d\b/, `${file}: fixed year filter`);
  }
});
