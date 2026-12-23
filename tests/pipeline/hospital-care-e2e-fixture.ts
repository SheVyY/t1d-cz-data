import { writeFile } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";

const KRAJE = "010 020 031 032 041 042 051 052 053 063 064 071 072 080"
  .split(" ")
  .map((n) => `CZ${n}`);
const BANDS = ["66000019", "66020039", "66040059", "66060099"];

/** Synthetic NR-23-01, NR-04-09 and NR-04-38 (10 years, ICU days and yearly cases agree); returns manifest entries. */
export async function writeHospitalCareFixtures(rawDir: string) {
  const icu = [
    '"rok","vek_kod","zdg","pocet_hosp","od_jip","od_aro","od_jip5","od_jip6","od_aro4"',
  ];
  const stay = ['"rok","vek_kod","typ_icz","zdg","pocet_hosp","sum_od_standard","sum_od_jip"'];
  // The same 80 cases a year as NR-04-09, by region of residence and of the hospital.
  const trips = ['"rok","vek","diagnoza","kraj_pacient","kraj_ICZ","pocet_hosp"'];
  for (let yr = 2016; yr <= 2025; yr++) {
    for (const [i, band] of BANDS.entries()) {
      icu.push(`${yr},${band},"E10",10,20,10,${i === 0 ? 5 : 0},0,0`);
      stay.push(`${yr},${band},1,"E10",10,50,15`, `${yr},${band},2,"E10",10,60,15`);
    }
    for (const home of KRAJE) {
      const away = home === "CZ010" ? "CZ020" : "CZ010";
      for (const age of [BANDS[0], BANDS[1]])
        trips.push(`${yr},${age},"E10",${home},${home},1`, `${yr},${age},"E10",${home},${away},1`);
    }
    trips.push(`${yr},${BANDS[0]},"E10",CZ010,CZ010,${80 - KRAJE.length * 4}`);
    icu.push(`${yr},66040059,"E11",40,80,10,0,0,0`);
    stay.push(`${yr},66040059,3,"E11",40,200,30`);
  }
  await writeFile(path.join(rawDir, "uzis-nr-23-01.csv.gz"), gzipSync(icu.join("\n")));
  await writeFile(path.join(rawDir, "uzis-nr-04-09.csv.gz"), gzipSync(stay.join("\n")));
  await writeFile(path.join(rawDir, "uzis-nr-04-38.csv.gz"), gzipSync(trips.join("\n")));
  const entry = (id: string, dir: string) => ({
    file: `${id}.csv.gz`,
    url: `https://datanzis.uzis.gov.cz/data/${dir}/test.csv.gz`,
    publisher: "ÚZIS ČR",
    license: "CC BY 4.0",
  });
  return {
    "uzis-nr-23-01": entry("uzis-nr-23-01", "NR-23-NRIP/NR-23-01"),
    "uzis-nr-04-09": entry("uzis-nr-04-09", "NR-04-NRHZS/NR-04-09"),
    "uzis-nr-04-38": entry("uzis-nr-04-38", "NR-04-NRHZS/NR-04-38"),
  };
}
