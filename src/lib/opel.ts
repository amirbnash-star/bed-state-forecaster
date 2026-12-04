// OPEL 2024–26 acute parameters, Appendix B. Only 2 of the 9 parameters, so never a full OPEL level.
export type OpelPoints = 0 | 1 | 2 | 3;

export const opelOcc = (o: number): OpelPoints => (o > 0.98 ? 3 : o > 0.92 ? 2 : o > 0.85 ? 1 : 0);
export const opelNctr = (f: number): OpelPoints => (f > 0.2 ? 3 : f > 0.15 ? 2 : f > 0.1 ? 1 : 0);

export const LVL_COL = ['var(--good)', 'var(--warning)', 'var(--serious)', 'var(--critical)'] as const;
export const LVL_NAME = ['0 points', '1 point', '2 points', '3 points'] as const;
export const OCC_BAND = ['≤85%', '>85–92%', '>92–98%', '>98%'] as const;
export const NCTR_BAND = ['≤10%', '>10–15%', '>15–20%', '>20%'] as const;
