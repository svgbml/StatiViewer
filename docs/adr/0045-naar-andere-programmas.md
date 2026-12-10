# Naar andere programma's (v0.53.0)

Vier uitvoerbestanden, elk in een eigen module in `src/export/`. Alle vier lezen alleen het project.

- **Excel met werkende formules** (177, `excelFormulas.ts`): per dataset twee tabbladen.
  - Het tabblad met gegevens krijgt bij berekende kolommen een Excel-formule. Dat gaat voor gemiddelde, SD, CV, geometrisch gemiddelde, log10/ln, vermenigvuldigen en delen, cumulatieve som, verschil en terugrekenen met de standaardreeks (met verdunning).
  - Elke formule krijgt een controle `IF(COUNT(…)<n,"",…)`. Waar de site een lege cel laat, blijft de Excel-cel ook leeg; er komt dus geen #DEEL/0!.
  - Wat Excel niet eenvoudig kan, gaat als waarde mee: vrije formules, een bereik of weging bij de ijklijn, eenheden omrekenen. Dat geldt ook voor onzekerheden.
  - Uitgesloten waarden staan er als tekst in (⊘0,400). Excel slaat tekst over in GEMIDDELDE, STDEV en HELLING, net zoals de site uitgesloten waarden overslaat.
  - Het tweede tabblad heeft per reeks AANTAL, GEMIDDELDE, STDEV, MIN en MAX, en de rechte lijn met HELLING, SNIJPUNT en RKWADRAAT. Alles staat er als formule.
  - Getoetst door het werkboek door te rekenen met de Python-bibliotheek `formulas`, die rekent zoals Excel. 109 cellen van dertien soorten formules kwamen overeen met `evaluate` van de site, tot op afrondingsfouten (2·10⁻¹⁶).
  - Eén bekend verschil: de site legt een ijklijn door de afgeronde cellen van een berekende kolom, Excel door de onafgeronde waarden. Het verschil zit in het vierde significante cijfer. Excel krijgt daarom hetzelfde getalformaat als de site en toont zo dezelfde decimalen.
- **R- en Python-script** (179, `scripts.ts`): de gegevens staan als CSV in het script, zodat het zonder andere bestanden draait.
  - Python gebruikt pandas en SciPy met precies dezelfde varianten als de site, want de site volgt de standaard van SciPy.
  - R gebruikt base R met de opties die daar het dichtst bij komen. Zo is er geen Yates-correctie, en de Mann-Whitney is exact bij hoogstens 8 waarden zonder gelijke waarden.
  - Getoetst door het Python-script te draaien op een project met dertien toetsen en een ijklijn. Alle p-waarden, de helling en R² kwamen tot op 10⁻¹¹ overeen.
  - R is niet getoetst, want R staat niet op de bouwmachine.
  - Bij de Wilcoxon-rangtekentoets met gelijke verschillen rekent R niet exact en de site wel; het script zegt dat erbij.
  - Toetsen die (nog) niet in het script staan, krijgen een regel commentaar: tweeweg-ANOVA, herhaalde metingen, ANCOVA, permutatie, Bland-Altman en Hardy-Weinberg.
- **Markdown en Quarto** (180, `markdown.ts`): een zip met het tekstbestand en de figuren als PNG.
  - Tabellen worden pipe-tabellen.
  - Quarto krijgt een YAML-kop en labels (`#tbl-1`, `#fig-1` met `fig-alt`), zodat het zelf nummert. Markdown krijgt de nummers als tekst.
- **Google Docs** (178): er is geen API zonder inlog. Het verslag gaat daarom als HTML met de figuren erin naar het klembord, en de student plakt het in een leeg document.
  - Het klembord krijgt de belofte meteen bij de klik, omdat Safari dat vereist.
  - De figuren zijn 150 dpi, zodat het plakken vlot blijft.
