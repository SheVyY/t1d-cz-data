// Names of the rows people ask about: procedures, medical specialties and complications.
// Why: "group education" or "implanted sensor" is a row inside a table, so a search of table titles
// said the data has nothing on it. A test compares this list with the published tables.
// Zero Node-only imports (Edge-safe).
export type ValueList = {
  dataset: string;
  column: string;
  values: Readonly<Record<string, string>>;
};

export const TABLE_VALUES: readonly ValueList[] = [
  {
    dataset: "t1d-procedures-e10",
    column: "procedure_code",
    values: {
      "13021": "Komplexní vyšetření diabetologem / Full diabetologist examination",
      "13022": "Cílené vyšetření diabetologem / Targeted diabetologist examination",
      "13023": "Kontrolní vyšetření diabetologem / Follow-up diabetologist examination",
      "13024": "Vyšetření rizika syndromu diabetické nohy / Diabetic foot syndrome risk assessment",
      "13025": "Transplantace Langerhansových ostrůvků / Islet of Langerhans transplantation",
      "13026":
        "Vyhodnocení glykemických profilů z glukometru pomocí počítače / Computer-assisted evaluation of blood glucose meter profiles",
      "13051": "Cílená edukace diabetika / Targeted diabetes self-management education",
      "13053":
        "Týmová strukturovaná skupinová edukace diabetiků / Structured team-based group diabetes education",
      "13055":
        "Ošetření pacienta se syndromem diabetické nohy lékařem / Physician treatment of diabetic foot syndrome",
      "13065":
        "Měření transkutánního tlaku kyslíku (TcPO2, na jedné končetině) / Transcutaneous oxygen pressure measurement (TcPO2, single limb)",
      "13067":
        "Ošetření a převaz rány s aplikací amniové membrány / Wound treatment and dressing with amniotic membrane application",
      "13073":
        "Zhotovení speciálních kontaktních fixací a dlah u syndromu diabetické nohy / Fabrication of specialized contact casts and offloading splints for diabetic foot",
      "13075":
        "Profesionální kontinuální monitorace pomocí glukózového senzoru / Professional continuous glucose monitoring using a glucose sensor",
      "13077":
        "Opakované kontinuální monitorování glykémie pomocí senzoru / Repeated continuous glucose monitoring using a glucose sensor",
      "13078":
        "Implantace podkožního glukózového senzoru / Implantation of a subcutaneous glucose sensor",
      "13081": "Optimalizace nastavení inzulinové pumpy / Insulin pump settings optimization",
      "13082":
        "Vyšetření pacienta s rizikem poruchy rozpoznávání hypoglykémie / Assessment of a patient at risk of impaired awareness of hypoglycemia",
      "13083":
        "Nastavení bolusového kalkulátoru pro flexibilní dávkování inzulínu / Setup of a bolus calculator for flexible insulin dosing",
      "13111":
        "(VZP) Signální výkon pro hodnotu HbA1c nižší než 53 mmol/mol / (VZP) Signal procedure for HbA1c below 53 mmol/mol",
      "13112":
        "(VZP) Signální výkon pro hodnotu HbA1c od 53 do 56 mmol/mol / (VZP) Signal procedure for HbA1c from 53 to 56 mmol/mol",
      "13113":
        "(VZP) Signální výkon pro hodnotu HbA1c od 56 do 60 mmol/mol / (VZP) Signal procedure for HbA1c from 56 to 60 mmol/mol",
      "13114":
        "(VZP) Signální výkon pro hodnotu HbA1c od 60 mmol/mol / (VZP) Signal procedure for HbA1c at or above 60 mmol/mol",
      "13117":
        "(VZP) Vyšetření diabetické retinopatie pomocí AI analýzy snímků sítnice – pozitivní / (VZP) Diabetic retinopathy screening using AI retinal image analysis: positive",
      "13118":
        "(VZP) Vyšetření diabetické retinopatie pomocí AI analýzy snímků sítnice – negativní / (VZP) Diabetic retinopathy screening using AI retinal image analysis: negative",
      "13119":
        "(VZP) Vyšetření diabetické retinopatie pomocí AI analýzy snímků sítnice – nehodnotitelný / (VZP) Diabetic retinopathy screening using AI retinal image analysis: ungradable",
      "81337": "ALT (alaninaminotransferáza v séru)",
      "81357": "AST (aspartátaminotransferáza v séru)",
      "81393": "Draslík (stanovení v séru / moči)",
      "81435": "GMT (gamaglutamyltransferáza v séru)",
      "81439": "Glukóza kvantitativní stanovení",
      "81449": "Glykovaný hemoglobin (HbA1c)",
      "81471": "Cholesterol celkový",
      "81473": "Cholesterol HDL",
      "81499": "Kreatinin (v séru nebo moči)",
      "81523": "Kyselina močová (v séru nebo moči)",
      "81527": "Cholesterol LDL",
      "81593": "Sodík (stanovení v séru / moči)",
      "81611": "Triacylglyceroly",
      "81621": "Urea (močovina v séru nebo moči)",
      "81675": "UACR (poměr albumin/kreatinin v moči)",
      "93195": "Tyreotropin (TSH)",
      "97111": "Separace séra nebo plazmy (laboratorní zpracování)",
      "01445": "Stanovení glykovaného hemoglobinu (HbA1c) v ordinaci (POCT)",
      "06130":
        "Ošetření hyperkeratóz a preulcerativních lézí u diabetiků (odb. 911) / Podiatric nurse care of hyperkeratosis and pre-ulcerative lesions in diabetes (specialty 911)",
      "06131":
        "Speciální ošetření diabetické ulcerace (odb. 911) / Specialized nursing care of diabetic foot ulceration (specialty 911)",
      "06145":
        "Reedukace pacienta s diabetem mellitem a jemu blízkých osob (odb. 911) / Re-education of a patient with diabetes mellitus and family members (specialty 911)",
      "09119": "Odběr krve ze žíly u dospělého nebo dítěte nad 10 let",
      "09511": "Minimální kontakt lékaře s pacientem",
      "09543": "Signální výkon klinického vyšetření",
    },
  },
  {
    dataset: "t1d-patients-by-specialty",
    column: "specialty_code",
    values: {
      "101": "Vnitřní lékařství / Internal medicine",
      "102": "Angiologie / Angiology",
      "103": "Diabetologie / Diabetology",
      "104": "Endokrinologie / Endocrinology",
      "107": "Kardiologie / Cardiology",
      "108": "Nefrologie / Nephrology",
      "209": "Neurologie / Neurology",
      "301": "Dětské lékařství (ambulantní) / Pediatrics (outpatient)",
      "501": "Chirurgie / Surgery",
      "504": "Cévní chirurgie / Vascular surgery",
      "603": "Gynekologie a porodnictví / Gynecology and obstetrics",
      "705": "Oftalmologie (oční) / Ophthalmology",
      "719": "Urgentní příjem / Emergency department",
      "801": "Klinická biochemie / Clinical biochemistry",
      "809": "Radiodiagnostika / Radiology and imaging",
      "818": "Hematologická laboratoř / Hematology laboratory",
      "901": "Klinická psychologie / Clinical psychology",
      "902": "Fyzioterapie / Physiotherapy",
      "911":
        "Všeobecná a podiatrická sestra (samostatná odb. 911) / General and podiatry nurse (standalone code 911)",
      "913": "Ošetřovatelská péče v sociálních službách / Nursing care in social services",
      "916": "Nutriční terapeut / Dietitian (nutrition therapy)",
      "925": "Domácí zdravotní péče / Home nursing care",
      "001": "Všeobecné praktické lékařství / General practice (adults)",
      "002": "Praktické lékařství pro děti a dorost / General pediatrics (PLDD)",
      "006": "Klinická farmacie / Clinical pharmacy",
      "1F1": "Vnitřní lékařství (standardní lůžka F typu) / Internal medicine (standard inpatient)",
      "1F3": "Diabetologie (standardní lůžka F typu) / Diabetology (standard inpatient)",
      "1H1": "Vnitřní lékařství (lůžková péče H typu) / Internal medicine (inpatient H-type)",
      "3F1": "Dětské lékařství (lůžková péče) / Pediatrics (inpatient/hospital)",
      "3H1": "Dětské lékařství (lůžková péče H typu) / Pediatrics (inpatient H-type)",
    },
  },
  {
    dataset: "t1d-hospitalizations-e10-subcodes",
    column: "icd10_code",
    values: {
      "E10.0": "Kóma / Coma",
      "E10.1": "Ketoacidóza (DKA) / Ketoacidosis (DKA)",
      "E10.2": "Ledvinné komplikace / Renal complications",
      "E10.3": "Oční komplikace / Ophthalmic complications",
      "E10.4": "Neurologické komplikace / Neurological complications",
      "E10.5": "Komplikace periferních cév / Peripheral circulatory complications",
      "E10.6": "Jiné určené komplikace / Other specified complications",
      "E10.7": "Mnohočetné komplikace / Multiple complications",
      "E10.8": "Neurčené komplikace / Unspecified complications",
      "E10.9": "Bez komplikací / Without complications",
    },
  },
  {
    dataset: "t1d-pregnancy-hospitalizations-o24",
    column: "icd10_code",
    values: {
      "O24.0":
        "Existující diabetes mellitus 1. typu (pregestační T1D) / Pre-existing type 1 diabetes mellitus",
      "O24.1":
        "Existující diabetes mellitus 2. typu (pregestační T2D) / Pre-existing type 2 diabetes mellitus",
      "O24.2":
        "Existující diabetes mellitus spojený s podvýživou / Pre-existing malnutrition-related diabetes mellitus",
      "O24.3":
        "Existující diabetes mellitus neurčený / Pre-existing diabetes mellitus, unspecified",
      "O24.4":
        "Diabetes mellitus vzniklý v těhotenství (gestační, GDM) / Diabetes mellitus arising in pregnancy (gestational, GDM)",
      "O24.9":
        "Diabetes mellitus v těhotenství neurčený / Diabetes mellitus in pregnancy, unspecified",
    },
  },
];
