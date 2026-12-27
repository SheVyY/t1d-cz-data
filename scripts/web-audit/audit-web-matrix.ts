// The audit matrix as data: pages and viewports per browser. Kept apart from the runner so the
// flag selection (audit-web-options.ts) and its tests can use it without launching a browser.
import type { PageTarget, ViewportCase } from "./audit-web-checks.ts";

export const AUDIT_BROWSERS = ["chromium", "webkit"] as const;
export type AuditBrowserName = (typeof AUDIT_BROWSERS)[number];

export const AUDIT_TARGETS: PageTarget[] = [
  { label: "cs/index", lang: "cs", kind: "charts", path: "/docs/index.html" },
  { label: "cs/pomucky", lang: "cs", kind: "devices", path: "/docs/pomucky.html" },
  { label: "cs/okresy", lang: "cs", kind: "districts", path: "/docs/okresy.html" },
  { label: "cs/metodika", lang: "cs", kind: "methodology", path: "/docs/metodika.html" },
  { label: "cs/mcp", lang: "cs", kind: "mcp", path: "/docs/mcp.html" },
  { label: "en/index", lang: "en", kind: "charts", path: "/docs/en/index.html" },
  { label: "en/devices", lang: "en", kind: "devices", path: "/docs/en/devices.html" },
  { label: "en/districts", lang: "en", kind: "districts", path: "/docs/en/districts.html" },
  { label: "en/methodology", lang: "en", kind: "methodology", path: "/docs/en/methodology.html" },
  { label: "en/mcp", lang: "en", kind: "mcp", path: "/docs/en/mcp.html" },
];

export interface DarkCase {
  vp: ViewportCase;
  /** "index" limits the case to the two chart index pages (cs and en). */
  pages: "all" | "index";
}

export interface BrowserMatrix {
  light: ViewportCase[];
  dark: DarkCase[];
}

const CHROMIUM_LIGHT: ViewportCase[] = [
  {
    suffix: "1440",
    width: 1440,
    height: 900,
    hasTouch: false,
    isMobile: false,
    verifyAllCharts: true,
    interactive: "tablet-desktop",
    runAxe: true,
  },
  { suffix: "1280", width: 1280, height: 860, hasTouch: false, isMobile: false },
  { suffix: "1024", width: 1024, height: 768, hasTouch: true, isMobile: false },
  {
    suffix: "820",
    width: 820,
    height: 1180,
    hasTouch: true,
    isMobile: true,
    interactive: "tablet-desktop",
    runAxe: true,
  },
  { suffix: "768", width: 768, height: 1024, hasTouch: true, isMobile: true },
  { suffix: "720x265", width: 720, height: 265, hasTouch: true, isMobile: true },
  { suffix: "430", width: 430, height: 932, hasTouch: true, isMobile: true },
  {
    suffix: "375x635",
    width: 375,
    height: 635,
    hasTouch: true,
    isMobile: true,
    verifyAllCharts: true,
    interactive: "mobile",
    runAxe: true,
  },
  { suffix: "320", width: 320, height: 844, hasTouch: true, isMobile: true },
];

// Real WebKit pass: 375x635 (all charts + mobile interactive), 390, 720x265 landscape, 820 interactive.
const WEBKIT_LIGHT: ViewportCase[] = [
  {
    suffix: "375x635",
    width: 375,
    height: 635,
    hasTouch: true,
    isMobile: true,
    verifyAllCharts: true,
    interactive: "mobile",
  },
  { suffix: "390", width: 390, height: 844, hasTouch: true, isMobile: true },
  { suffix: "720x265", width: 720, height: 265, hasTouch: true, isMobile: true },
  {
    suffix: "820",
    width: 820,
    height: 1180,
    hasTouch: true,
    isMobile: true,
    interactive: "tablet-desktop",
  },
];

export const AUDIT_MATRIX: Record<AuditBrowserName, BrowserMatrix> = {
  chromium: {
    light: CHROMIUM_LIGHT,
    dark: [
      {
        pages: "all",
        vp: {
          suffix: "375x635-dark",
          width: 375,
          height: 635,
          hasTouch: true,
          isMobile: true,
          colorScheme: "dark",
          runAxe: true,
        },
      },
      {
        pages: "index",
        vp: {
          suffix: "1440-dark",
          width: 1440,
          height: 900,
          hasTouch: false,
          isMobile: false,
          colorScheme: "dark",
          runAxe: true,
        },
      },
    ],
  },
  webkit: {
    light: WEBKIT_LIGHT,
    dark: [
      {
        pages: "index",
        vp: {
          suffix: "375x635-dark",
          width: 375,
          height: 635,
          hasTouch: true,
          isMobile: true,
          colorScheme: "dark",
        },
      },
    ],
  },
};
