// Draws one answer: missing data first, then the rows, the sources to check and the notes that the
// assistant gets with them.
import { formatValue, genericColumns, isNumericKind, safeUrl, valueAt } from "./mcp-answer.mjs";
import { copyText, el } from "./mcp-dom.mjs";
import { TEXTS } from "./mcp-texts.mjs";

/** Returns the function that turns an answer into page elements in the given language. */
export function createAnswerView({ isEn, announceStatus }) {
  const t = (key) => TEXTS[key][isEn ? 1 : 0];

  function answerNodes(answer, visibleRows, table) {
    const nothing = visibleRows.length + answer.gaps.length + answer.topics.length === 0;
    return [
      ...answer.gaps.map(gapNote),
      ...answer.topics.map(topicText),
      visibleRows.length > 0 ? resultTable(visibleRows, table) : "",
      nothing ? el("p", { textContent: t("empty") }) : "",
      proofList(answer),
      caveatList(answer.caveats),
      el("p", { className: "mcp-note", textContent: t("dataOnly") }),
    ];
  }

  function gapNote(gap) {
    return el(
      "div",
      { className: "cohort-warning mcp-gap" },
      el("p", {}, el("strong", { textContent: `${t("gap")}: ` }), textOf(gap.what_is_missing)),
      el(
        "p",
        {},
        el("strong", { textContent: `${t("gapInstead")}: ` }),
        textOf(gap.what_is_available_instead)
      )
    );
  }

  function resultTable(rows, { columns = genericColumns(rows), label }) {
    const head = columns.map(([, cs, en, kind]) =>
      el("th", {
        scope: "col",
        className: isNumericKind(kind) ? "num" : "",
        textContent: isEn ? en : cs,
      })
    );
    const body = rows.map((row) =>
      el(
        "tr",
        {},
        ...columns.map(([path, , , kind]) =>
          el("td", {
            className: isNumericKind(kind) ? "num" : "",
            textContent: formatValue(valueAt(row, path), kind, isEn),
          })
        )
      )
    );
    return el(
      "div",
      {
        className: "table-wrap table-wrap-scroll mcp-table",
        tabIndex: 0,
        role: "region",
        "aria-label": label,
      },
      el("table", {}, el("thead", {}, el("tr", {}, ...head)), el("tbody", {}, ...body))
    );
  }

  // The server writes for the assistant, in English, so the text keeps its own language tag.
  function topicText(topic) {
    const chapter = safeUrl(topic.full_chapter_url);
    return el(
      "div",
      { className: "mcp-topic" },
      el("p", { lang: "en" }, el("strong", { textContent: textOf(topic.title) })),
      el("p", { lang: "en", textContent: textOf(topic.explanation) }),
      chapter ? el("p", {}, link(chapter, t("chapter"))) : null
    );
  }

  function link(href, text) {
    const outside = new URL(href).hostname !== "data.sjednickou.cz";
    return el("a", {
      href,
      textContent: outside ? `${text}\u00a0↗` : text,
      ...(outside ? { target: "_blank", rel: "noopener noreferrer" } : {}),
    });
  }

  function proofList({ officialSources, pageUrl, dataset, generatedAt, citation }) {
    const rows = [];
    const add = (label, ...value) =>
      rows.push(el("div", {}, el("dt", { textContent: t(label) }), el("dd", {}, ...value)));
    for (const file of officialSources) {
      add(
        "official",
        file.url ? link(file.url, file.name) : file.name,
        ` · ${t("downloaded")} ${file.downloaded}`
      );
    }
    if (pageUrl) {
      add("page", link(pageUrl, dataset), generatedAt ? ` · ${t("dataFrom")} ${generatedAt}` : "");
    }
    if (citation) {
      const copy = el("button", {
        type: "button",
        className: "inline-cite-btn",
        textContent: t("copy"),
      });
      copy.addEventListener("click", () => copyText(copy, citation, isEn, announceStatus));
      add("citation", `${citation} `, copy);
    }
    if (rows.length === 0) return "";
    return el(
      "div",
      { className: "mcp-proof" },
      el("h4", { textContent: t("proof") }),
      el("dl", {}, ...rows)
    );
  }

  function caveatList(caveats) {
    if (caveats.length === 0) return "";
    // English notes open with a capitalised label, the methodology note of a table is Czech.
    const items = caveats.map((text) =>
      el("li", { lang: /^[^a-zěščřžýáíéúů]{4,}:/.test(text) ? "en" : "cs", textContent: text })
    );
    return el(
      "details",
      { className: "tech-details mcp-caveats" },
      el("summary", { textContent: `${t("caveats")} (${caveats.length})` }),
      el("ul", {}, ...items)
    );
  }

  return answerNodes;
}

function textOf(value) {
  return Array.isArray(value) ? value.join(" ") : String(value ?? "");
}
