// The citation button under each chart.
import { copyOrPrompt } from "./browser-actions.mjs";
import { announceStatus, IS_EN } from "./page-env.mjs";

// The static data-cite text names the chart; the link and access date are added on click so the
// citation points at this exact chart and records the day it was read. The sentence on what the chart
// does not show goes with it.
function chartCitation(btn) {
  const base = (btn.getAttribute("data-cite") || "").replace(/\s*https?:\/\/\S+$/, "");
  if (!base) return "";
  const canonical = document.querySelector('link[rel="canonical"]')?.href || location.href;
  const page = canonical.split("#")[0];
  const id = btn.closest("section.chart-section")?.id || "";
  const url = /^[a-z0-9-]+$/i.test(id) ? `${page}#${id}` : page;
  const today = new Intl.DateTimeFormat("sv-SE").format(new Date());
  const limit = btn.closest(".chart-section")?.querySelector(".chart-limit")?.textContent || "";
  const cite = IS_EN ? `${base} ${url} (accessed ${today}).` : `${base} ${url} (cit. ${today}).`;
  return `${cite} ${limit.replace(/\s+/g, " ").trim()}`.trim();
}

export function initChartCiteButtons() {
  for (const btn of document.querySelectorAll(".cite-btn")) {
    btn.addEventListener("click", () => {
      const text = chartCitation(btn);
      if (!text) return;
      const orig = btn.textContent;
      const announce = () => {
        btn.textContent = IS_EN ? "Copied" : "Zkopírováno";
        announceStatus(
          IS_EN
            ? "Chart citation copied to clipboard."
            : "Citace grafu byla zkopírována do schránky."
        );
        setTimeout(() => {
          btn.textContent = orig;
        }, 1600);
      };
      copyOrPrompt(text, IS_EN ? "Copy citation:" : "Zkopírujte citaci:", announce);
    });
  }
}
