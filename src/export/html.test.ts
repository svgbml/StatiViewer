import { describe, expect, it } from 'vitest'
import { compile } from 'vega-lite'
import { datasetFromRows } from '../data/dataset'
import { buildSpec, newChart } from '../charts/builder'
import { chartHtml, interactiveSpec, scriptJson } from './html'

describe('interactieve HTML (v0.34.0)', () => {
  const ds = datasetFromRows('D', [['x', 'y'], ['1', '2'], ['2', '3'], ['3', '5']], true)
  const opts = { locale: 'nl', words: { count: 'Aantal', value: 'Waarde' } }

  it('voegt tooltips en zoomen toe en blijft te compileren', () => {
    const c = newChart(ds, 'scatter', 'G')
    c.show.trendline = true
    const spec = interactiveSpec(buildSpec(ds, c, opts), true)
    expect(JSON.stringify(spec)).toContain('"bind":"scales"')
    // Alle lagen knippen af op het grafiekvlak, anders schuift de titel mee bij inzoomen.
    expect(JSON.stringify(spec)).not.toContain('"clip":false')
    const vg = compile(spec).spec as { signals?: { name: string }[] }
    expect(JSON.stringify(vg)).toContain('zoom')
  })

  it('zonder zoomen alleen tooltips', () => {
    const c = newChart(ds, 'bar', 'G')
    const spec = interactiveSpec(buildSpec(ds, c, opts), false) as { config: { mark: { tooltip: boolean } } }
    expect(spec.config.mark.tooltip).toBe(true)
    expect(JSON.stringify(spec)).not.toContain('bind')
  })

  it('JSON kan het scriptblok niet sluiten', () => {
    const s = scriptJson({ a: '</script><script>alert(1)</script>', b: '\u2028' })
    expect(s).not.toContain('</script')
    expect(s).not.toContain('\u2028')
    expect(JSON.parse(s)).toEqual({ a: '</script><script>alert(1)</script>', b: '\u2028' })
  })

  it('escapet titel en bijschrift en sluit vega niet voortijdig af', () => {
    const html = chartHtml({ title: '<b>x</b>', caption: 'a & <i>b</i>', vegaSpec: { t: '</script>' }, numberLocale: {}, vegaJs: 'var s="</script>";', lang: 'nl', hint: 'Zoom' })
    expect(html).toContain('<title>&lt;b&gt;x&lt;/b&gt;</title>')
    expect(html).toContain('<p>a &amp; &lt;i&gt;b&lt;/i&gt;</p>')
    expect(html.match(/<\/script>/g)).toHaveLength(2)
    expect(html).toContain('lang="nl"')
  })
})
