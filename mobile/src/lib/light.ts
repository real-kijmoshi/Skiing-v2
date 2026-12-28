import { sunAt } from '@shared/sun'
import type { Weather } from '@shared/types'

/** The colours of one moment on the mountain. */
export interface Light {
  sun: [azimuth: number, elevation: number]
  sky: [top: string, horizon: string]
  warm: string; shade: string; haze: string; rock: string; wood: string; contour: string
  /** The glow around the sun. */
  glow: string
  /** The page under the mountain: the same snow in the same light. */
  page: string; ink: string; onSky: string; dark: boolean
}
type Key = Omit<Light, 'sun' | 'dark' | 'onSky' | 'ink'>
const KEYS: [elevation: number, Key][] = [
  [-1, { sky: ['#2f3a7a', '#e77f73'], warm: '#d9606a', shade: '#5a63a3', haze: '#e8a29a', rock: '#6a4d68', wood: '#3b3355', glow: '#ff9a7a', contour: '#241d58', page: '#fbd9d0' }],
  [5, { sky: ['#4453a6', '#ff9f73'], warm: '#ff8a50', shade: '#6470b0', haze: '#ffc4a0', rock: '#7a5a66', wood: '#43405c', glow: '#ffd09a', contour: '#2a2560', page: '#ffe6d8' }],
  [12, { sky: ['#2c6fce', '#f6d9b8'], warm: '#f0b684', shade: '#7690c8', haze: '#f3e0cc', rock: '#75686c', wood: '#3f4d5e', glow: '#fff0cf', contour: '#23356f', page: '#f7efe6' }],
  [20, { sky: ['#1f74dc', '#bfe0fb'], warm: '#d6c6a8', shade: '#86a4d6', haze: '#dbeafa', rock: '#6f6a70', wood: '#3a5160', glow: '#ffffff', contour: '#1b3a78', page: '#eef4fc' }],
  [50, { sky: ['#1468d6', '#a9d6fb'], warm: '#c9c0ae', shade: '#93afdc', haze: '#d5e8fb', rock: '#6c686f', wood: '#37505c', glow: '#ffffff', contour: '#1b3a78', page: '#eef4fc' }],
]
const NIGHT: Key = { sky: ['#0a1030', '#2f3f7c'], warm: '#5a6db0', shade: '#2c3a70', haze: '#2b3a72', rock: '#2a2c48', wood: '#141c3a', glow: '#8fa4e8', contour: '#0a1030', page: '#0f1838' }

export const mix = (a: string, b: string, k: number) => '#' + [1, 3, 5].map((i) => {
  const x = parseInt(a.slice(i, i + 2), 16), y = parseInt(b.slice(i, i + 2), 16)
  return Math.round(x + (y - x) * k).toString(16).padStart(2, '0')
}).join('')

/** Light as it was at that time and place. After dusk the moon takes over. */
export function lightAt(t: number, lat: number, lon: number): Light {
  const sun = sunAt(t, lat, lon), e = sun[1]
  if (e < -4) return { ...NIGHT, sun: [150, 38], ink: '#ffffff', onSky: '#ffffff', dark: true }
  const i = Math.max(1, KEYS.findIndex((k) => k[0] >= e)), last = e >= KEYS.at(-1)![0]
  const [ea, a] = KEYS[last ? KEYS.length - 1 : i - 1]!, [eb, b] = KEYS[last ? KEYS.length - 1 : i]!
  const k = eb === ea ? 0 : Math.min(1, Math.max(0, (e - ea) / (eb - ea)))
  const m = (f: Exclude<keyof Key, 'sky'>) => mix(a[f], b[f], k)
  return {
    // Just above the horizon the shadows of the next ridge would cover everything.
    sun: [sun[0], Math.max(4, e)], sky: [mix(a.sky[0], b.sky[0], k), mix(a.sky[1], b.sky[1], k)],
    warm: m('warm'), shade: m('shade'), haze: m('haze'), rock: m('rock'), wood: m('wood'), glow: m('glow'), contour: m('contour'), page: m('page'), ink: '#0d1b3a', onSky: '#ffffff', dark: false,
  }
}

/** What is in the air, each from 0 to 1. `drift` is how hard the wind blows it sideways. */
export interface Air { cloud: number; fog: number; snow: number; rain: number; drift: number }
/** WMO weather codes as something you can see. */
export function airOf(w: Pick<Weather, 'code' | 'wind'> | null | undefined): Air | null {
  if (!w || w.code < 2) return null
  const { code } = w, drift = Math.min(1, w.wind / 18)
  if (code === 2) return { cloud: 0.3, fog: 0, snow: 0, rain: 0, drift }
  if (code === 3) return { cloud: 0.75, fog: 0.2, snow: 0, rain: 0, drift }
  if (code < 50) return { cloud: 0.7, fog: 1, snow: 0, rain: 0, drift }
  const snow = code === 85 ? 0.55 : code === 86 ? 1 : code >= 71 && code <= 77 ? [0.35, 0.35, 0.65, 0.65, 1, 1, 0.35][code - 71]! : 0
  if (snow) return { cloud: 0.65 + snow * 0.3, fog: 0.25 + snow * 0.35, snow, rain: 0, drift }
  const rain = [51, 56, 61, 66, 80].includes(code) ? 0.4 : code >= 95 || [55, 57, 65, 67, 82].includes(code) ? 1 : 0.7
  return { cloud: 0.95, fog: 0.35, snow: 0, rain, drift }
}
/** The same light under clouds: less sun, softer shadows, a paler sky. */
export function under(l: Light, air: Air | null): Light {
  if (!air) return l
  const k = air.cloud * 0.8, grey = l.dark ? '#232c4c' : '#aebbcd', pale = l.dark ? '#36436f' : '#dde4ee'
  return { ...l, sky: [mix(l.sky[0], l.dark ? '#141b38' : '#7f93b0', k), mix(l.sky[1], pale, k)], warm: mix(l.warm, l.dark ? '#46568c' : '#6f7078', k), shade: mix(l.shade, l.dark ? '#36457c' : grey, k), haze: mix(l.haze, pale, Math.max(k, air.fog * 0.8)), glow: mix(l.glow, pale, k) }
}
