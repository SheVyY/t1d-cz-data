"""National Diabetes Register (NR-18-01): all cohort, age, onset, transition and therapy tables."""

from stats import wilson

ATC = "regexp_matches(atc,'(^|,) *({})')"
# WHO classes, with the codes used before 2017 and the fixed combinations.
# A10BD combinations hold metformin except these; the pipeline treats only 09 so, the others do not
# occur in the register yet. If they appear, the numbers differ here and the rule needs a fix.
WITHOUT_METFORMIN = ("01", "04", "06", "09", "12", "19", "21", "24")
METFORMIN = "A10BA|" + "|".join(f"A10BD{i:02}" for i in range(1, 40) if f"{i:02}" not in WITHOUT_METFORMIN)
SGLT2 = "A10BK|A10BX09|A10BX11|A10BX12|A10BD15|A10BD16|A10BD20|A10BD23"
GLP1 = "A10BJ|A10BX04|A10BX07|A10BX10|A10BX16|A10AE5"

SEX = "join sexes s on s.code=0 or s.code=sx"
SENSOR = "cgm or fgm"
COUNTS = """count(*) patients,count(*) filter(ins) with_insulin,count(*) filter(pump) with_pump,
 count(*) filter(cgm) with_cgm,count(*) filter(fgm) with_fgm,count(*) filter(cgm or fgm) with_any_sensor,
 count(*) filter(died) deaths_in_year,count(*) filter(pump and cgm) with_pump_and_cgm,
 100.0*count(*) filter(pump)/count(*) pct_pump,100.0*count(*) filter(cgm or fgm)/count(*) pct_any_sensor,
 100.0*count(*) filter(cgm)/count(*) pct_cgm,100.0*count(*) filter(fgm)/count(*) pct_fgm,
 100.0*count(*) filter(pump and cgm)/count(*) pct_pump_and_cgm"""
COHORTS = """(values ('all_dm'),('youth_0_19'),('youth_0_19_insulin_only'),('insulin_only_0_39'),
 ('insulin_only_all')) c(cohort)"""
IN_COHORT = """(cohort='all_dm' or (cohort='youth_0_19' and a1<=19)
 or (cohort='youth_0_19_insulin_only' and a1<=19 and io)
 or (cohort='insulin_only_0_39' and a1<=39 and io) or (cohort='insulin_only_all' and io))"""

REGION = ["patients", "with_pump", "with_cgm", "with_fgm", "with_any_sensor", "pct_pump", "pct_any_sensor"]
TREND = REGION[:1] + ["with_insulin"] + REGION[1:5] + ["deaths_in_year"] + REGION[5:]
DISTRICT = ["patients", "with_pump", "with_any_sensor", "pct_pump", "pct_any_sensor"]
AGE = ["patients", "with_cgm", "with_fgm", "with_any_sensor", "with_pump", "with_pump_and_cgm",
       "pct_cgm", "pct_fgm", "pct_any_sensor", "pct_pump", "pct_pump_and_cgm"]


def prepare(con):
    con.execute(f"""create table n as select *, ins and not oral io from (
      select *, {ATC.format('A10A')} ins, {ATC.format('A10B|A10AE5')} oral from (
      select id_pacient::int pid, rok::int y, pohlavi::int sx,
       case when vek_kod like '66%' then vek_kod[3:5]::int end a0,
       case when vek_kod like '66%' then vek_kod[6:8]::int end a1,
       coalesce(nullif(kraj_bydliste,''),'CZ099') reg, coalesce(nullif(okres_bydliste,''),'CZ0999') dist,
       coalesce(rok_umrti=rok,false) died, coalesce(DM_antidiabetika_seznam,'') atc,
       coalesce(DM_prostredky_IP='1',false) pump, coalesce(DM_prostredky_CGM='1',false) cgm,
       coalesce(DM_prostredky_FGM='1',false) fgm from ndr))""")
    con.execute("create table sexes as select * from (values ('all',0),('male',1),('female',2)) t(sex,code)")
    con.execute("""create table hist as select pid,min(y) fy,min(y) filter(ins) fi,min(y) filter(oral) fo
      from n where pid>0 group by pid""")
    for name, age in (("first20", 20), ("first60", 60)):
        con.execute(f"create table {name} as select pid,min(y) fy from n where pid>0 and a1<={age} group by pid")


def bands(audit, table):
    out = []
    for band in sorted({r["age_band"] for r in audit.rows(table)}):
        if band == "all":
            low, high = 0, 999
        elif band.endswith("+"):
            low, high = int(band[:-1]), 999
        else:
            low, high = map(int, band.split("-"))
        out.append(f"('{band}',{low},{high})")
    return f"(values {','.join(out)}) b(age_band,lo,hi)"


IN_BAND = "on (age_band='all' or (a0>=lo and a1<=hi))"


def only(fields, keys, sql):
    return f"select {','.join(keys + fields)} from ({sql})"


def prevalence(a):
    def table(name, keys, fields, sql, **more):
        a.query(name, keys, only(fields, keys, sql), **more)

    base = f"n join {COHORTS} on {IN_COHORT}"
    table("t1d-ndr-trends", ["year", "cohort"], TREND,
          f"select y as year,cohort,{COUNTS} from {base} group by all")
    table("t1d-ndr-trends-by-sex", ["year", "cohort", "sex"], TREND,
          f"select y as year,cohort,sex,{COUNTS} from {base} {SEX} group by all")
    table("t1d-ndr-by-region", ["year", "region_code", "cohort"], REGION,
          f"select y as year,reg region_code,cohort,{COUNTS} from {base} where cohort<>'all_dm' group by all")
    table("t1d-ndr-by-region-sex", ["year", "region_code", "cohort", "sex"], REGION,
          f"select y as year,reg region_code,cohort,sex,{COUNTS} from {base} {SEX} where cohort<>'all_dm' group by all")
    table("t1d-ndr-by-district", ["year", "district_code", "cohort"], DISTRICT,
          f"""select y as year,dist district_code,cohort,{COUNTS} from {base}
          where cohort in('youth_0_19_insulin_only','insulin_only_all') and y=(select max(y) from n) group by all""",
          left_out=lambda r: r["district_code"] == "CZ0999")
    # The tables start in 2018 and 2015 by their published description.
    for name, first in (("t1d-ndr-age-sex-tech", 2018), ("t1d-ndr-pediatric-age-bands", 2015)):
        table(name, ["year", "age_band", "sex"], AGE,
              f"""select y as year,age_band,sex,{COUNTS} from n join {bands(a, name)} {IN_BAND} {SEX}
              where io and y>={first} group by all""")
    name = "t1d-ndr-strict-insulin-only"
    a.query(name, ["year", "age_band", "sex"], f"""select y as year,age_band,sex,
      count(*) filter(io and fi-fy<=1 and fo is null) patients,count(*) all_dm_patients,
      count(*) filter(io) insulin_only_patients,y-(select min(y) from n) prior_history_years
      from n join hist using(pid) join {bands(a, name)} {IN_BAND} {SEX} group by all""")


def onset(a):
    first = "from first20 f join n on n.pid=f.pid and n.y=f.fy left join n z on z.pid=n.pid and z.y=n.y+1 and z.a1<=20"
    fields = """count(*) new_patients,count(*) filter(n.cgm or n.fgm) with_sensor_y0,
      count(*) filter(n.cgm) with_cgm_y0,count(*) filter(n.fgm) with_fgm_y0,count(*) filter(n.pump) with_pump_y0,
      count(*) filter(n.pump and n.cgm) with_pump_and_cgm_y0,count(z.pid) observed_y1,
      100.0*count(*) filter(n.cgm or n.fgm)/count(*) pct_sensor_y0,100.0*count(*) filter(n.cgm)/count(*) pct_cgm_y0,
      100.0*count(*) filter(n.pump)/count(*) pct_pump_y0,100.0*count(*) filter(n.pump and n.cgm)/count(*) pct_pump_and_cgm_y0,
      100.0*count(*) filter(z.cgm or z.fgm)/nullif(count(z.pid),0) pct_sensor_y1,
      100.0*count(*) filter(z.pump)/nullif(count(z.pid),0) pct_pump_y1,
      100.0*count(*) filter(z.pump and z.cgm)/nullif(count(z.pid),0) pct_pump_and_cgm_y1"""
    where = "where n.a1<=19 and n.io and n.y>=2013"
    a.query("t1d-ndr-onset-adoption", ["year"], f"select n.y as year,{fields} {first} {where} group by all")
    a.query("t1d-ndr-onset-adoption-by-sex", ["year", "sex"],
            f"select n.y as year,sex,{fields} {first} join sexes s on s.code=0 or s.code=n.sx {where} group by all")

    def by_age(name, years):
        return f"""from first60 f join n on n.pid=f.pid and n.y=f.fy
          left join n z on z.pid=n.pid and z.y=n.y+1 and z.a1<=60 join sexes s on s.code=0 or s.code=n.sx
          join {bands(a, name)} on (age_band='all' and n.a1<=59) or (n.a0>=lo and n.a1<=hi)
          where n.io and n.y between {years}"""

    counts = "count(*) new_patients_y0,count(*) filter(z.io) persistent_y0_y1"
    last = a.con.execute("select max(y)-1 from n").fetchone()[0]
    name = "t1d-ndr-onset-by-age"
    windows = {r["window"] for r in a.rows(name)}
    a.same(name, "window", "all", windows, {f"2015-{last}"})
    a.query(name, ["age_band", "sex"], f"""select age_band,sex,{counts},count(*) filter(n.cgm or n.fgm) with_sensor_y0,
      count(*) filter(n.pump) with_pump_y0,100.0*count(*) filter(n.cgm or n.fgm)/count(*) pct_sensor_y0,
      100.0*count(*) filter(n.pump)/count(*) pct_pump_y0,count(*) filter(z.io)/{last - 2014}.0 annual_avg_persistent
      {by_age(name, f'2015 and {last}')} group by all""")
    share = {r["sex"]: 0 for r in a.rows(name)}
    raw = a.con.execute(f"""select sex,age_band,count(*) filter(z.io) {by_age(name, f'2015 and {last}')}
      and hi<=39 group by all""").fetchall()
    for sex, _, value in raw:
        share[sex] += value
    part = {(s, b): v for s, b, v in raw}
    for r in a.rows(name):
        key = (r["sex"], r["age_band"])
        a.cell(name, "share_of_0_39_persistent_pct", key, r["share_of_0_39_persistent_pct"],
               100 * part.get(key, 0) / share[r["sex"]])
    name = "t1d-ndr-onset-rates-by-age-sex"
    a.query(name, ["year", "age_band", "sex"],
            f"select n.y as year,age_band,sex,{counts} {by_age(name, f'2015 and {last}')} group by all")


def therapy_and_transition(a):
    name = "t1d-ndr-adjunct-therapy"
    codes = f"""list_filter(list_transform(string_split(atc,','),lambda x: upper(trim(x))),
      lambda x: x like 'A10B%' and not regexp_matches(x,'^({METFORMIN}|{SGLT2}|{GLP1})')
      or (x like 'A10BD%' and not regexp_matches(x,'^({SGLT2})')))"""
    a.query(name, ["year", "age_band"], f"""select y as year,age_band,count(*) baseline_insulin_only_patients,
      count(*) filter(oral) with_any_adjunct,count(*) filter({ATC.format(METFORMIN)}) with_metformin,
      count(*) filter({ATC.format(SGLT2)}) with_sglt2,count(*) filter({ATC.format(GLP1)}) with_glp1,
      count(*) filter(len({codes})>0) with_other_non_insulin
      from n join hist using(pid) join {bands(a, name)} {IN_BAND}
      where ins and y>=2015 and fi-fy<=1 and (fo is null or fo>fi) group by all""")
    a.query("t1d-ndr-transition", ["age", "sex"], f"""with x as (select n.*,z.pid zp,(z.cgm or z.fgm) zs
      from n left join n z on z.pid=n.pid and z.y=n.y+1 and not n.died and z.a0 between n.a0 and n.a1+2
      where n.io and n.y between 2020 and (select max(y)-1 from n) and n.a1 between 14 and 25)
      select a1 age,sex,count(*) patient_years,count(*) filter(pump) with_pump,count(*) filter({SENSOR}) with_any_sensor,
      count(*) filter(not died) eligible_next_year,count(zp) observed_next_year,
      count(*) filter(not died and zp is null) care_gap_next_year,
      100.0*count(*) filter(({SENSOR}) and zp is not null and not zs)
        /nullif(count(*) filter(({SENSOR}) and zp is not null),0) sensor_dropped_next_year_pct
      from x {SEX} group by all""")
    a.query("t1d-ndr-transition-cohort", ["entry_age", "year", "sex"], f"""with m as (
      select pid,a1 ea,sx from n where y=2018 and io and a1 in(14,16)),
      b as (select ea,sex,count(*) base from m {SEX} group by all)
      select m.ea entry_age,n.y as year,s.sex,2018 entry_year,m.ea+n.y-2018 age,any_value(base) baseline_patients,
      count(*) observed_in_ndr,count(*) filter(pump) with_pump,count(*) filter({SENSOR}) with_any_sensor,
      100.0*count(*)/any_value(base) pct_retained,100.0*count(*) filter(pump)/any_value(base) pct_pump,
      100.0*count(*) filter({SENSOR})/any_value(base) pct_any_sensor
      from m join n on n.pid=m.pid and n.y>=2018 join sexes s on s.code=0 or s.code=m.sx
      join b on b.ea=m.ea and b.sex=s.sex group by all""")


def persistence(a):
    """People without a reimbursed device 1 to 3 years after the first one, all three years observed."""
    name = "t1d-ndr-device-persistence"
    last = a.con.execute("select max(y)-3 from n").fetchone()[0]
    parts = []
    for device, flag, since, until in (("pump", "pump", 2013, 2018), ("pump", "pump", 2019, last),
                                       ("sensor", "cgm or fgm", 2019, last)):
        parts.append(f"""select '{device}' device,'{since}-{until}' start_years,k years_since_start,n.sx,n.a0,n.a1,
          not ({flag.replace('cgm', 'z.cgm').replace('fgm', 'z.fgm').replace('pump', 'z.pump')}) gone
          from (select pid,min(y) y from n where pid>0 and ({flag}) group by pid) f join n using(pid,y)
          join hist using(pid) cross join (values (1),(2),(3)) t(k) join n z on z.pid=n.pid and z.y=n.y+k
          where n.io and n.sx in(1,2) and n.a1 is not null and fi-fy<=1 and fo is null and n.y between {since} and {until}
          and (select count(distinct o.y) from n o where o.pid=n.pid and o.y between n.y+1 and n.y+3)=3""")
    a.con.execute("create or replace temp table starts as " + " union all ".join(parts))
    a.query(name, ["device", "start_years", "years_since_start", "age_band", "sex"], f"""select device,start_years,
      years_since_start,age_band,sex,count(*) followed_patients,count(*) filter(gone) without_device,
      100.0*count(*) filter(gone)/count(*) pct_without_device
      from starts n join {bands(a, name)} {IN_BAND} {SEX} group by all""")
    for i, r in enumerate(a.rows(name)):
        if r["without_device"] is None:
            continue
        for end, value in zip(("low", "high"), wilson(r["without_device"], r["followed_patients"])):
            a.cell(name, f"pct_without_device_ci_{end}", i, r[f"pct_without_device_ci_{end}"], value)


def run(a):
    prevalence(a)
    onset(a)
    therapy_and_transition(a)
    persistence(a)
