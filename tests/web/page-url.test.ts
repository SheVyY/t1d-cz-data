// Changing the address must not blank the map legend: Vega's gradient fills point at the page URL.
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { relinkSvgPaintRefs, replacePageUrl } from "../../docs/page-url.mjs";
import { el, FakeNode, installGlobals } from "./fake-dom.ts";

let restore: () => void = () => {};
afterEach(() => restore());

function svgRoot(nodes: FakeNode[]): { querySelectorAll: (selector: string) => FakeNode[] } {
  return {
    querySelectorAll: (selector: string) => {
      const attr = selector.includes("[fill") ? "fill" : "stroke";
      return nodes.filter((n) => n.getAttribute(attr)?.startsWith("url("));
    },
  };
}

test("absolute gradient references point back at this page", () => {
  const legend = el("rect", {
    fill: "url(https://data.sjednickou.cz/docs/?kraj=CZ010#gradient_3)",
  });
  const line = el("path", { stroke: "url(/docs/#gradient_4)", fill: "none" });
  const local = el("rect", { fill: "url(#gradient_5)" });
  const odd = el("rect", { fill: "url(no-fragment)" });
  relinkSvgPaintRefs(svgRoot([legend, line, local, odd]));
  assert.equal(legend.getAttribute("fill"), "url(#gradient_3)");
  assert.equal(line.getAttribute("stroke"), "url(#gradient_4)");
  assert.equal(local.getAttribute("fill"), "url(#gradient_5)");
  assert.equal(odd.getAttribute("fill"), "url(no-fragment)");
});

test("the query changes in place and the fills are relinked", () => {
  const calls: string[] = [];
  const legend = el("rect", { fill: "url(https://data.sjednickou.cz/docs/#gradient_1)" });
  restore = installGlobals(
    {
      window: {
        location: { href: "https://data.sjednickou.cz/docs/?kraj=CZ010&rok=2024#mapa" },
        history: { replaceState: (_s: unknown, _t: string, url: string) => calls.push(url) },
      },
    },
    svgRoot([legend])
  );
  replacePageUrl((params) => {
    params.set("rok", "2025");
    params.delete("kraj");
  });
  assert.deepEqual(calls, ["/docs/?rok=2025#mapa"]);
  assert.equal(legend.getAttribute("fill"), "url(#gradient_1)");
});

test("without the History API nothing changes", () => {
  let called = false;
  restore = installGlobals({ window: { location: { href: "https://example.org/" } } });
  replacePageUrl(() => (called = true));
  assert.equal(called, false);
});
