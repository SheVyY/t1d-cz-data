export interface FormField {
  name: string;
  type: string;
  options: unknown[];
  min?: number;
  max?: number;
  required: boolean;
  shown: boolean;
  value: unknown;
}

export function formFields(schema: unknown, args?: Record<string, unknown>): FormField[];
export function readArguments(
  fields: readonly Pick<FormField, "name" | "type">[],
  values: Record<string, unknown>
): { args: Record<string, unknown>; badField?: undefined } | { badField: string; args?: undefined };
