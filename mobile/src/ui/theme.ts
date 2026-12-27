import { createContext, use } from 'react'
import { lightAt, type Light } from '../lib/light'

/** One tall face for figures and names, as on a piste sign, and one plain face for everything else. */
export const FONT = { sign: 'SofiaSansExtraCondensed-ExtraBold', text: 'MonaSans-Medium', bold: 'MonaSans-Bold' }

/** Distance from the edge of the screen to everything on it. */
export const EDGE = 24

const alpha = (hex: string, a: number) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',')},${a})`
/** Pages are the snow under the mountain, so they take their colour from the same light. */
export const colorsIn = (l: Pick<Light, 'page' | 'ink' | 'dark'>) => ({
  bg: l.page, text: l.ink, dim: alpha(l.ink, 0.7), fill: alpha(l.ink, 0.08), line: alpha(l.ink, 0.16), dark: l.dark,
  accent: '#f23a0f', onAccent: '#ffffff', accentText: l.dark ? '#9bd0ff' : '#0a4db8', red: l.dark ? '#ff9088' : '#b3122a',
})
export type Colors = ReturnType<typeof colorsIn>
/** Midday in January, for pages without a mountain. */
export const DAYLIGHT = lightAt(Date.UTC(2026, 0, 15, 11, 30), 46, 7.7)
export const Lit = createContext<Colors>(colorsIn(DAYLIGHT))
export const useColors = () => use(Lit)
