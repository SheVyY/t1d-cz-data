// Mobile-UX, desktop tab-strip, dark-mode luminance, and route invariants for scripts/audit-web.ts (#33).
import assert from "node:assert/strict";
import { relativeLuminanceFromRgb } from "./audit-web-a11y.ts";
import type { AuditCounts, AuditSnap, PageTarget, ViewportCase } from "./audit-web-snap.ts";

/** Enforces baseline a11y, mobile-UX chrome/touch budgets, dark-mode luminance, and route invariants. */
export function assertSnapContract(
  snap: AuditSnap,
  target: PageTarget,
  vp: ViewportCase,
  counts: AuditCounts,
  name: string
): void {
  assert.equal(snap.overflow, 0, `${name}: horizontal overflow ${snap.overflow}px`);
  assert.equal(snap.lang, target.lang, `${name}: expected lang="${target.lang}"`);
  assert.equal(snap.h1Count, 1, `${name}: expected 1 <h1>`);
  assert.equal(snap.hasSkipLink, true, `${name}: missing skip-link`);
  assert.deepEqual(snap.dupIds, [], `${name}: duplicate DOM IDs`);
  assert.equal(snap.unlabeledInputs, 0, `${name}: unlabeled inputs`);
  assert.equal(snap.missingAlt, 0, `${name}: images missing alt`);
  assert.ok(
    snap.topBarH > 0 && snap.topBarH <= 64,
    `${name}: .top-bar height ${snap.topBarH}px > 64px`
  );
  assert.equal(
    snap.bottomNavVisible,
    vp.width < 768,
    `${name}: .bottom-nav visibility mismatch at ${vp.width}px`
  );
  assert.deepEqual(snap.smallInputs, [], `${name}: inputs with font-size < 16px`);
  assert.equal(snap.storageLen, 0, `${name}: passive localStorage write detected`);

  const bgLum = relativeLuminanceFromRgb(snap.bodyBg);
  const inkLum = relativeLuminanceFromRgb(snap.bodyColor);
  if (vp.colorScheme === "dark") {
    assert.ok(
      bgLum < 0.08 && inkLum > 0.55,
      `${name}: dark theme tokens inactive (bg=${snap.bodyBg} L=${bgLum.toFixed(3)}, ink=${snap.bodyColor} L=${inkLum.toFixed(3)})`
    );
  } else {
    assert.ok(
      bgLum > 0.85 && inkLum < 0.1,
      `${name}: light theme tokens unexpected (bg=${snap.bodyBg} L=${bgLum.toFixed(3)}, ink=${snap.bodyColor} L=${inkLum.toFixed(3)})`
    );
  }

  // Phones and touch tablets (iPad) are tapped with a finger, so every primary control needs 44 x 44 px.
  // Landscape phones (height <= 440) keep a slimmer bottom bar to leave room for content.
  if (vp.height > 440 && (vp.width < 768 || (vp.hasTouch && vp.width < 1200))) {
    assert.deepEqual(
      snap.smallTouchTargets,
      [],
      `${name}: touch targets < 44x44px: ${JSON.stringify(snap.smallTouchTargets)}`
    );
  }

  if (vp.width < 768) {
    if (vp.height <= 440) {
      assert.equal(
        snap.topBarPosition,
        "static",
        `${name}: .top-bar must unpin to static in ${vp.width}x${vp.height} landscape (got ${snap.topBarPosition})`
      );
      assert.equal(
        snap.topStickyChromeH,
        0,
        `${name}: landscape top sticky chrome must be 0px (got ${snap.topStickyChromeH}px: ${snap.topStickyEls.join(", ")})`
      );
    } else {
      assert.ok(
        snap.topStickyChromeH <= 64,
        `${name}: mobile top sticky chrome ${snap.topStickyChromeH}px > 64px (${snap.topStickyEls.join(", ")})`
      );
    }
    if (snap.chartTabsPosition !== null) {
      assert.notEqual(
        snap.chartTabsPosition,
        "sticky",
        `${name}: .chart-tabs must not be sticky on phones`
      );
      assert.notEqual(
        snap.chartTabsPosition,
        "fixed",
        `${name}: .chart-tabs must not be fixed on phones`
      );
    }
  }

  if (vp.width >= 1440) {
    for (const strip of snap.tabStripClips) {
      assert.ok(
        strip.clip <= 2,
        `${name}: desktop tab strip ${strip.sel} clipped by ${strip.clip}px at ${vp.width}px`
      );
    }
  }

  if (target.kind === "charts") {
    const checkedMounts = vp.verifyAllCharts
      ? snap.mounts
      : snap.mounts.filter((m) => m.hasSvg && m.svgW > 0);
    const minExpected = vp.verifyAllCharts ? counts.charts : counts.featuredCharts;
    assert.ok(
      checkedMounts.length >= minExpected,
      `${name}: insufficient rendered charts (${checkedMounts.length} < ${minExpected})`
    );
    const minSvgW = vp.width < 360 ? 220 : 240;
    // Chart text stays at 11 px at every width; the specs carry the same floor (static test).
    const minFont = 11;
    for (const m of checkedMounts) {
      assert.ok(
        m.hasSvg && m.svgW >= minSvgW && m.dataMarks >= 1,
        `${name}: chart #${m.id} invalid (svgW=${m.svgW}, marks=${m.dataMarks})`
      );
      assert.ok(
        m.minEffFont >= minFont,
        `${name}: chart #${m.id} effective font ${m.minEffFont}px < ${minFont}px`
      );
      assert.deepEqual(
        m.clippedTexts,
        [],
        `${name}: chart #${m.id} clipped SVG text: ${m.clippedTexts.join(", ")}`
      );
      assert.deepEqual(
        m.truncatedTexts,
        [],
        `${name}: chart #${m.id} cut-off labels: ${m.truncatedTexts.join(", ")}`
      );
      assert.deepEqual(
        m.overlappingTexts,
        [],
        `${name}: chart #${m.id} labels drawn over each other: ${m.overlappingTexts.join("; ")}`
      );
      assert.ok(
        m.svgRole && m.svgLabel,
        `${name}: chart #${m.id} needs role and aria-label for screen readers`
      );
    }
    assert.ok(
      snap.rexLineMinFont >= minFont,
      `${name}: region explorer effective font ${snap.rexLineMinFont}px < ${minFont}px`
    );
    assert.deepEqual(snap.rexLineClipped, [], `${name}: region explorer clipped SVG text`);
    assert.deepEqual(
      snap.rexLineTextIssues,
      [],
      `${name}: region explorer labels cut off or overlapping: ${snap.rexLineTextIssues.join("; ")}`
    );
    if (vp.width >= 768) {
      assert.equal(snap.rexCols, 2, `${name}: .rex-grid should be 2 columns from 768px`);
    }
  } else if (target.kind === "devices") {
    assert.equal(snap.vzpRows, counts.activeCgmCount, `${name}: VZP active CGM row count mismatch`);
    assert.ok(snap.changelogRows >= 1, `${name}: expected VZP changelog rows`);
    // No sensor is preselected: an untouched calculator shows the prompt, a chosen one shows money.
    if (snap.calcSensor === "") {
      assert.match(
        snap.calcVerdict,
        /^(Vyberte senzor|Choose a sensor)/,
        `${name}: calc prompt missing`
      );
    } else {
      const expectedCur = target.lang === "en" ? "CZK" : "Kč";
      assert.ok(snap.calcText.includes(expectedCur), `${name}: calc missing ${expectedCur}`);
    }
    if (vp.width < 768) {
      assert.equal(snap.vzpCards, counts.activeCgmCount, `${name}: mobile VZP card count mismatch`);
      assert.equal(
        snap.devicesPaneSwitchVisible,
        true,
        `${name}: mobile .devices-pane-switch must be visible`
      );
    } else if (vp.width < 960) {
      assert.equal(
        snap.devicesPaneSwitchVisible,
        true,
        `${name}: tablet portrait (768-959px) .devices-pane-switch must stay visible`
      );
    } else {
      assert.equal(
        snap.devicesWorkspaceCols,
        2,
        `${name}: >= 960px devices workspace should be 2 columns`
      );
      assert.equal(
        snap.devicesPaneSwitchVisible,
        false,
        `${name}: >= 960px .devices-pane-switch must hide`
      );
      assert.equal(snap.calcCols, 2, `${name}: >= 960px .calc-controls should be 2 columns`);
    }
  } else if (target.kind === "districts") {
    assert.equal(
      snap.districtRows,
      counts.districts,
      `${name}: expected ${counts.districts} district rows`
    );
    if (vp.width < 768) {
      assert.equal(
        snap.districtCards,
        counts.districts,
        `${name}: expected ${counts.districts} mobile district cards`
      );
      if (vp.width >= 375 && vp.height >= 600) {
        assert.ok(
          snap.firstDistrictCardTop < vp.height,
          `${name}: first district card top=${snap.firstDistrictCardTop}px not visible on first screen (${vp.height}px)`
        );
      }
    }
  } else if (target.kind === "methodology") {
    assert.ok(snap.provenanceRows >= 8, `${name}: expected >= 8 provenance rows`);
    if (vp.width >= 768) {
      assert.equal(
        snap.editorialCols,
        2,
        `${name}: .editorial-pair should be 2 columns from 768px`
      );
    }
  }
}
