import { Platform, useColorScheme } from 'react-native'

/** iOS system colours, so the app sits naturally next to Apple's own. One accent: the orange of piste markers. */
const light = {
  dark: false, bg: '#f2f2f7', card: '#ffffff', fill: '#e5e5ea', line: '#d1d1d6', text: '#000000', dim: '#5f5f66',
  accent: '#ff5a1f', accentText: '#c23b05', onAccent: '#1c0a02', tint: '#ffe7dd', red: '#c9190b', chart: '#10241f',
}
export type Colors = typeof light
const dark: Colors = {
  dark: true, bg: '#000000', card: '#1c1c1e', fill: '#2c2c2e', line: '#38383a', text: '#ffffff', dim: '#a1a1a8',
  accent: '#ff6a33', accentText: '#ff8a5c', onAccent: '#1c0a02', tint: '#3a1c10', red: '#ff6961', chart: '#ffffff',
}
/** The raised surfaces of sheets are one step lighter in dark mode, as on iOS. */
const raised: Colors = { ...dark, bg: '#1c1c1e', card: '#2c2c2e', fill: '#3a3a3c', line: '#48484a' }

export const useColors = (sheet = false): Colors => useColorScheme() === 'dark' ? (sheet ? raised : dark) : light

export const rounded = Platform.select({ ios: 'ui-rounded', default: undefined })
