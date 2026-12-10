import { type Chart, newChart } from '../charts/builder'
import { type Dataset, datasetFromRows } from '../data/dataset'
import type { Project } from '../projects'
import { type TestKind, type TestOut, newTest } from '../stats/testOut'

/**
 * Voorbeeldprojecten (v0.37.0, ADR 0029). Elk voorbeeld laat een veelvoorkomende proef zien met een passende
 * grafiek en toets. De gegevens zijn verzonnen (met ruis gemaakt), maar liggen in een realistisch bereik.
 */
export const EXAMPLES = ['growth', 'bradford', 'treatments', 'crosstab', 'paired', 'methods'] as const
export type ExampleId = (typeof EXAMPLES)[number]
type Lang = 'nl' | 'en'

interface Spec {
  name: [string, string]
  text: [string, string]
  notes: [string, string]
  dataset: [string, string]
  header: [string[], string[]]
  rows: (string | number)[][]
  charts: { type: Chart['type']; name: [string, string]; caption: [string, string]; y?: number[]; x?: number }[]
  tests: { kind: TestKind; name: [string, string]; series: number[] }[]
}

const SPECS: Record<ExampleId, Spec> = {
  growth: {
    name: ['Groeicurve van E. coli', 'Growth curve of E. coli'],
    text: ['OD600 elk half uur in drievoud: lijndiagram, groeisnelheid en verdubbelingstijd.', 'OD600 every half hour in triplicate: line chart, growth rate and doubling time.'],
    notes: [
      'E. coli in LB bij 37 °C, OD600 elk half uur in drievoud. Kijk bij Statistiek naar de groeisnelheid en de verdubbelingstijd in de log-fase. De gegevens zijn verzonnen.',
      'E. coli in LB at 37 °C, OD600 every half hour in triplicate. See Statistics for the growth rate and doubling time in the log phase. The data are made up.',
    ],
    dataset: ['Groeicurve', 'Growth curve'],
    header: [['Tijd (h)', 'OD600 1', 'OD600 2', 'OD600 3'], ['Time (h)', 'OD600 1', 'OD600 2', 'OD600 3']],
    rows: [
      [0, 0.05, 0.051, 0.049], [0.5, 0.076, 0.077, 0.075], [1, 0.122, 0.128, 0.119], [1.5, 0.18, 0.188, 0.187], [2, 0.274, 0.262, 0.272],
      [2.5, 0.397, 0.366, 0.38], [3, 0.484, 0.496, 0.485], [3.5, 0.665, 0.637, 0.678], [4, 0.818, 0.807, 0.731], [4.5, 0.917, 0.935, 0.941],
      [5, 0.972, 1.015, 0.995], [5.5, 1.071, 1.154, 1.071], [6, 1.156, 1.198, 1.13],
    ],
    charts: [{ type: 'line', name: ['Groeicurve', 'Growth curve'], caption: ['OD600 van E. coli bij 37 °C (gemiddelde ± SD, n = 3).', 'OD600 of E. coli at 37 °C (mean ± SD, n = 3).'] }],
    tests: [],
  },
  bradford: {
    name: ['Eiwitbepaling met een ijklijn', 'Protein assay with a calibration curve'],
    text: ['Bradford-ijklijn met BSA in duplo: spreidingsdiagram met rechte lijn, R² en terugrekenen.', 'Bradford calibration curve with BSA in duplicate: scatter plot with straight line, R² and back-calculation.'],
    notes: [
      'Bradford-test met BSA-standaarden in duplo, absorbantie bij 595 nm. Bij Statistiek staan de vergelijking, R², de detectiegrens en het terugrekenen van een gemeten absorbantie. De gegevens zijn verzonnen.',
      'Bradford assay with BSA standards in duplicate, absorbance at 595 nm. Statistics shows the equation, R², the limit of detection and back-calculation of a measured absorbance. The data are made up.',
    ],
    dataset: ['IJklijn BSA', 'BSA calibration'],
    header: [['BSA (µg/mL)', 'A595 1', 'A595 2'], ['BSA (µg/mL)', 'A595 1', 'A595 2']],
    rows: [[0, 0.011, 0.013], [100, 0.104, 0.088], [200, 0.192, 0.208], [400, 0.342, 0.371], [600, 0.522, 0.513], [800, 0.695, 0.68], [1000, 0.798, 0.813]],
    charts: [{ type: 'scatter', name: ['IJklijn', 'Calibration curve'], caption: ['IJklijn van BSA in de Bradford-test (gemiddelde van duplo).', 'BSA calibration curve in the Bradford assay (mean of duplicates).'] }],
    tests: [],
  },
  treatments: {
    name: ['Drie antibiotica vergelijken', 'Comparing three antibiotics'],
    text: ['Remzones van drie middelen, zes platen elk: beeswarm, one-way ANOVA met Tukey.', 'Inhibition zones of three compounds, six plates each: beeswarm, one-way ANOVA with Tukey.'],
    notes: [
      'Diameter van de remzone (mm) rond schijfjes met drie antibiotica, zes platen per middel. De ANOVA zegt of de gemiddelden verschillen, de Tukey-toets tussen welke middelen. De gegevens zijn verzonnen.',
      'Diameter of the inhibition zone (mm) around discs with three antibiotics, six plates per compound. The ANOVA says whether the means differ, the Tukey test between which compounds. The data are made up.',
    ],
    dataset: ['Remzones', 'Inhibition zones'],
    header: [['Plaat', 'Ampicilline (mm)', 'Tetracycline (mm)', 'Gentamicine (mm)'], ['Plate', 'Ampicillin (mm)', 'Tetracycline (mm)', 'Gentamicin (mm)']],
    rows: [['P1', 14.8, 20.6, 17.5], ['P2', 14.0, 21.8, 19.2], ['P3', 15.0, 20.9, 19.6], ['P4', 14.1, 21.7, 15.7], ['P5', 14.9, 19.8, 16.5], ['P6', 15.8, 20.7, 18.8]],
    charts: [{ type: 'beeswarm', name: ['Remzones', 'Inhibition zones'], caption: ['Remzone per antibioticum (n = 6 platen).', 'Inhibition zone per antibiotic (n = 6 plates).'], y: [1, 2, 3] }],
    tests: [{ kind: 'anova', name: ['ANOVA remzones', 'ANOVA inhibition zones'], series: [1, 2, 3] }],
  },
  crosstab: {
    name: ['Resistentie in een kruistabel', 'Resistance in a contingency table'],
    text: ['Resistente en gevoelige isolaten per herkomst: staafdiagram en chi-kwadraattoets.', 'Resistant and susceptible isolates per origin: bar chart and chi-square test.'],
    notes: [
      'Aantal resistente en gevoelige isolaten per herkomst. De chi-kwadraattoets kijkt of resistentie samenhangt met de herkomst; daarvoor staan in de tabel echte aantallen, geen percentages. De gegevens zijn verzonnen.',
      'Number of resistant and susceptible isolates per origin. The chi-square test asks whether resistance is related to origin; that is why the table holds real counts, not percentages. The data are made up.',
    ],
    dataset: ['Resistentie', 'Resistance'],
    header: [['Herkomst', 'Resistent', 'Gevoelig'], ['Origin', 'Resistant', 'Susceptible']],
    rows: [['Ziekenhuis|Hospital', 18, 42], ['Huisarts|General practice', 7, 63], ['Verpleeghuis|Nursing home', 12, 28]],
    charts: [{ type: 'bar', name: ['Resistentie', 'Resistance'], caption: ['Aantal isolaten per herkomst.', 'Number of isolates per origin.'], x: 0, y: [1, 2] }],
    tests: [{ kind: 'chisq', name: ['Chi-kwadraat', 'Chi-square'], series: [1, 2] }],
  },
  paired: {
    name: ['Hartslag voor en na inspanning', 'Heart rate before and after exercise'],
    text: ['Tien proefpersonen twee keer gemeten: gepaarde t-toets en Wilcoxon.', 'Ten volunteers measured twice: paired t-test and Wilcoxon.'],
    notes: [
      'Hartslag van tien proefpersonen in rust en direct na inspanning. Omdat dezelfde personen twee keer zijn gemeten, is een gepaarde toets nodig. De gegevens zijn verzonnen.',
      'Heart rate of ten volunteers at rest and directly after exercise. Because the same people were measured twice, a paired test is needed. The data are made up.',
    ],
    dataset: ['Hartslag', 'Heart rate'],
    header: [['Proefpersoon', 'Rust (slagen/min)', 'Na inspanning (slagen/min)'], ['Volunteer', 'Rest (beats/min)', 'After exercise (beats/min)']],
    rows: [['P01', 62, 90], ['P02', 69, 85], ['P03', 84, 107], ['P04', 62, 86], ['P05', 64, 80], ['P06', 69, 95], ['P07', 71, 88], ['P08', 67, 99], ['P09', 67, 93], ['P10', 73, 98]],
    charts: [{ type: 'beeswarm', name: ['Hartslag', 'Heart rate'], caption: ['Hartslag in rust en na inspanning (n = 10).', 'Heart rate at rest and after exercise (n = 10).'], y: [1, 2] }],
    tests: [
      { kind: 'paired', name: ['Gepaarde t-toets', 'Paired t-test'], series: [1, 2] },
      { kind: 'wilcoxon', name: ['Wilcoxon', 'Wilcoxon'], series: [1, 2] },
    ],
  },
  methods: {
    name: ['Twee meetmethoden vergelijken', 'Comparing two measurement methods'],
    text: ['Alcohol in bloed met GC en een enzymtest: spreidingsdiagram, Pearson en Bland-Altman.', 'Blood alcohol by GC and an enzymatic assay: scatter plot, Pearson and Bland-Altman.'],
    notes: [
      'Alcoholgehalte (g/L) in vijftien bloedmonsters, gemeten met gaschromatografie en met een enzymatische test. Een hoge correlatie zegt nog niet dat de methoden overeenkomen; Bland-Altman laat de bias en de grenzen van overeenstemming zien. De gegevens zijn verzonnen.',
      'Alcohol content (g/L) of fifteen blood samples, measured by gas chromatography and by an enzymatic assay. A high correlation does not yet mean the methods agree; Bland-Altman shows the bias and the limits of agreement. The data are made up.',
    ],
    dataset: ['Methodevergelijking', 'Method comparison'],
    header: [['Monster', 'GC (g/L)', 'Enzym (g/L)'], ['Sample', 'GC (g/L)', 'Enzyme (g/L)']],
    rows: [
      ['M01', 2.12, 2.2], ['M02', 1.66, 1.7], ['M03', 0.49, 0.59], ['M04', 2.06, 2.18], ['M05', 2.28, 2.37], ['M06', 2.19, 2.32], ['M07', 1.45, 1.49], ['M08', 0.52, 0.62],
      ['M09', 0.62, 0.66], ['M10', 2.24, 2.36], ['M11', 1.42, 1.41], ['M12', 0.6, 0.66], ['M13', 2.14, 2.12], ['M14', 1.61, 1.56], ['M15', 1.45, 1.5],
    ],
    charts: [{ type: 'scatter', name: ['GC tegen enzym', 'GC versus enzyme'], caption: ['Alcoholgehalte gemeten met twee methoden (n = 15).', 'Alcohol content measured by two methods (n = 15).'], x: 1, y: [2] }],
    tests: [
      { kind: 'blandaltman', name: ['Bland-Altman', 'Bland-Altman'], series: [1, 2] },
      { kind: 'pearson', name: ['Pearson', 'Pearson'], series: [1, 2] },
    ],
  },
}

const pick = (pair: [string, string], lang: Lang) => pair[lang === 'nl' ? 0 : 1]
/** Getallen met het decimaalteken van de taal; tekst als 'nl|en' in de juiste taal. */
const cell = (v: string | number, lang: Lang) => (typeof v === 'number' ? String(v).replace('.', lang === 'nl' ? ',' : '.') : v.includes('|') ? pick(v.split('|') as [string, string], lang) : v)

export function exampleInfo(id: ExampleId, lang: Lang) {
  return { name: pick(SPECS[id].name, lang), text: pick(SPECS[id].text, lang) }
}

/** Een nieuw project met het voorbeeld, in de taal van de site. */
export function exampleProject(id: ExampleId, lang: Lang, now = Date.now()): Project {
  const spec = SPECS[id]
  const ds: Dataset = datasetFromRows(pick(spec.dataset, lang), [spec.header[lang === 'nl' ? 0 : 1], ...spec.rows.map((r) => r.map((v) => cell(v, lang)))], true)
  ds.notes = pick(spec.notes, lang)
  const ref = (i: number) => (ds.columns[i]!.group ? `g:${ds.columns[i]!.group}` : `c:${ds.columns[i]!.id}`)
  const charts: Chart[] = spec.charts.map((c) => {
    const chart = newChart(ds, c.type, pick(c.name, lang))
    if (c.x !== undefined) chart.x = ref(c.x)
    if (c.y) chart.y = c.y.map(ref)
    chart.caption = pick(c.caption, lang)
    return chart
  })
  const tests: TestOut[] = spec.tests.map((t) => ({ ...newTest(ds, t.kind, pick(t.name, lang)), series: t.series.map(ref) }))
  ds.currentOutput = charts[0]?.id ?? tests[0]?.id ?? 'stats'
  return { id: crypto.randomUUID(), name: pick(spec.name, lang), createdAt: now, updatedAt: now, datasets: [ds], currentDatasetId: ds.id, charts, tests, labels: [lang === 'nl' ? 'Voorbeeld' : 'Example'] }
}
