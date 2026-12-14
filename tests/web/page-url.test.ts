// Changing the address must not blank the map legend: Vega's gradient fills point at the page URL.
// Language switcher links (a[hreflang]) also follow active query parameters across CS <-> EN.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, test } from "node:test";
import {
  buildCalculatorShareUrl,
  buildDistrictShareUrl,
  decodeDeviceFilterUrlParams,
  decodeDistrictUrlParams,
  encodeDeviceFilterUrlParams,
  encodeDistrictUrlParams,
  localizeLangSwitchHref,
  relinkSvgPaintRefs,
  replacePageUrl,
  syncLangSwitchLinks,
  translateSearchParamsForLang,
} from "../../docs/page-url.mjs";
import { el, FakeNode, installGlobals } from "./fake-dom.ts";

let restore: () => void = () => {};
afterEach(() => restore());

function mockRoot(nodes: FakeNode[]): { querySelectorAll: (selector: string) => FakeNode[] } {
  return {
    querySelectorAll: (selector: string) => {
      if (selector === "a[hreflang]") {
        return nodes.filter((n) => n.tagName === "a" && n.getAttribute("hreflang") !== null);
      }
      const attr = selector.includes("[fill") ? "fill" : "stroke";
      return nodes.filter((n) => n.getAttribute(attr)?.startsWith("url("));
    },
  };
}

test("absolute gradient references point back at this page", () => {
  const legend = el("rect", {
    fill: "url(https://data.sjednickou.cz/docs/?kraj=CZ010#gradient_3)",
  });
  const line = el("path", { stroke: "url(/docs/#gradient_4)", fill: "none" });
  const local = el("rect", { fill: "url(#gradient_5)" });
  const odd = el("rect", { fill: "url(no-fragment)" });
  relinkSvgPaintRefs(mockRoot([legend, line, local, odd]));
  assert.equal(legend.getAttribute("fill"), "url(#gradient_3)");
  assert.equal(line.getAttribute("stroke"), "url(#gradient_4)");
  assert.equal(local.getAttribute("fill"), "url(#gradient_5)");
  assert.equal(odd.getAttribute("fill"), "url(no-fragment)");
});

test("the query changes in place, fills are relinked, and language switch links update", () => {
  const calls: string[] = [];
  const legend = el("rect", { fill: "url(https://data.sjednickou.cz/docs/#gradient_1)" });
  const langLink = el("a", { href: "./en/methodology.html", hreflang: "en" });
  restore = installGlobals(
    {
      window: {
        location: {
          href: "https://data.sjednickou.cz/docs/metodika.html?tabulka=t1d-ndr-trends#katalog-dat",
          search: "?tabulka=t1d-ndr-trends",
        },
        history: { replaceState: (_s: unknown, _t: string, url: string) => calls.push(url) },
      },
    },
    mockRoot([legend, langLink])
  );
  replacePageUrl((params) => {
    params.set("tabulka", "t1d-ndr-by-district");
    params.set("sekce", "1");
  });
  assert.deepEqual(calls, ["/docs/metodika.html?tabulka=t1d-ndr-by-district&sekce=1#katalog-dat"]);
  assert.equal(legend.getAttribute("fill"), "url(#gradient_1)");
  assert.equal(
    langLink.getAttribute("href"),
    "./en/methodology.html?table=t1d-ndr-by-district&section=1"
  );
});

test("without the History API nothing changes", () => {
  let called = false;
  restore = installGlobals({ window: { location: { href: "https://example.org/" } } });
  replacePageUrl(() => (called = true));
  assert.equal(called, false);
});

test("translateSearchParamsForLang maps CS <-> EN paired parameters and preserves shared keys", () => {
  assert.equal(
    translateSearchParamsForLang("?tabulka=t1d-ndr-trends&sekce=3&unknown=drop", "en"),
    "table=t1d-ndr-trends&section=3"
  );
  assert.equal(
    translateSearchParamsForLang("?table=t1d-ndr-trends&section=3", "cs"),
    "tabulka=t1d-ndr-trends&sekce=3"
  );
  assert.equal(
    translateSearchParamsForLang("?okres=CZ0643&kraj=CZ064&hledat=Brno", "en"),
    "district=CZ0643&region=CZ064&hledat=Brno"
  );
  assert.equal(
    translateSearchParamsForLang("?district=CZ0642&razeni=patients-desc", "cs"),
    "okres=CZ0642&razeni=patients-desc"
  );
  assert.equal(translateSearchParamsForLang("?senzor=5020261", "en"), "sensor=5020261");
  assert.equal(translateSearchParamsForLang("?sensor=5020261", "cs"), "senzor=5020261");
  assert.equal(
    translateSearchParamsForLang("?okres=CZ0643&skupina=vse", "en"),
    "district=CZ0643&cohort=all"
  );
  assert.equal(
    translateSearchParamsForLang("?district=CZ0643&cohort=all&region=CZ064", "cs"),
    "okres=CZ0643&skupina=vse&kraj=CZ064"
  );
  assert.equal(translateSearchParamsForLang("?region=CZ010", "en"), "region=CZ010");
  assert.equal(
    translateSearchParamsForLang(
      "?senzor=5020261&indikace=lower_11_14&kategorie=insulin_pump",
      "en"
    ),
    "sensor=5020261&indication=lower_11_14&category=insulin_pump"
  );
  assert.equal(
    translateSearchParamsForLang(
      "?sensor=5020261&indication=standard&category=cgm_transmitter_receiver",
      "cs"
    ),
    "senzor=5020261&indikace=standard&kategorie=cgm_transmitter_receiver"
  );
  assert.equal(translateSearchParamsForLang("", "en"), "");
});

test("decodeDistrictUrlParams & encodeDistrictUrlParams whitelist LAU-1/NUTS-3/cohorts and reject malicious input (#126)", () => {
  const validDistricts = new Set(["CZ0643", "CZ020A", "CZ0100"]);
  const validRegions = new Set(["CZ064", "CZ020", "CZ010"]);

  // Valid CS params including alphanumeric LAU-1 (CZ020A) and short cohort aliases
  assert.deepEqual(
    decodeDistrictUrlParams("?okres=cz020a&skupina=vse&kraj=cz020", {
      validDistricts,
      validRegions,
    }),
    { district: "CZ020A", cohort: "insulin_only_all", region: "CZ020" }
  );
  assert.deepEqual(
    decodeDistrictUrlParams(new URLSearchParams("district=CZ0643&cohort=0-19&region=CZ064"), {
      validDistricts,
      validRegions,
    }),
    { district: "CZ0643", cohort: "youth_0_19_insulin_only", region: "CZ064" }
  );
  assert.deepEqual(
    decodeDistrictUrlParams("?okres=CZ0643&skupina=youth_0_19_insulin_only", { validDistricts }),
    { district: "CZ0643", cohort: "youth_0_19_insulin_only", region: "" }
  );
  assert.deepEqual(decodeDistrictUrlParams("?cohort=all"), {
    district: "",
    cohort: "insulin_only_all",
    region: "",
  });

  // Malicious, XSS, prototype-pollution, and out-of-whitelist values are safely ignored
  assert.deepEqual(
    decodeDistrictUrlParams("?okres=<script>alert(1)</script>&skupina=__proto__&kraj=constructor", {
      validDistricts,
      validRegions,
    }),
    { district: "", cohort: "youth_0_19_insulin_only", region: "" }
  );
  assert.deepEqual(
    decodeDistrictUrlParams("?okres=CZ0999&skupina=admin&kraj=CZ999", {
      validDistricts,
      validRegions,
    }),
    { district: "", cohort: "youth_0_19_insulin_only", region: "" }
  );
  // Valid regex format but missing from loaded validDistricts whitelist -> rejected
  assert.deepEqual(decodeDistrictUrlParams("?okres=CZ0311&district=CZ0643", { validDistricts }), {
    district: "CZ0643",
    cohort: "youth_0_19_insulin_only",
    region: "",
  });
  assert.deepEqual(decodeDistrictUrlParams("", { validRegions: null }), {
    district: "",
    cohort: "youth_0_19_insulin_only",
    region: "",
  });

  // Round-trip encode -> decode in CS and EN
  const csParams = new URLSearchParams("district=OLD&cohort=all&region=CZ010&hledat=Brno");
  encodeDistrictUrlParams(csParams, {
    district: "CZ0643",
    cohort: "insulin_only_all",
    region: "CZ064",
    locale: "cs",
    validDistricts,
    validRegions,
  });
  assert.equal(csParams.get("okres"), "CZ0643");
  assert.equal(csParams.get("skupina"), "vse");
  assert.equal(csParams.get("kraj"), "CZ064");
  assert.equal(csParams.get("district"), null);
  assert.equal(csParams.get("cohort"), null);
  assert.equal(csParams.get("region"), null);
  assert.equal(csParams.get("hledat"), "Brno");
  assert.deepEqual(decodeDistrictUrlParams(csParams, { validDistricts, validRegions }), {
    district: "CZ0643",
    cohort: "insulin_only_all",
    region: "CZ064",
  });

  // Default cohort omitted unless includeDefaultCohort is true; invalid values clear keys
  const enParams = new URLSearchParams("okres=CZ0643&skupina=vse&kraj=CZ064");
  encodeDistrictUrlParams(enParams, {
    district: "CZ0643",
    cohort: "youth_0_19_insulin_only",
    region: "",
    locale: "en",
  });
  assert.equal(enParams.toString(), "district=CZ0643");

  const withDefault = new URLSearchParams();
  encodeDistrictUrlParams(withDefault, {
    district: "bad",
    cohort: "0-19",
    region: "CZ010",
    locale: "en",
    validRegions: null,
    includeDefaultCohort: true,
  });
  assert.equal(withDefault.toString(), "cohort=0-19&region=CZ010");

  // buildDistrictShareUrl strips fragment and produces clean absolute URLs
  assert.equal(
    buildDistrictShareUrl("https://data.sjednickou.cz/docs/okresy.html?hledat=Brno#okresy", {
      district: "CZ0643",
      cohort: "insulin_only_all",
      region: "CZ064",
      locale: "cs",
    }),
    "https://data.sjednickou.cz/docs/okresy.html?hledat=Brno&okres=CZ0643&skupina=vse&kraj=CZ064"
  );
  assert.equal(
    buildDistrictShareUrl("https://data.sjednickou.cz/docs/en/districts.html#top", {
      district: "CZ0643",
      cohort: "youth_0_19_insulin_only",
      locale: "en",
    }),
    "https://data.sjednickou.cz/docs/en/districts.html?district=CZ0643"
  );
  // Empty state default call works cleanly
  const noopParams = new URLSearchParams("okres=CZ0643");
  encodeDistrictUrlParams(noopParams);
  assert.equal(noopParams.toString(), "okres=CZ0643");
});

test("decodeDeviceFilterUrlParams & encodeDeviceFilterUrlParams whitelist VZP codes, indications & categories (#126)", () => {
  const validSensors = new Set(["5020261", "5016549", "5018758"]);

  // Valid CS and EN query strings + legacy kat/cat aliases
  assert.deepEqual(
    decodeDeviceFilterUrlParams("?senzor=5020261&indikace=lower_11_14&kategorie=insulin_pump", {
      validSensors,
    }),
    { sensor: "5020261", indication: "lower_11_14", category: "insulin_pump" }
  );
  assert.deepEqual(
    decodeDeviceFilterUrlParams(
      new URLSearchParams("sensor=5016549&indication=STANDARD&category=cgm_transmitter_receiver"),
      { validSensors }
    ),
    { sensor: "5016549", indication: "standard", category: "cgm_transmitter_receiver" }
  );
  assert.deepEqual(decodeDeviceFilterUrlParams("?kat=insulin_pump"), {
    sensor: "",
    indication: "",
    category: "insulin_pump",
  });

  // Malicious, XSS, prototype-pollution, and non-whitelisted values are ignored
  assert.deepEqual(
    decodeDeviceFilterUrlParams(
      "?senzor=5020261<script>&indikace=toString&kategorie=javascript:alert(1)",
      { validSensors }
    ),
    { sensor: "", indication: "", category: "" }
  );
  assert.deepEqual(
    decodeDeviceFilterUrlParams(
      "?senzor=9999999&indikace=invalid&kategorie=non_diabetes_infusion",
      {
        validSensors,
      }
    ),
    { sensor: "", indication: "", category: "" }
  );

  // Encode CS & EN round-trips; default indication omitted unless requested, default category omitted
  const csDev = new URLSearchParams("sensor=5016549&indication=transplant&cat=insulin_pump");
  encodeDeviceFilterUrlParams(csDev, {
    sensor: "5020261",
    indication: "lower_11_14",
    category: "insulin_pump",
    locale: "cs",
    validSensors,
  });
  assert.equal(csDev.get("senzor"), "5020261");
  assert.equal(csDev.get("indikace"), "lower_11_14");
  assert.equal(csDev.get("kategorie"), "insulin_pump");
  assert.equal(csDev.get("sensor"), null);
  assert.equal(csDev.get("indication"), null);
  assert.equal(csDev.get("cat"), null);
  assert.deepEqual(decodeDeviceFilterUrlParams(csDev, { validSensors }), {
    sensor: "5020261",
    indication: "lower_11_14",
    category: "insulin_pump",
  });

  // Category-only update preserves existing valid sensor and clears default cgm_sensor category
  const catOnly = new URLSearchParams("senzor=5020261&kategorie=insulin_pump");
  encodeDeviceFilterUrlParams(catOnly, { category: "cgm_sensor", locale: "cs", validSensors });
  assert.equal(catOnly.toString(), "senzor=5020261");

  // Clearing sensor also removes stale indication
  const clearSensor = new URLSearchParams("senzor=5020261&indikace=lower_11_14");
  encodeDeviceFilterUrlParams(clearSensor, { sensor: "", locale: "cs" });
  assert.equal(clearSensor.toString(), "");

  // Standard indication omitted on live replaceState but included in buildCalculatorShareUrl
  const enDev = new URLSearchParams();
  encodeDeviceFilterUrlParams(enDev, {
    sensor: "5016549",
    indication: "standard",
    locale: "en",
  });
  assert.equal(enDev.toString(), "sensor=5016549");

  assert.equal(
    buildCalculatorShareUrl("https://data.sjednickou.cz/docs/pomucky.html#cgm-kalkulacka", {
      sensor: "5020261",
      indication: "standard",
      category: "cgm_sensor",
      locale: "cs",
      validSensors,
    }),
    "https://data.sjednickou.cz/docs/pomucky.html?senzor=5020261&indikace=standard"
  );
  assert.equal(
    buildCalculatorShareUrl("https://data.sjednickou.cz/docs/en/devices.html", {
      sensor: "5016549",
      indication: "dm1_child_pregnant",
      category: "insulin_pump",
      locale: "en",
      validSensors,
    }),
    "https://data.sjednickou.cz/docs/en/devices.html?sensor=5016549&indication=dm1_child_pregnant&category=insulin_pump"
  );
  // Default call with no state leaves params unchanged
  const noopDev = new URLSearchParams("senzor=5020261");
  encodeDeviceFilterUrlParams(noopDev);
  assert.equal(noopDev.toString(), "senzor=5020261");
});

test("localizeLangSwitchHref allowlists target paths and syncLangSwitchLinks clears stale queries", () => {
  assert.equal(
    localizeLangSwitchHref("./en/methodology.html?table=old", "?tabulka=t1d-devices-e10", "en"),
    "./en/methodology.html?table=t1d-devices-e10"
  );
  assert.equal(
    localizeLangSwitchHref("../metodika.html?tabulka=old", "", "cs"),
    "../metodika.html"
  );
  assert.equal(localizeLangSwitchHref("./en/index.html", "?group=ndr", "en"), "./en/?group=ndr");
  assert.equal(localizeLangSwitchHref("../index.html", "?group=ndr", "cs"), "../?group=ndr");
  assert.equal(localizeLangSwitchHref("https://evil.example/", "?tabulka=x", "en"), null);
  assert.equal(localizeLangSwitchHref("javascript:alert(1)", "?tabulka=x", "en"), null);
  assert.equal(localizeLangSwitchHref("./en/methodology.html", "?tabulka=x", "de"), null);

  const navLink = el("a", { href: "./en/districts.html?district=CZ0100", hreflang: "en" });
  const footerLink = el("a", { href: "./en/districts.html", hreflang: "en" });
  syncLangSwitchLinks(mockRoot([navLink, footerLink]), "?okres=CZ0643");
  assert.equal(navLink.getAttribute("href"), "./en/districts.html?district=CZ0643");
  assert.equal(footerLink.getAttribute("href"), "./en/districts.html?district=CZ0643");
  syncLangSwitchLinks(mockRoot([navLink, footerLink]), "");
  assert.equal(navLink.getAttribute("href"), "./en/districts.html");
  assert.equal(footerLink.getAttribute("href"), "./en/districts.html");
});

test("catalog scripts compute all-table tooltips dynamically and use ?table= on English methodology", async () => {
  const root = process.cwd();
  const [inspectorSrc, viewSrc] = await Promise.all([
    readFile(path.join(root, "docs", "catalog-inspector.mjs"), "utf8"),
    readFile(path.join(root, "docs", "catalog-view.mjs"), "utf8"),
  ]);
  assert.doesNotMatch(inspectorSrc, /\b42\b/, "catalog-inspector.mjs must not hardcode 42");
  assert.doesNotMatch(viewSrc, /\b42\b/, "catalog-view.mjs must not hardcode 42");
  assert.match(
    viewSrc,
    /All \${cnt} published tables/,
    "catalog-view.mjs must compute English all-tables tooltip dynamically"
  );
  assert.match(
    viewSrc,
    /Všech \${cnt} publikovaných tabulek/,
    "catalog-view.mjs must compute Czech all-tables tooltip dynamically"
  );
  assert.match(
    viewSrc,
    /isEn \? "table" : "tabulka"/,
    "catalog-view.mjs must write ?table= on English methodology page"
  );
  assert.match(
    inspectorSrc,
    /isEn \? "table" : "tabulka"/,
    "catalog-inspector.mjs copy link must write ?table= on English methodology page"
  );
});
