// Line view of the region explorer: year series, direct end labels and touch scrubbing.
import { DOMAIN, GRID, SURFACE } from "./chart-palette.mjs";
import { isDarkTheme } from "./mobile-shell.mjs";
import {
  formatMetricValue,
  resolveDirectLabelY,
  shortRegionName,
} from "./region-explorer-logic.mjs";
import { svgEl } from "./region-explorer-svg.mjs";

// forExport draws a light, static copy at a fixed width with full names, for PNG/SVG files.
export function renderLineView(ctx, series, { forExport = false } = {}) {
  const { state, locale, isEn, abbrMap, stageEl, colorForRegion, benchmarkLabel, renderReadout } =
    ctx;
  const dark = forExport ? false : isDarkTheme();
  const measuredW = forExport ? 760 : Math.round(stageEl.clientWidth || 0);
  const isCompact = measuredW > 0 && measuredW < 600;
  // Drawn at the stage width so an 11 px label stays 11 px; a wider viewBox would be scaled down.
  const W = forExport ? 760 : measuredW > 0 ? Math.max(240, Math.min(720, measuredW)) : 680;
  const H = isCompact ? Math.max(236, Math.min(280, Math.round(W * 0.72))) : 340;
  const padL = isCompact ? 42 : 52;
  const padR = forExport ? 210 : isCompact ? 14 : 148;
  const padT = 18;
  const padB = 32;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const years = series.years;
  const [yMin, yMax] = series.metric.domain;

  const mode = dark ? "dark" : "light";
  const palette = {
    axisLine: DOMAIN[mode],
    gridLine: GRID[mode],
    axisText: dark ? "#a4b5be" : "#4b5563",
    crosshair: dark ? "#537388" : "#cbd5e1",
    bench: dark ? "#c0ced5" : "#334155",
    label: dark ? "#dce6eb" : "#1f2937",
    dotStroke: SURFACE[mode],
  };

  const xForYear = (yr) => {
    const i = years.indexOf(yr);
    if (years.length <= 1) return padL + plotW / 2;
    return padL + (i / (years.length - 1)) * plotW;
  };
  const yForVal = (val) => padT + plotH - ((val - yMin) / Math.max(1e-9, yMax - yMin)) * plotH;

  const svg = svgEl("svg", {
    class: forExport ? null : "explorer-svg explorer-line-svg",
    viewBox: `0 0 ${W} ${H}`,
    role: "img",
    "aria-label": isEn ? series.metric.labelEn : series.metric.labelCs,
  });

  // Subtle dotted horizontal gridlines (OWID / Economist style, zero vertical Y-axis line).
  const tickCount = 4;
  for (let i = 0; i <= tickCount; i++) {
    const v = yMin + ((yMax - yMin) * i) / tickCount;
    const y = Math.round(yForVal(v) * 10) / 10;
    svg.appendChild(
      svgEl("line", {
        x1: padL,
        x2: W - padR,
        y1: y,
        y2: y,
        stroke: i === 0 ? palette.axisLine : palette.gridLine,
        "stroke-width": 1,
        "stroke-dasharray": i === 0 ? null : "2 3",
      })
    );
    const tickLabel =
      series.metric.unit === "pct"
        ? isEn
          ? `${Math.round(v)}%`
          : `${Math.round(v)} %`
        : String(Math.round(v));
    svg.appendChild(
      svgEl(
        "text",
        {
          x: padL - 7,
          y: y + 4,
          "text-anchor": "end",
          fill: palette.axisText,
          "font-size": 11,
        },
        tickLabel
      )
    );
  }

  // X-axis year labels (adapt density cleanly on narrow phone viewports).
  const xStep = isCompact ? (W < 360 ? 4 : 3) : years.length > 10 ? 2 : 1;
  years.forEach((yr, idx) => {
    const isLast = idx === years.length - 1;
    if (!isLast && (idx % xStep !== 0 || years.length - 1 - idx < xStep * 0.6)) {
      return;
    }
    const x = Math.round(xForYear(yr) * 10) / 10;
    const anchor = idx === 0 && isCompact ? "start" : isLast && isCompact ? "end" : "middle";
    svg.appendChild(
      svgEl(
        "text",
        {
          x,
          y: H - 10,
          "text-anchor": anchor,
          fill: palette.axisText,
          "font-size": 11,
        },
        String(yr)
      )
    );
  });

  // Focus-year subtle vertical hairline (updated in-place during scrubbing/hover).
  const focusX = Math.round(xForYear(state.focusYear) * 10) / 10;
  const focusLine = svgEl("line", {
    x1: focusX,
    x2: focusX,
    y1: padT,
    y2: padT + plotH,
    stroke: palette.crosshair,
    "stroke-width": 1.2,
    "stroke-dasharray": "3 3",
  });
  if (!forExport) svg.appendChild(focusLine);

  // Helper to split polyline into clean contiguous segments (never bridges null < 5 SDC gaps).
  function drawSeriesPath(getVal, stroke, dash, widthPx) {
    const segs = [];
    let cur = [];
    for (const yr of years) {
      const val = getVal(yr);
      if (val === null || val === undefined) {
        if (cur.length > 0) {
          segs.push(cur);
          cur = [];
        }
      } else {
        cur.push([Math.round(xForYear(yr) * 10) / 10, Math.round(yForVal(val) * 10) / 10]);
      }
    }
    if (cur.length > 0) segs.push(cur);
    for (const seg of segs) {
      if (seg.length === 1) {
        svg.appendChild(svgEl("circle", { cx: seg[0][0], cy: seg[0][1], r: 3, fill: stroke }));
        continue;
      }
      const d = seg.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x},${y}`).join(" ");
      svg.appendChild(
        svgEl("path", {
          d,
          fill: "none",
          stroke,
          "stroke-width": widthPx,
          "stroke-dasharray": dash || null,
          "stroke-linejoin": "round",
          "stroke-linecap": "round",
        })
      );
    }
  }

  // Official CZ national average benchmark (dashed line).
  drawSeriesPath((yr) => series.czByYear.get(yr) ?? null, palette.bench, "5 4", 1.8);

  // Selected regions + track focus-year dots for zero-DOM-rebuild in-place scrubbing.
  const focusDots = [];
  const endLabelInputs = [];
  const czLast = series.czByYear.get(series.latestYear);
  if (!isCompact && czLast !== null && czLast !== undefined) {
    endLabelInputs.push({
      id: "CZ",
      targetY: yForVal(czLast),
      color: palette.bench,
      text: `${benchmarkLabel(series, !forExport)}: ${formatMetricValue(czLast, series.metric.unit, locale)}`,
      isBenchmark: true,
    });
  }

  for (const code of state.selected) {
    const reg = series.byRegion.get(code);
    if (!reg) continue;
    const color = colorForRegion(code, dark);
    drawSeriesPath((yr) => reg.points.get(yr)?.value ?? null, color, null, 2.5);
    if (!forExport) {
      const fPt = reg.points.get(state.focusYear);
      const hasVal = Boolean(fPt && fPt.value !== null);
      const dot = svgEl("circle", {
        cx: focusX,
        cy: hasVal ? Math.round(yForVal(fPt.value) * 10) / 10 : padT,
        r: 4.5,
        fill: color,
        stroke: palette.dotStroke,
        "stroke-width": 1.6,
        visibility: hasVal ? "visible" : "hidden",
      });
      svg.appendChild(dot);
      focusDots.push({ reg, dot });
    }

    if (!isCompact) {
      let lastPt = null;
      for (let i = years.length - 1; i >= 0; i--) {
        const pt = reg.points.get(years[i]);
        if (pt && pt.value !== null) {
          lastPt = pt;
          break;
        }
      }
      if (lastPt) {
        const latestIsHidden = reg.points.get(series.latestYear)?.value === null;
        const shortName = forExport ? shortRegionName(reg.name) : abbrMap[code] || reg.name;
        const valText = latestIsHidden
          ? `${shortName} (${lastPt.year}: ${formatMetricValue(lastPt.value, series.metric.unit, locale)})`
          : `${shortName}: ${formatMetricValue(lastPt.value, series.metric.unit, locale)}`;
        endLabelInputs.push({
          id: code,
          targetY: yForVal(lastPt.value),
          anchorX: xForYear(lastPt.year),
          color,
          text: valText,
          isBenchmark: false,
        });
      }
    }
  }

  // Non-overlapping right-end direct labels on tablet/desktop (>= 600px).
  // On phones (< 600px) values live in .rex-readout above so plot text stays true 11px.
  if (!isCompact && endLabelInputs.length > 0) {
    const resolvedLabels = resolveDirectLabelY(endLabelInputs, {
      minY: padT + 4,
      maxY: padT + plotH - 4,
      minGap: 16,
    });
    const labelStartX = W - padR + 10;
    for (const lbl of resolvedLabels) {
      const startX = lbl.anchorX ?? W - padR;
      if (lbl.shifted || startX < W - padR - 2) {
        svg.appendChild(
          svgEl("path", {
            d: `M${Math.round(startX) + 3},${Math.round(lbl.targetY * 10) / 10} L${labelStartX - 3},${lbl.labelY}`,
            fill: "none",
            stroke: lbl.color,
            "stroke-opacity": 0.45,
            "stroke-width": 1,
          })
        );
      }
      // The dot carries the series colour; the words stay in ink so they read on any surface.
      if (!lbl.isBenchmark) {
        svg.appendChild(
          svgEl("circle", { cx: labelStartX + 2.5, cy: lbl.labelY, r: 3, fill: lbl.color })
        );
      }
      svg.appendChild(
        svgEl(
          "text",
          {
            x: labelStartX + 9,
            y: lbl.labelY + 4,
            fill: lbl.isBenchmark ? palette.bench : palette.label,
            "font-size": lbl.isBenchmark ? 11 : 11.5,
            "font-weight": lbl.isBenchmark ? 600 : 700,
          },
          lbl.text
        )
      );
    }
  }

  if (forExport) return { svg, width: W, height: H };

  const updateFocusInPlace = (nextYr) => {
    if (state.focusYear === nextYr) return;
    state.focusYear = nextYr;
    const nx = Math.round(xForYear(nextYr) * 10) / 10;
    focusLine.setAttribute("x1", String(nx));
    focusLine.setAttribute("x2", String(nx));
    for (const { reg, dot } of focusDots) {
      const pt = reg.points.get(nextYr);
      if (pt && pt.value !== null) {
        dot.setAttribute("cx", String(nx));
        dot.setAttribute("cy", String(Math.round(yForVal(pt.value) * 10) / 10));
        dot.setAttribute("visibility", "visible");
      } else {
        dot.setAttribute("visibility", "hidden");
      }
    }
    renderReadout(series);
  };

  const yearFromClientX = (clientX) => {
    const rect = svg.getBoundingClientRect();
    if (!rect.width || years.length === 0) return state.focusYear;
    const svgX = ((clientX - rect.left) / rect.width) * W;
    const ratio = Math.max(0, Math.min(1, (svgX - padL) / Math.max(1, plotW)));
    const idx = Math.round(ratio * (years.length - 1));
    return years[Math.max(0, Math.min(years.length - 1, idx))];
  };

  // Single transparent interaction overlay: in-place hover on fine pointers + gesture-locked
  // horizontal touch scrubbing (leaves vertical scroll and 20px Safari edge-swipe intact).
  const hitLayer = svgEl("rect", {
    x: padL,
    y: padT,
    width: plotW,
    height: plotH,
    fill: "transparent",
    class: "rex-scrub-hit",
  });

  let dragState = null;
  hitLayer.addEventListener("pointerdown", (e) => {
    // Preserve iOS Safari edge back-swipe within 20px of screen borders.
    if (e.pointerType === "touch" && (e.clientX < 20 || e.clientX > window.innerWidth - 20)) {
      return;
    }
    dragState = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      locked: e.pointerType !== "touch",
    };
    updateFocusInPlace(yearFromClientX(e.clientX));
  });
  hitLayer.addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse" && !dragState) {
      updateFocusInPlace(yearFromClientX(e.clientX));
      return;
    }
    if (!dragState || e.pointerId !== dragState.id) return;
    const dx = Math.abs(e.clientX - dragState.startX);
    const dy = Math.abs(e.clientY - dragState.startY);
    if (!dragState.locked) {
      if (dy > dx + 8) {
        dragState = null;
        return;
      }
      if (dx > dy + 8) {
        dragState.locked = true;
        try {
          hitLayer.setPointerCapture(e.pointerId);
        } catch {
          // Ignore capture errors on synthetic pointers.
        }
      } else {
        return;
      }
    }
    updateFocusInPlace(yearFromClientX(e.clientX));
  });
  const endDrag = (e) => {
    if (dragState && e.pointerId === dragState.id) {
      dragState = null;
    }
  };
  hitLayer.addEventListener("pointerup", endDrag);
  hitLayer.addEventListener("pointercancel", endDrag);
  svg.appendChild(hitLayer);

  stageEl.replaceChildren(svg);
  return null;
}
