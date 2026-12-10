import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import type { BuiltTable } from '../tables/table'
import { htmlToText, markdownZip, reportToMarkdown, tableMarkdown } from './markdown'
import type { Report } from './report'

const table: BuiltTable = { keys: ['a', 'b'], headers: ['Groep', 'Gewicht (g)'], rows: [['ctrl', '5,03'], ['a|b', '4,66']], values: [], align: ['left', 'right'], decimals: [], notes: ['Noot. n = 10.'] }
const report: Report = {
  title: 'Proef',
  lang: 'nl',
  blocks: [
    { kind: 'title', text: 'Proef', sub: 'Gemaakt op 10 december 2026' },
    { kind: 'heading', text: 'Resultaten' },
    { kind: 'text', text: 'De groei verschilde.' },
    { kind: 'table', id: 't', number: 1, prefix: 'Tabel 1.', caption: 'Gewicht per groep', table, render: {} },
    { kind: 'image', id: 'f', number: 1, prefix: 'Figuur 1.', caption: 'Groei', source: { svg: '' }, alt: 'Staafdiagram van gewicht' },
  ],
}

describe('Markdown en Quarto (v0.53.0)', () => {
  it('pipe-tabel met uitlijning en een ge-escapete |', () => {
    expect(tableMarkdown(table)).toBe('| Groep | Gewicht (g) |\n|:---|---:|\n| ctrl | 5,03 |\n| a' + String.fromCharCode(92) + '|b | 4,66 |')
  })

  it('Markdown: nummers als tekst, figuur met alt-tekst', () => {
    const md = reportToMarkdown(report, new Map([['f', 'figuren/figuur-1.png']]), false)
    expect(md).toContain('# Proef\n\n*Gemaakt op 10 december 2026*\n\n## Resultaten')
    expect(md).toContain('**Tabel 1.** Gewicht per groep\n\n| Groep')
    expect(md).toContain('*Noot. n = 10.*')
    expect(md).toContain('![Staafdiagram van gewicht](figuren/figuur-1.png)\n\n**Figuur 1.** Groei')
  })

  it('Quarto: YAML-kop en labels voor kruisverwijzingen', () => {
    const qmd = reportToMarkdown(report, new Map([['f', 'figuren/figuur-1.png']]), true)
    expect(qmd.startsWith('---\ntitle: "Proef"\nsubtitle: "Gemaakt op 10 december 2026"\nlang: nl\n')).toBe(true)
    expect(qmd).toContain(': Gewicht per groep {#tbl-1}')
    expect(qmd).toContain('![Groei](figuren/figuur-1.png){#fig-1 fig-alt="Staafdiagram van gewicht"}')
  })

  it('zip met het tekstbestand en de figuren', () => {
    const files = unzipSync(markdownZip(report, new Map([['f', new Uint8Array([137, 80, 78, 71])]]), true, 'Verslag Proef'))
    expect(Object.keys(files).sort()).toEqual(['Verslag Proef.qmd', 'figuren/figuur-1.png'])
    expect(strFromU8(files['Verslag Proef.qmd']!)).toContain('{#fig-1')
  })
})

describe('platte tekst voor het klembord (v0.55.1)', () => {
  it('zet blokken op een eigen regel en cellen met een tab ertussen', () => {
    const html = '<h1>Titel</h1><p>Ondertitel</p><table><tr><th>a</th><th>b</th></tr><tr><td>1</td><td>2</td></tr></table><p>Eind<br>regel</p>'
    expect(htmlToText(html)).toBe('Titel\nOndertitel\na\tb\n1\t2\n\nEind\nregel')
  })
})
