[Čeština](./CONTRIBUTING.md) · **English**

# How to contribute

This project is not meant to be a solo effort. Every factual comment, data correction, methodology note, new chart or tip for another official Czech source is welcome, whether you are a doctor, nurse, data analyst, journalist, developer, patient or parent.

> This is a translation. If it differs from the [Czech version](./CONTRIBUTING.md), the Czech version applies.

## 1. Where to start, depending on what you want to change

### Path A: Nothing to install (1 minute, for doctors, journalists, parents and readers)

- **A question, an idea or a discussion about interpretation:** write in [GitHub Discussions](https://github.com/SheVyY/t1d-cz-data/discussions).
- **A wrong number, a wrong VZP or ÚZIS code, or a new source:** open a [GitHub Issue](https://github.com/SheVyY/t1d-cz-data/issues/new/choose) with the matching template.
- **A typo or unclear wording:** click the pencil icon (_Edit this file_) on GitHub on any `.md` file (`README.md`, `METHODOLOGY.md`, `GAPS.md` and others). GitHub creates the fork, branch and Pull Request for you.
- **Language convention:** Issues and Pull Requests are welcome in both Czech and English. Maintainer commits, PRs, release notes and default templates are written in Czech (with English Conventional Commits prefixes), while code, tests, dataset schemas and `AGENTS.md` are in English.

### Path B: Data analysis without Node.js (data analysts and journalists)

All 50 tables are already computed in `data/parquet/`, `data/processed/` (UTF-8 CSV) and in Excel (`data/excel/t1d-cz-prehled.xlsx` with 20 sheets and `data/excel/t1d-cz-data.xlsx` with 53 sheets, both with a `Slovníček sloupců` sheet that explains the columns). For a quick start, copy queries from [`examples/duckdb_queries.sql`](./examples/duckdb_queries.sql), [`examples/analyze_python.py`](./examples/analyze_python.py) or [`examples/analyze_r.R`](./examples/analyze_r.R).

### Path C: Local development in 2 minutes (developers)

You only need **Node `26.x`** (the version is pinned in both `.nvmrc` and `.node-version`, so `nvm use` or `fnm use` works immediately) and `pnpm`. Node 26 LTS runs TypeScript natively and ships built-in `node:sqlite` and `node:test`, avoiding any bundler, transpiler, or native C++ SQLite addon. If your machine is on an older Node LTS, you can open the ready-made [`.devcontainer/`](./.devcontainer/devcontainer.json) in VS Code Dev Containers or GitHub Codespaces with Node 26 and Python 3.12 pre-installed.

```bash
git clone https://github.com/SheVyY/t1d-cz-data.git
cd t1d-cz-data
npm install -g pnpm@12.18.0
pnpm install        # installs dependencies and turns on the local .githooks
pnpm validate       # tests + coverage floor + TypeScript + Prettier + knip (about 15 s, no raw data download)
```

- **To change code, tests, documentation, the website (`docs/`) or charts, you do not need the raw ÚZIS data.** The processed tables are in the repository, so `pnpm validate` and `pnpm render:charts` run offline right away.
- **Only when you change how raw ÚZIS, VZP or SÚKL registers are parsed:** run `pnpm refresh` (it downloads about 1.5 GB of official files into `.local/raw/`, roughly 750 MB for ÚZIS and VZP alone, at a polite pace and recomputes all 50 tables, the standards, the reports and the SVG charts). To check for source changes without downloading, use `pnpm probe:sources`.
- **When you change a schema in `src/schemas-*.ts`:** run `pnpm export:standards` (it regenerates CSVW, `datapackage.json`, `catalog.dcat.jsonld`, Parquet, Excel and `data/SHA256SUMS`).
- **When you change a chart in `visualizations/*.vl.json`:** run `pnpm render:charts`.
- **When you add or move a chart:** list it in `visualizations/charts.json` (topic, chart form and why) and run `pnpm sync:docs`. The table in `visualizations/README.md` and the tab counts on the website are generated from it. A new chart takes the next free number.
- **Live check of laws and external facts:** run `pnpm verify:sources` (it checks the current wording and the cited sections on `e-sbirka.gov.cz` and EUR-Lex, and the content of key external pages).
- **Secret scan:** if you have `gitleaks` installed, you can run `pnpm scan:secrets` (optional; CI always runs it).
- **Workflow, data package, and citation checks:** if you have `actionlint`, `shellcheck`, `zizmor`, `frictionless`, and `cffconvert` installed, run `pnpm lint:actions`, `pnpm check:datapackage`, and `pnpm check:citation` (optional; the pre-push hook runs them on its own, CI always runs them). You can install them with, for example, `brew install actionlint shellcheck`, `uv tool install zizmor`, `uv tool install frictionless`, and `uv tool install cffconvert`.

> **Note on issue history:** Issue and Pull Request numbers up to `#29` cited in older `CHANGELOG.md`, `DATA_CHANGELOG.md`, and documentation entries refer to private pre-release history before public release `v1.0.0`.

## Stable contract for data reusers

External websites, analyses and apps can read selected files directly and check them against `data/SHA256SUMS`. The files, fields, cohorts and constants in the contract are stable within version `v1.x`. A rename needs a new major version `v2.0`. A type change, or a field that may newly be `null`, is a breaking change: it is listed in `CHANGELOG.md` and the specification `tests/contracts/contract-spec.ts` changes with it. Removed columns receive at least one minor deprecation release before removal, and every substantive correction to a published figure is announced in `DATA_CHANGELOG.md` and release notes.

The full list of files and fields is kept in one place, in the [Czech version of this file](./CONTRIBUTING.md#stabilní-kontrakt-pro-externí-odběratele-dat). It is generated from `tests/contracts/contract-spec.ts`, and the file paths, field names and types are the same in every language.

**Suggested short credit line for websites and articles (CC BY 4.0):**

- **Czech:** `Zdroj: t1d-cz-data (zpracováno z otevřených dat ÚZIS ČR, ČSÚ, VZP ČR a SÚKL), licence CC BY 4.0, https://github.com/SheVyY/t1d-cz-data`
- **English:** `Source: t1d-cz-data (processed from official Czech ÚZIS ČR, CZSO, VZP ČR, and SÚKL open registers), CC BY 4.0, https://github.com/SheVyY/t1d-cz-data`

## 2. Where to find a first task

Look at the [open Issues](https://github.com/SheVyY/t1d-cz-data/issues) (including the plan for `v1.2`: the SÚKL shortages watcher `#1` or 4-character mortality `NR-06-34` `#5`). Small fixes help too: an unclear sentence, a missing English translation or a practical analysis example for `examples/`.

## 3. Rules for Pull Requests and repository protection

Every contribution goes through automated CI checks and a manual review by the maintainer (`CODEOWNERS`), so the data stays reliable and safe:

1. **Always through your own branch and Pull Request:** direct pushes to `main` are blocked by the local hook `.githooks/pre-push` and by the branch rules on GitHub. Use branch names `feat/...`, `fix/...`, `docs/...` or `data/...`.
2. **Safe runs for forks:** automated tests for external PRs run with `read` permission only, without access to secrets, and with GitHub Actions pinned to a 40-character SHA.
3. **Only official Czech public sources:** `sources.json` and the HTTPS allowlist in `src/safe-fetch.ts` contain only official domains of Czech authorities and insurers (`datanzis.uzis.gov.cz`, `data.mzcr.cz`, `data.csu.gov.cz`, `www.vzp.cz`, `media.vzpstatic.cz`, `opendata.sukl.gov.cz`).
4. **Polite downloads:** every new source needs a defined `fetchPolicy` (`immutable`, `yearly`, `quarterly` or `monthly`), must support conditional headers (`ETag` / `If-Modified-Since`) and must keep a delay between requests.
5. **No raw data or personal data in Git:** downloaded `.csv.gz` and `.xlsx` files and the local SQLite database belong only in `.local/` (listed in `.gitignore`). On every PR, CI runs `gitleaks`, `actionlint`, `zizmor`, `frictionless`, CodeQL SAST and `tests/quality/data-quality.test.ts` (privacy and `< 5` small-cell checks). See [`tests/README.md`](./tests/README.md) for the test suite layout.
6. **Method and writing rules:**
   - Never add up unique patients (`rok_kod_vek`, `rok_kod_doklad_diagnoza`, `pocet_pacientu`) across different codes, medicines or procedures.
   - Never add rankings of specific clinics or treatment advice.
   - Register every new output table in the matching `src/schemas-<domain>.ts` (add a new file to `src/schemas.ts`) and run `pnpm export:standards`.
   - Write plainly and clearly, without stock phrases (checked by `tests/quality/editorial-quality.test.ts`).

## 4. Standard for commits, comments and tests

The repository follows a standard that is checked automatically, so it stays consistent as more people contribute:

- **Conventional Commits (locally and in CI):** all commits and Pull Request titles use the format `<type>(<scope>): <short description>`, for example `fix(sdc): doplnit křížovou ochranu okresů`, `feat(data): přidat názvy okresů`, `docs: zpřesnit metodiku hospitalizací`. Allowed types: `feat`, `fix`, `docs`, `data`, `chore`, `refactor`, `test`, `ci`, `security`, `perf`, `style`. The local hook `.githooks/commit-msg` (on after `pnpm install`) and CI check the format, CI also for the PR title.
- **Tests with every logic change:** every bug fix or new feature in `src/` needs a matching unit test in `tests/` (`node --test`).
- **Comments say "why", not "what":** do not write comments that repeat the code. Use short TSDoc comments (`/** ... */`) on exported functions, and short comments that explain non-obvious method, legal, security or performance rules (for example why no copayment is computed when `reimbursement_czk === 0`, or why named bit constants are used). Modules in `src/` stay under 580 logical lines and scripts in `scripts/` under 400 (blank and comment lines not counted; a test checks this).
- **A current, factual PR description:** if you add commits to an open PR, update its description too, so the public history stays accurate and easy to follow.
