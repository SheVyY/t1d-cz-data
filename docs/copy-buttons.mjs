// Copy buttons next to an address or a command. The text is taken from the element the reader sees,
// so what lands in the clipboard can never differ from the page.
import { copyText } from "./catalog-inspector.mjs";

export function initCopyButtons({ isEn, announceStatus }) {
  for (const button of document.querySelectorAll("[data-copy-from]")) {
    button.addEventListener("click", () => {
      const shown = document.getElementById(button.dataset.copyFrom)?.textContent ?? "";
      // The HTML source wraps long commands, a terminal needs them on one line.
      const text = shown.trim().replace(/\s+/g, " ");
      copyText(text, button, isEn, announceStatus, isEn ? "Copied." : "Zkopírováno.");
    });
  }
}
