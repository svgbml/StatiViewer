# Meer toetsen: rekenen zoals SciPy, voorwaarden alleen als advies, Tukey als keuze voor de sterretjes

De nieuwe toetsen rekenen zoals SciPy met de standaardinstellingen, zodat een docent of leerling de uitkomst met één regel Python kan narekenen:

- **Shapiro-Wilk**: het algoritme van Royston (AS R94), dat SciPy ook gebruikt. Van 3 tot 5000 waarden.
- **Levene**: afwijkingen van de mediaan (de Brown-Forsythe-variant), de standaard in SciPy. Die is minder gevoelig voor scheve verdelingen dan de variant met het gemiddelde.
- **Mann-Whitney U**: exact als een groep hoogstens 8 waarden heeft en er geen gelijke waarden zijn, anders de normale benadering met continuïteitscorrectie en correctie voor gelijke waarden. U is die van de eerste groep.
- **Wilcoxon-rangtekentoets**: verschillen van 0 vallen weg. Tot en met 50 paren exact over alle tekenwisselingen, ook bij gelijke waarden. SciPy doet dat laatste met een permutatietoets, die vanaf 14 paren steekproeven trekt; onze exacte waarde is waar die steekproef naar toe gaat. T is de kleinste van de twee rangsommen.
- **Kruskal-Wallis**: H met correctie voor gelijke waarden, p uit de chi-kwadraatverdeling.
- **Tukey HSD**: de verdeling van de gestudentiseerde spreidingsbreedte uit jStat; intervallen met het 95%-kwantiel daarvan.
- **Pearson en Spearman**: p uit de t-verdeling met n − 2 vrijheidsgraden. Spearman is Pearson op de rangen.

Bij de t-toetsen, de ANOVA en Pearson controleert de site de voorwaarden: normaliteit per groep (bij gepaarde toetsen van de verschillen) en, waar de toets ze aanneemt, gelijke varianties. Bij de Welch-toets slaat de site Levene over, omdat Welch geen gelijke varianties aanneemt. Klopt een voorwaarde niet (p < 0,05), dan stelt de site de rangtoets voor met een knop; hij wisselt nooit zelf (zoals elk voorstel, ADR 0005). Bij minder dan 8 waarden per groep staat erbij dat de controle dan weinig zegt.

De keuzehulp stelt hooguit vier vragen (doel, aantal groepen, gepaard, normale verdeling) en geeft één advies. Voor meer dan twee gepaarde metingen (herhaalde metingen) is er nog geen toets; de hulp zegt dat eerlijk.

Na een ANOVA met drie of meer groepen staat standaard een Tukey-tabel met alle paren (uit te zetten). In een staafdiagram kunnen de sterretjes nu ook uit de Tukey-toets komen, gecorrigeerd voor meerdere vergelijkingen. De standaard blijft Welch tegen de eerste staaf (ADR 0004), zodat bestaande grafieken niet veranderen.

## Overwogen opties

- **Automatisch de rangtoets kiezen als normaliteit faalt**: afgewezen. Een normaliteitstoets bij 3 tot 6 waarden heeft weinig onderscheidend vermogen, en de keuze van een toets hoort bij de onderzoeksvraag, niet bij één p-waarde.
- **Levene met het gemiddelde (het origineel uit 1960)**: afgewezen als standaard; SciPy en de meeste handboeken voor kleine groepen gebruiken de mediaan.
- **Tukey als nieuwe standaard voor de sterretjes**: afgewezen. Dan veranderen bestaande grafieken zonder dat iemand iets deed.
- **Bonferroni in plaats van Tukey**: afgewezen. Tukey is voor alle paren na een ANOVA de gebruikelijke en minder strenge keuze; de roadmap noemt hem.

## Gevolgen

Een toets bewaart nu `posthoc` en een grafiek `starsMethod`. Een oudere versie van StatiViewer kent de nieuwe toetssoorten niet en toont dan geen uitkomst.
