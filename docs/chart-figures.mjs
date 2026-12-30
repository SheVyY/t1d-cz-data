// Adds what each chart section does not carry in HTML: figure numbering (Obr. 1.. / Fig. 1..), the
// "PNG 2×" label and the link to its spec on GitHub.
import { IS_EN } from "./page-env.mjs";

// Progressive OWID/Lancet figure numbering (Obr. 1..25 / Fig. 1..25) and GitHub spec/methodology links.
export function enhanceChartFigures() {
  const SAFE_SPEC_FILE = /^[a-z0-9-]+\.vl\.json$/;
  const GITHUB_REPO = "https://github.com/SheVyY/t1d-cz-data";
  const sections = document.querySelectorAll("#charts-panel section.chart-section");
  sections.forEach((sec, idx) => {
    const num = idx + 1;
    const article = sec.querySelector(".chart-article");
    const h2 = article?.querySelector("h2");
    if (article && h2 && !article.querySelector(".chart-fig-row")) {
      const figRow = document.createElement("div");
      figRow.className = "chart-fig-row";
      const figLink = document.createElement("a");
      figLink.className = "chart-fig-num";
      const safeId = /^[a-z0-9-]+$/i.test(sec.id || "") ? sec.id : "";
      if (safeId) figLink.href = `#${safeId}`;
      figLink.textContent = IS_EN ? `Fig. ${num}` : `Obr. ${num}`;
      figLink.setAttribute(
        "aria-label",
        IS_EN ? `Fig. ${num}: direct link` : `Obr. ${num}: přímý odkaz`
      );
      figRow.appendChild(figLink);
      article.insertBefore(figRow, h2);
    }

    const pngBtn = sec.querySelector(".png-btn");
    if (pngBtn && (pngBtn.textContent || "").trim() === "PNG") {
      pngBtn.textContent = "PNG 2×";
      const curAria = pngBtn.getAttribute("aria-label");
      if (curAria && !curAria.includes("PNG 2×")) {
        pngBtn.setAttribute("aria-label", curAria.replace(/\bPNG\b/, "PNG 2×"));
      }
    }

    const actions = sec.querySelector(".chart-footer .chart-actions");
    if (!actions || actions.querySelector(".chart-gh-link")) return;

    // Extract validated spec filename from the existing Vega-Lite link.
    let specFile = "";
    let isEnSpec = false;
    for (const a of actions.querySelectorAll("a[href]")) {
      const href = a.getAttribute("href") || "";
      const match = href.match(/visualizations\/(en\/)?([a-z0-9-]+\.vl\.json)$/);
      if (match && SAFE_SPEC_FILE.test(match[2])) {
        isEnSpec = Boolean(match[1]);
        specFile = match[2];
        break;
      }
    }

    if (specFile) {
      const ghSpec = document.createElement("a");
      ghSpec.className = "chart-gh-link";
      ghSpec.href = isEnSpec
        ? `${GITHUB_REPO}/blob/main/visualizations/en/${specFile}`
        : `${GITHUB_REPO}/blob/main/visualizations/${specFile}`;
      ghSpec.target = "_blank";
      ghSpec.rel = "noopener noreferrer";
      ghSpec.textContent = IS_EN ? "GitHub spec ↗" : "GitHub ↗";
      ghSpec.setAttribute(
        "aria-label",
        IS_EN
          ? `GitHub spec: Figure ${num} Vega-Lite specification`
          : `GitHub: zdrojová specifikace obrázku ${num}`
      );
      const citeBtn = actions.querySelector(".cite-btn");
      // Spacing comes from the row's CSS gap, so no separator text nodes.
      actions.insertBefore(ghSpec, citeBtn);
    }
  });
}
