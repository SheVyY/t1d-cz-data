// Breaks long chart labels into lines instead of cutting them with "…".
// Registered as a Vega expression function so it also works in CSP-safe AST mode (vega-interpreter).

export const WRAP_LABEL_FN = "wrapLabel";
// Average glyph width of the UI font at 11px, used to turn a pixel budget into characters.
const AVG_CHAR_PX_AT_11 = 6.2;

// Typesetting glue: "n = 754" never splits around a lone sign, and a one-letter
// Czech preposition ("v", "s", "k"…) never ends a line.
const LONE_SIGN = /^[=×+–<>≤≥]$/;
const ONE_LETTER = /^\(?\p{L}$/u;

/** @param {string} str */
function gluedWords(str) {
  const words = [];
  let joinNext = false;
  for (const token of str.split(/\s+/).filter(Boolean)) {
    const sign = LONE_SIGN.test(token);
    if (words.length && (joinNext || sign)) words[words.length - 1] += ` ${token}`;
    else words.push(token);
    joinNext = sign || ONE_LETTER.test(token);
  }
  return words;
}

/**
 * Splits text at spaces into lines of at most maxChars. A single word longer than maxChars
 * stays whole on its own line (never cut). Returns the original string when it fits on one line.
 * @param {unknown} text
 * @param {number} maxChars
 * @returns {string | string[]}
 */
export function wrapLabelLines(text, maxChars) {
  if (text === null || text === undefined) return "";
  const str = String(text);
  const limit = Math.max(4, Math.floor(Number(maxChars) || 0));
  if (str.length <= limit) return str;
  const lines = [];
  let cur = "";
  for (const word of gluedWords(str)) {
    if (!cur) cur = word;
    else if (cur.length + 1 + word.length <= limit) cur = `${cur} ${word}`;
    else {
      lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  return lines.length > 1 ? lines : str;
}

/**
 * How many characters fit into a pixel width at a given font size.
 * @param {number} widthPx
 * @param {number} [fontSize]
 */
export function charsForWidth(widthPx, fontSize = 11) {
  const px = AVG_CHAR_PX_AT_11 * (fontSize / 11);
  return Math.max(8, Math.floor(widthPx / px));
}

/**
 * Builds a labelExpr that wraps the label, keeping any labelExpr the spec already had.
 * @param {unknown} existingExpr
 * @param {number} maxChars
 */
export function wrapLabelExpr(existingExpr, maxChars) {
  const inner =
    typeof existingExpr === "string" && existingExpr.trim() ? `(${existingExpr})` : "datum.label";
  return `${WRAP_LABEL_FN}(${inner}, ${Math.max(4, Math.floor(maxChars))})`;
}

/**
 * Registers wrapLabel with Vega once. Safe to call repeatedly or without Vega loaded.
 * @param {{ expressionFunction?: Function } | undefined} vega
 */
export function registerWrapLabel(vega) {
  if (!vega || typeof vega.expressionFunction !== "function") return false;
  vega.expressionFunction(WRAP_LABEL_FN, wrapLabelLines);
  return true;
}
