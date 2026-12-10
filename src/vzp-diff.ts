// Compares two monthly VZP Group 05 (Diabetes) PZT catalogues to detect newly reimbursed,
// removed, or repriced CGM sensors, transmitters/receivers, insulin pumps, and pump consumables.
import {
  DEVICE_CATEGORY_LABELS_CS,
  VZP_MANUFACTURER_LABELS,
  type DeviceCategory,
} from "./classify.ts";
import { escapeXml } from "./text-format.ts";
import type { VzpDeviceRow } from "./vzp.ts";

export const WATCHED_ECOSYSTEM_CATEGORIES: readonly DeviceCategory[] = [
  "cgm_sensor",
  "cgm_transmitter_receiver",
  "cgm_signal_code",
  "insulin_pump",
  "pump_consumables",
] as const;

// Full diabetes device Group 05 scope for monthly changelog and /uhrady watch (adds strips,
// glucometers, pens, needles and lancets on top of pump/CGM hardware; excludes non-diabetes CADD).
export const WATCHED_DIABETES_CATEGORIES: readonly DeviceCategory[] = [
  ...WATCHED_ECOSYSTEM_CATEGORIES,
  "test_strips",
  "glucometer",
  "pens_needles_lancets",
] as const;

export type VzpFieldDelta = {
  field:
    | "name"
    | "supplement"
    | "manufacturer"
    | "reimbursement_group"
    | "category"
    | "prescription_limit"
    | "approval_flag"
    | "pack_size"
    | "quantity_limit"
    | "period_months"
    | "max_price_czk"
    | "reimbursement_czk"
    | "reimbursement_tier2_czk";
  before: string | number | null;
  after: string | number | null;
};

export type VzpDeviceChange = {
  vzp_code: string;
  category: DeviceCategory;
  name: string;
  manufacturer: string;
  deltas: VzpFieldDelta[];
  before: VzpDeviceRow;
  after: VzpDeviceRow;
};

export type VzpCatalogueDiff = {
  watchedCategories: DeviceCategory[];
  counts: {
    previousTotal: number;
    currentTotal: number;
    added: number;
    removed: number;
    changed: number;
  };
  added: VzpDeviceRow[];
  removed: VzpDeviceRow[];
  changed: VzpDeviceChange[];
};

const COMPARED_FIELDS: readonly VzpFieldDelta["field"][] = [
  "name",
  "supplement",
  "manufacturer",
  "reimbursement_group",
  "category",
  "prescription_limit",
  "approval_flag",
  "pack_size",
  "quantity_limit",
  "period_months",
  "max_price_czk",
  "reimbursement_czk",
  "reimbursement_tier2_czk",
];

function sortByCategoryAndCode<T extends { category: DeviceCategory; vzp_code: string }>(
  items: T[]
): T[] {
  return items.sort(
    (a, b) => a.category.localeCompare(b.category) || a.vzp_code.localeCompare(b.vzp_code)
  );
}

export function diffVzpCatalogues(
  previous: readonly VzpDeviceRow[],
  current: readonly VzpDeviceRow[],
  categories: readonly DeviceCategory[] = WATCHED_ECOSYSTEM_CATEGORIES
): VzpCatalogueDiff {
  const allowed = new Set<DeviceCategory>(categories);
  const prevFiltered = previous.filter((r) => allowed.has(r.category));
  const currFiltered = current.filter((r) => allowed.has(r.category));

  const prevByCode = new Map(prevFiltered.map((r) => [r.vzp_code, r]));
  const currByCode = new Map(currFiltered.map((r) => [r.vzp_code, r]));

  const added: VzpDeviceRow[] = [];
  const removed: VzpDeviceRow[] = [];
  const changed: VzpDeviceChange[] = [];

  for (const [code, curr] of currByCode) {
    const prev = prevByCode.get(code);
    if (!prev) {
      added.push(curr);
      continue;
    }
    const deltas: VzpFieldDelta[] = [];
    for (const field of COMPARED_FIELDS) {
      if (prev[field] !== curr[field]) {
        deltas.push({ field, before: prev[field], after: curr[field] });
      }
    }
    if (deltas.length > 0) {
      changed.push({
        vzp_code: code,
        category: curr.category,
        name: curr.name,
        manufacturer: curr.manufacturer,
        deltas,
        before: prev,
        after: curr,
      });
    }
  }

  for (const [code, prev] of prevByCode) {
    if (!currByCode.has(code)) {
      removed.push(prev);
    }
  }

  sortByCategoryAndCode(added);
  sortByCategoryAndCode(removed);
  sortByCategoryAndCode(changed);

  return {
    watchedCategories: [...categories],
    counts: {
      previousTotal: prevFiltered.length,
      currentTotal: currFiltered.length,
      added: added.length,
      removed: removed.length,
      changed: changed.length,
    },
    added,
    removed,
    changed,
  };
}

/**
 * Returns sorted unmapped VZP `VYR` manufacturer codes among watched T1D hardware rows
 * (ignoring empty codes and placeholder `"999"`) so monthly refreshes flag new brands early (#158).
 */
export function findUnmappedWatchedManufacturers(
  rows: readonly VzpDeviceRow[],
  categories: readonly DeviceCategory[] = WATCHED_ECOSYSTEM_CATEGORIES
): Array<{ vyr_code: string; sample_vzp_code: string; sample_name: string; distributor: string }> {
  const allowed = new Set<DeviceCategory>(categories);
  const found = new Map<
    string,
    { vyr_code: string; sample_vzp_code: string; sample_name: string; distributor: string }
  >();
  for (const r of rows) {
    if (!allowed.has(r.category)) continue;
    const code = r.manufacturer.trim().toUpperCase();
    if (!code || code === "999" || VZP_MANUFACTURER_LABELS[code]) continue;
    if (!found.has(code)) {
      found.set(code, {
        vyr_code: code,
        sample_vzp_code: r.vzp_code,
        sample_name: r.name,
        distributor: r.distributor,
      });
    }
  }
  return [...found.values()].sort((a, b) => a.vyr_code.localeCompare(b.vyr_code));
}

const fmtCzk = (v: number | null) =>
  v === null ? "-" : `${v.toLocaleString("cs-CZ", { maximumFractionDigits: 2 })} Kč`;

const FIELD_LABELS_CS: Record<VzpFieldDelta["field"], string> = {
  name: "název",
  supplement: "doplněk",
  manufacturer: "výrobce",
  reimbursement_group: "úhradová sk.",
  category: "kategorie",
  prescription_limit: "omezení preskripce",
  approval_flag: "schválení RL (LIM1)",
  pack_size: "velikost balení (MJD)",
  quantity_limit: "množstevní limit (UDOKS)",
  period_months: "užitná doba (měs.)",
  max_price_czk: "max. cena",
  reimbursement_czk: "úhrada VZP",
  reimbursement_tier2_czk: "úhrada VZP 2. pásmo (UHR2)",
};

/** Escapes untrusted upstream VZP text before embedding in Markdown table cells (#121). */
export function escapeMarkdownCell(value: string): string {
  return value
    .replace(/\r?\n+/g, " ")
    .replaceAll("\\", "\\\\")
    .replaceAll("|", "\\|")
    .replaceAll("[", "\\[")
    .replaceAll("]", "\\]")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("`", "\\`");
}

export function renderVzpDiffMarkdown(
  diff: VzpCatalogueDiff,
  meta: {
    generatedAt: string;
    previousUrl: string;
    currentUrl: string;
    previousVersion: number | null;
    currentVersion: number | null;
    allDiabeticSummary?: { added: number; removed: number; changed: number };
    unmappedManufacturers?: Array<{
      vyr_code: string;
      sample_vzp_code: string;
      sample_name: string;
      distributor: string;
    }>;
  }
): string {
  const prevLabel = meta.previousVersion ? `v${meta.previousVersion}` : "předchozí";
  const currLabel = meta.currentVersion ? `v${meta.currentVersion}` : "aktuální";

  const lines: string[] = [
    "# Měsíční hlídač změn VZP ČR (skupina 05: pomůcky pro diabetiky)",
    "",
    `Vygenerováno automaticky: **${meta.generatedAt.slice(0, 10)}** · Porovnání: **${prevLabel} → ${currLabel}** (všechny ceny a úhrady vč. 12 % DPH)`,
    "",
    "> **Nezávislý komunitní přehled (neoficiální výstup VZP ČR):** orientační srovnání bez záruky bezchybnosti; nenahrazuje stanovisko zdravotní pojišťovny ani lékařskou radu.",
    "",
    `- Předchozí číselník: \`${meta.previousUrl || "neuvedeno"}\``,
    `- Aktuální číselník: \`${meta.currentUrl || "neuvedeno"}\``,
    `- Sledované kategorie moderních T1D technologií: ${diff.watchedCategories
      .map((c) => DEVICE_CATEGORY_LABELS_CS[c])
      .join(", ")}.`,
    "",
    "## Souhrn změn",
    "",
    "| Metrika | Hodnota |",
    "| --- | ---: |",
    `| Položek ve sledovaných kategoriích (${prevLabel}) | ${diff.counts.previousTotal} |`,
    `| Položek ve sledovaných kategoriích (${currLabel}) | ${diff.counts.currentTotal} |`,
    `| Nově zařazené položky | **${diff.counts.added}** |`,
    `| Vyřazené položky | **${diff.counts.removed}** |`,
    `| Upravené položky (jakékoli sledované pole) | **${diff.counts.changed}** |`,
  ];

  if (meta.allDiabeticSummary) {
    lines.push(
      `| Celá diabetologická sk. 05 (vč. proužků a jehel) | +${meta.allDiabeticSummary.added} / −${meta.allDiabeticSummary.removed} / ~${meta.allDiabeticSummary.changed} |`
    );
  }

  lines.push("", "## 1. Nově zařazené položky", "");
  if (diff.added.length === 0) {
    lines.push("V tomto měsíci nepřibyla žádná nová položka ve sledovaných kategoriích.");
  } else {
    lines.push(
      "| Kód VZP | ÚHS | Kategorie | Název | Doplněk | Omezení | MJ | Distributor / výrobce | Úhrada VZP | Max. doplatek |",
      "| --- | --- | --- | --- | --- | --- | --- | --- | ---: | ---: |",
      ...diff.added.map(
        (r) =>
          `| \`${escapeMarkdownCell(r.vzp_code)}\` | \`${escapeMarkdownCell(r.reimbursement_group || "-")}\` | ${DEVICE_CATEGORY_LABELS_CS[r.category]} | ${escapeMarkdownCell(r.name)} | ${escapeMarkdownCell(r.supplement || "-")} | ${escapeMarkdownCell(r.prescription_limit || "-")} | ${escapeMarkdownCell(r.unit || "-")} | ${escapeMarkdownCell(r.distributor || r.manufacturer || "-")} | ${fmtCzk(r.reimbursement_czk)} | ${fmtCzk(r.max_copay_czk)} |`
      )
    );
  }

  lines.push("", "## 2. Vyřazené položky", "");
  if (diff.removed.length === 0) {
    lines.push("V tomto měsíci nebyla vyřazena žádná položka ve sledovaných kategoriích.");
  } else {
    lines.push(
      "| Kód VZP | Kategorie | Název | Doplněk | Výrobce | Původní úhrada VZP |",
      "| --- | --- | --- | --- | --- | ---: |",
      ...diff.removed.map(
        (r) =>
          `| \`${escapeMarkdownCell(r.vzp_code)}\` | ${DEVICE_CATEGORY_LABELS_CS[r.category]} | ${escapeMarkdownCell(r.name)} | ${escapeMarkdownCell(r.supplement || "-")} | ${escapeMarkdownCell(r.manufacturer || "-")} | ${fmtCzk(r.reimbursement_czk)} |`
      )
    );
  }

  lines.push("", "## 3. Změny u stávajících položek", "");
  if (diff.changed.length === 0) {
    lines.push("U stávajících položek ve sledovaných kategoriích nedošlo k žádné změně.");
  } else {
    lines.push(
      "| Kód VZP | Kategorie | Název | Změny |",
      "| --- | --- | --- | --- |",
      ...diff.changed.map((c) => {
        const summary = c.deltas
          .map((d) => {
            const label = FIELD_LABELS_CS[d.field];
            const formatVal = (v: string | number | null) =>
              d.field === "max_price_czk" ||
              d.field === "reimbursement_czk" ||
              d.field === "reimbursement_tier2_czk"
                ? fmtCzk(v as number | null)
                : escapeMarkdownCell(String(v ?? "-"));
            return `${label}: ${formatVal(d.before)} → ${formatVal(d.after)}`;
          })
          .join("; ");
        return `| \`${escapeMarkdownCell(c.vzp_code)}\` | ${DEVICE_CATEGORY_LABELS_CS[c.category]} | ${escapeMarkdownCell(c.name)} | ${summary} |`;
      })
    );
  }

  if (meta.unmappedManufacturers && meta.unmappedManufacturers.length > 0) {
    lines.push(
      "",
      "## 4. Nové nezařazené kódy výrobců (`VYR`) k doplnění do `src/classify.ts`",
      "",
      "| Kód VYR | Ukázkový kód VZP | Položka | Distributor |",
      "| --- | --- | --- | --- |",
      ...meta.unmappedManufacturers.map(
        (m) =>
          `| \`${escapeMarkdownCell(m.vyr_code)}\` | \`${escapeMarkdownCell(m.sample_vzp_code)}\` | ${escapeMarkdownCell(m.sample_name)} | ${escapeMarkdownCell(m.distributor)} |`
      )
    );
  }

  lines.push("");
  return lines.join("\n");
}

// Categories that have a dedicated interactive tab in `docs/pomucky.html#senzory-vzp`.
const POMUCKY_CATALOG_TAB_CATEGORIES: ReadonlySet<DeviceCategory> = new Set([
  "cgm_sensor",
  "cgm_transmitter_receiver",
  "insulin_pump",
]);

/**
 * Renders a valid RFC 4287 Atom 1.0 XML feed (`docs/vzp-feed.xml`) of monthly VZP Group 05
 * reimbursement changes (CGM sensors, transmitters, insulin pumps, consumables) with zero
 * personal email addresses and full XML escaping.
 */
export function renderVzpAtomFeed(
  diff: VzpCatalogueDiff,
  meta: {
    generatedAt: string;
    previousVersion: number | null;
    currentVersion: number | null;
    feedUrl?: string;
    siteUrl?: string;
    reportUrl?: string;
  }
): string {
  const feedUrl = meta.feedUrl ?? "https://data.sjednickou.cz/docs/vzp-feed.xml";
  const siteUrl = meta.siteUrl ?? "https://data.sjednickou.cz/docs/pomucky.html#senzory-vzp";
  const reportUrl =
    meta.reportUrl ?? "https://github.com/SheVyY/t1d-cz-data/blob/main/reports/vzp-monthly-diff.md";
  const prevLabel = meta.previousVersion ? `v${meta.previousVersion}` : "předchozí";
  const currLabel = meta.currentVersion ? `v${meta.currentVersion}` : "aktuální";
  const verKey = `${prevLabel}-${currLabel}`;

  const entries: string[] = [];

  // 1. Monthly overview entry
  const summaryLines = [
    `Porovnání úhradového katalogu VZP ČR (skupina 05): ${prevLabel} -> ${currLabel}.`,
    `Nově zařazené položky: ${diff.counts.added}, vyřazené: ${diff.counts.removed}, upravené: ${diff.counts.changed}.`,
  ];
  if (diff.added.length > 0) {
    summaryLines.push(
      `Novinky: ${diff.added
        .slice(0, 8)
        .map((r) => `${r.vzp_code} ${r.name} (${fmtCzk(r.reimbursement_czk)})`)
        .join("; ")}.`
    );
  }
  entries.push(
    [
      "  <entry>",
      `    <id>urn:t1d-cz-data:vzp-diff:${escapeXml(verKey)}:summary</id>`,
      `    <title>${escapeXml(`VZP sk. 05 (${prevLabel} -> ${currLabel}): +${diff.counts.added} nových, -${diff.counts.removed} vyřazených, ~${diff.counts.changed} upravených`)}</title>`,
      `    <link href="${escapeXml(reportUrl)}" rel="alternate" type="text/html" />`,
      `    <updated>${escapeXml(meta.generatedAt)}</updated>`,
      `    <summary type="text">${escapeXml(summaryLines.join(" "))}</summary>`,
      "  </entry>",
    ].join("\n")
  );

  // 2. Individual entries for newly added items
  for (const r of diff.added) {
    const title = `Nově hrazeno VZP (${currLabel}): ${r.name} (${r.vzp_code})`;
    const body = `${DEVICE_CATEGORY_LABELS_CS[r.category]} · ÚHS ${r.reimbursement_group || "-"} · výrobce ${r.manufacturer_name || r.manufacturer || "-"} · úhrada ${fmtCzk(r.reimbursement_czk)} · max. doplatek ${fmtCzk(r.max_copay_czk)}${r.supplement ? ` · ${r.supplement}` : ""}.`;
    const entryUrl = POMUCKY_CATALOG_TAB_CATEGORIES.has(r.category) ? siteUrl : reportUrl;
    entries.push(
      [
        "  <entry>",
        `    <id>urn:t1d-cz-data:vzp-diff:${escapeXml(verKey)}:added:${escapeXml(r.vzp_code)}</id>`,
        `    <title>${escapeXml(title)}</title>`,
        `    <link href="${escapeXml(entryUrl)}" rel="alternate" type="text/html" />`,
        `    <updated>${escapeXml(meta.generatedAt)}</updated>`,
        `    <summary type="text">${escapeXml(body)}</summary>`,
        "  </entry>",
      ].join("\n")
    );
  }

  // 3. Individual entries for removed items
  for (const r of diff.removed) {
    const title = `Vyřazeno z úhrad VZP (${currLabel}): ${r.name} (${r.vzp_code})`;
    const body = `${DEVICE_CATEGORY_LABELS_CS[r.category]} · výrobce ${r.manufacturer_name || r.manufacturer || "-"} · původní úhrada ${fmtCzk(r.reimbursement_czk)}.`;
    entries.push(
      [
        "  <entry>",
        `    <id>urn:t1d-cz-data:vzp-diff:${escapeXml(verKey)}:removed:${escapeXml(r.vzp_code)}</id>`,
        `    <title>${escapeXml(title)}</title>`,
        `    <link href="${escapeXml(reportUrl)}" rel="alternate" type="text/html" />`,
        `    <updated>${escapeXml(meta.generatedAt)}</updated>`,
        `    <summary type="text">${escapeXml(body)}</summary>`,
        "  </entry>",
      ].join("\n")
    );
  }

  // 4. Individual entries for changed items
  for (const c of diff.changed) {
    const deltaText = c.deltas
      .map(
        (d) =>
          `${FIELD_LABELS_CS[d.field]}: ${String(d.before ?? "-")} -> ${String(d.after ?? "-")}`
      )
      .join("; ");
    const title = `Změna úhrady/parametrů VZP (${currLabel}): ${c.name} (${c.vzp_code})`;
    entries.push(
      [
        "  <entry>",
        `    <id>urn:t1d-cz-data:vzp-diff:${escapeXml(verKey)}:changed:${escapeXml(c.vzp_code)}</id>`,
        `    <title>${escapeXml(title)}</title>`,
        `    <link href="${escapeXml(reportUrl)}" rel="alternate" type="text/html" />`,
        `    <updated>${escapeXml(meta.generatedAt)}</updated>`,
        `    <summary type="text">${escapeXml(`${DEVICE_CATEGORY_LABELS_CS[c.category]} · ${deltaText}.`)}</summary>`,
        "  </entry>",
      ].join("\n")
    );
  }

  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="cs">',
    `  <id>${escapeXml(feedUrl)}</id>`,
    "  <title>t1d-cz-data: Měsíční změny úhrad VZP ČR (CGM a inzulinové pumpy)</title>",
    "  <subtitle>Nezávislý automaticky generovaný přehled změn úhrad pomůcek skupiny 05 z veřejného katalogu VZP ČR (pouze informativní, nenahrazuje lékařskou ani úhradovou radu; zpracování CC BY 4.0).</subtitle>",
    `  <link href="${escapeXml(feedUrl)}" rel="self" type="application/atom+xml" />`,
    `  <link href="${escapeXml(siteUrl)}" rel="alternate" type="text/html" />`,
    `  <updated>${escapeXml(meta.generatedAt)}</updated>`,
    "  <author>",
    "    <name>Sebastian Hozák (t1d-cz-data, nezávislý komunitní projekt)</name>",
    "    <uri>https://github.com/SheVyY/t1d-cz-data</uri>",
    "  </author>",
    "  <rights>Zpracování a klasifikace pod CC BY 4.0 (t1d-cz-data); primární úhradová data VZP ČR PZT sk. 05 bez autorskoprávního zamykání.</rights>",
    ...entries,
    "</feed>",
    "",
  ].join("\n");
}
