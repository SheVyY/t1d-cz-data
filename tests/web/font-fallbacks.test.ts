// The fallback faces in styles.css copy the metrics of the font files in docs/fonts/, so text keeps
// its line breaks while the web fonts load. Replacing a font file without new metrics brings the jump back.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { FIT_FACES, WEB_METRICS } from "../../scripts/web-audit/font-fit-faces.ts";

const ROOT = process.cwd();
const css = await readFile(path.join(ROOT, "docs/styles.css"), "utf8");

// Fonts the fallback metrics were measured from. A new hash means: run `pnpm fonts:fit`, copy its
// size-adjust and overrides into styles.css and update this list in the same commit.
// latin-ext carries č, ě, ř, š, ž and ů, so it is part of the measured text width too.
const MEASURED_FONTS: Record<string, string> = {
  "newsreader-latin.woff2": "62981321d9a3cc7a61a73792729043703fd6112da86e8ec848bb57f088578757",
  "newsreader-latin-ext.woff2": "ac6fa9ed533278f4c8fd3ae44a1fc78c7df736040237ab86fc1160d020af0af2",
  "geist-latin.woff2": "1b5ebfb3a01a97343ac96873e6d59a8cb285c66012b6a1ac509cb2765e995ba8",
  "geist-latin-ext.woff2": "f7604a53a00250f66db4b47dd44327ce2a43f6edec850d5217bb80238819efdd",
};

// Rules that may keep ch widths: their text is in the system monospace font, which never swaps.
const CH_ALLOWED = new Set([".footer-about p"]);

const STACKS = {
  "--serif": [
    "Newsreader",
    "Newsreader Fallback: Georgia",
    "Newsreader Fallback: Times",
    "Newsreader Fallback: Noto Serif",
  ],
  "--sans": ["Geist", "Geist Fallback: Arial", "Geist Fallback: Roboto"],
} as const;

function stackOf(variable: string): string[] {
  const m = new RegExp(`${variable}:\\s*([^;]+);`).exec(css);
  assert.ok(m, `${variable} is missing in styles.css`);
  return m[1]!.split(",").map((name) => name.trim().replace(/^"|"$/g, ""));
}

function facesOf(family: string): string[] {
  return [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)]
    .map((m) => m[1]!)
    .filter((body) => body.includes(`font-family: "${family}";`));
}

function percent(face: string, descriptor: string): number {
  const m = new RegExp(`${descriptor}:\\s*(\\d+(?:\\.\\d+)?)%;`).exec(face);
  assert.ok(m, `${descriptor} is missing`);
  return Number(m[1]);
}

const fallbacks = Object.values(STACKS).flatMap((s) => s.slice(1).map((f) => [s[0], f] as const));

test("each text stack lists its scaled fallbacks right after the web font", () => {
  for (const [variable, expected] of Object.entries(STACKS)) {
    assert.deepEqual(stackOf(variable).slice(0, expected.length), expected, variable);
  }
});

test("each fallback face is a local system font that keeps the web font's line height", () => {
  for (const [web, family] of fallbacks) {
    const faces = facesOf(family);
    assert.ok(faces.length > 0, `@font-face for "${family}" is missing`);
    for (const face of faces) {
      assert.match(
        face,
        /src:\s*local\("/,
        `${family} must use a local() font, nothing to download`
      );
      const scale = percent(face, "size-adjust") / 100;
      const { ascent, descent } = WEB_METRICS[web];
      assert.ok(
        Math.abs(percent(face, "ascent-override") * scale - ascent) < 0.01,
        `${family} ascent`
      );
      assert.ok(
        Math.abs(percent(face, "descent-override") * scale - descent) < 0.01,
        `${family} descent`
      );
    }
  }
});

test("styles.css has every measured face, each with its own weight", () => {
  const weightsOf = (family: string) =>
    facesOf(family).map((face) => /font-weight:\s*([^;]+);/.exec(face)?.[1]);
  for (const family of new Set(FIT_FACES.map((f) => f.family))) {
    const expected = FIT_FACES.filter((f) => f.family === family).map((f) => f.cssWeight);
    assert.deepEqual(weightsOf(family), expected, family);
  }
});

test("text widths do not use ch, which changes when the web font swaps in", () => {
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g);
  const offenders = [...rules]
    .filter(([, , body]) => /\d(?:\.\d+)?ch\b/.test(body!))
    .map(([, selector]) => selector!.trim())
    .filter((selector) => !CH_ALLOWED.has(selector));
  assert.deepEqual(offenders, [], "use em (former ch × the font's 0 width) instead of ch");
});

test("the font files are the ones the fallback metrics were measured from", async () => {
  for (const [file, sha] of Object.entries(MEASURED_FONTS)) {
    const bytes = await readFile(path.join(ROOT, "docs/fonts", file));
    assert.equal(
      createHash("sha256").update(bytes).digest("hex"),
      sha,
      `docs/fonts/${file} changed: run pnpm fonts:fit and update the fallback faces in styles.css`
    );
  }
});
