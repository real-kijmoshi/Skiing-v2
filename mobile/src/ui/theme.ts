import { useColorScheme } from 'react-native'

/** The iOS system palette, with a slightly darker blue so text on it stays readable. */
const light = {
  dark: false, bg: '#f2f2f7', card: '#ffffff', fill: '#e6e6eb', line: '#d1d1d6', text: '#000000', dim: '#66666c',
  accent: '#006ce0', accentText: '#0064d2', onAccent: '#ffffff', red: '#d70015',
}
export type Colors = typeof light
const dark: Colors = {
  dark: true, bg: '#000000', card: '#1c1c1e', fill: '#2c2c2e', line: '#38383a', text: '#ffffff', dim: '#a0a0a7',
  accent: '#0a72e8', accentText: '#4aa3ff', onAccent: '#ffffff', red: '#ff6961',
}
export const useColors = (): Colors => (useColorScheme() === 'dark' ? dark : light)
