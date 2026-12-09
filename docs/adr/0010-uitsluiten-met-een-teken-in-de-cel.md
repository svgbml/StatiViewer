# Uitsluiten met een teken in de cel; Dixon tot 10 waarden, Grubbs daarboven

Een uitgesloten cel krijgt vooraan het teken `⊘` in de opgeslagen tekst. De site toont het teken niet, maar streept de waarde door en maakt de cel grijs. Elke berekening leest cellen met `parseNumber`, en die ziet in `⊘0,402` geen getal. Daardoor telt een uitgesloten waarde vanzelf nergens mee: niet in de statistiek, de trendlijn, de toetsen, de berekende kolommen of de grafiek. Dat is precies wat de roadmap vraagt (overal op dezelfde manier), zonder dat elke plek apart iets van uitsluiten hoeft te weten. Ongedaan maken werkt ook vanzelf, omdat het teken deel is van de cellen.

In een spreidings- of lijngrafiek staan uitgesloten waarden als grijze open rondjes, met een vakje om ze te verbergen. Bij CSV- en Excel-export gaat de waarde zonder teken mee, omdat andere programma's het teken niet kennen. Cellen van berekende kolommen zijn niet uit te sluiten: die worden steeds opnieuw berekend. Sluit dan de bron uit.

Opvallende waarden wijst de site aan, maar sluit hij nooit zelf uit (zoals elk voorstel, ADR 0005). Per rij worden de herhalingen van een groep vergeleken (minstens drie), en per gemeten kolom zonder groep alle waarden. Bij 3 tot 10 waarden geldt Dixons Q-toets (r10, Rorabacher 1991), daarboven de Grubbs-toets, beide tweezijdig bij 95%.

## Overwogen opties

- **Een aparte lijst uitgesloten cellen naast de rijen**: afgewezen. Die moet bij sorteren, rijen invoegen en kolommen verwijderen steeds worden bijgewerkt, en elke berekening moet hem kennen.
- **Uitgesloten waarden helemaal niet in de grafiek tonen**: afgewezen als standaard. In een verslag hoort zichtbaar te zijn wat is weggelaten.
- **Grubbs ook bij drie herhalingen**: afgewezen. Bij n = 3 ligt de kritieke waarde (1,153) vlak onder het maximum dat G kan halen (1,155); de toets zegt dan weinig. Dixon is daar op school ook de gewoonte.

## Gevolgen

Een bestand dat een oudere versie van StatiViewer opent, ziet `⊘0,402` als foute cel. Dat geldt alleen voor gedeelde of geïmporteerde projecten van na v0.17.0.
