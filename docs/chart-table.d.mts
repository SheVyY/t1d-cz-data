export type WebTable = { columns: string[]; numeric: boolean[]; rows: string[][]; panels?: true };
export function webTableUrl(csvHref: string): string;
export function renderWebTable(data: WebTable, opts: { caption: string; isEn?: boolean }): any;
export function initChartTables(
  root: any,
  opts?: {
    isEn?: boolean;
    fetchJson?: (url: string) => Promise<WebTable>;
    onChartShown?: (stage: any) => void;
  }
): void;
