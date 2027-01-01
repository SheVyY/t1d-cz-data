"""Devices and insulins (NR-04-28/30/46/68/80/82): people, packages, money, prescribers, commuting."""
import re
import unicodedata

# The type 1 tables by month and prescriber cover sensors, pumps and pump supplies only.
SMALL_AIDS = {"glucometer", "pens_needles_lancets", "test_strips"}
HARDWARE = {"cgm_sensor", "cgm_transmitter_receiver", "insulin_pump", "pump_consumables"}
UNIT = {"packages": 0.501, "reimbursement_czk": 0.501, "quantity": 0.501}


def patients(a):
    dev = "(select *,rok::int y from d82 union all by name select *,rok::int y from d82b)"
    ins = "(select *,rok::int y from i80 union all by name select *,rok::int y from i80b)"
    code = "lpad(kod,7,'0') vzp_code"
    quarter = "max(max(ctvrtleti::int)) over(partition by y) max_quarter"

    listed = a.rules["catalogue"]

    def not_diabetes(record):
        code = record["vzp_code"]
        return listed[code] == "non_diabetes_infusion" if code in listed else record["_typ"] != "05"

    def not_hardware(record):
        return listed.get(record["vzp_code"]) not in HARDWARE

    # Each count is a de-duplicated total repeated on many raw rows, so it is a maximum, not a sum.
    a.query("t1d-devices-by-age", ["year", "vzp_code", "age_group_code"],
            f"select y as year,{code},vek age_group_code,{quarter},max(typ) _typ,max(rok_kod_vek::int) unique_patients_year from {dev} group by y,kod,vek",
            left_out=not_diabetes)
    a.query("t1d-devices-quarterly", ["year", "quarter", "vzp_code", "age_group_code"],
            f"""select y as year,ctvrtleti::int as quarter,{code},vek age_group_code,
            max(rok_ctvrtleti_kod_vek::int) unique_patients_quarter from {dev} group by all""", left_out=not_hardware)
    a.query("t1d-devices-e10", ["year", "vzp_code", "document_type", "icd10"],
            f"""select * from (select y as year,{code},doklad document_type,diagnoza icd10,{quarter},
            max(rok_kod_doklad_diagnoza::int) unique_patients_year from {dev} group by y,kod,doklad,diagnoza)
            where icd10 like 'E10%'""")
    a.query("t1d-insulins-by-age", ["year", "atc", "age_group_code"],
            f"select y as year,ATC atc,vek age_group_code,{quarter},max(rok_ATC_vek::int) unique_patients_atc_year from {ins} group by y,ATC,vek")
    a.query("t1d-insulins-products-by-age", ["year", "atc", "medicine_name", "age_group_code"],
            f"""select y as year,ATC atc,nazev medicine_name,vek age_group_code,{quarter},
            max(rok_nazev_vek::int) unique_patients_name_year from {ins} group by y,ATC,nazev,vek""")
    a.query("t1d-insulins-e10", ["year", "atc", "medicine_name", "document_type", "icd10"],
            f"""select * from (select y as year,ATC atc,nazev medicine_name,doklad document_type,diagnoza icd10,{quarter},
            max(rok_nazev_doklad_diagnoza::int) unique_patients_name_year,max(rok_ATC_doklad_diagnoza::int) unique_patients_atc_year
            from {ins} group by y,ATC,nazev,doklad,diagnoza) where icd10 like 'E10%'""")


def spending(a):
    base = """from d30 join cat on cat.kod=lpad(d30.kod,7,'0')
      where category not in('non_diabetes_infusion','cgm_signal_code')"""
    sums = "sum(mnozstvi::decimal(18,3))::double packages,sum(uhrada_ZP::decimal(18,2))::double reimbursement_czk"
    a.query("t1d-devices-by-insurer", ["year", "insurer_code", "category"], f"""select *,
      100*reimbursement_czk/sum(reimbursement_czk) over(partition by year,category) insurer_share_of_category_czk_pct,
      (select max(mesic::int) from d30 where rok::int=year) max_month
      from (select rok::int as year,pojistovna insurer_code,category,{sums} {base} group by all)""",
            tol={"packages": 0.0051, "reimbursement_czk": 0.0051})
    a.query("t1d-insulins-by-insurer", ["year", "insurer_code", "insulin_group"], """select *,
      100*reimbursement_czk/sum(reimbursement_czk) over(partition by year,insulin_group) insurer_share_of_group_czk_pct,
      (select max(mesic::int) from i28 where rok::int=year) max_month
      from (select rok::int as year,pojistovna insurer_code,
        case when ATC like 'H04%' then 'glucagon' when ATC like 'A10AE5%' then 'basal_glp1_combo'
          when ATC like 'A10AB%' then 'fast_bolus' when ATC like 'A10AC%' then 'intermediate'
          when ATC like 'A10AD%' then 'premix' when ATC like 'A10AE%' then 'long_basal' end insulin_group,
        sum(mnozstvi::decimal(18,3))::double packages,sum(uhrada_ZP::decimal(18,2))::double reimbursement_czk
        from i28 group by all)""",
            tol={"packages": 0.0051, "reimbursement_czk": 0.0051})
    a.query("t1d-devices-monthly", ["year", "month", "category"],
            f"select rok::int as year,mesic::int as month,category,{sums} {base} group by all",
            where=lambda r: r["source_scope"].startswith("all"), tol={"packages": 0.0051, "reimbursement_czk": 0.0051})


def plain(text):
    folded = unicodedata.normalize("NFD", (text or "").lower())
    return "".join(ch for ch in folded if not unicodedata.combining(ch))


# Which registered field of care decides the region of a provider with sites in several regions.
FIELD_OF_CARE = {"103": "diabetolog", "104": "endokrinolog|diabetolog",
                 "301": "detske lekarstvi|pediatr|detska diabetolog", "101": "vnitrni lekarstvi"}


def provider_regions(con):
    # A provider that left the register keeps the region from the newest register that lists it.
    everywhere, by_field = {}, {}
    con.execute("""create table sites as select *,min(age) over(partition by ico) newest from (
      select lpad(regexp_replace(poskytovatel_ICO,'\\D','','g'),8,'0') ico,ZZ_kraj_kod region,ZZ_obor_pece field,age
      from (select *,0 age from prov union all by name select *,1 age from prov26
        union all by name select *,2 age from prov25)
      where regexp_matches(poskytovatel_ICO,'\\d') and ZZ_kraj_kod like 'CZ0%' and ZZ_kraj_kod<>'CZ099')""")
    for ico, region, field in con.execute("select ico,region,field from sites where age=newest").fetchall():
        everywhere.setdefault(ico, set()).add(region)
        for specialty, pattern in FIELD_OF_CARE.items():
            if re.search(pattern, plain(field)):
                by_field.setdefault((ico, specialty), set()).add(region)
    rows = []
    for ico, specialty in con.execute("select distinct ico,sp from e").fetchall():
        found, exact = everywhere.get(ico, set()), by_field.get((ico, specialty), set())
        region = "unknown" if not found else min(found) if len(found) == 1 else min(exact) if len(exact) == 1 else "multi"
        rows.append((ico, specialty, region))
    con.execute("create table preg(ico varchar,sp varchar,region varchar)")
    con.executemany("insert into preg values(?,?,?)", rows)


def prescribing(a):
    a.con.execute("""create table e as select rok::int y,mesic::int m,category,
      case when vek in('66000009','66010019') then '0-19' when vek like '66%' then '20+' end ag,
      lpad(coalesce(ICO_predpis,''),8,'0') ico,coalesce(trim(odbornost),'') sp,ICZ_predpis icz,pocet_UOP::int p,
      mnozstvi::decimal(18,3) q,uhrada_ZP::decimal(18,3) z
      from d68 join cat on cat.kod=lpad(d68.kod,7,'0') where listed""")
    provider_regions(a.con)
    a.con.execute("create table covered as select y,count(distinct m) as nmonths from e group by y")
    months = "any_value(nmonths)"
    fields = f"""count(distinct nullif(icz,'')) prescribing_sites,sum(p)::int person_months,
      1.0*sum(p)/{months} mean_monthly_persons,{months} months_covered,
      sum(q)::double quantity,sum(z)::double reimbursement_czk"""
    a.query("t1d-devices-monthly", ["year", "month", "category"], """select y as year,m as month,category,
      sum(q)::double packages,sum(z)::double reimbursement_czk,sum(p)::int person_months
      from e where ag is not null group by all""", where=lambda r: r["source_scope"].startswith("e10"), tol=UNIT,
            left_out=lambda r: r["category"] in SMALL_AIDS)
    icos = ",".join(f"'{x}'" for x in a.rules["centreIcos"])
    a.query("t1d-device-prescribing-by-site-type", ["year", "site_type", "device_category", "age_group"],
            f"""select y as year,case when ico in({icos}) then 'cds_centre' when sp='103' then 'diabetology'
            when sp='301' then 'paediatrics' else 'other' end site_type,category device_category,ag age_group,{fields}
            from e join covered using(y) where ag is not null group by all""", tol=UNIT,
            left_out=lambda r: r["device_category"] in SMALL_AIDS)
    a.query("t1d-device-prescribing-by-region", ["year", "region_code", "device_category", "age_group"],
            f"""select y as year,region region_code,category device_category,ag age_group,{fields}
            from e join covered using(y) join preg using(ico,sp) where ag is not null group by all""", tol=UNIT,
            left_out=lambda r: r["device_category"] in SMALL_AIDS)


def commuting(a):
    name = "t1d-device-commuting-by-district"
    a.con.execute("""create table trips as select rok::int y,okres_pacient p,okres_predepsani d,
      coalesce(okres_vydeje,'') v,category,mnozstvi::decimal(18,3) q from d46 join cat on cat.kod=lpad(d46.kod,7,'0')
      where listed and category in('cgm_sensor','insulin_pump') and okres_predepsani like 'CZ0%'
      and okres_predepsani<>'CZ0999' and okres_pacient<>'CZ0999' and mnozstvi::double>0""")
    a.query(name, ["year", "district_code", "category"], """with g as (select y,p,category,sum(q) t,
      coalesce(sum(q) filter(p=d),0) same,coalesce(sum(q) filter(p<>d),0) away,
      coalesce(sum(q) filter(p[1:5]<>d[1:5]),0) away_region,coalesce(sum(q) filter(v<>'' and v<>p),0) dispensed
      from trips group by all),
      dest as (select y,p,category,max(q) top from (select y,p,category,d,sum(q) q from trips where p<>d group by all) group by all)
      select y as year,p district_code,category,round(t)::double total_packages,round(same)::double same_district_prescribed_packages,
      (round(t)-round(same))::double out_of_district_prescribed_packages,100*away/t out_of_district_prescribing_pct,
      100*away_region/t out_of_region_prescribing_pct,100*dispensed/t out_of_district_dispensing_pct,
      100*top/t top_dest_share_pct,
      100*sum(away) over(partition by y,category)/sum(t) over(partition by y,category) national_out_of_district_prescribing_pct
      from g left join dest using(y,p,category)""")  # whole packages; the last part is the rest, so the two add up


def run(a):
    patients(a)
    spending(a)
    prescribing(a)
    commuting(a)
