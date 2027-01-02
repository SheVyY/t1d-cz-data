"""Care sites (NRPZS), ČDS networks and the VZP device catalogue with its change list."""
import collections
import json
import re

import openpyxl

from devices import plain

TITLE = re.compile(r"\b(?:dr|mudr|mddr|mvdr|rndr|phdr|judr|pharmdr|ing|mgr|bc|ph\.?\s*d|csc|drsc|doc|prof)\b", re.I)


def squeeze(value):
    return re.sub(r"\s+", " ", "" if value is None else str(value).replace("\u00a0", " ")).strip()


def load_sites(con):
    cur = con.execute("select * from prov")
    cols = [d[0].lower() for d in cur.description]
    sites = {}
    for r in cur.fetchall():
        rec = {k: squeeze(v) for k, v in zip(cols, r)}
        sites.setdefault(rec["zz_misto_poskytovani_id"], rec)
    return sites


def clinic_kind(site, rules, not_clinic):
    """(adult, paediatric) for a diabetology clinic, otherwise None."""
    fields = [t.strip() for t in re.split("[,;]+", plain(site["zz_obor_pece"]))]
    child = any("detsk" in t and "diabetolog" in t for t in fields)
    adult = any("diabetolog" in t and "detsk" not in t for t in fields)
    name = plain(site["zz_nazev"])
    if not (adult or child):
        return None
    if site["zz_misto_poskytovani_id"] in rules["reviewedClinics"]:
        return adult, child
    if plain(site["zz_druh_nazev"]) not in rules["clinicTypes"]:
        return None
    if not name or not_clinic.search(name):
        return None
    if "lekarn" in name and not re.search(r"odborne?\s+ambulanc", name):
        return None
    if "podiatr" in name and "diabet" not in name:
        return None
    return adult, child


def is_institution(site):
    return plain(site["poskytovatel_osoba_typ"]) == "pravnicka osoba" and not TITLE.search(site["zz_nazev"])


def clinics(a, sites):
    not_clinic = re.compile(a.rules["notAClinic"], re.A)
    counts = collections.defaultdict(collections.Counter)
    public = {}
    for sid, s in sites.items():
        kind = clinic_kind(s, a.rules, not_clinic)
        if kind is None:
            continue
        for place in {s["zz_kraj_kod"], s["zz_okres_kod"].upper()}:
            counts[place].update(total_sites=1, adult_diabetology_sites=kind[0],
                                 paediatric_diabetology_sites=kind[1], both_diabetology_sites=kind[0] and kind[1])
        if is_institution(s) and re.fullmatch(r"CZ\d{3}[0-9A-Z]", s["zz_okres_kod"].upper()):
            public[sid] = (s, *kind)
    fields = ["total_sites", "adult_diabetology_sites", "paediatric_diabetology_sites", "both_diabetology_sites"]
    for table, code in (("t1d-clinics-by-region", "region_code"), ("t1d-clinics-by-district", "district_code")):
        for r in a.rows(table):
            for f in fields:
                a.cell(table, f, r[code], r[f], counts[r[code]][f])
    a.same("t1d-clinics-by-region", "region_code", "all", {r["region_code"] for r in a.rows("t1d-clinics-by-region")},
           {k for k in counts if len(k) == 5})
    latest = {r["region_code"]: r for r in a.rows("t1d-ndr-by-region")
              if r["cohort"] == "insulin_only_all" and r["year"] == max(x["year"] for x in a.rows("t1d-ndr-by-region"))}
    for r in a.rows("t1d-clinics-by-region"):
        a.cell("t1d-clinics-by-region", "clinics_per_1000_ndr", r["region_code"], r["clinics_per_1000_ndr"],
               1000 * counts[r["region_code"]]["total_sites"] / latest[r["region_code"]]["patients"])
    municipality_rows(a, sites, not_clinic)
    site_rows(a, public)


def municipality_rows(a, sites, not_clinic):
    table = "t1d-clinics-by-municipality"
    counts = collections.defaultdict(collections.Counter)
    for s in sites.values():
        kind = clinic_kind(s, a.rules, not_clinic)
        if kind is None:
            continue
        listed = is_institution(s)
        counts[s["zz_okres_kod"].upper(), s["zz_obec"]].update(
            total_sites=1, adult_diabetology_sites=kind[0], paediatric_diabetology_sites=kind[1],
            listed_sites=listed, unlisted_sites=not listed)
    rows = {(r["district_code"], r["municipality"]): r for r in a.rows(table)}
    a.same(table, "municipality", "all", set(rows), set(counts))
    for key, r in rows.items():
        a.same(table, "region_code", key, r["region_code"], key[0][:5])
        for f in ("total_sites", "adult_diabetology_sites", "paediatric_diabetology_sites",
                  "listed_sites", "unlisted_sites"):
            a.cell(table, f, key, r[f], counts[key][f])


def site_rows(a, public):
    table = "t1d-clinics-sites"
    rows = a.rows(table)
    # Also proves that no natural person or named physician is in the public list.
    a.same(table, "site_id", "all", {r["site_id"] for r in rows}, set(public))
    a.same(table, "site_id", "unique", len({r["site_id"] for r in rows}), len(rows))
    for r in rows:
        if r["site_id"] not in public:
            continue
        s, adult, child = public[r["site_id"]]
        gps = re.fullmatch(r"POINT\(\s*([\d.+-]+)\s+([\d.+-]+)\s*\)", s["zz_gps"], re.I)
        filled = a.rules["positions"].get(r["site_id"], {})
        for f, i in (("lat", 1), ("lon", 2)):
            a.cell(table, f, r["site_id"], r[f], float(gps[i]) if gps else filled.get(f), 0.0000011)
        for f, value in (("name", s["zz_nazev"]), ("adult", adult), ("paediatric", child),
                         ("region_code", s["zz_kraj_kod"]), ("district_code", s["zz_okres_kod"].upper()),
                         ("facility_type", s["zz_druh_nazev"]), ("postcode", s["zz_psc"].replace(" ", "") or None)):
            a.same(table, f, r["site_id"], r[f], value)


def networks(a, sites):
    table = "t1d-cds-networks-by-region"
    want = collections.defaultdict(collections.Counter)
    linked = collections.defaultdict(set)

    def check(label, site, ico, region, district):
        s = sites.get(site)
        found = s and (re.sub(r"\D", "", s["poskytovatel_ico"]).zfill(8), s["zz_kraj_kod"], s["zz_okres_kod"].upper())
        a.same(table, "site_id", label, found, (ico, region, district))

    for c in a.rules["centres"]:
        site, region, district = c["site"]
        check(site, site, c["ico"], region, district)
        want[region].update({f"{'adult' if c['group'] == 'adult' else 'paediatric'}_centres": 1, "total_centres": 1})
        linked[region].add(site)
    for raw in a.rules["networkRecords"]:
        label, network, region, district, site, ico, flags, duplicate = raw.split("|")
        if site:
            check(label, site, ico, region, district)
        if duplicate:
            continue
        want[region][f"{network}_sites"] += 1
        if network == "psychology" and "P" in flags:
            want[region]["psychology_paediatric_sites"] += 1
        if site and "I" in flags:
            linked[region].add(site)
    for r in a.rows(table):
        for f in (k for k in r if k.endswith(("_centres", "_sites"))):
            value = len(linked[r["region_code"]]) if f == "institutional_network_sites" else want[r["region_code"]][f]
            a.cell(table, f, r["region_code"], r[f], value)


def number(text):
    text = squeeze(text).replace(" ", "").replace(",", ".")
    return float(text) if text else None


def positive(text):
    value = number(text)
    return value if value and value > 0 else None


def catalogue(path):
    sheet = openpyxl.load_workbook(path, read_only=True).active
    rows = sheet.iter_rows(values_only=True)
    head = [squeeze(c).upper() for c in next(rows)]
    out = {}
    for r in rows:
        rec = dict(zip(head, r))
        if squeeze(rec["TYP"]).zfill(2) != "05":
            continue
        price, paid, pack = number(rec["MFC"]), number(rec["UHR1"]), positive(rec["MJD"])
        copay = max(0, price - paid) if price is not None and paid else None
        date = squeeze(rec["DAT"]).zfill(8)
        out[squeeze(rec["KOD"]).zfill(7)] = {
            "name": squeeze(rec["NAZ"]), "reimbursement_group": squeeze(rec["UHS"]) or None,
            "effective_date": f"{date[4:]}-{date[2:4]}-{date[:2]}",
            "pack_size": pack, "max_price_czk": price, "reimbursement_czk": paid,
            "reimbursement_tier2_czk": positive(rec["UHR2"]), "max_copay_czk": copay,
            "unit_reimbursement_czk": paid / (pack or 1) if paid else None,
            "unit_max_copay_czk": copay / (pack or 1) if copay is not None else None,
            "quantity_limit": positive(rec["UDOKS"]), "period_months": positive(rec["UDO"]),
            "raw": rec}
    return out


# Catalogue columns behind the text fields that a "changed" row can name.
RAW_COLUMN = {"name": "NAZ", "manufacturer": "VYR", "supplement": "DOP"}


def changed_between(row, before, now):
    """Whether this change is the one between the two kept editions, read from the files themselves."""
    old, new = before.get(row["vzp_code"]), now.get(row["vzp_code"])
    if row["change_type"] != "changed" or not (old and new):
        return bool(new and not old) if row["change_type"] == "added" else bool(
            row["change_type"] == "removed" and old and not new)
    field = row["changed_field"]
    column = RAW_COLUMN.get(field)
    if column:
        return squeeze(old["raw"][column]) != squeeze(new["raw"][column])
    return old[field] != new[field] if field in old else old["raw"] != new["raw"]


MONEY = {"unit_reimbursement_czk": 0.00501, "unit_max_copay_czk": 0.00501}
# Act 48/1997 Coll. as amended by 288/2025, annual limits including 12 % VAT.
YEARLY_LIMIT = {"05.02.04.02": round(32530.21 * 1.12, 2), "05.02.05.01": round(47450 * 1.12, 2)}


def compare_item(a, table, row, item, fields):
    for f in fields:
        if isinstance(item[f], str):
            a.same(table, f, row["vzp_code"], row[f], item[f])
        elif (row[f] is None) != (item[f] is None):
            a.fail(table, f, row["vzp_code"], f"published {row[f]}, catalogue {item[f]}")
        else:
            a.cell(table, f, row["vzp_code"], row[f], item[f], MONEY.get(f))


def yearly_limit(a, table, row):
    signal = row["category"] == "cgm_signal_code"
    want = None if signal else YEARLY_LIMIT.get(row["reimbursement_group"])
    if want is None or row["annual_uhs_limit_czk"] is None:
        a.same(table, "annual_uhs_limit_czk", row["vzp_code"], row["annual_uhs_limit_czk"], want)
    else:
        a.cell(table, "annual_uhs_limit_czk", row["vzp_code"], row["annual_uhs_limit_czk"], want)


def vzp(a, raw):
    now, before = catalogue(raw / "vzp-pzt-poukaz.xlsx"), catalogue(raw / "vzp-pzt-prev.xlsx")
    table = "vzp-diabetes-devices"
    a.same(table, "vzp_code", "all", {r["vzp_code"] for r in a.rows(table)}, set(now))
    for r in a.rows(table):
        if r["vzp_code"] in now:
            compare_item(a, table, r, now[r["vzp_code"]], [f for f in now[r["vzp_code"]] if f != "raw"])
            yearly_limit(a, table, r)

    table = "vzp-reimbursement-changelog"
    rows = a.rows(table)
    editions = json.loads((a.processed / f"{table}.json").read_text())["editions"]
    newest = max(e["version"] for e in editions)
    compared = {e["version"] for e in editions if e["compared"]}
    in_newest = {(r["vzp_code"], r["change_type"], r["changed_field"]) for r in rows
                 if r["current_version"] == newest}
    for r in rows:
        a.cell(table, "previous_version", r["vzp_code"], r["previous_version"], r["current_version"] - 1)
        # A wrong number can still be the number of another edition, so the newest one must be given
        # exactly to the changes found between the two kept files.
        key = (r["vzp_code"], r["change_type"], r["changed_field"])
        right = (key in in_newest) == changed_between(r, before, now)
        a.same(table, "current_version", r["vzp_code"], right and r["current_version"] in compared, True)
    latest = [r for r in rows if r["current_version"] == newest]
    watched = {r["vzp_code"] for r in latest}
    for kind, codes in (("added", set(now) - set(before)), ("removed", set(before) - set(now))):
        published = {r["vzp_code"] for r in latest if r["change_type"] == kind}
        a.same(table, "change_type", kind, published, codes & watched)
        # Only watched categories are listed; an unlisted code must belong to another category.
        for code in codes - watched:
            if a.rules["catalogue"].get(code) not in ("other_diabetes", "non_diabetes_infusion"):
                a.fail(table, "change_type", code, f"{kind} in the catalogue but not in the change list")
    fields = ["name", "reimbursement_group", "effective_date", "pack_size", "reimbursement_czk", "max_copay_czk",
              "quantity_limit", "period_months"]
    for i, r in enumerate(rows):
        if r["current_version"] < newest - 1 or (r["change_type"] == "removed" and r["current_version"] != newest):
            a.unchecked[table].add(i)  # its edition is no longer in the raw folder; checked when it was new
            continue
        source = before if r["change_type"] == "removed" or r["current_version"] == newest - 1 else now
        if r["vzp_code"] in source:
            compare_item(a, table, r, source[r["vzp_code"]], fields)
            yearly_limit(a, table, r)
        else:
            a.fail(table, "vzp_code", r["vzp_code"], "not in the edition it is said to come from")


def run(a, raw):
    sites = load_sites(a.con)
    clinics(a, sites)
    networks(a, sites)
    vzp(a, raw)
