// Decides, before a refresh in stale mode, whether every source on an unreachable server can stand
// in with its last verified file. Why a separate offline step: when it cannot, the refresh waits
// quietly like a deferred one instead of failing and opening an alert issue. Sends no request and
// never exits non-zero; any error means ready=false.
// Usage: UNREACHABLE_HOSTS=datanzis.uzis.gov.cz node scripts/check-reuse.ts
import { appendFile, readFile } from "node:fs/promises";
import path from "node:path";
import { applyStaleFallbackWatch } from "../src/archive-watch.ts";
import { SourcesCatalogSchema } from "../src/contracts.ts";
import { parseHosts, planReuseFromDisk } from "../src/stale-reuse.ts";

const ROOT = process.cwd();

async function isReady(): Promise<boolean> {
  const downHosts = parseHosts(process.env.UNREACHABLE_HOSTS);
  if (downHosts.length === 0) {
    console.log("[reuse] Žádný nedostupný server, není co nahradit.");
    return false;
  }
  const catalog = SourcesCatalogSchema.parse(
    JSON.parse(await readFile(path.join(ROOT, "sources.json"), "utf8"))
  );
  const plan = await planReuseFromDisk({ root: ROOT, sources: catalog.sources, downHosts });
  for (const f of plan.failures) console.log(`[reuse] ${f.id}: ${f.reason}`);
  const count = Object.keys(plan.entries).length;
  console.log(
    plan.ok
      ? `[reuse] Ověřeno ${count} souborů z ${downHosts.join(", ")}, obnova poběží bez nich.`
      : `[reuse] Soubory z ${downHosts.join(", ")} nejde ověřit, obnova počká na server.`
  );
  return plan.ok && count > 0;
}

async function main() {
  const ready =
    process.env.REUSE_PRECHECK_OK === "false"
      ? false
      : await isReady().catch((err: unknown) => {
          console.log("[reuse] Kontrola selhala, obnova počká na server:", err);
          return false;
        });
  let hasWatch = false;
  if (!ready) {
    // Stale mode fell back to waiting: surface any >7-day pending updates in .local/source-watch.md.
    const watch = await applyStaleFallbackWatch({ root: ROOT }).catch((err: unknown) => {
      console.log("[reuse] Aktualizace souboru kontroly zdrojů selhala:", err);
      return { updated: false, hasWatch: false };
    });
    hasWatch = watch.hasWatch;
    if (watch.updated) {
      console.log(
        "[reuse] Doplněno upozornění na zpožděná data (> 7 dní) do .local/source-watch.md."
      );
    }
  }
  if (process.env.GITHUB_OUTPUT) {
    await appendFile(process.env.GITHUB_OUTPUT, `ready=${ready}\nwatch=${hasWatch}\n`);
  }
}

main().catch((err: unknown) => {
  // Even a failed output write must not fail the job: the workflow reads a missing value as false.
  console.log("[reuse] Výstup nejde zapsat:", err);
});
