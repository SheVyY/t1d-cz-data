// Inline glossary popovers of the region explorer (strict cohort, ESP 2013, SDC < 5).

const GLOSSARY_COPY = {
  cs: {
    strict: {
      term: "Přísná kohorta (čistě na inzulinu)",
      body: "Pacienti v registru ÚZIS NDR s vykázanou léčbou inzulinem (ATC A10A) bez neinzulinových antidiabetik (A10B včetně GLP-1 RA A10BJ) a bez fixních kombinací A10AE5*. U mládeže 0–19 let jde o spolehlivý zástupný odhad DM1; u všech věků dává přísná kohorta bez jiného léku na cukrovku od roku 2010 celkem 34 294 osob.",
    },
    esp2013: {
      term: "ESP 2013 (věková standardizace)",
      body: "Přímá standardizace na Evropskou standardní populaci 2013. Odstraňuje vliv různého věkového složení krajů (např. mladší Praha vs. starší Morava), aby šlo srovnávat míry na 100 000 obyvatel férově. Ve srovnávači jde o skupinu podle léčby (všichni čistě na inzulinu), většinou dospělé s 2. typem; ne výskyt 1. typu.",
    },
    sdc: {
      term: "SDC < 5 (ochrana soukromí)",
      body: "Statistická ochrana důvěrnosti: jakákoli buňka s 1 až 4 osobami (a doplňkové buňky, ze kterých by šla dopočítat) je skryta jako null. Grafy a tabulky tyto buňky nikdy nenahrazují nulou ani nedopočítávají.",
    },
  },
  en: {
    strict: {
      term: "Strict insulin-only cohort",
      body: "Patients in the ÚZIS NDR register receiving insulin (ATC A10A) without non-insulin antidiabetics (A10B, including GLP-1 RAs A10BJ) and without fixed combinations (A10AE5*). In youth aged 0–19 this closely tracks T1D; across all ages, the strict cohort with no other diabetes medicine since 2010 yields 34,294 people.",
    },
    esp2013: {
      term: "ESP 2013 (age standardization)",
      body: "Direct standardization to the European Standard Population 2013. Removes regional age-structure differences (such as younger Prague vs. older regions) so rates per 100,000 inhabitants compare fairly. In this explorer it covers a therapy-based group (all insulin-only), mostly adults with type 2 diabetes; not type 1 incidence.",
    },
    sdc: {
      term: "SDC < 5 (disclosure control)",
      body: "Statistical disclosure control: any cell with 1 to 4 people (plus complementary cells) is published as null. Charts and tables never substitute zero or impute suppressed cells.",
    },
  },
};

export function initExplorerGlossary({ glossaryPanel, glossaryBtns, locale, isEn }) {
  let openGlossaryKey = null;
  function renderGlossary(key) {
    openGlossaryKey = key;
    glossaryBtns.forEach((b) => {
      b.setAttribute(
        "aria-expanded",
        b.getAttribute("data-glossary-key") === key ? "true" : "false"
      );
    });
    if (!glossaryPanel) return;
    if (!key || !GLOSSARY_COPY[locale]?.[key]) {
      glossaryPanel.hidden = true;
      glossaryPanel.replaceChildren();
      return;
    }
    const item = GLOSSARY_COPY[locale][key];
    glossaryPanel.hidden = false;
    glossaryPanel.replaceChildren();
    const head = document.createElement("div");
    head.className = "rex-glossary-head";
    const strong = document.createElement("strong");
    strong.textContent = item.term;
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "rex-glossary-close";
    closeBtn.textContent = isEn ? "Close" : "Zavřít";
    closeBtn.addEventListener("click", () => renderGlossary(null));
    head.append(strong, closeBtn);
    const p = document.createElement("p");
    p.textContent = item.body;
    glossaryPanel.append(head, p);
  }
  glossaryBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const k = btn.getAttribute("data-glossary-key");
      renderGlossary(openGlossaryKey === k ? null : k);
    });
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && openGlossaryKey) renderGlossary(null);
  });
}
