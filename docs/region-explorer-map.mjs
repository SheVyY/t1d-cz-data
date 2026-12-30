// Map view of the region explorer: 14 regions with a Prague callout and a legend.
import { isDarkTheme } from "./mobile-shell.mjs";
import { formatMetricValue, resolveMapFill } from "./region-explorer-logic.mjs";
import { svgEl } from "./region-explorer-svg.mjs";

// forExport returns a light, static copy without selection outlines or handlers.
export function renderMapView(ctx, series, { forExport = false } = {}) {
  const { state, locale, isEn, abbrMap, stageEl, renderReadout, toggleRegion } = ctx;
  if (!state.mapPaths) return null;
  const dark = forExport ? false : isDarkTheme();
  const W = 640;
  const H = 374;
  const yr = state.year;
  const czVal = series.czByYear.get(yr) ?? null;

  const svg = svgEl("svg", {
    class: forExport ? null : "explorer-svg explorer-map-svg",
    viewBox: `0 0 ${W} ${H}`,
    role: "group",
    "aria-label": `${isEn ? series.metric.labelEn : series.metric.labelCs} (${yr})`,
  });

  const pragueInfo = state.mapPaths.find((p) => p.code === "CZ010");

  for (const item of state.mapPaths) {
    const reg = series.byRegion.get(item.code);
    const pt = reg?.points.get(yr);
    const val = pt ? pt.value : null;
    const { fill, ink, suppressed } = resolveMapFill(val, czVal, series.metric, dark);
    const isSelected = !forExport && state.selected.includes(item.code);

    const g = forExport
      ? svgEl("g")
      : svgEl("g", {
          class: "rex-map-region",
          tabindex: "0",
          role: "button",
          "aria-pressed": isSelected ? "true" : "false",
          "aria-label": `${isEn ? item.nameEn : item.nameCs}: ${formatMetricValue(val, series.metric.unit, locale)}`,
        });
    g.appendChild(
      svgEl("path", {
        d: item.d,
        fill,
        stroke: isSelected ? (dark ? "#e9f0f2" : "#111827") : dark ? "#0b141a" : "#ffffff",
        "stroke-width": isSelected ? 2.2 : 1.3,
      })
    );

    if (item.code !== "CZ010") {
      const shortVal = suppressed
        ? "< 5"
        : series.metric.unit === "pct"
          ? isEn
            ? `${Math.round(val)}%`
            : `${Math.round(val)} %`
          : String(Math.round(val));
      g.appendChild(
        svgEl(
          "text",
          {
            x: item.labelX,
            y: item.labelY + 3,
            "text-anchor": "middle",
            fill: ink,
            "font-size": 10,
            "font-weight": 700,
            "pointer-events": "none",
          },
          `${abbrMap[item.code] || item.code} ${shortVal}`
        )
      );
    }

    if (!forExport) {
      const setHover = () => {
        state.hoverRegion = item.code;
        renderReadout(series);
      };
      g.addEventListener("mouseenter", setHover);
      g.addEventListener("focus", setHover);
      g.addEventListener("click", () => toggleRegion(item.code));
      g.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggleRegion(item.code);
        }
      });
    }
    svg.appendChild(g);
  }

  // Interactive Prague callout leader line outside NW border (mirrors Chart 14) so Prague is
  // easy to select even though its map polygon is small.
  if (pragueInfo) {
    const pt = series.byRegion.get("CZ010")?.points.get(yr);
    const val = pt ? pt.value : null;
    const isSelected = !forExport && state.selected.includes("CZ010");
    const prgVal =
      val === null
        ? "< 5"
        : series.metric.unit === "pct"
          ? isEn
            ? `${Math.round(val)}%`
            : `${Math.round(val)} %`
          : String(Math.round(val));
    svg.appendChild(
      svgEl("line", {
        x1: pragueInfo.labelX,
        y1: pragueInfo.labelY,
        x2: pragueInfo.calloutX,
        y2: pragueInfo.calloutY,
        stroke: dark ? "#98acb6" : "#475569",
        "stroke-width": 1,
        "pointer-events": "none",
      })
    );
    const calloutG = forExport
      ? svgEl("g")
      : svgEl("g", {
          class: "rex-map-region rex-map-callout",
          tabindex: "0",
          role: "button",
          "aria-pressed": isSelected ? "true" : "false",
          "aria-label": `${isEn ? pragueInfo.nameEn : pragueInfo.nameCs}: ${formatMetricValue(val, series.metric.unit, locale)}`,
          style: "cursor:pointer",
        });
    calloutG.appendChild(
      svgEl("rect", {
        x: pragueInfo.calloutX - 42,
        y: pragueInfo.calloutY - 19,
        width: 84,
        height: 18,
        rx: 4,
        fill: isSelected ? (dark ? "#1e3240" : "#f1f5f9") : "transparent",
        stroke: isSelected ? (dark ? "#e9f0f2" : "#111827") : "none",
        "stroke-width": isSelected ? 1.2 : 0,
      })
    );
    calloutG.appendChild(
      svgEl(
        "text",
        {
          x: pragueInfo.calloutX,
          y: pragueInfo.calloutY - 6,
          "text-anchor": "middle",
          fill: dark ? "#e9f0f2" : "#0f172a",
          "font-size": 10.5,
          "font-weight": 700,
        },
        `${isEn ? "Prague" : "Praha"} ${prgVal}`
      )
    );
    if (!forExport) {
      const setPragueHover = () => {
        state.hoverRegion = "CZ010";
        renderReadout(series);
      };
      calloutG.addEventListener("mouseenter", setPragueHover);
      calloutG.addEventListener("focus", setPragueHover);
      calloutG.addEventListener("click", () => toggleRegion("CZ010"));
      calloutG.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggleRegion("CZ010");
        }
      });
    }
    svg.appendChild(calloutG);
  }

  // Minimal bottom legend bar cleanly below the southern map border.
  const legendY = H - 10;
  const legendLabel =
    series.metric.scaleMode === "diverging"
      ? isEn
        ? "Blue = below CZ avg · Orange = above CZ avg · Gray = suppressed (< 5 SDC)"
        : "Modrá = pod průměrem ČR · Oranžová = nad průměrem ČR · Šedá = skryto (< 5 SDC)"
      : dark
        ? isEn
          ? "Darker = lower share · Lighter = higher share · Gray = suppressed (< 5 SDC)"
          : "Tmavší = nižší podíl · Světlejší = vyšší podíl · Šedá = skryto (< 5 SDC)"
        : isEn
          ? "Lighter = lower share · Darker = higher share · Gray = suppressed (< 5 SDC)"
          : "Světlejší = nižší podíl · Tmavší = vyšší podíl · Šedá = skryto (< 5 SDC)";
  svg.appendChild(
    svgEl(
      "text",
      {
        x: 16,
        y: legendY,
        fill: dark ? "#98acb6" : "#5d6470",
        "font-size": 10.5,
      },
      legendLabel
    )
  );

  if (forExport) return { svg, width: W, height: H };
  stageEl.replaceChildren(svg);
  return null;
}
