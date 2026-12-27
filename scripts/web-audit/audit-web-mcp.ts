// The MCP page asks a server on another address. In the audit this repository's own server code
// answers from local files, so the page is checked with real answers and without the network.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { handleMcpHttpRequest } from "../../src/mcp-protocol.ts";
import type { AuditPage, BrowserEnv } from "./audit-web-snap.ts";

const SERVER_PATTERN = "https://mcp.data.sjednickou.cz/**";

export type AuditRoute = {
  request: () => {
    url: () => string;
    method: () => string;
    headers: () => Record<string, string>;
    postData: () => string | null;
  };
  fulfill: (answer: {
    status: number;
    headers: Record<string, string>;
    body: string;
  }) => Promise<void>;
};
type Routable = {
  route: (pattern: string, handler: (route: AuditRoute) => Promise<void>) => Promise<void>;
};

/** Register after any catch-all route: Playwright asks the newest matching route first. */
export async function answerMcpLocally(target: Routable, root = process.cwd()): Promise<void> {
  const load = async (file: string): Promise<unknown> =>
    JSON.parse(await readFile(path.join(root, "data", "processed", file), "utf8"));
  await target.route(SERVER_PATTERN, async (route) => {
    const request = route.request();
    const answer = await handleMcpHttpRequest(
      new Request(request.url(), {
        method: request.method(),
        headers: request.headers(),
        ...(request.method() === "POST" ? { body: request.postData() ?? "" } : {}),
      }),
      load
    );
    await route.fulfill({
      status: answer.status,
      headers: Object.fromEntries(answer.headers),
      body: await answer.text(),
    });
  });
}

/** The first question answers by itself: rows, sources and the note that this is not advice. */
export async function waitForMcpAnswer(page: AuditPage): Promise<void> {
  await page.waitForFunction(
    () => {
      const doc = (globalThis as unknown as BrowserEnv).document;
      return (
        doc.querySelectorAll('[data-mcp="answer"] tbody tr').length > 0 &&
        doc.querySelectorAll('[data-mcp="answer"] .mcp-proof a').length > 0 &&
        doc.querySelectorAll('[data-mcp="answer"] > .mcp-note').length === 1 &&
        // The form is complete once the server has sent its list of tools.
        doc.querySelectorAll('[data-mcp="form"] .mcp-more').length === 1
      );
    },
    undefined,
    { timeout: 15000 }
  );
}

/** Asks for a figure that no register has, by the control the reader sees at this width. */
export async function runMcpChecks(page: AuditPage, name: string): Promise<void> {
  const byList = await page.evaluate<boolean>(
    `(() => {
      const picker = document.querySelector(".mcp-picker");
      if (getComputedStyle(picker).display === "none") {
        document.querySelector('.mcp-question[value="gap"]').click();
        return false;
      }
      const select = document.getElementById("mcp-question");
      select.value = "gap";
      select.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    })()`
  );
  await page.waitForFunction(
    () => {
      const doc = (globalThis as unknown as BrowserEnv).document;
      return doc.querySelectorAll('[data-mcp="answer"] .mcp-gap').length > 0;
    },
    undefined,
    { timeout: 10000 }
  );
  const state = await page.evaluate<{ overflow: number; chosen: string }>(
    `({
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      chosen: document.querySelector('.mcp-question[aria-current="true"]').value,
    })`
  );
  assert.equal(state.chosen, "gap", `${name}: the chosen question must be marked in the list`);
  assert.equal(
    state.overflow,
    0,
    `${name}: overflow ${state.overflow}px after an answer (${byList ? "select" : "list"})`
  );
}
