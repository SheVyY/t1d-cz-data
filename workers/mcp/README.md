# Cloudflare Worker pro read-only MCP server (`workers/mcp/`)

Bezstavový Cloudflare Worker, který vystavuje read-only MCP rozhraní (`Streamable HTTP`, `MCP 2025-06-18`) nad publikovanými JSON výstupy z `https://data.sjednickou.cz/data/processed/`. Nevyžaduje přihlášení a neloguje uživatelské dotazy.

## Soubory

- `index.ts` : HTTP vstupní bod Workeru (využívá čisté Edge moduly `src/mcp-*.ts` bez `node:*` importů).
- `wrangler.toml` : konfigurace nasazení na Cloudflare Workers (`mcp.data.sjednickou.cz`).

## Kontrola a lokální testování

- Typová kontrola čistě pro Edge runtime (bez `@types/node`): `tsc -p tsconfig.edge.json` (součást `pnpm check-types` i `pnpm validate`).
- Unit a protokolové testy: `node --test tests/mcp/*.test.ts` (včetně `tests/mcp/mcp-worker.test.ts`).
- Lokální spuštění proti `data/processed/` bez Cloudflare účtu: `pnpm mcp:stdio` nebo `pnpm mcp:http`.
