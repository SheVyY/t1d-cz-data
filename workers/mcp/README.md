# Cloudflare Worker pro read-only MCP server (`workers/mcp/`)

Bezstavový Cloudflare Worker, který vystavuje read-only MCP rozhraní (`Streamable HTTP`, `MCP 2025-06-18`) nad publikovanými JSON výstupy z `https://data.sjednickou.cz/data/processed/`. Nevyžaduje přihlášení a neloguje uživatelské dotazy.

**Stav:** zatím nenasazený. Veřejně ho spustím, jen pokud o něj bude zájem ([#17](https://github.com/SheVyY/t1d-cz-data/issues/17)), a jen na bezplatném tarifu Workers Free. Předtím je potřeba rozdělit 2–4 MB tabulky na menší soubory po letech, protože jejich jednorázové `JSON.parse` může překročit limit 10 ms CPU.

## Soubory

- `index.ts` : HTTP vstupní bod Workeru (využívá čisté Edge moduly `src/mcp-*.ts` bez `node:*` importů).
- `wrangler.toml` : konfigurace pro budoucí nasazení (`mcp.data.sjednickou.cz`).

## Kontrola a lokální testování

- Typová kontrola čistě pro Edge runtime (bez `@types/node`): `tsc -p tsconfig.edge.json` (součást `pnpm check-types` i `pnpm validate`).
- Unit a protokolové testy: `node --test tests/mcp/*.test.ts` (včetně `tests/mcp/mcp-worker.test.ts`).
- Lokální spuštění proti `data/processed/` bez Cloudflare účtu: `pnpm mcp:stdio` nebo `pnpm mcp:http`.
