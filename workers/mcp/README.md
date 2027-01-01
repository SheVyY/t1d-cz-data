# Cloudflare Worker pro read-only MCP server (`workers/mcp/`)

Bezstavový Cloudflare Worker, který vystavuje read-only MCP rozhraní (`Streamable HTTP`, `MCP 2026-07-28` i starší verze od `2024-11-05`) nad publikovanými JSON výstupy z `https://data.sjednickou.cz/data/processed/`. Nevyžaduje přihlášení a neloguje uživatelské dotazy.

**Provoz:** jen na bezplatném tarifu Workers Free, který dovoluje 10 ms CPU na požadavek. Pět největších tabulek proto Worker čte po jednotlivých letech z `data/processed/by-year/`. Tyto soubory vytváří `scripts/split-mcp-tables.ts` při každém nasazení GitHub Pages a v repozitáři nejsou. U tří tabulek pomůcek a u krajské tabulky NDR podle pohlaví musí dotaz obsahovat rok, u výdejů inzulinu se bez něj použije poslední úplný rok. Srovnání všech let výdeje čte součty ze souboru `totals.json`.

## Soubory

- `index.ts` : HTTP vstupní bod Workeru (využívá čisté Edge moduly `src/mcp-*.ts` bez `node:*` importů).
- `wrangler.toml` : adresa `mcp.data.sjednickou.cz` a limit 120 požadavků za minutu z jedné IP adresy.

## Kontrola a lokální testování

- Typová kontrola čistě pro Edge runtime (bez `@types/node`): `tsc -p tsconfig.edge.json` (součást `pnpm check-types` i `pnpm validate`).
- Unit a protokolové testy: `node --test tests/mcp/*.test.ts` (včetně `tests/mcp/mcp-worker.test.ts`).
- Lokální spuštění proti `data/processed/` bez Cloudflare účtu: `pnpm mcp:stdio` nebo `pnpm mcp:http`.

## Nasazení

1. Nejdřív musí být nasazené GitHub Pages se soubory `by-year/`, jinak dotazy na velké tabulky skončí chybou.
2. `npx wrangler@4.177.0 deploy --config workers/mcp/wrangler.toml` (verze je pevná, ať se při nasazení nestáhne nevyzkoušená)
3. Ověřit `tools/list` a dotazy na všech pět velkých tabulek. Teprve potom adresu zveřejnit v `llms.txt` a README.
