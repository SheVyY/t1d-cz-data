// Rewrites docs/vendor/ and the chart pages after a Vega version change: pnpm vendor:charts
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { planVendoredCharts, VENDOR_DIR } from "../src/vendor-charts.ts";

const root = process.cwd();
const { files, pages } = await planVendoredCharts(root);
await rm(path.join(root, VENDOR_DIR), { recursive: true, force: true });
await mkdir(path.join(root, VENDOR_DIR), { recursive: true });
for (const [name, bytes] of files) await writeFile(path.join(root, VENDOR_DIR, name), bytes);
for (const [page, html] of pages) await writeFile(path.join(root, page), html);
console.log(`[vendor] ${VENDOR_DIR}: ${[...files.keys()].join(", ")}`);
