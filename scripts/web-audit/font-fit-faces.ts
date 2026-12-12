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
export const FIT_FACES: FitFace[] = [
  {
    family: "Newsreader Fallback: Georgia",
    web: "Newsreader",
    weights: ["400", "500", "600", "700"],
    cssWeight: "400 700",
    src: ["Georgia"],
  },
  ...(["400", "500"] as const).map((w) => ({
    family: "Geist Fallback: Arial",
    web: "Geist" as const,
    weights: [w],
    cssWeight: w,
    src: ["Arial", "ArialMT"],
  })),
  ...(["600", "700"] as const).map((w) => ({
    family: "Geist Fallback: Arial",
    web: "Geist" as const,
    weights: [w],
    cssWeight: w,
    src: ["Arial Bold", "Arial-BoldMT"],
  })),
];
