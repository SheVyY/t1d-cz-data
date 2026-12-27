// Reads the tool's own input schema, so a new parameter on the server appears on the page by itself.

/** Used parameters first, the rest for "more parameters". */
export function formFields(schema, args = {}) {
  const required = new Set(schema?.required ?? []);
  return Object.entries(schema?.properties ?? {}).map(([name, rule]) => ({
    name,
    type: rule.enum ? "choice" : (rule.type ?? "string"),
    options: rule.enum ?? [],
    min: rule.minimum,
    max: rule.maximum,
    required: required.has(name),
    shown: required.has(name) || name in args,
    value: name in args ? args[name] : undefined,
  }));
}

/** Text from the form back to arguments. Returns the name of the field that cannot be read. */
export function readArguments(fields, values) {
  const args = {};
  for (const { name, type } of fields) {
    const text = String(values[name] ?? "").trim();
    if (text === "") continue;
    if (type === "integer" || type === "number") {
      const number = Number(text);
      if (!Number.isFinite(number)) return { badField: name };
      args[name] = number;
    } else if (type === "boolean") args[name] = text === "true";
    else if (type === "object") {
      try {
        args[name] = JSON.parse(text);
      } catch {
        return { badField: name };
      }
    } else args[name] = text;
  }
  return { args };
}
