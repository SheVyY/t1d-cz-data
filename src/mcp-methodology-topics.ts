// The rules a careful reader asks about, each in a few sentences with a link to the full chapter.
// No counts here: they change with every release and belong to the tables. A test checks that every
// chapter still exists in METHODOLOGY.md.

export type MethodologyTopic = {
  id: string;
  title: string;
  text: string;
  /** Heading in METHODOLOGY.md, without the leading #. */
  chapter: string;
  /** Tables the topic explains, so an answer about a table can point to its rules. */
  tables: RegExp;
};

export const METHODOLOGY_TOPICS: readonly MethodologyTopic[] = [
  {
    id: "origin_and_checks",
    title: "Where the data come from and how they are checked",
    text: "Files are downloaded only over HTTPS from the official sites of UZIS CR, CZSO, VZP CR and SUKL. Each downloaded file gets a SHA-256 checksum, listed in provenance.json with its address and download date. Automated tests stop a release when a table is damaged, incomplete or could reveal a person. The offices overwrite live files at the same address, so for exact replication cite a fixed release of the repository and its checksums (data/SHA256SUMS), not a later download.",
    chapter: "7. Kontrola kvality, šetrné stahování a reprodukovatelnost",
    tables: /./,
  },
  {
    id: "who_counts_as_type_1",
    title: "Who is counted as having type 1 diabetes",
    text: "Czech open registers publish no clinically confirmed count of people with type 1 diabetes at all ages. The National Diabetes Register does not state the type, so this project defines groups by treatment. 'insulin_only' means insulin and no other glucose-lowering medicine in that year; over 40, and above all over 60, it holds many people with type 2 diabetes. The strict group also needs no such medicine in any year of the register and first insulin at most one year after the first record. The strict group misses some adults (for example those who also take metformin) and still holds some older people with type 2 diabetes and some women with gestational diabetes. Its fall in older years comes from the length of the medication history, not from fewer people having type 1 diabetes. Diagnosis code E10 in billing data also covers part of insulin-treated type 2 diabetes.",
    chapter: "Kolik lidí má v Česku cukrovku 1. typu? (odhad z `NR-04-77` vs. `NR-18-01`)",
    tables: /^t1d-(?:ndr|regional|district|procedures|diabetes-types|patients)/,
  },
  {
    id: "sensors_and_pumps_in_the_register",
    title: "What it means that a person 'has' a sensor or a pump",
    text: "A person counts as having a CGM, FGM or pump in a year when at least one reimbursed voucher for it was reported that year. It does not prove that they wore it all year, and it leaves out people who paid themselves. The table follows the place of residence, not the place of care. A year without a reimbursement is not proof that someone stopped: the register gives no reason, and part of the people have a reimbursement again later.",
    chapter: "Národní diabetologický registr (`NR-18-01`, 16 ročníků 2010–2025)",
    tables: /^t1d-(?:ndr|regional|district)/,
  },
  {
    id: "why_patients_cannot_be_added_up",
    title: "Why unique patients cannot be added up across rows",
    text: "One person can change a sensor, use two insulins or have several diagnosis subcodes in one year, so the same person is in several rows. UZIS states that rows of these sets must not be added in any way. This project never adds unique patients across codes, diagnoses or document types; it reads only the totals that UZIS itself cleaned of duplicates. Packages and CZK amounts can be added.",
    chapter: "Pravidlo A: Zákaz sčítání unikátních pacientů napříč řádky",
    tables: /^t1d-(?:devices|insulins|procedures|patients|diabetes-types)/,
  },
  {
    id: "diagnosis_coding",
    title: "How reliable diagnosis code E10 is in billing data",
    text: "Vouchers for devices almost always carry a diagnosis, electronic prescriptions often do not. Part of outpatient clinics reported insulin-treated type 2 diabetes or LADA as E10. The project therefore keeps two views: '*-by-age' tables hold all insured people whatever the diagnosis, '*-e10' tables hold only rows reported with E10.",
    chapter:
      "Pravidlo B: Vyplňování diagnózy (`doklad 10` eRecept vs. `doklad 13` poukaz) a zkreslení `E10`",
    tables: /^t1d-(?:devices|insulins)/,
  },
  {
    id: "reported_and_provisional_care",
    title: "Reported care, incomplete years and later corrections",
    text: "The data show care that was dispensed and billed to a health insurer, not prescriptions nobody picked up and not things people paid for themselves. The newest year can be incomplete (provisional, max_quarter below 4, or months_covered below 12) and must not be compared with a full year. Insurers can correct even a closed year later. Care inside a hospital flat rate is not listed separately.",
    chapter: "Pravidlo C: Vykázaná vs. předepsaná péče, předběžnost a vyňaté záznamy",
    tables: /^(?:t1d-(?:devices|insulins|device|procedures|patients)|sukl)/,
  },
  {
    id: "hidden_small_numbers",
    title: "Why some cells are empty: protection of small groups",
    text: "Counts from 1 to 4 are hidden so that nobody can be recognized. Another cell is hidden as well when the first one could be worked out from a total. An empty cell therefore does not mean zero and does not say 'fewer than 5': the hidden number can also be large, for example when nearly all children in a district have a sensor. A zero is published as zero. A few UZIS sets that are published already summed keep their original small counts; the note of each table says which rule it follows.",
    chapter: "6. Statistická omezení pro výzkum a závěrečné práce",
    tables: /^(?:t1d-(?!clinics|cds)|sukl)/,
  },
  {
    id: "rates_and_uncertainty",
    title: "Percentages, rates and uncertainty",
    text: "Shares are calculated from the counts and rounded once. District and region shares come with 95% Wilson intervals; small districts have wide ones, so their order says little. Rates per 100,000 use CZSO mid-year population, and the age-standardized ones use the European Standard Population 2013. Regional figures do not prove causes for individual people. CZK amounts are in prices of the given year, without inflation.",
    chapter: "6. Statistická omezení pro výzkum a závěrečné práce",
    tables:
      /^t1d-(?:ndr-by|ndr-onset-rates|ndr-mortality|regional|district|clinics-by|hospitalizations-by|devices-by-insurer|insulins-by-insurer)/,
  },
  {
    id: "reimbursement_of_devices",
    title: "Reimbursement and co-pays of devices",
    text: "Reimbursement groups and limits are set by law and are the same for all public health insurers. The table comes from the VZP codebook, which takes them over. max_copay_czk is the highest legal co-pay for one pack; a pharmacy can charge less. The yearly limit is shared by sensors, transmitters and receivers. Insurers differ in the contributions from their prevention funds and in how they approve requests; those are not in this table.",
    chapter: "Roční limity ÚHS 2026, proužky při CGM a 4letý vs. roční cyklus pump",
    tables: /^(?:vzp|t1d-devices|t1d-device-)/,
  },
  {
    id: "hospital_stays",
    title: "How hospital stays are counted",
    text: "Tables count hospital stays with E10 as the main diagnosis, not people: one person can be there several times. Stays where diabetes was only a secondary diagnosis are not included. The year is the year of discharge. The number of E10 stays fell mostly among people over 60, most likely because of changes in coding, so the fall does not show that fewer people have type 1 diabetes. Counts from different registers differ slightly and should not be mixed.",
    chapter: "Hospitalizace (`NR-05-01`, 31 ročníků 1994–2024)",
    tables: /^t1d-(?:hospitalizations|pregnancy|diabetes-types|regional)/,
  },
  {
    id: "clinics",
    title: "Which clinics are listed",
    text: "Clinics come from the national register of providers (NRPZS) by the exact specialty 'endocrinology and diabetology' or its paediatric version. The register holds registered places, not free capacity, working hours, staff numbers or contracts with insurers. It does not mark accredited Diabetes Centers. Private practices under a doctor's name are only in the totals, not in the list.",
    chapter: "4. Pracoviště diabetologie (`NR-01-06` NRPZS)",
    tables: /^t1d-(?:clinics|cds)/,
  },
  {
    id: "dispensed_medicines",
    title: "What dispensed packages of insulin and glucagon show",
    text: "SUKL tables count packages dispensed on electronic prescriptions by the region of the pharmacy. Packages are not people and cannot be turned into patients or doses. Insulin is used by people with every type of diabetes, and glucagon is also prescribed outside diabetes.",
    chapter: "Vydaný inzulin a glukagon podle kraje (SÚKL eRecept, 2018–2026)",
    tables: /^sukl/,
  },
];
