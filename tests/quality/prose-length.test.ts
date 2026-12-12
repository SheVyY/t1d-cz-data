import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

// Long blocks are hard to scan on a phone and in print (#116). A paragraph or list item holds one
// idea in at most 60 words, a sentence at most 40; the details go into lists, cards or <details>.
const MAX_BLOCK_WORDS = 60;
const MAX_SENTENCE_WORDS = 40;

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const DOCS = path.join(ROOT, "docs");

const ENTITIES: Record<string, string> = {
  "&nbsp;": " ",
  "&#160;": " ",
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
};
// A sentence ends at . ! or ? followed by a capital letter, so "1. 1. 2026" and "č. 5" stay whole.
const SENTENCE_BREAK = /(?<=[.!?])\s+(?=[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ])/u;

/** Keeps the newlines of removed markup, so the reported line numbers still match the file. */
const blank = (markup: string) => markup.replace(/[^\n]/g, "");

const toText = (fragment: string) =>
  fragment
    .replace(/<[^>]+>/g, " ")
    .replace(/&[#a-z0-9]+;/gi, (entity) => ENTITIES[entity.toLowerCase()] ?? " ")
    .replace(/\s+/g, " ")
    .trim();

const countWords = (text: string) =>
  text.split(" ").filter((token) => /[\p{L}\p{N}]/u.test(token)).length;

type Block = { line: number; text: string };

function proseBlocks(html: string): Block[] {
  // Closing tags allow whitespace: Prettier writes `</svg\n>`, and a strict `</svg>` would skip the page.
  let rest = html
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/<(script|style|svg)\b[\s\S]*?<\/\1\s*>/gi, blank)
    // Headings, controls and tables are not prose: left in, they would merge into the <div> around them.
    .replace(
      /<(h[1-6]|summary|button|label|select|table|caption|legend|dt)\b[\s\S]*?<\/\1\s*>/gi,
      blank
    );
  const lineAt = (index: number) => rest.slice(0, index).split("\n").length;
  const blocks: Block[] = [];

  // Innermost lists first: each item is measured on its own text, without the lists nested in it.
  const innermostList = /<(ul|ol)\b[^>]*>(?:(?!<(?:ul|ol)\b)[\s\S])*?<\/\1\s*>/i;
  for (let match = innermostList.exec(rest); match; match = innermostList.exec(rest)) {
    for (const item of match[0].matchAll(/<li\b[^>]*>([\s\S]*?)(?=<\/li\s*>|<li\b|$)/gi)) {
      blocks.push({ line: lineAt(match.index + (item.index ?? 0)), text: toText(item[1] ?? "") });
    }
    rest = rest.slice(0, match.index) + blank(match[0]) + rest.slice(match.index + match[0].length);
  }
  // Then paragraphs and the other text containers, blanked so a wrapping <div> is measured only
  // on the text it holds itself (method notes write prose straight into a <div>).
  for (const element of [
    /<p\b[^>]*>([\s\S]*?)<\/p\s*>/gi,
    /<(?:dd|figcaption|blockquote)\b[^>]*>([\s\S]*?)<\/(?:dd|figcaption|blockquote)\s*>/gi,
  ]) {
    for (const match of rest.matchAll(element)) {
      blocks.push({ line: lineAt(match.index ?? 0), text: toText(match[1] ?? "") });
    }
    rest = rest.replace(element, blank);
  }
  const innermostDiv = /<div\b[^>]*>((?:(?!<div\b)[\s\S])*?)<\/div\s*>/i;
  for (let match = innermostDiv.exec(rest); match; match = innermostDiv.exec(rest)) {
    const text = toText(match[1] ?? "");
    if (text) blocks.push({ line: lineAt(match.index), text });
    rest = rest.slice(0, match.index) + blank(match[0]) + rest.slice(match.index + match[0].length);
  }
  return blocks;
}

async function pages(): Promise<string[]> {
  const out: string[] = [];
  for (const dir of [DOCS, path.join(DOCS, "en")]) {
    for (const name of await readdir(dir))
      if (name.endsWith(".html")) out.push(path.join(dir, name));
  }
  return out;
}

const excerpt = (text: string) => (text.length > 70 ? `${text.slice(0, 70)}…` : text);

test(`web pages keep paragraphs and list items within ${MAX_BLOCK_WORDS} words and sentences within ${MAX_SENTENCE_WORDS}`, async () => {
  const files = await pages();
  assert.ok(files.length >= 8, `expected the Czech and English pages, found ${files.length}`);
  const failures: string[] = [];
  for (const file of files) {
    const rel = path.relative(ROOT, file);
    const html = await readFile(file, "utf8");
    const blocks = proseBlocks(html);
    // Canary: a stripping regex that overruns (it once ran from `</svg\n>` to the end of the page)
    // would measure far fewer blocks than the page has paragraphs, and pass silently.
    const paragraphs = (html.match(/<p\b/gi) ?? []).length;
    assert.ok(
      blocks.length >= paragraphs,
      `${rel}: measured ${blocks.length} blocks but the page has ${paragraphs} <p>; the guard skips text`
    );
    for (const { line, text } of blocks) {
      const words = countWords(text);
      if (words > MAX_BLOCK_WORDS)
        failures.push(`${rel}:${line} block of ${words} words: ${excerpt(text)}`);
      for (const sentence of text.split(SENTENCE_BREAK)) {
        const sentenceWords = countWords(sentence);
        if (sentenceWords > MAX_SENTENCE_WORDS) {
          failures.push(`${rel}:${line} sentence of ${sentenceWords} words: ${excerpt(sentence)}`);
        }
      }
    }
  }
  assert.deepEqual(
    failures,
    [],
    `Split these at sentence boundaries or move details into a list:\n${failures.join("\n")}`
  );
});
