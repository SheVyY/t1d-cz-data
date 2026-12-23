# /// script
# requires-python = ">=3.12"
# dependencies = ["duckdb==2.0.1", "scipy==1.18.1", "numpy==2.5.5", "openpyxl==3.1.5"]
# ///
"""Recomputes every published number from the raw files in a second language and engine.

Why Python and DuckDB: the pipeline is TypeScript, so a bug in its parsing, arithmetic or runtime
cannot repeat itself here. `--self-test` then damages one value in every checked column of a copy
and requires that each of them is found.

    pnpm audit:cells [--self-test] [--raw DIR] [--processed DIR]
"""
import argparse
import json
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import duckdb

sys.dont_write_bytecode = True  # keep the repository clean

import devices
import hospitals
import load
import ndr
import rates
import registers
import sukl
from core import Audit, is_number

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent

# Published numbers that are not recomputed, each with the reason.
EXEMPT = {
    "*": {
        "year": "part of the row key, matched with every compared cell",
        "month": "part of the row key, matched with every compared cell",
        "quarter": "part of the row key, matched with every compared cell",
        "age_group_code": "part of the row key, matched with every compared cell",
        "age_from": "part of the row key, matched with every compared cell",
        "entry_age": "part of the row key, matched with every compared cell",
    },
    "t1d-ndr-device-persistence": {"years_since_start": "part of the row key, matched with every compared cell"},
    "t1d-ndr-transition": {"age": "part of the row key, matched with every compared cell"},
}


def check(con, processed, rules, raw):
    audit = Audit(con, processed, rules)
    # Helper tables are rebuilt by each run, so the self-test starts from the same state.
    con.execute("begin")
    for step in (ndr.run, hospitals.run, devices.run):
        step(audit)
    sukl.run(audit, raw)
    registers.run(audit, raw)
    rates.run(audit)
    con.execute("rollback")
    for name in audit.uncovered(EXEMPT):
        table, field = name.rsplit(".", 1)
        audit.fail(table, field, "coverage", "no check compares this column; add one or an EXEMPT reason")
    return audit


def damage(audit, target):
    """Changes one published value in each compared column; returns the (table, field) pairs."""
    pairs = []
    for table in audit.tables():
        path = target / f"{table}.json"
        data = json.loads(path.read_text())
        rows = data["rows"]
        fields = [f for t, f in audit.matched if t == table]
        for i, field in enumerate(fields):
            usable = [r for i, r in enumerate(rows)
                      if is_number(r.get(field)) and not r.get("_hit") and i not in audit.unchecked[table]]
            if not usable:
                continue
            row = usable[(i * 7) % len(usable)]
            row[field] = row[field] + 1
            row["_hit"] = len(usable) > len(fields)
            pairs.append((table, field))
        for r in rows:
            r.pop("_hit", None)
        path.write_text(json.dumps(data))
    return pairs


def report(audit):
    tables = audit.tables()
    for table in tables:
        ok = sum(n for (t, _), n in audit.matched.items() if t == table)
        hidden = sum(n for (t, _), n in audit.hidden.items() if t == table)
        bad = sum(len(v) for (t, _), v in audit.failures.items() if t == table)
        print(f"{'FAIL' if bad else 'ok':4} {table:44} {ok:7} matched {hidden:6} hidden {bad:5} wrong")
    for (table, field), notes in audit.failures.items():
        print(f"  {table}.{field}: {len(notes)}x, first: {notes[0]}")
    for table, gone in audit.unchecked.items():
        print(f"note {table}: {len(gone)} older rows not compared, their source edition is no longer kept")
    wrong = sum(len(v) for v in audit.failures.values())
    print(f"audit-cells: {len(tables)} tables, {sum(audit.matched.values())} values recomputed, {wrong} wrong")
    return wrong


def main():
    args = argparse.ArgumentParser()
    args.add_argument("--raw", type=Path, default=ROOT / ".local" / "raw")
    args.add_argument("--processed", type=Path, default=ROOT / "data" / "processed")
    args.add_argument("--db", type=Path, help="keep and reuse the loaded raw files; only for work on the checks")
    args.add_argument("--self-test", action="store_true")
    opt = args.parse_args()
    start = time.time()
    with tempfile.TemporaryDirectory(prefix="audit-cells-") as name:
        tmp = Path(name)
        subprocess.run(["node", str(HERE / "shared-rules.ts"), str(opt.raw), str(tmp / "rules.json")], check=True, cwd=ROOT)
        rules = load.load_rules(tmp / "rules.json")
        ready = opt.db is not None and opt.db.exists()
        con = duckdb.connect(str(opt.db or tmp / "raw.duckdb"))
        con.execute("set memory_limit='6GB'")
        if not ready:
            load.load_all(con, opt.raw, tmp)
            load.load_categories(con, rules)
            ndr.prepare(con)
        print(f"raw files loaded in {time.time() - start:.0f} s", flush=True)
        audit = check(con, opt.processed, rules, opt.raw)
        wrong = report(audit)
        missed = []
        if opt.self_test:
            copy = tmp / "damaged"
            shutil.copytree(opt.processed, copy)
            pairs = damage(audit, copy)
            found = check(con, copy, rules, opt.raw).failures
            missed = [f"{t}.{f}" for t, f in pairs if (t, f) not in found]
            print(f"self-test: {len(pairs) - len(missed)} of {len(pairs)} damaged columns found")
            for m in missed:
                print(f"  not found: {m}")
        con.close()
    print(f"finished in {time.time() - start:.0f} s")
    sys.exit(1 if wrong or missed else 0)


if __name__ == "__main__":
    main()
