import { unpack, type Terrain } from '@shared/terrain'
import type { View } from './camera'
import { MATTERHORN } from './matterhorn'

let terrain: Terrain | null = null
/** The mountain you see before you have your own. */
export function matterhorn() {
  if (!terrain) { const s = atob(MATTERHORN), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); terrain = unpack(b.buffer) }
  return terrain
}
export const FROM_ZERMATT: View = { lat: 45.9835, lon: 7.669, heading: 214, pitch: 79, distance: 9500, ground: 3150, drop: 60 }
