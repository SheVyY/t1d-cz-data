// A zero in "z toho 0 s dětskou diabetologií" links to the note that explains it. The link is built in
// JS, so the page anchor test never sees it: these checks keep the target id on both pages.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { PAEDIATRIC_NOTE_ID, clinicsPaediatricNode } from "../../docs/clinics-paediatric-link.mjs";

const fakeDoc = {
  createElement: (tag: string) => ({ tag, href: "", textContent: "" }),
  createTextNode: (text: string) => ({ tag: "#text", textContent: text }),
};

type Built = { tag: string; href?: string; textContent: string; className?: string };
const build = (n: number | null, locale: "cs" | "en") =>
  clinicsPaediatricNode(n, locale, fakeDoc) as Built;

test("a zero links to the note, any other count stays plain text", () => {
  for (const zero of [0, null]) {
    assert.deepEqual(build(zero, "cs"), {
      tag: "a",
      href: `#${PAEDIATRIC_NOTE_ID}`,
      textContent: "z toho 0 s dětskou diabetologií",
      className: "district-clinic-note-link",
    });
  }
  assert.deepEqual(build(0, "en"), {
    tag: "a",
    href: `#${PAEDIATRIC_NOTE_ID}`,
    textContent: "0 with pediatric diabetology",
    className: "district-clinic-note-link",
  });
  assert.deepEqual(build(3, "cs"), {
    tag: "#text",
    textContent: "z toho 3 s dětskou diabetologií",
  });
});

test("both district pages hold the note the link points to, inside the method note", async () => {
  for (const page of ["docs/okresy.html", "docs/en/districts.html"]) {
    const html = await readFile(path.join(process.cwd(), page), "utf8");
    const at = html.indexOf(`id="${PAEDIATRIC_NOTE_ID}"`);
    assert.ok(at > 0, `${page} lacks id="${PAEDIATRIC_NOTE_ID}"`);
    assert.equal(html.indexOf(`id="${PAEDIATRIC_NOTE_ID}"`, at + 1), -1, `${page}: id twice`);
    const opened = html.lastIndexOf("<details", at);
    const tag = html.slice(opened, html.indexOf(">", opened));
    assert.ok(tag.includes('class="method-note"'), `${page}: not in note`);
    assert.ok(html.lastIndexOf("</details>", at) < opened, `${page}: not in note`);
  }
});
