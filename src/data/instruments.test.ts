import { describe, expect, it } from 'vitest'
import { detectInstrument } from './instruments'
import { parseLabText } from './lab'

const words = {
  well: 'Well',
  sample: 'Monster',
  target: 'Target',
  task: 'Taak',
  retention: 'Retentietijd',
  undetermined: (w: string) => `Geen Cq: ${w}`,
  otherTables: (n: number) => `${n} andere tabellen`,
}

describe('exports van apparaten (v0.41.0)', () => {
  it('Bio-Rad CFX: Quantification Cq Results met een lege eerste kolom en NaN', () => {
    const text = [
      ',Well,Fluor,Target,Content,Sample,Biological Set Name,Cq,Cq Mean,Cq Std. Dev,Starting Quantity (SQ)',
      ',A01,SYBR,GAPDH,Unkn,Controle,,18.23,18.25,0.03,',
      ',A02,SYBR,GAPDH,Unkn,Controle,,18.27,18.25,0.03,',
      ',B01,SYBR,IL6,Unkn,Controle,,NaN,,,',
      ',H12,SYBR,IL6,NTC,,,NaN,,,',
    ].join('\n')
    const r = detectInstrument(parseLabText(text), words)!
    expect(r.kind).toBe('qpcr')
    expect(r.rows[0]).toEqual(['Well', 'Monster', 'Target', 'Taak', 'Cq'])
    expect(r.rows[1]).toEqual(['A01', 'Controle', 'GAPDH', 'Unkn', '18.23'])
    expect(r.rows[3]).toEqual(['B01', 'Controle', 'IL6', 'Unkn', ''])
    expect(r.undetermined).toBe(2)
    expect(r.notes).toEqual(['Geen Cq: B01, H12'])
  })

  it('QuantStudio: kopregels met *, [Results], CT met Cyrillische т, Omit en Undetermined', () => {
    const text = [
      '* Block Type = 96-Well Block (0.2mL)',
      '* Experiment Name = proef 3',
      '',
      '[Results]',
      'Well\tWell Position\tOmit\tSample Name\tTarget Name\tTask\tReporter\tCт\tCт Mean\tCт SD',
      '1\tA1\tfalse\tControle\tGAPDH\tUNKNOWN\tSYBR\t18.234\t18.2\t0.01',
      '2\tA2\ttrue\tControle\tGAPDH\tUNKNOWN\tSYBR\t25.000\t18.2\t0.01',
      '3\tA3\tfalse\tBehandeld\tIL6\tUNKNOWN\tSYBR\tUndetermined\t\t',
      '',
      '[Amplification Data]',
      'Well\tCycle\tTarget Name\tRn\tDelta Rn',
      '1\t1\tGAPDH\t0.5\t0.01',
    ].join('\n')
    const r = detectInstrument(parseLabText(text), words)!
    expect(r.kind).toBe('qpcr')
    expect(r.rows).toEqual([
      ['Well', 'Monster', 'Target', 'Taak', 'Cq'],
      ['A1', 'Controle', 'GAPDH', 'UNKNOWN', '18.234'],
      ['A3', 'Behandeld', 'IL6', 'UNKNOWN', ''],
    ])
  })

  it('Shimadzu: piektabel met titel, retentietijd in minuten en Area%', () => {
    const text = [
      '[Header]',
      'Application Name\tLabSolutions',
      '[Peak Table(Detector A)]',
      '# of Peaks\t2',
      'Peak#\tR.Time\tI.Time\tF.Time\tArea\tHeight\tArea%\tName',
      '1\t2.345\t2.2\t2.5\t12345\t2345\t40.1\tcafeïne',
      '2\t4.567\t4.4\t4.8\t18432\t3011\t59.9\ttheobromine',
      '[Peak Table(Detector B)]',
      'Peak#\tR.Time\tArea',
      '1\t2.3\t99',
    ].join('\n')
    const r = detectInstrument(parseLabText(text), words)!
    expect(r.kind).toBe('peaks')
    expect(r.rows[0]).toEqual(['Peak#', 'Retentietijd (min)', 'I.Time', 'F.Time', 'Area', 'Height', 'Area (%)', 'Name'])
    expect(r.rows).toHaveLength(3)
    expect(r.notes).toEqual(['Peak Table(Detector A)', '1 andere tabellen'])
  })

  it('Agilent: RetTime [min] tussen andere regels', () => {
    const text = ['Signal 1: DAD1 A, Sig=254,4', 'Peak,RetTime [min],Type,Width [min],Area,Height,Area %', '1,1.234,BB,0.05,100.5,20.1,33.3', '2,2.468,BV,0.06,201,30.2,66.7', 'Totals :,,,,301.5,50.3'].join('\n')
    const r = detectInstrument(parseLabText(text), words)!
    expect(r.rows[0]).toEqual(['Peak', 'Retentietijd (min)', 'Type', 'Width [min]', 'Area', 'Height', 'Area (%)'])
    expect(r.rows).toHaveLength(3)
  })

  it('ImageJ: de rijnummerkolom zonder kop valt weg', () => {
    const text = [' ,Label,Area,Mean,IntDen', '1,cel.tif,120,45.5,5460', '2,cel.tif,98,50.1,4909.8'].join('\n')
    const r = detectInstrument(parseLabText(text), words)!
    expect(r.kind).toBe('imagej')
    expect(r.rows).toEqual([
      ['Label', 'Area', 'Mean', 'IntDen'],
      ['cel.tif', '120', '45.5', '5460'],
      ['cel.tif', '98', '50.1', '4909.8'],
    ])
  })

  it('een gewone tabel is geen apparaatexport', () => {
    expect(detectInstrument([['Tijd (min)', 'OD'], ['0', '0,1'], ['30', '0,2']], words)).toBeNull()
  })
})
