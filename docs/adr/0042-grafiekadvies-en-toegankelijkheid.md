# Grafiekadvies en toegankelijkheid (v0.50.0)

De regels staan in `src/charts/access.ts`, getest in `access.test.ts`. De functies geven sleutels en waarden terug, en de editor zet die in de taal van de grafiek. Zo is de logica zonder taal te testen, en volgen advies en alt-tekst de uitvoertaal van de grafiek.

- **Grafiekadvies** (165): een korte regel onder de soorten, met hoogstens drie andere soorten en de reden erbij (‘3 herhalingen: laat ze allemaal zien’). Klikken zet de soort om. Een waarschuwing verschijnt alleen bij bekende valkuilen:
  - een taart met meer dan vijf stukken, of met gemiddelden;
  - een staaf met foutbalk over hoogstens vijf herhalingen zonder losse punten;
  - een lijn tussen categorieën;
  - een 3D-oppervlak;
  - een histogram van minder dan 15 waarden;
  - een viool met weinig waarden.

  Het advies blokkeert niets: de keuze blijft bij de student.
- **Alt-tekst** (166): voorgesteld uit de gegevens. Bij spreiding en lijn staat erin waar de reeks begint en eindigt, plus r, met ‘geen duidelijk verband’ bij |r| < 0,3. Bij staaf en taart het hoogste en laagste deel, bij verdelingen per reeks n, de mediaan en het bereik. Een eigen tekst gaat voor. Laat je het veld leeg, dan verandert het voorstel mee met de gegevens: een vastgezette tekst zou na een correctie in de tabel stilletjes verouderen.
- **Schermlezers** (197): de grafiek heeft `role="img"` met de alt-tekst als naam. Eronder staat een visueel verborgen tabel met de getoonde reeksen (hoogstens 50 rijen) en een bijschrift, zodat een schermlezer de getallen zelf kan doorlopen. In Word staat de alt-tekst in de beschrijving van de afbeelding (`descr`), in de HTML-export in `alt`.
- **Met en zonder uitgesloten punten** (167): een vinkje dat dezelfde grafiek twee keer naast elkaar zet. Links tellen de uitgesloten cellen weer mee, rechts niet. Het is een eigenschap van de grafiek (`compare`) en geen weergave in de editor, zodat de vergelijking ook zo geëxporteerd en in een verslag gezet kan worden. Het vinkje verschijnt alleen als de dataset uitgesloten cellen heeft.
- De acht gewone soorten blijven knoppen. Het advies kan ook een soort uit ‘Meer soorten…’ voorstellen, zoals de Q-Q-plot bij de vraag of een verdeling normaal is.
