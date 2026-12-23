// Dataset schema: deaths by underlying cause of death E10 and E11-E14 (CZSO OBY04PRIC05).
import type { DatasetSpec } from "./schema-types.ts";

export const DEATHS_SCHEMAS: readonly DatasetSpec[] = [
  {
    name: "t1d-deaths-underlying-cause",
    excelSheetName: "1.20 Diabetes, příčina smrti",
    titleCs:
      "ČSÚ OBY04PRIC05: Úmrtí s diabetem jako prvotní příčinou smrti, E10 a E11–E14, podle věku a pohlaví (2001–2025)",
    titleEn:
      "CZSO OBY04PRIC05: Deaths with Diabetes as the Underlying Cause, E10 and E11–E14, by Age and Sex (2001–2025)",
    descriptionCs:
      "Kolik lidí v Česku zemřelo s diabetem jako prvotní příčinou smrti v pěti pětiletých obdobích: zvlášť kód E10 (diabetes 1. typu) a zvlášť E11–E14 (2. typ a ostatní), podle věku a pohlaví. Pokles úmrtí s E10 nedokládá, že lidé s diabetem 1. typu umírají méně, protože se změnilo kódování.",
    descriptionEn:
      "Deaths in Czechia with diabetes as the underlying cause of death, separately for ICD-10 E10 and for E11 to E14, in five 5-year periods from 2001 to 2025, by age band and by sex, from the Czech Statistical Office (OBY04PRIC05). The fall in E10 deaths does not show falling mortality in type 1 diabetes, because the coding of causes of death changed. Most people with type 1 diabetes die of other causes and are not counted here.",
    methodologyNoteCs:
      "Zdroj je Český statistický úřad (ČSÚ), DataStat OBY04PRIC05, podle Listů o prohlídce zemřelého. Každý zemřelý má jednu prvotní příčinu smrti. Většina lidí s diabetem 1. typu má jako prvotní příčinu jinou nemoc, takže v tabulce nejsou; úmrtnost ze všech příčin ukazuje t1d-ndr-mortality-smr. OBDOBÍ NESROVNÁVEJTE JAKO TREND: podle ČSÚ nejsou některé diagnózy od roku 2011 srovnatelné s dřívějšími roky, protože se změnilo uvádění příčin smrti, aktualizovala se MKN-10 a začalo automatizované kódování. Úmrtí s E10 ubylo a úmrtí s E11–E14 přibylo hlavně u lidí nad 60 let, kde E10 dřív zahrnovalo i část lidí s 2. typem léčených inzulinem. Nejblíž diabetu 1. typu je pásmo 0–39 let. Období má pět let, protože roční počty mladších lidí jsou malé. Součty podle věku, pohlaví a krajů se musí shodovat, sestavení dat to kontroluje. OCHRANA SOUKROMÍ (< 5 SDC): věk a pohlaví se nekombinují a žádný zveřejněný počet není 1 až 4, proto není nic skryté; kdyby takový vznikl, sestavení dat se zastaví.",
    sourceIds: ["csu-oby04pric05"],
    primaryKey: ["death_years", "age_band", "sex"],
    fields: [
      {
        name: "death_years",
        type: "string",
        descriptionCs: "Pětileté období podle roku úmrtí (např. 2021-2025)",
      },
      {
        name: "age_band",
        type: "string",
        descriptionCs: "Věk při úmrtí: all (všechny věky), 0-39, 40-59 nebo 60+",
      },
      {
        name: "sex",
        type: "string",
        descriptionCs: "Pohlaví: all, male, female (věková pásma jen all)",
      },
      {
        name: "deaths_e10_e14",
        type: "integer",
        unit: "unique_patients",
        descriptionCs: "Úmrtí s prvotní příčinou E10–E14 (jakýkoli diabetes)",
      },
      {
        name: "deaths_e10",
        type: "integer",
        unit: "unique_patients",
        descriptionCs: "Z toho s prvotní příčinou E10 (diabetes 1. typu)",
      },
      {
        name: "deaths_e11_e14",
        type: "integer",
        unit: "unique_patients",
        descriptionCs: "Z toho s prvotní příčinou E11–E14 (2. typ, jiný a neurčený diabetes)",
      },
      {
        name: "pct_e10",
        type: "number",
        unit: "%",
        descriptionCs: "Podíl E10 na úmrtích s prvotní příčinou E10–E14 (%)",
      },
    ],
  },
];
