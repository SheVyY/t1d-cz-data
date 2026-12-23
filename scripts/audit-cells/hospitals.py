"""Hospital stays (NR-05-01, NR-04-40, NR-23-01, NR-04-09, NR-04-38) and outpatient care (NR-04-77/78/79)."""

N = "pocet_hosp::int"
URGENT, PLANNED = "druh_prijeti='1'", "druh_prijeti='2'"


def total(name, where="true"):
    return f"coalesce(sum({N}) filter({where}),0)::int {name}"


def age_groups(col):
    low, high = f"{col}[3:5]::int", f"{col}[6:8]::int"
    return [("youth_0_19", f"{high}<=19"), ("young_adult_20_39", f"{low} between 20 and 39"),
            ("adult_40_59", f"{low} between 40 and 59"), ("senior_60_plus", f"{low}>=60")]


def admissions(a):
    youth = "vek_kat[6:8]::int<=19"
    kinds = [total("total_cases"), total("urgent_cases", URGENT), total("planned_cases", PLANNED)]
    other = total("other_admission_cases", f"not ({URGENT} or {PLANNED})")
    share = f"100.0*sum({N}) filter({URGENT})/sum({N}) urgent_share_pct"
    a.query("t1d-hospitalizations-e10", ["year"], f"""select rok::int as year,{','.join(kinds)},{other},
      {total('male_cases', "pohlavi='1'")},{total('female_cases', "pohlavi='2'")},{total('youth_0_19_cases', youth)},
      {total('youth_0_19_urgent_cases', f'{youth} and {URGENT}')},{total('with_surgery_cases', "operace<>'0'")},
      {total('in_hospital_deaths', "umrti='1'")},{share} from h0501 where zdg='E10' group by all""")
    a.query("t1d-hospitalizations-by-region", ["year", "region_code"], f"""select rok::int as year,
      coalesce(nullif(kraj_pacient,''),'CZ099') region_code,{','.join(kinds)},{total('youth_0_19_cases', youth)}
      from h0501 where zdg='E10' and rok::int>=2010 group by all""")
    a.query("t1d-hospitalizations-by-age", ["year", "age_from"], f"""select rok::int as year,
      least(vek_kat[3:5]::int,80) age_from,{','.join(kinds)},{other},{share}
      from h0501 where zdg='E10' and rok::int>=2015 group by all""")


def subcodes(a):
    code = "zdg[1:3]||'.'||zdg[4:4] icd10_code"
    surgery = total("with_surgery_cases", "operace='1'")
    share = f"100.0*sum({N})/sum(sum({N})) over(partition by rok) share_of_year_pct"
    groups = ",".join(total(f"{g}_cases", w) for g, w in age_groups("vek_kat"))
    a.query("t1d-hospitalizations-e10-subcodes", ["year", "icd10_code"], f"""select rok::int as year,{code},
      {total('total_cases')},{surgery},{groups},{total('male_cases', "pohlavi='1'")},
      {total('female_cases', "pohlavi='2'")},{share} from h0440 where zdg like 'E10%' group by rok,zdg""")
    a.query("t1d-pregnancy-hospitalizations-o24", ["year", "icd10_code"], f"""select rok::int as year,{code},
      {total('total_cases')},{surgery},{total('under_30_cases', 'vek_kat[6:8]::int<30')},
      {total('age_30_plus_cases', 'vek_kat[3:5]::int>=30')},{share},
      100.0*sum({N}) filter(operace='1')/sum({N}) pct_surgery from h0440 where zdg like 'O24%' group by rok,zdg""")


def stays(a):
    def groups(days, label):
        return ",".join(f"{total(g + '_cases', w)},1.0*sum({days}) filter({w})/sum({N}) filter({w}) {g}_{label}"
                        for g, w in age_groups("vek_kod"))

    a.query("t1d-hospitalizations-intensive-care", ["year"], f"""select rok::int as year,{total('intensive_cases')},
      sum(OD_ARO_JIP::int)::int intensive_days,sum(OD_JIP::int)::int icu_days,sum(OD_ARO::int)::int resuscitation_days,
      sum(OD_JIP5::int+OD_JIP6::int+OD_ARO4::int)::int pediatric_unit_days,
      1.0*sum(OD_ARO_JIP::int)/sum({N}) mean_intensive_days,{groups('OD_ARO_JIP::int', 'mean_intensive_days')}
      from h2301 where ZDG='E10' group by all""")
    days = "sum_OD_standard::int+sum_OD_JIP::int"
    name = "t1d-hospitalizations-length-of-stay"
    for kind, where in (("all", "true"), ("faculty", "typ_ICZ='1'"), ("other", "typ_ICZ<>'1'")):
        a.query(name, ["year"], f"""select rok::int as year,{total('acute_cases')},
          sum(sum_OD_standard::int)::int standard_days,sum(sum_OD_JIP::int)::int icu_days,sum({days})::int total_bed_days,
          1.0*sum({days})/sum({N}) mean_length_of_stay_days,{groups(days, 'mean_stay_days')}
          from h0409 where zdg='E10' and {where} group by all""", where=lambda r, k=kind: r["hospital_type"] == k)


def commuting(a):
    """Cases inside and outside the region of residence in the three newest 5-year periods."""
    a.con.execute("""create or replace temp table hosp_trips as with c as (select rok::int y,kraj_pacient home,"kraj_ICZ" there,
      vek[3:5]::int<20 young,pocet_hosp::int n from h0438 where diagnoza='E10' and coalesce(kraj_pacient,'') not in('','CZ099')
      and vek like '66%'), p as (select max(y)-5*i last from c cross join range(3) r(i) group by i)
      select (last-4)||'-'||last discharge_years,region_code,age_band,home,there,n,region_code='CZ' national from c
      join p on y between last-4 and last cross join lateral (values (home),('CZ')) h(region_code)
      cross join lateral (values ('all'),(if(young,'0-19','20+'))) g(age_band)""")
    a.query("t1d-hospitalizations-commuting-by-region", ["discharge_years", "region_code", "age_band"], """
      with t as (select discharge_years,region_code,age_band,sum(n)::int total_cases,
        coalesce(sum(n) filter(home=there),0)::int own_region_cases,
        coalesce(sum(n) filter(home<>there),0)::int other_region_cases from hosp_trips group by all),
      d as (select discharge_years,region_code,age_band,there,sum(n)::int cases from hosp_trips
        where home<>there and not national group by all),
      o as (select discharge_years,region_code,age_band,there top_other_region_code,cases top_other_region_cases from d
        qualify row_number() over(partition by discharge_years,region_code,age_band order by cases desc,there)=1)
      select t.*,o.* exclude(discharge_years,region_code,age_band),100.0*other_region_cases/total_cases pct_other_region,
        100.0*top_other_region_cases/total_cases pct_top_other_region
      from t left join o using(discharge_years,region_code,age_band)""")


def outpatient(a):
    whole = {"total_points": 0.5, "total_quantity": 0.5, "quantity": 0.5}
    key = {r["procedure_code"] for r in a.rows("t1d-procedures-e10") if r["is_key_diabetology"]}
    a.query("t1d-procedures-e10", ["year", "procedure_code"], """select rok::int as year,kod procedure_code,
      sum(body::double) total_points,sum(mnozstvi::double) quantity,max(pocet_pacientu::int) unique_patients,
      sum(pocet_kontaktu::int) contacts,sum(try_cast(nullif(KC,'') as double)) total_czk,
      rank() over(partition by rok order by max(pocet_pacientu::int) desc) _rank
      from p77 where diagnoza='E10' group by rok,kod""", tol=whole,
            # Published: every key diabetes procedure and the twenty most used ones each year.
            left_out=lambda r: r["_rank"] > 20 and r["procedure_code"] not in key)
    patients = ",".join(f"max(pocet_pacientu::int) filter(kod='{k}') {f}" for k, f in (
        ("13022", "outpatient_diab_patients_13022"), ("13021", "outpatient_complex_patients_13021"),
        ("13081", "pump_care_patients_13081"), ("81449", "hba1c_lab_patients_81449")))
    name = "t1d-diabetes-types-overview"
    a.query(name, ["year", "icd10_code"], f"select rok::int as year,diagnoza icd10_code,{patients} from p77 group by all",
            left_out=lambda r: r["year"] < 2021)
    a.query(name, ["year", "icd10_code"], f"""select rok::int as year,zdg icd10_code,{total('hospitalizations_total')},
      {total('hospitalizations_urgent', URGENT)},100.0*sum({N}) filter({URGENT})/sum({N}) hospitalizations_urgent_pct
      from h0501 group by all""", left_out=lambda r: r["year"] < 2021)
    # A fixed choice of specialties; each must then be present in every year the source has it.
    chosen = {r["specialty_code"] for r in a.rows("t1d-procedures-by-specialty")}
    a.query("t1d-procedures-by-specialty", ["year", "specialty_code"], """select rok::int as year,odbornost specialty_code,
      count(distinct kod) distinct_procedure_codes,sum(mnozstvi::double) total_quantity,
      sum(pocet_kontaktu::int)::int total_contacts,sum(body::double) total_points,
      max(pocet_pacientu::int) max_unique_patients_single_code from p78 group by all""", tol=whole,
            left_out=lambda r: r["specialty_code"] not in chosen)
    chosen = {r["specialty_code"] for r in a.rows("t1d-patients-by-specialty")}
    a.query("t1d-patients-by-specialty", ["year", "specialty_code"], """select rok::int as year,
      lpad(odbornost,3,'0') specialty_code,max(pocet_pacientu::int) unique_patients from (
      select rok,odbornost,pocet_pacientu from s79 union all select rok,odbornost,pocet_pacientu from s79b
      union all select rok,odbornost,pocet_pacientu from s79c) group by all""",
            left_out=lambda r: r["specialty_code"] not in chosen)


def run(a):
    admissions(a)
    subcodes(a)
    stays(a)
    commuting(a)
    outpatient(a)
