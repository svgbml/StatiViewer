# Grafiekopmaak: foutbalken, band, arcering, hulplijnen, kleuren, lettertype, tijdschriften, sjabloon

**Foutbalken in x en y.** Een foutbalk komt uit de spreiding van een groep herhalingen (zoals al het geval was) of uit een eigen kolom met de halve breedte (bijvoorbeeld een SD die de gebruiker zelf heeft uitgerekend). De y-foutkolom hoort bij de eerste y-reeks; meer reeksen met elk een eigen foutkolom maakt het menu te groot voor wat in een practicumverslag voorkomt. Een x-foutbalk kan alleen bij een getallen-x.

**Betrouwbaarheidsband** alleen bij een lineaire of polynomiale trendlijn: het 95%-interval van de gemiddelde voorspelling (`get_prediction(...).conf_int()` in statsmodels), met de t-verdeling. Bij een exponentiële of logistische trendlijn is de band niet zuiver uit te rekenen zonder bootstrap; die laat de site dan liever weg dan een benadering te tonen. De band staat standaard uit.

**Gearceerd gebied en hulplijnen** zijn vrije vlakken en lijnen met een label, bijvoorbeeld de log-fase of een OD-grens. Ze staan achter de data en tellen niet mee voor de schaal van de as.

**Kleuren en paletten.** Kleuren worden per reeks bewaard op de naam van de kolom, niet op de plaats, zodat een kleur bij de reeks blijft als de volgorde verandert. Paletten: Okabe-Ito (standaard, kleurenblind-veilig), grijstinten (zwart-wit printen), viridis en Paul Tol. Een eigen kleur gaat voor het palet.

**Lettertype** uit een korte lijst die op elke computer aanwezig is (Arial, Helvetica, Times New Roman, enz.), zodat een SVG overal hetzelfde opent.

**Tijdschriften.** Een tijdschriftstijl zet lettertype, grootte en exportbreedte, en de stijl ‘verslag’ zonder rasterlijnen. De lettergrootte op het scherm wordt teruggerekend zodat de letters na verkleinen tot de exportbreedte de juiste puntgrootte hebben. Alleen eisen die terug te vinden waren:

- Nature: 89 mm (één kolom), 5 tot 7 pt, Arial of Helvetica ([Nature, figure specifications](https://research-figure-guide.nature.com/figures/preparing-figures-our-specifications), [final submission](https://www.nature.com/nature/for-authors/final-submission)).
- Cell: 85 mm, Arial 6 tot 8 pt. Dit komt uit gidsen van derden ([manusights](https://manusights.com/blog/cell-metabolism-formatting-requirements), [conceptviz](https://conceptviz.app/blog/how-to-make-figures-for-nature-science-journals)), niet van Cell Press zelf. Controleer het bij de auteursrichtlijnen van het tijdschrift.
- PLOS: Arial 8 tot 12 pt, breedte maximaal 19,05 cm ([PLOS figures](https://journals.plos.org/plosmedicine/s/figures), [archief 2017](https://webarchive.library.unt.edu/web/20170119130220/http://journals.plos.org/plosone/s/figures)). De site kiest 10 pt en de volle breedte.
- APA/verslag: 15 cm (een A4 met marges van 3 cm) en 10 pt. Dit is een eigen keuze, geen voorschrift.

Science staat er niet in: een kolombreedte uit de eigen richtlijnen van Science was niet te vinden. Liever geen stijl dan een verzonnen maat.

**Grafiek als sjabloon.** Een sjabloon kopieert de opmaak en de kolommen naar een andere dataset. Kolommen worden op naam gezocht (hoofdletters tellen niet); een kolom die er niet is valt weg. Er komt een nieuwe grafiek bij, de oude blijft staan.
