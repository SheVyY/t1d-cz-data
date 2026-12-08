// SÚKL eRecept `OKRES_KOD` (ČSÚ okres code, 77 values) to LAU1 and kraj (#236).
// The code prefix is NOT the kraj (e.g. 3304 Pelhřimov is Vysočina), so every code is listed.
// Names are verified against `districtName` while reading the data, not here.
import { districtName } from "./districts.ts";

export const OKRES_TO_LAU1: Readonly<Record<string, string>> = {
  "3100": "CZ0100",
  "3201": "CZ0201",
  "3202": "CZ0202",
  "3203": "CZ0203",
  "3204": "CZ0204",
  "3205": "CZ0205",
  "3206": "CZ0206",
  "3207": "CZ0207",
  "3208": "CZ0208",
  "3209": "CZ0209",
  "3210": "CZ020A",
  "3211": "CZ020B",
  "3212": "CZ020C",
  "3301": "CZ0311",
  "3302": "CZ0312",
  "3303": "CZ0313",
  "3304": "CZ0633",
  "3305": "CZ0314",
  "3306": "CZ0315",
  "3307": "CZ0316",
  "3308": "CZ0317",
  "3401": "CZ0321",
  "3402": "CZ0411",
  "3403": "CZ0412",
  "3404": "CZ0322",
  "3405": "CZ0323",
  "3406": "CZ0324",
  "3407": "CZ0325",
  "3408": "CZ0326",
  "3409": "CZ0413",
  "3410": "CZ0327",
  "3501": "CZ0511",
  "3502": "CZ0421",
  "3503": "CZ0422",
  "3504": "CZ0512",
  "3505": "CZ0513",
  "3506": "CZ0423",
  "3507": "CZ0424",
  "3508": "CZ0425",
  "3509": "CZ0426",
  "3510": "CZ0427",
  "3601": "CZ0631",
  "3602": "CZ0521",
  "3603": "CZ0531",
  "3604": "CZ0522",
  "3605": "CZ0523",
  "3606": "CZ0532",
  "3607": "CZ0524",
  "3608": "CZ0514",
  "3609": "CZ0533",
  "3610": "CZ0525",
  "3611": "CZ0534",
  "3701": "CZ0641",
  "3702": "CZ0642",
  "3703": "CZ0643",
  "3704": "CZ0644",
  "3705": "CZ0724",
  "3706": "CZ0645",
  "3707": "CZ0632",
  "3708": "CZ0721",
  "3709": "CZ0713",
  "3710": "CZ0634",
  "3711": "CZ0722",
  "3712": "CZ0646",
  "3713": "CZ0647",
  "3714": "CZ0635",
  "3801": "CZ0801",
  "3802": "CZ0802",
  "3803": "CZ0803",
  "3804": "CZ0804",
  "3805": "CZ0712",
  "3806": "CZ0805",
  "3807": "CZ0806",
  "3808": "CZ0714",
  "3809": "CZ0715",
  "3810": "CZ0723",
  "3811": "CZ0711",
};

/** Kraj code (CZ010 ... CZ080) of a ČSÚ okres code; `null` for an empty code, throws on unknown. */
export function okresToRegion(code: string): string | null {
  const clean = code.trim();
  if (clean === "") return null;
  const lau = OKRES_TO_LAU1[clean];
  if (!lau) throw new Error(`Neznámý kód okresu v eReceptu: ${clean}`);
  return lau.slice(0, 5);
}

export function okresToLau1(code: string): string {
  const lau = OKRES_TO_LAU1[code.trim()];
  if (!lau) throw new Error(`Neznámý kód okresu v eReceptu: ${code}`);
  return lau;
}

/** Praha districts arrive as "Praha 1" ... "Praha 10" or the city name; others match exactly. */
export function okresNameMatches(code: string, name: string): boolean {
  const lau = okresToLau1(code);
  if (lau === "CZ0100") return /^(Praha|Hlavní město Praha)/.test(name.trim());
  return name.trim() === districtName(lau);
}
