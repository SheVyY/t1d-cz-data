## Shrnutí

<!-- Stručně popište, co Pull Request mění a proč. Pokud zavírá Issue, uveďte `Closes #číslo`. -->

## Typ změny

- [ ] Oprava dat, klasifikace nebo metodiky (`fix`, `data`)
- [ ] Nový oficiální zdroj nebo funkce (`feat`)
- [ ] Dokumentace, reporty nebo webový přehled (`docs`)
- [ ] Testy, CI/CD, bezpečnost nebo údržba (`test`, `ci`, `security`, `chore`)

## Ověření

<!-- Např. `pnpm validate`, `pnpm scan:secrets`, `pnpm probe:sources` -->

## Kontrolní seznam před sloučením

- [ ] **Název PR a commity:** dodržují Conventional Commits (`feat`, `fix`, `docs`, `data`, `test`, `ci`, `chore`, `refactor`, `security`).
- [ ] **Ověřené zdroje:** všechny případné nové URL jsou výhradně HTTPS z oficiálních českých veřejných zdrojů (ÚZIS, MZČR, VZP, SÚKL, ČSÚ) s jasnými podmínkami užití.
- [ ] **Metodika ÚZIS:** unikátní pacienti z `NR-04-82`, `NR-04-80` a `NR-04-77` nejsou nikde sčítáni napříč kódy, léky ani výkony.
- [ ] **Bez přímých osobních údajů (GDPR):** žádné individuální záznamy, rodná čísla ani e-maily; malé buňky (`< 5`) ve vlastních agregacích jsou ošetřeny.
- [ ] **Kvalita kódu a testy:** změny v `src/` mají odpovídající jednotkový test v `tests/` (viz `tests/README.md`), krátké komentáře typu „proč“ (vč. TSDoc u exportů) a moduly zůstávají nejvýš na 580 logických řádcích (`src/schemas.ts` je výjimka, hlídá `tests/quality/links-and-provenance.test.ts`).
- [ ] **Žádná surová data v Gitu:** stažené `.csv.gz`, `.xlsx` a lokální SQLite zůstávají v `.local/`.
- [ ] **Validace a aktuální popis:** lokálně prošlo `pnpm validate` (testy, TypeScript, Prettier) a popis tohoto PR přesně odpovídá všem jeho commitům.
