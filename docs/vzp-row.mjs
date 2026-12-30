// One row of the VZP device table.
import { deviceNoticeNode } from "./device-notices.mjs";
import { isValidVzpCode, MAX_COMPARE_DEVICES } from "./devices-compare.mjs";
import { fmtCzk, formatVzpLimitOrTerm, formatVzpTableDisplay } from "./explorer-logic.mjs";
import { IS_EN, LOCALE } from "./page-env.mjs";

export function buildVzpRow(
  s,
  { focusedCode, compareCodes, onSelectForCalc, onToggleCompare, onCopyDeviceLink }
) {
  const tr = document.createElement("tr");
  if (s.vzp_code) tr.setAttribute("data-vzp-code", s.vzp_code);
  if (focusedCode && s.vzp_code === focusedCode) tr.className = "is-focused-device";

  // 1. Name + supplement first so readers scan product names immediately (especially on mobile)
  const tdName = document.createElement("td");
  const displayItem = formatVzpTableDisplay(s, LOCALE);
  const titleSpan = document.createElement("span");
  titleSpan.className = "cell-primary";
  titleSpan.textContent = displayItem.name;
  tdName.appendChild(titleSpan);
  if (displayItem.supplement) {
    const subSpan = document.createElement("span");
    subSpan.className = "cell-sub";
    subSpan.textContent = displayItem.supplement;
    tdName.appendChild(subSpan);
  }
  const notice = deviceNoticeNode(s.vzp_code, LOCALE);
  if (notice) tdName.appendChild(notice);
  const rowActions = document.createElement("div");
  rowActions.className = "vzp-row-actions";
  if (s.category === "cgm_sensor") {
    const calcBtn = document.createElement("button");
    calcBtn.type = "button";
    calcBtn.className = "row-calc-btn";
    calcBtn.textContent = IS_EN ? "Calculate annual cap →" : "Spočítat roční limit →";
    calcBtn.addEventListener("click", () => onSelectForCalc(s.vzp_code));
    rowActions.appendChild(calcBtn);
  }
  if (isValidVzpCode(s.vzp_code)) {
    const isCompared = compareCodes.includes(s.vzp_code);
    const atLimit = !isCompared && compareCodes.length >= MAX_COMPARE_DEVICES;
    const cmpBtn = document.createElement("button");
    cmpBtn.type = "button";
    cmpBtn.className = isCompared ? "row-action-btn is-active" : "row-action-btn";
    cmpBtn.setAttribute("data-compare-code", s.vzp_code);
    cmpBtn.setAttribute("aria-pressed", isCompared ? "true" : "false");
    cmpBtn.disabled = atLimit;
    if (atLimit) {
      cmpBtn.title = IS_EN
        ? "Up to 3 devices can be compared at once"
        : "Lze porovnat nejvýše 3 pomůcky najednou";
    }
    cmpBtn.textContent = isCompared
      ? IS_EN
        ? "Comparing"
        : "Ve srovnání"
      : IS_EN
        ? "+ Compare"
        : "+ Porovnat";
    cmpBtn.addEventListener("click", () => onToggleCompare(s.vzp_code));

    const linkBtn = document.createElement("button");
    linkBtn.type = "button";
    linkBtn.className = "row-action-btn";
    linkBtn.setAttribute("data-link-code", s.vzp_code);
    linkBtn.textContent = IS_EN ? "Link" : "Odkaz";
    linkBtn.addEventListener("click", () => onCopyDeviceLink(s.vzp_code, linkBtn));

    rowActions.append(cmpBtn, linkBtn);
  }
  if (rowActions.childNodes.length > 0) tdName.appendChild(rowActions);
  tr.appendChild(tdName);

  // 2. VZP code
  const tdCode = document.createElement("td");
  const codeEl = document.createElement("code");
  codeEl.textContent = s.vzp_code;
  tdCode.appendChild(codeEl);
  tr.appendChild(tdCode);

  // 3. Manufacturer / distributor
  const tdMfr = document.createElement("td");
  const mfrPrimary = document.createElement("span");
  mfrPrimary.className = "cell-primary";
  mfrPrimary.textContent = s.manufacturer_name || s.distributor || s.manufacturer || "-";
  tdMfr.appendChild(mfrPrimary);
  if (s.distributor && s.manufacturer_name && s.distributor !== s.manufacturer_name) {
    const distSub = document.createElement("span");
    distSub.className = "cell-sub";
    distSub.textContent = s.distributor;
    tdMfr.appendChild(distSub);
  }
  tr.appendChild(tdMfr);

  // 4. UHS + pack size
  const tdUhs = document.createElement("td");
  const uhsEl = document.createElement("code");
  uhsEl.textContent = s.reimbursement_group || "-";
  tdUhs.appendChild(uhsEl);
  if (s.pack_size && s.pack_size > 1) {
    const packSub = document.createElement("span");
    packSub.className = "cell-sub";
    const unitLabel = IS_EN ? "pcs" : s.unit || "ks";
    packSub.textContent = IS_EN
      ? `pack of ${s.pack_size} ${unitLabel}`
      : `balení ${s.pack_size} ${unitLabel}`;
    tdUhs.appendChild(packSub);
  }
  tr.appendChild(tdUhs);

  // 5. Reimbursement (pack + per-unit when MJD > 1)
  const tdReimb = document.createElement("td");
  tdReimb.className = "num";
  const reimbMain = document.createElement("span");
  reimbMain.className = "cell-primary";
  reimbMain.textContent = fmtCzk(s.reimbursement_czk, LOCALE);
  tdReimb.appendChild(reimbMain);
  if (s.pack_size && s.pack_size > 1 && s.unit_reimbursement_czk !== null) {
    const reimbUnit = document.createElement("span");
    reimbUnit.className = "cell-sub";
    const unitLabel = IS_EN ? "pc" : s.unit || "ks";
    reimbUnit.textContent = `${fmtCzk(s.unit_reimbursement_czk, LOCALE)} / ${unitLabel}`;
    tdReimb.appendChild(reimbUnit);
  }
  tr.appendChild(tdReimb);

  // 6. Max statutory copay (pack + per-unit when MJD > 1)
  const tdCopay = document.createElement("td");
  tdCopay.className = "num";
  const copayMain = document.createElement("span");
  copayMain.className = "cell-primary";
  copayMain.textContent = fmtCzk(s.max_copay_czk, LOCALE);
  tdCopay.appendChild(copayMain);
  if (s.pack_size && s.pack_size > 1 && s.unit_max_copay_czk !== null && s.max_copay_czk > 0) {
    const copayUnit = document.createElement("span");
    copayUnit.className = "cell-sub";
    const unitLabel = IS_EN ? "pc" : s.unit || "ks";
    copayUnit.textContent = `${fmtCzk(s.unit_max_copay_czk, LOCALE)} / ${unitLabel}`;
    tdCopay.appendChild(copayUnit);
  }
  tr.appendChild(tdCopay);

  // 7. Annual UHS limit or pump warranty / RL note
  const tdLimit = document.createElement("td");
  tdLimit.className = "num";
  tdLimit.textContent = formatVzpLimitOrTerm(s, LOCALE);
  tr.appendChild(tdLimit);
  return tr;
}
