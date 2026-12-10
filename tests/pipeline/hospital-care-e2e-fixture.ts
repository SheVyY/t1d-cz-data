import { writeFile } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";

const BANDS = ["66000019", "66020039", "66040059", "66060099"];

/** Synthetic NR-23-01 and NR-04-09 (10 years, ICU days agree across both); returns manifest entries. */
export async function writeHospitalCareFixtures(rawDir: string) {
  const icu = [
    '"rok","vek_kod","zdg","pocet_hosp","od_jip","od_aro","od_jip5","od_jip6","od_aro4"',
  ];
  const stay = ['"rok","vek_kod","typ_icz","zdg","pocet_hosp","sum_od_standard","sum_od_jip"'];
  for (let yr = 2016; yr <= 2025; yr++) {
    for (const [i, band] of BANDS.entries()) {
      icu.push(`${yr},${band},"E10",10,20,10,${i === 0 ? 5 : 0},0,0`);
      stay.push(`${yr},${band},1,"E10",10,50,15`, `${yr},${band},2,"E10",10,60,15`);
    }
    icu.push(`${yr},66040059,"E11",40,80,10,0,0,0`);
    stay.push(`${yr},66040059,3,"E11",40,200,30`);
  }
  await writeFile(path.join(rawDir, "uzis-nr-23-01.csv.gz"), gzipSync(icu.join("\n")));
  await writeFile(path.join(rawDir, "uzis-nr-04-09.csv.gz"), gzipSync(stay.join("\n")));
  const entry = (id: string, dir: string) => ({
    file: `${id}.csv.gz`,
    url: `https://datanzis.uzis.gov.cz/data/${dir}/test.csv.gz`,
    publisher: "ÚZIS ČR",
    license: "CC BY 4.0",
  });
  return {
    "uzis-nr-23-01": entry("uzis-nr-23-01", "NR-23-NRIP/NR-23-01"),
    "uzis-nr-04-09": entry("uzis-nr-04-09", "NR-04-NRHZS/NR-04-09"),
  };
}
