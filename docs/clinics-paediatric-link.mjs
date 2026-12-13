// "z toho 0 s dětskou diabetologií" reads as "no care for children" long before the reader reaches the
// note that explains it at the end of the districts page, so a zero links straight to that note.
import { formatClinicsPaediatric } from "./explorer-logic.mjs";

/** Id of the note on okresy.html and en/districts.html; both languages use the same id. */
export const PAEDIATRIC_NOTE_ID = "detsky-obor";

/** The pediatric-specialty part of a clinics label: a link to the note when it shows 0, else text. */
export function clinicsPaediatricNode(paediatric, locale = "cs", doc = document) {
  const text = formatClinicsPaediatric(paediatric, locale);
  if (Number(paediatric ?? 0) !== 0) return doc.createTextNode(text);
  const link = doc.createElement("a");
  link.className = "district-clinic-note-link";
  link.href = `#${PAEDIATRIC_NOTE_ID}`;
  link.textContent = text;
  return link;
}
