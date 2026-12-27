import { createContext, use } from 'react'
import { Platform, useColorScheme } from 'react-native'
import type { Light } from '../lib/light'

/** One tall face for figures and names, as on a piste sign. Everything you read is in the phone's own face. */
export const FONT = { sign: 'SofiaSansExtraCondensed-ExtraBold' }

/** The tab bar floats over the page on iPhone. On Android the page ends above it. */
export const TABS = Platform.OS === 'android' ? 0 : 58
/** Distance from the edge of the screen to everything on it. */
export const EDGE = 20

const alpha = (hex: string, a: number) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',')},${a})`
/** Pages are the snow under the mountain, so they take their colour from the same light. */
export const colorsIn = (l: Pick<Light, 'page' | 'ink' | 'dark'>) => ({
  bg: l.page, text: l.ink, dim: alpha(l.ink, 0.7), fill: alpha(l.ink, 0.08), line: alpha(l.ink, 0.16), dark: l.dark, card: l.dark ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.72)',
  accent: '#f23a0f', onAccent: '#ffffff', accentText: l.dark ? '#9bd0ff' : '#0a4db8', red: l.dark ? '#ff9088' : '#b3122a',
})
export type Colors = ReturnType<typeof colorsIn>
/** Pages without a mountain follow the phone, light or dark, in the colours of snow by day and by night. */
const DAY: Colors = { ...colorsIn({ page: '#edf1f7', ink: '#0d1b3a', dark: false }), card: '#ffffff' }
const NIGHT: Colors = { ...colorsIn({ page: '#090d18', ink: '#f2f5fb', dark: true }), card: '#171d2d', accentText: '#7db8ff' }
/** Panels on the mountain are dark glass at any hour, so the snow around them stays the brightest thing on the screen. */
export const GLASS = { ...NIGHT, dim: 'rgba(242,245,251,0.72)', fill: 'rgba(255,255,255,0.13)', line: 'rgba(255,255,255,0.18)', card: 'rgba(255,255,255,0.1)', bg: '#1a2747', tint: 'rgba(16,27,58,0.66)', solid: 'rgba(22,34,66,0.94)' }
export const Lit = createContext<Colors | null>(null)
export function useColors(): Colors {
  const system = useColorScheme() === 'dark' ? NIGHT : DAY
  return use(Lit) ?? system
}
