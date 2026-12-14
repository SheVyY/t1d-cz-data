// Academic and press citation modal (<dialog>) for t1d-cz-data.
// Provides 1-click copy for APA 7th, Vancouver/ICMJE, BibTeX, and press attribution.
// Strict CSP, zero innerHTML, full keyboard tab navigation, and focus restoration.
import { makeCloseSvg } from "./sheet-close-icon.mjs";

const PORTAL_URL = "https://data.sjednickou.cz/";
const CFF_URL = "https://github.com/SheVyY/t1d-cz-data/blob/main/CITATION.cff";
// The Zenodo DOI is minted with the first tagged release; until then citations point to the portal.
// Keep this in step with `doi:` in CITATION.cff (a test checks the two match).
const DOI = null;

function buildFormats(isEn, meta) {
  // Access date in the reader's local calendar day: a citation copied at 00:30 must not say yesterday.
  const today = new Date();
  const todayIso = new Intl.DateTimeFormat("sv-SE").format(today);
  const todayText = new Intl.DateTimeFormat(isEn ? "en-US" : "cs-CZ", {
    day: "numeric",
    month: isEn ? "long" : "numeric",
    year: "numeric",
  }).format(today);
  const snapshotDate = meta.snapshotDate || todayIso;
  const year = snapshotDate.slice(0, 4);
  const version = meta.version || "1.0.0";
  const doiUrl = DOI ? `https://doi.org/${DOI}` : null;
  // APA: a DOI is stable and needs no access date; a portal URL changes, so it carries one.
  const apaLocator = doiUrl
    ? doiUrl
    : isEn
      ? `Retrieved ${todayText}, from ${PORTAL_URL}`
      : `Získáno ${todayText} z ${PORTAL_URL}`;
  const vancouverDoi = DOI ? ` doi:${DOI}` : "";
  const bibDoi = DOI ? `,\n  doi       = {${DOI}}` : "";
  if (isEn) {
    return [
      {
        id: "apa",
        label: "APA 7th",
        hint: "Scientific and policy publications (also cite the primary ÚZIS ČR, CZSO, VZP ČR, or SÚKL extract from provenance.json).",
        code: false,
        text: `Hozák, S. (${year}). t1d-cz-data: Open Data on Type 1 Diabetes (ICD-10 E10) in Czechia (Version ${version}, snapshot ${snapshotDate}) [Data set]. ${apaLocator} (derived from official ÚZIS ČR, CZSO, VZP ČR, and SÚKL open registers; CC BY 4.0).`,
      },
      {
        id: "vancouver",
        label: "Vancouver",
        hint: "Biomedical journals following ICMJE style (Diabetologia, Diabetes Care, The Lancet).",
        code: false,
        text: `Hozák S. t1d-cz-data: Open Data on Type 1 Diabetes in Czechia [dataset]. Version ${version}. ${year} [snapshot ${snapshotDate}; cited ${todayIso}]. Available from: ${PORTAL_URL}${vancouverDoi} (derived from official ÚZIS ČR, CZSO, VZP ČR, and SÚKL open registers; CC BY 4.0).`,
      },
      {
        id: "bibtex",
        label: "BibTeX",
        hint: "UTF-8 entry for BibLaTeX, Biber, Zotero, Quarto, and R Markdown (synced from provenance.json).",
        code: true,
        text: `@dataset{hozak_t1d_cz_data_${year},\n  author    = {Hozák, Sebastian},\n  title     = {t1d-cz-data: Open Data on Type 1 Diabetes in Czechia (ICD-10 E10)},\n  year      = {${year}},\n  date      = {${snapshotDate}},\n  version   = {${version}},\n  url       = {${PORTAL_URL}},\n  urldate   = {${todayIso}}${bibDoi},\n  note      = {Derived from official ÚZIS ČR, CZSO, VZP ČR, and SÚKL open registers; CC BY 4.0}\n}`,
      },
      {
        id: "press",
        label: "Press & slides",
        hint: "Short CC BY 4.0 attribution line beneath figures, charts, and media graphics.",
        code: false,
        text: "Source: ÚZIS ČR / CZSO / VZP ČR / SÚKL, processed by t1d-cz-data (data.sjednickou.cz), CC BY 4.0.",
      },
    ];
  }
  return [
    {
      id: "apa",
      label: "APA 7",
      hint: "Odborné texty, závěrečné práce a veřejné analýzy (uveďte i primární sadu ÚZIS ČR, ČSÚ, VZP ČR či SÚKL z provenance.json).",
      code: false,
      text: `Hozák, S. (${year}). t1d-cz-data: Otevřená data o diabetu 1. typu v Česku (verze ${version}, stav dat ${snapshotDate}) [datová sada]. ${apaLocator} (zpracováno z otevřených registrů ÚZIS ČR, ČSÚ, VZP ČR a SÚKL; CC BY 4.0).`,
    },
    {
      id: "vancouver",
      label: "Vancouver",
      hint: "Lékařské časopisy dle normy ICMJE (Diabetologia, Diabetes Care, The Lancet, DMEV).",
      code: false,
      text: `Hozák S. t1d-cz-data: Otevřená data o diabetu 1. typu v Česku [datová sada]. Verze ${version}. ${year} [stav dat ${snapshotDate}; cit. ${todayIso}]. Dostupné z: ${PORTAL_URL}${vancouverDoi} (zpracováno z otevřených registrů ÚZIS ČR, ČSÚ, VZP ČR a SÚKL; CC BY 4.0).`,
    },
    {
      id: "bibtex",
      label: "BibTeX",
      hint: "Záznam UTF-8 pro BibLaTeX, Biber, Zotero, Quarto a R Markdown (načteno z provenance.json).",
      code: true,
      text: `@dataset{hozak_t1d_cz_data_${year},\n  author    = {Hozák, Sebastian},\n  title     = {t1d-cz-data: Otevřená data o diabetu 1. typu v Česku (MKN-10 E10)},\n  year      = {${year}},\n  date      = {${snapshotDate}},\n  version   = {${version}},\n  url       = {${PORTAL_URL}},\n  urldate   = {${todayIso}}${bibDoi},\n  note      = {Zpracováno z otevřených dat ÚZIS ČR, ČSÚ, VZP ČR a SÚKL; CC BY 4.0}\n}`,
    },
    {
      id: "press",
      label: "Média a prezentace",
      hint: "Krátké uvedení zdroje pod graf, tabulku nebo prezentaci (CC BY 4.0).",
      code: false,
      text: "Zdroj: ÚZIS ČR / ČSÚ / VZP ČR / SÚKL, zpracování t1d-cz-data (data.sjednickou.cz), CC BY 4.0.",
    },
  ];
}

export function initCitationModal({ isEn = false, announceStatus } = {}) {
  let dialog = null;
  let opener = null;
  let activeId = "apa";
  let meta = { snapshotDate: null, version: null };
  let formats = buildFormats(isEn, meta);
  let renderActiveRef = null;

  function ensureDialog() {
    if (dialog) return dialog;
    dialog = document.createElement("dialog");
    dialog.id = "cite-modal";
    dialog.className = "mobile-sheet cite-modal";
    dialog.setAttribute("aria-labelledby", "cite-modal-title");

    const surface = document.createElement("div");
    surface.className = "sheet-surface cite-modal-surface";

    const handle = document.createElement("div");
    handle.className = "sheet-handle";
    handle.setAttribute("aria-hidden", "true");

    const header = document.createElement("div");
    header.className = "sheet-header";

    const title = document.createElement("h2");
    title.id = "cite-modal-title";
    title.className = "sheet-title";
    title.textContent = isEn ? "Cite this dataset (CC BY 4.0)" : "Jak citovat tuto datovou sadu";

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "sheet-close";
    closeBtn.setAttribute("aria-label", isEn ? "Close citation dialog" : "Zavřít okno citace");
    closeBtn.appendChild(makeCloseSvg());
    closeBtn.addEventListener("click", () => dialog.close());
    header.append(title, closeBtn);

    const body = document.createElement("div");
    body.className = "sheet-body cite-modal-body";

    const tabList = document.createElement("div");
    tabList.className = "cite-tabs";
    tabList.setAttribute("role", "tablist");
    tabList.setAttribute("aria-label", isEn ? "Citation style" : "Formát citace");

    const hintEl = document.createElement("p");
    hintEl.className = "cite-modal-hint";

    const preEl = document.createElement("pre");
    preEl.className = "cite-modal-pre";
    preEl.tabIndex = 0;
    const codeEl = document.createElement("code");
    preEl.appendChild(codeEl);

    const actions = document.createElement("div");
    actions.className = "cite-modal-actions";

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "btn-primary cite-modal-copy";
    copyBtn.textContent = isEn ? "Copy citation" : "Zkopírovat citaci";

    const cffLink = document.createElement("a");
    cffLink.className = "dl-link";
    cffLink.href = CFF_URL;
    cffLink.target = "_blank";
    cffLink.rel = "noopener noreferrer";
    cffLink.textContent = isEn ? "CITATION.cff on GitHub ↗" : "CITATION.cff na GitHubu ↗";

    actions.append(copyBtn, cffLink);

    const footNote = document.createElement("p");
    footNote.className = "cite-modal-foot";
    footNote.textContent = isEn
      ? "Data license: CC BY 4.0; pipeline code: MIT. For peer-reviewed papers, please also cite the primary ÚZIS ČR / CZSO / VZP ČR / SÚKL extract and snapshot date from provenance.json."
      : "Licence dat: CC BY 4.0; kód zpracování: MIT. V odborných pracích citujte také primární zdroj (ÚZIS ČR / ČSÚ / VZP ČR / SÚKL) a datum stavu dat z provenance.json.";

    const tabButtons = [];
    const renderActive = () => {
      const item = formats.find((f) => f.id === activeId) || formats[0];
      for (const b of tabButtons) {
        const sel = b.getAttribute("data-cite-fmt") === item.id;
        b.setAttribute("aria-selected", sel ? "true" : "false");
        b.setAttribute("tabindex", sel ? "0" : "-1");
      }
      hintEl.textContent = item.hint;
      codeEl.textContent = item.text;
      preEl.classList.toggle("is-prose", !item.code);
    };
    renderActiveRef = renderActive;

    formats.forEach((fmt, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cite-tab";
      btn.setAttribute("role", "tab");
      btn.setAttribute("data-cite-fmt", fmt.id);
      btn.setAttribute("aria-selected", fmt.id === activeId ? "true" : "false");
      btn.setAttribute("tabindex", fmt.id === activeId ? "0" : "-1");
      btn.textContent = fmt.label;
      btn.addEventListener("click", () => {
        activeId = fmt.id;
        renderActive();
      });
      btn.addEventListener("keydown", (e) => {
        let next = null;
        if (e.key === "ArrowRight") next = (idx + 1) % formats.length;
        else if (e.key === "ArrowLeft") next = (idx - 1 + formats.length) % formats.length;
        else if (e.key === "Home") next = 0;
        else if (e.key === "End") next = formats.length - 1;
        if (next === null) return;
        e.preventDefault();
        activeId = formats[next].id;
        renderActive();
        tabButtons[next].focus();
      });
      tabList.appendChild(btn);
      tabButtons.push(btn);
    });

    copyBtn.addEventListener("click", () => {
      const item = formats.find((f) => f.id === activeId) || formats[0];
      const orig = isEn ? "Copy citation" : "Zkopírovat citaci";
      const done = () => {
        copyBtn.textContent = isEn ? "Copied" : "Zkopírováno";
        if (typeof announceStatus === "function") {
          announceStatus(
            isEn
              ? `${item.label} citation copied to clipboard.`
              : `Citace (${item.label}) zkopírována do schránky.`
          );
        }
        setTimeout(() => {
          copyBtn.textContent = orig;
        }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(item.text).then(done, () => {
          window.prompt(isEn ? "Copy citation:" : "Zkopírujte citaci:", item.text);
        });
      } else {
        window.prompt(isEn ? "Copy citation:" : "Zkopírujte citaci:", item.text);
      }
    });

    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) dialog.close();
    });
    dialog.addEventListener("close", () => {
      // preventScroll: returning focus must not jump the page to the header button.
      if (opener && typeof opener.focus === "function") opener.focus({ preventScroll: true });
      opener = null;
    });

    body.append(tabList, hintEl, preEl, actions, footNote);
    surface.append(handle, header, body);
    dialog.appendChild(surface);
    document.body.appendChild(dialog);
    renderActive();
    return dialog;
  }

  function openModal(triggerEl) {
    opener = triggerEl || null;
    const dlg = ensureDialog();
    if (!dlg.open) dlg.showModal();
  }

  document.addEventListener("click", (e) => {
    const trigger = e.target instanceof Element ? e.target.closest("[data-cite-modal-open]") : null;
    if (!trigger) return;
    e.preventDefault();
    const moreSheet = document.getElementById("mobile-more-sheet");
    if (moreSheet && moreSheet.open) moreSheet.close();
    openModal(trigger);
  });

  function setMeta(nextMeta) {
    meta = {
      snapshotDate: nextMeta?.snapshotDate || meta.snapshotDate,
      version: nextMeta?.version || meta.version,
    };
    formats = buildFormats(isEn, meta);
    if (typeof renderActiveRef === "function") renderActiveRef();
  }

  return { open: openModal, setMeta };
}
