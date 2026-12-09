# Werken in de tabel zoals in Excel

De tabel van een dataset werkt nu zoals een rekenblad: een blok cellen kiezen (Shift+pijltjes, Shift+klik of slepen), kopiëren, knippen en wissen, een reeks doortrekken met het vulgreepje of Ctrl+D, zoeken en vervangen, rijen en kolommen verbergen, kolommen verslepen, en een opmerking en kleur per cel. F1 of de toetsenbordknop toont alle sneltoetsen. De logica staat in `grid.ts` en is los getest.

Keuzes:

- **Doortrekken** volgt Excel: twee of meer getallen geven een rekenkundige reeks met de laatste stap, een vaste verhouding (1, 10, 100) een meetkundige; één geheel getal telt op, tekst met een nummer aan het eind (Monster 1, B02) telt door met voorloopnullen, andere tekst wordt herhaald. Ctrl+D gebruikt de gevulde cellen bovenin het blok als begin van de reeks en vult de lege rest. Dat wijkt af van Excel (daar kopieert Ctrl+D de bovenste cel), maar is wat je bij een concentratiereeks wilt.
- **Verborgen rijen en kolommen tellen mee** in alle berekeningen, net als in Excel. Verbergen is alleen een weergave. Om een meting niet mee te tellen is er uitsluiten (ADR 0010). Een balk boven de tabel zegt hoeveel er verborgen is, met een knop om alles te tonen. Zoeken vindt ook verborgen cellen en maakt ze dan zichtbaar.
- **Opmerkingen en kleuren** staan in `dataset.cells` met als sleutel `rij:kolom-id`. Het kolom-id blijft gelijk bij verplaatsen; bij sorteren, rijen invoegen en verwijderen schuiven de sleutels mee (`remapRows`). Omwisselen van rijen en kolommen wist ze. Vier vaste kleuren (geel, groen, rood, blauw), zodat er nooit een vrije kleurwaarde uit een bestand in de pagina komt.
- **Kopiëren** van een blok geeft tekst met tabs en regeleinden, zoals Excel; zo plakt het in Excel en weer terug. Verborgen rijen en kolommen worden niet gekopieerd.
- **Sneltoetsen** volgen Excel waar dat kan (Ctrl+D, Ctrl+F, Ctrl+H, Shift+F2, Ctrl+9, Ctrl+0, Ctrl+-). Kolom verplaatsen is Alt+Shift+pijl, omdat Ctrl+Shift+pijl in een invoerveld tekst selecteert.

## Overwogen opties

- **Een rekenbladbibliotheek** (zoals Handsontable of AG Grid): afgewezen. Groot, deels betaald, en de tabel heeft eigen onderdelen (groepen herhalingen, uitsluiten, berekende kolommen, voorstellen in de lege rij) die je dan opnieuw moet bouwen.
- **Opmerking en kleur in de cel zelf**, zoals het uitsluitteken: afgewezen. Elke berekening zou ze dan moeten overslaan; nu blijft de celtekst precies wat de gebruiker typte.
- **Verborgen rijen niet laten meetellen**: afgewezen. Dan doen verbergen en uitsluiten hetzelfde, en verwacht iemand die Excel kent het niet.

## Gevolgen

Een dataset heeft de optionele velden `cells` en `hiddenRows`, een kolom `hidden`. Een projectbestand of link houdt alleen geldige sleutels, bekende kleuren en opmerkingen tot 2000 tekens. Een oudere versie van StatiViewer toont alles zonder opmerkingen en kleuren, en alle rijen en kolommen.
