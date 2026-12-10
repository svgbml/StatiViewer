# Meer aan tabellen (v0.51.0)

De nieuwe functies staan in `src/tables/extras.ts`, getest in `extras.test.ts`. `buildTable` bouwt eerst de tabel zoals voorheen en voegt daarna letters, voetnoten, kleuren en helften toe. De bestaande opbouw blijft zo ongemoeid.

- **Letters na Tukey** (168): het insert-absorb-algoritme van Piepho (2004), zoals `multcompLetters` in R, op de p-waarden van de bestaande Tukey-toets.
  - De groep met het hoogste gemiddelde krijgt een a, zoals bij `agricolae::HSD.test`.
  - In de tabel staan de letters achter het gemiddelde van elke groep herhalingen. De uitleg komt automatisch als voetnoot.
  - In een staafdiagram zijn de letters een derde keuze naast de sterretjes.
  - Getest met PlantGrowth uit R: trt2 a, ctrl ab, trt1 b, met de gemiddelden en SD's van R.
- **Voetnoten** (169): vrije tekst, één voetnoot per regel, onder de tabel in HTML, Word, platte tekst en de afbeelding. Een systeem van tekens (a, b, *) bij cellen zou elke opbouwstap moeten bijhouden. Een vrije regel als ‘Noot. …’ is in de praktijk wat een verslag nodig heeft.
- **Cellen kleuren** (170): per kolom of over de hele tabel, van wit naar lichtblauw in zes stappen. Ook de donkerste stap houdt zwarte tekst goed leesbaar, en de kleuren gaan als arcering mee naar Word. Een eigen kleur gaat voor de zebrarij van de stijl Practicum.
- **Tabel als afbeelding** (171): een SVG die direct uit de opgebouwde tabel wordt getekend, in dezelfde stijl, met de tekstbreedte gemeten via een canvas. PNG op 300 dpi gaat via dezelfde weg als het schema. Een schermafdruk van de HTML (html2canvas en dergelijke) zou een nieuwe afhankelijkheid zijn, en de uitkomst hangt dan af van de browser.
- **Twee helften naast elkaar** (172): de eerste helft van de rijen links en de rest rechts, met dezelfde koppen en een dunne lijn ertussen. Een totaalrij past daar niet bij en vervalt.
- **Herstelde fout**: kolommen als ‘Gewicht 1’ tot en met ‘Gewicht 10’ werden bij 10 of meer herhalingen gesplitst: de regex nam ‘Gewicht 1’ als naam van ‘Gewicht 10’. De naam wordt nu niet-gretig gezocht.
