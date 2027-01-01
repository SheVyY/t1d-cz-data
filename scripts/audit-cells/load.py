"""Loads the raw files into DuckDB. Only rows that some check needs are kept."""
import csv
import io
import json
import shutil
import zipfile
from concurrent.futures import ThreadPoolExecutor

CSV = "read_csv('{}',header=true,all_varchar=true,delim=',',quote='\"',escape='\"')"
DIABETES = "'^(E1[0-4]|O24|P70)'"

TABLES = [
    ("ndr", "uzis-nr-18-01.csv.gz", "true"),
    ("h0501", "uzis-nr-05-01.csv.gz", f"regexp_matches(zdg,{DIABETES})"),
    ("h0440", "uzis-nr-04-40.csv.gz", "regexp_matches(zdg,'^(E10|O24)')"),
    ("h2301", "uzis-nr-23-01.csv.gz", "ZDG like 'E10%'"),
    ("h0409", "uzis-nr-04-09.csv.gz", "zdg like 'E10%'"),
    ("h0438", "uzis-nr-04-38.csv.gz", "diagnoza like 'E10%'"),
    ("p77", "uzis-nr-04-77.csv.gz", f"regexp_matches(diagnoza,{DIABETES})"),
    ("p78", "uzis-nr-04-78.csv.gz", "diagnoza='E10'"),
    ("s79", "uzis-nr-04-79.csv", "diagnoza='E10'"),
    ("s79b", "uzis-nr-04-79-2020.csv.gz", "zdg='E10'"),
    ("s79c", "uzis-nr-04-79-2010-2019.csv.gz", "zdg='E10'"),
    ("d30", "uzis-nr-04-30.csv.gz", "typ in('5','05')"),
    ("i28", "uzis-nr-04-28.csv.gz", "ATC like 'A10A%' or ATC like 'H04AA01%'"),
    ("d46", "uzis-nr-04-46.csv.gz", "true"),
    ("d68", "uzis-nr-04-68.csv.gz", "diagnoza_polozky like 'E10%' or diagnoza_dokladu like 'E10%'"),
    ("d82", "uzis-nr-04-82.csv.gz", "true"),
    ("d82b", "uzis-nr-04-82-2024.csv.gz", "true"),
    ("i80", "uzis-nr-04-80.csv.gz", "ATC like 'A10A%' or ATC like 'H04AA%'"),
    ("i80b", "uzis-nr-04-80-2024.csv.gz", "ATC like 'A10A%' or ATC like 'H04AA%'"),
    ("oby", "csu-oby02d.csv", "\"UZ01234596D\" like 'CZ%'"),
    ("life", "csu-oby04bcr.csv", "true"),
    ("causes", "csu-oby04pric05.csv", "regexp_matches(PRICSMRTE,'^E1[0-4]$')"),
    ("prov", "uzis-nr-01-06.csv", "true"),
    ("prov26", "uzis-nr-01-06-2026.csv", "true"),
    ("prov25", "uzis-nr-01-06-2025.csv", "true"),
]


def load_uzis_csu(con, raw):
    for name, file, where in TABLES:
        path = str(raw / file).replace("'", "''")
        con.execute(f"create table {name} as select * from {CSV.format(path)} where {where}")
        if not con.execute(f"select count(*) from {name}").fetchone()[0]:
            raise SystemExit(f"audit-cells: {file} has no usable rows")


def load_sukl_year(con, path, tmp):
    """Unpacked, all years take gigabytes, so each CSV is deleted as soon as it is read."""
    with zipfile.ZipFile(path) as z:
        for i, name in enumerate(n for n in z.namelist() if n.lower().endswith(".csv")):
            target = tmp / f"{path.stem}-{i}.csv"
            with z.open(name) as src, open(target, "wb") as dst:
                shutil.copyfileobj(src, dst, 1 << 22)
            con.execute(
                "insert into er select ROK,MESIC,KOD_SUKL,NAZEV,FORMA,OKRES_KOD,OKRES_NAZEV,"
                "sum(replace(MNOZSTVI,',','.')::decimal(18,3)) "
                f"from read_csv('{target}',all_varchar=true,header=true) group by all"
            )
            target.unlink()


def load_all(con, raw, tmp):
    """The two source groups do not touch each other, so they load side by side."""
    con.execute("""create table er(ROK varchar,MESIC varchar,KOD_SUKL varchar,NAZEV varchar,FORMA varchar,
      OKRES_KOD varchar,OKRES_NAZEV varchar,q decimal(38,3))""")
    archives = sorted(raw.glob("sukl-erecept-vydej-*.zip"))
    if not archives:
        raise SystemExit("audit-cells: no SÚKL dispensing archives")
    with ThreadPoolExecutor(4) as pool:
        jobs = [pool.submit(load_uzis_csu, con.cursor(), raw)]
        jobs += [pool.submit(load_sukl_year, con.cursor(), p, tmp) for p in archives]
        for job in jobs:
            job.result()


def read_dlp(raw):
    with zipfile.ZipFile(raw / "sukl-dlp.zip") as z:
        name = next(n for n in z.namelist() if n.endswith("dlp_lecivepripravky.csv"))
        with z.open(name) as f:
            return list(csv.DictReader(io.TextIOWrapper(f, encoding="cp1250"), delimiter=";"))


def load_categories(con, rules):
    """`listed` marks codes of the VZP diabetes group; others are classified by their name only."""
    codes = set()
    for t in ("d30", "d46", "d68"):
        codes |= {r[0] for r in con.execute(f"select distinct lpad(kod,7,'0') from {t}").fetchall()}
    rows = []
    for k in sorted(codes):
        listed = k in rules["catalogue"]
        rows.append((k, rules["catalogue"][k] if listed else rules["byName"].get(k, rules["unnamed"]), listed))
    con.execute("create table cat(kod varchar,category varchar,listed boolean)")
    con.executemany("insert into cat values(?,?,?)", rows)


def load_rules(path):
    return json.loads(path.read_text())
