// Hand-checked, dated codelist of the diabetology centres listed by the Czech Diabetes Society (ČDS)
// at https://www.diab.cz/diabetologicka-centra/ (21 adult + 6 paediatric centres of highly
// specialised care, conditions in Věstník MZ 8/2019). Each centre is matched to the IČO of the
// provider that runs it in NRPZS (NR-01-06); the IČO stays in code and is never published,
// because the site-type table only says "a site of a provider that runs a ČDS centre".

export const CDS_LIST_URL = "https://www.diab.cz/diabetologicka-centra/";
export const CDS_LIST_VERIFIED_AT = "2026-12-02";

export type CdsCentre = {
  /** Slug of the centre page under https://www.diab.cz/pracoviste/. */
  readonly slug: string;
  /** Group heading on the ČDS page: adult centres (two lists) or children and adolescents. */
  readonly group: "adult" | "paediatric";
  readonly name: string;
  readonly hospital: string;
  readonly city: string;
  /** Provider IČO in NRPZS (8 digits, zero padded). */
  readonly providerIco: string;
  /** Why the IČO is the right provider: NRPZS provider name and the matching site address. */
  readonly evidence: string;
};

/** The 27 centres on the ČDS page (verified {@link CDS_LIST_VERIFIED_AT}); all matched in NRPZS. */
export const CDS_CENTRES: readonly CdsCentre[] = [
  {
    slug: "nemocnice-jihlava-3",
    group: "adult",
    name: "Nemocnice Jihlava",
    hospital: "Nemocnice Jihlava, Interní oddělení",
    city: "Jihlava",
    providerIco: "00090638",
    evidence: "NRPZS: Nemocnice Jihlava, příspěvková organizace; místo Vrchlického 4630/59",
  },
  {
    slug: "masarykova-nemocnice-v-usti-nad-labem-o-z-krajska-zdravotni-a-s",
    group: "adult",
    name: "Masarykova nemocnice v Ústí nad Labem o.z., Krajská zdravotní a.s.",
    hospital: "Masarykova nemocnice v Ústí nad Labem, Interní oddělení",
    city: "Ústí nad Labem",
    providerIco: "25488627",
    evidence: "NRPZS: Krajská zdravotní, a.s.; místo Sociální péče 3316/12a, Ústí nad Labem",
  },
  {
    slug: "krajska-nemocnice-liberec-a-s",
    group: "adult",
    name: "Nemocnice v Liberci",
    hospital: "Krajská nemocnice Liberec a.s., Interní oddělení",
    city: "Liberec",
    providerIco: "27283933",
    evidence: "NRPZS: Krajská nemocnice Liberec, a.s.; místo Husova, Liberec",
  },
  {
    slug: "fakultni-nemocnice-ostrava",
    group: "adult",
    name: "Fakultní nemocnice Ostrava",
    hospital: "Fakultní nemocnice Ostrava, Interní klinika",
    city: "Ostrava",
    providerIco: "00843989",
    evidence: "NRPZS: Fakultní nemocnice Ostrava; místo 17. listopadu 1790/5",
  },
  {
    slug: "diabetologicke-centrum-karlovarske-krajske-nemocnice",
    group: "adult",
    name: "Diabetologické centrum Karlovarské krajské nemocnice",
    hospital: "Karlovarská krajská nemocnice, Interní oddělení",
    city: "Karlovy Vary",
    providerIco: "26365804",
    evidence: "NRPZS: Karlovarská krajská nemocnice a.s.; místo Bezručova 1368/19h",
  },
  {
    slug: "diabetologicke-centrum-mestske-nemocnice-ostrava",
    group: "adult",
    name: "Diabetologické centrum Městské nemocnice Ostrava",
    hospital: "Městská nemocnice Ostrava, Interní oddělení",
    city: "Ostrava",
    providerIco: "00635162",
    evidence: "NRPZS: Městská nemocnice Ostrava, příspěvková organizace; místo Nemocniční 898/20a",
  },
  {
    slug: "nemocnice-pardubickeho-kraje-a-s",
    group: "adult",
    name: "Nemocnice Pardubického kraje, a.s.",
    hospital: "Nemocnice Pardubického kraje, a.s., Interní klinika",
    city: "Pardubice",
    providerIco: "27520536",
    evidence: "NRPZS: Nemocnice Pardubického kraje, a.s.; místo Kyjevská 44, Pardubice",
  },
  {
    slug: "fakultni-nemocnice-brno-bohunice",
    group: "adult",
    name: "Fakultní nemocnice Brno – Bohunice",
    hospital: "Fakultní nemocnice Brno, Interní hepatogastroenterologická klinika",
    city: "Brno",
    providerIco: "65269705",
    evidence: "NRPZS: Fakultní nemocnice Brno; místo Jihlavská 340/20",
  },
  {
    slug: "oblastni-nemocnice-mlada-boleslav",
    group: "adult",
    name: "Oblastní nemocnice Mladá Boleslav",
    hospital: "Oblastní nemocnice Mladá Boleslav, Interní oddělení",
    city: "Mladá Boleslav",
    providerIco: "27256456",
    evidence: "NRPZS: Oblastní nemocnice Mladá Boleslav, a.s.; místo tř. Václava Klementa 147/23",
  },
  {
    slug: "fakultni-nemocnice-brno-3",
    group: "adult",
    name: "Fakultní nemocnice Brno",
    hospital: "Fakultní nemocnice Brno, Diabetologické centrum",
    city: "Brno",
    providerIco: "65269705",
    evidence: "NRPZS: Fakultní nemocnice Brno; místo Jihlavská 340/20",
  },
  {
    slug: "centrum-diabetologie-ikem",
    group: "adult",
    name: "Centrum diabetologie IKEM",
    hospital: "Institut klinické a experimentální medicíny",
    city: "Praha",
    providerIco: "00023001",
    evidence: "NRPZS: Institut klinické a experimentální medicíny; místo Vídeňská 1958/9",
  },
  {
    slug: "vseobecna-fakultni-nemocnice-v-praze",
    group: "adult",
    name: "Všeobecná fakultní nemocnice v Praze",
    hospital: "Všeobecná fakultní nemocnice v Praze, III. interní klinika",
    city: "Praha",
    providerIco: "00064165",
    evidence: "NRPZS: Všeobecná fakultní nemocnice v Praze; místo U nemocnice, Praha 2",
  },
  {
    slug: "fakultni-nemocnice-kralovske-vinohrady",
    group: "adult",
    name: "Fakultní nemocnice Královské Vinohrady",
    hospital: "Fakultní nemocnice Královské Vinohrady, II. interní klinika",
    city: "Praha",
    providerIco: "00064173",
    evidence: "NRPZS: Fakultní nemocnice Královské Vinohrady; místo Šrobárova 1150/50",
  },
  {
    slug: "fakultni-nemocnice-motol-dospela-cast",
    group: "adult",
    name: "Diabetologické centrum FN Motol a Homolka, část pro dospělé",
    hospital: "Fakultní nemocnice Motol a Homolka, Interní klinika",
    city: "Praha",
    providerIco: "00064203",
    evidence: "NRPZS: Fakultní nemocnice Motol a Homolka; místo V úvalu 84/1",
  },
  {
    slug: "diabetologicke-centrum-fakultni-nemocnice-plzen-cast-pro-dospele",
    group: "adult",
    name: "Diabetologické centrum Fakultní nemocnice Plzeň, část pro dospělé",
    hospital: "Fakultní nemocnice Plzeň, I. interní klinika",
    city: "Plzeň",
    providerIco: "00669806",
    evidence: "NRPZS: Fakultní nemocnice Plzeň; místo alej Svobody 923/80",
  },
  {
    slug: "fakultni-nemocnice-hradec-kralove",
    group: "adult",
    name: "Fakultní nemocnice Hradec Králové",
    hospital: "Fakultní nemocnice Hradec Králové, Gerontometabolická klinika",
    city: "Hradec Králové",
    providerIco: "00179906",
    evidence: "NRPZS: Fakultní nemocnice Hradec Králové; místo Sokolská 581",
  },
  {
    slug: "nemocnice-v-ceskych-budejovicich",
    group: "adult",
    name: "Nemocnice v Českých Budějovicích",
    hospital: "Nemocnice České Budějovice, a.s., Interní oddělení",
    city: "České Budějovice",
    providerIco: "26068877",
    evidence: "NRPZS: Nemocnice České Budějovice, a.s.; místo B. Němcové 585/54",
  },
  {
    slug: "fakultni-nemocnice-u-sv-anny-brno",
    group: "adult",
    name: "Fakultní nemocnice U sv. Anny Brno",
    hospital: "Fakultní nemocnice u sv. Anny v Brně, II. interní klinika",
    city: "Brno",
    providerIco: "00159816",
    evidence: "NRPZS: Fakultní nemocnice u sv. Anny v Brně; místo Pekařská 664/53",
  },
  {
    slug: "fakultni-nemocnice-olomouc-cast-pro-dospele",
    group: "adult",
    name: "Fakultní nemocnice Olomouc, část pro dospělé",
    hospital: "Fakultní nemocnice Olomouc, III. interní klinika",
    city: "Olomouc",
    providerIco: "00098892",
    evidence:
      "NRPZS: Fakultní nemocnice Olomouc; místo Zdravotníků 248/7 (dříve I. P. Pavlova 6, adresa na webu ČDS)",
  },
  {
    slug: "krajska-nemocnice-t-bati-a-s-zlin",
    group: "adult",
    name: "Krajská nemocnice T. Bati a.s. Zlín",
    hospital: "Krajská nemocnice T. Bati, a. s., Interní klinika",
    city: "Zlín",
    providerIco: "27661989",
    evidence: "NRPZS: Krajská nemocnice T. Bati, a. s.; místo Havlíčkovo nábřeží 600",
  },
  {
    slug: "ustredni-vojenska-nemocnice-1-lf-uk-praha",
    group: "adult",
    name: "Ústřední vojenská nemocnice, 1. LF UK Praha",
    hospital: "Ústřední vojenská nemocnice, Interní klinika",
    city: "Praha",
    providerIco: "61383082",
    evidence:
      "NRPZS: Ústřední vojenská nemocnice - Vojenská fakultní nemocnice Praha; místo U vojenské nemocnice 1200/1",
  },
  {
    slug: "fakultni-nemocnice-motol-pediatricka-cast",
    group: "paediatric",
    name: "Fakultní nemocnice Motol, pediatrická část",
    hospital: "Fakultní nemocnice Motol a Homolka, II. dětská klinika",
    city: "Praha",
    providerIco: "00064203",
    evidence: "NRPZS: Fakultní nemocnice Motol a Homolka; místo V úvalu 84/1",
  },
  {
    slug: "fakultni-nemocnice-plzen-pediatricka-cast",
    group: "paediatric",
    name: "Fakultní nemocnice Plzeň, pediatrická část",
    hospital: "Fakultní nemocnice Plzeň, Dětská klinika",
    city: "Plzeň",
    providerIco: "00669806",
    evidence: "NRPZS: Fakultní nemocnice Plzeň; místo alej Svobody 923/80",
  },
  {
    slug: "fakultni-nemocnice-olomouc-pediatricka-cast",
    group: "paediatric",
    name: "Fakultní nemocnice Olomouc, pediatrická část",
    hospital: "Fakultní nemocnice Olomouc, Dětská klinika",
    city: "Olomouc",
    providerIco: "00098892",
    evidence: "NRPZS: Fakultní nemocnice Olomouc; místo Zdravotníků 248/7",
  },
  {
    slug: "fn-hradec-kralove-pediatricka-cast",
    group: "paediatric",
    name: "FN Hradec Králové, pediatrická část",
    hospital: "Fakultní nemocnice Hradec Králové, Dětská klinika",
    city: "Hradec Králové",
    providerIco: "00179906",
    evidence: "NRPZS: Fakultní nemocnice Hradec Králové; místo Sokolská 581",
  },
  {
    slug: "nemocnice-milosrdnych-bratri",
    group: "paediatric",
    name: "Nemocnice Milosrdných bratří",
    hospital: "Nemocnice Milosrdných bratří, pediatrická část",
    city: "Brno",
    providerIco: "48512478",
    evidence:
      "NRPZS: Nemocnice Milosrdných bratří, příspěvková organizace; místo Polní 553/3, Brno",
  },
  {
    slug: "detske-diabetologicke-centrum-usti-nad-labem",
    group: "paediatric",
    name: "Dětské diabetologické centrum Ústí nad Labem",
    hospital: "Masarykova nemocnice v Ústí nad Labem, Krajská zdravotní, a.s.",
    city: "Ústí nad Labem",
    providerIco: "25488627",
    evidence: "NRPZS: Krajská zdravotní, a.s.; místo Sociální péče 3316/12a, Ústí nad Labem",
  },
];

/** Distinct provider IČOs that run at least one ČDS centre (several centres share one provider). */
export const CDS_PROVIDER_ICOS: ReadonlySet<string> = new Set(
  CDS_CENTRES.map((c) => c.providerIco)
);
