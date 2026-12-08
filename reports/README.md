# Složka `reports/`: automaticky generované textové přehledy

Oba reporty vznikají přímo ze zpracovaných tabulek v `data/processed/` bez ručního přepisování čísel:

- **[`cz-t1d-overview.md`](./cz-t1d-overview.md):** kompletní český textový a tabulkový souhrn všech 9 tematických kapitol (s dvouúrovňovým klikacím obsahem na začátku): katalog VZP, úhrady 7 zdravotních pojišťoven (`NR-04-30`), CGM senzory a pumpy, inzuliny a glukagon, síť pracovišť NRPZS a garantované sítě ČDS, trendy NDR, hospitalizace včetně 4znakové DKA a těhotenství `O24`, ambulantní výkony a 30 odborností (`NR-04-79`) a ověření původu `SHA-256`. Pro rychlý vstup podle klinické otázky viz také [`docs/pro-lekare.md`](../docs/pro-lekare.md).
- **[`vzp-monthly-diff.md`](./vzp-monthly-diff.md):** měsíční přehled nově zařazených, vyřazených a upravených CGM senzorů, vysílačů, inzulinových pump a setů mezi posledními dvěma verzemi Úhradového katalogu VZP ČR (aktualizuje se po 1. dni v měsíci; k odběru také jako [Atom/RSS feed](../docs/vzp-feed.xml)).
