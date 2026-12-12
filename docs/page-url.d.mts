export function translateSearchParamsForLang(search: string, targetLang: "cs" | "en"): string;
export function localizeLangSwitchHref(
  rawHref: string | null,
  currentSearch: string,
  targetLang: string | null
): string | null;
export function syncLangSwitchLinks(root?: any, search?: string): void;
export function relinkSvgPaintRefs(root?: any): void;
export function replacePageUrl(mutate: (params: URLSearchParams) => void): void;
