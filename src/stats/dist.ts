import jStatModule from 'jstat'

/** De kansverdelingen uit jStat; de toetsgrootheden rekent de site zelf. */
export interface JStat {
  studentt: { cdf(x: number, df: number): number; inv(p: number, df: number): number; pdf(x: number, df: number): number }
  centralF: { cdf(x: number, df1: number, df2: number): number; inv(p: number, df1: number, df2: number): number }
  chisquare: { cdf(x: number, df: number): number; inv(p: number, df: number): number }
  normal: { cdf(x: number, mean: number, sd: number): number; inv(p: number, mean: number, sd: number): number; pdf(x: number, mean: number, sd: number): number }
  tukey: { cdf(q: number, nmeans: number, df: number): number; inv(p: number, nmeans: number, df: number): number }
  gammaln(x: number): number
  gammafn(x: number): number
  betacf?(x: number, a: number, b: number): number
  ibeta(x: number, a: number, b: number): number
  ibetainv(p: number, a: number, b: number): number
}

export const jStat = (jStatModule as unknown as { jStat: JStat }).jStat
