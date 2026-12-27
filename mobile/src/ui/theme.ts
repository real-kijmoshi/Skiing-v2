import { useColorScheme } from 'react-native'
import { LIGHTS, type LightName } from '../lib/mountain'

/** Snow, glacier shadow and the coral of alpenglow. */
const light = {
  dark: false, bg: '#eaf2fb', card: '#ffffff', fill: '#d9e6f5', line: '#cfdeef', text: '#0c1c3a', dim: '#4a5f86',
  accent: '#ff6246', accentText: '#c4310f', onAccent: '#24060a', tint: '#ffe0d8', red: '#c41e2c', chart: '#2f6fd0',
}
export type Colors = typeof light
const dark: Colors = {
  dark: true, bg: '#0a1433', card: '#16244d', fill: '#22335f', line: '#2b3d6c', text: '#f3f7ff', dim: '#a9b9dc',
  accent: '#ff7355', accentText: '#ff9a82', onAccent: '#24060a', tint: '#4a2540', red: '#ff8087', chart: '#8fc0ff',
}
export const useColors = (): Colors => (useColorScheme() === 'dark' ? dark : light)

/** Colours for screens that sit inside a mountain scene, whatever the system appearance. */
export const sceneColors = (l: LightName): Colors => ({
  dark: true, bg: LIGHTS[l].trees[2], card: 'rgba(255,255,255,0.09)', fill: 'rgba(255,255,255,0.15)', line: 'rgba(255,255,255,0.14)',
  text: '#ffffff', dim: 'rgba(255,255,255,0.74)', accent: '#ff7355', accentText: '#ffa48f', onAccent: '#24060a', tint: '#4a2540', red: '#ffa0a5', chart: '#ffffff',
})

export const display = 'BigShoulders_900Black'
export const numerals = 'BigShoulders_800ExtraBold'
