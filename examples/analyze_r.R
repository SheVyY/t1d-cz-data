# Ukázka rychlé analýzy t1d-cz-data v R (arrow + dplyr)
# Instalace: install.packages(c("arrow", "dplyr"))
# Spuštění z kořene repozitáře nebo z adresáře examples/: Rscript examples/analyze_r.R
# (Pro přímé čtení z webu lze lokální cestu nahradit HTTPS URL na raw.githubusercontent.com)

library(arrow)
library(dplyr)

# Automatické nalezení kořene repozitáře, aby skript fungoval jak z kořene, tak z examples/.
args <- commandArgs(trailingOnly = FALSE)
file_arg <- grep("^--file=", args, value = TRUE)
if (length(file_arg) > 0) {
  script_dir <- dirname(normalizePath(sub("^--file=", "", file_arg[1])))
  repo_root <- normalizePath(file.path(script_dir, ".."))
  if (dir.exists(file.path(repo_root, "data", "parquet"))) {
    setwd(repo_root)
  }
} else if (!dir.exists("data/parquet") && dir.exists("../data/parquet")) {
  setwd("..")
}

# 1. Přechod 14-25 let (muži čistě na inzulinu; NA u věku 16 = ochrana < 5 SDC)
transition <- read_parquet("data/parquet/t1d-ndr-transition.parquet")
print(
  transition |>
    filter(sex == "male") |>
    select(age, patient_years, pct_any_sensor, pct_pump, sensor_dropped_next_year_pct)
)

# 2. Hospitalizace s hlavní diagnózou E10 od roku 2015
hosp <- read_parquet("data/parquet/t1d-hospitalizations-e10.parquet")
print(hosp |> filter(year >= 2015) |> select(year, total_cases, urgent_cases, youth_0_19_cases))

# 3. Hrazené CGM senzory s přepočtem na 1 měrnou jednotku (pack_size = MJD)
vzp <- read_parquet("data/parquet/vzp-diabetes-devices.parquet")
print(
  vzp |>
    filter(category == "cgm_sensor", reimbursement_czk > 0) |>
    select(vzp_code, name, manufacturer_name, pack_size, unit_reimbursement_czk, unit_max_copay_czk) |>
    arrange(unit_max_copay_czk, unit_reimbursement_czk)
)
