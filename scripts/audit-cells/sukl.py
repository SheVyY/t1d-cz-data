"""SÚKL eRecept dispensing of insulin and glucagon by region."""
import collections

import load


def group_of(atc):
    if atc.startswith("A10AE5"):
        return "basal_glp1_combo"
    return {"A10AB": "fast_acting", "A10AC": "intermediate", "A10AD": "premixed", "A10AE": "long_acting"}.get(atc[:5], "other")


def classify(con, dlp):
    """Class of each dispensed product: by its code, or by its name when every match agrees."""
    by_code, by_name = {}, collections.defaultdict(lambda: (set(), set(), set()))
    for r in dlp:
        facts = tuple(r[c].strip() for c in ("ATC_WHO", "OBAL", "CESTA"))
        by_code[r["KOD_SUKL"].strip().zfill(7)] = facts
        for known, value in zip(by_name[r["NAZEV"].strip()], facts):
            if value:
                known.add(value)
    rows = []
    for code, name, form in con.execute("select distinct KOD_SUKL,NAZEV,FORMA from er").fetchall():
        facts = by_code.get((code or "").strip().zfill(7))
        if facts is None and (name or "").strip() in by_name:
            facts = tuple(min(s) if len(s) == 1 else "" for s in by_name[(name or "").strip()])
        if facts is None:
            continue
        atc, pack, route = facts
        if atc.startswith("A10A"):
            pack = pack or ((form or "").split() or [""])[-1]
            rows.append((code, name, form, group_of(atc), {"PEP": "pen", "ZVL": "cartridge", "VIA": "vial"}.get(pack, "other")))
        elif atc.startswith("H04AA"):
            rows.append((code, name, form, "glucagon", "nasal" if route == "NAS" else "injection"))
    con.execute("create table product(k varchar,n varchar,f varchar,g varchar,ct varchar)")
    con.executemany("insert into product values(?,?,?,?,?)", rows)


def run(a, raw):
    classify(a.con, load.read_dlp(raw))
    a.con.execute("""create table given as select ROK::int y,MESIC::int m,g,ct,q,
      case when coalesce(OKRES_KOD,'')='' then null
       when OKRES_NAZEV like 'Praha%' and OKRES_NAZEV not in('Praha-východ','Praha-západ') then 'CZ010'
       else coalesce(dn.r,'?'||OKRES_NAZEV) end r
      from er join product on k is not distinct from KOD_SUKL and n is not distinct from NAZEV
       and f is not distinct from FORMA
      left join (select distinct "Všechna území" nm,UZ01234596D[1:5] r from oby where length(UZ01234596D)=6) dn
       on dn.nm=OKRES_NAZEV""")
    for (place,) in a.con.execute("select distinct r from given where r like '?%'").fetchall():
        a.fail("sukl-insulin-dispensing-by-region", "region_code", place, "district name not in the ČSÚ list")
    # The country total also holds packages whose district is not known.
    rows = "(select *,'CZ' rr from given union all select *,r from given where r is not null)"
    tol = {"packages": 0.501}
    a.query("sukl-insulin-dispensing-by-region", ["year", "month", "insulin_group", "container", "region_code"],
            f"""select y as year,m as month,g insulin_group,ct container,rr region_code,sum(q)::double packages
            from {rows} where g<>'glucagon' group by all""", tol=tol)
    a.query("sukl-glucagon-dispensing-by-region", ["year", "form", "region_code"],
            f"""select y as year,ct form,rr region_code,sum(q)::double packages from {rows} where g='glucagon' group by all""", tol=tol)
    # Mid-year population of the same year, empty for a year ČSÚ has not published. Checked row by row,
    # because a published row with zero packages has no row in the raw file.
    pop = {(y, r): n for y, r, n in a.con.execute("""select CasRB::int,UZ01234596D,Hodnota::int from oby
      where IndicatorType='9379' and POHL2='0' and VEK5C='VEKC' and coalesce(Hodnota,'')<>''""").fetchall()}
    for table in ("sukl-insulin-dispensing-by-region", "sukl-glucagon-dispensing-by-region"):
        for r in a.rows(table):
            key = (r["year"], r["region_code"])
            a.same(table, "pop_total", key, r["pop_total"], pop.get(key))
    months = dict(a.con.execute("select ROK::int,count(distinct MESIC) from er group by 1").fetchall())
    for r in a.rows("sukl-glucagon-dispensing-by-region"):
        a.cell("sukl-glucagon-dispensing-by-region", "months_covered", r["year"], r["months_covered"], months[r["year"]])
