---
name: t1d-cz-pipeline-security
description: Maintains hardened HTTPS fetching, Zod v4 runtime contracts, fail-fast CSV header guards, Node 26 modularity, docs SRI security, OpenSSF GitHub Actions hardening, and the read-only Edge MCP server in t1d-cz-data. Use when editing src/safe-fetch.ts, src/contracts.ts, src/mcp-*.ts, workers/mcp/, scripts/, tests/, docs/app.js, or .github/workflows/.
---

# Pipeline Engineering, Contracts & AppSec (`t1d-cz-data`)

Security and software engineering invariants for the Node 26 TypeScript pipeline and CI/CD.

## 1. Hardened polite HTTPS fetcher (`src/safe-fetch.ts`)

1. **Strict host allowlist:** only HTTPS to `datanzis.uzis.gov.cz`, `data.mzcr.cz`, `data.csu.gov.cz`, `www.vzp.cz`, `media.vzpstatic.cz`, and `opendata.sukl.gov.cz` (`ALLOWED_HOSTS`). Reject non-HTTPS, non-default ports (`parsed.port !== ""`), embedded credentials (`user:pass@`), and redirects outside the allowlist.
2. **Redirect handling:** follow only `301`, `302`, `303`, `307`, `308` (never treat `304 Not Modified` as a redirect). Cancel unconsumed `response.body` streams and enforce `maxBytes` on both binary and text fetches.
3. **Polite caching, lightweight HEAD probe & resumable retries:**
   - `immutable` archives send 0 network requests once local SHA-256 passes.
   - Live sources respect cadence TTL (`yearly` 30d, `quarterly` 7d, `monthly` 24h), `ETag`/`If-Modified-Since`, 1.5s per-host delay, `Retry-After`, and total deadline.
   - Always verify local SHA-256 before TTL skip and before accepting `304` (protects against corrupted `actions/cache`), and preserve `dispatcher` on recursive `304` hash-mismatch re-downloads in `src/safe-fetch.ts`. Write downloads via random `.tmp` with `flags: "wx"` then `rename`.
   - Every fetch and HEAD goes through `retryingDispatcher` (`src/retrying-dispatcher.ts`, undici `RetryAgent`): up to 6 retries with backoff on dropped connections, `429` and `5xx` (honouring `Retry-After`), and a body cut mid-download resumes with `Range` + `If-Match` against the `ETag` instead of starting from zero (#263). Each repeated attempt is logged. Do not write retry loops of our own; `safeDownloadFile` makes one attempt, cleans its `.tmp` on failure and never retries allowlist, 4xx, `maxBytes`, or magic-byte errors. `tests/download-resume.test.ts` proves the resume against a real local server.
   - Gate the daily scheduled `refresh-data.yml` (`17 6 * * *`) with `pnpm probe:sources` (`src/probe.ts`, `scripts/probe-sources.ts`): ~10 KB `HEAD` + VZP version check against `provenance.json`; skip cache restore and 50M-row rebuild when unchanged. The probe passes the changed keys as `FETCH_FORCE`, so `fetch:sources` bypasses the cadence TTL only for those. It also lists the ÚZIS dataset folders and `Archiv/` (`src/archive-watch.ts`) and flags files that neither `sources.json` nor `.github/archive-watch.json` knows, frozen archives whose upstream bytes moved, a missing VZP closing snapshot and dead sources; `source-watch` keeps one issue for them and closes it when the findings are gone. The daily cost is the probe only; never add a daily full download of monthly/yearly UZIS/VZP registers. A second schedule, `23 7 1 * *`, sets `FULL_REFRESH` and a 60-minute job limit (the daily run keeps 25) and runs the full download once a month as a backstop for a source that fixes a file without changing `ETag`, `Last-Modified` or size; keep that cron string, the `FULL_REFRESH` expression and the `timeout-minutes` expression in step (`tests/workflow-schedule.test.ts`). Crons avoid minute 0, which GitHub often delays by hours. A large file sets its own per-file limit with `downloadTimeoutMs` in `sources.json` (SÚKL yearly zips of ~60 MB, #263); a timeout error names the URL (`describeTimeout`). `fetchForce` never forces a source with a pinned `sha256`, so a moved or deleted archive cannot fail that run (the daily watch reports it).

## 2. Runtime contracts, fail-fast parsers & modularity

1. **Zod v4 at every external boundary (`src/contracts.ts`):** validate `sources.json`, `manifest.json`, `provenance.json`, and core processed JSON outputs. Never rely on unchecked `JSON.parse(...) as T`.
2. **Fail-fast parsers, SHA-256 verification & ZIP determinism:** every `streamCsvRows` reader must pass `requiredHeaders` via `assertRequiredHeaders()`, reject column-count mismatches and unclosed CSV quotes (`src/csv.ts`), and destroy streams in `finally`. `parseVzpDiabetesXlsx` enforces required columns (`KOD`, `NAZ`, `TYP/SKUP`, `UHS`, `MFC`, `UHR1`, `MJD`, `DAT`), non-empty Group 05 output, and `>= 95%` fill on `UHS`/`MFC`; `resolveVzpLatestUrl` rejects missing links, unallowlisted hosts, and version downgrades. `build-dataset.ts` and `diff-vzp.ts` verify disk SHA-256 against `manifest.json` before writing outputs. `export-standards.ts` normalizes `.xlsx` ZIP DOS timestamps (validating EOCD comment length & LFH) and `diff-vzp.ts` reads `SOURCE_DATE_EPOCH` / `provenance.json` so full `data/SHA256SUMS` is bit-reproducible.
3. **Node 26 onboarding & no `corepack`:** Node 26 dropped `corepack`; document `npm install -g pnpm@12.18.0` in `CONTRIBUTING.md` and devcontainer.
4. **Separate narrative parity from hard invariants:** keep prose count checks in `tests/narrative-parity.test.ts` and chart-text checks in `tests/chart-text-parity.test.ts` so `refresh-data.yml` enforces all data/SDC/schema/SVG/Excel invariants as a hard gate while opening a Draft PR (preserving maintainer commits, sanitizing backticks, and updating PR body/draft state via `gh pr edit` / `gh pr ready --undo`) when only hand-written prose drifts. The PR body comes from `scripts/refresh-summary.ts` (`src/refresh-summary.ts`): changed sources, changed tables, warnings for shrinking tables or a lost first/last year, and texts in `src/schemas.ts` that still name the old last year; a warning or such a text sets `needs_review` and keeps the PR a draft. A failed scheduled run opens or comments on one issue that names the failed step (`notify-failure`, `actions: read` + `issues: write`, runs no repo code); `verify-sources.yml` does the same for the monthly law and link check. In `codeql.yml`, map SARIF `run.tool.driver.rules[].defaultConfiguration.level` when `result.level` is omitted.
5. **No god-files, acyclic imports & fail-fast exports:** keep every module under `src/` (excluding declarative `src/schemas.ts`) at `<= 580` SLOC (logical lines without blanks/comments) and keep the `src/` import graph strictly acyclic (zero circular dependencies; both enforced by `tests/links-and-provenance.test.ts`). Keep fail-fast guards in `scripts/export-standards.ts` (throw on unexpected `null`/`undefined` in non-nullable Parquet columns and on missing dataset files unless `--allow-partial` is passed). Reuse shared formatting helpers in `src/text-format.ts` (`escapeXml`, `formatMarkdownTable`), write concise TSDoc (`/** ... */`) on exported functions, use named constants instead of magic bitmasks, and add short "why" comments for non-obvious domain/security/privacy invariants.
6. **Strict TypeScript & Node 26:** keep `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noUnusedLocals`, `noUnusedParameters`, `erasableSyntaxOnly`, and `verbatimModuleSyntax` enabled, with `.node-version` set to `26`. Note that `pnpm fetch` is a pnpm built-in; invoke the fetch script with `pnpm fetch:sources`.

## 3. GitHub Actions, fork-PR safety & static site (`docs/`)

1. **GitHub Actions (OpenSSF):**
   - Pin every action to a 40-char commit SHA (`sha_pinning_required: true` is enforced at repo level).
   - Set top-level `permissions: {}` and grant minimal job-level permissions. Never use `pull_request_target` or interpolate untrusted event strings into `run:`.
   - Use `persist-credentials: false` and `pnpm install --frozen-lockfile --ignore-scripts`.
   - Keep `ci.yml` in one fast job (`Testy, typy, formátování a tajemství`, ~1 min) and always run `Gitleaks` strictly AFTER `pnpm validate` (`gitleaks-action` writes `results.sarif`, which fails `prettier --check .` if run before).
   - Keep `codeql.yml`, `scorecard.yml`, `pages.yml`, and `refresh-data.yml` visibility-aware and path-filtered so no workflow runs needlessly (e.g., no CodeQL on pure HTML without inline JS, no Pages deploy on non-site `.md`, no timestamp-only refresh PRs, and idempotent retry on `gh pr create`). Keep `AGENTS.md`, `CLAUDE.md`, and `.github/copilot-instructions.md` aligned as one source of truth.
2. **Static bilingual explorer (`docs/`, 4 CS + 4 EN routes):**
   - Keep HTML (`docs/index.html`, `pomucky.html`, `okresy.html`, `metodika.html`, and `docs/en/*`), `docs/styles.css`, `docs/app.js`, and `docs/explorer-logic.mjs` strictly separated with zero inline executable JS.
   - Subpages (`pomucky`, `okresy`, `metodika` and EN mirrors) load zero Vega CDN scripts (`script-src 'self'`). On `index.html` / `en/index.html`, every Vega CDN `<script>` requires exact semver `x.y.z`, `integrity="sha384-..."`, `crossorigin="anonymous"`, and `referrerpolicy="no-referrer"`.
   - **Strict CSP Vega-Lite data loading:** in `docs/app.js`, fetch CSVs and inject parsed row objects directly as `data.values` (never let Vega-Lite fetch `.csv` URLs directly, which triggers `d3-dsv` `new Function` `EvalError` under `script-src` without `unsafe-eval`).
   - Keep `compareNullableNum` (`NULLS LAST` in both `asc` and `desc`), `getCompatibleTransmittersForSensor`, and `formatDaysCount` unit-tested in `docs/explorer-logic.mjs`, and verify all 8 routes across 24 viewports with `pnpm audit:web` (`dataMarks >= 1`, `overflow = 0`, `errors = 0`).
   - Validate all dynamic `provenance.json` links against `https:` and the official domain allowlist before inserting into DOM.

## 4. Read-only MCP server & Cloudflare Worker (`src/mcp-*.ts`, `scripts/mcp-server.ts`, `workers/mcp/`)

1. **Zero-Node Edge purity:** `workers/mcp/index.ts`, `src/portal-constants.ts`, `src/llms-txt.ts`, and every `src/mcp-*.ts` module must contain zero `node:*` imports and never import Node-only `src/standards.ts` or `src/summary-metrics.ts`. Verify standalone Edge compilation with `tsc -p tsconfig.edge.json` (wired directly into `pnpm check-types` and `pnpm validate`).
2. **Protocol & AppSec boundaries (`MCP 2025-06-18`):**
   - Load data files exclusively through `MCP_ALLOWED_FILES` (derived from `DATASET_SCHEMAS` + `summary-metrics.json`), and derive dynamic table counts from `DATASET_SCHEMAS.length` in MCP tool descriptions and instructions (never hardcode table counts or static headline figures in `src/mcp-tool-defs.ts`).
   - Enforce `Host` and `Origin` allowlists (`403`) on localhost Streamable HTTP against DNS rebinding, strict `application/json` (`415`), `MCP-Protocol-Version` validation (`400`), safe URL validation (`400` on malformed request URLs in `src/mcp-protocol.ts`), `405` on `GET text/event-stream` and `DELETE /mcp`, `Access-Control-Expose-Headers: MCP-Protocol-Version`, `X-Content-Type-Options: nosniff` on early HTTP `400`/`403`/`404` responses, and JSON-RPC `-32603` (with a sanitized message) on upstream `resources/read` I/O failures. Wrap the localhost HTTP handler in `scripts/mcp-server.ts` in a `try/catch` error boundary returning clean JSON-RPC `400`/`500` responses without crashing the server.
   - Stream incoming HTTP request bodies through `readLimitedText()` (Web Streams `getReader()` + upfront `Content-Length` check) so payloads over `MCP_MAX_BODY_BYTES` (64 KB) abort immediately with `413` before buffering into Worker RAM.
   - In STDIO mode (`scripts/mcp-server.ts --stdio`), write zero diagnostics to `stdout` (reserved exclusively for JSON-RPC), resolve `data/processed` relative to script path so clients can spawn it from any `cwd` with empty `env`, and check file `mtimeMs` in `createDiskLoader()` so fresh local builds serve immediately without restarting the client.
3. **Query, geography & caveat guardrails (`src/mcp-geo.ts`, `src/mcp-market-tools.ts`, `src/mcp-clinical-caveats.ts`):**
   - Check `PLACE_ALIASES` before prefix rewriting in `normPlace()`, and require unambiguous single-region resolution (`resolveSingleRegion()`) in `t1d_get_sukl_dispensing`.
   - Distinguish valid 0-hit filter combinations (`total_matched: 0`) from out-of-range years, months, or editions (`isError: true`).
   - Bypass `active_only` for 7-digit signal codes passed in `query`, and check top-level `monthsByYear` for `PROVISIONAL DATA PRESENT` in `buildClinicalCaveats()`.
4. **Cloudflare Workers CPU, RAM (128 MB) & production launch:**
   - Cold-parsing 4 MB JSON snapshots (`t1d-devices-e10.json`, `sukl-insulin-dispensing-by-region.json`) can exceed the Workers Free tier 10 ms CPU limit; deploy on Cloudflare Workers Paid for production, set `workers_dev = false` in `workers/mcp/wrangler.toml`, and attach a WAF rate limit on public launch.
   - Keep `createEdgeLoader` in `workers/mcp/index.ts` bounded with a byte-budgeted in-isolate LRU TTL cache (`maxRawBytes = 10_000_000`, `maxFileBytes = 8_000_000` before `JSON.parse`, 1-hour TTL), concurrent in-flight Promise deduplication, zero caching of failed (`5xx` / malformed JSON) responses, and `cf: { cacheEverything: true, cacheTtl: 3600 }`.
   - Keep ASCII fast-path in `norm()` (`src/mcp-geo.ts`) and per-call memoization in large-table filters (`toolGetSuklDispensing`, `toolQueryDataset`) so warm queries stay fast inside the 128 MB memory cap.

## Pre-commit validation & public Git/PR hygiene

Run before committing on a feature branch (never push directly to `main`; `.githooks/pre-commit` runs fast `gitleaks`, `format:check`, and `check-types`, while `.githooks/pre-push` runs quiet `pnpm validate:quiet` with `--test-reporter=dot` and `--test-concurrency=2`):

```bash
pnpm format && pnpm validate:quiet && pnpm scan:secrets
```

- **Keep PR descriptions, GitHub metadata, and Git history accurate and in Czech:** follow Conventional Commits (`feat`, `fix`, `docs`, `data`, `chore`, `refactor`, `test`, `ci`, `security`, `perf`, `style`, enforced by `.githooks/commit-msg` and `ci.yml`). Write **all PRs and Issues in Czech** (title + body), always set GitHub **Issue Type** (`Task` / `Bug` / `Feature`), **labels**, **milestone**, and **assignee (`SheVyY`)**, and update PR title/body whenever pushing extra commits.

## Related skills

- Adding a new Czech register or changing licenses: load `t1d-cz-legal-privacy`.
- Updating exported formats, Vega-Lite charts, or docs: load `t1d-cz-open-standards`.
