import { describe, expect, it } from 'vitest'
import { columnTimes, elapsed, isTimeColumn, parseDateTime, timeFormat, timeUnit } from './time'

describe('datums en tijden lezen', () => {
  it('kloktijden, datums en beide', () => {
    expect(parseDateTime('9:15')).toEqual({ ms: (9 * 60 + 15) * 60000, hasDate: false, hasTime: true })
    expect(parseDateTime('09:15:30')!.ms).toBe(((9 * 60 + 15) * 60 + 30) * 1000)
    expect(parseDateTime('9-12-2026')).toEqual({ ms: Date.UTC(2026, 11, 9), hasDate: true, hasTime: false })
    expect(parseDateTime('2026-12-09')!.ms).toBe(Date.UTC(2026, 11, 9))
    expect(parseDateTime('9/12/2026 14:30')!.ms).toBe(Date.UTC(2026, 11, 9, 14, 30))
    expect(parseDateTime('2026-12-09T14:30')!.ms).toBe(Date.UTC(2026, 11, 9, 14, 30))
  })
  it('geen tijd: getallen, onzin en datums die niet bestaan', () => {
    for (const s of ['0,5', '12', '25:00', '9:75', '31-2-2026', 'gisteren', '1-1-2026 9:00 extra']) expect(parseDateTime(s), s).toBeNull()
  })
  it('herkent een tijdkolom', () => {
    expect(isTimeColumn(['8:00', '', '9:30'])).toBe(true)
    expect(isTimeColumn(['8:00', 'blanco'])).toBe(false)
    expect(isTimeColumn(['8:00'])).toBe(false)
  })
})

describe('verstreken tijd', () => {
  it('kloktijden lopen over middernacht door', () => {
    expect(elapsed(['22:00', '23:30', '00:15', '', '06:00'], 'h')).toEqual([0, 1.5, 2.25, null, 8])
  })
  it('met datums, in minuten en dagen', () => {
    expect(elapsed(['9-12-2026 08:00', '9-12-2026 08:45', '10-12-2026 08:00'], 'min')).toEqual([0, 45, 1440])
    expect(elapsed(['1-12-2026', '8-12-2026'], 'd')).toEqual([0, 7])
  })
  it('tijden per rij en de eenheid uit de kolom', () => {
    expect(columnTimes(['23:00', '01:00'])).toEqual([23 * 3600000, 25 * 3600000])
    expect([timeUnit('h'), timeUnit('min'), timeUnit('uur'), timeUnit('dagen'), timeUnit('s')]).toEqual(['h', 'min', 'h', 'd', 's'])
  })
  it('labels op de tijdas', () => {
    expect(timeFormat([parseDateTime('8:00')!, parseDateTime('9:00')!])).toBe('%H:%M')
    expect(timeFormat([parseDateTime('1-12-2026')!, parseDateTime('2-12-2026')!])).toBe('%-d-%-m-%Y')
    expect(timeFormat([parseDateTime('1-12-2026 8:00')!, parseDateTime('2-12-2026 8:00')!])).toBe('%-d-%-m %H:%M')
  })
})
