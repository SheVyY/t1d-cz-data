# Ukázky analýzy dat (`examples/`)

Hotové příklady pro rychlé zpracování všech 48 předpočítaných Apache Parquet tabulek z `data/parquet/` v **DuckDB (SQL)**, **Pythonu** a **R** bez nutnosti instalovat Node.js nebo stahovat surové registry ÚZIS.

## 1. DuckDB / SQL ([`duckdb_queries.sql`](./duckdb_queries.sql))

Spuštění lokálně z kořene repozitáře (vyžaduje `duckdb`):

```bash
duckdb < examples/duckdb_queries.sql
```

Obsahuje 10 hotových dotazů: přechod 14–25 let, krajské rozdíly u dětí 0–19 let, hrazené CGM senzory s přepočtem na 1 kus, aktivně hrazené inzulinové pumpy, uzavřenou longitudinální kohortu přechodu (`t1d-ndr-transition-cohort.parquet`), nosní vs. injekční záchranný glukagon (`t1d-insulins-products-by-age.parquet`), čtvrtletní nástup moderních CGM senzorů (`t1d-devices-quarterly.parquet`), věk při prvním záchytu čistě na inzulinu (`t1d-ndr-onset-by-age.parquet`), akutní hospitalizace pro diabetickou ketoacidózu `E10.1` DKA a kóma `E10.0` (`t1d-hospitalizations-e10-subcodes.parquet`) a roční úhrady všech 7 českých zdravotních pojišťoven za pomůcky sk. 05 (`t1d-devices-by-insurer.parquet`). Všechny SQL dotazy jsou v CI spouštěny nad reálnými Parquet soubory přes emulaci v `node:sqlite`, zatímco ukázky v Pythonu a R se v CI kontrolují syntakticky a proti schématům (`tests/standards/examples.test.ts`).

Bez klonování repozitáře lze tabulky dotazovat i přímo přes HTTPS v [DuckDB Wasm Shell](https://shell.duckdb.org/):

```sql
SELECT *
FROM read_parquet('https://raw.githubusercontent.com/SheVyY/t1d-cz-data/main/data/parquet/t1d-ndr-transition-cohort.parquet')
WHERE cohort_id = 'cohort_2018_age14' AND sex = 'all'
ORDER BY year;
```

## 2. Python ([`analyze_python.py`](./analyze_python.py))

```bash
pip install pandas pyarrow
python3 examples/analyze_python.py
```

## 3. R ([`analyze_r.R`](./analyze_r.R))

```r
install.packages(c("arrow", "dplyr"))
```

```bash
Rscript examples/analyze_r.R
```

## Dvě metodická pravidla při práci s tabulkami

1. **Nikdy nesčítejte unikátní pacienty napříč řádky** v sadách ÚZIS `NR-04-*` (`t1d-devices-*`, `t1d-insulins-*`, `t1d-procedures-*`, `t1d-patients-by-specialty`): jeden pacient může během roku přejít mezi senzory, kombinovat bazální a bolusový inzulin nebo navštívit více odborností.
2. **Prázdná hodnota (`NULL` / `NaN` / `NA`)** ve vlastních agregacích NDR a NRHOSP značí ochranu malých skupin (`< 5` SDC, viz sloupec `suppression_flag`), nikoliv nulu.

---

### Quick Start (English)

All 48 published tables under `data/parquet/` can be queried directly via [`duckdb_queries.sql`](./duckdb_queries.sql), [`analyze_python.py`](./analyze_python.py) (`pandas` + `pyarrow`), or [`analyze_r.R`](./analyze_r.R) (`arrow` + `dplyr`). Every SQL query runs in CI against published Parquet files via `node:sqlite` emulation, while the Python and R scripts are validated for syntax and column/schema parity in `pnpm validate`. Never sum unique patients across rows in `NR-04-*` tables, and treat `NULL`/`NA` in NDR and NRHOSP aggregations as `< 5` small-cell suppression rather than zero.
