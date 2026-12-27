// Lightweight polite external HTTPS link checker over root Markdown docs and docs/index.html.
// Usage: `pnpm check:links` (on-demand or scheduled; intentionally not run on every PR to stay
// polite to Czech public institutions and avoid transient upstream flakes).
import { readFile } from "node:fs/promises";
import path from "node:path";
import { USER_AGENT } from "../src/safe-fetch.ts";

const ROOT = process.cwd();
const CHECKED_FILES = [
  "README.md",
  "README.en.md",
  "METHODOLOGY.md",
  "DATA_CARD.md",
  "SOURCES.md",
  "GAPS.md",
  "GLOSSARY.md",
  "LEGAL.md",
  "CONTRIBUTING.md",
  "DATA_CARD.en.md",
  "GLOSSARY.en.md",
  "LEGAL.en.md",
  "CONTRIBUTING.en.md",
  "SECURITY.md",
  "docs/index.html",
  "docs/pomucky.html",
  "docs/okresy.html",
  "docs/metodika.html",
  "docs/mcp.html",
  "docs/en/index.html",
  "docs/en/devices.html",
  "docs/en/districts.html",
  "docs/en/methodology.html",
  "docs/en/mcp.html",
];

// Own-repo URLs that only resolve after going public or via GitHub Pages.
const SKIP_HOSTS = new Set(["shevyy.github.io", "data.sjednickou.cz", "sjednickou.cz"]);
const SKIP_PREFIXES = [
  "https://github.com/SheVyY/t1d-cz-data",
  "https://raw.githubusercontent.com/SheVyY/t1d-cz-data",
];

export function extractExternalHttpsUrls(text: string): string[] {
  const found = new Set<string>();
  for (const m of text.matchAll(/https:\/\/[^\s)"'<>`]+/g)) {
    const cleaned = m[0].replace(/[.,;:]+$/, "");
    try {
      const u = new URL(cleaned);
      if (u.protocol !== "https:") continue;
      if (SKIP_HOSTS.has(u.hostname.toLowerCase())) continue;
      if (SKIP_PREFIXES.some((p) => cleaned.startsWith(p))) continue;
      found.add(cleaned);
    } catch {
      // Ignore malformed template URLs
    }
  }
  return [...found].sort();
}

// Validates every redirect hop manually (HTTPS only, default port, no credentials, non-private host)
// so a compromised external link cannot downgrade to HTTP or pivot to loopback/metadata IPs.
function assertSafePublicHttpsUrl(raw: string): URL {
  const u = new URL(raw);
  if (u.protocol !== "https:" || u.port !== "" || u.username !== "" || u.password !== "") {
    throw new Error(`Unsafe redirect target: ${raw}`);
  }
  const h = u.hostname.toLowerCase();
  if (
    h === "localhost" ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|::1|\[::1\]|fc|fd|fe80)/i.test(
      h
    )
  ) {
    throw new Error(`Private/loopback host rejected: ${h}`);
  }
  return u;
}

async function checkUrl(
  url: string
): Promise<{ url: string; status: number | string; ok: boolean }> {
  const tryMethod = async (method: "HEAD" | "GET") => {
    let current = assertSafePublicHttpsUrl(url).toString();
    for (let hop = 0; hop < 6; hop++) {
      const res = await fetch(current, {
        method,
        headers: { "user-agent": USER_AGENT },
        redirect: "manual",
        signal: AbortSignal.timeout(15_000),
      });
      await res.body?.cancel().catch(() => {});
      if (res.status >= 301 && res.status <= 308 && res.status !== 304) {
        const loc = res.headers.get("location");
        if (!loc) return res.status;
        current = assertSafePublicHttpsUrl(new URL(loc, current).toString()).toString();
        continue;
      }
      return res.status;
    }
    throw new Error("Too many redirects (>5)");
  };
  try {
    let status = await tryMethod("HEAD");
    if (status === 405 || status === 403 || status === 501) {
      status = await tryMethod("GET");
    }
    return { url, status, ok: status >= 200 && status < 400 };
  } catch (err) {
    return { url, status: err instanceof Error ? err.message : String(err), ok: false };
  }
}

async function main() {
  const urls = new Set<string>();
  for (const rel of CHECKED_FILES) {
    const text = await readFile(path.join(ROOT, rel), "utf8");
    for (const u of extractExternalHttpsUrls(text)) urls.add(u);
  }
  const sorted = [...urls].sort();
  console.log(`[check:links] Ověřuji ${sorted.length} unikátních externích HTTPS odkazů…`);

  const broken: { url: string; status: number | string }[] = [];
  for (const url of sorted) {
    const res = await checkUrl(url);
    if (res.ok) {
      console.log(`  OK (${res.status}) ${url}`);
    } else {
      console.error(`  FAIL (${res.status}) ${url}`);
      broken.push({ url, status: res.status });
    }
    await new Promise((r) => setTimeout(r, 250));
  }

  console.log(`\n[check:links] Hotovo: ${sorted.length - broken.length}/${sorted.length} OK.`);
  if (broken.length > 0) {
    process.exitCode = 1;
  }
}

if (import.meta.main) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
