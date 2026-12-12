export type PrintChromeText = {
  readonly brand: string;
  readonly tagline: string;
  readonly license: string;
  readonly printed: string;
  readonly pageLabel: string;
  readonly dateLocale: string;
  readonly dateOptions: Intl.DateTimeFormatOptions;
};
export const PRINT_CHROME_TEXT: { readonly cs: PrintChromeText; readonly en: PrintChromeText };
export function collapseText(value: unknown): string;
export function cssString(value: unknown): string;
export function displayUrl(url: unknown): string;
export function buildPrintChrome(input: {
  lang?: string;
  title?: string;
  url?: string;
  printedAt?: Date;
}): Record<string, string>;
export function initPrintChrome(doc?: any, win?: any): void;
