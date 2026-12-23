"""Comparison engine: published cells against values recomputed from raw files.

Every numeric field of every published table must be compared at least once, or be listed in
`EXEMPT` with a reason. A new table or column therefore fails the audit until someone covers it.
"""
import collections
import json
from pathlib import Path

# Rounding of the published value by the kind of field; everything else must match exactly.
TOLERANCE = [
    (("pct_", "rate_", "smr", "cgm_share_", "asr_"), (), 0.00501),
    ((), ("_pct", "_ci_low", "_ci_high", "_per_100k", "_per_1000_ndr", "_esp2013", "_youth"), 0.00501),
    (("mean_", "annual_avg_"), ("_mean_intensive_days", "_mean_stay_days"), 0.0501),
]


def tolerance(field):
    for starts, ends, value in TOLERANCE:
        if field.startswith(starts or ("\0",)) or field.endswith(ends or ("\0",)):
            return value
    return 0.0001


def is_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


class Audit:
    def __init__(self, con, processed, rules):
        self.con, self.processed, self.rules = con, Path(processed), rules
        self.matched = collections.Counter()
        self.hidden = collections.Counter()
        self.failures = collections.defaultdict(list)
        self.unchecked = collections.defaultdict(set)  # table -> row numbers whose source is gone
        self._cache = {}

    def rows(self, table):
        if table not in self._cache:
            self._cache[table] = json.loads((self.processed / f"{table}.json").read_text())["rows"]
        return self._cache[table]

    def tables(self):
        out = []
        for path in sorted(self.processed.glob("*.json")):
            data = json.loads(path.read_text())
            rows = data.get("rows") if isinstance(data, dict) else None
            if isinstance(rows, list) and rows and isinstance(rows[0], dict):
                out.append(path.stem)
        return out

    def fail(self, table, field, key, text):
        self.failures[(table, field)].append(f"{key}: {text}")

    def cell(self, table, field, key, published, expected, tol=None):
        """Compares one cell. A null is a protected or missing cell and is only counted."""
        if published is None:
            self.hidden[(table, field)] += 1
            return
        limit = tolerance(field) if tol is None else tol
        value = 0 if expected is None else float(expected)
        if abs(float(published) - value) <= limit + 1e-9:
            self.matched[(table, field)] += 1
            return
        # A raw count of 1 to 4 must never reach a log, even when the published cell is wrong.
        shown = "<5" if 0 < value < 5 else round(value, 4)
        self.fail(table, field, key, f"published {published}, raw {shown}")

    def same(self, table, field, key, published, expected):
        if published == expected:
            self.matched[(table, field)] += 1
        else:
            self.fail(table, field, key, f"published {published!r}, expected {expected!r}")

    def query(self, table, keys, sql, where=None, tol=None, left_out=None):
        """Compares every non-key column of `sql` with the table.

        `left_out(record)` says which raw groups the table leaves out on purpose. Any other group
        missing from the table is a failure, so a silently dropped row is found too. Columns that
        start with "_" only help `left_out` and are not compared.
        """
        cur = self.con.execute(sql)
        cols = [d[0] for d in cur.description]
        fields = [c for c in cols if c not in keys and not c.startswith("_")]
        raw = {}
        for r in cur.fetchall():
            rec = dict(zip(cols, r))
            raw[tuple(str(rec[k]) for k in keys)] = rec
        seen = set()
        for row in self.rows(table):
            if where and not where(row):
                continue
            key = tuple(str(row[k]) for k in keys)
            if key in seen:
                self.fail(table, "(rows)", key, "duplicate key")
            seen.add(key)
            rec = raw.get(key, {})
            for f in fields:
                if isinstance(rec.get(f), str) or isinstance(row[f], str):
                    self.same(table, f, key, row[f], rec.get(f))
                else:
                    self.cell(table, f, key, row[f], rec.get(f), (tol or {}).get(f))
        missing = [k for k, rec in raw.items() if k not in seen and not (left_out and left_out(rec))]
        if missing:
            self.fail(table, "(rows)", missing[0], f"{len(missing)} raw group(s) not published")

    def ratio(self, table, field, top, bottom, scale=100, where=None):
        """A derived column recomputed from two verified columns of the same row."""
        for i, row in enumerate(self.rows(table)):
            if where and not where(row):
                continue
            value = row[field]
            if value is None:
                self.hidden[(table, field)] += 1
            elif row[top] is None or not row[bottom]:
                self.fail(table, field, i, "derived value shown although its parts are hidden")
            else:
                self.cell(table, field, i, value, scale * row[top] / row[bottom])

    def uncovered(self, exempt):
        """Numeric fields with published values that no check compared."""
        out = []
        for table in self.tables():
            rows = self.rows(table)
            for field in dict.fromkeys(k for r in rows for k in r):
                if not any(is_number(r.get(field)) for r in rows):
                    continue
                key = (table, field)
                if not self.matched[key] and key not in self.failures:
                    if field not in exempt.get("*", {}) and field not in exempt.get(table, {}):
                        out.append(f"{table}.{field}")
        return out
