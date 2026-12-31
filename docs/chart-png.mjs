// 2x PNG download of a chart with its title, subtitle, source and licence kept in the picture.
import { wrapLabelLines } from "./chart-label-wrap.mjs";
import { PUBLICATION_FONT } from "./chart-palette.mjs";
import { announceStatus, IS_EN } from "./page-env.mjs";

export function initChartPngButtons({ chartViews, chartFullSpecs, embedOpts }) {
  for (const btn of document.querySelectorAll(".png-btn")) {
    btn.addEventListener("click", () => {
      const targetId = btn.getAttribute("data-png-target") || "";
      const filename = btn.getAttribute("data-png-name") || (IS_EN ? "chart.png" : "graf.png");
      const fullSpec = chartFullSpecs.get(targetId);
      const liveView = chartViews.get(targetId);
      if (!fullSpec && (!liveView || typeof liveView.toImageURL !== "function")) {
        announceStatus(
          IS_EN
            ? "PNG export requires an active rendered chart; please use the direct SVG link."
            : "Export PNG vyžaduje aktivní vykreslení grafu; použijte prosím přímý odkaz SVG vedle tlačítka."
        );
        return;
      }

      const origLabel = btn.textContent;
      btn.textContent = IS_EN ? "Saving…" : "Ukládám…";
      btn.disabled = true;
      const restoreBtn = (labelOverride) => {
        btn.disabled = false;
        if (labelOverride) {
          btn.textContent = labelOverride;
          setTimeout(() => {
            btn.textContent = origLabel;
          }, 1600);
        } else {
          btn.textContent = origLabel;
        }
      };
      const triggerDownload = (url) => {
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        restoreBtn(IS_EN ? "Saved" : "Staženo");
        announceStatus(
          IS_EN ? `Chart ${filename} downloaded as PNG.` : `Graf ${filename} byl stažen jako PNG.`
        );
      };

      if (fullSpec && typeof window.vegaEmbed === "function") {
        const rawSubs = Array.isArray(fullSpec.title?.subtitle)
          ? fullSpec.title.subtitle
          : fullSpec.title?.subtitle
            ? [fullSpec.title.subtitle]
            : [];
        const srcParts = [];
        const topSubs = [];
        for (const raw of rawSubs) {
          const parts = String(raw)
            .split(" · ")
            .map((p) => p.trim())
            .filter((p) => p && !/^CC BY 4\.0$/i.test(p));
          const kept = [];
          for (const p of parts) {
            if (/^(ÚZIS|VZP|SÚKL|ČDS|Czech Diabetes Society)/i.test(p)) srcParts.push(p);
            else kept.push(p);
          }
          if (kept.length > 0) topSubs.push(...[wrapLabelLines(kept.join(" · "), 100)].flat());
        }
        const footerText = `${IS_EN ? "Source: " : "Zdroj: "}${srcParts.join(" · ")} · CC BY 4.0 · data.sjednickou.cz`;
        const exportSpec = {
          ...fullSpec,
          ...(fullSpec.title
            ? {
                title: {
                  ...fullSpec.title,
                  text: wrapLabelLines(fullSpec.title.text, 72),
                  subtitle: topSubs.length > 0 ? topSubs : undefined,
                },
              }
            : {}),
          background: "#faf9f6",
          padding: { left: 20, top: 24, right: 24, bottom: 16 },
        };
        if (exportSpec.width === "container") exportSpec.width = 680;
        if (Array.isArray(exportSpec.vconcat)) {
          exportSpec.vconcat = exportSpec.vconcat.map((panel) => ({ ...panel, width: 640 }));
        }
        const scratch = document.createElement("div");
        scratch.style.cssText =
          "position:fixed;left:-99999px;top:0;width:760px;visibility:hidden;pointer-events:none;";
        document.body.appendChild(scratch);
        let scratchView = null;
        const failExport = () => {
          announceStatus(
            IS_EN
              ? "PNG export could not complete; please use the direct SVG link."
              : "Export PNG se nepodařilo dokončit; použijte prosím přímý odkaz SVG vedle tlačítka."
          );
          restoreBtn();
        };
        window
          .vegaEmbed(scratch, exportSpec, { ...embedOpts, renderer: "canvas" })
          .then((res) => {
            scratchView = res?.view ?? null;
            return res.view.toCanvas(2);
          })
          .then((chartCanvas) => {
            const footerPx = 64;
            const out = document.createElement("canvas");
            out.width = chartCanvas.width;
            out.height = chartCanvas.height + footerPx;
            const ctx = out.getContext("2d");
            if (!ctx) return chartCanvas.toDataURL("image/png");
            ctx.fillStyle = "#faf9f6";
            ctx.fillRect(0, 0, out.width, out.height);
            ctx.drawImage(chartCanvas, 0, 0);
            ctx.fillStyle = "#0f766e";
            ctx.fillRect(0, 0, out.width, 6);
            ctx.strokeStyle = "#e4e1d8";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(36, chartCanvas.height + 6);
            ctx.lineTo(out.width - 36, chartCanvas.height + 6);
            ctx.stroke();
            ctx.fillStyle = "#5d6470";
            ctx.font = `20px ${PUBLICATION_FONT}`;
            ctx.fillText(footerText, 36, chartCanvas.height + 40, out.width - 72);
            return out.toDataURL("image/png");
          })
          .then(triggerDownload)
          .catch(() => {
            if (liveView && typeof liveView.toImageURL === "function") {
              return liveView.toImageURL("png", 2).then(triggerDownload).catch(failExport);
            }
            failExport();
          })
          .finally(() => {
            if (scratchView && typeof scratchView.finalize === "function") scratchView.finalize();
            scratch.remove();
          });
        return;
      }

      liveView
        .toImageURL("png", 2)
        .then(triggerDownload)
        .catch((err) => {
          console.error(err);
          restoreBtn();
        });
    });
  }
}
