// Dataset schema: insulin and glucagon packages and reimbursements by insurer (UZIS NR-04-28).
import type { DatasetSpec } from "./schema-types.ts";

export const INSULIN_INSURER_SCHEMAS: readonly DatasetSpec[] = [
  {
    name: "t1d-insulins-by-insurer",
    excelSheetName: "4.4 Úhrady inzulinů",
    titleCs:
      "ÚZIS NR-04-28: Úhrady (Kč) a balení inzulinů a glukagonu podle 7 zdravotních pojišťoven, všechny typy diabetu (2021–2025)",
    titleEn:
      "UZIS NR-04-28: Insulin & Glucagon Reimbursements (CZK) and Packages by 7 Health Insurers, All Diabetes Types (2021–2025)",
    descriptionCs:
      "Kolik balení inzulinů (ATC A10A) a glukagonu (H04AA01) uhradila každá ze 7 zdravotních pojišťoven a kolik za ně zaplatila v Kč, po letech a skupinách inzulinu. Zdroj nemá diagnózu, proto čísla platí pro všechny typy diabetu dohromady, nejen pro 1. typ.",
    descriptionEn:
      "Annual packages and reimbursements in CZK of insulins (ATC A10A) and glucagon (H04AA01) for each of the 7 Czech statutory health insurers, by insulin group, from UZIS CR NRHZS (NR-04-28, 2021 to 2025). The source has no diagnosis, so the numbers cover all types of diabetes together and type 1 cannot be separated. Packages and CZK are additive.",
    methodologyNoteCs:
      "Zdroj je Národní registr hrazených zdravotních služeb (NRHZS) ÚZIS, sestava NR-04-28, volný přístup. VŠECHNY TYPY DIABETU: sestava nemá diagnózu, inzulin lidí s 1. a 2. typem v ní nejde oddělit, proto částky nedělte počtem lidí s diabetem 1. typu. Fixní kombinace inzulinu a GLP-1 (basal_glp1_combo) jsou určené pro 2. typ a mají vlastní skupinu, aby šly odečíst. POJIŠŤOVNY nesrovnávejte podle částek: liší se počtem a věkem pojištěnců a tabulka neříká nic o dostupnosti inzulinu. Balení obsahují různé množství inzulinu. Úhrady (uhrada_ZP) jsou v běžných cenách daného roku; popis sady neuvádí DPH ani to, jestli jsou v nich promítnuté slevy výrobců. Balení i úhrady LZE sčítat napříč skupinami i pojišťovnami. Sestavení dat se zastaví, když v některém měsíci chybí některá pojišťovna nebo přibude neznámá skupina inzulinu.",
    sourceIds: ["uzis-nr-04-28"],
    primaryKey: ["year", "insurer_code", "insulin_group"],
    fields: [
      {
        name: "year",
        type: "integer",
        descriptionCs: "Kalendářní rok vydání nebo podání léku",
      },
      {
        name: "max_month",
        type: "integer",
        unit: "month (1-12)",
        descriptionCs: "Nejvyšší uzavřený měsíc v daném roce (1–12)",
      },
      {
        name: "provisional",
        type: "boolean",
        descriptionCs: "True, pokud rok nemá uzavřeno všech 12 měsíců",
      },
      {
        name: "insurer_code",
        type: "string",
        descriptionCs:
          "Trojmístný kód české zdravotní pojišťovny (111, 201, 205, 207, 209, 211, 213)",
      },
      {
        name: "insurer_name",
        type: "string",
        descriptionCs:
          "Zkrácený název zdravotní pojišťovny (VZP ČR, VoZP, ČPZP, OZP, ZPŠ, ZPMV ČR, RBP)",
      },
      {
        name: "insulin_group",
        type: "string",
        descriptionCs: "Skupina inzulinu / glukagonu podle ATC",
      },
      {
        name: "packages",
        type: "number",
        unit: "packages",
        descriptionCs: "Počet uhrazených balení za rok (lze sčítat)",
      },
      {
        name: "reimbursement_czk",
        type: "number",
        descriptionCs: "Úhrada zdravotní pojišťovny v Kč za rok v běžných cenách (lze sčítat)",
      },
      {
        name: "insurer_share_of_group_czk_pct",
        type: "number",
        unit: "%",
        descriptionCs: "Podíl pojišťovny na celostátní roční úhradě dané skupiny (%)",
      },
    ],
  },
];
