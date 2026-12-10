# Export en verslag: één verslagmodel voor Word, PDF, PowerPoint, LaTeX, poster en afdrukken

**Eén rij blokken, zes bestandsformaten.** `export/report.ts` zet het project om in een rij blokken: titel, kopjes, tekst, tabellen en afbeeldingen, met hun nummers. Word, PDF, PowerPoint, LaTeX, de poster en het afdrukken lezen allemaal die rij. Zo zijn de nummers overal gelijk, en de editors in de site tonen dezelfde nummers (`numbering.ts`, één keer berekend voor het hele project). Eerder telde de tabeleditor alleen de tabellen, terwijl het Word-verslag ook gegevens- en toetstabellen telde.

**Volgorde en nummering.**
- Eerst Methode: de schema's (als figuren) en, als gekozen, het voorstel voor de tekst.
- Daarna per dataset de tabellen, grafieken en toetsen (met Tukey als eigen tabel), dan de figuren.
- De ingevoerde gegevens staan nu in een bijlage achteraan. Zo verschuiven de nummers erboven niet als je de gegevens aan- of uitzet. Een nummer in de site is daarmee altijd het nummer in het verslag.
- Tabeltitels staan boven de tabel en figuuronderschriften onder de figuur, zoals APA voorschrijft.

**Methodensectie.** `export/methods.ts` schrijft alleen op wat de site zeker weet:
- gemiddelde ± SD, SEM of 95%-BI en het aantal herhalingen;
- welke toetsen (Welch of Student, Tukey);
- tweezijdig met α = 0,05;
- de correctie voor meerdere toetsen (Holm of Bonferroni);
- de trendlijnen en ijklijnen, de band en de modellen (met de methode van schatten);
- de methode voor uitschieters en het aantal uitgesloten waarden;
- de versie van StatiViewer.

De werkwijze in het lab weet de site niet; de knop zegt daarom dat het een voorstel is dat de student moet aanvullen en controleren. De zinnen staan in de vertaalbestanden, net als de toetszinnen.

**Citatie.** APA 7 voor software zonder auteur: ‘StatiViewer (Versie x.y.z) [Computersoftware]. (jaar). URL’, en in de tekst ‘(StatiViewer, jaar)’ (zie bijvoorbeeld [Sheridan College, APA: software](https://sheridancollege.libguides.com/apa/softwareandcode) en [Swansea University, APA 7: software](https://libguides.swansea.ac.uk/APA7Referencing/Software)). Er staat geen persoonsnaam in. Voor LaTeX is er een BibTeX-regel (`@misc` met `\url`, zodat het ook met gewone BibTeX werkt).

**PDF zelf maken, niet via ‘Afdrukken als PDF’.** Met [pdf-lib](https://pdf-lib.js.org/) (MIT) en `@pdf-lib/fontkit` maakt de site een echte PDF met ingesloten lettertype. De standaardlettertypen van PDF kennen geen Griekse letters (α, χ², η²), die in elke toetszin staan. Daarom gebruikt de site Liberation Serif 2.1.5 (SIL Open Font License, licentie in `src/assets/fonts/OFL.txt`). Dat lettertype is even breed als Times New Roman, net als het Word-verslag. De drie lettertypebestanden (samen 1,1 MB) en pdf-lib laden alleen bij een PDF; in de PDF staan alleen de gebruikte tekens (subset).
- De opmaak is eenvoudig maar degelijk. Tekst breekt af op woorden. Een tabel wordt eerst kleiner (tot 60%) en daarna breken de cellen af. Lange tabellen lopen door met de kop opnieuw bovenaan. Een kop en een onderschrift blijven bij hun tabel of figuur. Onderaan staan paginanummers.
- Afbeeldingen staan op hun echte grootte (300 dpi), hoogstens de tekstbreedte. Een klein schema wordt dus niet opgeblazen; dat geldt ook in Word en LaTeX.

**Poster.** Dezelfde blokken in kolommen op één pagina (A0, A1 of A2, 2 tot 4 kolommen), met de titel over de hele breedte. De site probeert van groot naar klein welke tekstgrootte nog past. Past zelfs de kleinste niet, dan volgt een melding om een groter formaat, meer kolommen of minder onderdelen te kiezen. De poster laat notities en de bijlage met gegevens weg.

**PowerPoint** met [PptxGenJS](https://gitbrent.github.io/PptxGenJS/) (MIT): een titeldia en één dia per grafiek, figuur, schema en tabel, met nummer en bijschrift als titel. De zin van een toets staat onder de tabel. Tabellen met meer dan 14 rijen lopen door op de volgende dia, en losse tekst zoals de methode wordt een opsomming. De gegevens uit de bijlage gaan niet mee, want een dia vol ruwe getallen is geen presentatie.

**LaTeX** als zip met `main.tex`, `figures/figuur-n.png` en `stativiewer.bib`. Tabellen zijn `longtable` met booktabs, zodat lange tabellen over pagina's lopen. LaTeX nummert zelf op volgorde; dat is dezelfde volgorde als het verslag. Speciale tekens worden ge-escaped en Griekse letters en symbolen worden LaTeX-opdrachten, zodat pdflatex werkt. Een teken buiten die lijst kan xelatex nodig hebben; dat staat bovenaan het bestand.

**Afdrukken** via een verborgen iframe met `srcdoc`, met A4 en marges van 2,5 cm. Figuren en tabellen breken niet over een pagina en kopjes blijven niet onderaan staan. Alle tekst is ge-escaped (tabellen via dezelfde `toHtml` als de site). Afbeeldingen zijn alleen PNG-data-URL's. Het iframe heeft een sandbox zonder scripts.

**Alles tegelijk.** ‘Alles’ maakt één zip met Word, PDF, PowerPoint en de LaTeX-zip. De afbeeldingen worden daarvoor maar één keer getekend.
