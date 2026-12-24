# `t1d-cz-data` Agent Instructions

Reproducible open-data repository for **type 1 diabetes (ICD-10 `E10`) in Czechia**, built exclusively from official Czech public health registers (UZIS CR and VZP CR) on Node 26 LTS. These rules apply equally to human contributors and coding agents.

## Modular Agent Skills (`.agents/skills/`)

Load only the skill relevant to your task:

- **Register analytics, cohorts, VZP classification, SZV labels:** `.agents/skills/t1d-cz-registers/SKILL.md` (with `references/uzis-vzp-codebooks.md`)
- **Czech legal basis, GDPR zero-PII, `< 5` SDC suppression, licensing:** `.agents/skills/t1d-cz-legal-privacy/SKILL.md`
- **Safe HTTPS fetching, Zod v4 contracts, modularity, docs SRI, CI/CD:** `.agents/skills/t1d-cz-pipeline-security/SKILL.md`
- **DIA/NKOD DCAT-AP-CZ, Frictionless v2, CSVW, Parquet, Vega-Lite/SVG, editorial rules:** `.agents/skills/t1d-cz-open-standards/SKILL.md`
- **Clinical interpretation audit, chart clarity & anomaly verification issues:** `.agents/skills/t1d-cz-interpretation-audit/SKILL.md`
- **Independent auditor persona (zero-trust raw recomputation, adversarial SDC, standards & release audit):** `.agents/skills/t1d-cz-auditor/SKILL.md`
- **QA & test-rigor guardian persona (oracle/mutation testing, zero-cache fresh-clone onboarding, real `examples/` execution):** `.agents/skills/t1d-cz-qa-test-guardian/SKILL.md`
- **Biostatistician & mathematician persona (Wilson CIs, repeated-measures dependence, ITT denominators, Simpson's paradox, ESP 2013):** `.agents/skills/t1d-cz-biostat-mathematician/SKILL.md`
- **Bilingual clinical & terminology editor persona (ADA/EASD/ISPAD English, natural Czech, CZ/EN factual parity):** `.agents/skills/t1d-cz-bilingual-clinical-editor/SKILL.md`

## Core Commands

```bash
pnpm install           # installs dependencies and activates .githooks automatically
pnpm validate          # all tests (unit, Zod, SDC, DIA CSV, Parquet, Vega-Lite CS+EN, examples, fresh-clone, legal, SRI, zero-PII, editorial) + coverage floor (lines 97 %, branches 85 %, functions 93 % in `package.json`; raise it, never lower it) + tsc + prettier + knip (unused files, exports and dependencies) (~15 s, no raw download needed)
pnpm scan:secrets      # local gitleaks secret scan (optional locally; mandatory in CI)
pnpm lint:actions      # actionlint (+ shellcheck) and zizmor over workflows, actions and Dependabot (optional locally; mandatory in CI)
pnpm check:datapackage # frictionless validate data/datapackage.json against the Data Package standard (optional locally; mandatory in CI)
pnpm export:standards  # regenerate Frictionless, CSVW, DCAT-AP-CZ, Parquet, 2 Excel workbooks (20/55 sheets) & SHA256SUMS after schema/data edits
pnpm render:charts     # regenerate 60 WCAG-accessible SVG charts (30 CS + 30 EN) & visualizations/en/*.vl.json from visualizations/*.vl.json
pnpm vendor:charts     # after a Vega version change: copy libraries to docs/vendor/ and rewrite SRI
pnpm probe:sources     # lightweight HEAD + VZP version check (~10 KB, ~5s) against provenance.json
pnpm verify:sources    # live content truth check of cited Czech laws (e-sbirka.cz JSON API), GDPR & external fact pages
pnpm ops:cz            # data refresh, NZIP facts and data PR from a Czech network: ÚZIS answers nothing else (--dry-run, --full)
pnpm audit:cells       # recomputes every published number in Python and DuckDB from .local/raw/ (needs uv; --self-test damages each column and must find it)
pnpm audit:raw         # independent zero-trust recomputation from .local/raw/ (imports zero src/ code) against published JSONs
pnpm audit:web         # Playwright visual, interactive, 2x PNG export & WCAG 2.1 AA a11y audit across 8 routes x 3 viewports (24 checks) + layout shift (CLS < 0.1 with slow data and fonts, every page x phone/tablet/desktop); `--preset pr` or `--pages/--browsers/--widths/--schemes` run a subset
pnpm fonts:fit         # after changing docs/fonts/*.woff2: measures the fallback faces from the page text and prints them to paste into docs/styles.css (tests/web/font-fallbacks.test.ts fails until then)
pnpm mcp:stdio         # local read-only MCP 2025-06-18 STDIO server (Zed, Claude Desktop, Claude Code, Cursor, Gemini CLI)
pnpm mcp:http          # local read-only Streamable HTTP MCP server on http://127.0.0.1:8787/mcp (with Host + Origin DNS-rebinding guard)
pnpm refresh           # polite fetch -> 52-table SQLite/VZP pipeline -> CSV/JSON/Parquet/Excel/DCAT/SVG + reports (only when ingestion changes)
```

## Cross-Domain Change-Impact Matrix

Keep every layer coupled so editing one domain never silently breaks another:

| If you edit...                                                                       | Regenerate & sync                                                                                                                                         | Automated guard in `pnpm validate`                                                                   |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `src/uzis-*.ts`, `src/vzp.ts`, `src/clinics.ts`, `src/sdc.ts`                        | `pnpm build:data && pnpm export:standards && pnpm render:charts && pnpm report` + sync headline figures in `README.md`, `README.en.md`, `docs/index.html` | `data-quality`, `sdc-adversarial`, `integrity-and-parity`, `standards`, `visualizations`, `examples` |
| `src/schemas*.ts`                                                                    | `pnpm export:standards` + check `examples/*`, `visualizations/*.vl.json`, and `src/mcp-tool-defs.ts`                                                      | `standards`, `examples`, `visualizations`, `mcp-regressions`                                         |
| `src/llms-txt.ts`, `src/mcp-*.ts`, `workers/mcp/index.ts`                            | `pnpm sync:docs` (`docs/llms.txt`) + pure Edge `tsc --ignoreConfig ... --types "" workers/mcp/index.ts` (zero `node:*` imports)                           | `mcp-tools`, `mcp-protocol`, `mcp-worker`, `mcp-clinical-audit`, `mcp-regressions`                   |
| `visualizations/*.vl.json`, `visualizations/charts.json`, `scripts/render-charts.ts` | `pnpm render:charts && pnpm sync:docs` (README table, tab counts) + add or move the section in `docs/index.html` and `docs/en/index.html`                 | `chart-catalog`, `visualizations`, `links-and-provenance`                                            |
| `docs/fonts/*.woff2`, font stacks or text widths in `docs/styles.css`                | `pnpm fonts:fit` and paste the printed fallback faces; widths in `em`, never `ch` (the fallback's "0" is narrower)                                        | `font-fallbacks` + `pnpm audit:web` layout shift                                                     |
| `sources.json`, `LEGAL.md`, `data/LICENSE.md`                                        | Sync `src/standards.ts`, `SOURCES.md`, `DATA_CARD.md`, `README*`                                                                                          | `sources`, `standards`, `links-and-provenance`                                                       |
| `.agents/skills/*`                                                                   | Optional maintainer-only local mirror to `~/.agents/skills/*` when using local global skills                                                              | `editorial-quality`                                                                                  |

## Non-Negotiable Rules (Same for Humans & Agents)

1. **Branch, Issue & PR workflow:** work on a branch (`feat/*`, `fix/*`, `docs/*`, `data/*`, `chore/*`) and open a Pull Request using `.github/PULL_REQUEST_TEMPLATE.md`; direct pushes to `main` are blocked by `.githooks/pre-push` and branch rules. Always fill in GitHub metadata cleanly: **Issue Type** (`Task` / `Bug` / `Feature`), **labels**, **milestone**, and **assignee** on every Issue, and **labels**, **milestone**, and **assignee** on every PR. Keep the PR title and body updated whenever you push extra commits.
2. **Conventional Commits (enforced locally & in CI):** every commit subject and PR title must match `<type>(<optional-scope>): <short description>` with types `feat`, `fix`, `docs`, `data`, `chore`, `refactor`, `test`, `ci`, `security`, `perf`, or `style` (checked by `.githooks/commit-msg` and `.github/workflows/ci.yml`).
3. **Language standard (consistent across humans & agents):**
   - **English:** source code (`src/`, `scripts/`, `tests/`), dataset/column identifiers, TSDoc, code comments, `AGENTS.md`, and `.agents/skills/`.
   - **Czech (primary for repo history):** maintainer commit descriptions (after the English Conventional Commits prefix), PR titles/bodies, Issues, and release notes (Dependabot `chore(deps):` PRs stay in English). External contributors are welcome to open Issues and PRs in either Czech or English.
   - **Bilingual (Czech + English parity):** public documentation (`README.md`/`README.en.md`, `CONTRIBUTING.md`/`CONTRIBUTING.en.md`, `DATA_CARD*`), web explorer (`docs/` + `docs/en/`), and SVG charts.
4. **Tests & code quality:** every bug fix or feature in `src/` must include a unit test in the matching domain folder under `tests/` (see `tests/README.md`; `node --test`). Keep every module under `src/` `<= 580` SLOC (table schemas are split by domain into `src/schemas-*.ts` and joined in `src/schemas.ts`) and every CLI orchestrator under `scripts/` `<= 400` SLOC (SLOC = logical lines without blank and comment-only lines, enforced by `tests/quality/links-and-provenance.test.ts`). Write concise TSDoc (`/** ... */`) on exported functions and short "why" comments for non-obvious domain, legal, privacy, or performance invariants (never comments that merely restate the code).
5. **Data & privacy boundaries:** never commit raw downloads (`.local/raw/`) or `.local/t1d-cz.sqlite`; never sum unique patients across rows in UZIS NRHZS (`NR-04-82`, `NR-04-80`, `NR-04-77`); preserve `< 5` primary, complementary, secondary, and cross-table SDC suppression in every table except the six pass-through tables `t1d-devices-e10`, `t1d-devices-by-age`, `t1d-devices-quarterly`, `t1d-insulins-e10`, `t1d-insulins-by-age`, and `t1d-insulins-products-by-age`, which republish cells of `1–4` exactly as UZIS publishes them in `NR-04-82` / `NR-04-80` (the owner decides whether that exemption stays; do not widen it); allow only official Czech public HTTPS hosts in `sources.json` and `src/safe-fetch.ts`.
6. **Editorial & web standards:** keep all prose **objective, calm, and emotion-free** (no dramatic metaphors or sensational framing), always state the **exact cohort/denominator and reference year** for every statistic (never vague shorthand like "over half" without specifying of whom), explain specialized terms in `GLOSSARY.md`, use zero em-dashes (`U+2014`), zero hype emojis, zero AI buzzwords (enforced by `tests/quality/editorial-quality.test.ts`), and zero inline executable JS in `docs/index.html`. Keep web prose short: one idea per paragraph or list item in at most 60 words, sentences around 25 words and never over 40, and caps, quotas or groups in short lists, cards or `<details>` (enforced by `tests/quality/prose-length.test.ts`).
7. **Validation gate:** run `pnpm format && pnpm scan:secrets` before committing (`.githooks/pre-commit` runs fast checks: gitleaks, formatting, and TypeScript; full `pnpm validate` runs once automatically in `.githooks/pre-push` and in CI). The pre-push hook also runs `pnpm lint:actions` and `frictionless` when they are installed; CI always runs them in the required check with pinned versions (the actionlint release archive checked against its SHA-256, zizmor and Frictionless from `.github/requirements/*.txt` with `--require-hashes`). The repository allows only GitHub's own actions and a short list of named ones; any other `uses:` makes the whole workflow fail to start, so new tools come as pinned downloads, not third-party actions. Regenerate a requirements file with the command in its header and `--exclude-newer` set to 7 days ago.
8. **Stable downstream consumer contract:** external apps and websites consume verified snapshots (`data/SHA256SUMS`) and rely on the `v1.x` contract documented in `CONTRIBUTING.md` and enforced by `tests/contracts/contracts.test.ts` (including exported `ALLOWED_FACILITY_TYPES` and `NOT_A_CLINIC_HARD` in `src/clinics.ts`). Never rename or break contracted files, cohorts, or field names within `v1.x`.
9. **Derived, never hand-typed counts:** any number that changes as the repo grows (tables, sheets, charts, files, source rows, clinics) is computed. In code and tests, derive it from `DATASET_SCHEMAS`, `OVERVIEW_EXCEL_DATASETS`, `CLASSIFICATION` or `data/processed/summary-metrics.json`. In prose, `pnpm sync:docs` writes it, and `tests/quality/inventory-docs.test.ts` fails on a stale one. When a new wording is not caught, add a rule in `src/inventory-sync.ts` with a test case. Fixed facts stay fixed in tests (14 regions, 77 districts, 18 ESP age bands), because there a change means lost data.
