export type ValueKind = string;
/** [path in the row, Czech heading, English heading, value kind] */
export type Column = readonly [string, string, string, ValueKind];
export type AnswerRow = Record<string, unknown>;

export interface Answer {
  rows: AnswerRow[];
  topics: Record<string, unknown>[];
  total: number;
  gaps: Record<string, unknown>[];
  caveats: string[];
  dataset: string;
  pageUrl: string | null;
  generatedAt: string;
  officialSources: { name: string; url: string | null; downloaded: string }[];
  citation: string;
}

export function safeUrl(value: unknown): string | null;
export function readAnswer(content: unknown): Answer;
export function valueAt(row: AnswerRow, path: string): unknown;
export function genericColumns(rows: AnswerRow[]): Column[];
export function isNumericKind(kind: ValueKind): boolean;
export function formatValue(value: unknown, kind: ValueKind, isEn: boolean): string;
