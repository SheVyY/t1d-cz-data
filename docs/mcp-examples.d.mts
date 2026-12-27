import type { Column } from "./mcp-answer.mjs";

export type Pair = readonly [string, string];

export interface Question {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  cs: string;
  en: string;
  csScope: string;
  enScope: string;
  columns?: Column[];
}

export const QUESTIONS: Question[];
export const TOOL_TEXTS: Record<string, Pair>;
export const PARAM_TEXTS: Record<string, Pair>;
export const VALUE_TEXTS: Record<string, Record<string, Pair>>;
