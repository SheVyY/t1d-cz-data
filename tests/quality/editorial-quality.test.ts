import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const ROOT = path.resolve(import.meta.dirname, "..", "..");

const BANNED_AI_BUZZWORDS =
  /\b(delve|tapestry|testament|seamless|effortless|game-changer|pivotal|transformative|paramount|robust|beacon|foster|spearhead|leverage|holistic|streamline|supercharge|unlock|empower|elevate|cutting-edge|next-gen|bespoke|curated|synergy|battle-tested|zero-touch|world-class|gold-standard|comprehensive)\b/i;

// Keep proper noun "Frictionless Data" (Open Knowledge standard) allowed, reject lowercase hype adjective
const BANNED_LOWERCASE_FRICTIONLESS = /\bfrictionless\b/;
// The validator's CLI is lowercase `frictionless`, so code spans, paths and its command line are not prose.
const FRICTIONLESS_TOOL_NAME_RE =
  /`[^`\n]*`|\/frictionless\b|\bfrictionless(?=\.(?:txt|in)\b|==| validate\b)/g;

const BANNED_HYPE_EMOJIS = /[\u{1F680}\u{2728}\u{1F389}\u{26A1}\u{1F525}\u{1F4A1}]/u;

async function collectFiles(dir: string, exts: Set<string>, out: string[] = []): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (entry.name === "node_modules" || entry.name === ".git" || entry.name === ".local") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await collectFiles(full, exts, out);
    } else if (exts.has(path.extname(entry.name))) {
      out.push(full);
    }
  }
  return out;
}

test("documentation, web UI, skills, and source code contain zero em-dashes, hype emojis, or AI buzzwords", async () => {
  const rootEntries = await readdir(ROOT, { withFileTypes: true });
  const rootMarkdown = rootEntries
    .filter((e) => e.isFile() && e.name.endsWith(".md"))
    .map((e) => path.join(ROOT, e.name));

  // Third-party licence texts in docs/vendor/ are reproduced verbatim, so our wording rules skip them.
  const vendored = path.join(ROOT, "docs", "vendor") + path.sep;
  const targets = [
    ...rootMarkdown,
    ...(await collectFiles(
      path.join(ROOT, "docs"),
      new Set([".html", ".js", ".mjs", ".css", ".md", ".txt"])
    )),
    ...(await collectFiles(path.join(ROOT, "examples"), new Set([".md"]))),
    ...(await collectFiles(path.join(ROOT, "reports"), new Set([".md"]))),
    ...(await collectFiles(path.join(ROOT, ".agents", "skills"), new Set([".md"]))),
    ...(await collectFiles(path.join(ROOT, ".github"), new Set([".md", ".yml"]))),
    ...(await collectFiles(path.join(ROOT, "src"), new Set([".ts", ".md"]))),
    ...(await collectFiles(path.join(ROOT, "scripts"), new Set([".ts", ".md"]))),
    ...(await collectFiles(path.join(ROOT, "tests"), new Set([".md"]))),
    ...(await collectFiles(path.join(ROOT, "workers"), new Set([".ts", ".md"]))),
    path.join(ROOT, "data", "datapackage.json"),
    path.join(ROOT, "data", "catalog.dcat.jsonld"),
    ...(await collectFiles(path.join(ROOT, "data", "dcat"), new Set([".jsonld"]))),
  ].filter((file) => !file.startsWith(vendored));

  assert.ok(targets.length >= 25, `expected >= 25 audited files, got ${targets.length}`);

  const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
  // Only the dedicated non-personal project role alias is permitted for NKOD/DCAT and documentation.
  const ALLOWED_PROJECT_EMAILS = new Set(["data@sjednickou.cz"]);
  const OVERCLAIM_RE = /\bzero personal data\b/i;
  const CZENGLISH_RE = /\b(kešovan\w*|pinován\w*|zero-PII guard|adversarial scénář\w*)\b/i;
  // Subjective self-praise and dismissive phrasing disallowed in public reader-facing docs.
  const SUBJECTIVE_SELF_PRAISE_RE =
    /\b(přehledný,\s+otevřený|čtivý souhrn|A clear,\s+reproducible|genuinely valuable|NRPZS míchá)\b/i;
  const CZECH_READER_DOCS = new Set([
    "README.md",
    "METHODOLOGY.md",
    "SOURCES.md",
    "LEGAL.md",
    "DATA_CARD.md",
    "GAPS.md",
    "GLOSSARY.md",
    "CONTRIBUTING.md",
    "docs/index.html",
    "docs/pomucky.html",
    "docs/okresy.html",
    "docs/metodika.html",
    "docs/mcp.html",
  ]);

  const UK_SPELLING_RE =
    /\b(Paediatric|paediatric|programme|programmes|enquiries|enquiry|analogues|analogue|grey)\b/;
  // Why: the schema registry is split into src/schemas-<domain>.ts, all with English titles.
  const isSchemaSource = (rel: string): boolean => /^src\/schemas(-[a-z-]+)?\.ts$/.test(rel);
  const isEnglishDocTarget = (rel: string): boolean =>
    rel.endsWith(".en.md") ||
    /^docs\/en\/.+\.(html|md)$/.test(rel) ||
    rel === "docs/llms.txt" ||
    isSchemaSource(rel);

  const violations: string[] = [];
  for (const file of targets) {
    const rel = path.relative(ROOT, file);
    const content = await readFile(file, "utf8");
    if (content.includes("\u2014") || /&mdash;|&#8212;|&#x2014;/i.test(content)) {
      violations.push(`${rel}: contains em-dash (U+2014 or HTML entity)`);
    }
    if (BANNED_HYPE_EMOJIS.test(content)) {
      violations.push(`${rel}: contains decorative hype emoji`);
    }
    if (isEnglishDocTarget(rel)) {
      // In src/schemas*.ts, strip v1.x snake_case column/codelist identifiers (e.g. paediatric_diabetology_sites)
      // while still auditing all human-readable English titles and descriptions.
      const textToCheck = isSchemaSource(rel)
        ? content.replace(/\b[a-z0-9_]*paediatric[a-z0-9_]*\b/g, "")
        : content;
      const ukMatch = textToCheck.match(UK_SPELLING_RE);
      if (ukMatch) {
        violations.push(
          `${rel}: contains British English spelling "${ukMatch[0]}" (use US English)`
        );
      }
    }
    const foundEmails = [...content.matchAll(EMAIL_RE)].map((m) => m[0].toLowerCase());
    const unexpectedEmails = foundEmails.filter((e) => !ALLOWED_PROJECT_EMAILS.has(e));
    const unexpectedMailto = [...content.matchAll(/mailto:([^\s"'<>`)]+)/gi)]
      .map((m) => m[1]!.toLowerCase())
      .filter((e) => !ALLOWED_PROJECT_EMAILS.has(e));
    if (unexpectedEmails.length > 0 || unexpectedMailto.length > 0) {
      violations.push(
        `${rel}: contains personal email address or mailto link (use data@sjednickou.cz or GitHub Security Advisories / Issues)`
      );
    }
    if (!rel.includes(".agents/skills/") && OVERCLAIM_RE.test(content)) {
      violations.push(
        `${rel}: contains absolutist "Zero personal data" overclaim (use "No directly identifiable personal data")`
      );
    }
    if (CZECH_READER_DOCS.has(rel) && CZENGLISH_RE.test(content)) {
      violations.push(
        `${rel}: contains avoidable Czenglish borrowing (${content.match(CZENGLISH_RE)?.[0]})`
      );
    }
    if (
      (CZECH_READER_DOCS.has(rel) || /^[A-Z_]+\.en\.md$/.test(rel)) &&
      SUBJECTIVE_SELF_PRAISE_RE.test(content)
    ) {
      violations.push(
        `${rel}: contains subjective self-praise or dismissive phrasing (${content.match(SUBJECTIVE_SELF_PRAISE_RE)?.[0]})`
      );
    }
    const buzzMatch =
      content.match(BANNED_AI_BUZZWORDS) ??
      content.replace(FRICTIONLESS_TOOL_NAME_RE, "").match(BANNED_LOWERCASE_FRICTIONLESS);
    if (buzzMatch) {
      violations.push(`${rel}: contains banned AI buzzword "${buzzMatch[0]}"`);
    }
  }

  assert.deepEqual(violations, []);
});

test("numeric Markdown table cells in reader docs use non-breaking spaces so GitHub never splits numbers", async () => {
  const docs = ["README.md", "README.en.md", "METHODOLOGY.md", "GAPS.md"];
  const problems: string[] = [];
  for (const rel of docs) {
    const lines = (await readFile(path.join(ROOT, rel), "utf8")).split("\n");
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;
      if (!line.startsWith("|")) continue;
      if (/\d \d{3}(?!\d)|[≤≥] \d/.test(line)) {
        problems.push(`${rel}:${i + 1}: breakable ASCII space inside table number`);
      }
    }
  }
  assert.deepEqual(problems, []);
});

test("modular agent skills comply with Anthropic frontmatter and line-budget rules", async () => {
  const skillsRoot = path.join(ROOT, ".agents", "skills");
  const skillDirs = (await readdir(skillsRoot, { withFileTypes: true })).filter((e) =>
    e.isDirectory()
  );
  assert.ok(skillDirs.length >= 4, `expected >= 4 modular skills, got ${skillDirs.length}`);

  for (const dir of skillDirs) {
    assert.match(dir.name, /^[a-z0-9]+(-[a-z0-9]+)*$/, `invalid skill dir name: ${dir.name}`);
    const skillPath = path.join(skillsRoot, dir.name, "SKILL.md");
    const content = await readFile(skillPath, "utf8");
    const lines = content.split("\n");
    assert.ok(
      lines.length <= 200,
      `${dir.name}/SKILL.md should stay concise (<= 200 lines), got ${lines.length}`
    );

    assert.ok(dir.name.length <= 64, `skill dir name too long (> 64): ${dir.name}`);
    const fmMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
    assert.ok(fmMatch, `${dir.name}/SKILL.md missing YAML frontmatter`);
    const fm = fmMatch[1]!;
    assert.equal(
      /[<>]/.test(fm),
      false,
      `${dir.name}/SKILL.md frontmatter must not contain < or >`
    );
    const nameMatch = fm.match(/^name:\s*(.+)$/m);
    const descMatch = fm.match(/^description:\s*(.+)$/m);
    assert.equal(nameMatch?.[1]?.trim(), dir.name, `frontmatter name must match ${dir.name}`);
    assert.ok(descMatch?.[1], `${dir.name}/SKILL.md missing description`);
    assert.ok(
      descMatch[1].length <= 1024 && /use when/i.test(descMatch[1]),
      `${dir.name}/SKILL.md description must include explicit "Use when" trigger and stay <= 1024 chars`
    );
  }
});
