"""Rates, intervals and mortality: ČSÚ population and life tables joined to register counts."""
import collections

from stats import byar, fay_feuer, wilson

# European Standard Population 2013 (Eurostat), five-year bands up to 85+.
ESP2013 = [5000, 5500, 5500, 5500, 6000, 6000, 6500, 7000, 7000, 7000, 7000, 6500, 6000, 5500, 5000, 4000, 2500, 2500]
# The pipeline inverts the gamma interval by an approximation; 0.05 is far below the interval width.
GAMMA = 0.0501


def population(con):
    """(year, territory, sex code) -> {'all': n, 0..17: n} from OBY02D."""
    out = collections.defaultdict(collections.Counter)
    for year, place, sex, age, n in con.execute("""select CasRB::int,UZ01234596D,POHL2,VEK5C,Hodnota::int from oby
        where IndicatorType='9379' and coalesce(Hodnota,'')<>''""").fetchall():
        if age == "VEKC":
            out[(year, place, sex)]["all"] = n
        else:
            low = 0 if age == "400001600005000" else int(age[3:6])
            out[(year, place, sex)][min(low // 5, 17)] += n
    return out


def intervals(a):
    for table in a.tables():
        for i, r in enumerate(a.rows(table)):
            for count, low, high in (("with_pump", "pct_pump_ci_low", "pct_pump_ci_high"),
                                     ("with_any_sensor", "cgm_share_ci_low", "cgm_share_ci_high")):
                base = r.get("baseline_patients") if "baseline_patients" in r else r.get("patients")
                if low not in r or not base or r.get(count) is None:
                    continue
                for f, v in zip((low, high), wilson(r[count], base)):
                    a.cell(table, f, i, r[f], v)


def regional(a, pop):
    table = "t1d-regional-rates-esp2013"
    bands = collections.defaultdict(lambda: [0] * 18)
    for year, region, band, n in a.con.execute("""select y,reg,least(a0,85)//5,count(*) from n
        where io and a0 is not null group by all""").fetchall():
        for place in (region, "CZ"):
            bands[(year, place)][int(band)] += n
    stays = {(y, r): n for y, r, n in a.con.execute("""select rok::int,coalesce(nullif(kraj_pacient,''),'CZ099'),
        sum(pocet_hosp::int) from h0501 where zdg='E10' group by all""").fetchall()}
    sites = {r["region_code"]: r for r in a.rows("t1d-clinics-by-region")}
    for r in a.rows(table):
        key = (r["year"], r["region_code"])
        p, c = pop[(*key, "0")], bands[key]
        young, under40 = sum(p[i] for i in range(4)), sum(p[i] for i in range(8))
        want = {"pop_total": p["all"], "pop_0_19": young, "pop_0_39": under40, "youth_0_19_patients": sum(c[:4]),
                "insulin_only_0_39_patients": sum(c[:8]), "insulin_only_all_patients": sum(c),
                "insulin_only_0_39_per_100k": sum(c[:8]) / under40 * 1e5,
                "insulin_only_all_crude_per_100k": sum(c) / p["all"] * 1e5,
                "hosp_e10_per_100k": stays.get(key, 0) / p["all"] * 1e5}
        want |= dict(zip(("youth_0_19_per_100k", "youth_0_19_per_100k_ci_low", "youth_0_19_per_100k_ci_high"),
                         byar(sum(c[:4]), young)))
        if key[1] in sites:
            want["clinics_per_100k"] = sites[key[1]]["total_sites"] / p["all"] * 1e5
            want["paediatric_clinics_per_100k_youth"] = sites[key[1]]["paediatric_diabetology_sites"] / young * 1e5
        for f, v in want.items():
            a.cell(table, f, key, r[f], v)
        rate, low, high = fay_feuer([w / p[i] / 1 for i, w in enumerate(ESP2013)], c)
        a.cell(table, "insulin_only_all_asr_esp2013", key, r["insulin_only_all_asr_esp2013"], rate)
        a.cell(table, "asr_esp2013_ci_low", key, r["asr_esp2013_ci_low"], low, GAMMA)
        a.cell(table, "asr_esp2013_ci_high", key, r["asr_esp2013_ci_high"], high, GAMMA)


def district(a, pop):
    table = "t1d-district-rates"
    counts = {r[0]: r[1:] for r in a.con.execute("""select dist,count(*) filter(a1<=19),count(*) from n
        where io and y=(select max(y) from n) group by 1""").fetchall()}
    sites = {r["district_code"]: r["total_sites"] for r in a.rows("t1d-clinics-by-district")}
    for r in a.rows(table):
        code = r["district_code"]
        # Prague is one district and one region; ČSÚ lists it only as a region.
        p = pop.get((r["year"], code, "0")) or pop[(r["year"], code[:5], "0")]
        young, (kids, everyone) = sum(p[i] for i in range(4)), counts[code]
        rate, low, high = byar(kids, young)
        for f, v in (("pop_total", p["all"]), ("pop_0_19", young), ("youth_0_19_patients", kids),
                     ("youth_0_19_per_100k", rate), ("youth_0_19_per_100k_ci_low", low),
                     ("youth_0_19_per_100k_ci_high", high), ("insulin_only_all_patients", everyone),
                     ("insulin_only_all_crude_per_100k", everyone / p["all"] * 1e5),
                     ("clinics_per_100k", sites[code] / p["all"] * 1e5)):
            a.cell(table, f, code, r[f], v)


def onset(a, pop):
    table = "t1d-ndr-onset-rates-by-age-sex"
    for r in a.rows(table):
        key = (r["year"], r["age_band"], r["sex"])
        people = pop[(r["year"], "CZ", {"all": "0", "male": "1", "female": "2"}[r["sex"]])]
        base = people[int(r["age_band"].split("-")[0]) // 5]
        a.cell(table, "csu_pop_midyear", key, r["csu_pop_midyear"], base)
        for count, rate in (("new_patients_y0", "rate_y0"), ("persistent_y0_y1", "rate_persistent")):
            for f, v in zip(("_per_100k", "_ci_low", "_ci_high"), byar(r[count] or 0, base)):
                a.cell(table, rate + f, key, r[rate + f], v)


def mortality(a):
    table = "t1d-ndr-mortality-smr"
    risk, people = {}, {}
    for year, sex, age, kind, value in a.con.execute("""select CasRC::int,POHZM,
        try_cast(replace("Věk (roky)",'+','') as int),IndicatorType,replace(Hodnota,',','.')::double from life
        where CasRC::int>=2015 and Uz0A='CZ' and IndicatorType in('5500UT','9379UT')""").fetchall():
        (risk if kind == "5500UT" else people)[(year, int(sex), age)] = value

    def death_risk(year, sex, age):
        if age < 85:
            return risk[(year, sex, age)]
        ages = [x for x in range(85, 121) if (year, sex, x) in risk]
        weights = [people.get((year, sex, x), 0) for x in ages]
        return sum(w * risk[(year, sex, x)] for w, x in zip(weights, ages)) / sum(weights)

    # A register year can come out before its life table; the published table waits for both.
    known = {year for year, _, _ in risk}
    sums = collections.defaultdict(lambda: [0, 0, 0.0])
    for year, sex, age, n, died in a.con.execute("""select y,sx,a0,count(*),count(*) filter(died)
        from n join hist using(pid) where io and fi-fy<=1 and fo is null and y>=2015 and sx in(1,2)
        and (a0=a1 or a0>=85) group by all""").fetchall():
        if year not in known:
            continue
        band = "0-39" if age <= 39 else "40-59" if age <= 59 else "60+"
        for b in ("all", band):
            for s in ("all", {1: "male", 2: "female"}[sex]):
                cell = sums[(year, b, s)]
                cell[0] += n
                cell[1] += died
                cell[2] += n * death_risk(year, sex, age)
    first = a.con.execute("select min(y) from n").fetchone()[0]
    a.same(table, "year", "all rows", sorted((r["year"], r["age_band"], r["sex"]) for r in a.rows(table)), sorted(sums))
    for r in a.rows(table):
        key = (r["year"], r["age_band"], r["sex"])
        n, died, expected = sums[key]
        a.cell(table, "patients", key, r["patients"], n)
        a.cell(table, "observed_deaths", key, r["observed_deaths"], died)
        a.cell(table, "expected_deaths", key, r["expected_deaths"], expected, 0.0051)
        a.cell(table, "prior_history_years", key, r["prior_history_years"], r["year"] - first)
        for f, v in zip(("smr", "smr_ci_low", "smr_ci_high"), byar(died, expected, 1)):
            a.cell(table, f, key, r[f], v)


def derived(a):
    """Shares computed from two other columns of the same row, both checked elsewhere."""
    for table, field, top, bottom in (
        ("t1d-ndr-strict-insulin-only", "share_of_all_dm_pct", "patients", "all_dm_patients"),
        ("t1d-ndr-adjunct-therapy", "pct_any_adjunct", "with_any_adjunct", "baseline_insulin_only_patients"),
        ("t1d-ndr-adjunct-therapy", "pct_metformin", "with_metformin", "baseline_insulin_only_patients"),
        ("t1d-ndr-adjunct-therapy", "pct_sglt2", "with_sglt2", "baseline_insulin_only_patients"),
        ("t1d-ndr-adjunct-therapy", "pct_glp1", "with_glp1", "baseline_insulin_only_patients"),
        ("t1d-ndr-transition", "pct_pump", "with_pump", "patient_years"),
        ("t1d-ndr-transition", "pct_any_sensor", "with_any_sensor", "patient_years"),
        ("t1d-ndr-transition", "care_gap_pct", "care_gap_next_year", "eligible_next_year"),
        ("t1d-ndr-age-sex-tech", "pct_cgm_among_pump", "with_pump_and_cgm", "with_pump"),
    ):
        a.ratio(table, field, top, bottom)
    table = "t1d-hospitalizations-by-region"
    base = {(r["year"], r["region_code"]): r["patients"] for r in a.rows("t1d-ndr-by-region")
            if r["cohort"] == "insulin_only_all"}
    for r in a.rows(table):
        key = (r["year"], r["region_code"])
        if r["hosp_per_1000_ndr"] is not None:
            a.cell(table, "hosp_per_1000_ndr", key, r["hosp_per_1000_ndr"], 1000 * r["total_cases"] / base[key])


def causes(a):
    """Added up from the regions and both sexes, not read from the national totals the pipeline uses."""
    a.query("t1d-deaths-underlying-cause", ["death_years", "age_band", "sex"], """
      with c as (select CasR::int y,POHL2 sx,try_cast(VEK5C[4:6] as int) age,PRICSMRTE='E10' e10,Hodnota::double::int n from causes
        where IndicatorType='5393C' and length(Uz02A)=5 and POHL2 in('1','2') and VEK5C<>'VEKC'),
      p as (select max(y)-5*i last from c cross join range(100) r(i) group by i having max(y)-5*i-4>=min(y)),
      g as (select (last-4)||'-'||last death_years,age,sx,e10,n from c join p on y between last-4 and last),
      t as (select death_years,'all' age_band,case sx when '1' then 'male' else 'female' end sex,e10,n from g
        union all select death_years,'all','all',e10,n from g
        union all select death_years,case when age<40 then '0-39' when age<60 then '40-59' else '60+' end,'all',e10,n from g)
      select death_years,age_band,sex,sum(n)::int deaths_e10_e14,coalesce(sum(n) filter(e10),0)::int deaths_e10,
        coalesce(sum(n) filter(not e10),0)::int deaths_e11_e14,100.0*coalesce(sum(n) filter(e10),0)/sum(n) pct_e10
      from t group by all""")


def run(a):
    pop = population(a.con)
    intervals(a)
    regional(a, pop)
    district(a, pop)
    onset(a, pop)
    mortality(a)
    causes(a)
    derived(a)
