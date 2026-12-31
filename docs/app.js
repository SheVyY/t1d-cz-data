// Client-side entry for the t1d-cz-data static explorer. Each part of the page lives in its own
// module beside this file; this one starts them in order and connects the ones that share data.
import { initCatalogExplorer } from "./catalog-view.mjs";
import { initChartCiteButtons } from "./chart-cite.mjs";
import { createChartEmbedder } from "./chart-embed.mjs";
import { enhanceChartFigures } from "./chart-figures.mjs";
import { initChartGroups, VALID_CHART_GROUPS } from "./chart-groups.mjs";
import { initChartPngButtons } from "./chart-png.mjs";
import { initChartTables } from "./chart-table.mjs";
import { initChartZoom } from "./chart-zoom.mjs";
import { initCitationModal } from "./cite-modal.mjs";
import { initCopyButtons } from "./copy-buttons.mjs";
import { initCustomSelects } from "./custom-select.mjs";
import { initDistrictExplorer } from "./district-explorer.mjs";
import { initMobileShell } from "./mobile-shell.mjs";
import { initMobileText } from "./mobile-text.mjs";
import { initDevicesPaneSwitcher } from "./mobile-views.mjs";
import { announceStatus, IS_EN, LOCALE, ROOT_PREFIX } from "./page-env.mjs";
import { initPageShortcuts } from "./page-shortcuts.mjs";
import { initPrintChrome } from "./print-chrome.mjs";
import { initIntroStoryStepper, initRegionExplorer } from "./region-explorer.mjs";
import { loadProvenance } from "./source-provenance.mjs";
import { createVzpCatalog } from "./vzp-catalog.mjs";
import { loadVzpChangelog } from "./vzp-changelog.mjs";
import { loadVzpDevices } from "./vzp-load.mjs";

// Read the chart list before anything below adds its own links to the chart footers.
const embedder = createChartEmbedder();

// First, so a later failure on the page still leaves a clean printed header and footer.
initPrintChrome();
initMobileShell({ isEn: IS_EN, rootPrefix: ROOT_PREFIX, announceStatus });
initMobileText({ isEn: IS_EN });
const citationModal = initCitationModal({ isEn: IS_EN, announceStatus });
let catalogExplorer = null;
const devicesPane = initDevicesPaneSwitcher({ isEn: IS_EN, announceStatus });
// The table view needs no Vega: it is also the way to the numbers when a chart fails to draw.
// A chart embedded while hidden got no width, so showing it again re-embeds it at its real width.
initChartTables(document.getElementById("charts-panel") || document, {
  isEn: IS_EN,
  onChartShown: () => chartGroups.scheduleChartReembed(),
});
const chartZoom = initChartZoom(document.getElementById("charts-panel") || document, {
  isEn: IS_EN,
  render: embedder.renderZoomedChart,
});

enhanceChartFigures();
const chartGroups = initChartGroups({ ...embedder, chartZoom });
initChartPngButtons(embedder);
initChartCiteButtons();

const vzpCatalog = createVzpCatalog({ devicesPane });
loadVzpDevices({ catalog: vzpCatalog, devicesPane });
const districts = initDistrictExplorer();
loadProvenance({
  onSnapshotDate: districts.setSnapshotDate,
  onCiteMeta: (citeMeta) => {
    citationModal.setMeta(citeMeta);
    if (catalogExplorer) catalogExplorer.setMeta(citeMeta);
  },
});
loadVzpChangelog({ onRows: vzpCatalog.setChangelogRows });
initPageShortcuts();
initCustomSelects();

initIntroStoryStepper({
  onJumpToChart: (grp) => {
    if (VALID_CHART_GROUPS.has(grp)) chartGroups.showChartGroup(grp);
  },
});

initRegionExplorer({
  rootPrefix: ROOT_PREFIX,
  locale: LOCALE,
  announceStatus,
});

catalogExplorer = initCatalogExplorer({
  rootPrefix: ROOT_PREFIX,
  isEn: IS_EN,
  announceStatus,
});

initCopyButtons({ isEn: IS_EN, announceStatus });
