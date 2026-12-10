# Werken in de grafiek: dubbelklikken, kolommen kiezen, annotaties en extra reeksen

Dubbelklikken op een onderdeel van de grafiek opent de instellingen daarvan. Vega geeft bij een klik het getroffen element uit de scènegraaf; `classify` (src/charts/pick.ts) leest daaruit de rol (as, astitel, titel, legenda, punt) en het paneel bij samengestelde figuren. Voor punten, de trendlijn en annotaties is de rol niet genoeg: hun gegevens dragen daarom een markering `_k` (`trend`, `eq`, `note`) en punten het rijnummer `row`. Een punt dubbelklikken springt naar de cel in de tabel. Titel en astitels zijn direct in een klein invoerveld boven de grafiek te wijzigen; andere onderdelen openen het juiste blok van de editor en laten het even oplichten.

Vega laat assen, legenda's en titels standaard geen muis ontvangen (`pointer-events: none`). `makeGuidesInteractive` zet dat na het compileren aan in de Vega-specificatie. Het uiterlijk en de export veranderen daar niet door.

Een kolomkop aanklikken kiest de kolom en opent het kolomvenster zoals vroeger; Ctrl/Cmd voegt een kolom toe aan de keuze en Shift kiest een reeks. De keuze gaat met één knop naar de x- of y-as van de open grafiek, of naar een nieuwe grafiek. Rijen en kolommen omwisselen maakt een nieuwe tabel van de getallen; de eerste kolom wordt de kopregel. De instellingen voor regressie vervallen daarbij, omdat de kolommen niet meer bestaan.

Annotaties (tekst, lijn, pijl) staan op datacoördinaten, zodat ze met de as meeschuiven. De lengte en richting van een pijl staan in pixels, omdat een pijl van "0,3 mg/L" er op elke schaal anders uitziet. Extra reeksen uit andere datasets komen in dezelfde grafiek via `opts.datasets`; de legenda noemt ze `dataset: kolom`. "Stijl overnemen" kopieert alles behalve de kolommen en het fitbereik.

## Overwogen opties

- **Klikken (enkel) in plaats van dubbelklikken**: eerst afgewezen, omdat een enkele klik vaak per ongeluk gebeurt. Sinds v0.38.5 toch gekozen voor de grafiekeditor, op verzoek: dubbelklikken voelde omslachtig. Een klik naast de grafiek (de achtergrond) doet daarom niets meer. De figuureditor houdt dubbelklikken, want daar brengt een klik op een paneel je naar een andere grafiek.
- **Een eigen tekenlaag (canvas) boven de grafiek voor annotaties**: afgewezen. Dan komen annotaties niet mee in de PNG- en SVG-export. Nu zijn het gewone Vega-lagen.
- **Extra reeksen samenvoegen tot één dataset**: afgewezen. Dan moet de leerling bij elke wijziging opnieuw samenvoegen.

## Gevolgen

Een grafiek bewaart nu `annotations` en `extra`. Een oudere versie van StatiViewer negeert die velden; de grafiek blijft verder bruikbaar.
