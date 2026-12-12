// Runs in <head> before first paint so a saved light/dark choice never flashes the other theme.
// Read-only: nothing is written to localStorage here (only an explicit click on the switch writes).
try {
  var t = window.localStorage.getItem("t1d-cz-data-theme");
  if (t === "light" || t === "dark") document.documentElement.dataset.theme = t;
} catch (e) {
  // Storage blocked: the site follows the device.
}
// Controls that only work with scripts (the chart/table switch) show from the first paint, so
// they never push the chart down later and never sit dead on a page without scripts.
document.documentElement.classList.add("js");
