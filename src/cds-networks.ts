// Aggregates & validates the 5 guaranteed ČDS networks (centres, podiatry, education, psychology,
// nutrition) against UZIS NRPZS (`NR-01-06`, #242) without scraping diab.cz during data builds.
import { CDS_CENTRES } from "./cds-centres.ts";
import { writeProcessedTable } from "./table-writer.ts";
import {
  CDS_CENTRE_SITE_MAP,
  CDS_NETWORKS_VERIFIED_AT,
  CDS_NETWORK_PAGES,
  CDS_SPECIALIZED_RECORDS,
  type CdsPageId,
  type CdsSpecializedNetworkId,
} from "./cds-networks-data.ts";
import { normalizeText } from "./classify.ts";
import { hasPersonalPhysicianTitle } from "./clinics.ts";
import { CZ_DISTRICTS } from "./districts.ts";
import { CZ_REGIONS } from "./regions.ts";
import { streamCsvRows } from "./uzis-stream.ts";

export { CDS_NETWORKS_VERIFIED_AT, CDS_NETWORK_PAGES };

export type CdsRegionNetworkRow = {
  region_code: string;
  region_name: string;
  adult_centres: number;
  paediatric_centres: number;
  total_centres: number;
  podiatry_sites: number;
  education_sites: number;
  psychology_sites: number;
  psychology_paediatric_sites: number;
  nutrition_sites: number;
  institutional_network_sites: number;
};

export type InstitutionalSiteNetworkFlag = {
  site_id: string;
  region_code: string;
  district_code: string;
  adult_centre: boolean;
  paediatric_centre: boolean;
  podiatry: boolean;
  education: boolean;
  psychology: boolean;
  psychology_paediatric: boolean;
  nutrition: boolean;
};

type NrpzsVerifyRec = {
  ico: string;
  regionCode: string;
  districtCode: string;
  institutional: boolean;
};

const VALID_REGIONS = Object.keys(CZ_REGIONS).filter((k) => k !== "CZ099");

/**
 * Counts how many workplace cards (`Detail pracoviště` links to `/pracoviste/<slug>/`) a live
 * ČDS HTML page on `diab.cz` currently lists; used by `pnpm verify:sources` to detect upstream drift.
 */
export function countCdsPageCards(html: string): number {
  const parts = html.split(/Detail\s+pracoviště/i);
  return Math.max(0, parts.length - 1);
}

/**
 * Builds the 14-region ČDS specialised network summary and institutional NRPZS `site_id` flags.
 * When `nrpzsIndex` is supplied (from `NR-01-06`), verifies every mapped `site_id`, `IČO`, region,
 * and district against the live state register and fails fast if an institutional classification drifts.
 */
export function buildCdsNetworksSummary(nrpzsIndex?: ReadonlyMap<string, NrpzsVerifyRec>): {
  verifiedAt: string;
  expectedCardCounts: Record<CdsPageId, number>;
  rows: CdsRegionNetworkRow[];
  institutionalSiteNetworks: InstitutionalSiteNetworkFlag[];
} {
  const byRegion = new Map<string, CdsRegionNetworkRow>();
  const instSitesByRegion = new Map<string, Set<string>>();
  for (const code of VALID_REGIONS) {
    byRegion.set(code, {
      region_code: code,
      region_name: CZ_REGIONS[code]!,
      adult_centres: 0,
      paediatric_centres: 0,
      total_centres: 0,
      podiatry_sites: 0,
      education_sites: 0,
      psychology_sites: 0,
      psychology_paediatric_sites: 0,
      nutrition_sites: 0,
      institutional_network_sites: 0,
    });
    instSitesByRegion.set(code, new Set());
  }

  const siteFlags = new Map<string, InstitutionalSiteNetworkFlag>();
  const ensureFlag = (siteId: string, regionCode: string, districtCode: string) => {
    let f = siteFlags.get(siteId);
    if (!f) {
      f = {
        site_id: siteId,
        region_code: regionCode,
        district_code: districtCode,
        adult_centre: false,
        paediatric_centre: false,
        podiatry: false,
        education: false,
        psychology: false,
        psychology_paediatric: false,
        nutrition: false,
      };
      siteFlags.set(siteId, f);
    }
    return f;
  };

  const enforceFullNrpzs = Boolean(nrpzsIndex && nrpzsIndex.size >= 1000);
  for (const centre of CDS_CENTRES) {
    const mapped = CDS_CENTRE_SITE_MAP[centre.slug];
    if (!mapped) {
      throw new Error(`Chybí NRPZS mapování pro centrum ČDS: ${centre.slug}`);
    }
    const [siteId, regionCode, districtCode] = mapped;
    const hit = nrpzsIndex?.get(siteId);
    if (enforceFullNrpzs && !hit) {
      throw new Error(`NRPZS site_id ${siteId} (${centre.slug}) nebylo nalezeno.`);
    }
    if (
      hit &&
      (hit.ico !== centre.providerIco ||
        hit.regionCode !== regionCode ||
        hit.districtCode !== districtCode ||
        !hit.institutional)
    ) {
      throw new Error(`NRPZS neshoda u centra ČDS ${centre.slug} (${siteId}).`);
    }
    const row = byRegion.get(regionCode)!;
    if (centre.group === "adult") row.adult_centres += 1;
    else row.paediatric_centres += 1;
    row.total_centres += 1;

    const f = ensureFlag(siteId, regionCode, districtCode);
    if (centre.group === "adult") f.adult_centre = true;
    else f.paediatric_centre = true;
    instSitesByRegion.get(regionCode)!.add(siteId);
  }

  const parsed = CDS_SPECIALIZED_RECORDS.map((raw) => {
    const [
      id = "",
      net = "",
      reg = "",
      dist = "",
      siteRaw = "",
      icoRaw = "",
      flags = "",
      dupRaw = "",
    ] = raw.split("|");
    return {
      id,
      net: net as CdsSpecializedNetworkId,
      reg,
      dist,
      siteId: siteRaw || null,
      ico: icoRaw || null,
      paed: flags.includes("P"),
      isInstitutional: flags.includes("I"),
      dupOf: dupRaw || null,
    };
  });
  const knownIds = new Set(parsed.map((p) => p.id));
  for (const { id, net, reg, dist, siteId, ico, paed, isInstitutional, dupOf } of parsed) {
    if (!byRegion.has(reg) || !CZ_DISTRICTS[dist] || !dist.startsWith(reg)) {
      throw new Error(`Neplatný kraj/okres v CDS_SPECIALIZED_RECORDS pro ${id}: ${reg}/${dist}`);
    }
    if (dupOf !== null && !knownIds.has(dupOf)) {
      throw new Error(`Neplatný odkaz duplicateOf="${dupOf}" u položky ${id}.`);
    }
    if (siteId === null && isInstitutional) {
      throw new Error(`Položka ${id} bez NRPZS site_id nemůže být označena jako institutional.`);
    }

    if (siteId !== null) {
      const hit = nrpzsIndex?.get(siteId);
      if (enforceFullNrpzs && !hit) {
        throw new Error(`NRPZS site_id ${siteId} (${id}) nebylo v NR-01-06 nalezeno.`);
      }
      if (
        hit &&
        (hit.ico !== ico ||
          hit.regionCode !== reg ||
          hit.districtCode !== dist ||
          hit.institutional !== isInstitutional)
      ) {
        throw new Error(`NRPZS neshoda u ${id} (site_id=${siteId}).`);
      }
    }

    if (dupOf !== null) continue;
    const row = byRegion.get(reg)!;
    if (net === "podiatry") row.podiatry_sites += 1;
    else if (net === "education") row.education_sites += 1;
    else if (net === "psychology") {
      row.psychology_sites += 1;
      if (paed) row.psychology_paediatric_sites += 1;
    } else if (net === "nutrition") {
      row.nutrition_sites += 1;
    }

    if (siteId !== null && isInstitutional) {
      const f = ensureFlag(siteId, reg, dist);
      if (net === "podiatry") f.podiatry = true;
      else if (net === "education") f.education = true;
      else if (net === "psychology") {
        f.psychology = true;
        if (paed) f.psychology_paediatric = true;
      } else if (net === "nutrition") {
        f.nutrition = true;
      }
      instSitesByRegion.get(reg)!.add(siteId);
    }
  }

  const rows = VALID_REGIONS.map((code) => {
    const r = byRegion.get(code)!;
    r.institutional_network_sites = instSitesByRegion.get(code)!.size;
    return r;
  });

  const institutionalSiteNetworks = [...siteFlags.values()].sort(
    (a, b) => a.region_code.localeCompare(b.region_code) || a.site_id.localeCompare(b.site_id)
  );

  const expectedCardCounts = Object.fromEntries(
    CDS_NETWORK_PAGES.map((p) => [p.id, p.expectedCardCount])
  ) as Record<CdsPageId, number>;

  return {
    verifiedAt: CDS_NETWORKS_VERIFIED_AT,
    expectedCardCounts,
    rows,
    institutionalSiteNetworks,
  };
}

/** Streams NRPZS `NR-01-06` and verifies + aggregates all 5 ČDS specialised networks. */
export async function aggregateCdsNetworksFromNrpzs(nrpzsPath: string) {
  const index = new Map<string, NrpzsVerifyRec>();
  await streamCsvRows(
    nrpzsPath,
    (cols, h) => {
      const get = (k: string) => (cols[h.get(k)!] ?? "").replace(/\s+/g, " ").trim();
      const siteId = get("zz_misto_poskytovani_id");
      if (!siteId || index.has(siteId)) return;
      const ico = get("poskytovatel_ico").replace(/\D/g, "").padStart(8, "0");
      const regionCode = get("zz_kraj_kod").toUpperCase();
      const districtCode = get("zz_okres_kod").toUpperCase();
      const personType = normalizeText(get("poskytovatel_osoba_typ"));
      const name = get("zz_nazev");
      index.set(siteId, {
        ico,
        regionCode,
        districtCode,
        institutional: personType === "pravnicka osoba" && !hasPersonalPhysicianTitle(name),
      });
    },
    {
      requiredHeaders: [
        "zz_misto_poskytovani_id",
        "poskytovatel_ico",
        "zz_kraj_kod",
        "zz_okres_kod",
        "poskytovatel_osoba_typ",
        "zz_nazev",
      ],
      datasetLabel: "ÚZIS NRPZS NR-01-06 (ČDS sítě)",
    }
  );
  return buildCdsNetworksSummary(index);
}

/** Writes `t1d-cds-networks-by-region` CSV + JSON (including institutional `site_id` flags in JSON metadata). */
export async function writeCdsNetworksOutput(
  outDir: string,
  generatedAt: string,
  nrpzsSourceUrl: string,
  summary: ReturnType<typeof buildCdsNetworksSummary>
): Promise<void> {
  const cdsUrls = Object.fromEntries(CDS_NETWORK_PAGES.map((p) => [p.id, p.url]));
  await writeProcessedTable(
    outDir,
    "t1d-cds-networks-by-region",
    {
      generatedAt,
      source: nrpzsSourceUrl,
      verifiedAt: summary.verifiedAt,
      cdsUrls,
      expectedCardCounts: summary.expectedCardCounts,
      institutionalSiteNetworks: summary.institutionalSiteNetworks,
      note: "Krajské počty garantovaných sítí České diabetologické společnosti ČLS JEP (centra, podiatrie, edukace, psychologie a rozšířené ambulance s nutričním terapeutem) spárované s registrem NRPZS (NR-01-06). Duplicitní karty na diab.cz (Jihlava a České Budějovice u edukace, Ústí nad Labem u psychologie) jsou sloučeny; pole institutionalSiteNetworks nese vazbu na site_id výhradně pro institucionální právnické osoby bez osobních údajů.",
    },
    summary.rows
  );
}
