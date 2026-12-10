import { writeFile } from "node:fs/promises";
import path from "node:path";
import { zipOne } from "../standards/zip-fixture.ts";

const DLP = [
  "KOD_SUKL;NAZEV;FORMA;OBAL;CESTA;ATC_WHO",
  "0000001;TESTINSULIN FAST;INJ;PEP;PAR;A10AB05",
  "0000002;TESTGLUCAGON;INJ;INJ;PAR;H04AA01",
].join("\n");

const HEADER = "OKRES_KOD,OKRES_NAZEV,ROK,MESIC,KOD_SUKL,NAZEV,BALENI,FORMA,SILA,MNOZSTVI";
const row = (okres: string, name: string, code: string, qty: number) =>
  `"${okres}","${name}","2025","1","${code}","TEST","1","INJ","100","${qty}"`;

/** Tiny SÚKL zips for the pipeline fixture; returns the manifest entries to merge in. */
export async function writeSuklFixtures(rawDir: string) {
  await writeFile(
    path.join(rawDir, "sukl-dlp.zip"),
    zipOne("dlp_lecivepripravky.csv", Buffer.from(DLP))
  );
  const csv = [
    HEADER,
    row("3100", "Praha 1", "0000001", 60),
    row("3201", "Benešov", "0000001", 40),
    row("3301", "České Budějovice", "0000001", 30),
    row("3100", "Praha 1", "0000002", 12),
    row("3201", "Benešov", "0000002", 9),
  ].join("\n");
  await writeFile(
    path.join(rawDir, "sukl-erecept-vydej-2025.zip"),
    zipOne("erecept_vydej_2025.csv", Buffer.from(`﻿${csv}\n`))
  );
  const entry = (file: string, url: string) => ({
    file,
    url,
    publisher: "SÚKL",
    license: "Otevřená data SÚKL: uvést zdroj a nezměnit význam dat",
  });
  return {
    "sukl-dlp": entry(
      "sukl-dlp.zip",
      "https://opendata.sukl.gov.cz/soubory/SOD20260101/DLP20260101.zip"
    ),
    "sukl-erecept-vydej-2025": entry(
      "sukl-erecept-vydej-2025.zip",
      "https://opendata.sukl.gov.cz/soubory/ERECEPT_HISTORIE/erecept_vydej_2025.zip"
    ),
  };
}
