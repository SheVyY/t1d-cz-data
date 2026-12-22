// Hand-checked, dated reference codelist of the four specialised care networks maintained by the
// Czech Diabetes Society (ČDS ČLS JEP) on diab.cz, plus NRPZS site_id mapping for the 26
// ČDS Diabetes Centres in src/cds-centres.ts. Natural-person names, academic titles, and e-mail
// addresses are intentionally never stored here; provider IČOs stay in code only.

import { CDS_LIST_VERIFIED_AT } from "./cds-centres.ts";

export const CDS_NETWORKS_VERIFIED_AT = CDS_LIST_VERIFIED_AT;

export type CdsSpecializedNetworkId = "podiatry" | "education" | "psychology" | "nutrition";
export type CdsPageId = "centres" | CdsSpecializedNetworkId;

export type CdsPageSpec = {
  readonly id: CdsPageId;
  readonly url: string;
  readonly expectedCardCount: number;
  readonly verifiedAt: string;
  readonly labelCs: string;
};

/** Official ČDS workplace directories on diab.cz checked by `pnpm verify:sources`. */
export const CDS_NETWORK_PAGES: readonly CdsPageSpec[] = [
  {
    id: "centres",
    url: "https://www.diab.cz/diabetologicka-centra/",
    expectedCardCount: 26,
    verifiedAt: CDS_NETWORKS_VERIFIED_AT,
    labelCs: "Diabetologická centra ČDS (20 dospělých + 6 dětských VSPC)",
  },
  {
    id: "podiatry",
    url: "https://www.diab.cz/sekce-cds/podiatrie/podiatricke-ambulance/",
    expectedCardCount: 45,
    verifiedAt: CDS_NETWORKS_VERIFIED_AT,
    labelCs: "Podiatrické ambulance ČDS",
  },
  {
    id: "education",
    url: "https://www.diab.cz/edukacni-pracoviste/",
    expectedCardCount: 48,
    verifiedAt: CDS_NETWORKS_VERIFIED_AT,
    labelCs: "Edukační pracoviště ČDS",
  },
  {
    id: "psychology",
    url: "https://www.diab.cz/sekce-cds/psychologie/seznam-pevnych-bodu/",
    expectedCardCount: 30,
    verifiedAt: CDS_NETWORKS_VERIFIED_AT,
    labelCs: "Psychologické pevné body ČDS",
  },
  {
    id: "nutrition",
    url: "https://www.diab.cz/nutricni-pece-v-diabetologii/",
    expectedCardCount: 11,
    verifiedAt: CDS_NETWORKS_VERIFIED_AT,
    labelCs: "Rozšířené diabetologické ambulance s nutričním terapeutem (ČDS a VZP ČR)",
  },
];

/** Exact NRPZS (`NR-01-06`) `[siteId, regionCode, districtCode]` for each slug in `CDS_CENTRES`. */
export const CDS_CENTRE_SITE_MAP: Readonly<
  Record<string, readonly [siteId: string, regionCode: string, districtCode: string]>
> = {
  "nemocnice-jihlava-3": ["154093", "CZ063", "CZ0632"],
  "masarykova-nemocnice-v-usti-nad-labem-o-z-krajska-zdravotni-a-s": ["98638", "CZ042", "CZ0427"],
  "krajska-nemocnice-liberec-a-s": ["136640", "CZ051", "CZ0513"],
  "fakultni-nemocnice-ostrava": ["49754", "CZ080", "CZ0806"],
  "diabetologicke-centrum-karlovarske-krajske-nemocnice": ["135525", "CZ041", "CZ0412"],
  "diabetologicke-centrum-mestske-nemocnice-ostrava": ["47909", "CZ080", "CZ0806"],
  "nemocnice-pardubickeho-kraje-a-s": ["143517", "CZ053", "CZ0532"],
  "oblastni-nemocnice-mlada-boleslav": ["147975", "CZ020", "CZ0207"],
  "fakultni-nemocnice-brno-3": ["207238", "CZ064", "CZ0642"],
  "centrum-diabetologie-ikem": ["121971", "CZ010", "CZ0100"],
  "vseobecna-fakultni-nemocnice-v-praze": ["122644", "CZ010", "CZ0100"],
  "fakultni-nemocnice-kralovske-vinohrady": ["122794", "CZ010", "CZ0100"],
  "fakultni-nemocnice-motol-dospela-cast": ["123277", "CZ010", "CZ0100"],
  "diabetologicke-centrum-fakultni-nemocnice-plzen-cast-pro-dospele": ["164961", "CZ032", "CZ0323"],
  "fakultni-nemocnice-hradec-kralove": ["134617", "CZ052", "CZ0521"],
  "nemocnice-v-ceskych-budejovicich": ["124907", "CZ031", "CZ0311"],
  "fakultni-nemocnice-u-sv-anny-brno": ["132336", "CZ064", "CZ0642"],
  "fakultni-nemocnice-olomouc-cast-pro-dospele": ["141632", "CZ071", "CZ0712"],
  "krajska-nemocnice-t-bati-a-s-zlin": ["156741", "CZ072", "CZ0724"],
  "ustredni-vojenska-nemocnice-1-lf-uk-praha": ["82558", "CZ010", "CZ0100"],
  "fakultni-nemocnice-motol-pediatricka-cast": ["123277", "CZ010", "CZ0100"],
  "fakultni-nemocnice-plzen-pediatricka-cast": ["164961", "CZ032", "CZ0323"],
  "fakultni-nemocnice-olomouc-pediatricka-cast": ["141632", "CZ071", "CZ0712"],
  "fn-hradec-kralove-pediatricka-cast": ["134617", "CZ052", "CZ0521"],
  "nemocnice-milosrdnych-bratri": ["129946", "CZ064", "CZ0642"],
  "detske-diabetologicke-centrum-usti-nad-labem": ["98638", "CZ042", "CZ0427"],
};

/**
 * Compact pipe-encoded record per card on the 4 specialised ČDS pages:
 * `"id|network|regionCode|districtCode|nrpzsSiteId|providerIco|flags|duplicateOf"`
 * where `flags` contains `I` (institutional NRPZS legal entity) and/or `P` (paediatric).
 */
export const CDS_SPECIALIZED_RECORDS: readonly string[] = [
  // 1. Podiatry (45 cards)
  "pod-01|podiatry|CZ080|CZ0805|208547|01974505|I|",
  "pod-02|podiatry|CZ031|CZ0311|246589|21683956|I|",
  "pod-03|podiatry|CZ010|CZ0100|193754|27140555|I|",
  "pod-04|podiatry|CZ064|CZ0642|207238|65269705|I|",
  "pod-05|podiatry|CZ072|CZ0724|156741|27661989|I|",
  "pod-06|podiatry|CZ010|CZ0100|82558|61383082|I|",
  "pod-07|podiatry|CZ010|CZ0100|122644|00064165|I|",
  "pod-08|podiatry|CZ010|CZ0100|121971|00023001|I|",
  "pod-09|podiatry|CZ010|CZ0100|119448|27389936|I|",
  "pod-10|podiatry|CZ051|CZ0513|136640|27283933|I|",
  "pod-11|podiatry|CZ041|CZ0412|135525|26365804|I|",
  "pod-12|podiatry|CZ063|CZ0631|154744|28826060|I|",
  "pod-13|podiatry|CZ063|CZ0632|154093|00090638|I|",
  "pod-14|podiatry|CZ052|CZ0521|134617|00179906|I|",
  "pod-15|podiatry|CZ031|CZ0311|124907|26068877|I|",
  "pod-16|podiatry|CZ064|CZ0642|132336|00159816|I|",
  "pod-17|podiatry|CZ072|CZ0724|155815|49157892|-|",
  "pod-18|podiatry|CZ042|CZ0427|98638|25488627|I|",
  "pod-19|podiatry|CZ080|CZ0802|160513|27785084|I|",
  "pod-20|podiatry|CZ052|CZ0525|133078|26000237|I|",
  "pod-21|podiatry|CZ032|CZ0322|239850|11856815|I|",
  "pod-22|podiatry|CZ031|CZ0317|225317|08510792|I|",
  "pod-23|podiatry|CZ020|CZ020B|147749|27085031|I|",
  "pod-24|podiatry|CZ010|CZ0100|123277|00064203|I|",
  "pod-25|podiatry|CZ010|CZ0100|123277|00064203|I|",
  "pod-26|podiatry|CZ010|CZ0100|122794|00064173|I|",
  "pod-27|podiatry|CZ010|CZ0100|207179|25755021|I|",
  "pod-28|podiatry|CZ032|CZ0323|164960|00669806|I|",
  "pod-29|podiatry|CZ032|CZ0323|164961|00669806|I|",
  "pod-30|podiatry|CZ053|CZ0532|143517|27520536|I|",
  "pod-31|podiatry|CZ080|CZ0806|81759|60793201|I|",
  "pod-32|podiatry|CZ080|CZ0806|47909|00635162|I|",
  "pod-33|podiatry|CZ080|CZ0806|49754|00843989|I|",
  "pod-34|podiatry|CZ080|CZ0806|242389|02102455|-|",
  "pod-35|podiatry|CZ071|CZ0712|141632|00098892|I|",
  "pod-36|podiatry|CZ020|CZ0207|146984|47540265|-|",
  "pod-37|podiatry|CZ020|CZ0207|147975|27256456|I|",
  "pod-38|podiatry|CZ053|CZ0533|191909|27520536|I|",
  "pod-39|podiatry|CZ051|CZ0514|207144|05421888|I|",
  "pod-40|podiatry|CZ020|CZ0202|147664|27872963|I|",
  "pod-41|podiatry|CZ064|CZ0645|129882|29299641|I|",
  "pod-42|podiatry|CZ063|CZ0631|153415|46485155|-|",
  "pod-43|podiatry|CZ080|CZ0802|160541|00534188|I|",
  "pod-44|podiatry|CZ031|CZ0311|124907|26068877|I|",
  "pod-45|podiatry|CZ064|CZ0644|131924|00390780|I|",

  // 2. Education (48 cards; edu-31 duplicates edu-03, edu-48 duplicates edu-33 -> 46 distinct workplaces)
  "edu-01|education|CZ010|CZ0100|123277|00064203|I|",
  "edu-02|education|CZ071|CZ0715|246808|08999970|IP|",
  "edu-03|education|CZ063|CZ0632|154093|00090638|I|",
  "edu-04|education|CZ010|CZ0100|223234|06001271|I|",
  "edu-05|education|CZ064|CZ0642|132336|00159816|I|",
  "edu-06|education|CZ064|CZ0643|131604|49127241|-|",
  "edu-07|education|CZ063|CZ0631|154744|28826060|I|",
  "edu-08|education|CZ063|CZ0634|154061|00839396|I|",
  "edu-09|education|CZ031|CZ0311|224467|07566751|I|",
  "edu-10|education|CZ010|CZ0100|123277|00064203|I|",
  "edu-11|education|CZ020|CZ020B|147749|27085031|I|",
  "edu-12|education|CZ032|CZ0323|164961|00669806|I|",
  "edu-13|education|CZ064|CZ0647|130075|00092584|I|",
  "edu-14|education|CZ072|CZ0724|156741|27661989|I|",
  "edu-15|education|CZ042|CZ0427|98638|25488627|I|",
  "edu-16|education|CZ053|CZ0532|241802|28827431|I|",
  "edu-17|education|CZ080|CZ0802|160541|00534188|I|",
  "edu-18|education|CZ080|CZ0805|67013|47813750|I|",
  "edu-19|education|CZ080|CZ0806|226045|27767761|-|",
  "edu-20|education|CZ080|CZ0806|97671|27775445|-|",
  "edu-21|education|CZ080|CZ0806|47909|00635162|I|",
  "edu-22|education|CZ071|CZ0712|141632|00098892|I|",
  "edu-23|education|CZ071|CZ0712|141632|00098892|IP|",
  "edu-24|education|CZ080|CZ0801|||-|",
  "edu-25|education|CZ052|CZ0523|191425|27485820|I|",
  "edu-26|education|CZ010|CZ0100|119448|27389936|I|",
  "edu-27|education|CZ051|CZ0513|136640|27283933|I|",
  "edu-28|education|CZ041|CZ0412|135525|26365804|I|",
  "edu-29|education|CZ052|CZ0521|134578|28855221|I|",
  "edu-30|education|CZ063|CZ0631|153938|00179540|I|",
  "edu-31|education|CZ063|CZ0632|154093|00090638|I|edu-03",
  "edu-32|education|CZ010|CZ0100|223240|27194051|I|",
  "edu-33|education|CZ031|CZ0311|246589|21683956|I|",
  "edu-34|education|CZ031|CZ0311|124907|26068877|I|",
  "edu-35|education|CZ010|CZ0100|205279|00064165|I|",
  "edu-36|education|CZ010|CZ0100|82558|61383082|I|",
  "edu-37|education|CZ053|CZ0531|142474|43501044|-|",
  "edu-38|education|CZ010|CZ0100|121971|00023001|I|",
  "edu-39|education|CZ010|CZ0100|122794|00064173|I|",
  "edu-40|education|CZ010|CZ0100|209928|01918028|I|",
  "edu-41|education|CZ052|CZ0521|134617|00179906|I|",
  "edu-42|education|CZ064|CZ0642|207238|65269705|I|",
  "edu-43|education|CZ064|CZ0642|129946|48512478|IP|",
  "edu-44|education|CZ053|CZ0532|143517|27520536|I|",
  "edu-45|education|CZ071|CZ0713|140919|27797660|I|",
  "edu-46|education|CZ010|CZ0100|121119|00023761|I|",
  "edu-47|education|CZ032|CZ0323|164961|00669806|IP|",
  "edu-48|education|CZ031|CZ0311|246589|21683956|I|edu-33",

  // 3. Psychology (30 cards; psy-25 duplicates psy-08 -> 29 distinct workplaces, 7 paediatric)
  "psy-01|psychology|CZ052|CZ0521|||-|",
  "psy-02|psychology|CZ071|CZ0712|140729|25903659|I|",
  "psy-03|psychology|CZ052|CZ0521|||-|",
  "psy-04|psychology|CZ080|CZ0806|49754|00843989|I|",
  "psy-05|psychology|CZ071|CZ0712|141632|00098892|IP|",
  "psy-06|psychology|CZ071|CZ0712|141632|00098892|I|",
  "psy-07|psychology|CZ072|CZ0724|156741|27661989|I|",
  "psy-08|psychology|CZ042|CZ0427|98638|25488627|IP|",
  "psy-09|psychology|CZ032|CZ0323|164961|00669806|IP|",
  "psy-10|psychology|CZ032|CZ0323|164961|00669806|I|",
  "psy-11|psychology|CZ010|CZ0100|122794|00064173|IP|",
  "psy-12|psychology|CZ010|CZ0100|123277|00064203|IP|",
  "psy-13|psychology|CZ010|CZ0100|122644|00064165|I|",
  "psy-14|psychology|CZ010|CZ0100|121971|00023001|I|",
  "psy-15|psychology|CZ080|CZ0806|49754|00843989|IP|",
  "psy-16|psychology|CZ080|CZ0806|47909|00635162|I|",
  "psy-17|psychology|CZ064|CZ0642|241262|29288223|I|",
  "psy-18|psychology|CZ064|CZ0642|||-|",
  "psy-19|psychology|CZ064|CZ0642|||-|",
  "psy-20|psychology|CZ063|CZ0632|242702|17491754|I|",
  "psy-21|psychology|CZ063|CZ0632|154093|00090638|I|",
  "psy-22|psychology|CZ052|CZ0522|132911|44479123|-|",
  "psy-23|psychology|CZ052|CZ0525|134644|28860861|I|",
  "psy-24|psychology|CZ051|CZ0513|244649|19532644|I|",
  "psy-25|psychology|CZ042|CZ0427|98638|25488627|IP|psy-08",
  "psy-26|psychology|CZ032|CZ0323|165051|02377063|IP|",
  "psy-27|psychology|CZ020|CZ0204|242165|14340500|I|",
  "psy-28|psychology|CZ010|CZ0100|121971|00023001|I|",
  "psy-29|psychology|CZ010|CZ0100|209812|24788902|I|",
  "psy-30|psychology|CZ020|CZ020B|147749|27085031|I|",

  // 4. Nutrition (11 cards)
  "nut-01|nutrition|CZ010|CZ0100|211405|27407110|I|",
  "nut-02|nutrition|CZ010|CZ0100|120130|29411921|I|",
  "nut-03|nutrition|CZ010|CZ0100|119448|27389936|I|",
  "nut-04|nutrition|CZ020|CZ020B|192947|27389936|I|",
  "nut-05|nutrition|CZ052|CZ0524|262371|01942441|I|",
  "nut-06|nutrition|CZ052|CZ0521|134578|28855221|I|",
  "nut-07|nutrition|CZ031|CZ0311|224467|07566751|I|",
  "nut-08|nutrition|CZ010|CZ0100|223240|27194051|I|",
  "nut-09|nutrition|CZ010|CZ0100|205814|27194051|I|",
  "nut-10|nutrition|CZ063|CZ0631|154744|28826060|I|",
  "nut-11|nutrition|CZ053|CZ0531|144273|02443198|I|",
];
