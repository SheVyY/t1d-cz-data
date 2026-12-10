// Phone-only text relief: chart intros clamp to 3 lines and extra key numbers fold away, each with a
// toggle right under what it controls. Nothing is removed from the DOM, so every fact stays reachable.
const PHONE = "(max-width: 599px)";

function makeToggle(label, controls) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "text-more";
  btn.setAttribute("aria-expanded", "false");
  btn.textContent = label;
  btn.dataset.label = label;
  if (controls.id) btn.setAttribute("aria-controls", controls.id);
  return btn;
}

export function initMobileText({ isEn = false } = {}) {
  const mq = window.matchMedia(PHONE);
  const more = isEn ? "Read more" : "Číst více";
  const less = isEn ? "Show less" : "Méně";
  const items = [];
  // CSS folds text only when this class is set, so a failed script never hides facts.
  document.documentElement.classList.add("has-text-toggles");

  document.querySelectorAll(".chart-deck").forEach((deck, i) => {
    deck.id ||= `deck-${i}`;
    const btn = makeToggle(more, deck);
    deck.after(btn);
    btn.addEventListener("click", () => {
      const open = deck.classList.toggle("is-open");
      btn.setAttribute("aria-expanded", String(open));
      btn.textContent = open ? less : more;
    });
    const check = () => {
      // Measure clamped: a button for text that already fits in 3 lines would do nothing.
      const open = deck.classList.contains("is-open");
      deck.classList.remove("is-open");
      btn.hidden = !mq.matches || deck.scrollHeight <= deck.clientHeight + 1;
      deck.classList.toggle("is-open", open);
    };
    items.push(check);
    // Decks in inactive chart tabs are display:none; they measure once their tab shows them.
    new ResizeObserver(check).observe(deck);
  });

  document.querySelectorAll(".chart-stats").forEach((list, i) => {
    const rest = list.children.length - 1;
    if (rest < 1) return;
    list.id ||= `stats-${i}`;
    const moreN = isEn ? `${rest} more numbers` : `Další čísla (${rest})`;
    const lessN = isEn ? "Fewer numbers" : "Méně čísel";
    const btn = makeToggle(moreN, list);
    list.after(btn);
    btn.addEventListener("click", () => {
      const open = list.classList.toggle("is-open");
      btn.setAttribute("aria-expanded", String(open));
      btn.textContent = open ? lessN : moreN;
    });
    items.push(() => (btn.hidden = !mq.matches));
  });

  const refresh = () => items.forEach((fn) => fn());
  refresh();
  mq.addEventListener("change", refresh);
}
