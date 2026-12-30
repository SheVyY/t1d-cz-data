// Draws a print data model into `#print-profile-sheet` with strict CSP-safe DOM APIs.

/** Ensures the dedicated `#print-profile-sheet` container exists directly under `document.body`. */
export function ensurePrintSheetContainer(doc = document) {
  let el = doc.getElementById ? doc.getElementById("print-profile-sheet") : null;
  if (!el) {
    el = doc.createElement("section");
    el.setAttribute("id", "print-profile-sheet");
    el.className = "print-profile-sheet";
    el.setAttribute("aria-label", "Printable A4 data profile");
    if (doc.body) doc.body.appendChild(el);
  }
  return el;
}

/**
 * Populates `#print-profile-sheet` with a clean single-page A4 editorial brief using strict CSP-safe DOM APIs.
 */
export function renderPrintProfileSheet(model, container = ensurePrintSheetContainer()) {
  if (!model || !container) return false;

  container.setAttribute("data-profile-kind", model.kind);
  container.setAttribute("aria-label", model.eyebrow + " " + model.title);

  const header = document.createElement("header");
  header.className = "pps-header";
  const eyebrow = document.createElement("p");
  eyebrow.className = "pps-eyebrow";
  eyebrow.textContent = model.eyebrow;
  const h1 = document.createElement("h2");
  h1.className = "pps-title";
  h1.textContent = model.title;
  const sub = document.createElement("p");
  sub.className = "pps-subtitle";
  sub.textContent = model.subtitle;
  const urlLine = document.createElement("p");
  urlLine.className = "pps-url";
  urlLine.textContent = model.canonicalUrl;
  header.append(eyebrow, h1, sub, urlLine);

  const strip = document.createElement("div");
  strip.className = "pps-metrics";
  for (const m of model.metrics) {
    const item = document.createElement("div");
    item.className = "pps-metric";
    const lbl = document.createElement("span");
    lbl.className = "pps-metric-label";
    lbl.textContent = m.label;
    const val = document.createElement("strong");
    val.className = m.suppressed ? "pps-metric-val is-sdc" : "pps-metric-val";
    val.textContent = m.value;
    item.append(lbl, val);
    if (m.detail) {
      const det = document.createElement("span");
      det.className = "pps-metric-detail";
      det.textContent = m.detail;
      item.appendChild(det);
    }
    strip.appendChild(item);
  }

  const body = document.createElement("div");
  body.className = "pps-sections";
  for (const sec of model.sections) {
    const block = document.createElement("div");
    block.className = "pps-section";
    const h3 = document.createElement("h3");
    h3.className = "pps-section-title";
    h3.textContent = sec.heading;
    const table = document.createElement("table");
    table.className = "pps-table";
    const thead = document.createElement("thead");
    const trHead = document.createElement("tr");
    for (const col of sec.columns) {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = col;
      trHead.appendChild(th);
    }
    thead.appendChild(trHead);
    const tbody = document.createElement("tbody");
    for (const r of sec.rows) {
      const tr = document.createElement("tr");
      r.forEach((cell, idx) => {
        const node = document.createElement(idx === 0 ? "th" : "td");
        if (idx === 0) node.scope = "row";
        node.textContent = String(cell);
        tr.appendChild(node);
      });
      tbody.appendChild(tr);
    }
    table.append(thead, tbody);
    block.append(h3, table);
    body.appendChild(block);
  }

  const caveatBox = document.createElement("div");
  caveatBox.className = "pps-caveats";
  for (const text of model.caveats) {
    const p = document.createElement("p");
    p.textContent = text;
    caveatBox.appendChild(p);
  }

  const footer = document.createElement("footer");
  footer.className = "pps-footer";
  const srcP = document.createElement("p");
  srcP.textContent = model.sourcesLine;
  const citP = document.createElement("p");
  citP.textContent = model.citationLine;
  footer.append(srcP, citP);

  container.replaceChildren(header, strip, body, caveatBox, footer);
  return true;
}
