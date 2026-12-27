// Two small helpers of the MCP page: building an element and copying text.
import { TEXTS } from "./mcp-texts.mjs";

/** Text always goes in as text, never as HTML, because part of it comes from the server. */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === false) continue;
    if (name in node && name !== "list") node[name] = value;
    else node.setAttribute(name, value === true ? "" : value);
  }
  node.append(...children.filter((child) => child !== null && child !== undefined));
  return node;
}

export async function copyText(button, text, isEn, announceStatus) {
  button.dataset.label ??= button.textContent;
  let message = TEXTS.copied;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    message = TEXTS.copyFailed;
  }
  button.textContent = message[isEn ? 1 : 0];
  announceStatus(button.textContent);
  setTimeout(() => {
    button.textContent = button.dataset.label;
  }, 1800);
}
