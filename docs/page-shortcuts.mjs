// Copy buttons of the SQL and citation snippets, and the back-to-top shortcut.
import { copyOrPrompt } from "./browser-actions.mjs";
import { announceStatus, IS_EN } from "./page-env.mjs";

export function initPageShortcuts() {
  for (const copyBtn of document.querySelectorAll("[data-copy-target]")) {
    copyBtn.addEventListener("click", () => {
      const sel = copyBtn.getAttribute("data-copy-target");
      const target = sel ? document.querySelector(sel) : null;
      let text = "";
      if (target) {
        const isCode = target.tagName === "CODE" || target.tagName === "PRE";
        if (isCode) {
          text = (target.textContent || "").trim();
        } else {
          const paras = [...target.querySelectorAll("p")];
          text =
            paras.length > 0
              ? paras
                  .map((p) => (p.textContent || "").replace(/\s+/g, " ").trim())
                  .filter(Boolean)
                  .join("\n")
              : (target.textContent || "").replace(/\s+/g, " ").trim();
        }
      }
      if (!text) return;
      const orig = copyBtn.textContent;
      const done = () => {
        copyBtn.textContent = IS_EN ? "Copied" : "Zkopírováno";
        announceStatus(IS_EN ? "Snippet copied to clipboard." : "Text zkopírován do schránky.");
        setTimeout(() => {
          copyBtn.textContent = orig;
        }, 1800);
      };
      copyOrPrompt(text, IS_EN ? "Copy snippet:" : "Zkopírujte text:", done);
    });
  }

  const backToTopEl = document.getElementById("back-to-top");
  if (backToTopEl) {
    const syncBackToTop = () => {
      backToTopEl.hidden = window.scrollY < 700;
    };
    window.addEventListener("scroll", syncBackToTop, { passive: true });
    syncBackToTop();
  }
}
