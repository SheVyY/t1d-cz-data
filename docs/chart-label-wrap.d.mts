export const WRAP_LABEL_FN: string;
export function wrapLabelLines(text: unknown, maxChars: number): string | string[];
export function charsForWidth(widthPx: number, fontSize?: number): number;
export function wrapLabelExpr(existingExpr: unknown, maxChars: number): string;
export function registerWrapLabel(vega: unknown): boolean;
