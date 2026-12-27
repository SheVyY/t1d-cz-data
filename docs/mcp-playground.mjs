// The MCP page: pick a question, see the request that goes to the server and what comes back.
// Nothing here writes sentences about the data. That is the assistant's job and the page says so.
import { createAnswerView } from "./mcp-answer-view.mjs";
import { readAnswer } from "./mcp-answer.mjs";
import { buildMessage, curlCommand, sendMessage } from "./mcp-client.mjs";
import { copyText, el } from "./mcp-dom.mjs";
import { PARAM_TEXTS, QUESTIONS, TOOL_TEXTS } from "./mcp-examples.mjs";
import { formFields, readArguments } from "./mcp-form.mjs";
import { TEXTS } from "./mcp-texts.mjs";

const OWN = "own";
const MAX_TABLE_ROWS = 20;

export function initMcpPlayground({ isEn, announceStatus }) {
  initCopyButtons({ isEn, announceStatus });
  const root = document.getElementById("mcp-playground");
  if (!root) return;

  const pick = (pair) => pair[isEn ? 1 : 0];
  const t = (key) => pick(TEXTS[key]);
  const part = (name) => root.querySelector(`[data-mcp="${name}"]`);
  const ui = Object.fromEntries(
    [
      "rail",
      "select",
      "question",
      "scope",
      "tool",
      "form",
      "status",
      "answer",
      "request",
      "response",
    ].map((name) => [name, part(name)])
  );

  const answerNodes = createAnswerView({ isEn, announceStatus });
  let tools = new Map();
  let current = QUESTIONS[0];
  let ownTool = "t1d_search_vzp_devices";
  let fields = [];
  let lastRun = 0;

  const choices = [...QUESTIONS.map((q) => [q.id, isEn ? q.en : q.cs]), [OWN, t("own")]];
  for (const [id, label] of choices) {
    ui.rail.append(
      el(
        "button",
        { type: "button", className: "district-rail-item mcp-question", value: id },
        el("span", { className: "district-rail-name", textContent: label })
      )
    );
    ui.select.append(el("option", { value: id, textContent: label }));
  }
  ui.rail.addEventListener("click", (event) => {
    const button = event.target.closest(".mcp-question");
    if (button) choose(button.value);
  });
  ui.select.addEventListener("change", () => choose(ui.select.value));
  ui.form.addEventListener("submit", (event) => {
    event.preventDefault();
    run();
  });

  function choose(id) {
    current = QUESTIONS.find((q) => q.id === id) ?? { id: OWN, args: {} };
    draw();
    // An own query waits for the button: its fields are still empty.
    if (current.id !== OWN) run();
    else showIdle();
  }

  const toolName = () => current.tool ?? ownTool;

  function draw() {
    for (const button of ui.rail.children) {
      if (button.value === current.id) button.setAttribute("aria-current", "true");
      else button.removeAttribute("aria-current");
    }
    ui.select.value = current.id;
    ui.question.textContent = current.id === OWN ? t("own") : isEn ? current.en : current.cs;
    ui.scope.textContent =
      current.id === OWN ? t("ownScope") : isEn ? current.enScope : current.csScope;
    ui.tool.replaceChildren(
      el("code", { textContent: toolName() }),
      ` ${pick(TOOL_TEXTS[toolName()])}`
    );
    drawForm();
  }

  function drawForm() {
    const schema = tools.get(toolName())?.inputSchema ?? schemaFromArgs(current.args);
    fields = formFields(schema, current.args);
    const send = el("button", { type: "submit", className: "btn-primary", textContent: t("send") });
    const shown = fields.filter((field) => field.shown).map(fieldRow);
    const hidden = fields.filter((field) => !field.shown).map(fieldRow);
    ui.form.replaceChildren(
      ...(current.id === OWN ? [toolPicker()] : []),
      ...shown,
      ...(hidden.length > 0 && shown.length > 0
        ? [
            el(
              "details",
              { className: "mcp-more" },
              el("summary", { textContent: t("more") }),
              el("div", { className: "mcp-fields" }, ...hidden)
            ),
          ]
        : hidden),
      send
    );
  }

  function toolPicker() {
    const select = el("select", { className: "filter-select", id: "mcp-tool" });
    for (const [name, label] of Object.entries(TOOL_TEXTS)) {
      select.append(el("option", { value: name, textContent: pick(label) }));
    }
    select.value = ownTool;
    select.addEventListener("change", () => {
      ownTool = select.value;
      draw();
      showIdle();
      document.getElementById("mcp-tool")?.focus();
    });
    return el(
      "p",
      { className: "mcp-field" },
      el("label", { htmlFor: "mcp-tool", textContent: t("tool") }),
      select
    );
  }

  function fieldRow(field) {
    const id = `mcp-arg-${field.name}`;
    const label = PARAM_TEXTS[field.name] ? pick(PARAM_TEXTS[field.name]) : field.name;
    let control;
    if (field.type === "choice" || field.type === "boolean") {
      const options =
        field.type === "boolean"
          ? [
              ["true", t("yes")],
              ["false", t("no")],
            ]
          : field.options.map((option) => [String(option), String(option)]);
      control = el("select", { className: "filter-select", id, name: field.name });
      if (!field.required) control.append(el("option", { value: "", textContent: t("anyValue") }));
      for (const [value, text] of options)
        control.append(el("option", { value, textContent: text }));
    } else {
      const numeric = field.type === "integer" || field.type === "number";
      control = el("input", {
        className: "filter-input",
        id,
        name: field.name,
        type: numeric ? "number" : "text",
        min: numeric ? field.min : undefined,
        max: numeric ? field.max : undefined,
        required: field.required,
        autocomplete: "off",
        spellcheck: false,
      });
    }
    const value = field.value;
    control.value =
      value === undefined ? "" : typeof value === "object" ? JSON.stringify(value) : value;
    return el(
      "p",
      { className: field.type === "object" ? "mcp-field is-wide" : "mcp-field" },
      el("label", { htmlFor: id }, label, el("code", { textContent: field.name })),
      control
    );
  }

  // A reply still on its way must not land over what the reader sees next.
  function dropPendingReply() {
    lastRun += 1;
    ui.answer.removeAttribute("aria-busy");
  }

  function showIdle() {
    dropPendingReply();
    ui.status.textContent = "";
    ui.status.className = "mcp-status";
    ui.answer.replaceChildren();
    ui.response.textContent = "";
    showRequest();
  }

  function showRequest() {
    const values = Object.fromEntries(new FormData(ui.form));
    const read = readArguments(fields, values);
    if (read.badField) return read;
    const message = buildMessage("tools/call", { name: toolName(), arguments: read.args });
    ui.request.textContent = curlCommand(message);
    return { message };
  }

  async function run() {
    dropPendingReply();
    const { message, badField } = showRequest();
    if (badField) {
      const label = PARAM_TEXTS[badField] ? pick(PARAM_TEXTS[badField]) : badField;
      showProblem(`${t("badField")} ${label}`);
      document.getElementById(`mcp-arg-${badField}`)?.focus();
      return;
    }
    const thisRun = lastRun;
    ui.status.textContent = t("sending");
    ui.status.className = "mcp-status";
    ui.answer.setAttribute("aria-busy", "true");
    const reply = await sendMessage(message);
    if (thisRun !== lastRun) return;
    ui.answer.removeAttribute("aria-busy");
    if (reply.problem) {
      ui.response.textContent = reply.detail ?? "";
      showProblem(t(reply.problem));
      return;
    }
    const { result, ms, bytes } = reply;
    ui.response.textContent = JSON.stringify(result.structuredContent ?? result, null, 2);
    if (result.isError) {
      showProblem(t("refused"));
      const text = result.content?.map((item) => item.text ?? "").join("\n") ?? "";
      ui.answer.replaceChildren(
        el("p", { className: "mcp-refusal", lang: "en", textContent: text })
      );
      return;
    }
    showAnswer(readAnswer(result.structuredContent), ms, bytes);
  }

  function showProblem(text) {
    ui.answer.replaceChildren();
    ui.status.textContent = text;
    ui.status.className = "mcp-status is-problem";
    announceStatus(text);
  }

  function showAnswer(answer, ms, bytes) {
    const number = new Intl.NumberFormat(isEn ? "en-US" : "cs-CZ", { maximumFractionDigits: 1 });
    const visible = answer.rows.slice(0, MAX_TABLE_ROWS);
    const one = answer.total === 1;
    const count = isEn
      ? `${number.format(visible.length)} of ${number.format(answer.total)} ${one ? "row" : "rows"}`
      : `${number.format(visible.length)} z ${number.format(answer.total)} ${one ? "řádku" : "řádků"}`;
    const size = `${number.format(ms)} ms · ${number.format(bytes / 1000)} kB`;
    const status = answer.topics.length > 0 ? size : `${size} · ${count}`;
    ui.status.textContent = status;
    ui.status.className = "mcp-status is-done";
    announceStatus(status);
    const table = { columns: current.columns, label: ui.question.textContent };
    ui.answer.replaceChildren(...answerNodes(answer, visible, table));
  }

  draw();
  run();
  // The form for other parameters comes from the server, so it never lists one that is gone.
  sendMessage(buildMessage("tools/list", {})).then(({ result }) => {
    if (!result?.tools) return;
    tools = new Map(result.tools.map((tool) => [tool.name, tool]));
    if (!root.contains(document.activeElement) || current.id === OWN) drawForm();
  });
}

// Until the list of tools arrives, the prepared question shows the parameters it uses.
function schemaFromArgs(args) {
  const properties = Object.fromEntries(
    Object.entries(args).map(([name, value]) => [name, { type: typeof value }])
  );
  return { properties };
}

function initCopyButtons({ isEn, announceStatus }) {
  for (const button of document.querySelectorAll("[data-copy-from]")) {
    button.addEventListener("click", () => {
      const text = document.getElementById(button.dataset.copyFrom)?.textContent ?? "";
      copyText(button, text.trim(), isEn, announceStatus);
    });
  }
}
