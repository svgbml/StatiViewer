# Ontwerp

Het goedgekeurde UI-ontwerp voor StatiViewer (v0.1.0) is **ontwerp 2: het gesplitste werkblad**. Alle schermen staan in het design artifact [StatiViewer UI-ontwerp](https://claude.ai/artifact/RwtbxGeHMUpcE8oQdpUdwo), op de pagina's "Ronde 2" (de twee werkbladschermen) en "Ronde 3". Het artifact is privé: alleen de eigenaar kan het openen.

Vanaf v0.2.0 wordt de site volgens dit ontwerp gebouwd.

## Indeling

- **Kopbalk**: naam StatiViewer, projectmenu, melding "Bewaard in deze browser", knop Reservekopie, taalknop NL/EN.
- **Datasettabbladen** onder de kopbalk, met een plusknop voor een nieuwe dataset.
- **Twee helften** met een versleepbare scheiding:
  - links de dataset als tabel: kolomkoppen met naam, eenheid en een menu, herhalingen gegroepeerd onder één kop, gemiddelde en SD als berekende kolommen;
  - rechts de uitvoer van die dataset in tabbladen (grafieken en tabellen), met grafieksoort, stijl, de vakjes als aan/uit-knoppen en assen en foutbalken direct bij de grafiek.
- **Voetbalk** met de selectie, de uitvoertaal en het versienummer.

## Schermen

| Scherm | Pagina |
|---|---|
| Werkblad met assen op de grafiek | Ronde 2 |
| Exporteren (PNG/SVG, dpi, afmeting, uitvoertaal, decimaalteken) | Ronde 2 |
| Eerste bezoek, nog geen project | Ronde 3 |
| Projectmenu: wisselen, nieuw, hernoemen, verwijderen met bevestiging | Ronde 3 |
| Excelbestand openen met tabbladkeuze | Ronde 3 |
| Kolom bewerken: naam, eenheid, soort, herhaling van, invoegen, verwijderen | Ronde 3 |
| Tabel voor Word, met decimalen per kolom | Ronde 3 |
| Site in het Engels, staafdiagram met foutbalken | Ronde 3 |

## Stijl

- Lettertype: Figtree.
- Accentkleur: `#0F766E` (groenblauw), met `#F0FDFA` als lichte variant. Trendlijn: `#C2410C` (oranje), goed te onderscheiden van het accent.
- Tekst `#111827`, gedempte tekst `#4B5563`, randen `#E5E7EB`.
- Alleen voor de computer; de indeling mag op smalle schermen onder elkaar vallen, maar telefoons worden niet volledig ondersteund. De balk bovenaan en de menu's daarin passen wel op een telefoon (v0.58.1).

## Nog open

De open punten uit de [spec](SPEC.md) zijn met dit ontwerp niet beslist. De keuzelijst voor foutbalken (SD, SEM, 95%-betrouwbaarheidsinterval) laat alleen zien waar die keuze komt, als die er komt.
