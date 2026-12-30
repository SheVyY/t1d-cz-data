// Notices of foreign regulators about devices VZP still lists. The price list does not carry them,
// so a sensor withdrawn elsewhere would otherwise stand here with a price and nothing else.
// Each notice names only what the regulator states and links its page. Checked 2026-12-30.
const A8_LINKS = [
  {
    href: "https://www.aemps.gob.es/informa/la-aemps-informa-del-cese-de-comercializacion-y-retirada-del-mercado-del-sensor-y-transmisor-del-sistema-de-monitorizacion-continua-de-glucosa-a8-touchcare/",
    cs: "AEMPS (Španělsko)",
    en: "AEMPS (Spain)",
  },
  {
    href: "https://ansm.sante.fr/actualites/capteur-touchcare-md3658-medtrum-lansm-prend-une-decision-de-police-sanitaire-et-met-fin-a-letude-clinique-seecloop",
    cs: "ANSM (Francie)",
    en: "ANSM (France)",
  },
];

const A8_NOTICE = {
  cs: "Senzor MD3658 systému A8 TouchCare úřady ve Španělsku v březnu 2026 stáhly z trhu, ve Francii ho v lednu 2026 pozastavily. Co to znamená pro vás, ví vaše diabetologická ambulance.",
  en: "Regulators withdrew the MD3658 sensor of the A8 TouchCare system from the market in Spain in March 2026 and suspended it in France in January 2026. Your diabetes clinic can tell you what this means for you.",
  links: A8_LINKS,
};

// Sensor and transmitter are used only together, so both rows carry the notice.
const NOTICES = new Map([
  ["5014467", A8_NOTICE],
  ["5014466", A8_NOTICE],
]);

/** The regulators' notice for a VZP code in one language, or null. */
export function deviceNotice(code, locale = "cs") {
  const notice = NOTICES.get(String(code || ""));
  if (!notice) return null;
  const lang = locale === "en" ? "en" : "cs";
  return {
    label: lang === "en" ? "Regulators' notice" : "Upozornění úřadů",
    text: notice[lang],
    links: notice.links.map((l) => ({ href: l.href, label: l[lang] })),
  };
}

/**
 * The notice as a node: folded in a catalog row, where the label alone must be seen, and open in
 * the calculator (`open: true`). Null when the code has no notice.
 */
export function deviceNoticeNode(code, locale = "cs", { open = false } = {}) {
  const notice = deviceNotice(code, locale);
  if (!notice) return null;
  const box = document.createElement(open ? "p" : "details");
  box.className = open ? "device-notice is-open" : "device-notice";
  const label = document.createElement(open ? "strong" : "summary");
  label.textContent = open ? `${notice.label}:` : notice.label;
  const body = document.createElement("span");
  body.append(document.createTextNode(`${notice.text} `));
  notice.links.forEach((l, i) => {
    if (i > 0) body.append(document.createTextNode(", "));
    const a = document.createElement("a");
    a.href = l.href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = l.label;
    body.append(a);
  });
  box.append(label, document.createTextNode(" "), body);
  return box;
}
