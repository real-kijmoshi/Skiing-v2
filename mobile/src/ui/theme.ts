/** Glass over the mountain. The app is dark on every phone because the map is always behind it. */
const colors = {
  bg: '#0b1528', card: 'rgba(255,255,255,0.09)', fill: 'rgba(255,255,255,0.15)', line: 'rgba(255,255,255,0.15)', text: '#ffffff', dim: 'rgba(232,240,255,0.74)',
  accent: '#ffffff', accentText: '#9bd0ff', onAccent: '#0b1528', red: '#ff9088', glass: 'rgba(16,28,54,0.62)', solid: 'rgba(20,33,62,0.94)',
}
export type Colors = typeof colors
export const useColors = (): Colors => colors
