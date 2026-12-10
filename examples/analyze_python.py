"""Ukázka rychlé analýzy dat t1d-cz-data v Pythonu (pandas / pyarrow).

Instalace: pip install pandas pyarrow
Spuštění z kořene repozitáře: python3 examples/analyze_python.py
"""

from pathlib import Path
import pandas as pd

# Lokální cesta (po naklonování repa); pro přímé čtení přes HTTPS lze nahradit BASE:
# BASE = "https://raw.githubusercontent.com/SheVyY/t1d-cz-data/main/data/parquet"
PARQUET_DIR = Path(__file__).resolve().parent.parent / "data" / "parquet"

# 1. Přechod z dětské do dospělé péče (14-25 let, muži čistě na inzulinu, bez vlivu GDM)
# Poznámka: prázdné hodnoty (NaN) u věku 16 jsou potlačeny pod ochranou malých buněk (< 5 SDC).
transition = pd.read_parquet(PARQUET_DIR / "t1d-ndr-transition.parquet")
male_trans = transition[transition["sex"] == "male"]
print("=== Přechod 14-25 let (muži čistě na inzulinu, NR-18-01) ===")
print(
    male_trans[
        ["age", "patient_years", "pct_any_sensor", "pct_pump", "sensor_dropped_next_year_pct"]
    ].to_string(index=False)
)

# 2. Krajské přehledy u dětí 0-19 let čistě na inzulinu v nejnovějším dostupném roce (řazeno abecedně, s 95% Wilsonovým CI bez žebříčků)
# Poznámka: NaN v pct_pump / pct_any_sensor označuje ochranu malých buněk (< 5 SDC, viz suppression_flag).
regions = pd.read_parquet(PARQUET_DIR / "t1d-ndr-by-region.parquet")
latest_year = int(regions["year"].max())
youth = regions[
    (regions["year"] == latest_year)
    & (regions["cohort"] == "youth_0_19_insulin_only")
    & (regions["region_code"] != "CZ099")
].sort_values("region_name", ascending=True, na_position="last")

print(f"\n=== Krajské přehledy u mládeže 0-19 čistě na inzulinu ({latest_year}) ===")
print(
    youth[
        [
            "region_name",
            "suppression_flag",
            "patients",
            "pct_pump",
            "pct_pump_ci_low",
            "pct_pump_ci_high",
            "pct_any_sensor",
        ]
    ].to_string(index=False)
)

# 3. Aktivně hrazené inzulinové pumpy z VZP sk. 05 včetně doplatků a cyklu (period_months / UHR2)
vzp = pd.read_parquet(PARQUET_DIR / "vzp-diabetes-devices.parquet")
pumps = vzp[(vzp["category"] == "insulin_pump") & (vzp["reimbursement_czk"] > 0)].sort_values(
    "max_copay_czk", na_position="last"
)
print("\n=== Aktivně hrazené inzulinové pumpy VZP (sk. 05) ===")
print(
    pumps[
        [
            "vzp_code",
            "name",
            "manufacturer_name",
            "reimbursement_czk",
            "max_copay_czk",
            "period_months",
            "approval_flag",
        ]
    ].to_string(index=False)
)
