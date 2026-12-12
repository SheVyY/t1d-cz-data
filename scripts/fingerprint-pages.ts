// CLI entry point for GitHub Pages static asset fingerprinting (invoked by pages.yml).
import { appendFile } from "node:fs/promises";
import path from "node:path";
import { fingerprintPagesSite } from "../src/pages-fingerprint.ts";

async function main(): Promise<void> {
  const siteDir = path.resolve(process.argv[2] ?? "_site");
  const result = await fingerprintPagesSite(siteDir, { repoRoot: process.cwd() });
  console.log(
    `[pages-fingerprint] css=${result.cssFile} js=${result.jsFile} themeInit=${result.themeInitFile} html=${result.htmlFilesUpdated} prevCss=${result.prevCssFile ?? "none"} prevJs=${result.prevJsFile ?? "none"} prevThemeInit=${result.prevThemeInitFile ?? "none"}`
  );
  const ghOut = process.env.GITHUB_OUTPUT;
  if (ghOut) {
    await appendFile(
      ghOut,
      `css_file=${result.cssFile}\njs_file=${result.jsFile}\ntheme_init_file=${result.themeInitFile}\n`,
      "utf8"
    );
  }
}

main().catch((err) => {
  console.error("[pages-fingerprint] FAIL:", err instanceof Error ? err.message : err);
  process.exit(1);
});
