// The measured fallback faces in docs/styles.css: which local font stands in for which web font
// weight. Shared by `pnpm fonts:fit` (measures them) and the font test (checks styles.css matches).

/** Ascent and descent of the web fonts in % of the em (hhea, the numbers Capsize reads). */
export const WEB_METRICS = {
  Newsreader: { ascent: 73.5, descent: 26.5 },
  Geist: { ascent: 100.5, descent: 29.5 },
} as const;

export type FitFace = {
  family: string;
  web: keyof typeof WEB_METRICS;
  /** Web font weights this face stands in for, as getComputedStyle reports them. */
  weights: string[];
  /** font-weight descriptor of the face; a range stops the browser from faking a bold. */
  cssWeight: string;
  src: string[];
};

// Arial Bold for 600 and 700: Arial at 400 scaled up would be too thin and wrap differently.
// Linux and ChromeOS have no Arial, Georgia or Times New Roman. Liberation and Arimo/Tinos are built
// to the same widths as Arial and Times New Roman, so the numbers measured on those fit them too.
const SANS = ["Arial", "ArialMT", "Liberation Sans", "LiberationSans", "Arimo", "Arimo-Regular"];
const SANS_BOLD = [
  "Arial Bold",
  "Arial-BoldMT",
  "Liberation Sans Bold",
  "LiberationSans-Bold",
  "Arimo Bold",
  "Arimo-Bold",
];

export const FIT_FACES: FitFace[] = [
  {
    family: "Newsreader Fallback: Georgia",
    web: "Newsreader",
    weights: ["400", "500", "600", "700"],
    cssWeight: "400 700",
    src: ["Georgia"],
  },
  {
    family: "Newsreader Fallback: Times",
    web: "Newsreader",
    weights: ["400", "500", "600", "700"],
    cssWeight: "400 700",
    src: [
      "Times New Roman",
      "TimesNewRomanPSMT",
      "Liberation Serif",
      "LiberationSerif",
      "Tinos",
      "Tinos-Regular",
    ],
  },
  ...(["400", "500"] as const).map((w) => ({
    family: "Geist Fallback: Arial",
    web: "Geist" as const,
    weights: [w],
    cssWeight: w,
    src: SANS,
  })),
  ...(["600", "700"] as const).map((w) => ({
    family: "Geist Fallback: Arial",
    web: "Geist" as const,
    weights: [w],
    cssWeight: w,
    src: SANS_BOLD,
  })),
];
