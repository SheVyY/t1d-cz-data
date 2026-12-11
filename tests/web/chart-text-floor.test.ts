// Static guard for every chart spec: text never shrinks below the 11 px reading floor and every
// chart describes itself for screen readers, so no page run is needed to catch a regression.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const SPEC_DIRS = [path.join(ROOT, "visualizations"), path.join(ROOT, "visualizations", "en")];
const MIN_FONT_PX = 11;

async function specFiles(): Promise<string[]> {
  const out: string[] = [];
  for (const dir of SPEC_DIRS) {
    for (const name of (await readdir(dir)).sort()) {
      if (name.endsWith(".vl.json")) out.push(path.join(dir, name));
    }
  }
  return out;
}

function smallFonts(node: unknown, at: string, out: string[]): string[] {
  if (Array.isArray(node)) {
    node.forEach((child, i) => smallFonts(child, `${at}[${i}]`, out));
  } else if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) {
      const where = `${at}.${key}`;
      if (/fontsize$/i.test(key) && typeof value === "number" && value < MIN_FONT_PX) {
        out.push(`${where}=${value}`);
      }
      smallFonts(value, where, out);
    }
  }
  return out;
}

test("chart specs keep every font size at 11 px or more", async () => {
  const files = await specFiles();
  assert.ok(files.length >= 40, `expected CS and EN specs, found ${files.length}`);
  for (const file of files) {
    const spec: unknown = JSON.parse(await readFile(file, "utf8"));
    const label = path.relative(ROOT, file);
    assert.deepEqual(smallFonts(spec, "spec", []), [], `${label}: text below ${MIN_FONT_PX} px`);
  }
});

test("chart specs carry a description for screen readers", async () => {
  for (const file of await specFiles()) {
    const spec = JSON.parse(await readFile(file, "utf8")) as { description?: unknown };
    const label = path.relative(ROOT, file);
    assert.equal(typeof spec.description, "string", `${label}: description missing`);
    assert.ok(String(spec.description).trim().length >= 20, `${label}: description too short`);
  }
});

test("the font guard reports nested sizes below the floor", () => {
  const spec = {
    layer: [{ mark: { type: "text", fontSize: 10 } }],
    encoding: { color: { legend: { titleFontSize: 10.5, labelFontSize: 11 } } },
  };
  assert.deepEqual(smallFonts(spec, "spec", []), [
    "spec.layer[0].mark.fontSize=10",
    "spec.encoding.color.legend.titleFontSize=10.5",
  ]);
});
