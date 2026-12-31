// Pure Markdown section builders for Sections 1-4 of `reports/cz-t1d-overview.md`
// (VZP Group 05 catalogue, CGM sensors & quarterly trends, insulin pump models & reservoirs,
// explicit E10 devices, and insulins + rescue glucagon).
import {
  DEVICE_CATEGORY_LABELS_CS,
  INSULIN_GROUP_LABELS_CS,
  type DeviceCategory,
  type InsulinGroup,
} from "./classify.ts";
import { formatCzk } from "./text-format.ts";
import type { DeviceInsurerRow } from "./uzis-insurers.ts";
import type {
  DeviceAgeRow,
  DeviceE10Row,
  DeviceQuarterlyRow,
  InsulinAgeRow,
  InsulinE10Row,
  InsulinProductAgeRow,
} from "./uzis-stream.ts";
import type { VzpDeviceRow } from "./vzp.ts";

const fmt = (n: number) => n.toLocaleString("cs-CZ");

export type DevicesReportInput = {
  vzpRows: VzpDeviceRow[];
  devE10Rows: DeviceE10Row[];
  devAgeRows: DeviceAgeRow[];
  devQuarterlyRows: DeviceQuarterlyRow[];
  devInsurerRows?: DeviceInsurerRow[];
  insE10Rows: InsulinE10Row[];
  insAgeRows: InsulinAgeRow[];
  insProductsAgeRows: InsulinProductAgeRow[];
  uzisDevicesMaxQuarterByYear: Record<string, number>;
  uzisInsulinsMaxQuarterByYear: Record<string, number>;
};

/** Renders Sections 1-4 (VZP catalogue, CGM/pumps/quarterly, E10 devices, insulins/glucagon). */
export function renderDevicesAndInsulinsSections(input: DevicesReportInput): {
  lines: string[];
  fullDevYear: number;
  latestDevYear: number;
} {
  const {
    vzpRows,
    devE10Rows,
    devAgeRows,
    devQuarterlyRows,
    devInsurerRows = [],
    insE10Rows,
    insAgeRows,
    insProductsAgeRows,
    uzisDevicesMaxQuarterByYear,
    uzisInsulinsMaxQuarterByYear,
  } = input;

  const vzpByCat = new Map<DeviceCategory, number>();
  for (const row of vzpRows) {
    vzpByCat.set(row.category, (vzpByCat.get(row.category) ?? 0) + 1);
  }
  const activeReimbursedPumps = vzpRows
    .filter((r) => r.category === "insulin_pump" && (r.reimbursement_czk ?? 0) > 0)
    .sort(
      (a, b) =>
        (a.max_copay_czk ?? 999999) - (b.max_copay_czk ?? 999999) ||
        a.name.localeCompare(b.name, "cs")
    );

  const devYears = Object.keys(uzisDevicesMaxQuarterByYear)
    .map(Number)
    .sort((a, b) => b - a);
  const fullDevYear =
    devYears.find((y) => uzisDevicesMaxQuarterByYear[String(y)] === 4) ?? devYears[0]!;
  const latestDevYear = devYears[0]!;
  const devYearsAsc = [...devYears].sort((a, b) => a - b);

  const topChildCgm = devAgeRows
    .filter(
      (r) =>
        r.year === fullDevYear &&
        r.category === "cgm_sensor" &&
        (r.age_group_code === 66000009 || r.age_group_code === 66010019)
    )
    .sort((a, b) => b.unique_patients_year - a.unique_patients_year)
    .slice(0, 12);

  const cgmTrend1019 = new Map<
    string,
    {
      vzp_code: string;
      vzp_name: string;
      manufacturer: string;
      active: boolean;
      byYear: Record<number, number>;
    }
  >();
  for (const r of devAgeRows) {
    if (r.category !== "cgm_sensor" || r.age_group_code !== 66010019) continue;
    const entry = cgmTrend1019.get(r.vzp_code) ?? {
      vzp_code: r.vzp_code,
      vzp_name: r.vzp_name,
      manufacturer: r.manufacturer,
      active: r.active_in_current_vzp,
      byYear: {},
    };
    entry.byYear[r.year] = r.unique_patients_year;
    cgmTrend1019.set(r.vzp_code, entry);
  }
  const topCgmTrend1019 = [...cgmTrend1019.values()]
    .sort(
      (a, b) => Math.max(...Object.values(b.byYear), 0) - Math.max(...Object.values(a.byYear), 0)
    )
    .slice(0, 12);

  const latestQ = devQuarterlyRows.reduce<{ year: number; quarter: number } | null>(
    (best, r) =>
      !best || r.year > best.year || (r.year === best.year && r.quarter > best.quarter)
        ? { year: r.year, quarter: r.quarter }
        : best,
    null
  );
  const quarterlyCgm1019 = latestQ
    ? (() => {
        const curPeriod = `${latestQ.year}-Q${latestQ.quarter}`;
        const prevPeriod = `${latestQ.year - 1}-Q${latestQ.quarter}`;
        const map = new Map<
          string,
          { vzp_code: string; vzp_name: string; active: boolean; prev?: number; cur?: number }
        >();
        for (const r of devQuarterlyRows) {
          if (r.category !== "cgm_sensor" || r.age_group_code !== 66010019) continue;
          if (r.period !== curPeriod && r.period !== prevPeriod) continue;
          const e = map.get(r.vzp_code) ?? {
            vzp_code: r.vzp_code,
            vzp_name: r.vzp_name,
            active: r.active_in_current_vzp,
          };
          if (r.period === prevPeriod) e.prev = r.unique_patients_quarter;
          if (r.period === curPeriod) e.cur = r.unique_patients_quarter;
          map.set(r.vzp_code, e);
        }
        return {
          prevPeriod,
          curPeriod,
          rows: [...map.values()]
            .filter((r) => (r.cur ?? 0) >= 20 || (r.prev ?? 0) >= 20)
            .sort((a, b) => (b.cur ?? 0) - (a.cur ?? 0) || (b.prev ?? 0) - (a.prev ?? 0))
            .slice(0, 10),
        };
      })()
    : null;

  const vzpByCode = new Map(vzpRows.map((r) => [r.vzp_code, r]));
  const pumpAgeBands = ["0-9", "10-19", "20-29", "30-39", "40-49", "50-59"] as const;
  const pumpByCode = new Map<
    string,
    {
      vzp_code: string;
      vzp_name: string;
      manufacturer: string;
      reimbursement_group: string;
      isPatch: boolean;
      active: boolean;
      fullYearByBand: Partial<Record<(typeof pumpAgeBands)[number], number>>;
      youth1019ByYear: Record<number, number>;
      adult4049ByYear: Record<number, number>;
    }
  >();
  for (const r of devAgeRows) {
    if (r.category !== "insulin_pump") continue;
    const vzpRow = vzpByCode.get(r.vzp_code);
    const uhs = vzpRow?.reimbursement_group ?? "";
    const entry = pumpByCode.get(r.vzp_code) ?? {
      vzp_code: r.vzp_code,
      vzp_name: r.vzp_name,
      manufacturer: r.manufacturer,
      reimbursement_group: uhs || "-",
      isPatch: uhs === "05.03.03.04",
      active: r.active_in_current_vzp,
      fullYearByBand: {},
      youth1019ByYear: {},
      adult4049ByYear: {},
    };
    if (r.year === fullDevYear && (pumpAgeBands as readonly string[]).includes(r.age_group)) {
      entry.fullYearByBand[r.age_group as (typeof pumpAgeBands)[number]] = r.unique_patients_year;
    }
    if (r.age_group_code === 66010019) entry.youth1019ByYear[r.year] = r.unique_patients_year;
    if (r.age_group_code === 66040049) entry.adult4049ByYear[r.year] = r.unique_patients_year;
    pumpByCode.set(r.vzp_code, entry);
  }
  const topPumpModels = [...pumpByCode.values()]
    .filter((p) => p.active && Object.values(p.fullYearByBand).some((v) => (v ?? 0) >= 5))
    .sort(
      (a, b) =>
        Math.max(...Object.values(b.fullYearByBand).map((v) => v ?? 0), 0) -
        Math.max(...Object.values(a.fullYearByBand).map((v) => v ?? 0), 0)
    );

  const reservoirSpecs = [
    { code: "5006271", label: "Tandem t:slim X2 (zásobník 3 ml)" },
    { code: "5019914", label: "Tandem Mobi (zásobník 2 ml)" },
    { code: "5009083", label: "Medtronic MiniMed / Paradigm (zásobník 3,0 ml)" },
    { code: "5019684", label: "Medtronic MiniMed Extended (zásobník 3,0 ml)" },
    { code: "5007958", label: "Medtronic MiniMed / Paradigm (zásobník 1,76 ml)" },
    { code: "5003414", label: "mylife YpsoPump (skleněný zásobník 1,6 ml)" },
    { code: "5020085", label: "mylife YpsoPump myPump+ (zásobník 1,6 ml)" },
    { code: "5002973", label: "DANA (zásobníková stříkačka 3 ml)" },
    { code: "5008132", label: "Accu-Chek Spirit / Combo (zásobník 3,15 ml)" },
  ] as const;
  const reservoirRows = reservoirSpecs
    .map((spec) => {
      const byBand: Partial<Record<(typeof pumpAgeBands)[number], number>> = {};
      for (const r of devAgeRows) {
        if (
          r.year === fullDevYear &&
          r.vzp_code === spec.code &&
          (pumpAgeBands as readonly string[]).includes(r.age_group)
        ) {
          byBand[r.age_group as (typeof pumpAgeBands)[number]] = r.unique_patients_year;
        }
      }
      return { ...spec, byBand };
    })
    .filter((r) => Object.keys(r.byBand).length > 0);

  const insYears = Object.keys(uzisInsulinsMaxQuarterByYear)
    .map(Number)
    .sort((a, b) => b - a);
  const insYearsAsc = [...insYears].sort((a, b) => a - b);
  const fullInsYear =
    insYears.find((y) => uzisInsulinsMaxQuarterByYear[String(y)] === 4) ?? insYears[0]!;

  const insTrend1019 = new Map<
    string,
    { substance: string; group: InsulinGroup; byYear: Record<number, number> }
  >();
  for (const r of insAgeRows) {
    if (r.age_group_code !== 66010019) continue;
    const entry = insTrend1019.get(r.atc) ?? {
      substance: r.substance_name,
      group: r.insulin_group,
      byYear: {},
    };
    entry.byYear[r.year] = r.unique_patients_atc_year;
    insTrend1019.set(r.atc, entry);
  }
  const topInsTrend1019 = [...insTrend1019.entries()]
    .sort(
      (a, b) =>
        Math.max(...Object.values(b[1].byYear), 0) - Math.max(...Object.values(a[1].byYear), 0)
    )
    .slice(0, 10);

  const topE10Devices = devE10Rows
    .filter(
      (r) =>
        r.year === fullDevYear &&
        r.category !== "other_diabetes" &&
        r.category !== "non_diabetes_infusion"
    )
    .sort((a, b) => b.unique_patients_year - a.unique_patients_year)
    .slice(0, 12);

  const topE10Insulins = insE10Rows
    .filter((r) => r.year === fullInsYear)
    .sort((a, b) => b.unique_patients_name_year - a.unique_patients_name_year)
    .slice(0, 12);

  const glucagonRows = insProductsAgeRows
    .filter(
      (r) =>
        r.year === fullInsYear &&
        (r.product_class === "glucagon_nasal" || r.product_class === "glucagon_injectable") &&
        r.age_group_code !== 99
    )
    .sort(
      (a, b) =>
        a.age_group_code - b.age_group_code ||
        a.product_class.localeCompare(b.product_class) ||
        a.medicine_name.localeCompare(b.medicine_name, "cs")
    );

  const topAtcGroups = new Map<
    string,
    { substance: string; group: InsulinGroup; kids09: number; kids1019: number }
  >();
  for (const r of insAgeRows) {
    if (
      r.year !== fullInsYear ||
      (r.age_group_code !== 66000009 && r.age_group_code !== 66010019)
    ) {
      continue;
    }
    const entry = topAtcGroups.get(r.atc) ?? {
      substance: r.substance_name,
      group: r.insulin_group,
      kids09: 0,
      kids1019: 0,
    };
    if (r.age_group_code === 66000009) entry.kids09 = r.unique_patients_atc_year;
    if (r.age_group_code === 66010019) entry.kids1019 = r.unique_patients_atc_year;
    topAtcGroups.set(r.atc, entry);
  }

  const provInsYear = insYearsAsc.find((y) => (uzisInsulinsMaxQuarterByYear[String(y)] ?? 4) < 4);
  const provInsQ = provInsYear ? uzisInsulinsMaxQuarterByYear[String(provInsYear)] : null;
  const provInsNote = provInsYear
    ? `_Pozor na srovnání s předběžným rokem ${provInsYear} (jen Q1–Q${provInsQ}): zejména u glukagonu (\`H04AA01\`), který se předepisuje přibližně jednou za 1–2 roky, je neúplný roční počet unikátních pacientů přirozeně nižší než celoroční a neznamená výpadek._`
    : "_Pozor: unikátní pacienty nikdy nesčítejte napříč ATC skupinami._";

  const lines: string[] = [
    "## 1. Hrazené diabetologické pomůcky v ČR (VZP ČR, skupina 05)",
    "",
    `Aktuální Úhradový katalog VZP ČR eviduje **${fmt(vzpRows.length)}** položek ve skupině 05 (z toho **${fmt(vzpRows.filter((r) => r.category !== "non_diabetes_infusion").length)}** diabetologických včetně **${fmt(activeReimbursedPumps.length)}** aktivně hrazených inzulinových pump s úhradou > 0 Kč a ${fmt(vzpRows.filter((r) => r.category === "cgm_signal_code").length)} signálních kódů, a **${fmt(vzpRows.filter((r) => r.category === "non_diabetes_infusion").length)}** neinzulinových infuzních pomůcek CADD/IgG):`,
    "",
    "| Kategorie | Počet položek v číselníku VZP |",
    "| --- | ---: |",
    ...[...vzpByCat.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([cat, count]) => `| ${DEVICE_CATEGORY_LABELS_CS[cat]} | ${fmt(count)} |`),
    "",
    "### Přehled aktivně hrazených inzulinových pump a maximálních zákonných doplatků (VZP sk. 05)",
    "",
    "_Poznámka: Všechny inzulinové pumpy vyžadují schválení revizním lékařem (`LIM1 = Z`) a indikaci v Diabetologickém centru. Hadičkové pumpy (`05.03.03.01`–`.03`) mají užitnou dobu 48 měsíců a cena v tabulce pokrývá pouze tělo pumpy bez samostatně účtovaných infuzních setů a zásobníků (`05.03.05.*`); náplasťové pumpy (`05.03.03.04`, rovněž 48měsíční úhradový cyklus) zahrnují v 1. roce (`UHR1`) i v letech 2–4 (`UHR2`) roční spotřební materiál (zásobníky/kanyly). Skutečný doplatek může být nižší než horní zákonná mez `MFC - UHR1` (a pro `UHR2` platí vlastní doplatek v letech 2–4)._",
    "",
    "| Kód VZP | Název pumpy | Výrobce | ÚHS | Úhrada VZP (1. rok / kus) | Max. doplatek | 2.–4. rok (`UHR2`) / cyklus |",
    "| --- | --- | --- | --- | ---: | ---: | --- |",
    ...activeReimbursedPumps.map(
      (r) =>
        `| \`${r.vzp_code}\` | ${r.name} | ${r.manufacturer_name || r.distributor || "-"} | \`${r.reimbursement_group || "-"}\` | ${formatCzk(r.reimbursement_czk)} | ${formatCzk(r.max_copay_czk)} | ${r.reimbursement_tier2_czk ? formatCzk(r.reimbursement_tier2_czk) : r.period_months ? `1× / ${r.period_months} měs.` : "-"} |`
    ),
    "",
    `## 2. CGM senzory u dětí a dospívajících (${fullDevYear}, dle věku, bez ohledu na vyplnění diagnózy)`,
    "",
    `Pokrytí let v NR-04-82: ${devYears
      .map(
        (y) =>
          `${y} (Q1–Q${uzisDevicesMaxQuarterByYear[String(y)]}${uzisDevicesMaxQuarterByYear[String(y)]! < 4 ? ", předběžné" : ""})`
      )
      .join(
        ", "
      )}. Níže jsou nejčastější kódy CGM senzorů v dětských věkových skupinách (0–9 a 10–19 let, kde diabetes tvoří z drtivé většiny T1D):`,
    "",
    "| Kód VZP | Prostředek | Výrobce | Stav ve VZP | Věková skupina | Unikátní pacienti |",
    "| --- | --- | --- | --- | --- | ---: |",
    ...topChildCgm.map(
      (r) =>
        `| \`${r.vzp_code}\` | ${r.vzp_name} | ${r.manufacturer || "neuvedeno"} | ${r.active_in_current_vzp ? "aktivní" : "vyřazeno"} | ${r.age_group} let | ${fmt(r.unique_patients_year)} |`
    ),
    "",
    ...(devYearsAsc.length >= 2
      ? [
          `### Víceletý vývoj CGM senzorů ve věkové skupině 10–19 let (${devYearsAsc[0]}–${devYearsAsc[devYearsAsc.length - 1]})`,
          "",
          "Každý řádek ukazuje počet unikátních pojištěnců ve věku 10–19 let pro daný kód VZP (překlad vyřazených kódů z archivních číselníků VZP 2024–2025; neúplný rok je označen `předběžně`):",
          "",
          `| Kód VZP | Prostředek | Stav ve VZP | ${devYearsAsc
            .map((y) => {
              const q = uzisDevicesMaxQuarterByYear[String(y)] ?? 0;
              return q < 4 ? `${y} (Q1–Q${q} předb.)` : `${y}`;
            })
            .join(" | ")} |`,
          `| --- | --- | --- | ${devYearsAsc.map(() => "---:").join(" | ")} |`,
          ...topCgmTrend1019.map(
            (r) =>
              `| \`${r.vzp_code}\` | ${r.vzp_name} | ${r.active ? "aktivní" : "vyřazeno"} | ${devYearsAsc
                .map((y) => (r.byYear[y] !== undefined ? fmt(r.byYear[y]!) : "-"))
                .join(" | ")} |`
          ),
          "",
          ...(quarterlyCgm1019 && quarterlyCgm1019.rows.length > 0
            ? [
                `#### Meziroční srovnání stejných čtvrtletí u CGM senzorů (10–19 let, ${quarterlyCgm1019.prevPeriod} vs. ${quarterlyCgm1019.curPeriod}, \`t1d-devices-quarterly\`)`,
                "",
                "_Srovnává přesně srovnatelná 3měsíční období (`rok_ctvrtleti_kod_vek`) bez zkreslení neúplným kalendářním rokem. Čtvrtletní počty nikdy nesčítejte do ročních ani napříč kódy._",
                "",
                `| Kód VZP | Prostředek | Stav ve VZP | ${quarterlyCgm1019.prevPeriod} | ${quarterlyCgm1019.curPeriod} |`,
                "| --- | --- | --- | ---: | ---: |",
                ...quarterlyCgm1019.rows.map(
                  (r) =>
                    `| \`${r.vzp_code}\` | ${r.vzp_name} | ${r.active ? "aktivní" : "vyřazeno"} | ${r.prev !== undefined ? fmt(r.prev) : "-"} | ${r.cur !== undefined ? fmt(r.cur) : "-"} |`
                ),
                "",
              ]
            : []),
        ]
      : []),
    ...(topPumpModels.length > 0
      ? [
          `### Modely inzulinových pump podle věkových skupin (${devYearsAsc[0]}–${devYearsAsc[devYearsAsc.length - 1]}, NR-04-82)`,
          "",
          "_Metodika ÚZIS + VZP: každý sloupec uvádí unikátní pojištěnce v jednom 10letém věkovém pásmu a jednom kódu VZP; hodnoty nikdy nesčítejte napříč kódy ani věkovými pásmy. **Hadičkové pumpy** (`05.03.03.01`–`.03`) se vykazují jednou za 48 měsíců (roční počet tedy zachycuje pouze nově vydané a obnovené kusy, nikoliv všechny aktivní uživatele). **Náplasťové pumpy** (`05.03.03.04`, např. `Medtrum A8 Nano TouchCare`) mají pod týmž kódem roční úhradu `UHR1` (1. rok) i `UHR2` (2.–4. rok), takže roční počet zachycuje nové i pokračující uživatele a nelze jej srovnávat 1:1 s ročním výdejem hadičkových pump._",
          "",
          `#### Rozdělení aktivních modelů podle věku v roce ${fullDevYear} (poslední uzavřený rok)`,
          "",
          `| Kód VZP | Model pumpy | Typ úhrady | ${pumpAgeBands.map((b) => `${b} let`).join(" | ")} |`,
          `| --- | --- | --- | ${pumpAgeBands.map(() => "---:").join(" | ")} |`,
          ...topPumpModels.map(
            (p) =>
              `| \`${p.vzp_code}\` | ${p.vzp_name} | ${p.isPatch ? "náplasťová (roční `UHR1`/`UHR2`)" : "hadičková (1×/48 měs.)"} | ${pumpAgeBands
                .map((b) => (p.fullYearByBand[b] !== undefined ? fmt(p.fullYearByBand[b]!) : "-"))
                .join(" | ")} |`
          ),
          "",
          ...(devYearsAsc.length >= 2
            ? [
                "#### Víceletý vývoj modelů pump u dospívajících (10–19 let) a dospělých (40–49 let)",
                "",
                `| Kód VZP | Model pumpy | Věkové pásmo | ${devYearsAsc
                  .map((y) => {
                    const q = uzisDevicesMaxQuarterByYear[String(y)] ?? 0;
                    return q < 4 ? `${y} (Q1–Q${q} předb.)` : `${y}`;
                  })
                  .join(" | ")} |`,
                `| --- | --- | --- | ${devYearsAsc.map(() => "---:").join(" | ")} |`,
                ...topPumpModels
                  .slice(0, 5)
                  .flatMap((p) => [
                    `| \`${p.vzp_code}\` | ${p.vzp_name} | 10–19 let | ${devYearsAsc
                      .map((y) =>
                        p.youth1019ByYear[y] !== undefined ? fmt(p.youth1019ByYear[y]!) : "-"
                      )
                      .join(" | ")} |`,
                    `| \`${p.vzp_code}\` | ${p.vzp_name} | 40–49 let | ${devYearsAsc
                      .map((y) =>
                        p.adult4049ByYear[y] !== undefined ? fmt(p.adult4049ByYear[y]!) : "-"
                      )
                      .join(" | ")} |`,
                  ]),
                "",
              ]
            : []),
          ...(reservoirRows.length > 0
            ? [
                `#### Ročně vykazované zásobníky hadičkových pump v roce ${fullDevYear} (doplňkový odhad aktivních uživatelů, \`05.03.05.04\`–\`.05\`)`,
                "",
                "_Protože těla hadičkových pump se vykazují jen jednou za 48 měsíců, lépe odrážejí celkový počet aktivních uživatelů každoročně vykazované modelově specifické zásobníky inzulinu. **Pozor:** (1) zásobníky Medtronic `3,0 ml` (`5009083`) a `1,76 ml` (`5007958`) nikdy nesčítejte (část pacientů během roku mění velikost); (2) uživatelé pumpy YpsoPump s předplněnými zásobníky `NovoRapid PumpCart` na eRecept se pod prázdným skleněným zásobníkem `5003414` neobjevují, takže řádek `5003414` je dolní mezí aktivních uživatelů YpsoPump._",
                "",
                `| Kód VZP | Zásobník k pumpě | ${pumpAgeBands.map((b) => `${b} let`).join(" | ")} |`,
                `| --- | --- | ${pumpAgeBands.map(() => "---:").join(" | ")} |`,
                ...reservoirRows.map(
                  (r) =>
                    `| \`${r.code}\` | ${r.label} | ${pumpAgeBands
                      .map((b) => (r.byBand[b] !== undefined ? fmt(r.byBand[b]!) : "-"))
                      .join(" | ")} |`
                ),
                "",
              ]
            : []),
        ]
      : []),
    `## 3. Prostředky s explicitně vykázanou diagnózou E10 (${fullDevYear}, NR-04-82)`,
    "",
    "_Metodika ÚZIS: stejný prostředek se může vyskytovat na více řádcích podle podkódu MKN-10 (`E109` bez komplikací, `E108` blíže neurčené komplikace, `E107` mnohočetné komplikace) nebo typu dokladu (`13` = poukaz, `03` = ZUM); řádky nikdy nesčítejte._",
    "",
    "| Kód VZP | Prostředek | Kategorie | Doklad | MKN-10 | Unikátní pacienti |",
    "| --- | --- | --- | --- | --- | ---: |",
    ...(topE10Devices.length > 0
      ? topE10Devices.map(
          (r) =>
            `| \`${r.vzp_code}\` | ${r.vzp_name} | ${DEVICE_CATEGORY_LABELS_CS[r.category]} | ${r.document_type} | \`${r.icd10}\` | ${fmt(r.unique_patients_year)} |`
        )
      : ["| - | Žádné záznamy s explicitní E10 v daném roce | - | - | - | 0 |"]),
    "",
    ...(devInsurerRows.length > 0
      ? (() => {
          const insYrs = [...new Set(devInsurerRows.map((r) => r.year))].sort((a, b) => a - b);
          const latestY = insYrs[insYrs.length - 1]!;
          const firstY = insYrs[0]!;
          const fmtMil = (n: number) =>
            `${(n / 1e6).toLocaleString("cs-CZ", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} mil. Kč`;
          const totByYr = new Map<number, number>();
          const byIns = new Map<
            string,
            { name: string; total: number; cgm: number; pump: number; pumpPkg: number }
          >();
          for (const r of devInsurerRows) {
            totByYr.set(r.year, (totByYr.get(r.year) ?? 0) + r.reimbursement_czk);
            if (r.year !== latestY) continue;
            const cur = byIns.get(r.insurer_code) ?? {
              name: r.insurer_name,
              total: 0,
              cgm: 0,
              pump: 0,
              pumpPkg: 0,
            };
            cur.total += r.reimbursement_czk;
            if (r.category === "cgm_sensor") cur.cgm += r.reimbursement_czk;
            if (r.category === "insulin_pump") {
              cur.pump += r.reimbursement_czk;
              cur.pumpPkg += r.packages;
            }
            byIns.set(r.insurer_code, cur);
          }
          const latestTot = totByYr.get(latestY) ?? 0;
          const firstTot = totByYr.get(firstY) ?? 0;
          const cgmLatest = devInsurerRows
            .filter((r) => r.year === latestY && r.category === "cgm_sensor")
            .reduce((s, r) => s + r.reimbursement_czk, 0);
          const ranked = [...byIns.entries()].sort((a, b) => b[1].total - a[1].total);
          return [
            `### Roční úhrady zdravotních pojišťoven za pomůcky sk. 05 (ÚZIS NR-04-30, ${firstY}–${latestY})`,
            "",
            `_Celkové úhrady veřejného zdravotního pojištění za diabetologické prostředky skupiny 05 (bez neinzulinových infuzních pump a signálních kódů s nulovou úhradou) vzrostly z **${fmtMil(firstTot)}** (${firstY}) na **${fmtMil(latestTot)}** (${latestY}), z toho samotné CGM/FGM senzory činily v roce ${latestY} **${fmtMil(cgmLatest)}** (${latestTot > 0 ? ((cgmLatest / latestTot) * 100).toFixed(1).replace(".", ",") : "0"} %). Zahrnuje všechny diagnózy (i T2D); finanční objemy i balení lze sčítat._`,
            "",
            "| Kód | Pojišťovna | Celkem sk. 05 | Podíl | CGM senzory | Inzulinové pumpy |",
            "| --- | --- | ---: | ---: | ---: | ---: |",
            ...ranked.map(
              ([code, v]) =>
                `| \`${code}\` | ${v.name} | ${fmtMil(v.total)} | ${latestTot > 0 ? `${((v.total / latestTot) * 100).toFixed(1).replace(".", ",")} %` : "-"} | ${fmtMil(v.cgm)} | ${fmtMil(v.pump)} (${fmt(Math.round(v.pumpPkg))} ks) |`
            ),
            "",
          ];
        })()
      : []),
    `## 4. Inzuliny (A10A) a glukagon (H04AA01) u dětí a u explicitní E10 (${fullInsYear}, NR-04-80)`,
    "",
    "### ATC skupiny u dětí a dospívajících (0–19 let, bez omezení na vyplnění diagnózy)",
    "",
    "| ATC | Účinná látka | Skupina | 0–9 let (unik. pac.) | 10–19 let (unik. pac.) |",
    "| --- | --- | --- | ---: | ---: |",
    ...[...topAtcGroups.entries()]
      .sort((a, b) => b[1].kids1019 + b[1].kids09 - (a[1].kids1019 + a[1].kids09))
      .slice(0, 12)
      .map(
        ([atc, v]) =>
          `| \`${atc}\` | ${v.substance} | ${INSULIN_GROUP_LABELS_CS[v.group]} | ${fmt(v.kids09)} | ${fmt(v.kids1019)} |`
      ),
    "",
    ...(insYearsAsc.length >= 2
      ? [
          `### Víceletý vývoj ATC skupin inzulinů a glukagonu ve věkové skupině 10–19 let (${insYearsAsc[0]}–${insYearsAsc[insYearsAsc.length - 1]})`,
          "",
          provInsNote,
          "",
          `| ATC | Účinná látka | Skupina | ${insYearsAsc
            .map((y) => {
              const q = uzisInsulinsMaxQuarterByYear[String(y)] ?? 0;
              return q < 4 ? `${y} (Q1–Q${q} předb.)` : `${y}`;
            })
            .join(" | ")} |`,
          `| --- | --- | --- | ${insYearsAsc.map(() => "---:").join(" | ")} |`,
          ...topInsTrend1019.map(
            ([atc, v]) =>
              `| \`${atc}\` | ${v.substance} | ${INSULIN_GROUP_LABELS_CS[v.group]} | ${insYearsAsc
                .map((y) => (v.byYear[y] !== undefined ? fmt(v.byYear[y]!) : "-"))
                .join(" | ")} |`
          ),
          "",
        ]
      : []),
    `### Nejčastěji vykázané přípravky s explicitně uvedenou diagnózou E10 (${fullInsYear})`,
    "",
    "_Metodika ÚZIS: stejný přípravek se může vyskytovat na více řádcích podle podkódu diagnózy (`E109`, `E108`, `E107`) nebo typu dokladu; řádky nikdy nesčítejte._",
    "",
    "| Přípravek | ATC | Doklad | MKN-10 | Unikátní pacienti |",
    "| --- | --- | --- | --- | ---: |",
    ...(topE10Insulins.length > 0
      ? topE10Insulins.map(
          (r) =>
            `| ${r.medicine_name} | \`${r.atc}\` | ${r.document_type} | \`${r.icd10}\` | ${fmt(r.unique_patients_name_year)} |`
        )
      : ["| - | - | - | - | 0 |"]),
    "",
    ...(glucagonRows.length > 0
      ? [
          `### Záchranný glukagon podle formy podání a věku (${fullInsYear}, \`t1d-insulins-products-by-age\`)`,
          "",
          "_Pohled bez zkreslení 84,5 % chybějících diagnóz na eReceptech (`rok_nazev_vek`, `NR-04-80`), ale **pouze za výdeje hrazené ze zdravotního pojištění**. Pozor na 3 zásadní omezení při srovnání nosního (`BAQSIMI`) vs. injekčního (`GLUCAGEN`): (1) pojišťovna hradí u `Baqsimi` v každém věku jen 486,61 Kč a pacient doplácí až 2 674,94 Kč (seznam SÚKL k 1. 1. 2027), recepty placené celé pacientem v datech nejsou, (2) dle SPC je `Baqsimi` registrován až od 4 let věku (v pásmu 0–9 let má menší cílovou populaci), (3) v pásmech 60+ odráží `GlucaGen` z velké části T2D. Řádky nikdy nesčítejte (pacient může mít oba přípravky v témže roce):_",
          "",
          "| Věková skupina | Forma podání | Přípravek | Unikátní pacienti |",
          "| --- | --- | --- | ---: |",
          ...glucagonRows.map(
            (r) =>
              `| ${r.age_group} let | ${r.product_class === "glucagon_nasal" ? "nosní (intranazální)" : "injekční"} | ${r.medicine_name} | ${fmt(r.unique_patients_name_year)} |`
          ),
          "",
        ]
      : []),
  ];

  return { lines, fullDevYear, latestDevYear };
}
