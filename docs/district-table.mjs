// Rows of the 77-district desktop table.
import { clinicsPaediatricNode } from "./clinics-paediatric-link.mjs";
import {
  districtHiddenLabel,
  formatExactDistrictPct,
  translateRegionName,
} from "./explorer-logic.mjs";
import { IS_EN, LOCALE } from "./page-env.mjs";

export function renderDistrictTableRows(tbody, filtered, { onOpenDistrict }) {
  tbody.replaceChildren();
  const sdcHiddenLabel = districtHiddenLabel(LOCALE);
  for (const r of filtered) {
    const tr = document.createElement("tr");
    const fmtCi = (lo, hi) =>
      lo !== null && lo !== undefined && hi !== null && hi !== undefined
        ? IS_EN
          ? `95% CI: ${Number(lo).toLocaleString("en-US", { maximumFractionDigits: 1 })}–${Number(hi).toLocaleString("en-US", { maximumFractionDigits: 1 })}%`
          : `95% CI: ${Number(lo).toLocaleString("cs-CZ", { maximumFractionDigits: 1 })}–${Number(hi).toLocaleString("cs-CZ", { maximumFractionDigits: 1 })} %`
        : "";
    const hasClinics = r.clinics_total !== null && r.clinics_total !== undefined;
    const clinicsSub =
      hasClinics && Number(r.clinics_total) > 0
        ? clinicsPaediatricNode(r.clinics_paediatric, LOCALE)
        : "";
    const cells = [
      { text: r.district_name || r.district_code, districtCode: r.district_code },
      { text: translateRegionName(r.region_name || r.region_code, LOCALE) },
      {
        text:
          r.patients !== null && r.patients !== undefined
            ? Number(r.patients).toLocaleString(IS_EN ? "en-US" : "cs-CZ")
            : sdcHiddenLabel,
        num: true,
      },
      {
        text: formatExactDistrictPct(r.with_any_sensor, r.patients, r.pct_any_sensor, LOCALE),
        sub: fmtCi(r.cgm_share_ci_low, r.cgm_share_ci_high),
        num: true,
      },
      {
        text: formatExactDistrictPct(r.with_pump, r.patients, r.pct_pump, LOCALE),
        sub: fmtCi(r.pct_pump_ci_low, r.pct_pump_ci_high),
        num: true,
      },
      {
        text: hasClinics ? String(r.clinics_total) : "-",
        sub: clinicsSub,
        num: true,
      },
    ];
    for (const c of cells) {
      const td = document.createElement("td");
      if (c.num) td.className = "num";
      if (c.districtCode) {
        const nameBtn = document.createElement("button");
        nameBtn.type = "button";
        nameBtn.className = "table-district-btn";
        nameBtn.textContent = c.text;
        nameBtn.addEventListener("click", () => {
          onOpenDistrict(c.districtCode);
        });
        td.appendChild(nameBtn);
      } else if (c.sub) {
        const primary = document.createElement("span");
        primary.className = "cell-primary";
        primary.textContent = c.text;
        const sub = document.createElement("span");
        sub.className = "cell-sub";
        // A sub is text or, for the clinics column, a node that links a 0 to the note.
        sub.append(c.sub);
        td.append(primary, sub);
      } else {
        td.textContent = c.text;
      }
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
}
