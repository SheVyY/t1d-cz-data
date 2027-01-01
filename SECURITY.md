# Bezpečnost a ochrana soukromí

## Rozsah dat a bezpečnostní model

Repozitář zpracovává výhradně veřejně publikovaná, anonymizovaná otevřená data českých státních institucí a veřejných zdravotních pojišťoven (ÚZIS ČR, ČSÚ, SÚKL a VZP ČR). Nikdy neukládá ani nezpracovává přímé osobní údaje pacientů ani individuální zdravotnickou dokumentaci.

Všechny vstupní požadavky procházejí pevným HTTPS allowlistem v `src/safe-fetch.ts` (se zákazem nestandardních portů, přihlašovacích údajů v URL a přesměrování mimo povolené domény) a kontrolou kontrolních součtů SHA-256. GitHub Actions jsou na úrovni repozitáře omezeny na 40znakové commit SHA (`sha_pinning_required`) a výchozí oprávnění `read`.

## Odznak OpenSSF Best Practices

Připravujeme se na základní úroveň odznaku [OpenSSF Best Practices](https://www.bestpractices.dev/). Odznak ukazuje, že otevřený projekt dodržuje ověřená pravidla pro bezpečný vývoj, hlášení chyb a vydávání verzí. Projekt zatím přihlášený není. Až bude, odkaz na odznak najdete tady a v README.

## Jak nahlásit bezpečnostní nebo soukromí problém

- **Bezpečnostní zranitelnost v repozitáři nebo podezření na re-identifikaci (GDPR / SDC):** nahlaste soukromě přes [GitHub Security Advisories](https://github.com/SheVyY/t1d-cz-data/security/advisories/new). Potvrzení přijetí obdržíte zpravidla do 5 pracovních dnů; před zveřejněním prosím vyčkejte na potvrzení opravy.
- **Rozsah odpovědnosti:** bezpečnostní hlášení přijímáme pro zdrojový kód, automatizované zpracování, CI, publikované agregace repozitáře `t1d-cz-data` a veřejný MCP server `mcp.data.sjednickou.cz` (prosíme bez zátěžových testů). Zranitelnosti nebo chyby samotných serverů či surových zdrojových souborů ÚZIS ČR, MZČR, ČSÚ, SÚKL a VZP ČR nahlašujte přímo příslušnému správci (`uzis.cz`, `csu.gov.cz`, `sukl.gov.cz`, `vzp.cz`).
- **Metodická chyba nebo nesrovnalost v datech:** založte GitHub Issue pomocí šablony _Chyba v datech nebo metodice_ s názvem datové sady (např. `NR-18-01`, `NR-04-82` nebo `VZP-PZT`), konkrétním kódem či sloupcem a odkazem na primární úřední zdroj.

---

### Security Policy (English summary)

- Report repository security vulnerabilities, supply-chain issues, or potential GDPR / small-cell re-identification concerns privately via [GitHub Security Advisories](https://github.com/SheVyY/t1d-cz-data/security/advisories/new) (target initial acknowledgement within 5 business days).
- Scope covers `t1d-cz-data` code, pipeline, CI, and published aggregations only; upstream infrastructure or raw source issues at ÚZIS ČR, MZČR, CZSO, SÚKL, or VZP ČR must be reported directly to those institutions.
- We are preparing for the passing level of the [OpenSSF Best Practices](https://www.bestpractices.dev/) badge. The project is not registered yet; once it is, the badge link will appear here and in the README.
- Report dataset or methodology discrepancies through the public _Data or methodology issue_ template with a link to the primary ÚZIS or VZP reference.
