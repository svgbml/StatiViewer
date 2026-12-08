# StatiViewer

## Versienummers

De versie staat in `VERSION` en heeft de vorm `vX.Y.Z`.

- **X**: grote overhauls. Blijft 0 tot de site "goed" is.
- **Y**: grote updates op de huidige site, zoals een nieuwe functie.
- **Z**: kleine updates: bugfixes, kleine datafixes en wijzigingen zonder effect op de site als geheel.

Ophogen:
- X omhoog: Y en Z worden 0 (v1.4.2 → v2.0.0).
- Y omhoog: Z wordt 0, X blijft (v1.4.2 → v1.5.0).
- Z omhoog: X en Y blijven (v1.4.2 → v1.4.3).

Bij elke wijziging die gecommit wordt:
1. Bepaal of het een X-, Y- of Z-wijziging is en hoog `VERSION` op.
2. Zet het versienummer aan het begin van de commitboodschap, bijvoorbeeld `v0.2.0: zoekfunctie toegevoegd`.
3. Maak na de commit een git-tag met hetzelfde nummer (`git tag v0.2.0`) en push de tag mee.
