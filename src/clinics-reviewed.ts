// Hand-checked corrections to the register rule in clinics.ts. The rule goes by the type and the
// name of a facility, so it also drops real diabetology clinics: inside follow-up care hospitals,
// at GPs who are also diabetologists, or under a name that holds an excluded word. Admitting all
// of them would be wrong too: the register's field is "endocrinology and diabetology", and many
// of those practices treat the thyroid only. So each one here was read on its own website.
// A site leaves the list when its page stops saying so.

export interface ReviewedSite {
  /** The clinic's own page that says so; null where the address carries a doctor's name. */
  source: string | null;
  read: string;
}

/** Sites the rule drops although their own website runs a diabetology clinic at that address. */
export const REVIEWED_CLINICS: ReadonlyMap<string, ReviewedSite> = new Map([
  // Follow-up care hospitals with an outpatient clinic.
  ["125888", site("https://www.pentahospitals.cz/nemocnice-vimperk/oddeleni/interni-ambulance/")],
  ["133060", site("https://www.nemocnicenachod.cz/cs/interni-a-diabetologicka-ambulance")],
  ["142985", site("https://www.vmnemocnice.cz/diabetologicka-poradna/")],
  ["143322", site("https://www.nnpmt.cz/poliklinika/interni-ambulance-diabetologie/")],
  ["148005", site("https://www.nemocnice-sedlcany.cz/ambulance/interna-diabetologie/")],
  ["151280", site("https://hnsp.cz/diabetologicka-ambulance/")],
  ["155881", site("https://www.nemocnice-slavicin.cz/o-nemocnici/")],
  ["159550", site("https://www.therapon98.cz/Zdravotni-pece/Ambulance/")],
  ["207452", site("https://www.poliklinikaprosek.cz/lekarska-pracoviste/diabetologie")],
  // GPs who also run a diabetology clinic.
  ["191343", site("https://diaprab.cz/")],
  ["211252", site(null)],
  ["239295", site("https://www.praktikpruhonice.cz/")],
  ["261214", site("https://medkhm.cz/")],
  // The name holds an excluded word (rehabilitation, nephrology, dental, forensic medicine).
  [
    "120969",
    site(
      "https://www.vfn.cz/pacienti/kliniky-ustavy/klinika-detskeho-a-dorostoveho-lekarstvi/odborne-ambulance/"
    ),
  ],
  [
    "147662",
    site(
      "https://www.nemocnice-beroun.cz/oddeleni/interni-oddeleni-s-jednotkou-intenzivni-pece/o/diabetologicka-ambulance"
    ),
  ],
  ["211405", site("https://www.nefromed.cz/obory-lekarske-pece/diabetologie/")],
  ["244026", site(null)],
]);

/** WGS-84 points of sites the register lists without one: their street address in RÚIAN. */
export const RUIAN_POSITIONS: ReadonlyMap<string, { lat: number; lon: number }> = new Map([
  // Military University Hospital, U vojenské nemocnice 1200/1, Praha 6 (address point 85647811).
  ["82558", { lat: 50.09109, lon: 14.36324 }],
  // General University Hospital, U nemocnice 1, Praha 2 (26279894). The register still gives the
  // old house number 504; RÚIAN has 2094/1 at the same gate.
  ["122644", { lat: 50.073652, lon: 14.420984 }],
  // University Hospital Hradec Králové, Sokolská 581 (23808772).
  ["134617", { lat: 50.2004, lon: 15.82694 }],
]);

function site(source: string | null): ReviewedSite {
  return { source, read: "2027-01-02" };
}
