// Shared WCAG 2.2 AA (axe-core), <dialog> focus/scroll-lock, and deterministic readiness waits
// for scripts/audit-web.ts.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { waitForMcpAnswer } from "./audit-web-mcp.ts";
import type {
  AuditCounts,
  AuditPage,
  BrowserEnv,
  PageTarget,
  ViewportCase,
} from "./audit-web-snap.ts";

export type AxeViolation = {
  id: string;
  impact?: string | null;
  help: string;
  nodes: Array<{ target?: string[]; failureSummary?: string }>;
};

export type AxeBuilderCtor = new (opts: { page: AuditPage }) => {
  withTags: (tags: string[]) => {
    analyze: () => Promise<{ violations: AxeViolation[] }>;
  };
};

/** Resolves @axe-core/playwright from AXE_MODULE, sibling of PLAYWRIGHT_MODULE, or node_modules. */
export function loadAxeBuilder(rootDir: string): AxeBuilderCtor | null {
  const req = createRequire(import.meta.url);
  const pwEnv = process.env.PLAYWRIGHT_MODULE
    ? path.resolve(rootDir, process.env.PLAYWRIGHT_MODULE)
    : null;
  const siblingAxe = pwEnv ? path.resolve(path.dirname(pwEnv), "@axe-core/playwright") : null;
  const candidates = [
    process.env.AXE_MODULE ? path.resolve(rootDir, process.env.AXE_MODULE) : null,
    siblingAxe,
    "@axe-core/playwright",
    path.resolve(rootDir, "node_modules/@axe-core/playwright"),
  ].filter((x): x is string => Boolean(x));

  for (const mod of candidates) {
    if (mod !== "@axe-core/playwright" && !existsSync(mod)) continue;
    try {
      const loaded = req(mod) as { AxeBuilder?: AxeBuilderCtor; default?: AxeBuilderCtor };
      const ctor = loaded.AxeBuilder ?? loaded.default;
      if (typeof ctor === "function") return ctor;
    } catch {
      // Try next candidate
    }
  }
  if (process.env.REQUIRE_AXE === "1") {
    throw new Error(
      "@axe-core/playwright is required (REQUIRE_AXE=1) but was not found alongside PLAYWRIGHT_MODULE."
    );
  }
  return null;
}

/** Runs an automated WCAG 2.2 AA axe-core scan and fails with actionable selectors on any violation. */
export async function runAxeWcagAudit(
  AxeBuilder: AxeBuilderCtor | null,
  page: AuditPage,
  label: string
): Promise<void> {
  if (!AxeBuilder) return;
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  if (results.violations.length === 0) return;
  const details = results.violations
    .map((v) => {
      const target = v.nodes[0]?.target?.join(" ") ?? "unknown";
      return `${v.id} (${v.impact ?? "unknown"}, ${v.nodes.length} nodes, first=${target}): ${v.help}`;
    })
    .join("; ");
  assert.fail(`${label}: axe-core WCAG 2.2 AA violations: ${details}`);
}

/** Computes WCAG 2.x relative luminance (0 = black, 1 = white) from a CSS rgb()/rgba() string. */
export function relativeLuminanceFromRgb(rgb: string): number {
  const m = rgb.match(/rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)/i);
  assert.ok(m, `unexpected CSS color format: "${rgb}"`);
  const toLinear = (raw: string): number => {
    const c = Number(raw) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(m[1]!) + 0.7152 * toLinear(m[2]!) + 0.0722 * toLinear(m[3]!);
}

/** Waits deterministically until all visible Vega-Lite chart mounts render SVG data marks; throws on timeout. */
export async function waitForChartsMounted(
  page: AuditPage,
  expectedCount: number,
  label: string
): Promise<void> {
  try {
    await page.waitForFunction(
      (expected: number) => {
        const doc = (globalThis as unknown as BrowserEnv).document;
        const mounts = [
          ...doc.querySelectorAll("section.chart-section:not([hidden]) .chart-mount"),
        ];
        const ready = mounts.filter((el) => {
          const svg = el.querySelector("svg");
          return Boolean(
            svg &&
            svg.querySelectorAll(
              'g.role-mark path, g[aria-roledescription="bar"], g[aria-roledescription="line mark"], g[aria-roledescription="point"]'
            ).length >= 1
          );
        }).length;
        return ready >= expected;
      },
      expectedCount,
      { timeout: 30000 }
    );
  } catch (err) {
    const cause = err instanceof Error ? err.message : String(err);
    const diag = await page.evaluate<{ ready: number; missing: string[] }>(`(() => {
      const mounts = [...document.querySelectorAll("section.chart-section:not([hidden]) .chart-mount")];
      const missing = [];
      let ready = 0;
      for (const el of mounts) {
        const svg = el.querySelector("svg");
        const marks = svg
          ? svg.querySelectorAll(
              'g.role-mark path, g[aria-roledescription="bar"], g[aria-roledescription="line mark"], g[aria-roledescription="point"]'
            ).length
          : 0;
        if (marks >= 1) ready += 1;
        else missing.push(el.id || "unknown");
      }
      return { ready, missing };
    })()`);
    throw new Error(
      `${label}: timed out waiting for ${expectedCount} mounted charts (ready=${diag.ready}, missing=[${diag.missing.join(", ")}]): ${cause}`
    );
  }
}

/** Waits for route-specific async JSON/SVG hydration after `waitUntil: "load"` without networkidle flakes. */
export async function waitForTargetReady(
  page: AuditPage,
  target: PageTarget,
  vp: ViewportCase,
  counts: AuditCounts,
  label: string
): Promise<void> {
  if (target.kind === "charts") {
    const expectedFeatured = await page.evaluate<number>(
      'document.querySelectorAll("section.chart-section[data-featured]").length'
    );
    assert.ok(expectedFeatured >= 1, `${label}: expected >= 1 featured chart section`);
    await waitForChartsMounted(page, expectedFeatured, label);
    await page.waitForFunction(
      () => {
        const doc = (globalThis as unknown as BrowserEnv).document;
        return Boolean(
          doc.querySelector("#rex-stage svg.explorer-line-svg path") &&
          doc.querySelector(".hero-plate svg path.spark-line-cgm")
        );
      },
      undefined,
      { timeout: 15000 }
    );
    return;
  }
  if (target.kind === "mcp") {
    await waitForMcpAnswer(page);
    return;
  }
  if (target.kind === "devices") {
    const needCards = vp.width < 768;
    await page.waitForFunction(
      (arg: { minRows: number; needCards: boolean }) => {
        const doc = (globalThis as unknown as BrowserEnv).document;
        const rows = doc.querySelectorAll("#vzp-cgm-body tr").length;
        const ch = doc.querySelectorAll("#vzp-changelog-body tr").length;
        const calc = (doc.getElementById("calc-verdict")?.textContent || "").trim().length > 0;
        const opts = doc.querySelectorAll("#calc-sensor option").length;
        const cards = arg.needCards ? doc.querySelectorAll("#vzp-cards li").length : 1;
        return rows >= arg.minRows && ch >= 1 && calc && opts >= 2 && cards >= 1;
      },
      { minRows: counts.activeCgmCount, needCards },
      { timeout: 15000 }
    );
    return;
  }
  if (target.kind === "districts") {
    const needCards = vp.width < 768;
    await page.waitForFunction(
      (arg: { expected: number; needCards: boolean }) => {
        const doc = (globalThis as unknown as BrowserEnv).document;
        const rows = doc.querySelectorAll("#district-body tr").length;
        const rail = doc.querySelectorAll("#district-rail .district-rail-item").length;
        const cards = arg.needCards
          ? doc.querySelectorAll("#district-cards li").length
          : arg.expected;
        return rows === arg.expected && rail === arg.expected && cards === arg.expected;
      },
      { expected: counts.districts, needCards },
      { timeout: 15000 }
    );
    return;
  }
  const needSchema = vp.width >= 768;
  await page.waitForFunction(
    (arg: { expected: number; needSchema: boolean }) => {
      const doc = (globalThis as unknown as BrowserEnv).document;
      const prov = doc.querySelectorAll("#provenance-body tr").length;
      const more = doc.querySelector("#catalog-list [data-catalog-more]");
      const list =
        doc.querySelectorAll("#catalog-list li.catalog-row").length +
        Number(more?.getAttribute("data-catalog-more") || 0);
      const rail = doc.querySelectorAll("#catalog-rail .catalog-rail-item").length;
      const schema = arg.needSchema
        ? doc.querySelectorAll("#catalog-inspector .catalog-schema-item").length
        : 1;
      return prov >= 8 && list === arg.expected && rail === arg.expected && schema >= 1;
    },
    { expected: counts.datasets, needSchema },
    { timeout: 15000 }
  );
}

/** Verifies an open modal <dialog> enforces scroll-lock, viewport bounds, overflow=0, and >= 44px close button. */
export async function assertOpenDialogContract(
  page: AuditPage,
  dialogId: string,
  vpName: string
): Promise<void> {
  await page.waitForFunction(
    (id: string) =>
      Boolean((globalThis as unknown as BrowserEnv).document.getElementById(id)?.open),
    dialogId,
    { timeout: 8000 }
  );
  const state = await page.evaluate<{
    open: boolean;
    htmlOverflowY: string;
    sheetBottom: number;
    innerH: number;
    overflow: number;
    closeW: number;
    closeH: number;
  }>(`(() => {
    const dlg = document.getElementById(${JSON.stringify(dialogId)});
    const surf = dlg?.querySelector(".sheet-surface") || dlg;
    const closeBtn = dlg?.querySelector(".sheet-close");
    const sr = surf ? surf.getBoundingClientRect() : null;
    const cr = closeBtn ? closeBtn.getBoundingClientRect() : null;
    return {
      open: Boolean(dlg?.open),
      htmlOverflowY: getComputedStyle(document.documentElement).overflowY,
      sheetBottom: sr ? Math.round(sr.bottom) : 99999,
      innerH: window.innerHeight,
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      closeW: cr ? cr.width : 0,
      closeH: cr ? cr.height : 0,
    };
  })()`);
  assert.equal(state.open, true, `${vpName}: #${dialogId} failed to open`);
  assert.equal(
    state.htmlOverflowY,
    "hidden",
    `${vpName}: #${dialogId} must lock background scroll (html overflowY=${state.htmlOverflowY})`
  );
  assert.ok(
    state.sheetBottom <= state.innerH + 2,
    `${vpName}: #${dialogId} bottom=${state.sheetBottom}px exceeds viewport height ${state.innerH}px`
  );
  assert.equal(state.overflow, 0, `${vpName}: overflow ${state.overflow}px with #${dialogId} open`);
  assert.ok(
    state.closeW >= 43.5 && state.closeH >= 43.5,
    `${vpName}: #${dialogId} .sheet-close target ${Math.round(state.closeW)}x${Math.round(state.closeH)}px < 44x44px`
  );
}

/** Presses Escape to close an open <dialog>, verifying scroll-lock release and focus return to opener. */
export async function closeDialogWithEscapeAndVerifyFocus(
  page: AuditPage,
  dialogId: string,
  openerSelector: string,
  vpName: string
): Promise<void> {
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    (id: string) => !(globalThis as unknown as BrowserEnv).document.getElementById(id)?.open,
    dialogId,
    { timeout: 8000 }
  );
  const after = await page.evaluate<{
    htmlOverflowY: string;
    focusReturned: boolean;
    active: string;
  }>(`(() => {
    const opener = document.querySelector(${JSON.stringify(openerSelector)});
    const act = document.activeElement;
    return {
      htmlOverflowY: getComputedStyle(document.documentElement).overflowY,
      focusReturned: Boolean(opener && act === opener),
      active: act ? (act.tagName + (act.id ? "#" + act.id : "") + (act.className ? "." + String(act.className).trim().split(/\\s+/).join(".") : "")) : "none",
    };
  })()`);
  assert.notEqual(
    after.htmlOverflowY,
    "hidden",
    `${vpName}: closing #${dialogId} must release html scroll-lock`
  );
  assert.equal(
    after.focusReturned,
    true,
    `${vpName}: Escape on #${dialogId} must return focus to ${openerSelector} (got ${after.active})`
  );
}
