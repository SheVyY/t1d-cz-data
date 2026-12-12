// Running print header and footer for every page. Browsers fill empty @page margin boxes with
// their own date, title and local address, so the stylesheet draws these boxes itself and reads
// the page-specific text from CSS custom properties on <html>, the only way text reaches them.

export const PRINT_CHROME_TEXT = Object.freeze({
  cs: Object.freeze({
    brand: "t1d-cz-data",
    tagline: "Otevřená data o diabetu 1. typu v Česku",
    license: "CC BY 4.0",
    printed: "Vytištěno",
    pageLabel: "Strana",
    dateLocale: "cs-CZ",
    dateOptions: Object.freeze({ day: "numeric", month: "numeric", year: "numeric" }),
  }),
  en: Object.freeze({
    brand: "t1d-cz-data",
    tagline: "Open data on type 1 diabetes in Czechia",
    license: "CC BY 4.0",
    printed: "Printed",
    pageLabel: "Page",
    dateLocale: "en-GB",
    dateOptions: Object.freeze({ day: "numeric", month: "long", year: "numeric" }),
  }),
});

const SEPARATOR = " · ";

/** Collapses whitespace so a heading split over source lines prints on one line. */
export function collapseText(value) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Quotes text as a CSS string for `content: var(...)`; quotes and backslashes are escaped. */
export function cssString(value) {
  return `"${collapseText(value).replace(/[\\"]/g, "\\$&")}"`;
}

/** Shows the address without the scheme: shorter on paper and still typed as is. */
export function displayUrl(url) {
  return collapseText(url).replace(/^https?:\/\//, "");
}

/**
 * Builds the custom properties the @page margin boxes read.
 * @param {{ lang?: string, title?: string, url?: string, printedAt?: Date }} input
 * @returns {Record<string, string>}
 */
export function buildPrintChrome({ lang, title, url, printedAt = new Date() }) {
  const text = String(lang ?? "")
    .toLowerCase()
    .startsWith("en")
    ? PRINT_CHROME_TEXT.en
    : PRINT_CHROME_TEXT.cs;
  const date = new Intl.DateTimeFormat(text.dateLocale, text.dateOptions).format(printedAt);
  const footer = [displayUrl(url), text.license, `${text.printed} ${date}`].filter(Boolean);
  return {
    "--print-brand": cssString(text.brand),
    "--print-tagline": cssString(text.tagline),
    "--print-title": cssString(collapseText(title) || text.brand),
    "--print-footer": cssString(footer.join(SEPARATOR)),
    "--print-page-label": cssString(text.pageLabel),
  };
}

/** Reads the page's own heading and canonical address, so no page needs print text of its own. */
function readPage(doc) {
  const root = doc.documentElement;
  const canonical = doc.querySelector('link[rel="canonical"]');
  return {
    lang: root.getAttribute("lang") ?? "",
    title: doc.querySelector("h1")?.textContent ?? "",
    url: canonical?.getAttribute("href") ?? "",
  };
}

/** Sets the print text now and again right before printing, so the date is the day of printing. */
export function initPrintChrome(doc = document, win = window) {
  const apply = () => {
    const props = buildPrintChrome({ ...readPage(doc), printedAt: new Date() });
    for (const [name, value] of Object.entries(props)) {
      doc.documentElement.style.setProperty(name, value);
    }
  };
  apply();
  win.addEventListener("beforeprint", apply);
}
